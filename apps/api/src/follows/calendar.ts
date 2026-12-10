import type { GameDto } from '../contracts/football.js';
import type { CalendarGameDto, FollowRule } from '../contracts/follows.js';
import type { Repositories } from '../repositories/index.js';
import { AppError } from '../utils/AppError.js';

const DAY_MS = 86_400_000;
/** A year: in practice "the rest of the season", since only scheduled fixtures exist. */
const DEFAULT_DAYS = 366;
const MAX_DAYS = 366;
/** Per follow; a whole 24-team league season (552 games) stays under this. */
const MAX_GAMES_PER_FOLLOW = 1000;
/** Friday to Sunday: covers both the Israeli (Fri–Sat) and European (Sat–Sun) weekend. */
const WEEKEND_DAYS = new Set(['Fri', 'Sat', 'Sun']);

/** Building a formatter is costly; a calendar can check hundreds of games. */
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
    if (formatters.size < 500) formatters.set(tz, f); // time zones are a small, fixed set
  }
  return f;
}

/** Day of week and hour of a kick-off, in the viewer's time zone. */
function localTime(date: string, tz: string): { day: string; hour: number } {
  const parts = formatterFor(tz).formatToParts(new Date(date));
  return {
    day: parts.find((p) => p.type === 'weekday')!.value,
    hour: Number(parts.find((p) => p.type === 'hour')!.value),
  };
}

function passes(game: GameDto, rule: FollowRule, leagueTypes: Map<number, string>, tz: string): boolean {
  const f = rule.filters;
  if (f.competition !== 'any') {
    const isCup = leagueTypes.get(game.league_id) === 'Cup';
    if ((f.competition === 'cup') !== isCup) return false;
  }
  if (f.weekendsOnly || f.fromHour !== null) {
    const t = localTime(game.date, tz);
    if (f.weekendsOnly && !WEEKEND_DAYS.has(t.day)) return false;
    if (f.fromHour !== null && t.hour < f.fromHour) return false;
  }
  return true;
}

export function createCalendar(repos: Pick<Repositories, 'games' | 'leagues' | 'teams' | 'countries'>) {
  /** Team ids of a league follow's country filter; null when there is none (or it has teams). */
  async function countryTeams(rule: FollowRule): Promise<number[] | null> {
    const code = rule.filters.country;
    if (!code || rule.teamIds.length > 0) return null;
    return repos.teams.idsInCountries(await repos.countries.namesForCodes([code]));
  }

  return {
    /**
     * The games of several follows, merged: a game two follows match appears once,
     * with both follow ids. One indexed query per follow (at most 30).
     */
    async games(
      follows: { id: string; rule: FollowRule }[],
      opts: { from?: Date; to?: Date; tz: string },
    ): Promise<CalendarGameDto[]> {
      const from = opts.from ?? new Date();
      const to = opts.to ?? new Date(from.getTime() + DEFAULT_DAYS * DAY_MS);
      if (to < from) throw new AppError(400, '`to` is before `from`', 'VALIDATION_ERROR');
      if (to.getTime() - from.getTime() > MAX_DAYS * DAY_MS) {
        throw new AppError(400, `At most ${MAX_DAYS} days at a time`, 'VALIDATION_ERROR');
      }

      const perFollow = await Promise.all(
        follows.map(async (f) => repos.games.forRule(f.rule, from, to, MAX_GAMES_PER_FOLLOW, await countryTeams(f.rule))),
      );
      const leagueIds = [...new Set(perFollow.flat().map((g) => g.league_id))];
      const needTypes = follows.some((f) => f.rule.filters.competition !== 'any');
      const leagueTypes = needTypes ? await repos.leagues.typesOf(leagueIds) : new Map<number, string>();

      const byId = new Map<number, CalendarGameDto>();
      follows.forEach((f, i) => {
        for (const g of perFollow[i]) {
          if (!passes(g, f.rule, leagueTypes, opts.tz)) continue;
          const seen = byId.get(g.id);
          if (seen) seen.followIds.push(f.id);
          else byId.set(g.id, { ...g, followIds: [f.id] });
        }
      });
      const time = (g: GameDto) => new Date(g.date).getTime();
      return [...byId.values()].sort((a, b) => time(a) - time(b) || a.id - b.id);
    },
  };
}

export type Calendar = ReturnType<typeof createCalendar>;
