# Follows, search and filters: design (2026-12-09)

Decided with the user on 2026-12-09. Supersedes picking single games.

## Follow = a saved search

- Users **follow**; they don't pick individual games any more. Search shows teams and
  leagues as cards with a **Follow** button.
- A follow is a rule, not a list of games:
  ```
  follows { userId, sport,
            teamIds: [..]  (0-5),  leagueId?: one,
            filters: { venue: home|away|any,
                       competition: league|cup|any,
                       weekendsOnly?: bool, fromHour?: 0-23 },
            name (auto, editable), paused?: bool, createdAt }
  ```
  Examples: `Beitar + Maccabi TA · Ligat Ha'al`, `Barcelona · UCL`,
  `Ligat Ha'al · home games`.
- **No date-window filter in v1** (user's choice): a follow always covers all upcoming games.
- **Follow saves what's on screen** (the current search plus filters), then shows a toast:
  "Following Barcelona · UCL — Edit".
- Signed out: follows are kept in the browser and merged on sign-in (see
  `06-users-design.md`).

## Search: teams and one league, narrowing each other

- **Teams:** multi-select, **up to 5**, combined with OR (Beitar's games plus Maccabi's).
- **League:** **one** at most, narrowing the results to that competition.
- Each choice narrows the other:
  - Pick Barcelona: the league list shows only competitions Barcelona plays in this season.
  - Pick Ligat Ha'al: the team list shows only its teams.
- The query:
  `(home ∈ teams OR away ∈ teams) AND league = L AND date ≥ now`, plus the filters.
  - Existing game indexes cover it.
  - Leagues available to the chosen teams come from their current-season games.
- A game between two selected teams appears once.

## Filters (v1)

On the results and saved with the follow:
- Home / away / both (exists today).
- Competition type: league games or cups.
- Weekends only; evening only (from a chosen hour).

## Top of the search page

Ovals, like home/away today:
- **Calendar** opens **My calendar**: all the user's follows combined (the Calendar page
  from `06-users-design.md`).
- **Following** opens the list of follows: rename, edit filters, pause, unfollow.

## Scale

- **Building a calendar:** one query per follow, at most a few dozen per user, all indexed.
- **A game changes** (time, postponed, score; for live updates and Google sync):
  - Find affected follows with one indexed query:
    `teamIds ∈ {home, away} OR (teamIds empty AND leagueId = game.league)`.
  - Then check the filters in code. No scan of all users.
- **Indexes:** `follows {teamIds:1}`, `{leagueId:1}`, `{userId:1}`.
- **Limits:** 5 teams per follow; about 30 follows per user.

## Next: UI design (mockups before building)

- Team and league cards: logo, name, country, next game, Follow button.
- The search bar with selected team chips, the league chip, and the narrowed suggestions.
- The filter bar on results.
- The Following list and the My calendar page.
