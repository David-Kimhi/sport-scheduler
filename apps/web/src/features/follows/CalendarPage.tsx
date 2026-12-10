import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../shared/components/Logo";
import { gamesFor } from "./api";
import { useClubColor } from "./clubColor";
import { gameTime } from "./format";
import { followsReady, useFollows } from "./followsStore";
import type { CalendarGame, Follow } from "./types";
import { TopBar, card, page } from "./ui";

/**
 * My calendar: the games of every active follow, merged.
 * List (the next 60 days, by day), Week (Mon–Sun) or Month (a grid of weeks).
 * Works signed out too: the follows travel in the request.
 */

type View = "list" | "week" | "month";
/** Games listed per day in the month grid before "+N more". */
const MONTH_SHOWN = 3;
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
const monthYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
/** The Monday-to-Sunday weeks that cover a month (5 or 6 weeks). */
function monthGrid(month: Date) {
  const from = weekStart(month);
  const to = addDays(weekStart(addDays(addMonths(month, 1), -1)), 7);
  return { from, to };
}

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
  const [month, setMonth] = useState(() => firstOfMonth(new Date()));
  /** From the month grid: open a day's week. */
  const openWeek = (d: Date) => { setWeek(weekStart(d)); setView("week"); };

  const range = useMemo(() => view === "week" ? { from: week, to: addDays(week, 7) }
    : view === "month" ? monthGrid(month)
    : { from: new Date(), to: new Date(Date.now() + LIST_DAYS * DAY) }, [view, week, month]);

  const [games, setGames] = useState<CalendarGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(active.map((f) => [f.id, f.rule]));
  useEffect(() => {
    if (!followsReady(mode)) return;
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
    if (view !== "list") {
      // every day of the grid, also those without games
      for (let d = range.from; d < range.to; d = addDays(d, 1)) m.set(dayKey(d), { date: d, games: [] });
    }
    for (const g of shown) {
      const d = startOfDay(new Date(g.date));
      const k = dayKey(d);
      if (!m.has(k)) m.set(k, { date: d, games: [] });
      m.get(k)!.games.push(g);
    }
    return [...m.values()];
  }, [shown, view, range]);

  const noFollows = followsReady(mode) && active.length === 0;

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
              {view === "week" ? `${monthDay.format(week)} – ${monthDay.format(addDays(week, 6))}`
                : view === "month" ? monthYear.format(month) : "Calendar"}
            </h1>
            {view === "week" && (
              <div className="flex items-center gap-1">
                <button aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[16px]">‹</button>
                <button onClick={() => setWeek(weekStart(new Date()))} className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold">This week</button>
                <button aria-label="Next week" onClick={() => setWeek(addDays(week, 7))} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[16px]">›</button>
              </div>
            )}
            {view === "month" && (
              <div className="flex items-center gap-1">
                <button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[16px]">‹</button>
                <button onClick={() => setMonth(firstOfMonth(new Date()))} className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold">This month</button>
                <button aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[16px]">›</button>
              </div>
            )}
            <div className="flex rounded-full bg-[#E9ECEF] p-[3px]">
              {(["list", "week", "month"] as View[]).map((v) => (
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
          ) : view === "month" ? (
            <MonthGrid days={days} month={month} firstFollow={firstFollow} onOpenDay={openWeek} />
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

/**
 * The team a game's card is about: the followed team playing in it, or the home
 * team when the follow is a whole league.
 */
function cardTeams(g: CalendarGame, follow?: Follow) {
  const homeFirst = !follow?.rule.teamIds.length || follow.rule.teamIds.includes(g.home_id) || !follow.rule.teamIds.includes(g.away_id);
  return homeFirst
    ? { team: { id: g.home_id, name: g.home }, other: { id: g.away_id, name: g.away }, home: true }
    : { team: { id: g.away_id, name: g.away }, other: { id: g.home_id, name: g.home }, home: false };
}

/** Week view: a game as a team card in the club colour. */
function WeekGame({ g, follow }: { g: CalendarGame; follow?: Follow }) {
  const { team, other, home } = cardTeams(g, follow);
  const c = useClubColor(team.id);
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-[18px] px-2.5 pb-3 pt-2.5 text-center" style={{ background: c.bg, color: c.fg }}>
      <div className="flex w-full items-center justify-between text-[11px] font-bold opacity-90">
        <span>{gameTime(g.date)}</span>
        <Logo type="league" id={g.league_id} alt={g.league} className="h-4 w-4 rounded-full bg-white/90 object-contain p-[1px]" />
      </div>
      <Logo type="team" id={team.id} name={team.name} alt="" className="h-11 w-11 object-contain" />
      <div className="w-full truncate text-[13px] font-bold leading-tight">{team.name}</div>
      <div className="flex max-w-full items-center gap-1 text-[11px] opacity-85">
        <span className="shrink-0">{home ? "vs" : "at"}</span>
        <Logo type="team" id={other.id} name={other.name} alt="" className="h-4 w-4 shrink-0 object-contain" />
        <span className="truncate">{other.name}</span>
      </div>
    </div>
  );
}

const dowNames = Array.from({ length: 7 }, (_, i) => shortDow.format(new Date(2024, 0, 1 + i))); // 1 Jan 2024 was a Monday

function MonthGrid({ days, month, firstFollow, onOpenDay }: {
  days: { date: Date; games: CalendarGame[] }[];
  month: Date;
  firstFollow: (g: CalendarGame) => Follow | undefined;
  onOpenDay: (d: Date) => void;
}) {
  const todayKey = dayKey(new Date());
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="grid grid-cols-7 border-b border-[#EEF0F2]">
        {dowNames.map((n) => <div key={n} className="px-2 py-2 text-[11px] font-semibold text-[#6B7A86] sm:text-[12px]">{n}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const inMonth = d.date.getMonth() === month.getMonth();
          const today = dayKey(d.date) === todayKey;
          const extra = d.games.length - MONTH_SHOWN;
          const shown = d.games.slice(0, MONTH_SHOWN);
          return (
            <div key={dayKey(d.date)}
              className={`relative flex h-[72px] min-w-0 flex-col sm:h-[124px] ${i % 7 ? "border-l border-[#EEF0F2]" : ""} ${i >= 7 ? "border-t border-[#EEF0F2]" : ""} ${inMonth ? "" : "opacity-40"}`}>
              {shown.length === 0 ? (
                <button onClick={() => onOpenDay(d.date)} aria-label={`Open the week of ${longDay.format(d.date)}`}
                  className="flex flex-1 flex-col items-start p-1 sm:p-1.5">
                  <DayNumber date={d.date} today={today} />
                </button>
              ) : (
                <button onClick={() => onOpenDay(d.date)} aria-label={`${d.games.length} games on ${longDay.format(d.date)}`}
                  className="flex flex-1 flex-col gap-px overflow-hidden text-left">
                  {shown.map((g, k) => (
                    <MonthGame key={g.id} g={g} follow={firstFollow(g)} compact={shown.length > 1} phoneHidden={k > 0}
                      label={k === 0 ? <DayNumber date={d.date} today={today} /> : null} />
                  ))}
                </button>
              )}
              {/* Phones show one game per day; wider screens up to MONTH_SHOWN. */}
              {d.games.length > 1 && (
                <span className="absolute bottom-1 right-1 rounded-full bg-white/90 px-1.5 text-[10px] font-bold text-[#14202B] sm:hidden">+{d.games.length - 1}</span>
              )}
              {extra > 0 && (
                <span className="absolute bottom-1 right-1 hidden rounded-full bg-white/90 px-1.5 text-[11px] font-bold text-[#14202B] sm:inline">+{extra}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayNumber({ date, today }: { date: Date; today: boolean }) {
  return (
    <span className={`inline-block rounded-full px-1.5 text-[12px] font-bold sm:text-[13px] ${today ? "bg-[#14202B] text-white ring-2 ring-white" : ""}`}>
      {date.getDate()}
    </span>
  );
}

/**
 * A game in a month cell: the day (or its share of it) in the club colour of
 * the card's team, with its crest; the opponent and time on wider screens.
 */
function MonthGame({ g, follow, compact, label, phoneHidden }: {
  g: CalendarGame; follow?: Follow; compact: boolean; label: ReactNode; phoneHidden: boolean;
}) {
  const { team, other, home } = cardTeams(g, follow);
  const c = useClubColor(team.id);
  return (
    <div title={`${gameTime(g.date)} ${g.home} – ${g.away} (${g.league})`}
      className={`relative min-h-0 flex-1 items-center justify-center gap-1.5 px-1 ${phoneHidden ? "hidden sm:flex" : "flex"} ${label && compact ? "sm:pl-8" : ""}`} style={{ background: c.bg, color: c.fg }}>
      {label && <span className="absolute left-1 top-1 sm:left-1.5 sm:top-1.5">{label}</span>}
      <Logo type="team" id={team.id} name={team.name} alt={team.name}
        className={`shrink-0 object-contain ${compact ? "mt-3 h-7 w-7 sm:mt-0 sm:h-7 sm:w-7" : "mt-3 h-7 w-7 sm:mt-2 sm:h-12 sm:w-12"}`} />
      <div className={`hidden min-w-0 flex-col text-[10.5px] font-semibold leading-tight lg:flex ${compact ? "" : "mt-2"}`}>
        <span>{gameTime(g.date)}</span>
        <span className="flex items-center gap-1 opacity-85">
          {home ? "vs" : "at"}
          <Logo type="team" id={other.id} name={other.name} alt={other.name} className="h-3.5 w-3.5 shrink-0 object-contain" />
        </span>
      </div>
    </div>
  );
}
