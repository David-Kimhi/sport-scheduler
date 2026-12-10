import { useCallback, useEffect, useState } from "react";

/** The API is always reached under /api on our own origin (Caddy in production, Vite's proxy in dev). */
export const AUTH_BASE = "/api";

export type User = { id: string; name: string; email: string; avatarUrl: string | null };

/** undefined = still checking, null = signed out. */
export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    fetch(`${AUTH_BASE}/v1/me`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((u) => alive && setUser(u));
    return () => { alive = false; };
  }, []);

  const signOut = useCallback(async () => {
    await fetch(`${AUTH_BASE}/auth/logout`, { method: "POST", credentials: "same-origin" }).catch(() => {});
    setUser(null);
    window.dispatchEvent(new Event("ss:signed-out")); // the follows store switches back to the browser's follows
  }, []);

  return { user, signOut };
}

/** Full-page navigation to Google; comes back to `returnTo` when done. */
export function signInUrl(returnTo = window.location.pathname + window.location.search) {
  return `${AUTH_BASE}/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
}
