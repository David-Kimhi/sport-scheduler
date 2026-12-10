import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Logo } from "../../shared/components/Logo";
import { signInUrl } from "../auth/useUser";
import { gamesFor } from "./api";
import { useClubColor } from "./clubColor";
import { RenameDialog } from "./FollowSearchPage";
import { gameDay, gameTime } from "./format";
import { followsActions, followsReady, useFollows } from "./followsStore";
import { describeFilters, ruleToParams, type CalendarGame, type Follow } from "./types";
import { TopBar, card, page } from "./ui";

/** The follows list: rename, edit the search, pause, unfollow. */
export default function FollowingPage() {
  const { mode, follows } = useFollows();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState<Follow | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The next game of every follow, in one request.
  const [next, setNext] = useState<Map<string, CalendarGame>>(new Map());
  const key = useMemo(() => JSON.stringify(follows.map((f) => [f.id, f.rule])), [follows]);
  useEffect(() => {
    const ctl = new AbortController();
    // Only the next game is shown: 60 days is plenty and keeps the answer small.
    gamesFor(follows.map((f) => ({ id: f.id, rule: f.rule })), { days: 60 }, ctl.signal)
      .then((games) => {
        const m = new Map<string, CalendarGame>();
        for (const g of games) for (const id of g.followIds) if (!m.has(id)) m.set(id, g);
        setNext(m);
      })
      .catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const run = (p: Promise<unknown>) => p.catch((e: Error) => setError(e.message));

  return (
    <div className={page}>
      <TopBar />
      <main className="mx-auto max-w-[720px] px-4 pb-16 sm:px-8">
        <h1 className="mt-4 text-[24px] font-extrabold tracking-tight">Following</h1>

        {error && <div className="mt-3 rounded-[12px] bg-[#FDECEA] px-4 py-2.5 text-[13px] text-[#8A1F11]">{error}</div>}

        {!followsReady(mode) && <p className="mt-6 text-[14px] text-[#6B7A86]">Loading…</p>}

        {followsReady(mode) && follows.length === 0 && (
          <div className={`${card} mt-5 p-8 text-center`}>
            <div className="text-[16px] font-bold">You're not following anything yet</div>
            <p className="mt-1 text-[13px] text-[#6B7A86]">Search for a team or league and press Follow. No account needed.</p>
            <Link to="/search" className="mt-4 inline-block rounded-full bg-[#14202B] px-5 py-2.5 text-[14px] font-bold text-white no-underline">Search</Link>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {follows.map((f) => {
            const g = next.get(f.id);
            return (
              <article key={f.id} className={`${card} px-4 py-3.5 transition ${f.paused ? "opacity-55" : ""}`}>
                <div className="flex items-center gap-3">
                  <Crests follow={f} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-bold">{f.name}</div>
                    <div className="mt-0.5 text-[12px] text-[#6B7A86]">{describeFilters(f.rule) || "All games"}</div>
                  </div>
                  {f.rule.teamIds[0] !== undefined && <ColorDot teamId={f.rule.teamIds[0]} />}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EEF0F2] pt-3">
                  <div className="min-w-[160px] flex-1 truncate text-[12px]">
                    {f.paused ? "Paused · hidden from your calendar"
                      : g ? `Next: ${gameDay(g.date)} ${gameTime(g.date)} · ${g.home} – ${g.away}`
                      : "No games in the next 60 days"}
                  </div>
                  <button onClick={() => navigate(`/search?${ruleToParams(f.rule, { edit: f.id })}`)} className="rounded-full bg-[#F1F3F5] px-3 py-1.5 text-[12px] font-semibold">Edit</button>
                  <button onClick={() => setRenaming(f)} className="rounded-full bg-[#F1F3F5] px-3 py-1.5 text-[12px] font-semibold">Rename</button>
                  <button onClick={() => run(followsActions.update(f.id, { paused: !f.paused }))} className="rounded-full bg-[#F1F3F5] px-3 py-1.5 text-[12px] font-semibold">{f.paused ? "Resume" : "Pause"}</button>
                  <button onClick={() => run(followsActions.remove(f.id))} aria-label={`Unfollow ${f.name}`} className="px-1.5 text-[18px] leading-none text-[#9AA6AF] hover:text-[#14202B]">×</button>
                </div>
              </article>
            );
          })}
        </div>

        {mode === "guest" && follows.length > 0 && (
          <div className={`${card} mt-4 flex items-center gap-3 p-4`}>
            <div className="flex-1">
              <div className="text-[14px] font-bold">Saved in this browser</div>
              <div className="mt-0.5 text-[12px] text-[#6B7A86]">Sign in to keep your follows on every device and add them to Google Calendar.</div>
            </div>
            <a href={signInUrl()} className="rounded-full bg-[#14202B] px-4 py-2 text-[13px] font-bold text-white no-underline">Sign in</a>
          </div>
        )}
      </main>

      {renaming && <RenameDialog initial={renaming.name} onClose={() => setRenaming(null)}
        onSave={(n) => run(followsActions.update(renaming.id, { name: n })).then(() => setRenaming(null))} />}
    </div>
  );
}

/** Overlapping crests: the follow's teams, or its league. */
function Crests({ follow }: { follow: Follow }) {
  const ids = follow.rule.teamIds.slice(0, 3);
  return (
    <div className="flex shrink-0 items-center">
      {ids.length === 0 && follow.rule.leagueId !== null && (
        <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-white bg-[#F4F5F7]">
          <Logo type="league" id={follow.rule.leagueId} alt="" className="h-7 w-7 object-contain" />
        </span>
      )}
      {ids.map((id, i) => (
        <span key={id} className="grid h-10 w-10 place-items-center rounded-full border-2 border-white bg-[#F4F5F7]" style={{ marginLeft: i ? -10 : 0 }}>
          <Logo type="team" id={id} alt="" className="h-7 w-7 object-contain" />
        </span>
      ))}
    </div>
  );
}

function ColorDot({ teamId }: { teamId: number }) {
  const c = useClubColor(teamId);
  return <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.bg }} />;
}
