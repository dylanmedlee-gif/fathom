/**
 * Hash router for the artifact build. The host only passes plain #name hashes, so
 * query parameters (which dive to start) live in memory, not in the URL.
 */
import { useSyncExternalStore } from "react";

export const ROUTES: Record<string, string> = {
  "/": "home",
  "/dive": "dive",
  "/archive": "archive",
  "/stats": "logbook",
  "/settings": "options",
  "/how-to-play": "how-to-play",
};
const PATH_FOR = Object.fromEntries(Object.entries(ROUTES).map(([p, h]) => [h, p]));

export interface RouteState {
  path: string;
  search: string;
  /** bumps on every navigation so the page remounts */
  n: number;
}

const pathFromHash = () => PATH_FOR[window.location.hash.replace(/^#/, "")] ?? "/";
let state: RouteState = { path: "/", search: "", n: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function initRouter() {
  state = { path: pathFromHash(), search: "", n: 1 };
  window.addEventListener("hashchange", () => {
    const path = pathFromHash();
    if (path === state.path) return; // our own navigate() already handled it
    state = { path, search: "", n: state.n + 1 };
    emit();
    window.scrollTo(0, 0);
  });
}

export function hashFor(href: string) {
  const u = new URL(href, "https://fathom.local");
  return `#${ROUTES[u.pathname] ?? "home"}`;
}

export function navigate(href: string) {
  const u = new URL(href, "https://fathom.local");
  const path = ROUTES[u.pathname] ? u.pathname : "/";
  state = { path, search: u.search.replace(/^\?/, ""), n: state.n + 1 };
  const hash = `#${ROUTES[path]}`;
  if (window.location.hash !== hash) window.location.hash = hash;
  emit();
  window.scrollTo(0, 0);
}

/** Changes the in-memory query without remounting (the dive screen's replaceState). */
export function replaceSearch(href: string) {
  const u = new URL(href, "https://fathom.local");
  state = { ...state, search: u.search.replace(/^\?/, "") };
  emit();
}

export function refresh() {
  state = { ...state, n: state.n + 1 };
  emit();
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
export const useRoute = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
