import type { Document } from 'mongodb';
import type { GameDto, GamesQuery } from '../contracts/football.js';
import type { FollowRule } from '../contracts/follows.js';
import { FIELDS, toGame } from '../domain/football.js';
import { and, BaseRepo, contains, type EntityFilter } from './base.repo.js';

const F = FIELDS.game;

const WORD_FIELDS = { league: F.league, country: F.country, home: F.home, away: F.away } as const;

export class GameRepo extends BaseRepo {
  /** `/games`: filter, sort and page. `from` defaults to now (upcoming games only). */
  async list(q: GamesQuery): Promise<GameDto[]> {
    const dir = q.direction === 'asc' ? 1 : -1;
    const op = dir === 1 ? '$gt' : '$lt';

    let wordMatch: Document = {};
    if (q.word) {
      const re = contains(q.word);
      wordMatch = q.field === 'name' ? { $or: [{ [F.home]: re }, { [F.away]: re }] } : { [WORD_FIELDS[q.field]]: re };
    }

    // Cursor paging on (date, id): games sharing the cursor's kick-off time are not skipped.
    let cursor: Document = {};
    if (q.sort === 'date' && q.after) {
      cursor = q.afterId === undefined
        ? { [F.date]: { [op]: q.after } }
        : { $or: [{ [F.date]: { [op]: q.after } }, { [F.date]: q.after, [F.id]: { [op]: q.afterId } }] };
    }

    const sort: Record<string, 1 | -1> = q.sort === 'date'
      ? { [F.date]: dir, [F.id]: dir }
      : { [F.home]: dir, [F.away]: dir, [F.date]: 1, [F.id]: 1 };

    const docs = await this.col
      .find(and(wordMatch, this.dateRange(q.from ?? new Date(), q.to), cursor))
      .sort(sort)
      .limit(q.limit)
      .toArray();
    return docs.map(toGame);
  }

  /** Search box with games=true: upcoming games for the selected filters, soonest first. */
  async upcoming(f: EntityFilter, limit: number): Promise<GameDto[]> {
    const re = f.word ? contains(f.word) : null;
    const docs = await this.col
      .find(and(
        re ? { $or: [{ [F.home]: re }, { [F.away]: re }] } : {},
        this.dateRange(new Date()),
        f.countryNames.length
          ? { $or: [
              { [F.country]: { $in: f.countryNames } },
              { [F.country]: 'World', [F.homeId]: { $in: f.countryTeamIds } },
              { [F.country]: 'World', [F.awayId]: { $in: f.countryTeamIds } },
            ] }
          : {},
        f.leagueIds.length ? { [F.leagueId]: { $in: f.leagueIds } } : {},
        f.teamIds.length ? { $or: [{ [F.homeId]: { $in: f.teamIds } }, { [F.awayId]: { $in: f.teamIds } }] } : {},
      ))
      .sort({ [F.date]: 1, [F.id]: 1 })
      .limit(limit)
      .toArray();
    return docs.map(toGame);
  }

  /**
   * International competitions (country "World") in which any of these teams still
   * has a game to play, e.g. the Champions League for England's clubs this season.
   */
  async worldLeaguesWith(teamIds: number[]): Promise<number[]> {
    if (teamIds.length === 0) return [];
    return this.col.distinct(F.leagueId, {
      [F.country]: 'World',
      [F.date]: { $gte: new Date() },
      $or: [{ [F.homeId]: { $in: teamIds } }, { [F.awayId]: { $in: teamIds } }],
    });
  }

  /**
   * Games a follow matches between two dates, soonest first. Teams, league and
   * home/away are in the query; competition type and time of day are checked by
   * the caller (they need league types and the viewer's time zone).
   */
  async forRule(rule: FollowRule, from: Date, to: Date, limit: number, countryTeamIds: number[] | null = null): Promise<GameDto[]> {
    const ids = { $in: rule.teamIds };
    const venue = rule.filters.venue;
    const teams = rule.teamIds.length === 0 ? {}
      : venue === 'home' ? { [F.homeId]: ids }
      : venue === 'away' ? { [F.awayId]: ids }
      : { $or: [{ [F.homeId]: ids }, { [F.awayId]: ids }] };
    const docs = await this.col
      .find(and(
        teams,
        rule.leagueId === null ? {} : { [F.leagueId]: rule.leagueId },
        countryTeamIds ? { $or: [{ [F.homeId]: { $in: countryTeamIds } }, { [F.awayId]: { $in: countryTeamIds } }] } : {},
        this.dateRange(from, to),
      ))
      .sort({ [F.date]: 1, [F.id]: 1 })
      .limit(limit)
      .toArray();
    return docs.map(toGame);
  }

  private dateRange(from: Date, to?: Date): Document {
    return { [F.date]: to ? { $gte: from, $lte: to } : { $gte: from } };
  }
}
