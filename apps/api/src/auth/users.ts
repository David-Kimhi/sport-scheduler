import { createHash, randomBytes } from 'node:crypto';
import type { Collection, Db, ObjectId } from 'mongodb';
import { config } from '../infra/config.js';

export const USERS_DB = 'users';

export interface User {
  _id: ObjectId;
  googleSub: string;
  email: string;
  name: string;
  avatarUrl?: string;
  createdAt: Date;
  lastSeenAt: Date;
}

interface Session {
  _id: string; // sha256 of the cookie value: a leaked DB can't be used to sign in
  userId: ObjectId;
  createdAt: Date;
  lastUsedAt: Date;
}

export interface GoogleProfile { sub: string; email: string; name?: string; picture?: string }

const hash = (token: string) => createHash('sha256').update(token).digest('base64url');
const SESSION_TTL_S = () => config.SESSION_DAYS * 86_400;
/** Don't write to Mongo on every request: refresh "last used" at most this often. */
const TOUCH_EVERY_MS = 60 * 60 * 1000;

export async function createUserStore(db: Db) {
  const users: Collection<User> = db.collection('users');
  const sessions: Collection<Session> = db.collection('sessions');

  await users.createIndex({ googleSub: 1 }, { unique: true });
  await sessions.createIndex({ userId: 1 });
  // Mongo deletes a session once it has been unused for SESSION_DAYS.
  await sessions.createIndex({ lastUsedAt: 1 }, { expireAfterSeconds: SESSION_TTL_S() });

  return {
    async upsertFromGoogle(p: GoogleProfile): Promise<User> {
      const now = new Date();
      const user = await users.findOneAndUpdate(
        { googleSub: p.sub },
        {
          $set: { email: p.email, name: p.name ?? p.email, avatarUrl: p.picture, lastSeenAt: now },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true, returnDocument: 'after' },
      );
      return user!;
    },

    /** Returns the cookie value. Only its hash is stored. */
    async createSession(userId: ObjectId): Promise<string> {
      const token = randomBytes(32).toString('base64url');
      const now = new Date();
      await sessions.insertOne({ _id: hash(token), userId, createdAt: now, lastUsedAt: now });
      return token;
    },

    /** The user behind a cookie value, or null. `touched` says the cookie should be re-sent. */
    async resolveSession(token: string): Promise<{ user: User; touched: boolean } | null> {
      const s = await sessions.findOne({ _id: hash(token) });
      if (!s || Date.now() - s.lastUsedAt.getTime() > SESSION_TTL_S() * 1000) return null;
      const user = await users.findOne({ _id: s.userId });
      if (!user) return null;
      const touched = Date.now() - s.lastUsedAt.getTime() > TOUCH_EVERY_MS;
      if (touched) {
        const now = new Date();
        await sessions.updateOne({ _id: s._id }, { $set: { lastUsedAt: now } });
        await users.updateOne({ _id: user._id }, { $set: { lastSeenAt: now } });
      }
      return { user, touched };
    },

    async deleteSession(token: string) {
      await sessions.deleteOne({ _id: hash(token) });
    },

    async deleteUser(userId: ObjectId) {
      await sessions.deleteMany({ userId });
      await users.deleteOne({ _id: userId });
    },
  };
}

export type UserStore = Awaited<ReturnType<typeof createUserStore>>;
