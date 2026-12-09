import { useEffect, useSyncExternalStore } from "react";
import { AUTH_BASE } from "../auth/useUser";
import { MAX_FOLLOWS, sameRule, type Follow, type FollowInput, type FollowRule } from "./types";

/**
 * The user's follows, shared by every page.
 * - Signed out: kept in this browser (localStorage).
 * - Signed in: kept in the account. Follows made while signed out are merged in
 *   on the first load after sign-in, then removed from the browser.
 */

type Mode = "loading" | "guest" | "user";
interface State { mode: Mode; follows: Follow[] }

const LOCAL_KEY = "ss.follows.v1";
const API = `${AUTH_BASE}/v1/me/follows`;

let state: State = { mode: "loading", follows: [] };
const listeners = new Set<() => void>();
let started = false;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function readLocal(): Follow[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeLocal(follows: Follow[]) {
  if (follows.length) localStorage.setItem(LOCAL_KEY, JSON.stringify(follows));
  else localStorage.removeItem(LOCAL_KEY);
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : (await res.json()).data;
}

/** Counts the follow toward its teams' and league's popularity (nothing about the user). */
function report(rule: FollowRule) {
  void fetch(`${AUTH_BASE}/v1/football/followed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rule),
  }).catch(() => {});
}

async function load() {
  const res = await fetch(API, { credentials: "same-origin" }).catch(() => null);
  if (!res || res.status === 401 || !res.ok) {
    set({ mode: "guest", follows: readLocal() });
    return;
  }
  let follows: Follow[] = (await res.json()).data;
  const local = readLocal();
  if (local.length) {
    try {
      follows = await call<Follow[]>(`${API}/import`, {
        method: "POST",
        body: JSON.stringify({ follows: local.map(({ name, rule, paused }) => ({ name, rule, paused })) }),
      });
      writeLocal([]);
    } catch {
      // keep them in the browser and try again next time
    }
  }
  set({ mode: "user", follows });
}

function start() {
  if (started) return;
  started = true;
  void load();
  // Another tab changed the guest follows.
  window.addEventListener("storage", (e) => {
    if (e.key === LOCAL_KEY && state.mode === "guest") set({ follows: readLocal() });
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function findFollow(rule: FollowRule): Follow | undefined {
  return state.follows.find((f) => sameRule(f.rule, rule));
}

export const followsActions = {
  /** Following the same search twice returns the existing follow. */
  async add(input: FollowInput): Promise<Follow> {
    const existing = findFollow(input.rule);
    if (existing) return existing;
    if (state.mode === "user") {
      const f = await call<Follow>(API, { method: "POST", body: JSON.stringify(input) });
      set({ follows: [...state.follows, f] });
      report(f.rule);
      return f;
    }
    if (state.follows.length >= MAX_FOLLOWS) throw new Error(`You can follow up to ${MAX_FOLLOWS} searches`);
    const f: Follow = {
      id: `local-${crypto.randomUUID()}`,
      name: input.name,
      rule: input.rule,
      paused: input.paused ?? false,
      createdAt: new Date().toISOString(),
    };
    const follows = [...state.follows, f];
    writeLocal(follows);
    set({ follows });
    report(f.rule);
    return f;
  },

  async update(id: string, patch: Partial<Pick<Follow, "name" | "rule" | "paused">>): Promise<void> {
    if (state.mode === "user") {
      const f = await call<Follow>(`${API}/${id}`, { method: "PUT", body: JSON.stringify(patch) });
      set({ follows: state.follows.map((x) => (x.id === id ? f : x)) });
      return;
    }
    const follows = state.follows.map((x) => (x.id === id ? { ...x, ...patch } : x));
    writeLocal(follows);
    set({ follows });
  },

  async remove(id: string): Promise<void> {
    if (state.mode === "user") await call<void>(`${API}/${id}`, { method: "DELETE" });
    const follows = state.follows.filter((x) => x.id !== id);
    if (state.mode === "guest") writeLocal(follows);
    set({ follows });
  },
};

export function useFollows() {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => state);
}
