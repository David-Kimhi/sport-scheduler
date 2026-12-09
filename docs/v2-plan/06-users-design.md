# Users: design (2026-12-09)

Draft for discussion. The existing `Login.tsx` and `Register.tsx` are 7-line stubs, and
there is no auth code in the API.

## Sign-in

- **Sign in with Google only**, for now. No passwords to store, reset or leak.
- **Flow:** the API runs Google's standard login: the user signs in on Google's page,
  Google sends a one-time code back to our API, and the API checks it with Google
  (OIDC authorization code + PKCE).
- **Scopes:** only `openid email profile`. These are non-sensitive, so **no Google app
  review** is needed.
- **Session:** an httpOnly, Secure, SameSite=Lax cookie holding a random session id.
  - Sessions live in Mongo (`sessions`, deleted automatically after 30 days of no use).
  - Logout and "sign out everywhere" just delete those rows.
  - No JWTs, because a JWT can't be revoked before it expires.
- **Later, if wanted:** an email magic link (a sign-in link by email) for people without
  Google, linked to the same user by email.

## Calendar: a feed link, not the Calendar API

- Each user gets a secret link: `https://sport-scheduler.com/cal/<token>.ics`.
- An **"Add to Google Calendar"** button subscribes Google to it; it also works in Apple
  Calendar and Outlook.
- **Why not write into Google Calendar directly:**
  - Calendar scopes are *sensitive*, so they need Google's verification review.
  - We'd have to store users' Google tokens and build a sync.
- **Trade-off:** Google refreshes a subscribed feed every few hours. Fine for
  schedules; live news goes through the site and notifications (`05-live-updates`).
- The link can be regenerated if leaked; the old one stops working.

## Data (Mongo)

```
users          { _id, googleSub (unique), email, name, avatarUrl, createdAt, lastSeenAt }
sessions       { _id: random id, userId, createdAt, lastUsedAt }      TTL 30 days
follows        { userId, sport, type: team|league|player, entityId, createdAt }
               unique (userId, sport, type, entityId)
calendar_feeds { token (unique, random), userId, createdAt }
```

## Before sign-in

- Follows are kept in the browser (localStorage), so Subscribe works right away.
- When the user signs in, they are merged into the account.

## API (new, under `/v1/me`)

| Route | Does |
|---|---|
| `GET /auth/google` → Google → `GET /auth/google/callback` | sign in, set the cookie |
| `POST /auth/logout` | delete the session |
| `GET /v1/me` | profile, or 401 |
| `GET/PUT/DELETE /v1/me/follows` | list, add, remove follows |
| `GET /v1/me/calendar` | the feed link (created on first call); `POST` makes a new one |
| `DELETE /v1/me` | delete the account and all its data |
| `GET /cal/:token.ics` | the calendar feed (public by secret token) |

## Security basics

- Cookie-only auth, with a CSRF check on the state-changing routes (Origin header
  check). Rate limits on `/auth` and `/cal`.
- Store as little as possible: no Google tokens are kept after sign-in.
- Account deletion is real deletion.

## What you need to do once

In Google Cloud Console, create an **OAuth client** (type "Web application") with
redirect URI `https://sport-scheduler.com/auth/google/callback` and
`http://localhost:3000/auth/google/callback`. Put the client id and secret in
`apps/api/.env` on the server and locally. I'll give exact steps when we get there.

## Build order

1. Users and sessions plus Google sign-in (API, then the sign-in button).
2. Follows: API plus localStorage merge.
3. Calendar feed `.ics` plus the "Add to Google Calendar" button.
4. Account page: follows, feed link, delete account.
