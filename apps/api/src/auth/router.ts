import express, { type Request, type Response } from 'express';
import { config } from '../infra/config.js';
import { AppError } from '../utils/AppError.js';
import { OAUTH_COOKIE, SESSION_COOKIE, clearCookie, readCookie, setCookie } from './cookies.js';
import { finishSignIn, googleConfigured, startSignIn, type PendingSignIn } from './google.js';
import { requireUser, sameOrigin } from './middleware.js';
import type { User, UserStore } from './users.js';

/** Only same-site paths, so the sign-in can't be used to bounce users to another site. */
const safeReturnTo = (v: unknown) =>
  typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') ? v : '/';

const publicUser = (u: User) => ({ id: u._id.toHexString(), name: u.name, email: u.email, avatarUrl: u.avatarUrl ?? null });

/** /auth/*: sign in with Google, sign out. */
export function createAuthRouter(store: UserStore) {
  const router = express.Router();
  router.use(sameOrigin);

  router.get('/google', (req: Request, res: Response) => {
    if (!googleConfigured()) throw new AppError(503, 'Sign-in is not set up yet', 'AUTH_DISABLED');
    const { url, pending } = startSignIn(safeReturnTo(req.query.returnTo));
    setCookie(res, OAUTH_COOKIE, Buffer.from(JSON.stringify(pending)).toString('base64url'), 10 * 60_000);
    res.redirect(302, url);
  });

  router.get('/google/callback', async (req: Request, res: Response) => {
    const raw = readCookie(req, OAUTH_COOKIE);
    clearCookie(res, OAUTH_COOKIE);
    let pending: PendingSignIn | null = null;
    try { pending = raw ? JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) : null; } catch { /* bad cookie */ }

    // Success goes back where the user was; a problem goes to the sign-in page, which explains it.
    const back = (returnTo: string, outcome?: string) => {
      const url = new URL(outcome ? '/login' : returnTo, config.PUBLIC_URL);
      if (outcome) url.search = new URLSearchParams({ returnTo, signin: outcome }).toString();
      res.redirect(302, url.toString());
    };

    const { code, state } = req.query;
    if (!pending || typeof state !== 'string' || state !== pending.state) return back('/', 'expired');
    const returnTo = safeReturnTo(pending.returnTo);
    if (typeof code !== 'string') return back(returnTo, 'cancelled'); // user pressed Cancel at Google

    try {
      const profile = await finishSignIn(code, pending);
      const user = await store.upsertFromGoogle(profile);
      setCookie(res, SESSION_COOKIE, await store.createSession(user._id), config.SESSION_DAYS * 86_400_000);
      back(returnTo);
    } catch (err) {
      console.error('[auth] Google sign-in failed:', (err as Error).message);
      back(returnTo, 'failed');
    }
  });

  router.post('/logout', async (req: Request, res: Response) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await store.deleteSession(token);
    clearCookie(res, SESSION_COOKIE);
    res.status(204).end();
  });

  return router;
}

/** /v1/me: the signed-in user's own data. */
/** `onDelete` removes the user's other data (follows) before the account goes. */
export function createMeRouter(store: UserStore, onDelete: (userId: User['_id']) => Promise<void> = async () => {}) {
  const router = express.Router();
  router.use(sameOrigin, requireUser);

  router.get('/', (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store').json(publicUser(req.user!));
  });

  /** Account deletion is real deletion: the user and all their sessions. */
  router.delete('/', async (req: Request, res: Response) => {
    await onDelete(req.user!._id);
    await store.deleteUser(req.user!._id);
    clearCookie(res, SESSION_COOKIE);
    res.status(204).end();
  });

  return router;
}
