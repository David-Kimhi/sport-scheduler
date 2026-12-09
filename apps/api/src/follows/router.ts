import express, { type Request, type Response } from 'express';
import {
  calendarQuery, followImport, followInput, followPatch, followRule, guestCalendarBody,
  type CalendarQuery, type FollowRule, type GuestCalendarBody,
} from '../contracts/follows.js';
import { requireUser, sameOrigin } from '../auth/middleware.js';
import { validate } from '../middleware/validate.js';
import { sendOk } from '../utils/response.js';
import type { Calendar } from './calendar.js';
import type { FollowStore } from './store.js';

const body = <T>(req: Request) => req.validated as T;
const noStore = (res: Response) => res.set('Cache-Control', 'no-store');

/** /v1/me/follows and /v1/me/calendar: the signed-in user's follows. */
export function createMyFollowsRouter(store: FollowStore, calendar: Calendar) {
  const router = express.Router();
  router.use(sameOrigin, requireUser);

  router.get('/follows', async (req, res) => {
    sendOk(noStore(res), await store.list(req.user!._id));
  });

  router.post('/follows', validate(followInput, 'body'), async (req, res) => {
    res.status(201);
    sendOk(res, await store.create(req.user!._id, body(req)));
  });

  router.post('/follows/import', validate(followImport, 'body'), async (req, res) => {
    sendOk(res, await store.importMany(req.user!._id, body<{ follows: any[] }>(req).follows));
  });

  router.put('/follows/:id', validate(followPatch, 'body'), async (req, res) => {
    sendOk(res, await store.update(req.user!._id, String(req.params.id), body(req)));
  });

  router.delete('/follows/:id', async (req, res) => {
    await store.remove(req.user!._id, String(req.params.id));
    res.status(204).end();
  });

  /** All active follows combined: the My calendar page. */
  router.get('/calendar', validate(calendarQuery), async (req, res) => {
    const q = body<CalendarQuery>(req);
    const active = (await store.list(req.user!._id)).filter((f) => !f.paused);
    sendOk(noStore(res), active.length ? await calendar.games(active, q) : []);
  });

  return router;
}

/** Counts a new follow toward the "popular" ranking of its teams and league. */
export type OnFollowed = (rule: FollowRule) => Promise<void>;

/** /v1/football/*: routes that work without signing in. */
export function createPublicFollowsRouter(calendar: Calendar, onFollowed: OnFollowed) {
  const router = express.Router();

  /** A guest's calendar, from the follows kept in their browser. */
  router.post('/calendar', validate(guestCalendarBody, 'body'), async (req, res) => {
    const { follows, ...range } = body<GuestCalendarBody>(req);
    sendOk(res, await calendar.games(follows, range));
  });

  /**
   * The site reports each new follow (guest or signed in) here. Only the teams and
   * league are counted, nothing about who followed.
   */
  router.post('/followed', validate(followRule, 'body'), async (req, res) => {
    await onFollowed(body<FollowRule>(req)).catch(() => {}); // never fail a follow because of a counter
    res.status(204).end();
  });

  return router;
}
