import { useEffect, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { Logo } from "../../shared/components/Logo";
import { useClubColor } from "./clubColor";
import { reloadFollows, useFollows } from "./followsStore";
import { gameDay, gameTime } from "./format";
import type { CalendarGame } from "./types";

/** Shared pieces of the follow pages, in the mockup style (light grey page, white cards, club colours). */

export const page = "min-h-screen bg-[#F4F5F7] text-[#14202B] font-[Inter,system-ui,sans-serif]";
export const card = "rounded-[18px] border border-[#E6E9EC] bg-white";

export function TopBar() {
  const { mode } = useFollows();
  const oval = ({ isActive }: { isActive: boolean }) =>
    `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition ${
      isActive ? "border-[#14202B] bg-[#14202B] text-white" : "border-[#DDE2E6] hover:border-[#14202B]"
    }`;
  return (
    // pr-28 leaves room for the account button fixed in the top-right corner
    <header className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-3 px-4 pb-2 pt-4 pr-28 sm:px-8 sm:pr-32">
      <Link to="/" className="mr-auto text-[17px] font-extrabold tracking-tight text-[#14202B] no-underline">Sport Scheduler</Link>
      <nav className="flex gap-2">
        <NavLink to="/calendar" className={oval}>Calendar</NavLink>
        <NavLink to="/search" className={oval}>Search</NavLink>
        <NavLink to="/following" className={oval}>Following</NavLink>
      </nav>
      {mode === "error" && (
        <div role="alert" className="flex w-full items-center gap-3 rounded-[12px] bg-[#FDECEA] px-4 py-2.5 text-[13px] text-[#8A1F11]">
          <span className="flex-1">Couldn't load your follows. The server may be busy.</span>
          <button onClick={reloadFollows} className="rounded-full bg-white px-3 py-1 text-[12px] font-bold">Retry</button>
        </div>
      )}
    </header>
  );
}

/** A team in the club colour, crest first. */
export function TeamCard({ id, name, sub, onRemove }: { id: number; name: string; sub?: string; onRemove?: () => void }) {
  const c = useClubColor(id);
  return (
    <div className="relative flex h-[124px] flex-col items-center justify-center gap-2 rounded-[18px] px-3 text-center" style={{ background: c.bg, color: c.fg }}>
      {onRemove && (
        <button onClick={onRemove} aria-label={`Remove ${name}`} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/25 text-[15px] leading-none">×</button>
      )}
      <Logo type="team" id={id} name={name} alt="" className="h-12 w-12 object-contain" />
      <div className="text-[14px] font-bold leading-tight">{name}</div>
      {sub && <div className="text-[11px] opacity-80">{sub}</div>}
    </div>
  );
}

/** One game: date, both crests and names, the competition's logo. */
export function GameRow({ g, first }: { g: CalendarGame; first?: boolean }) {
  return (
    <div className={`flex items-center gap-3 px-4 py-3 sm:gap-5 sm:px-6 ${first ? "" : "border-t border-[#EEF0F2]"}`}>
      <div className="w-[70px] shrink-0 sm:w-[92px]">
        <div className="text-[12px] font-semibold sm:text-[13px]">{gameDay(g.date)}</div>
        <div className="mt-0.5 text-[12px] text-[#6B7A86] sm:text-[13px]">{gameTime(g.date)}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:flex-1 sm:flex-row-reverse sm:text-right">
          <Logo type="team" id={g.home_id} name={g.home} alt="" className="h-5 w-5 shrink-0 object-contain sm:h-8 sm:w-8" />
          <span className="truncate text-[14px] font-semibold sm:text-[15px]">{g.home}</span>
        </div>
        <span className="hidden w-10 text-center text-[13px] text-[#9AA6AF] sm:block">vs</span>
        <div className="flex min-w-0 items-center gap-2 sm:flex-1">
          <Logo type="team" id={g.away_id} name={g.away} alt="" className="h-5 w-5 shrink-0 object-contain sm:h-8 sm:w-8" />
          <span className="truncate text-[14px] font-semibold sm:text-[15px]">{g.away}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 text-[12px] text-[#6B7A86] sm:w-[160px]">
        <span className="hidden sm:inline">{g.league}</span>
        <Logo type="league" id={g.league_id} alt={g.league} className="h-5 w-5 object-contain sm:h-[22px] sm:w-[22px]" />
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-full bg-[#E9ECEF] p-[3px]">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`rounded-full px-2.5 py-1.5 text-[12px] font-semibold ${value === v ? "bg-white shadow-[0_1px_2px_rgba(20,32,43,0.15)]" : ""}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full px-3 py-[7px] text-[12px] font-semibold ${on ? "bg-[#14202B] text-white" : "bg-[#E9ECEF]"}`}
    >
      {children}
    </button>
  );
}

/** A short message at the bottom of the screen, with an optional action. */
export function Toast({ text, action, onClose }: { text: string; action?: { label: string; onClick: () => void }; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [text, onClose]);
  return (
    <div role="status" className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full bg-[#14202B] py-2.5 pl-5 pr-2.5 text-[14px] text-white shadow-lg">
      <span>{text}</span>
      {action && (
        <button onClick={action.onClick} className="rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-semibold">{action.label}</button>
      )}
    </div>
  );
}
