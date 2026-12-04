"use client";

import { useSyncExternalStore } from "react";
import type { RoundTier } from "../tiers";
import type { DiveMode } from "../types";
import type { MascotId } from "../progress";

import { brand } from "../brand";

/** "fathom:v1" (or the Seaweed edition's own key) */
export const storageKey = () => brand().storageKey;

export interface Settings {
  sound: boolean;
  corrections: boolean;
  clearRejected: boolean;
  colorblind: boolean;
  /** null = follow prefers-reduced-motion */
  reducedMotion: boolean | null;
  lowPower: boolean;
  includeLink: boolean;
}

export interface HistoryEntry {
  attemptId: string;
  mode: DiveMode;
  dayNumber: number | null;
  endlessNumber: number | null;
  date: string | null; // board date for daily/archive
  score: number;
  tiers: RoundTier[];
  official: boolean;
  completedAt: string;
}

export interface InProgress {
  attemptId: string;
  mode: DiveMode;
  dayNumber: number | null;
  endlessNumber: number | null;
  attemptIndex: number;
  roundIndex: number;
  phase: "preview" | "answering" | "reveal";
  previewEndsAt: string | null;
  deadlineAt: string | null;
  typedText: string;
}

export interface StoreV1 {
  version: 1;
  playerId: string;
  settings: Settings;
  history: HistoryEntry[];
  inProgress: InProgress | null;
  endlessCounter: number;
  recentEndlessPromptIds: string[];
  selectedMascot: MascotId;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  corrections: true,
  clearRejected: false,
  colorblind: false,
  reducedMotion: null,
  lowPower: false,
  includeLink: false,
};

const SERVER_STATE: StoreV1 = {
  version: 1,
  playerId: "",
  settings: DEFAULT_SETTINGS,
  history: [],
  inProgress: null,
  endlessCounter: 0,
  recentEndlessPromptIds: [],
  selectedMascot: "jelly",
};

export function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // insecure contexts (plain http on a LAN) lack randomUUID
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Migrates any stored shape to the current version. Add cases as versions grow. */
export function migrate(raw: unknown): StoreV1 {
  const base: StoreV1 = { ...SERVER_STATE, playerId: uuid() };
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<StoreV1> & { version?: number };
  switch (r.version) {
    case 1:
      return {
        ...base,
        ...r,
        version: 1,
        playerId: typeof r.playerId === "string" && r.playerId ? r.playerId : base.playerId,
        settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) },
        history: Array.isArray(r.history) ? r.history : [],
        recentEndlessPromptIds: Array.isArray(r.recentEndlessPromptIds) ? r.recentEndlessPromptIds.slice(-21) : [],
      };
    default:
      return base;
  }
}

let state: StoreV1 | null = null;
const listeners = new Set<() => void>();

function load(): StoreV1 {
  if (state) return state;
  let raw: unknown = null;
  try {
    const s = window.localStorage.getItem(storageKey());
    raw = s ? JSON.parse(s) : null;
  } catch {
    raw = null; // storage unavailable or corrupt: in-memory only
  }
  state = migrate(raw);
  persist(state);
  return state;
}

function persist(s: StoreV1) {
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(s));
  } catch {
    // storage full / disabled: keep going in memory
  }
}

export function getStore(): StoreV1 {
  return typeof window === "undefined" ? SERVER_STATE : load();
}

export function updateStore(fn: (s: StoreV1) => StoreV1): StoreV1 {
  const next = fn(load());
  state = next;
  persist(next);
  for (const l of listeners) l();
  return next;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKey()) {
      state = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStore(): StoreV1 {
  return useSyncExternalStore(subscribe, getStore, () => SERVER_STATE);
}

const noopSubscribe = () => () => {};
/** true after hydration on the client */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function setSettings(patch: Partial<Settings>) {
  updateStore((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function setInProgress(ip: InProgress | null) {
  updateStore((s) => ({ ...s, inProgress: ip }));
}

export function patchInProgress(attemptId: string, patch: Partial<InProgress>) {
  updateStore((s) =>
    s.inProgress && s.inProgress.attemptId === attemptId ? { ...s, inProgress: { ...s.inProgress, ...patch } } : s,
  );
}

export function addHistory(entry: HistoryEntry) {
  updateStore((s) =>
    s.history.some((h) => h.attemptId === entry.attemptId) ? s : { ...s, history: [...s.history, entry].slice(-1000) },
  );
}

export function pushRecentEndless(promptId: string) {
  updateStore((s) => ({
    ...s,
    recentEndlessPromptIds: [...s.recentEndlessPromptIds.filter((p) => p !== promptId), promptId].slice(-21),
  }));
}

export function prefersReducedMotion(settings: Settings): boolean {
  if (settings.reducedMotion !== null) return settings.reducedMotion;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
