import type { NextFunction, Request, Response } from 'express';
import { config } from '../infra/config.js';
import { AppError } from '../utils/AppError.js';
import { SESSION_COOKIE, readCookie, setCookie } from './cookies.js';
import type { UserStore } from './users.js';

const SITE_ORIGIN = new URL(config.PUBLIC_URL).origin;

/** Attaches req.user when the session cookie is valid; never rejects. */
export function loadUser(store: UserStore) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) {
      const found = await store.resolveSession(token);
      if (found) {
        req.user = found.user;
        // Sliding expiry: an active user's cookie keeps getting a fresh 30 days.
        if (found.touched) setCookie(res, SESSION_COOKIE, token, config.SESSION_DAYS * 86_400_000);
      }
    }
    next();
  };
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new AppError(401, 'Sign in required', 'UNAUTHENTICATED');
  next();
}

/** CSRF guard for cookie-authenticated writes: the request must come from our own site. */
export function sameOrigin(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.headers.origin !== SITE_ORIGIN) throw new AppError(403, 'Cross-site request refused', 'BAD_ORIGIN');
  next();
}
