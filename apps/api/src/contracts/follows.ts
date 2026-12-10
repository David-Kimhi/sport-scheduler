import { z } from 'zod';
import type { GameDto } from './football.js';

/**
 * Follows: saved searches (see docs/v2-plan/07-follows-and-search.md).
 * A follow is a rule, not a list of games: up to 5 teams, at most one league,
 * plus filters. Shared by signed-in users (stored) and guests (kept in the browser).
 */

export const MAX_FOLLOW_TEAMS = 5;
export const MAX_FOLLOWS = 30;

export const followFilters = z.object({
  /** Relative to the followed teams; ignored for a league-only follow. */
  venue: z.enum(['home', 'away', 'any']).default('any'),
  competition: z.enum(['league', 'cup', 'any']).default('any'),
  weekendsOnly: z.boolean().default(false),
  /** Kick-off at or after this hour, in the viewer's time zone. */
  fromHour: z.number().int().min(0).max(23).nullable().default(null),
  /**
   * Country code (e.g. "GB-ENG"): only games with a team from that country, e.g. the
   * Champions League games of English clubs. Only for a league follow; ignored with teams.
   */
  country: z.string().regex(/^[A-Z]{2}(-[A-Z]{3})?$/).nullable().default(null),
}).strict();
export type FollowFilters = z.infer<typeof followFilters>;

/** What a follow matches. Also what a guest sends for their calendar. */
export const followRule = z.object({
  teamIds: z.array(z.number().int().positive()).max(MAX_FOLLOW_TEAMS).default([])
    .transform((ids) => [...new Set(ids)].sort((a, b) => a - b)),
  leagueId: z.number().int().positive().nullable().default(null),
  filters: followFilters.default({}),
}).strict().refine((r) => r.teamIds.length > 0 || r.leagueId !== null, {
  message: 'Follow at least one team or a league',
});
export type FollowRule = z.infer<typeof followRule>;

export const followInput = z.object({
  rule: followRule,
  /** Shown in the Following list; the site builds it from the chips, the user may rename. */
  name: z.string().trim().min(1).max(80),
  paused: z.boolean().default(false),
}).strict();
export type FollowInput = z.infer<typeof followInput>;

export const followPatch = z.object({
  rule: followRule.optional(),
  name: z.string().trim().min(1).max(80).optional(),
  paused: z.boolean().optional(),
}).strict();
export type FollowPatch = z.infer<typeof followPatch>;

/** On sign-in the site sends the follows it kept in the browser. */
export const followImport = z.object({
  follows: z.array(followInput).max(MAX_FOLLOWS),
}).strict();

/** Time zone names like "Asia/Jerusalem"; anything Intl doesn't know is refused. */
const timeZone = z.string().max(64).refine((tz) => {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}, 'Unknown time zone');

const range = {
  /** Defaults to now. */
  from: z.coerce.date().optional(),
  /** Defaults to a year after `from` (the rest of the season); at most that. */
  to: z.coerce.date().optional(),
  /** For weekendsOnly / fromHour. */
  tz: timeZone.default('UTC'),
};

export const calendarQuery = z.object(range);
export type CalendarQuery = z.infer<typeof calendarQuery>;

/** Guests: the follows come in the body, because they live in the browser. */
export const guestCalendarBody = z.object({
  ...range,
  follows: z.array(z.object({ id: z.string().max(64), rule: followRule }).strict()).min(1).max(MAX_FOLLOWS),
}).strict();
export type GuestCalendarBody = z.infer<typeof guestCalendarBody>;

// ── Responses ───────────────────────────────────────────────────────────────

export interface FollowDto {
  id: string;
  name: string;
  rule: FollowRule;
  paused: boolean;
  createdAt: string;
}

/** A game in the calendar, with the follows that brought it in. */
export interface CalendarGameDto extends GameDto {
  followIds: string[];
}
