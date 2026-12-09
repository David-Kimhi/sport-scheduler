import type { Db, Document } from 'mongodb';
import { config } from '../infra/config.js';
import {
  API_SOURCE_NAME, FREE_YEARS_FOOTBALL, IS_FREE_PLAN, LEAGUES_COLL_NAME, SCRAPER_MODULE, SPORT, limitLeagues,
} from '../config/index.js';
import { fetchSportData } from '../services/apiSports.service.js';
import { createLogger } from '../services/logger.service.js';
import { writeUpsert } from '../services/mongodb_writers.service.js';
import type { StepState } from './stepState.js';

const logger = createLogger(SCRAPER_MODULE, SPORT);

interface LeagueRef {
  id: number;
  name: string;
  seasons: Array<{ year: number; current?: boolean; end?: string }>;
}

/** One "fetch something per league and season, then upsert it" step. */
export interface PerLeagueStep {
  /** Step name prefix and log label, e.g. "fixtures". */
  name: string;
  /** api-sports endpoint, called with `?league=&season=`. */
  endpoint: string;
  collection: string;
  /** Comma-separated fields identifying a document, for the upsert. */
  upsertKey: string;
  /** Turns the API rows into the documents to store. */
  toDocs: (rows: any[], league: LeagueRef, season: number) => Document[];
}

/** The leagues to scrape (only the fields needed; SCRAPER_LEAGUES applied). */
async function leaguesToScrape(db: Db): Promise<LeagueRef[]> {
  const docs = await db
    .collection(LEAGUES_COLL_NAME)
    .find({}, { projection: { 'league.id': 1, 'league.name': 1, 'seasons.year': 1, 'seasons.current': 1, 'seasons.end': 1 } })
    .toArray();
  return limitLeagues(docs).map((d) => ({ id: d.league.id, name: d.league.name, seasons: d.seasons ?? [] }));
}

/** "YYYY-MM-DD" of the last day a finished season is still re-fetched (late results). */
function graceCutoff(): string {
  return new Date(Date.now() - config.SEASON_GRACE_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The season to fetch: the current one, unless it ended more than SEASON_GRACE_DAYS
 * ago (~40% of leagues between seasons). Its games are already stored; when the API
 * marks the next season as current (leagues are refreshed first each night), the
 * league is fetched again.
 */
function seasonsFor(league: LeagueRef, cutoff: string): number[] | 'ended' {
  if (IS_FREE_PLAN) return FREE_YEARS_FOOTBALL;
  const current = league.seasons.find((s) => s.current);
  if (!current) return [];
  if (current.end && current.end < cutoff) return 'ended';
  return [current.year];
}

/** Runs a PerLeagueStep for every league/season; throws at the end if any failed (so it is retried). */
export async function runPerLeague(db: Db, steps: StepState, step: PerLeagueStep): Promise<void> {
  const leagues = await leaguesToScrape(db);
  const col = db.collection(step.collection);
  const cutoff = graceCutoff();
  let failed = 0;
  let noSeason = 0;
  let ended = 0;

  for (const league of leagues) {
    const seasons = seasonsFor(league, cutoff);
    if (seasons === 'ended') { ended++; continue; }
    if (seasons.length === 0) noSeason++;
    for (const season of seasons) {
      const ok = await steps.runOnce(`${step.name}_${league.id}_${season}`, async () => {
        const rows = await fetchSportData(SPORT, step.endpoint, { league: league.id, season });
        logger.info(`${step.name}: league ${league.id} (${league.name}) season ${season}: ${rows.length}`);
        if (rows.length) await writeUpsert(col, step.toDocs(rows, league, season), step.upsertKey, API_SOURCE_NAME);
      });
      if (!ok) failed++;
    }
  }

  if (noSeason) logger.info(`${step.name}: ${noSeason} league(s) have no current season, skipped`);
  if (ended) logger.info(`${step.name}: ${ended} league(s) between seasons (ended before ${cutoff}), skipped`);
  if (failed > 0) throw new Error(`${failed} ${step.name} league/season fetches failed`);
}
