/** Mirrors apps/api/src/contracts/follows.ts. */

export const MAX_FOLLOW_TEAMS = 5;
export const MAX_FOLLOWS = 30;

export type Venue = "home" | "away" | "any";
export type Competition = "league" | "cup" | "any";

export interface FollowFilters {
  venue: Venue;
  competition: Competition;
  weekendsOnly: boolean;
  fromHour: number | null;
  /** Country code: only games with a team from it (league follows only). Older follows lack it. */
  country?: string | null;
}

export interface FollowRule {
  teamIds: number[];
  leagueId: number | null;
  filters: FollowFilters;
}

export interface Follow {
  id: string;
  name: string;
  rule: FollowRule;
  paused: boolean;
  createdAt: string;
}

export interface FollowInput {
  name: string;
  rule: FollowRule;
  paused?: boolean;
}

export interface CalendarGame {
  id: number;
  date: string;
  league: string;
  league_id: number;
  home: string;
  home_id: number;
  away: string;
  away_id: number;
  round: string;
  venueName: string | null;
  followIds: string[];
}

export const DEFAULT_FILTERS: FollowFilters = { venue: "any", competition: "any", weekendsOnly: false, fromHour: null, country: null };

/** Same teams (any order), league and filters. */
export function sameRule(a: FollowRule, b: FollowRule) {
  const ids = (r: FollowRule) => [...r.teamIds].sort((x, y) => x - y).join();
  return a.leagueId === b.leagueId && ids(a) === ids(b) && JSON.stringify(normFilters(a.filters)) === JSON.stringify(normFilters(b.filters));
}

function normFilters(f: FollowFilters): FollowFilters {
  return { venue: f.venue, competition: f.competition, weekendsOnly: f.weekendsOnly, fromHour: f.fromHour, country: f.country ?? null };
}

/** "Home · Cups · Weekends · From 19:00", or "" with no filters. */
export function describeFilters(rule: FollowRule): string {
  const f = rule.filters;
  const bits: string[] = [];
  if (f.venue !== "any" && rule.teamIds.length) bits.push(f.venue === "home" ? "Home games" : "Away games");
  if (f.competition !== "any") bits.push(f.competition === "league" ? "League games" : "Cups");
  if (f.weekendsOnly) bits.push("Weekends");
  if (f.fromHour !== null) bits.push(`From ${String(f.fromHour).padStart(2, "0")}:00`);
  return bits.join(" · ");
}

/** The search page URL for a rule (Following → Edit opens it). */
export function ruleToParams(rule: FollowRule, extra: Record<string, string> = {}): URLSearchParams {
  const p = new URLSearchParams();
  rule.teamIds.forEach((id) => p.append("team", String(id)));
  if (rule.leagueId !== null) p.set("league", String(rule.leagueId));
  const f = rule.filters;
  if (f.venue !== "any") p.set("venue", f.venue);
  if (f.competition !== "any") p.set("comp", f.competition);
  if (f.weekendsOnly) p.set("wk", "1");
  if (f.fromHour !== null) p.set("from", String(f.fromHour));
  if (f.country) p.set("country", f.country);
  Object.entries(extra).forEach(([k, v]) => p.set(k, v));
  return p;
}
