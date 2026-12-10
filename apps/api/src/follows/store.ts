import { ObjectId, type Collection, type Db } from 'mongodb';
import {
  MAX_FOLLOWS, type FollowDto, type FollowInput, type FollowPatch, type FollowRule,
} from '../contracts/follows.js';
import { AppError } from '../utils/AppError.js';

/** Stored in the users database, next to users and sessions. */
interface Follow {
  _id: ObjectId;
  userId: ObjectId;
  sport: 'football';
  name: string;
  /** Flattened so "which follows does this game touch?" is one indexed query. */
  teamIds: number[];
  leagueId: number | null;
  filters: FollowRule['filters'];
  paused: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const toDto = (f: Follow): FollowDto => ({
  id: f._id.toHexString(),
  name: f.name,
  rule: { teamIds: f.teamIds, leagueId: f.leagueId, filters: f.filters },
  paused: f.paused,
  createdAt: f.createdAt.toISOString(),
});

/**
 * Filters in a fixed key order with every field present: follows saved before a
 * filter existed (e.g. `country`) lack its key and must still match.
 */
const normFilters = (f: Partial<FollowRule['filters']>) => JSON.stringify([
  f.venue ?? 'any', f.competition ?? 'any', f.weekendsOnly ?? false, f.fromHour ?? null, f.country ?? null,
]);

/** Two follows with the same teams, league and filters are the same follow. */
const sameRule = (a: FollowRule, b: FollowRule) =>
  a.leagueId === b.leagueId
  && a.teamIds.join() === b.teamIds.join()
  && normFilters(a.filters) === normFilters(b.filters);

const fromDoc = (f: Follow): FollowRule => ({ teamIds: f.teamIds, leagueId: f.leagueId, filters: f.filters });

const objectId = (id: string) => {
  if (!ObjectId.isValid(id)) throw new AppError(404, 'Follow not found', 'NOT_FOUND');
  return new ObjectId(id);
};

export async function createFollowStore(db: Db) {
  const follows: Collection<Follow> = db.collection('follows');

  await follows.createIndex({ userId: 1, createdAt: 1 });
  // For later: when a game changes, find the follows it touches.
  await follows.createIndex({ teamIds: 1 });
  await follows.createIndex({ leagueId: 1 });

  const mine = (userId: ObjectId) => follows.find({ userId }).sort({ createdAt: 1 }).toArray();

  async function add(userId: ObjectId, input: FollowInput, existing: Follow[]): Promise<Follow> {
    const dup = existing.find((f) => sameRule(fromDoc(f), input.rule));
    if (dup) return dup;
    if (existing.length >= MAX_FOLLOWS) {
      throw new AppError(409, `You can follow up to ${MAX_FOLLOWS} searches`, 'TOO_MANY_FOLLOWS');
    }
    const now = new Date();
    const doc: Follow = {
      _id: new ObjectId(), userId, sport: 'football', name: input.name,
      teamIds: input.rule.teamIds, leagueId: input.rule.leagueId, filters: input.rule.filters,
      paused: input.paused, createdAt: now, updatedAt: now,
    };
    await follows.insertOne(doc);
    existing.push(doc);
    return doc;
  }

  return {
    async list(userId: ObjectId): Promise<FollowDto[]> {
      return (await mine(userId)).map(toDto);
    },

    /** Following the same search twice returns the existing follow. */
    async create(userId: ObjectId, input: FollowInput): Promise<FollowDto> {
      return toDto(await add(userId, input, await mine(userId)));
    },

    async update(userId: ObjectId, id: string, patch: FollowPatch): Promise<FollowDto> {
      const set: Partial<Follow> = { updatedAt: new Date() };
      if (patch.name !== undefined) set.name = patch.name;
      if (patch.paused !== undefined) set.paused = patch.paused;
      if (patch.rule) Object.assign(set, { teamIds: patch.rule.teamIds, leagueId: patch.rule.leagueId, filters: patch.rule.filters });
      const doc = await follows.findOneAndUpdate({ _id: objectId(id), userId }, { $set: set }, { returnDocument: 'after' });
      if (!doc) throw new AppError(404, 'Follow not found', 'NOT_FOUND');
      return toDto(doc);
    },

    async remove(userId: ObjectId, id: string): Promise<void> {
      const { deletedCount } = await follows.deleteOne({ _id: objectId(id), userId });
      if (!deletedCount) throw new AppError(404, 'Follow not found', 'NOT_FOUND');
    },

    /**
     * Merge a guest's browser follows into the account on sign-in.
     * Duplicates are skipped; follows past the limit are dropped. Returns the full list.
     */
    async importMany(userId: ObjectId, inputs: FollowInput[]): Promise<FollowDto[]> {
      const existing = await mine(userId);
      for (const input of inputs) {
        if (existing.length >= MAX_FOLLOWS) break;
        await add(userId, input, existing);
      }
      return existing.map(toDto);
    },

    async removeAll(userId: ObjectId): Promise<void> {
      await follows.deleteMany({ userId });
    },
  };
}

export type FollowStore = Awaited<ReturnType<typeof createFollowStore>>;
