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

## Calendar (updated 2026-12-09)

**Source of truth is our site:** a dedicated **Calendar page** (`/calendar`) on
sport-scheduler.com where the user sees and manages their games. This is one of the
app's **key features** and gets its own UI design pass (see below). Nothing ever writes into the user's own Google account,
so **no calendar permission and no Google review**.

**"Add to Google Calendar"** subscribes the user to a Google calendar that **we own**
(on our Google account) and that mirrors their site calendar.
- We update our calendar; Google shows the change in theirs within seconds.
- No refresh button is needed, and none would be possible with a feed link: Google
  decides when it re-reads a feed (every few hours, up to a day).

**Per user or per team?**
- Google documents no total cap on calendars per account, but limits *creating* them:
  about 60 in a short period, then blocked for hours, and it may throttle or lock an
  account that looks spammy. A forum report hit "usage limits exceeded" after about
  150 sharing grants on a service-account calendar.
- Request quota: 10,000/min per project, 600/min per user; usage over 1M/day is
  planned to be billed from later in 2026.
- **Plan:** start with **one calendar per user** ("My games"), made public and unlisted
  so no per-user sharing grant is needed, and created through a slow queue.
  Watch for `quotaExceeded`. If growth hits the limits, switch to **one calendar per
  team or league** (thousands at most, created once, updated once per change).

**Calendar page: UI goals** (to be designed with mockups before building)
- A main nav entry, not a setting: Home · Search · **Calendar** · Account.
- Views: **agenda** (default on mobile: day headers, game cards with time, teams,
  logos, competition), **week** and **month** (desktop), and a "today" jump.
- Filters: by sport, team, league; colour per followed team or sport.
- Game card states: upcoming, live (score), finished (result), postponed or
  cancelled (struck through, with the reason), player status (OUT, QUESTIONABLE) later.
- Actions on a game: hide this game, mute alerts, open the game or team page.
- Header actions: **Add to Google Calendar**, **Add to Apple / Outlook** (feed link),
  and the subscribed state ("Synced to Google").
- Empty state for new users: suggest teams to follow, not a blank grid.
- Works fully signed out (follows from the browser); sign-in required only for "Add to Google Calendar".

**Feed link (`.ics`) for everyone else:** `https://sport-scheduler.com/cal/<token>.ics`,
a secret per-user link that Apple Calendar, Outlook and others subscribe to. It's
cheap, but refreshes slowly. The link can be regenerated if leaked.

## Data (Mongo)

```
users          { _id, googleSub (unique), email, name, avatarUrl, createdAt, lastSeenAt }
sessions       { _id: random id, userId, createdAt, lastUsedAt }      TTL 30 days
follows        { userId, sport, type: team|league|player, entityId, createdAt }
               unique (userId, sport, type, entityId)
calendar_feeds { token (unique, random), userId, createdAt }
gcal_calendars { userId (or teamId), googleCalendarId, createdAt }
gcal_events    { googleCalendarId, fixtureId, googleEventId }   index fixtureId
```

## When sign-in is asked for (decided 2026-12-09)

- **Never forced on opening the site.** A small optional "Sign in" button sits in the
  top-right corner of every page.
- Without an account, people can **follow teams and leagues** and use the **Calendar page**
  fully. Follows are kept in the browser (localStorage).
- Sign-in is **required** only when they click "Add to Google Calendar": we then need
  their follows on our server to keep their Google calendar updated. After signing in,
  the browser's follows are merged into the account and the Google calendar is set up.
- Once signed in, the corner shows their photo and account menu instead.
- Later, a quiet "Sync across devices" link on the Calendar page can offer sign-in too.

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
redirect URIs `https://sport-scheduler.com/api/auth/google/callback` and
`http://localhost:5173/api/auth/google/callback`. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in
`apps/api/.env` on the server and in `apps/api/.env.auth` locally (git-ignored). I'll give exact steps when we get there.

## Build order

1. Users and sessions plus Google sign-in (API, then the sign-in button).
2. Follows: API plus localStorage merge.
3. Calendar page (UI design with mockups first, then build) plus the `.ics` feed.
4. Our Google calendars plus the "Add to Google Calendar" button (needs a Google
   service account; no user permission).
5. Account page: follows, calendar links, delete account.
