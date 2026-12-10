import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Logo } from "../../shared/components/Logo";
import { gamesFor, search, viewerTimeZone, type LeagueHit, type TeamHit } from "./api";
import { useClubColor } from "./clubColor";
import { followsActions, followsReady, useFollows } from "./followsStore";
import { detectCountry, savedCountry, type Country } from "./location";
import { DEFAULT_FILTERS, sameRule, type CalendarGame, type FollowRule } from "./types";
import { GameRow, TopBar, card, page } from "./ui";

/**
 * Home: your games this week, then teams and leagues to follow.
 * Guests get the same page; with no follows yet, "Your upcoming games" asks
 * them to pick a team, and one tap on a team fills it (no account needed).
 */

const UPCOMING_DAYS = 7;
const UPCOMING_SHOWN = 8;

/** Rough country from the time zone, until the visitor shares their location. */
const TZ_COUNTRY: Record<string, string> = {
  "Asia/Jerusalem": "IL", "Asia/Tel_Aviv": "IL", "Europe/London": "GB-ENG", "Europe/Madrid": "ES",
  "Europe/Rome": "IT", "Europe/Berlin": "DE", "Europe/Paris": "FR", "Europe/Amsterdam": "NL", "Europe/Lisbon": "PT",
};

const teamRule = (id: number): FollowRule => ({ teamIds: [id], leagueId: null, filters: DEFAULT_FILTERS });

export default function HomePage() {
  const { mode, follows } = useFollows();
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const active = useMemo(() => follows.filter((f) => !f.paused), [follows]);

  // ── Your upcoming games: the next 7 days of every active follow ──
  const [games, setGames] = useState<CalendarGame[] | null>(null);
  const key = JSON.stringify(active.map((f) => [f.id, f.rule]));
  useEffect(() => {
    if (!followsReady(mode)) return;
    const ctl = new AbortController();
    gamesFor(active.map((f) => ({ id: f.id, rule: f.rule })), { days: UPCOMING_DAYS }, ctl.signal)
      .then(setGames)
      .catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, mode]);

  // ── Popular teams (near you when the time zone says where) and leagues ──
  const [country, setCountry] = useState<Country | null>(savedCountry);
  const countryCode = country?.code ?? TZ_COUNTRY[viewerTimeZone()];
  const [near, setNear] = useState(false);
  const [locating, setLocating] = useState(false);
  async function locateMe() {
    setLocating(true);
    setError(null);
    try { setCountry(await detectCountry()); } catch (e) { setError((e as Error).message); } finally { setLocating(false); }
  }
  const [teams, setTeams] = useState<TeamHit[]>([]);
  const [leagues, setLeagues] = useState<LeagueHit[]>([]);
  useEffect(() => {
    const ctl = new AbortController();
    // national teams carry the country's name; keep clubs here
    const clubs = (ts: TeamHit[]) => ts.filter((t) => t.name !== t.country);
    (async () => {
      const world = await search({ limit: 8 }, ctl.signal);
      const local = countryCode ? await search({ countryCodes: [countryCode], limit: 8 }, ctl.signal) : null;
      // Too few local clubs (or no country): fall back to the most popular worldwide.
      const useLocal = local !== null && clubs(local.teams).length >= 4;
      setNear(useLocal);
      setTeams(clubs(useLocal ? local.teams : world.teams));
      setLeagues(dedupe([...(local?.leagues.slice(0, 4) ?? []), ...world.leagues]));
    })().catch(() => {});
    return () => ctl.abort();
  }, [countryCode]);

  async function toggleTeam(t: TeamHit) {
    setError(null);
    const existing = follows.find((f) => sameRule(f.rule, teamRule(t.id)));
    try {
      if (existing) await followsActions.remove(existing.id);
      else await followsActions.add({ name: t.name, rule: teamRule(t.id) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const shown = games?.slice(0, UPCOMING_SHOWN) ?? [];

  return (
    <div className={page}>
      <TopBar />
      <main className="mx-auto flex max-w-[1120px] flex-col gap-9 px-4 pb-16 sm:px-8">
        <button onClick={() => navigate("/search")}
          className="mx-auto mt-2 flex w-full max-w-[560px] items-center gap-2.5 rounded-full border border-[#E6E9EC] bg-white px-5 py-3.5 text-left text-[15px] text-[#8A96A0] hover:border-[#14202B]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          Search a team or league
        </button>

        <section>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-[19px] font-extrabold">Your upcoming games</h2>
            {active.length > 0 && <Link to="/calendar" className="shrink-0 text-[13px] font-semibold no-underline"><span className="hidden sm:inline">Next {UPCOMING_DAYS} days · Open calendar</span><span className="sm:hidden">Calendar</span> →</Link>}
          </div>
          <div className={`${card} overflow-hidden`}>
            {!followsReady(mode) || (active.length > 0 && games === null) ? (
              <div className="p-6 text-center text-[13px] text-[#6B7A86]">Loading…</div>
            ) : active.length === 0 ? (
              <div className="px-5 py-6 text-center">
                <div className="text-[15px] font-bold">Pick a team to start</div>
                <div className="mt-1 text-[13px] text-[#6B7A86]">Tap + on a team below and its games show up here. No account needed.</div>
              </div>
            ) : shown.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#6B7A86]">No games in the next {UPCOMING_DAYS} days. <Link to="/calendar">See later games</Link></div>
            ) : (
              shown.map((g, i) => <GameRow key={g.id} g={g} first={i === 0} />)
            )}
          </div>
          {games && games.length > UPCOMING_SHOWN && (
            <Link to="/calendar" className="mt-2 block text-center text-[13px] font-semibold no-underline">{games.length - UPCOMING_SHOWN} more this week →</Link>
          )}
        </section>

        {error && <div className="rounded-[12px] bg-[#FDECEA] px-4 py-2.5 text-[13px] text-[#8A1F11]">{error}</div>}

        {teams.length > 0 && (
          <section>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-bold">{near && country ? `Popular in ${country.name}` : near ? "Popular near you" : "Popular teams"}</h2>
              {!country && (
                <button onClick={() => void locateMe()} disabled={locating}
                  className="flex items-center gap-1.5 rounded-full border border-[#DDE2E6] bg-white px-3 py-1.5 text-[12px] font-semibold hover:border-[#14202B] disabled:opacity-60">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
                  {locating ? "Finding you…" : "Use my location"}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(132px,1fr))]">
              {teams.map((t) => (
                <FollowableTeam key={t.id} team={t}
                  followed={follows.some((f) => sameRule(f.rule, teamRule(t.id)))}
                  onToggle={() => void toggleTeam(t)}
                  onOpen={() => navigate(`/search?team=${t.id}`)} />
              ))}
            </div>
          </section>
        )}

        {leagues.length > 0 && (
          <section>
            <h2 className="mb-3 text-[17px] font-bold">Leagues</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(132px,1fr))]">
              {leagues.slice(0, 8).map((l) => (
                <Link key={l.id} to={`/search?league=${l.id}`}
                  className={`${card} flex h-[108px] flex-col items-center justify-center gap-2 px-2 text-center text-[#14202B] no-underline hover:border-[#14202B]`}>
                  <Logo type="league" id={l.id} alt="" className="h-11 w-11 object-contain" />
                  <span className="text-[13px] font-semibold leading-tight">{l.name}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function dedupe(ls: LeagueHit[]) {
  const seen = new Set<number>();
  return ls.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
}

/** A club-coloured team card: tap opens it in search; + follows it (shown on hover with a mouse). */
function FollowableTeam({ team, followed, onToggle, onOpen }: { team: TeamHit; followed: boolean; onToggle: () => void; onOpen: () => void }) {
  const c = useClubColor(team.id);
  return (
    <div className="group relative h-[148px] rounded-[18px]" style={{ background: c.bg, color: c.fg }}>
      <button onClick={onOpen} className="flex h-full w-full flex-col items-center justify-center gap-2.5 px-2 text-center">
        <Logo type="team" id={team.id} name={team.name} alt="" className="h-[60px] w-[60px] object-contain" />
        <span className="text-[14px] font-bold leading-tight">{team.name}</span>
      </button>
      <button onClick={onToggle} aria-label={followed ? `Unfollow ${team.name}` : `Follow ${team.name}`} aria-pressed={followed}
        className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-[15px] font-bold leading-none transition ${
          followed ? "bg-white text-[#14202B]" : "bg-white/25 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"}`}>
        {followed ? "✓" : "+"}
      </button>
    </div>
  );
}
