# Live updates and player availability: design (2026-12-04)

Draft for discussion. It answers: "how do we show OUT / QUESTIONABLE / PROBABLE,
live scores, and cancelled or postponed games for what a user follows?"

## 1. What "real time" can mean for us

Our data providers do not push anything to us. We **ask** (poll) and compare with
what we stored last time. So "real time" means:

> delay to the user = the provider's own delay + our polling interval + delivery

That is why the plan has four separate pieces:

| Piece | Job |
|---|---|
| **Sources** | the APIs and feeds we poll (schedule, live score, injury report) |
| **Poller** | decides *what* to poll *how often*, based on game state and who follows it |
| **Change detector** | compares new data with stored data and writes a small **change event** only when something actually changed |
| **Delivery** | sends each change event to the places that need it: the open website, push notifications, the user's calendar |

The key idea: **we only spend effort on things someone follows.** That keeps API
quota, server memory and cost under control.

## 2. The update cadence, driven by game state

Every game (football fixture, NBA game) is in one state. The state sets how often
we poll it. These are starting values to tune.

| State | Example | Poll every | What can change |
|---|---|---|---|
| **Far** (> 2 days away) | next month's derby | nightly (today's scraper) | date/time, venue |
| **Soon** (< 2 days) | tomorrow's game | 1–3 h | time changes, postponed, **day-before injury report** |
| **Imminent** (< 2 h to start) | tip-off at 20:00, now 18:30 | 5–10 min | **status updates (OUT/Q/D/P)**, lineups, late scratches |
| **Live** | in progress | 15–60 s | score, period/minute, key events (goals, red cards) |
| **Final** | finished | once, then stop | final score, stats |
| **Postponed / cancelled** | | back to **Soon** when rescheduled | new date |

Only games with at least one follower move into the frequent states. The rest stay on
the nightly run.

**Where the cost goes.** Football's API can return *all live games in one call*.
Live polling therefore costs about one call per interval, not one per game: every
30 s for 3 busy hours is about 360 calls, well inside the PRO quota of
300 requests/minute (about 2,500 of today's daily calls go to the nightly scrape).
Basketball needs checking.

## 3. Player availability (NBA: OUT, DOUBTFUL, QUESTIONABLE, PROBABLE)

How it works in the NBA (as you described, and as the league's injury report works):
- Teams report player status **the day before** a game.
- They update it on game day, with changes up to about **an hour before tip-off**.
- The labels are **Available, Probable, Questionable, Doubtful, Out**.

What we would store, per player per game:

```
player_status {
  sport, gameId, playerId, teamId,
  status: AVAILABLE | PROBABLE | QUESTIONABLE | DOUBTFUL | OUT,
  reason: "Left ankle sprain",
  source, reportedAt,
  history: [{ status, reportedAt }]   // so we can show "Q → OUT, 40 min ago"
}
```

What the user would see:
- A badge on the game card, e.g. **"LeBron: QUESTIONABLE (ankle)"**.
- A notification when the status of a followed player changes.
- On the player page: the next games with his status for each one.

**Open question: the data source.** This needs checking before we commit:
- **api-sports** (our current provider) has an injuries endpoint for football. As far as
  I know, its NBA and basketball APIs do not have the official injury-report statuses.
  This must be verified.
- **The official NBA injury report** is published by the league (as PDFs during the
  day). It is free and authoritative, but parsing PDFs is fragile.
- **Paid sports-data providers** have injury feeds with these statuses. Cost and terms
  need checking.

### Research result (2026-12-04)

| Source | NBA statuses? | Cost | Notes |
|---|---|---|---|
| **api-sports API-NBA** (our provider) | **No.** The v2 docs list games, teams, players and stats, with no injuries endpoint | already paid | Fine for schedules and scores only |
| **Official NBA injury report** (official.nba.com) | **Yes**, the source of truth | free | PDFs, re-published many times a day (e.g. `Injury-Report_2026-03-01_04_45PM.pdf`). Open-source parsers exist (`nbainjuries` on PyPI). Fragile, and the terms of use need checking |
| **BALLDONTLIE** | Yes (Player Injuries endpoint) | **paid** NBA tier (ALL-STAR or higher); not on the free tier | Per-league subscription. Price to check. Must confirm its labels match the official Q/D/P |
| **Sportradar** (official NBA data partner), **SportsDataIO** | Yes | enterprise, sales-quoted | Most complete; likely too expensive for this project |

Official reporting rules from the NBA page:
- Teams file a game-day report between 11:00 and 13:00 local time, or 08:00–10:00 for tip-offs at 17:00 or earlier.
- The second game of a back-to-back has a 13:00 deadline.
- The report is updated continuously through the day.

**Recommendation:**
1. Use api-sports for NBA schedules and scores.
2. Prototype the status feed on the **official PDF** for free.
3. Switch to **BALLDONTLIE's paid tier** if the PDF parsing proves unreliable.

Our poller works the same either way, at 5–10 minutes before tip-off.

Sources: api-sports NBA v2 docs (https://api-sports.io/documentation/nba/v2),
NBA injury report (https://official.nba.com/nba-injury-report-2025-26/),
BALLDONTLIE docs (https://docs.balldontlie.io/),
Sportradar NBA injuries (https://developer.sportradar.com/basketball/reference/nba-injuries).

For football, availability is simpler and mostly comes from the **lineup**, which is
announced about an hour before kick-off, plus injury and suspension lists.

## 4. "Follow a player" = follow his games

- The games of every team he plays for this season (club and national team, all
  competitions).
- Recomputed when he transfers, which the nightly run detects.
- Each game also gets his **status** (section 3) and, when live, his in-game events
  if the source has them.

## 5. Delivery: three channels with different speeds

| Channel | Speed | Good for |
|---|---|---|
| **Website, open tab** | seconds (Server-Sent Events: one light connection per open tab) | live score, status badge changing in place |
| **Push notifications** (web push; phone push later with an app) | seconds | "Player X is now OUT", "Game postponed", goal alerts (opt-in) |
| **The user's calendar** | minutes to hours (Google refreshes subscribed calendars slowly) | **schedule only**: time changes, postponed or cancelled games, and maybe the status in the event title ("[Q] Lakers vs Celtics") |

A calendar can't show a live score, and that's fine: it is the "when" channel. The
website and notifications are the "what's happening" channels.

## 6. How it fits the server (memory budget)

- **A new small `live` worker container** runs the poller, the change detector and
  sending notifications. Budget: about 150–200 MB limit.
  - It is separate from the API, so a spike in polling can't take the website down.
  - It is separate from the nightly scraper, which keeps its 640 MB for the big run.
- **The API** only stores change events and streams them to open tabs. SSE connections
  are cheap (a few KB each).
- **Mongo collections:** `game_state` (current snapshot per followed game),
  `change_events` (expiring after about 7 days), `player_status`, and later
  `push_subscriptions`.
- **The 3.7 GB VPS** has about 2.7 GB free today, which is enough. This is also a reason
  to finish the "move to another server" runbook first.

## 7. Suggested build order (each step useful on its own)

1. **Data-source research** for NBA injury statuses and basketball live data (section 3).
2. **Game states and the poller for football**, schedule changes only (postponed or
   rescheduled games). Value right away: calendars stay correct.
3. **Live scores** for followed football games on the website (SSE).
4. **Users and follows** (roadmap item 4), so "followed" means real users.
5. **Notifications** (web push), opt-in per follow.
6. **Basketball**, then **player status** and **follow a player**, on the source picked
   in step 1.

## Decisions needed from you

- Which notifications matter most: status changes, postponed games, goals or scores,
  game starting?
- Is a paid data source acceptable if it is the only reliable one for NBA statuses? Is
  there a budget?
- Live scores in v1, or start with "schedule and status changes only"?
