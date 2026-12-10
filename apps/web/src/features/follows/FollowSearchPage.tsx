import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Logo } from "../../shared/components/Logo";
import { allCountries, gamesFor, search, teamSub, type CountryHit, type LeagueHit, type TeamHit } from "./api";
import { followsActions, useFollows } from "./followsStore";
import { MAX_FOLLOW_TEAMS, describeFilters, ruleToParams, sameRule, type CalendarGame, type Competition, type FollowRule, type Venue } from "./types";
import { GameRow, Segmented, TeamCard, Toast, Toggle, TopBar, card, page } from "./ui";

/**
 * Search → Follow. Up to 5 teams and one league, plus filters; the URL holds the
 * whole search (so it can be shared, and Following → Edit opens it here).
 */

const EVENING_HOUR = 19;
const SHOWN_GAMES = 30;

type Named = { id: number; name: string };

function readRule(p: URLSearchParams): FollowRule {
  const teamIds = [...new Set(p.getAll("team").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX_FOLLOW_TEAMS);
  const league = Number(p.get("league"));
  const venue = p.get("venue");
  const comp = p.get("comp");
  const from = p.get("from");
  return {
    teamIds,
    leagueId: Number.isInteger(league) && league > 0 ? league : null,
    filters: {
      venue: venue === "home" || venue === "away" ? venue : "any",
      competition: comp === "league" || comp === "cup" ? comp : "any",
      weekendsOnly: p.get("wk") === "1",
      fromHour: from !== null && /^\d{1,2}$/.test(from) && Number(from) < 24 ? Number(from) : null,
      country: /^[A-Z]{2}(-[A-Z]{3})?$/.test(p.get("country") ?? "") ? p.get("country") : null,
    },
  };
}

/** "Beitar Jerusalem + Maccabi Tel Aviv · Ligat Ha'al", or "UEFA Champions League · England teams" */
function autoName(teams: Named[], league: Named | null, country: CountryHit | null) {
  const t = teams.length > 2 ? `${teams[0].name} + ${teams.length - 1} more` : teams.map((x) => x.name).join(" + ");
  const c = !teams.length && country ? `${country.name} teams` : "";
  return [t, league?.name, c].filter(Boolean).join(" · ");
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function FollowSearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { follows } = useFollows();
  const rule = useMemo(() => readRule(params), [params]);
  const editId = params.get("edit");
  const editing = editId ? follows.find((f) => f.id === editId) : undefined;

  // Names for the ids in the URL (picked ones are known; shared links are looked up).
  const [names, setNames] = useState<{ team: Map<number, string>; league: Map<number, string> }>({ team: new Map(), league: new Map() });
  const learn = useCallback((teams: Named[], leagues: Named[]) => {
    setNames((n) => {
      const team = new Map(n.team), league = new Map(n.league);
      teams.forEach((t) => team.set(t.id, t.name));
      leagues.forEach((l) => league.set(l.id, l.name));
      return { team, league };
    });
  }, []);
  useEffect(() => {
    const missingTeams = rule.teamIds.filter((id) => !names.team.has(id));
    const missingLeague = rule.leagueId !== null && !names.league.has(rule.leagueId) ? [rule.leagueId] : [];
    if (missingTeams.length) void search({ teamIds: missingTeams, limit: MAX_FOLLOW_TEAMS }).then((r) => learn(r.teams, []));
    if (missingLeague.length) void search({ leagueIds: missingLeague, limit: 1 }).then((r) => learn([], r.leagues));
  }, [rule.teamIds, rule.leagueId, names, learn]);

  const teams: Named[] = rule.teamIds.map((id) => ({ id, name: names.team.get(id) ?? "…" }));
  const league: Named | null = rule.leagueId === null ? null : { id: rule.leagueId, name: names.league.get(rule.leagueId) ?? "…" };

  const setRule = (next: FollowRule) => setParams(ruleToParams(next, editId ? { edit: editId } : {}), { replace: true });
  const setFilters = (patch: Partial<FollowRule["filters"]>) => setRule({ ...rule, filters: { ...rule.filters, ...patch } });

  // ── Typing: teams and leagues matching the text ──
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const word = useDebounced(text.trim(), 200);
  const EMPTY = { countries: [] as CountryHit[], teams: [] as TeamHit[], leagues: [] as LeagueHit[] };
  const [hits, setHits] = useState(EMPTY);
  // A country narrows the suggestions to its leagues and teams (and the international
  // cups they play in). It only helps finding; a follow is still teams and a league.
  const [countryList, setCountryList] = useState<CountryHit[]>([]);
  useEffect(() => { void allCountries().then(setCountryList); }, []);
  const country = (rule.filters.country && countryList.find((c) => c.code === rule.filters.country)) || null;
  const setCountry = (c: CountryHit | null) => setFilters({ country: c?.code ?? null });
  useEffect(() => {
    if (!focused || (!word && rule.leagueId === null && !rule.filters.country)) { setHits(EMPTY); return; }
    const ctl = new AbortController();
    // With a league picked, suggest its teams (also with no text).
    search({
      word,
      leagueIds: rule.leagueId !== null ? [rule.leagueId] : [],
      countryCodes: rule.filters.country ? [rule.filters.country] : [],
      limit: word ? 8 : 12,
    }, ctl.signal)
      .then((r) => setHits({
        // Typing a country's name always offers it (picking one replaces the current one).
        // ("World" has no code: it isn't a country to pick.)
        countries: word ? r.countries.filter((c) => c.code && c.code !== rule.filters.country).slice(0, 4) : [],
        teams: r.teams.filter((t) => !rule.teamIds.includes(t.id)),
        // In a country, the most popular few (its top league, the Champions League…),
        // so its teams still show without scrolling; typing searches them all.
        leagues: rule.leagueId !== null ? [] : country && !word ? r.leagues.slice(0, 5) : r.leagues,
      }))
      .catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- EMPTY is a constant shape
  }, [word, focused, rule.leagueId, rule.teamIds, rule.filters.country]);
  const pickCountry = (c: CountryHit) => { setCountry(c); setText(""); };

  const full = rule.teamIds.length >= MAX_FOLLOW_TEAMS;
  const addTeam = (t: TeamHit) => {
    if (full) return;
    learn([t], []);
    setRule({ ...rule, teamIds: [...rule.teamIds, t.id] });
    setText("");
  };
  const pickLeague = (l: LeagueHit | Named) => {
    learn([], [l]);
    setRule({ ...rule, leagueId: l.id });
    setText("");
  };

  // ── Competitions the picked teams play in (or popular ones before any pick) ──
  const [leagueOptions, setLeagueOptions] = useState<LeagueHit[]>([]);
  const [popularTeams, setPopularTeams] = useState<TeamHit[]>([]);
  // "Premier League" exists in several countries: name the country when a name repeats.
  const sharedNames = useMemo(() => {
    const seen = new Map<string, number>();
    leagueOptions.forEach((l) => seen.set(l.name, (seen.get(l.name) ?? 0) + 1));
    return new Set([...seen].filter(([, n]) => n > 1).map(([name]) => name));
  }, [leagueOptions]);
  useEffect(() => {
    const ctl = new AbortController();
    search({ teamIds: rule.teamIds, limit: 12 }, ctl.signal)
      .then((r) => {
        setLeagueOptions(r.leagues);
        if (rule.teamIds.length === 0) setPopularTeams(r.teams);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [rule.teamIds]);

  // ── The games this search matches ──
  // With teams picked, the country only helped finding them; it isn't part of the follow.
  const saved: FollowRule = rule.teamIds.length && rule.filters.country ? { ...rule, filters: { ...rule.filters, country: null } } : rule;
  const valid = rule.teamIds.length > 0 || rule.leagueId !== null;
  const [games, setGames] = useState<CalendarGame[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    if (!valid) { setGames(null); return; }
    const ctl = new AbortController();
    setGames(null);
    gamesFor([{ id: "search", rule: saved }], {}, ctl.signal).then(setGames).catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `saved` is derived from `rule`
  }, [rule, valid]);

  // ── Follow ──
  const existing = follows.find((f) => sameRule(f.rule, saved));
  const [toast, setToast] = useState<{ text: string; followId?: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const name = autoName(teams, league, country);
  // A shared link's names are still loading: don't save "…" as the follow's name.
  const namesReady = teams.every((t) => names.team.has(t.id)) && (rule.leagueId === null || names.league.has(rule.leagueId));

  async function onFollow() {
    setBusy(true);
    try {
      if (editing) {
        await followsActions.update(editing.id, { rule: saved });
        navigate("/following");
      } else if (existing) {
        await followsActions.remove(existing.id);
        setToast({ text: `Unfollowed ${existing.name}` });
      } else {
        const f = await followsActions.add({ name, rule: saved });
        setToast({ text: `Following ${f.name}`, followId: f.id });
      }
    } catch (e) {
      setToast({ text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const closeToast = useCallback(() => setToast(null), []);
  const inputRef = useRef<HTMLInputElement>(null);
  const filterText = describeFilters(rule);
  const nextOf = (teamId: number) => games?.find((g) => g.home_id === teamId || g.away_id === teamId);

  return (
    <div className={page}>
      <TopBar />
      <main className="mx-auto max-w-[1120px] px-4 pb-40 sm:px-8">
        {editing && (
          <div className="mt-3 rounded-[12px] bg-[#DCEBF2] px-4 py-2.5 text-[13px]">
            Editing <b>{editing.name}</b>. Change the search, then save.
          </div>
        )}

        {/* Search box with team and league chips */}
        <div className="relative mt-3">
          <div
            className="flex min-h-[50px] flex-wrap items-center gap-1.5 rounded-[25px] border border-[#E6E9EC] bg-white px-2 py-1.5 focus-within:border-[#14202B]"
            onClick={() => inputRef.current?.focus()}
          >
            {teams.map((t) => (
              <span key={t.id} className="flex items-center gap-1.5 rounded-full bg-[#F1F3F5] py-0.5 pl-1 pr-1 text-[13px] font-semibold">
                <Logo type="team" id={t.id} name={t.name} alt="" className="h-[22px] w-[22px] object-contain" />
                {t.name}
                <button aria-label={`Remove ${t.name}`} onClick={() => setRule({ ...rule, teamIds: rule.teamIds.filter((x) => x !== t.id) })} className="px-1 text-[15px] leading-none text-[#6B7A86]">×</button>
              </span>
            ))}
            {country && (
              <span className="flex items-center gap-1.5 rounded-full border border-[#DDE2E6] py-0.5 pl-1 pr-1 text-[13px] font-semibold">
                <img src={country.flag} alt="" className="h-[18px] w-[24px] rounded-[3px] object-cover" />
                {country.name}
                <button aria-label={`Stop searching in ${country.name}`} onClick={() => setCountry(null)} className="px-1 text-[15px] leading-none text-[#6B7A86]">×</button>
              </span>
            )}
            {league && (
              <span className="flex items-center gap-1.5 rounded-full bg-[#14202B] py-0.5 pl-1 pr-1 text-[13px] font-semibold text-white">
                <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-white"><Logo type="league" id={league.id} alt="" className="h-4 w-4 object-contain" /></span>
                {league.name}
                <button aria-label={`Remove ${league.name}`} onClick={() => setRule({ ...rule, leagueId: null })} className="px-1 text-[15px] leading-none text-[#C9D3DA]">×</button>
              </span>
            )}
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => { setText(e.target.value); setFocused(true); }}
              onFocus={() => setFocused(true)}
              // Late, so a click in the dropdown lands first; and only if focus didn't come
              // straight back (removing a chip refocuses the box).
              onBlur={() => setTimeout(() => { if (document.activeElement !== inputRef.current) setFocused(false); }, 150)}
              placeholder={full ? `${MAX_FOLLOW_TEAMS} teams is the most` : teams.length || league ? `Add team (${teams.length}/${MAX_FOLLOW_TEAMS})` : country ? `Teams and leagues in ${country.name}` : "Search a country, league or team"}
              disabled={full}
              className="min-w-[140px] flex-1 bg-transparent px-2 py-1.5 text-[15px] outline-none placeholder:text-[#8A96A0]"
            />
          </div>

          {focused && (hits.countries.length > 0 || hits.teams.length > 0 || hits.leagues.length > 0) && (
            <div className={`${card} absolute left-0 right-0 top-full z-40 mt-2 max-h-[60vh] overflow-auto p-2 shadow-lg`}>
              {hits.countries.length > 0 && <div className="px-2 pb-1 pt-1 text-[11px] font-semibold text-[#6B7A86]">Countries</div>}
              {hits.countries.map((c) => (
                <button key={`c${c.code}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pickCountry(c)} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-[#F4F5F7]">
                  <img src={c.flag} alt="" className="h-5 w-7 rounded-[3px] object-cover" />
                  <span className="flex-1 text-[14px] font-semibold">{c.name}</span>
                  <span className="text-[12px] text-[#6B7A86]">Leagues and teams →</span>
                </button>
              ))}
              {hits.leagues.length > 0 && <div className="px-2 pb-1 pt-2 text-[11px] font-semibold text-[#6B7A86]">{country && !word ? `Leagues in ${country.name}` : "Leagues"}</div>}
              {hits.leagues.map((l) => (
                <button key={`l${l.id}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pickLeague(l)} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-[#F4F5F7]">
                  <Logo type="league" id={l.id} alt="" className="h-7 w-7 object-contain" />
                  <span className="flex-1 text-[14px] font-semibold">{l.name}</span>
                  <span className="text-[12px] text-[#6B7A86]">{l.country}</span>
                </button>
              ))}
              {hits.teams.length > 0 && <div className="px-2 pb-1 pt-2 text-[11px] font-semibold text-[#6B7A86]">{league && !word ? `${league.name} teams` : country && !word ? `Teams in ${country.name}` : "Teams"}</div>}
              {hits.teams.map((t) => (
                <button key={`t${t.id}`} onMouseDown={(e) => e.preventDefault()} onClick={() => addTeam(t)} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-[#F4F5F7]">
                  <Logo type="team" id={t.id} name={t.name} alt="" className="h-7 w-7 object-contain" />
                  <span className="flex-1 text-[14px] font-semibold">{t.name}</span>
                  <span className="text-[12px] text-[#6B7A86]">{teamSub(t)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* One league: those the picked teams play in */}
        {league === null && leagueOptions.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {leagueOptions.map((l) => (
              <button key={l.id} onClick={() => pickLeague(l)} title={`${l.name} (${l.country})`} className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#E1E5E9] bg-white py-1 pl-1 pr-3 text-[12px] font-semibold hover:border-[#14202B]">
                <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-white"><Logo type="league" id={l.id} alt="" className="h-4 w-4 object-contain" /></span>
                {l.name}
                {sharedNames.has(l.name) && <span className="font-normal text-[#6B7A86]">· {l.country}</span>}
              </button>
            ))}
          </div>
        )}

        {valid && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {teams.length > 0 && (
              <Segmented<Venue> value={rule.filters.venue} onChange={(venue) => setFilters({ venue })}
                options={[["home", "Home"], ["away", "Away"], ["any", "Both"]]} />
            )}
            <Segmented<Competition> value={rule.filters.competition} onChange={(competition) => setFilters({ competition })}
              options={[["league", "League"], ["cup", "Cups"], ["any", "All"]]} />
            <Toggle on={rule.filters.weekendsOnly} onClick={() => setFilters({ weekendsOnly: !rule.filters.weekendsOnly })}>Weekends</Toggle>
            <Toggle on={rule.filters.fromHour !== null} onClick={() => setFilters({ fromHour: rule.filters.fromHour === null ? EVENING_HOUR : null })}>From {EVENING_HOUR}:00</Toggle>
          </div>
        )}

        {/* The picked teams, in their colours */}
        {teams.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
            {teams.map((t) => {
              const g = nextOf(t.id);
              return (
                <TeamCard key={t.id} id={t.id} name={t.name}
                  sub={g ? `Next: ${new Date(g.date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}` : undefined}
                  onRemove={() => setRule({ ...rule, teamIds: rule.teamIds.filter((x) => x !== t.id) })} />
              );
            })}
          </div>
        )}

        {!valid && popularTeams.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-[16px] font-bold">Popular teams</h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
              {popularTeams.slice(0, 10).map((t) => (
                <button key={t.id} onClick={() => addTeam(t)} className="text-left"><TeamCard id={t.id} name={t.name} sub={teamSub(t)} /></button>
              ))}
            </div>
          </section>
        )}

        {valid && (
          <section className="mt-6">
            <div className="mb-2.5 flex items-baseline justify-between px-1">
              <h2 className="text-[15px] font-bold">{games === null ? "Loading games…" : `${games.length} upcoming ${games.length === 1 ? "game" : "games"} this season`}</h2>
            </div>
            <div className={`${card} overflow-hidden`}>
              {games?.length === 0 && <div className="p-6 text-center text-[13px] text-[#6B7A86]">No games match this search.</div>}
              {(showAll ? games : games?.slice(0, SHOWN_GAMES))?.map((g, i) => <GameRow key={g.id} g={g} first={i === 0} />)}
            </div>
            {games && games.length > SHOWN_GAMES && !showAll && (
              <button onClick={() => setShowAll(true)} className="mx-auto mt-3 block rounded-full border border-[#DDE2E6] bg-white px-4 py-2 text-[13px] font-semibold">Show all {games.length}</button>
            )}
          </section>
        )}
      </main>

      {/* Follow bar */}
      {valid && (
        <div className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-[720px] items-center gap-3 rounded-[22px] bg-[#14202B] py-3 pl-5 pr-3 text-white shadow-[0_8px_24px_rgba(20,32,43,0.25)]">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-bold">{editing ? editing.name : existing ? existing.name : name}</div>
            <div className="mt-0.5 truncate text-[12px] text-[#B9C6CF]">
              {[filterText || "All games", games ? `${games.length} games` : null].filter(Boolean).join(" · ")}
            </div>
          </div>
          {editing && <button onClick={() => navigate("/following")} className="rounded-full px-3 py-2.5 text-[13px] font-semibold text-[#B9C6CF]">Cancel</button>}
          <button
            onClick={onFollow}
            disabled={busy || (!editing && !existing && !namesReady)}
            className={`whitespace-nowrap rounded-full px-5 py-2.5 text-[14px] font-bold text-[#14202B] disabled:opacity-60 ${existing && !editing ? "bg-[#DCEBF2]" : "bg-white"}`}
          >
            {editing ? "Save changes" : existing ? "Following ✓" : "Follow"}
          </button>
        </div>
      )}

      {toast && (
        <Toast
          text={toast.text}
          onClose={closeToast}
          action={toast.followId ? { label: "Edit", onClick: () => {
            const f = follows.find((x) => x.id === toast.followId);
            setRenaming({ id: toast.followId!, name: f?.name ?? name });
            setToast(null);
          } } : undefined}
        />
      )}

      {renaming && <RenameDialog initial={renaming.name} onClose={() => setRenaming(null)}
        onSave={async (n) => { await followsActions.update(renaming.id, { name: n }); setRenaming(null); }} />}
    </div>
  );
}

export function RenameDialog({ initial, onSave, onClose }: { initial: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onClick={onClose}>
      <form
        className={`${card} w-full max-w-[380px] p-5`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (value.trim()) void onSave(value.trim()); }}
      >
        <label className="text-[13px] font-semibold text-[#6B7A86]" htmlFor="follow-name">Name</label>
        <input id="follow-name" autoFocus maxLength={80} value={value} onChange={(e) => setValue(e.target.value)}
          className="mt-1.5 w-full rounded-[12px] border border-[#DDE2E6] px-3 py-2.5 text-[15px] outline-none focus:border-[#14202B]" />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-[13px] font-semibold">Cancel</button>
          <button type="submit" className="rounded-full bg-[#14202B] px-4 py-2 text-[13px] font-bold text-white">Save</button>
        </div>
      </form>
    </div>
  );
}
