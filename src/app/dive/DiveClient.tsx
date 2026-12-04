"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MAX_ANSWER_CHARS, ROUNDS_PER_DIVE } from "@/lib/constants";
import { TIERS, depthFor } from "@/lib/tiers";
import type { DiveMode } from "@/lib/types";
import { ApiError, SignalLost, api } from "@/lib/client/api";
import {
  addHistory,
  getStore,
  patchInProgress,
  prefersReducedMotion,
  pushRecentEndless,
  setInProgress,
  updateStore,
  useHydrated,
  useStore,
} from "@/lib/client/storage";
import {
  modeLabel,
  type AttemptInfo,
  type AttemptState,
  type ResultsPayload,
  type RoundResult,
  type StartPayload,
  type SubmitPayload,
  type TodayPayload,
} from "@/lib/client/types";
import { sfx } from "@/lib/sfx";
import { replaceUrl } from "@/lib/client/nav";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DepthColumn } from "@/components/DepthColumn";
import { TierBadge, tierName } from "@/components/TierBadge";
import { Results } from "./Results";

type Phase = "loading" | "round" | "reveal" | "completing" | "results" | "error";

interface RoundView {
  roundIndex: number;
  promptText: string;
  notes?: string;
  previewEndsAt: number;
  deadlineAt: number;
}

type Status =
  | { kind: "rejected" }
  | { kind: "correction"; suggestion: string; text: string }
  | { kind: "info"; text: string }
  | null;

const ROLLOVER_TEXT = "Midnight passed. This one counts as an archive dive.";
const MISS_TEXT = { blank: "The clock beat you to it.", unrecognized: "Lost in the current." } as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isEditable(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

export function DiveClient() {
  const params = useSearchParams();
  const hydrated = useHydrated();
  const store = useStore();
  const reducedMotion = prefersReducedMotion(store.settings);

  const [phase, setPhaseState] = useState<Phase>("loading");
  const [attempt, setAttemptState] = useState<AttemptInfo | null>(null);
  const [round, setRoundState] = useState<RoundView | null>(null);
  const [results, setResultsState] = useState<(RoundResult | null)[]>([]);
  const [reveal, setReveal] = useState<RoundResult | null>(null);
  const [text, setTextState] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [retry, setRetry] = useState<{ label: string; fn: () => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [timerAnnounce, setTimerAnnounce] = useState("");
  const [payload, setPayload] = useState<ResultsPayload | null>(null);

  // Mirrors for async handlers (only written in handlers, never during render).
  const phaseRef = useRef<Phase>("loading");
  const attemptRef = useRef<AttemptInfo | null>(null);
  const roundRef = useRef<RoundView | null>(null);
  const resultsRef = useRef<(RoundResult | null)[]>([]);
  const textRef = useRef("");
  const offsetRef = useRef(0);
  const timeoutSentRef = useRef<string | null>(null);
  const lastSecRef = useRef<number | null>(null);
  const focusedRoundRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const selectAfterRef = useRef(false); // after "No echo", select the text so the next guess replaces it
  const tokenRef = useRef(0); // bumps on restart so stale responses are ignored
  const launchedRef = useRef(false); // one launch per mount, even under StrictMode's double effects

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const setAttempt = (a: AttemptInfo | null) => {
    attemptRef.current = a;
    setAttemptState(a);
  };
  const setRound = (r: RoundView | null) => {
    roundRef.current = r;
    setRoundState(r);
  };
  const setResults = (r: (RoundResult | null)[]) => {
    resultsRef.current = r;
    setResultsState(r);
  };
  const setText = (t: string) => {
    textRef.current = t;
    setTextState(t);
  };
  const serverNow = () => Date.now() + offsetRef.current;
  const syncClock = (serverIso: string, sentAt: number) => {
    const mid = (sentAt + Date.now()) / 2;
    offsetRef.current = new Date(serverIso).getTime() - mid;
  };

  const fail = (e: unknown) => {
    setErrorText(e instanceof Error ? e.message : "Something went wrong.");
    setPhase("error");
  };

  /** Run an API call; on signal loss show the resend control and stop. */
  async function guarded<T>(label: string, fn: () => Promise<T>, onRetry: () => void): Promise<T | undefined> {
    setRetry(null);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof SignalLost) {
        setRetry({ label, fn: onRetry });
        return undefined;
      }
      throw e;
    }
  }

  // ---------- round lifecycle ----------

  function applyRoundView(view: RoundView, attemptId: string, typed: string) {
    setRound(view);
    setText(typed);
    setStatus(null);
    setReveal(null);
    lastSecRef.current = null;
    setTimerAnnounce("");
    setNow(serverNow());
    setPhase("round");
    patchInProgress(attemptId, {
      roundIndex: view.roundIndex,
      phase: serverNow() < view.previewEndsAt ? "preview" : "answering",
      previewEndsAt: new Date(view.previewEndsAt).toISOString(),
      deadlineAt: new Date(view.deadlineAt).toISOString(),
      typedText: typed,
    });
  }

  async function startRound(i: number) {
    const a = attemptRef.current;
    if (!a) return;
    const token = tokenRef.current;
    setBusy(true);
    try {
      const sent = Date.now();
      const res = await guarded(
        "Signal lost. Tap to resend.",
        () => api<StartPayload>(`/api/attempts/${a.attemptId}/rounds/${i}/start`, { method: "POST", body: {} }),
        () => void startRound(i),
      );
      if (!res || token !== tokenRef.current) return;
      syncClock(res.serverNow, sent);
      if (res.mode !== a.mode) {
        setAttempt({ ...a, mode: res.mode });
        updateStore((s) => (s.inProgress ? { ...s, inProgress: { ...s.inProgress, mode: res.mode } } : s));
      }
      if (res.rolledOver) setBanner(ROLLOVER_TEXT);
      if (a.mode === "endless") pushRecentEndless(res.promptId);
      applyRoundView(
        {
          roundIndex: i,
          promptText: res.promptText,
          notes: res.notes,
          previewEndsAt: new Date(res.previewEndsAt).getTime(),
          deadlineAt: new Date(res.deadlineAt).getTime(),
        },
        a.attemptId,
        "",
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  function showReveal(r: RoundResult) {
    const a = attemptRef.current;
    if (!a) return;
    if (phaseRef.current === "reveal" && resultsRef.current[r.roundIndex]) return; // already shown
    const next = [...resultsRef.current];
    next[r.roundIndex] = r;
    setResults(next);
    setReveal(r);
    setStatus(null);
    setRetry(null);
    setPhase("reveal");
    patchInProgress(a.attemptId, { roundIndex: r.roundIndex, phase: "reveal", typedText: "" });
    if (r.tier === "miss") {
      sfx.miss();
      setTimerAnnounce(`Miss. ${r.missReason ? MISS_TEXT[r.missReason] : ""}`);
    } else {
      sfx.accept(r.tier);
      setTimerAnnounce(`${r.answerName}: ${TIERS[r.tier].name}, plus ${r.points} points.`);
    }
  }

  async function sendTimeout(attemptId: string, roundIndex: number, token: number, tries = 0): Promise<void> {
    try {
      const res = await api<RoundResult>(`/api/attempts/${attemptId}/rounds/${roundIndex}/timeout`, {
        method: "POST",
        body: { text: textRef.current, corrections: getStore().settings.corrections },
      });
      if (token === tokenRef.current) showReveal(res);
    } catch (e) {
      if (token !== tokenRef.current) return;
      const clockSkew = e instanceof ApiError && e.status === 409 && /deadline not reached/.test(e.message);
      if ((e instanceof SignalLost || clockSkew) && tries < 3) {
        await sleep(clockSkew ? 600 : 1000);
        return sendTimeout(attemptId, roundIndex, token, tries + 1);
      }
      if (e instanceof SignalLost) {
        setRetry({ label: "Signal lost. Tap to resend.", fn: () => void sendTimeout(attemptId, roundIndex, token) });
        return;
      }
      fail(e);
    }
  }

  function triggerTimeout() {
    const a = attemptRef.current;
    const r = roundRef.current;
    if (!a || !r) return;
    const key = `${a.attemptId}:${r.roundIndex}`;
    if (timeoutSentRef.current === key) return;
    timeoutSentRef.current = key;
    void sendTimeout(a.attemptId, r.roundIndex, tokenRef.current);
  }

  async function submit(confirmText?: string) {
    const a = attemptRef.current;
    const r = roundRef.current;
    if (!a || !r || phaseRef.current !== "round" || busy) return;
    if (serverNow() < r.previewEndsAt) return;
    const typed = confirmText ?? textRef.current;
    if (!typed.trim()) {
      setStatus({ kind: "info", text: "Type an answer first." });
      return;
    }
    const token = tokenRef.current;
    setBusy(true);
    setStatus(null);
    try {
      const res = await guarded(
        "Signal lost. Tap to resend.",
        () =>
          api<SubmitPayload>(`/api/attempts/${a.attemptId}/rounds/${r.roundIndex}/submit`, {
            method: "POST",
            body: {
              text: typed,
              confirmCorrection: confirmText !== undefined,
              corrections: getStore().settings.corrections,
            },
          }),
        () => void submit(confirmText),
      );
      if (!res || token !== tokenRef.current || roundRef.current?.roundIndex !== r.roundIndex) return;
      switch (res.status) {
        case "accepted":
        case "missed":
          showReveal(res);
          break;
        case "correction":
          setStatus({ kind: "correction", suggestion: res.suggestion, text: typed });
          break;
        case "rejected":
          sfx.reject();
          setStatus({ kind: "rejected" });
          selectAfterRef.current = true;
          // animate in place: remounting the input would close the keyboard on iOS
          if (!prefersReducedMotion(getStore().settings)) {
            shakeRef.current?.animate(
              [0, -6, 6, -6, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
              { duration: 450, easing: "ease-out" },
            );
          }
          if (getStore().settings.clearRejected) {
            setText("");
            patchInProgress(a.attemptId, { typedText: "" });
          }
          break;
        case "expired":
          triggerTimeout();
          break;
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
      if (phaseRef.current === "round") {
        inputRef.current?.focus();
        if (selectAfterRef.current) inputRef.current?.select();
      }
      selectAfterRef.current = false;
    }
  }

  async function complete() {
    const a = attemptRef.current;
    if (!a) return;
    const token = tokenRef.current;
    setPhase("completing");
    try {
      const res = await guarded(
        "Signal lost. Tap to resend.",
        () => api<ResultsPayload>(`/api/attempts/${a.attemptId}/complete`, { method: "POST", body: {} }),
        () => void complete(),
      );
      if (!res || token !== tokenRef.current) return;
      showResults(res);
      sfx.surface();
    } catch (e) {
      fail(e);
    }
  }

  function showResults(res: ResultsPayload) {
    addHistory({
      attemptId: res.attemptId,
      mode: res.mode,
      dayNumber: res.dayNumber,
      endlessNumber: res.endlessNumber,
      date: res.date,
      score: res.totalScore,
      tiers: res.tiers,
      official: res.isOfficial,
      completedAt: new Date().toISOString(),
    });
    const ip = getStore().inProgress;
    if (ip && ip.attemptId === res.attemptId) setInProgress(null);
    setAttempt(res);
    setResults(res.rounds);
    setPayload(res);
    setPhase("results");
  }

  function advance() {
    const r = reveal;
    if (!r || phaseRef.current !== "reveal") return;
    if (r.roundIndex + 1 < ROUNDS_PER_DIVE) void startRound(r.roundIndex + 1);
    else void complete();
  }

  // ---------- attempt lifecycle ----------

  function beginAttempt(info: AttemptInfo) {
    tokenRef.current++;
    timeoutSentRef.current = null;
    setAttempt(info);
    setResults(new Array(info.roundCount).fill(null));
    setRound(null);
    setReveal(null);
    setPayload(null);
    setStatus(null);
    setRetry(null);
    setText("");
    setPhase("loading");
    // replaces any stored in-progress state (and its deadlines) for the old attempt
    setInProgress({
      attemptId: info.attemptId,
      mode: info.mode,
      dayNumber: info.dayNumber,
      endlessNumber: info.endlessNumber,
      attemptIndex: info.attemptIndex,
      roundIndex: 0,
      phase: "preview",
      previewEndsAt: null,
      deadlineAt: null,
      typedText: "",
    });
    if (info.endlessNumber) {
      const n = info.endlessNumber;
      updateStore((s) => ({ ...s, endlessCounter: Math.max(s.endlessCounter, n) }));
    }
    replaceUrl(`/dive?attempt=${info.attemptId}`);
    void startRound(0);
  }

  async function createAttempt(mode: DiveMode, dayNumber?: number) {
    setPhase("loading");
    try {
      const info = await guarded(
        "Signal lost. Tap to resend.",
        () =>
          api<AttemptInfo>("/api/attempts", {
            method: "POST",
            body: { mode, dayNumber, recentPromptIds: mode === "endless" ? getStore().recentEndlessPromptIds : undefined },
          }),
        () => void createAttempt(mode, dayNumber),
      );
      if (info) beginAttempt(info);
    } catch (e) {
      fail(e);
    }
  }

  async function restart() {
    const a = attemptRef.current;
    setConfirmOpen(false);
    if (!a) return;
    tokenRef.current++; // ignore anything still in flight for the old attempt
    setInProgress(null); // drop old deadlines so a reload can't record a ghost miss
    setPhase("loading");
    try {
      const info = await guarded(
        "Signal lost. Tap to resend.",
        () => api<AttemptInfo>(`/api/attempts/${a.attemptId}/restart`, { method: "POST", body: {} }),
        () => void restart(),
      );
      if (info) beginAttempt(info);
    } catch (e) {
      fail(e);
    }
  }

  async function resume(attemptId: string) {
    setPhase("loading");
    const sent = Date.now();
    let st: AttemptState;
    try {
      st = await api<AttemptState>(`/api/attempts/${attemptId}`);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 400)) {
        if (getStore().inProgress?.attemptId === attemptId) setInProgress(null);
        setErrorText("That dive isn't here any more.");
        setPhase("error");
        return;
      }
      if (e instanceof SignalLost) {
        setRetry({ label: "Signal lost. Tap to resend.", fn: () => void resume(attemptId) });
        return;
      }
      return fail(e);
    }
    syncClock(st.serverNow, sent);
    const info: AttemptInfo = {
      attemptId: st.attemptId,
      mode: st.mode,
      dayNumber: st.dayNumber,
      endlessNumber: st.endlessNumber,
      attemptIndex: st.attemptIndex,
      roundCount: st.roundCount,
    };
    setAttempt(info);
    if (st.rolledOver) setBanner(ROLLOVER_TEXT);
    if (st.status === "complete") {
      try {
        showResults(await api<ResultsPayload>(`/api/attempts/${attemptId}/complete`));
      } catch (e) {
        fail(e);
      }
      return;
    }
    if (st.status === "abandoned") {
      if (getStore().inProgress?.attemptId === attemptId) setInProgress(null);
      setErrorText("That dive was restarted.");
      setPhase("error");
      return;
    }
    setResults(st.rounds.map((r) => r.result));
    const stored = getStore().inProgress;
    const ip = stored?.attemptId === attemptId ? stored : null;
    if (!ip) {
      setInProgress({
        ...info,
        roundIndex: 0,
        phase: "preview",
        previewEndsAt: null,
        deadlineAt: null,
        typedText: "",
      });
    } else if (ip.mode !== st.mode) {
      patchInProgress(attemptId, { mode: st.mode });
    }
    const firstOpen = st.rounds.findIndex((r) => r.state === "pending" || r.state === "active");
    let target = ip ? ip.roundIndex : firstOpen === -1 ? st.rounds.length - 1 : firstOpen;
    // stored index can only lag the server; never go backwards past an unfinished round
    if (firstOpen !== -1 && target > firstOpen) target = firstOpen;
    const r = st.rounds[target];
    if (r.result) {
      // finished (possibly expired by the server while we were away): show its reveal
      resultsRef.current = st.rounds.map((x) => x.result);
      setResults(resultsRef.current);
      setReveal(r.result);
      setPhase("reveal");
      patchInProgress(attemptId, { roundIndex: target, phase: "reveal" });
    } else if (r.state === "active" && r.promptText && r.previewEndsAt && r.deadlineAt) {
      applyRoundView(
        {
          roundIndex: target,
          promptText: r.promptText,
          notes: r.notes,
          previewEndsAt: new Date(r.previewEndsAt).getTime(),
          deadlineAt: new Date(r.deadlineAt).getTime(),
        },
        attemptId,
        ip?.roundIndex === target ? ip.typedText : "",
      );
    } else {
      void startRound(target);
    }
  }

  async function launch(search: URLSearchParams) {
    const attemptParam = search.get("attempt");
    const mode = search.get("mode");
    const ip = getStore().inProgress;
    if (attemptParam) return resume(attemptParam);
    if (mode === "daily") {
      let today: TodayPayload | null = null;
      try {
        today = await api<TodayPayload>("/api/today");
      } catch {
        today = null;
      }
      if (ip && ip.mode === "daily" && today && ip.dayNumber === today.dayNumber) return resume(ip.attemptId);
      return createAttempt("daily");
    }
    if (mode === "archive") {
      const day = Number(search.get("day"));
      if (!Number.isInteger(day) || day < 1) {
        setErrorText("Pick a day from the archive.");
        setPhase("error");
        return;
      }
      if (ip && ip.mode === "archive" && ip.dayNumber === day) return resume(ip.attemptId);
      return createAttempt("archive", day);
    }
    if (mode === "endless") {
      if (ip && ip.mode === "endless" && search.get("new") !== "1") return resume(ip.attemptId);
      return createAttempt("endless");
    }
    if (ip) return resume(ip.attemptId);
    setErrorText("No dive in progress.");
    setPhase("error");
  }

  const searchKey = params.toString();
  useEffect(() => {
    if (!hydrated || launchedRef.current) return;
    launchedRef.current = true;
    const search = new URLSearchParams(searchKey);
    queueMicrotask(() => void launch(search));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, searchKey]);

  // ---------- clock ----------

  useEffect(() => {
    if (phase !== "round") return;
    const id = window.setInterval(() => {
      const t = serverNow();
      setNow(t);
      const r = roundRef.current;
      const a = attemptRef.current;
      if (!r || !a || phaseRef.current !== "round") return;
      const roundKey = `${a.attemptId}:${r.roundIndex}`;
      if (t >= r.previewEndsAt && focusedRoundRef.current !== roundKey) {
        focusedRoundRef.current = roundKey;
        patchInProgress(a.attemptId, { phase: "answering" });
        requestAnimationFrame(() => inputRef.current?.focus());
      }
      if (t < r.previewEndsAt) return;
      const sec = Math.max(0, Math.ceil((r.deadlineAt - t) / 1000));
      if (sec !== lastSecRef.current) {
        lastSecRef.current = sec;
        if (sec > 0 && sec <= 5) sfx.tick();
        if (sec === 10) setTimerAnnounce("10 seconds left");
        if (sec === 5) setTimerAnnounce("5 seconds left");
      }
      if (t >= r.deadlineAt) triggerTimeout();
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ---------- keyboard ----------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmOpen) return;
      if (e.key === "R" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable(e.target)) {
        if (attemptRef.current && phaseRef.current !== "loading" && phaseRef.current !== "error") {
          e.preventDefault();
          setConfirmOpen(true);
        }
        return;
      }
      if (e.key === "Enter" && phaseRef.current === "reveal") {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "BUTTON" || tag === "A" || tag === "TEXTAREA") return; // native activation handles it
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------- render ----------

  const score = results.reduce((s, r) => s + (r?.points ?? 0), 0);
  const depth = depthFor(score);
  const inPreview = phase === "round" && round !== null && now < round.previewEndsAt;
  const answerTotal = round ? round.deadlineAt - round.previewEndsAt : 1;
  const remainingMs = round ? Math.max(0, round.deadlineAt - Math.max(now, round.previewEndsAt)) : 0;
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const previewLeft = round ? Math.max(1, Math.ceil((round.previewEndsAt - now) / 1000)) : 0;
  const urgent = phase === "round" && !inPreview && secondsLeft <= 5;
  const roundNumber = (reveal?.roundIndex ?? round?.roundIndex ?? 0) + 1;

  if (phase === "error") {
    return (
      <main id="main" className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="mb-6 text-lg">{errorText}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn">
            Back to surface
          </Link>
          <Link href="/dive?mode=daily" className="btn btn-primary">
            Daily dive
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-[rgb(127_163_168/0.2)] bg-[rgb(2_18_25/0.9)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-sm">
          <span className="font-pixel text-[10px] text-cyan sm:text-xs" data-testid="mode-label">
            {attempt ? modeLabel(attempt) : "Fathom"}
          </span>
          {phase !== "results" && (
            <span className="text-muted" data-testid="prompt-counter">
              Prompt {roundNumber}/{ROUNDS_PER_DIVE}
            </span>
          )}
          <span className="ml-auto flex items-center gap-3">
            <span aria-label={`Score ${score}`}>
              <span className="font-pixel text-xs" data-testid="hud-score">
                {score}
              </span>{" "}
              <span className="text-muted">pts</span>
            </span>
            <span aria-label={`Depth ${depth} metres`} className="hidden sm:inline">
              <span className="font-pixel text-xs">{depth.toLocaleString("en-US")}</span>{" "}
              <span className="text-muted">m</span>
            </span>
            <button
              type="button"
              className="btn btn-danger px-2 py-1 text-xs"
              onClick={() => setConfirmOpen(true)}
              disabled={!attempt || phase === "loading"}
              aria-keyshortcuts="Shift+R"
            >
              ↻ Restart dive
            </button>
            <details className="relative">
              <summary className="btn cursor-pointer list-none px-2 py-1 text-xs" aria-label="Menu">
                ☰
              </summary>
              <nav className="panel absolute right-0 z-30 mt-2 flex w-44 flex-col p-2 text-sm">
                <Link className="rounded px-2 py-1.5 hover:bg-white/5" href="/">
                  Back to surface
                </Link>
                <Link className="rounded px-2 py-1.5 hover:bg-white/5" href="/how-to-play">
                  How to play
                </Link>
                <Link className="rounded px-2 py-1.5 hover:bg-white/5" href="/settings">
                  Settings
                </Link>
                <Link className="rounded px-2 py-1.5 hover:bg-white/5" href="/stats">
                  Logbook
                </Link>
              </nav>
            </details>
          </span>
        </div>
      </header>

      {banner && (
        <div role="status" className="mx-auto mt-3 max-w-3xl rounded-lg border border-coral/50 bg-coral/10 px-4 py-2 text-sm">
          {banner}
        </div>
      )}

      <div className="mx-auto flex max-w-5xl gap-6 px-3 py-4 sm:py-6">
        <main id="main" className="min-w-0 flex-1">
          {phase === "loading" && !retry && <p className="py-16 text-center text-muted">Descending…</p>}
          {phase === "completing" && !retry && <p className="py-16 text-center text-muted">Surfacing…</p>}

          {phase === "round" && round && (
            <section aria-labelledby="prompt-text" className="animate-rise">
              <h1 id="prompt-text" className="mb-2 text-2xl font-bold leading-snug sm:text-3xl" data-testid="prompt-text">
                {round.promptText}
              </h1>
              {round.notes && <p className="mb-3 text-sm text-muted">{round.notes}</p>}

              {inPreview ? (
                <p className="mb-4 text-muted" aria-live="polite">
                  Descending… the clock starts in <span className="font-pixel text-pearl">{previewLeft}</span>
                </p>
              ) : (
                <div className="mb-4">
                  <div className="mb-1 flex items-baseline justify-between">
                    <span className="text-xs text-muted">time</span>
                    <span
                      className={`font-pixel text-lg ${urgent ? "text-coral" : "text-pearl"}`}
                      data-testid="timer"
                      aria-hidden
                    >
                      {secondsLeft}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded bg-white/10" aria-hidden>
                    <div
                      className="h-full rounded"
                      style={{
                        width: `${(remainingMs / answerTotal) * 100}%`,
                        background: urgent ? "var(--color-coral)" : "var(--color-cyan)",
                        transition: reducedMotion ? "none" : "width 100ms linear",
                      }}
                    />
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
                className="flex gap-2"
              >
                <div ref={shakeRef} className="min-w-0 flex-1">
                  <input
                    ref={inputRef}
                    aria-label="Your answer"
                    className="w-full rounded-lg border-2 border-[rgb(59_232_208/0.45)] bg-deep/80 px-3 py-3 text-lg text-pearl placeholder:text-muted focus:border-cyan disabled:opacity-60"
                    placeholder="type one answer…"
                    value={text}
                    maxLength={MAX_ANSWER_CHARS}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    autoFocus
                    disabled={inPreview}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (status?.kind === "rejected" || status?.kind === "info") setStatus(null);
                      if (attempt) patchInProgress(attempt.attemptId, { typedText: e.target.value });
                    }}
                  />
                </div>
                <button type="submit" className="btn btn-primary px-5" disabled={inPreview || busy}>
                  Dive
                </button>
              </form>

              <div aria-live="polite" className="mt-3 min-h-[3rem] text-sm" data-testid="status">
                {status?.kind === "rejected" && <p className="text-coral">No echo. Try again.</p>}
                {status?.kind === "info" && <p className="text-muted">{status.text}</p>}
                {status?.kind === "correction" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      Did you mean <strong className="text-cyan">{status.suggestion}</strong>?
                    </span>
                    <button type="button" className="btn px-2 py-1 text-xs" onClick={() => void submit(status.text)}>
                      Yes, that one
                    </button>
                    <button
                      type="button"
                      className="btn px-2 py-1 text-xs"
                      onClick={() => {
                        setStatus(null);
                        inputRef.current?.focus();
                      }}
                    >
                      No
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {phase === "reveal" && reveal && (
            <RevealPanel
              result={reveal}
              last={reveal.roundIndex + 1 >= ROUNDS_PER_DIVE}
              onNext={advance}
              disabled={busy}
            />
          )}

          {phase === "results" && payload && (
            <Results
              payload={payload}
              onDiveAgain={() => void restart()}
              onNewEndless={() => {
                replaceUrl("/dive?mode=endless&new=1");
                void createAttempt("endless");
              }}
              onRestart={() => setConfirmOpen(true)}
            />
          )}

          {retry && (
            <div className="mt-4 text-center">
              <button type="button" className="btn btn-danger" onClick={retry.fn}>
                {retry.label}
              </button>
            </div>
          )}

          <p className="sr-only" aria-live="polite">
            {timerAnnounce}
          </p>

          <div className="md:hidden">
            <DepthColumn depth={depth} mascot={store.selectedMascot} reducedMotion={reducedMotion} />
          </div>
        </main>
        <div className="hidden md:block">
          <DepthColumn depth={depth} mascot={store.selectedMascot} reducedMotion={reducedMotion} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        message="Restart this dive? Your current progress will be discarded."
        confirmLabel="Restart"
        cancelLabel="Keep diving"
        onConfirm={() => void restart()}
        onCancel={() => {
          setConfirmOpen(false);
          if (phaseRef.current === "round") requestAnimationFrame(() => inputRef.current?.focus());
        }}
      />
    </div>
  );
}

function RevealPanel({
  result,
  last,
  onNext,
  disabled,
}: {
  result: RoundResult;
  last: boolean;
  onNext: () => void;
  disabled: boolean;
}) {
  const hit = result.tier !== "miss";
  const color = `var(--tier-${result.tier})`;
  return (
    <section className="panel animate-rise p-6 text-center" aria-labelledby="reveal-title" data-testid="reveal">
      {hit ? (
        <>
          <p className="mb-2 text-lg">{result.answerName}</p>
          <div className="mb-3 flex justify-center">
            <TierBadge tier={result.tier} large showName />
          </div>
          <h2 id="reveal-title" className="font-pixel mb-3 text-lg" style={{ color }}>
            {tierName(result.tier)}
          </h2>
          <p className="mb-4 text-muted">{result.tier !== "miss" && TIERS[result.tier].blurb}</p>
          <p className="font-pixel mb-6 text-sm">
            +{result.points} pts · +{depthFor(result.points).toLocaleString("en-US")} m
          </p>
        </>
      ) : (
        <>
          <div className="mb-3 flex justify-center">
            <TierBadge tier="miss" large showName />
          </div>
          <h2 id="reveal-title" className="font-pixel mb-3 text-lg text-muted">
            Miss
          </h2>
          <p className="mb-4">{result.missReason ? MISS_TEXT[result.missReason] : MISS_TEXT.unrecognized}</p>
          {result.typedText.trim() && (
            <p className="mb-4 text-sm text-muted">
              You typed: <span className="line-through">{result.typedText}</span>
            </p>
          )}
          <p className="font-pixel mb-6 text-sm">+0 pts · +0 m</p>
        </>
      )}
      <button type="button" className="btn btn-primary px-8" onClick={onNext} disabled={disabled} autoFocus>
        {last ? "Surface" : "Descend"}
      </button>
    </section>
  );
}
