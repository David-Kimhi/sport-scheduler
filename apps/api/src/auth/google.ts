import { createHash, randomBytes } from 'node:crypto';
import { config } from '../infra/config.js';
import type { GoogleProfile } from './users.js';

/** Sign in with Google (OpenID Connect, authorization code + PKCE). Only name and email are asked for. */
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export const googleConfigured = () => Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET);
export const redirectUri = () => `${config.PUBLIC_URL}/api/auth/google/callback`;

export interface PendingSignIn { state: string; verifier: string; nonce: string; returnTo: string }

const rand = () => randomBytes(32).toString('base64url');

export function startSignIn(returnTo: string): { url: string; pending: PendingSignIn } {
  const pending = { state: rand(), verifier: rand(), nonce: rand(), returnTo };
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: createHash('sha256').update(pending.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { url: url.toString(), pending };
}

/** Swap the one-time code for the user's identity. Throws on anything unexpected. */
export async function finishSignIn(code: string, pending: PendingSignIn): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.GOOGLE_CLIENT_ID!,
      client_secret: config.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code',
      code_verifier: pending.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status})`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error('Google returned no id_token');

  // The token came straight from Google over TLS, so (per OpenID Connect) its
  // signature need not be re-checked; the claims below still are.
  const claims = JSON.parse(Buffer.from(id_token.split('.')[1] ?? '', 'base64url').toString('utf8'));
  if (!ISSUERS.has(claims.iss)) throw new Error('id_token: wrong issuer');
  if (claims.aud !== config.GOOGLE_CLIENT_ID) throw new Error('id_token: wrong audience');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) throw new Error('id_token: expired');
  if (claims.nonce !== pending.nonce) throw new Error('id_token: nonce mismatch');
  if (!claims.sub || !claims.email || claims.email_verified !== true) throw new Error('id_token: email not verified');

  return { sub: String(claims.sub), email: String(claims.email), name: claims.name, picture: claims.picture };
}
