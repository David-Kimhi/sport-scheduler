import type { Request, Response } from 'express';
import { config } from '../infra/config.js';

/** Production runs on https, so cookies get Secure and the stricter `__Host-` prefix. */
export const SECURE = config.PUBLIC_URL.startsWith('https://');
const name = (base: string) => (SECURE ? `__Host-${base}` : base);

export const SESSION_COOKIE = name('sid');
export const OAUTH_COOKIE = name('oauth');

export function readCookie(req: Request, cookie: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === cookie) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return undefined; }
    }
  }
  return undefined;
}

export function setCookie(res: Response, cookie: string, value: string, maxAgeMs: number) {
  res.cookie(cookie, value, { httpOnly: true, secure: SECURE, sameSite: 'lax', path: '/', maxAge: maxAgeMs });
}

export function clearCookie(res: Response, cookie: string) {
  res.clearCookie(cookie, { httpOnly: true, secure: SECURE, sameSite: 'lax', path: '/' });
}
