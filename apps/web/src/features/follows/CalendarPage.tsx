import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../shared/components/Logo";
import { gamesFor } from "./api";
import { useClubColor } from "./clubColor";
import { gameTime } from "./format";
import { useFollows } from "./followsStore";
import type { CalendarGame, Follow } from "./types";
import { TopBar, card, page } from "./ui";

/**
 * My calendar: the games of every active follow, merged.
 * List (the next 60 days, by day) or Week (Mon–Sun, step through weeks).
 * Works signed out too: the follows travel in the request.
 */

type View = "list" | "week";
const DAY = 86_400_000;
const LIST_DAYS = 60;
const NEUTRAL = "#9AA6AF";

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Monday of the week that holds `d`. */
const weekStart = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const longDay = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "short" });
const shortDow = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const monthDay = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long" });

function dayLabel(d: Date) {
  const today = startOfDay(new Date());
  if (d.getTime() === today.getTime()) return "Today";
  if (d.getTime() === addDays(today, 1).getTime()) return "Tomorrow";
  return longDay.format(d);
}

export default function CalendarPage() {
  const { mode, follows } = useFollows();
  const active = useMemo(() => follows.filter((f) => !f.paused), [follows]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [view, setView] = useState<View>(() => (window.innerWidth >= 900 ? "week" : "list"));
  const [week, setWeek] = useState(() => weekStart(new Date()));

  const range = useMemo(() => view === "week"
    ? { from: week, to: addDays(week, 7) }
    : { from: new Date(), to: new Date(Date.now() + LIST_DAYS * DAY) }, [view, week]);

  const [games, setGames] = useState<CalendarGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(active.map((f) => [f.id, f.rule]));
  useEffect(() => {
    if (mode === "loading") return;
    const ctl = new AbortController();
    setGames(null);
    setError(null);
    gamesFor(active.map((f) => ({ id: f.id, rule: f.rule })), range, ctl.signal)
      .then(setGames)
      .catch((e: Error) => { if (e.name !== "AbortError") setError(e.message); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, range, mode]);

  // A game shows while at least one of its follows is shown.
  const shown = useMemo(() => (games ?? []).filter((g) => g.followIds.some((id) => !hidden.has(id))), [games, hidden]);
  const byId = useMemo(() => new Map(follows.map((f) => [f.id, f])), [follows]);
  const firstFollow = (g: CalendarGame) => byId.get(g.followIds.find((id) => !hidden.has(id)) ?? g.followIds[0]);
  const toggle = (id: string) => setHidden((h) => {
    const n = new Set(h);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const days = useMemo(() => {
    const m = new Map<string, { date: Date; games: CalendarGame[] }>();
    if (view === "week") for (let i = 0; i < 7; i++) { const d = addDays(week, i); m.set(dayKey(d), { date: d, games: [] }); }
    for (const g of shown) {
      const d = startOfDay(new Date(g.date));
      const k = dayKey(d);
      if (!m.has(k)) m.set(k, { date: d, games: [] });
      m.get(k)!.games.push(g);
    }
    return [...m.values()];
  }, [shown, view, week]);

  const noFollows = mode !== "loading" && active.length === 0;

  return (
    <div className={page}>
      <TopBar />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 pb-16 sm:px-8 lg:flex-row lg:items-start">
        {/* Follows: tap to hide or show their games */}
        {active.length > 0 && (
          <aside className="lg:sticky lg:top-4 lg:w-[240px] lg:shrink-0 lg:pt-[60px]">
            <div className="mb-2 hidden px-2 text-[12px] font-semibold text-[#6B7A86] lg:block">Follows</div>
            <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
              {active.map((f) => <FollowToggle key={f.id} follow={f} hidden={hidden.has(f.id)} onClick={() => toggle(f.id)} />)}
            </div>
            <Link to="/following" className="mt-3 hidden px-2 text-[12px] font-semibold lg:block">Manage follows →</Link>
          </aside>
        )}

        <section className="min-w-0 flex-1">
          <div className="mb-4 mt-2 flex flex-wrap items-center gap-2">
            <h1 className="mr-auto text-[22px] font-extrabold tracking-tight">
              {view === "week" ? `${monthDay.format(week)} – ${monthDay.format(addDays(week, 6))}` : "Calendar"}
            </h1>
            {view === "week" && (
              <div className="flex items-center gap-1">
                <button aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[16px]">‹</button>
                <button onClick={() => setWeek(weekStart(new Date()))} className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold">This week</button>
                <button aria-label="Next week" onClick={() => setWeek(addDays(week, 7))} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[16px]">›</button>
              </div>
            )}
            <div className="flex rounded-full bg-[#E9ECEF] p-[3px]">
              {(["list", "week"] as View[]).map((v) => (
                <button key={v} onClick={() => setView(v)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold capitalize ${view === v ? "bg-white shadow-[0_1px_2px_rgba(20,32,43,0.15)]" : ""}`}>
                  {v}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="mb-3 rounded-[12px] bg-[#FDECEA] px-4 py-2.5 text-[13px] text-[#8A1F11]">{error}</div>}

          {noFollows ? (
            <div className={`${card} p-8 text-center`}>
              <div className="text-[16px] font-bold">Your calendar is empty</div>
              <p className="mt-1 text-[13px] text-[#6B7A86]">Follow a team or a league and its games show up here.</p>
              <Link to="/search" className="mt-4 inline-block rounded-full bg-[#14202B] px-5 py-2.5 text-[14px] font-bold text-white no-underline">Find a team</Link>
            </div>
          ) : games === null ? (
            <p className="text-[14px] text-[#6B7A86]">Loading games…</p>
          ) : view === "list" ? (
            <div className="flex flex-col gap-5">
              {days.length === 0 && <div className={`${card} p-6 text-center text-[13px] text-[#6B7A86]`}>No games in the next {LIST_DAYS} days.</div>}
              {days.map((d) => (
                <div key={dayKey(d.date)}>
                  <div className="px-1 pb-2 text-[13px] font-bold text-[#6B7A86]">{dayLabel(d.date)}</div>
                  <div className={`${card} overflow-hidden`}>
                    {d.games.map((g, i) => <ListGame key={g.id} g={g} follow={firstFollow(g)} first={i === 0} />)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="grid min-w-[900px] grid-cols-7 gap-2.5">
                {days.map((d) => {
                  const today = dayKey(d.date) === dayKey(new Date());
                  return (
                    <div key={dayKey(d.date)} className="flex min-h-[420px] flex-col gap-2">
                      <div className="flex items-baseline gap-1.5 px-1 pb-1">
                        <span className="text-[12px] font-semibold text-[#6B7A86]">{shortDow.format(d.date)}</span>
                        <span className={`rounded-full px-[7px] text-[18px] font-extrabold ${today ? "bg-[#14202B] text-white" : ""}`}>{d.date.getDate()}</span>
                      </div>
                      {d.games.map((g) => <WeekGame key={g.id} g={g} follow={firstFollow(g)} />)}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

/** A follow's colour: its first team's, or neutral for a whole league. */
function useFollowColor(follow: Follow | undefined) {
  const teamId = follow?.rule.teamIds[0];
  const c = useClubColor(teamId ?? 0);
  return teamId === undefined ? NEUTRAL : c.bg;
}

function FollowToggle({ follow, hidden, onClick }: { follow: Follow; hidden: boolean; onClick: () => void }) {
  const color = useFollowColor(follow);
  const teamId = follow.rule.teamIds[0];
  return (
    <button onClick={onClick} aria-pressed={!hidden}
      className={`flex shrink-0 items-center gap-2.5 rounded-[14px] border px-2.5 py-2 text-left text-[13px] font-semibold transition lg:border-transparent ${
        hidden ? "border-[#E6E9EC] opacity-45" : "border-[#E6E9EC] bg-white"}`}>
      {teamId !== undefined
        ? <Logo type="team" id={teamId} alt="" className="h-6 w-6 object-contain" />
        : <Logo type="league" id={follow.rule.leagueId!} alt="" className="h-6 w-6 object-contain" />}
      <span className="max-w-[180px] truncate lg:flex-1">{follow.name}</span>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
    </button>
  );
}

function Team({ id, name, size }: { id: number; name: string; size: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Logo type="team" id={id} name={name} alt="" className={`${size} shrink-0 object-contain`} />
      <span className="truncate">{name}</span>
    </div>
  );
}

function ListGame({ g, follow, first }: { g: CalendarGame; follow?: Follow; first: boolean }) {
  const color = useFollowColor(follow);
  return (
    <div className={`flex items-center gap-3 px-4 py-3 ${first ? "" : "border-t border-[#EEF0F2]"}`}>
      <span className="w-1 self-stretch rounded-full" style={{ background: color }} />
      <div className="w-[64px] shrink-0 whitespace-nowrap text-[13px] font-bold">{gameTime(g.date)}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-[14px] font-semibold sm:flex-row sm:items-center sm:gap-4">
        <div className="sm:w-[42%]"><Team id={g.home_id} name={g.home} size="h-[22px] w-[22px]" /></div>
        <div className="sm:w-[42%]"><Team id={g.away_id} name={g.away} size="h-[22px] w-[22px]" /></div>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-[12px] text-[#6B7A86]">
        <span className="hidden md:inline">{g.league}</span>
        <Logo type="league" id={g.league_id} alt={g.league} className="h-5 w-5 object-contain" />
      </div>
    </div>
  );
}

function WeekGame({ g, follow }: { g: CalendarGame; follow?: Follow }) {
  const color = useFollowColor(follow);
  return (
    <div className={`${card} px-2.5 pb-2.5 pt-2`} style={{ borderTop: `3px solid ${color}` }}>
      <div className="text-[11px] font-bold">{gameTime(g.date)}</div>
      <div className="mt-2 flex flex-col gap-1.5 text-[13px] font-semibold">
        <Team id={g.home_id} name={g.home} size="h-5 w-5" />
        <Team id={g.away_id} name={g.away} size="h-5 w-5" />
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#6B7A86]">
        <Logo type="league" id={g.league_id} alt="" className="h-3.5 w-3.5 object-contain" />
        <span className="truncate">{g.league}</span>
      </div>
    </div>
  );
}
