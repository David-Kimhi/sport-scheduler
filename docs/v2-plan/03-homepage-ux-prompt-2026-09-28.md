<!-- Prompt given to GitHub Copilot on 2026-09-28 (sports-scheduler-web). Recovered from VS Code chat history. -->

Improve the first-time user experience of the Sport Scheduler homepage.

The main goal is:

A new visitor should understand within a few seconds that they can choose teams/leagues, see upcoming matches, and add those matches to their calendar.

Do not redesign the whole application. Keep the current visual language, colors, cards, responsive behavior, search logic, and game-selection flow unless a change is specifically requested below.

## 1. Improve the hero / brand message
Current tagline:

"Search • Pick • Add to Calendar"

Change the homepage messaging to communicate the actual value more clearly.

Use:

Title:
"Sport Scheduler"

Primary headline/tagline:
"Never miss a game."

Supporting text:
"Pick the teams and leagues you follow, see their upcoming matches, and add them to your calendar."

The supporting text should remain compact and should not make the top section significantly taller.

Update `SiteBrand.tsx` cleanly rather than hardcoding additional text inside `SearchPage.tsx`.

Maintain responsive sizing.

---

## 2. Make the search interaction clearer
The current search input says:

"Search countries, leagues, teams…"

Change it to:

"Find a team or league…"

The input should still support countries internally if the existing search supports them. This is only a UX wording change.

The current button says:

"Search Games"

Change the primary action wording to:

"Show Schedule"

Keep the existing behavior:

- user searches for entities
- user selects teams/leagues/countries as pills
- button becomes available once filters are selected
- clicking it loads the matching games and scrolls to the games section
Do not change the API contract.

---

## 3. Add a useful zero-state
Currently a visitor has to understand the search/filter system before seeing useful content.

When there are no selected filters and the user has not started typing, show a small "Popular" section near the search area.

The purpose is to give users obvious things they can click immediately.

Use the existing `Card`, `Pill`, entity-selection logic, and visual style where possible.

The section should look roughly like:

Popular
[Premier League] [Champions League] [Barcelona] [Real Madrid] [Arsenal]

IMPORTANT:
Do not hardcode fake entity IDs.

Use entities returned by the existing search/API wherever possible.

A reasonable implementation is:

- derive popular entities from the initial API response if it already returns useful popular/ranked entities;
- otherwise perform searches for a small predefined list of names and resolve them using the existing API;
- reuse existing `Entity` objects after resolution.
Keep the implementation simple. Do not introduce a new backend system just for this feature.

Clicking one of these items should behave exactly like selecting an entity from the existing Countries / Leagues / Teams sections.

Hide the Popular section once:

- the user starts typing, or
- at least one filter is selected.

---

## 4. Show useful upcoming games before the user performs a custom search
The homepage should give a first-time visitor some actual football content instead of an empty games section.

Add a lightweight "Upcoming Games" / discovery zero-state.

Prefer:

- games today,
- then tomorrow,
- then the next 7 days.
Do NOT mix this state with the user's custom search results.

The UX should clearly distinguish:

"Upcoming Games"

from:

the results of the user's selected filters.

Use the existing `GameCard` styling.

Keep this implementation simple and avoid duplicating the entire `GameSection` state machine if possible.

If the current API already has an endpoint/query capable of returning upcoming games without filters, use it.

If the backend does NOT support unfiltered upcoming games safely, do not fabricate data or introduce a large frontend workaround. In that case:

- implement items 1–3,
- create the UI component/API hook boundary for upcoming games,
- leave a clear TODO explaining the backend requirement.
Do not fetch an enormous dataset just to generate this section.

---

## 5. Improve empty states
The current game empty-state text:

"No games found. Try using the search or filters to discover games."

Make the states more contextual.

Before a custom search:
"Choose a team or league to build your schedule."

After a search that returned zero results:
"No upcoming games found for this selection."

Keep loading state:
"Searching..."

---

## 6. Improve SEO / page metadata
Update `index.html`.

Keep:

<title>Sport Scheduler</title>

Add an appropriate meta description, for example:

"Find upcoming football matches for your favorite teams and leagues and add them to your calendar with Sport Scheduler."

Also add basic:

- Open Graph title
- Open Graph description
- `theme-color` if appropriate using an existing application color
Do not add unnecessary SEO libraries.

---

## 7. Keep the existing product flow intact
Do not break:

- autocomplete
- Enter-to-select
- Backspace pill removal
- selected filters
- country / league / team sections
- Search/Show Schedule behavior
- scrolling to results
- game selection
- select all
- home/away/both filter
- watchlist
- `.ics` export
- responsive/mobile layout
Do not modify backend APIs unless absolutely required.

---

## 8. Do NOT implement Google Calendar integration in this change
`ExportPopup.tsx` currently contains an "Add to Google Calendar" button that is disabled.

Leave the actual OAuth/integration disabled for now.

However, make the UI honest.

Change the disabled button label to something like:

"Google Calendar — Coming soon"

This prevents the interface from looking broken while keeping the future feature visible.

Keep `.ics` export as the working calendar option.

---

## 9. Refactor only where useful
Avoid turning `SearchPage.tsx` into an even larger component.

If needed, extract small focused components such as:

- `PopularEntities`
- `UpcomingGames`
- `HomepageIntro`
Do not perform unrelated refactoring.

Reuse existing types such as `Entity` and existing API helpers.

---

## 10. Acceptance criteria
After the change, on desktop and mobile:

1. A new visitor immediately sees:

- Sport Scheduler
- "Never miss a game."
- a short explanation of what the site does.
2. The search box says:
"Find a team or league…"
3. The primary action says:
"Show Schedule"
4. With no search/filter active, useful popular team/league options are visible.
5. Clicking a popular option selects it using the normal filter system.
6. The user can reach actual upcoming matches with less effort than before.
7. Search results still work exactly as before.
8. Watchlist and ICS export still work.
9. Google Calendar appears as "Coming soon" rather than as an unexplained disabled feature.
10. `index.html` contains a meaningful meta description.
11. No TypeScript errors, lint errors, or obvious mobile layout regressions are introduced.
Before changing code, inspect the existing components and reuse current behavior instead of creating parallel implementations.

After implementation, summarize:

- files changed,
- UX changes made,
- any backend/API limitation encountered,
- anything intentionally left as a TODO.
