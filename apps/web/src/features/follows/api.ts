import { AUTH_BASE } from "../auth/useUser";
import type { CalendarGame, FollowRule } from "./types";

const FOOTBALL = `${AUTH_BASE}/v1/football`;

export interface TeamHit { id: number; name: string; country: string; national?: true }
export interface CountryHit { code: string; name: string; flag: string }

/** "National team" for teams named after their country, otherwise the country. */
export const teamSub = (t: TeamHit) => (t.national ? "National team" : t.country);
export interface LeagueHit { id: number; name: string; country: string; type: string }

interface SearchArgs { word?: string; teamIds?: number[]; leagueIds?: number[]; countryCodes?: string[]; limit?: number }

/** /search: teams and leagues matching the text; team ids narrow leagues, league ids narrow teams. */
export async function search({ word = "", teamIds = [], leagueIds = [], countryCodes = [], limit = 8 }: SearchArgs, signal?: AbortSignal) {
  const p = new URLSearchParams({ limit: String(limit) });
  if (word) p.set("word", word);
  teamIds.forEach((id) => p.append("team", String(id)));
  leagueIds.forEach((id) => p.append("league", String(id)));
  countryCodes.forEach((c) => p.append("country", c));
  const res = await fetch(`${FOOTBALL}/search?${p}`, { signal });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const d = (await res.json()).data;
  return { countries: (d.countries ?? []) as CountryHit[], teams: d.teams as TeamHit[], leagues: d.leagues as LeagueHit[] };
}

let countriesCache: Promise<CountryHit[]> | null = null;
/** Every country (name, code, flag), fetched once. */
export function allCountries(): Promise<CountryHit[]> {
  countriesCache ??= fetch(`${FOOTBALL}/countries`).then((r) => (r.ok ? r.json() : { data: [] })).then((d) => d.data ?? [])
    .catch(() => { countriesCache = null; return []; });
  return countriesCache;
}

export const viewerTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Upcoming games for follow rules (works signed in or not: the rules travel in the body). */
export async function gamesFor(
  follows: { id: string; rule: FollowRule }[],
  opts: { days?: number; from?: Date; to?: Date } = {},
  signal?: AbortSignal,
): Promise<CalendarGame[]> {
  if (follows.length === 0) return [];
  const from = opts.from ?? new Date();
  const to = opts.to ?? new Date(from.getTime() + (opts.days ?? 366) * 86_400_000);
  const res = await fetch(`${FOOTBALL}/calendar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ follows, tz: viewerTimeZone(), from, to }),
    signal,
  });
  if (!res.ok) throw new Error(`Could not load games (${res.status})`);
  return (await res.json()).data;
}
