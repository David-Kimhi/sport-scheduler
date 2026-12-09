# Planned UI / product changes — inventory (2026-12-02)

**Current roadmap (2026-12-03): `04-roadmap-2026-12-03.md`.** It holds the user's 5-item plan
(portability, basketball, follow a player, users, new home screen) and the proposed order.
The sections below are the older inventory it builds on.

**Live updates and player availability design (2026-12-04): `05-live-updates-design.md`.**

**Users design (2026-12-09): `06-users-design.md`.**

**Follows, search and filters (2026-12-09): `07-follows-and-search.md`.**

Collected before the foundation refactor so nothing gets lost. Sources: VS Code
Copilot chat history, Copilot's private memory folder, git history of both repos,
and files in this parent folder.

## 1. Homepage first-time-UX refresh (Sep 28, 2026) — partly shipped, partly lost

Prompt given to Copilot: `03-homepage-ux-prompt-2026-09-28.md` (10 items + acceptance criteria).
Implemented in web commit `d9651e5`, then **partly undone** by `31a834b`
("fix: SearchBar and SearchPage functionality", Oct 14, made on the server),
which rewrote `SearchPage.tsx`.

| Item | Status in `main` today |
|---|---|
| Supporting text in `SiteBrand` | done |
| Headline "Never miss a game." | **missing** — never committed |
| Search placeholder "Find a team or league…" | done |
| Button "Show Schedule" | done |
| "Popular" zero-state row (`POPULAR_LOOKUPS`) | **removed by `31a834b`** — code recoverable from `d9651e5` |
| "Upcoming Games" zero-state | **orphaned** — `src/components/UpcomingGames.tsx` exists but nothing renders it since `31a834b` |
| Contextual empty states | done |
| Meta description / Open Graph / theme-color | done |
| Google Calendar "Coming soon" label | done |

To restore the lost pieces: `git show d9651e5 -- src/pages/SearchPage.tsx` in
`sports-scheduler-web` (look for `POPULAR_LOOKUPS`, `collectPopularEntities`,
`showPopular`, `<UpcomingGames`).

## 2. v2 "subscribe to a calendar" redesign (Oct 14, 2026) — planned only, no code

- Your idea: `00-original-idea-note.txt` (same as `../../note.txt`).
- Copilot's plan: `01-copilot-plan.md` — 4 phases, feature branch list.
- Copilot's detailed design: `02-copilot-design-draft.md` — data model, v2 API
  routes, page/component map, sequencing. Mongo-first for the new user/subscription data.
- Until today both files existed **only** in Copilot's private memory folder:
  `~/Library/Application Support/Code/User/workspaceStorage/2820c676a32125923f85cb56771396ab/GitHub.copilot-chat/memory-tool/memories/`

What actually happened:
- `dev` branch in both repos, version bumped to `2.0.0-dev` (commits `e5ecfb3` web, `07a6179` be). Nothing else.
- None of the `v2/feature/*` branches were created; no v2 code exists.
- Copilot stopped at: "give me Postgres / Google OAuth / JWT secrets so I can wire real config".
- Open decisions it raised: where to store users (Mongo vs Postgres — it suggested Neon/Supabase),
  auth approach, one vs multiple Google connections, unsubscribe cleanup policy.

Note: `../agent-handoffs/01-architecture.md` (the multi-agent pipeline output) describes a
**court-booking / clubs** system — it does not match this product. Treat it as a
reference for server constraints only, not as the product spec. The pipeline
(`../../scripts/run_pipeline.py`, `../../.github/prompts/`) stopped after step 1 of 5.

## 3. Other unmerged work (not the redesign)

- `sports-scheduler-be` branch `dev-basketball`: 2 commits from Aug 2025 (basketball, needs API pro plan).
- `sports-scheduler-be` stash `stash@{0}` (Aug 2025): old `fetchTeams.ts` + `constants.utils.ts` versions.
