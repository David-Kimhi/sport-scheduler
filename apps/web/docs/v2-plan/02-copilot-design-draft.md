# Repository Split Design Handoff: Subscription-First Calendar Flow

## 1. Purpose

This document defines the implementation design for the next product phase of Sport Scheduler:
- preserve the existing repository split between `sports-scheduler-be` and `sports-scheduler-web`
- keep the current football discovery/catalog architecture as the starting point
- replace the manual "select games and export" flow with a subscription-first calendar product
- introduce connected calendar support, starting with Google Calendar
- define the concrete module boundaries, API surface, data model, frontend structure, and delivery sequence

This is a design handoff only. No production code is specified here.

## 2. Product Shift

### Current product behavior
Today the product is centered on fixture discovery:
- users search teams, leagues, and countries
- users optionally search for matching games
- users manually pick games
- users export selected games to calendar or `.ics`

### Target product behavior
The target experience is subscription-first:
- user connects a calendar account, starting with Google Calendar
- user subscribes to a calendar entity rather than selecting individual games
- a calendar entity can be a team, league, tournament, country, or future entity type
- subscribed entities continuously sync future fixtures into the user’s connected calendar
- user can unsubscribe at any time, removing future sync behavior and optionally removing previously-created synced events according to policy

### UX implications
The experience changes from action-on-game to action-on-entity:
- search becomes keyword-first entity discovery
- search suggestions become richer and more prominent
- result pages are grouped by entity type, not just flat results
- entity cards become the main interaction surface
- entity detail pages show schedule previews and subscription state
- home becomes a personalized library of subscriptions, recommendations, and sync health

## 3. Current Architecture Baseline

### Repository split
Current ownership already matches the desired long-term split:
- `sports-scheduler-be`
  - Express API
  - Mongo-backed sports catalog and fixtures
  - analytics event ingestion
  - external sports API ingestion and scraper jobs
- `sports-scheduler-web`
  - React SPA
  - search-first interface
  - entity/grouped discovery UI
  - existing export-oriented fixture display

### Backend current state
Observed backend characteristics:
- app mounts `/v1/football/*` and `/v1/analytics/*`
- controllers exist for search, games, teams, leagues, countries, analytics events
- catalog data is already organized around `Game`, `Team`, `League`, and `Country`
- search popularity and analytics are already part of the platform
- persistence is Mongo-first today

### Frontend current state
Observed frontend characteristics:
- routes already include `/`, `/dashboard`, and `/entity/:type/:id`
- `SearchPage` already supports grouped entity search and fixture lookup
- `SearchBar` already supports typeahead-style suggestion behavior
- home discovery sections already exist as placeholders
- dashboard and entity pages are thin and can be repurposed for the new flow

### Design consequence
The migration should reuse the existing entity discovery foundation and replace the action model around it.

## 4. Architecture Direction

### Core principle
Keep the current repository split, but introduce a new `v2` application slice dedicated to:
- user identity and session
- calendar connections
- subscriptions
- sync orchestration
- entity-first discovery contract

### Versioning strategy
- keep existing discovery/export behavior under `v1`
- add subscription-first APIs under `v2`
- migrate frontend page by page to `v2`
- keep `v1` available during rollout as fallback

### Persistence strategy
Because the current backend is Mongo-based, the lowest-risk implementation path is:
- keep sports catalog and fixtures in Mongo
- add user, subscription, connection, and sync collections in Mongo for initial release
- isolate persistence behind services/repositories so the subscription domain can move later if the broader platform adopts the relational architecture described in `01-architecture.md`

This avoids forcing an immediate datastore migration while preserving a clean seam for future evolution.

## 5. Domain Model

### Core entity types
A subscribable calendar is any catalog entity with a fixture stream:
- `team`
- `league`
- `tournament`
- `country`
- future types such as `player`, `club`, `competition-stage`, or `custom-collection`

### Core domain objects

#### CatalogEntity
Represents a subscribable discoverable object.

Fields:
- `entityType`: `team | league | tournament | country`
- `entityId`: provider-backed identifier
- `name`
- `description`
- `country`
- `logoUrl`
- `heroImageUrl` optional
- `popularityScore`
- `searchTokens`
- `isActive`
- `source`: `api-football` initially
- `metadata`: sport-specific details

#### Fixture
Represents a scheduled event that may be synced into a user calendar.

Fields:
- `fixtureId`
- `entityRefs`: list of related catalog entities
- `startsAtUtc`
- `endsAtUtc`
- `status`: `scheduled | postponed | cancelled | finished`
- `homeTeam`
- `awayTeam`
- `league`
- `round`
- `venue`
- `lastSourceUpdateAt`

#### User
Represents an authenticated end user.

Fields:
- `userId`
- `email`
- `displayName`
- `authProvider`
- `createdAt`
- `updatedAt`

#### CalendarConnection
Represents an external calendar account authorized by a user.

Fields:
- `connectionId`
- `userId`
- `provider`: `google`
- `providerAccountId`
- `email`
- `accessTokenEncrypted`
- `refreshTokenEncrypted`
- `tokenExpiresAt`
- `grantedScopes`
- `status`: `active | expired | revoked | error`
- `lastVerifiedAt`
- `createdAt`
- `updatedAt`

#### Subscription
Represents the user’s intent to follow an entity.

Fields:
- `subscriptionId`
- `userId`
- `connectionId`
- `entityType`
- `entityId`
- `displayNameSnapshot`
- `logoUrlSnapshot`
- `syncMode`: `future-only` initially
- `status`: `active | paused | unsubscribed | sync-error`
- `subscribedAt`
- `unsubscribedAt` nullable
- `lastSyncedAt` nullable
- `lastSyncStatus` nullable

#### SyncedCalendarEvent
Tracks the mapping between internal fixtures and external calendar entries.

Fields:
- `syncedEventId`
- `subscriptionId`
- `fixtureId`
- `provider`: `google`
- `providerCalendarId`
- `providerEventId`
- `syncState`: `created | updated | deleted | skipped | error`
- `sourceHash`
- `lastAttemptedAt`
- `lastSucceededAt`
- `lastError`

#### SyncJob
Represents async work for initial or incremental sync.

Fields:
- `jobId`
- `jobType`: `initial-sync | incremental-sync | unsubscribe-cleanup | connection-revalidate`
- `userId`
- `subscriptionId` nullable
- `connectionId` nullable
- `status`: `queued | running | completed | failed | retrying`
- `attemptCount`
- `nextRunAt`
- `payload`
- `lastError`

#### SearchEvent
Keep and evolve the existing analytics/search event model.

Fields retained:
- query
- filters
- stage
- geo
- sessionId
- resultCount
- elapsedMs

Additions:
- clickedEntityType
- clickedEntityId
- subscribeIntent
- subscribeSuccess

## 6. Repository Boundaries

### Backend responsibilities
Backend owns:
- entity search and ranking
- canonical entity detail payloads
- fixture retrieval and normalization
- subscription creation and lifecycle rules
- Google Calendar OAuth and token refresh
- sync orchestration and idempotency
- personalization feeds such as subscribed items and popular items
- analytics write endpoints
- auth/session enforcement

### Frontend responsibilities
Frontend owns:
- search input behavior and live suggestion UX
- grouped result presentation
- card-based entity browsing
- connected-calendar onboarding flow
- optimistic subscribe/unsubscribe interactions
- subscription dashboard and sync health display
- local UI state and caching
- route transitions and loading/error presentation

### Boundary definitions
- frontend never composes calendar sync payloads directly for provider APIs
- backend never decides presentational grouping or card layout
- frontend can request entity detail and subscription state together, but cannot infer sync correctness from fixture presence alone
- backend is the only source of truth for whether an external calendar event exists or should be updated/deleted

## 7. Target File Structure

## 7.1 Backend: proposed structure

Within `sports-scheduler-be/src`:

```text
src/
  app.ts
  routes/
    index.ts
    analytics.routes.ts
    football.routes.ts
    v2.routes.ts
  modules/
    auth/
      auth.controller.ts
      auth.routes.ts
      auth.service.ts
      auth.types.ts
    catalog/
      catalog.controller.ts
      catalog.routes.ts
      catalog.service.ts
      catalog.mapper.ts
      catalog.types.ts
    entities/
      entity.controller.ts
      entity.routes.ts
      entity.service.ts
      entityCalendar.service.ts
      entity.types.ts
    subscriptions/
      subscriptions.controller.ts
      subscriptions.routes.ts
      subscriptions.service.ts
      subscriptions.policy.ts
      subscriptions.types.ts
    calendarConnections/
      calendarConnections.controller.ts
      calendarConnections.routes.ts
      calendarConnections.service.ts
      oauthGoogle.service.ts
      tokenStore.service.ts
      calendarConnections.types.ts
    sync/
      sync.controller.ts
      sync.routes.ts
      sync.service.ts
      syncJob.service.ts
      syncPlanner.service.ts
      syncMapper.service.ts
      sync.types.ts
    home/
      home.controller.ts
      home.routes.ts
      home.service.ts
      home.types.ts
  repositories/
    catalog.repository.ts
    fixtures.repository.ts
    users.repository.ts
    subscriptions.repository.ts
    calendarConnections.repository.ts
    syncedEvents.repository.ts
    syncJobs.repository.ts
  models/
    BaseModel.ts
    Country.ts
    Game.ts
    League.ts
    Team.ts
    SearchEvent.ts
    SearchPopularity.ts
    User.ts
    CalendarConnection.ts
    Subscription.ts
    SyncedCalendarEvent.ts
    SyncJob.ts
  services/
    apiSports.service.ts
    mongodb_conn.service.ts
    logger.service.ts
  jobs/
    runIncrementalSync.ts
    runInitialSubscriptionSync.ts
    revalidateConnections.ts
  middleware/
    requireAuth.ts
    requestLogger.ts
    errorHandler.ts
    validate.ts
  utils/
    response.ts
    AppError.ts
    safeSerialize.ts
```

### Backend structure notes
- `modules/*` should hold business use cases and HTTP-facing composition.
- `repositories/*` should hide Mongo collection details from controllers and services.
- current `controllers/*` can remain temporarily, but new work should go into `modules/*` to avoid spreading v2 logic across unrelated v1 files.
- the current `models/*` for sports entities should remain reusable for catalog reads.

## 7.2 Frontend: proposed structure

Within `sports-scheduler-web/src`:

```text
src/
  App.tsx
  main.tsx
  app/
    router.tsx
    providers.tsx
  pages/
    Home.tsx
    SearchResultsPage.tsx
    EntityPage.tsx
    SubscriptionsPage.tsx
    CalendarConnectionsPage.tsx
    CalendarConnectionCallbackPage.tsx
    Dashboard.tsx
    Login.tsx
    Register.tsx
  features/
    discovery/
      api.ts
      types.ts
      hooks/
        useSearchSuggestions.ts
        useCatalogResults.ts
        usePopularEntities.ts
      components/
        SearchInput.tsx
        SuggestionDropdown.tsx
        EntityRail.tsx
        EntityCard.tsx
        EmptyDiscoveryState.tsx
    entity/
      api.ts
      types.ts
      hooks/
        useEntityDetail.ts
        useEntityFixtures.ts
      components/
        EntityHero.tsx
        FixtureList.tsx
        FixtureRow.tsx
        SubscribeButton.tsx
    subscriptions/
      api.ts
      types.ts
      hooks/
        useSubscriptions.ts
        useSubscribeToEntity.ts
        useUnsubscribeFromEntity.ts
      components/
        SubscriptionCard.tsx
        SubscriptionGrid.tsx
        UnsubscribeDialog.tsx
        SyncStatusBadge.tsx
    calendarConnections/
      api.ts
      types.ts
      hooks/
        useCalendarConnections.ts
        useConnectGoogleCalendar.ts
      components/
        ConnectionBanner.tsx
        ConnectionCard.tsx
        ConnectGoogleButton.tsx
        ConnectionStatusPill.tsx
    home/
      api.ts
      types.ts
      hooks/
        useHomeFeed.ts
      components/
        SubscribedRail.tsx
        PopularRail.tsx
        ResumeSyncBanner.tsx
    auth/
      Login.tsx
      Register.tsx
      api.ts
      hooks/
        useSession.ts
    shared/
      components/
        Header.tsx
        Section.tsx
        LoadingCard.tsx
        ErrorState.tsx
      hooks/
        useDebouncedValue.ts
        useModalState.ts
      lib/
        apiClient.ts
        queryClient.ts
  interfaces/
    legacy/
      api.interface.ts
      analytics.interface.ts
      entityTypes.interface.ts
  utils/
    search.utils.ts
    geoLoc.utils.ts
    logo.utils.ts
```

### Frontend structure notes
- current files such as `SearchPage.tsx`, `SearchBar.tsx`, `Section.tsx`, and `GameSection.tsx` provide migration material and should be refactored into `features/discovery` and `features/entity` rather than extended indefinitely in place.
- `Dashboard.tsx` should be repurposed into the user’s subscriptions library rather than a past-export page.
- old export-oriented components should either move into a `legacy` area or be removed after the migration flag is retired.

## 8. Backend Module Breakdown

## 8.1 Catalog module
Purpose:
- power the live dropdown suggestions
- power grouped search results for teams, leagues, tournaments, countries
- provide ranking, autocomplete, popularity-aware sorting, and payload normalization

### Controllers
- `GET /v2/catalog/suggest`
  - returns a flat list for the live dropdown
  - optimized for low payload and fast ranking
- `GET /v2/catalog/search`
  - returns grouped result rails by entity type
- `GET /v2/catalog/popular`
  - returns popular entities by type for home sections

### Services
- `catalog.service.ts`
  - executes searches across Team, League, Country, Tournament when available
- `catalog.mapper.ts`
  - maps Mongo/source model data into unified DTOs
- `catalog ranking`
  - prefix match, exact match, popularity score, alias/token match

### Reuse from current system
- current `search.controller.ts`
- current `SearchPopularity` model
- current `Team`, `League`, `Country`, and `Game` search methods

## 8.2 Entity module
Purpose:
- provide a canonical detail page payload for a subscribable entity
- provide schedule previews
- provide subscription state and fixture counts

### Controllers
- `GET /v2/entities/:type/:id`
- `GET /v2/entities/:type/:id/fixtures`

### Services
- fetch entity details from catalog
- load future fixtures tied to that entity
- enrich result with subscription state for the current user
- normalize hero data, logos, description, and schedule summary

## 8.3 Subscriptions module
Purpose:
- create and manage user subscriptions to entities

### Controllers
- `GET /v2/subscriptions`
- `POST /v2/subscriptions`
- `DELETE /v2/subscriptions/:subscriptionId`
- `PATCH /v2/subscriptions/:subscriptionId` for pause/resume later

### Services
- validate that the target entity exists and is subscribable
- prevent duplicate active subscriptions per `userId + connectionId + entityType + entityId`
- enqueue initial sync job after create
- mark status transitions on unsubscribe
- trigger cleanup job for future synced events on unsubscribe

### Policy rules
- initial release supports one external calendar provider connection per subscription target
- duplicate subscriptions for the same entity on the same connection are rejected
- unsubscribe defaults to stop future sync and remove future events only
- removing past provider events can be a later option, not part of v1 of this flow

## 8.4 Calendar connections module
Purpose:
- manage external calendar account linking

### Controllers
- `POST /v2/calendar-connections/google/start`
- `GET /v2/calendar-connections/google/callback`
- `GET /v2/calendar-connections`
- `DELETE /v2/calendar-connections/:connectionId`

### Services
- start Google OAuth flow
- exchange code for tokens
- store encrypted access and refresh tokens
- verify scopes and detect revoked connections
- expose connection status to frontend

### Security rules
- tokens must be encrypted at rest
- refresh tokens never returned to frontend
- backend issues its own session and connection identifiers
- callback must validate CSRF state parameter

## 8.5 Sync module
Purpose:
- own provider writes and ongoing event maintenance

### Controllers
- `GET /v2/sync/status`
- optional internal/admin endpoint to trigger resync for diagnostics

### Services
- `syncPlanner.service.ts`
  - decide which fixtures should exist in the provider calendar
- `syncMapper.service.ts`
  - build Google Calendar event payloads from internal fixtures
- `sync.service.ts`
  - create/update/delete provider events idempotently
- `syncJob.service.ts`
  - queue and execute background work

### Sync rules
- initial sync creates future events only
- incremental sync reacts to fixture changes, postponements, and cancellations
- each synced event stores a deterministic `sourceHash` to skip no-op provider writes
- sync is idempotent by `subscriptionId + fixtureId + provider`
- cancellation should delete or mark provider event cancelled according to provider behavior and product policy

## 8.6 Home module
Purpose:
- support the new personalized home screen

### Controllers
- `GET /v2/home`

### Response contents
- subscribed entities
- popular teams
- popular leagues
- optionally popular tournaments and countries
- connection banner state
- sync health summary

## 9. Frontend Breakdown

## 9.1 Page map

### `/`
Role:
- primary discovery entry point

Contents:
- header/brand
- connected-calendar banner if not connected
- search bar with live suggestions
- subscribed rail for signed-in users
- popular teams rail
- popular leagues rail
- popular tournaments rail when supported

### `/search?q=...`
Role:
- expanded grouped result experience similar to streaming-service browsing

Contents:
- sticky search input
- grouped rails: teams, leagues, tournaments, countries
- each card shows image/logo, title, subtitle, and subscribe button
- selecting card body navigates to entity detail
- selecting subscribe button performs subscription action in place

### `/entity/:type/:id`
Role:
- entity detail page and schedule preview

Contents:
- hero art/logo and summary
- subscribe/unsubscribe action
- connected-calendar CTA if user is not connected
- list of upcoming fixtures
- sync state if already subscribed

### `/dashboard`
Role:
- repurpose as “My Subscriptions” rather than past exports

Contents:
- all active subscriptions
- connection management summary
- sync status and retry/reconnect actions
- unsubscribed/recent activity section later if desired

### `/settings/calendars`
Role:
- calendar connection management page

Contents:
- connect Google button
- connected accounts
- last sync status
- disconnect action

### `/auth/calendar/google/callback`
Role:
- OAuth completion page

Contents:
- spinner, success/failure handling, redirect to subscriptions/home

## 9.2 Component breakdown

### Discovery components
- `SearchInput`
  - text input, query state, keyboard navigation, debounce
- `SuggestionDropdown`
  - flat list with bolded matching characters, gray description text, small logo on each row
- `EntityRail`
  - titled horizontal or responsive grid section for an entity type
- `EntityCard`
  - background image/logo, title, subtitle, CTA in bottom-right
- `EmptyDiscoveryState`
  - no-result handling and guidance

### Entity page components
- `EntityHero`
  - prominent card header with logo/hero art and stats
- `FixtureList`
  - upcoming schedule preview
- `SubscribeButton`
  - stateful CTA: connect calendar, subscribe, subscribed, retry
- `SyncStatusBadge`
  - display last sync outcome

### Subscription components
- `SubscriptionCard`
  - card shown on home and subscriptions page
- `SubscriptionGrid`
  - user’s full library
- `UnsubscribeDialog`
  - confirm removal and explain future-update behavior

### Calendar connection components
- `ConnectionBanner`
  - homepage/entity gating CTA
- `ConnectGoogleButton`
  - start OAuth
- `ConnectionCard`
  - provider email, status, reconnect/disconnect actions
- `ConnectionStatusPill`
  - small reusable badge

## 9.3 State and hooks

### Discovery hooks
- `useSearchSuggestions(query)`
  - debounced, live flat list for dropdown
- `useCatalogResults(query)`
  - grouped search rails for full results page
- `usePopularEntities()`
  - home feed rails

### Entity hooks
- `useEntityDetail(type, id)`
- `useEntityFixtures(type, id)`

### Subscription hooks
- `useSubscriptions()`
- `useSubscribeToEntity()`
- `useUnsubscribeFromEntity()`

### Connection hooks
- `useCalendarConnections()`
- `useConnectGoogleCalendar()`

### Session hooks
- `useSession()`
  - required because subscriptions and connections are now account-based

### State management guidance
- use server-state caching for API-backed data
- keep transient UI state local to pages/components
- do not duplicate subscription state separately in multiple page-level stores
- optimistic updates are acceptable for subscribe/unsubscribe, but must reconcile with returned authoritative payloads

## 10. Route Maps

## 10.1 Backend API map

### Keep existing `v1`
- `GET /v1/football/games`
- `GET /v1/football/leagues`
- `GET /v1/football/teams`
- `GET /v1/football/countries`
- `GET /v1/football/search`
- `POST /v1/analytics/events`

### New `v2`

#### Session and auth
- `POST /v2/auth/login`
- `POST /v2/auth/register`
- `POST /v2/auth/logout`
- `GET /v2/me`

#### Discovery and catalog
- `GET /v2/catalog/suggest?word=ars`
- `GET /v2/catalog/search?word=arsenal`
- `GET /v2/catalog/popular`

#### Entity detail
- `GET /v2/entities/:type/:id`
- `GET /v2/entities/:type/:id/fixtures?window=future&limit=50`

#### Subscriptions
- `GET /v2/subscriptions`
- `POST /v2/subscriptions`
- `DELETE /v2/subscriptions/:subscriptionId`
- `PATCH /v2/subscriptions/:subscriptionId`

#### Calendar connections
- `POST /v2/calendar-connections/google/start`
- `GET /v2/calendar-connections/google/callback`
- `GET /v2/calendar-connections`
- `DELETE /v2/calendar-connections/:connectionId`

#### Home and sync
- `GET /v2/home`
- `GET /v2/sync/status`
- `POST /v2/sync/subscriptions/:subscriptionId/retry` optional for later

## 10.2 Frontend route map
- `/`
- `/search`
- `/entity/:type/:id`
- `/dashboard`
- `/settings/calendars`
- `/auth/calendar/google/callback`
- `/login`
- `/register`

## 11. API DTO Shapes

### Suggest result row
```json
{
  "id": "42",
  "entityType": "team",
  "name": "Arsenal",
  "description": "Team in England",
  "logoUrl": "https://...",
  "match": {
    "ranges": [[0, 3]]
  },
  "isSubscribed": false
}
```

### Grouped search response
```json
{
  "data": {
    "query": "ars",
    "groups": {
      "teams": [{ "id": "42", "name": "Arsenal", "logoUrl": "..." }],
      "leagues": [],
      "tournaments": [],
      "countries": []
    }
  }
}
```

### Entity detail response
```json
{
  "data": {
    "entity": {
      "id": "42",
      "entityType": "team",
      "name": "Arsenal",
      "description": "Premier League club",
      "logoUrl": "https://...",
      "heroImageUrl": "https://..."
    },
    "subscription": {
      "isSubscribed": true,
      "subscriptionId": "sub_123",
      "status": "active",
      "lastSyncedAt": "2026-10-14T08:00:00.000Z"
    },
    "connectionRequired": false
  }
}
```

### Create subscription request
```json
{
  "entityType": "team",
  "entityId": "42",
  "connectionId": "conn_123"
}
```

### Create subscription response
```json
{
  "data": {
    "subscriptionId": "sub_123",
    "status": "active",
    "syncStatus": "queued"
  }
}
```

### Home feed response
```json
{
  "data": {
    "connection": {
      "hasActiveConnection": true,
      "provider": "google",
      "email": "user@example.com",
      "status": "active"
    },
    "subscribed": [],
    "popular": {
      "teams": [],
      "leagues": [],
      "tournaments": []
    }
  }
}
```

## 12. Search and Ranking Design

### Suggestion dropdown behavior
The live dropdown should:
- be query-first, not filter-first
- show a single flat list ordered by relevance
- render each row as:
  - entity name with matched characters emphasized
  - gray smaller description text
  - small logo on the side
- support keyboard navigation and enter-to-open or enter-to-subscribe patterns

### Full results page behavior
The results page should:
- group matches into rails or sections like streaming-service browsing
- prioritize teams and leagues first because they are the current highest-interest entities
- allow subscription directly from the card without forcing navigation to detail
- preserve click-to-open on the main card body

### Ranking inputs
Use a weighted blend of:
- exact match
- prefix match
- token overlap
- current popularity score
- subscribed/popular bias only on home, not search correctness ranking

## 13. Subscription and Sync Lifecycle

### Happy path
1. user signs in
2. user connects Google Calendar
3. user searches for an entity
4. user taps Subscribe on a card
5. backend creates subscription
6. backend queues initial sync
7. sync job creates future calendar events
8. home and dashboard show the new subscribed card

### Unsubscribe path
1. user clicks Unsubscribe on a subscribed card
2. frontend confirms intent
3. backend marks subscription inactive
4. backend queues cleanup for future synced events
5. home/dashboard update immediately after success

### Incremental update path
1. fixture data changes from scraper/provider
2. affected entity subscriptions are identified
3. incremental sync jobs are queued
4. provider events are updated/deleted as needed
5. sync status is written back to subscription and connection summaries

## 14. Migration Plan From Current UI

### Current frontend assets to reuse
- existing grouped search page concepts from `SearchPage.tsx`
- existing suggestion behavior from `SearchBar.tsx`
- existing grouped section rendering concepts from `Section.tsx`
- existing fixture list concepts from `GameSection.tsx`
- existing route shell from `App.tsx`

### Current backend assets to reuse
- current search logic from `search.controller.ts`
- current games retrieval from `games.controller.ts`
- current sports models for teams, leagues, countries, and fixtures
- current popularity analytics from `SearchPopularity`
- current analytics ingest flow from `searchEvent.controller.ts`

### Migration decisions
- do not bolt the new subscription logic into the current `SearchPage` monolith long-term
- introduce feature modules first, then move behavior over incrementally
- keep old export endpoints and UI behind a feature flag during the transition
- repurpose `Dashboard` rather than introducing a second overlapping account page

## 15. Sequencing

### Phase 0: terminology and contract alignment
- finalize canonical subscribable entity types
- finalize subscription policy for unsubscribe cleanup behavior
- finalize whether one or multiple Google connections are supported in first release

### Phase 1: backend `v2` scaffolding
- add `v2.routes.ts`
- add module structure for catalog, entities, subscriptions, connections, sync, home
- add auth/session middleware boundaries

### Phase 2: catalog and entity read APIs
- implement `GET /v2/catalog/suggest`
- implement `GET /v2/catalog/search`
- implement `GET /v2/entities/:type/:id`
- implement `GET /v2/entities/:type/:id/fixtures`
- keep these backed by current Mongo sports data

### Phase 3: account and calendar connection flow
- add login/session completion if not already end-to-end
- add Google OAuth start/callback flow
- persist connection records and encrypted tokens
- expose `GET /v2/calendar-connections`

### Phase 4: subscription write path
- add create/list/delete subscription APIs
- validate duplicates and entity existence
- return sync-queued state on creation

### Phase 5: sync engine
- add sync job model and worker entry points
- implement initial future-fixture sync
- implement incremental resync logic
- add status surfaces for dashboard/home

### Phase 6: frontend discovery refactor
- split existing `SearchPage` into discovery feature pieces
- implement suggestion dropdown according to new UI spec
- implement grouped search results page with subscribe CTA on cards

### Phase 7: frontend subscription surfaces
- repurpose dashboard into subscriptions page
- build calendar connection page and callback page
- update home to show subscribed cards and popular rails
- update entity page to show schedule preview and subscription state

### Phase 8: migration and rollout
- feature-flag the subscription-first flow
- keep legacy manual export flow temporarily for fallback
- collect analytics on connect, subscribe, unsubscribe, and sync errors
- remove legacy export-first UI after stabilization

## 16. Risks and Non-Goals

### Key risks
- OAuth and token lifecycle handling are a materially different backend concern than the current anonymous search flow
- sync correctness depends on reliable mapping between fixtures and provider events
- duplicate subscription handling and reconnect flows can easily create inconsistent UI unless the API stays authoritative
- continuing to mix v1 and v2 logic inside the same files will slow delivery and create regression risk

### Non-goals for this handoff
- no full production relational redesign in this phase
- no multi-provider calendar support beyond designing for it
- no implementation of paid subscriptions, billing, or notification systems
- no replacement of the current sports data ingestion pipeline

## 17. Recommended Delivery Outcome

At the end of this design, the product should feel like:
- search for a team, league, or tournament
- browse visual cards grouped by type
- connect Google Calendar once
- subscribe to an entity in one action
- see subscribed calendars on home and dashboard
- rely on backend sync rather than one-off manual exports

That is the intended implementation target for the repository split in this phase.
