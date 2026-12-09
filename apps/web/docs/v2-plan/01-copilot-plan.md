## Plan: Shift from manual game selection to subscribed calendars

TL;DR: Rework the product from a manual game-pick flow to a subscription-first calendar model. The backend will expose entity-search, subscription, and calendar sync APIs; the frontend will add search-first discovery, subscription cards, and connected-calendar onboarding. This preserves the repo boundary split while aligning with the architecture requirements and the new UX flow.

### Phase 1: Domain and contract alignment
1. Confirm the canonical calendar entities and lifecycle: team, league, tournament, country, and future entity types.
2. Add the v2 API contract for search, entity detail, subscriptions, and calendar connections.
3. Define shared DTOs and response envelopes for search matches, subscription state, and sync status.

### Branch execution model
- `dev` remains the integration branch that includes all v2 feature work.
- Each feature is implemented on its own branch using the following schema:
  - backend:
    - `v2/feature/auth`
    - `v2/feature/search`
    - `v2/feature/subscriptions`
    - `v2/feature/calendar-sync`
    - `v2/feature/recommendations`
  - frontend:
    - `v2/feature/home-ui`
    - `v2/feature/search-ui`
    - `v2/feature/entity-detail`
    - `v2/feature/subscriptions-ui`
    - `v2/feature/calendar-connect`
- Each feature branch is merged back into `dev` once its slice passes validation.

### Phase 2: Backend implementation
1. `v2/feature/search`: add search and catalog services to index entities and rank matches by keyword.
2. `v2/feature/auth`: add user auth, session management, and protected API middleware.
3. `v2/feature/subscriptions`: add subscription models, controllers, and service layer for create, list, and unsubscribe actions.
4. `v2/feature/calendar-sync`: add calendar connection and sync services for Google Calendar, including upsert and removal behavior.
5. `v2/feature/recommendations`: add popular team/league home feed logic and related ranking services.
6. Merge feature slices into `dev` and validate end-to-end contract compatibility.

### Phase 3: Frontend implementation
1. `v2/feature/home-ui`: replace the manual selection UI with a discovery-first home screen showing subscribed and popular cards.
2. `v2/feature/search-ui`: add live suggestions and result rows with bold matches, gray descriptions, and small logos.
3. `v2/feature/entity-detail`: build detail views for team, league, and tournament cards with subscription actions.
4. `v2/feature/subscriptions-ui`: add subscription management and unsubscribe flows.
5. `v2/feature/calendar-connect`: add Google Calendar connection and connection-status UX.
6. Merge each feature branch into `dev` and confirm the API contracts are satisfied.

### Phase 4: Verification and rollout
1. Validate the API contract and key flows end to end: search, auth, subscribe, unsubscribe, and sync.
2. Test edge cases: empty search, duplicate subscriptions, Google auth failures, and stale sync jobs.
3. Roll out behind a feature flag or staged release to keep the old manual flow available while the new flow is stabilized.

### Relevant files
- /Users/david/Documents/VSCode Projects/sport-scheduler/docs/agent-handoffs/01-architecture.md — source architecture and boundaries
- /Users/david/Documents/VSCode Projects/sport-scheduler/sports-scheduler-be/src/routes — route and controller entry points
- /Users/david/Documents/VSCode Projects/sport-scheduler/sports-scheduler-be/src/services — backend business logic for subscriptions and sync
- /Users/david/Documents/VSCode Projects/sport-scheduler/sports-scheduler-web/src/pages — frontend pages and flows
- /Users/david/Documents/VSCode Projects/sport-scheduler/sports-scheduler-web/src/features — feature-level state and UI modules

### Decisions
- Keep the existing repo split: backend owns scheduling contract, auth, search, and calendar sync; frontend owns UI, search interactions, and live data composition.
- Use entity-first domain modeling instead of per-game manual selection to support future calendar types.
- Preserve a migration path by keeping the current football APIs behind v1 while introducing the new v2 subscription flow.
- Keep `dev` as the integration branch that includes all v2 feature branches once they are validated.
