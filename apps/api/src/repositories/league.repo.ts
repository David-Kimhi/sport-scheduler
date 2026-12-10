import type { LeagueDto, LogoDto } from '../contracts/football.js';
import { FIELDS, toLeague } from '../domain/football.js';
import { and, BaseRepo, contains, keyMatch, rankedByName, type EntityFilter, type KeyFilter } from './base.repo.js';

const F = FIELDS.league;

export class LeagueRepo extends BaseRepo {
  async all(): Promise<LeagueDto[]> {
    const docs = await this.col.find({}).sort({ [F.name]: 1, [F.id]: 1 }).toArray();
    return docs.map(toLeague);
  }

  /** `/leagues?word=`: match on name or country name, most relevant first. */
  async byWord(word: string, field: 'name' | 'country', limit: number): Promise<LeagueDto[]> {
    const path = field === 'name' ? F.name : F.country;
    const docs = await this.col
      .aggregate([{ $match: { [path]: contains(word) } }, ...rankedByName(path, word, F.id, limit)])
      .toArray();
    return docs.map(toLeague);
  }

  async logos(): Promise<LogoDto[]> {
    return this.col
      .aggregate<LogoDto>([
        { $match: { 'league.logo': { $type: 'string', $ne: '' } } },
        { $project: {
            id: '$league.id',
            logo: '$league.logo',
            // the writer stores `ingestion_info`; older docs may use `injestion_info`
            fetchedAt: { $ifNull: ['$ingestion_info.fetched_at', '$injestion_info.fetched_at'] },
        } },
        { $sort: { id: 1, fetchedAt: -1, _id: -1 } },
        { $group: { _id: '$id', logo: { $first: '$logo' } } },
        { $project: { _id: 0, id: '$_id', logo: 1 } },
        { $sort: { id: 1 } },
      ])
      .toArray();
  }

  /** League id → "League" or "Cup", as api-sports labels them. */
  async typesOf(leagueIds: number[]): Promise<Map<number, string>> {
    if (leagueIds.length === 0) return new Map();
    const rows = await this.col
      .aggregate<{ _id: number; type: string }>([
        { $match: { [F.id]: { $in: leagueIds } } },
        { $group: { _id: `$${F.id}`, type: { $first: '$league.type' } } },
      ])
      .toArray();
    return new Map(rows.map((r) => [r._id, r.type]));
  }

  /** Teams in the current season of these leagues (empty when it isn't known yet). */
  async currentTeamIds(leagueIds: number[]): Promise<number[]> {
    if (leagueIds.length === 0) return [];
    const rows = await this.col.aggregate<{ _id: number }>([
      { $match: { [F.id]: { $in: leagueIds } } },
      { $unwind: '$seasons' },
      { $match: { 'seasons.current': true } },
      { $unwind: '$seasons.teams' },
      { $group: { _id: '$seasons.teams.id' } },
    ]).toArray();
    return rows.map((r) => r._id);
  }

  async countriesOf(leagueIds: number[]): Promise<string[]> {
    if (leagueIds.length === 0) return [];
    return this.col.distinct(F.country, { [F.id]: { $in: leagueIds } });
  }

  /** Search box: leagues matching the text and filters. Popularity key = league id. */
  async search(f: EntityFilter, keys: KeyFilter, limit: number): Promise<LeagueDto[]> {
    const match = and(
      { [F.name]: contains(f.word) },
      f.leagueIds.length ? { [F.id]: { $in: f.leagueIds } } : {},
      f.countryNames.length
        ? { $or: [{ [F.country]: { $in: f.countryNames } }, { [F.id]: { $in: f.countryCupIds } }] }
        : {},
      // Only the current season: a team's old leagues (relegation, past cup runs) don't count.
      f.teamIds.length ? { seasons: { $elemMatch: { current: true, 'teams.id': { $in: f.teamIds } } } } : {},
      keyMatch(F.id, keys, Number),
    );
    const docs = await this.col.aggregate([{ $match: match }, ...rankedByName(F.name, f.word, F.id, limit)]).toArray();
    return docs.map(toLeague);
  }
}
