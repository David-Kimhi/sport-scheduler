import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useUser } from "./useUser";

/** Top-right corner on every page, "Sign in" for visitors, the user's photo and menu once signed in. */
export default function AccountButton() {
  const { user, signOut } = useUser();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (user === undefined || pathname === "/login") return null;

  // Signed out: a small optional "Sign in" link. Nothing is ever forced; following and
  // the site calendar work without an account.
  if (!user) {
    return (
      <Link
        to={`/login?returnTo=${encodeURIComponent(pathname + search)}`}
        className="fixed top-3 right-3 z-50 rounded-full bg-white/80 px-4 py-1.5 text-sm font-medium shadow-sm backdrop-blur transition hover:bg-white hover:shadow-md"
      >
        Sign in
      </Link>
    );
  }

  const initials = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div ref={ref} className="fixed top-3 right-3 z-50">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Account menu"
        aria-expanded={open}
        className="h-9 w-9 overflow-hidden rounded-full bg-accent-2 text-sm font-semibold text-white shadow-sm ring-2 ring-white transition hover:shadow-md"
      >
        {user.avatarUrl
          ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          : initials}
      </button>
      {open && (
        <div className="animate-fade-up absolute right-0 mt-2 w-56 rounded-2xl bg-white p-2 text-sm shadow-lg">
          <div className="px-3 py-2">
            <div className="font-semibold truncate">{user.name}</div>
            <div className="text-gray-500 truncate">{user.email}</div>
          </div>
          <hr className="my-1 border-gray-100" />
          <button
            onClick={() => { setOpen(false); void signOut(); }}
            className="w-full rounded-xl px-3 py-2 text-left hover:bg-gray-100"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
