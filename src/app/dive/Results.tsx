"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HAUL_ORDER, TIERS, VERDICTS, type TierId } from "@/lib/tiers";
import { buildShareText } from "@/lib/share";
import { api } from "@/lib/client/api";
import { useHydrated, useStore } from "@/lib/client/storage";
import { modeLabel, type HaulPayload, type ResultsPayload } from "@/lib/client/types";
import { TierBadge } from "@/components/TierBadge";

export function Results({
  payload,
  onDiveAgain,
  onNewEndless,
  onRestart,
}: {
  payload: ResultsPayload;
  onDiveAgain: () => void;
  onNewEndless: () => void;
  onRestart: () => void;
}) {
  const p = payload;
  return (
    <div className="space-y-6 animate-rise" data-testid="results">
      <section className="panel p-6 text-center">
        <p className="mb-1 text-sm text-muted">
          {modeLabel(p)} ·{" "}
          <span
            className={`rounded px-1.5 py-0.5 text-xs font-semibold ${p.isOfficial ? "bg-cyan text-deep" : "bg-white/10"}`}
            data-testid="official-label"
          >
            {p.isOfficial ? "official" : "practice"}
          </span>
        </p>
        <h1 className="sr-only">Results</h1>
        <p className="font-pixel my-3 text-4xl text-cyan" data-testid="total-score">
          {p.totalScore}
        </p>
        <p className="text-muted">
          points · <span className="font-pixel text-sm text-pearl">{p.depth.toLocaleString("en-US")} m</span> deep
        </p>
        <p className="mt-4 text-lg" data-testid="verdict">
          {p.verdict}
        </p>
      </section>

      <VerdictLadder index={p.verdictIndex} />
      {p.percentile && <Percentile p={p} />}
      <DiveLog p={p} />
      <Share p={p} />
      <Rating attemptId={p.attemptId} />

      <section className="flex flex-wrap justify-center gap-3 pb-4">
        <button type="button" className="btn btn-primary" onClick={onDiveAgain}>
          Dive again
        </button>
        <button type="button" className="btn" onClick={onNewEndless}>
          New endless dive
        </button>
        <Link href="/" className="btn">
          Back to surface
        </Link>
        <button type="button" className="btn btn-danger" onClick={onRestart}>
          ↻ Restart dive
        </button>
      </section>
    </div>
  );
}

function VerdictLadder({ index }: { index: number }) {
  return (
    <section className="panel p-4" aria-labelledby="ladder-h">
      <h2 id="ladder-h" className="mb-3 text-sm font-semibold text-muted">
        verdict ladder
      </h2>
      <ol className="space-y-1.5">
        {VERDICTS.map((v, i) => (
          <li
            key={v.label}
            aria-current={i === index ? "true" : undefined}
            className={`flex gap-3 rounded-md px-3 py-1.5 text-sm ${
              i === index ? "border border-cyan bg-cyan/10 text-pearl" : "text-muted"
            }`}
          >
            <span className="font-pixel w-20 shrink-0 text-[10px] leading-5">{v.label}</span>
            <span>{v.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Percentile({ p }: { p: ResultsPayload }) {
  const pc = p.percentile!;
  const dayWord = p.mode === "daily" ? "today's" : "that day's";
  const hist = p.histogram ?? [];
  const max = Math.max(1, ...hist);
  return (
    <section className="panel p-4" aria-labelledby="pct-h">
      <h2 id="pct-h" className="mb-2 text-sm font-semibold text-muted">
        the crowd
      </h2>
      {pc.enough && pc.value !== null ? (
        <p className="mb-3 text-lg" data-testid="percentile">
          Deeper than <span className="font-pixel text-cyan">{pc.value}%</span> of {dayWord} divers
          {pc.practice && <span className="text-muted"> (practice)</span>}
        </p>
      ) : (
        <p className="mb-3" data-testid="percentile">
          Not enough divers yet {p.mode === "daily" ? "today" : "that day"} ({pc.sample})
        </p>
      )}
      {hist.length > 0 && (
        <figure>
          <div className="flex h-24 items-end gap-0.5" aria-hidden>
            {hist.map((n, i) => (
              <div
                key={i}
                className="flex-1 rounded-t"
                style={{
                  height: `${Math.max(3, (n / max) * 100)}%`,
                  background: i === p.playerBin ? "var(--color-cyan)" : "rgb(127 163 168 / 0.35)",
                }}
                title={`${i * 50}–${i === 13 ? 700 : i * 50 + 49}: ${n}`}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted" aria-hidden>
            <span>0</span>
            <span>350</span>
            <span>700</span>
          </div>
          <figcaption className="sr-only">
            Official scores in bins of 50 points:{" "}
            {hist.map((n, i) => `${i * 50} to ${i === 13 ? 700 : i * 50 + 49}: ${n}`).join("; ")}. Your bin starts at{" "}
            {p.playerBin * 50}.
          </figcaption>
        </figure>
      )}
    </section>
  );
}

function DiveLog({ p }: { p: ResultsPayload }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="panel p-4" aria-labelledby="log-h">
      <h2 id="log-h" className="mb-3 text-sm font-semibold text-muted">
        dive log
      </h2>
      <ol className="divide-y divide-white/10">
        {p.rounds.map((r) => (
          <li key={r.roundIndex} className="py-2">
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded text-left hover:bg-white/5"
              aria-expanded={open === r.roundIndex}
              aria-controls={`haul-${r.roundIndex}`}
              onClick={() => setOpen(open === r.roundIndex ? null : r.roundIndex)}
            >
              <span className="font-pixel w-5 shrink-0 text-[10px] text-muted">{r.roundIndex + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{r.promptText}</span>
                <span className="block text-sm text-muted">
                  {r.answerName ?? (r.typedText.trim() ? <span className="line-through">{r.typedText}</span> : "—")}
                </span>
              </span>
              <TierBadge tier={r.tier} />
              <span className="font-pixel w-10 shrink-0 text-right text-[10px]">+{r.points}</span>
              <span aria-hidden className="text-muted">
                {open === r.roundIndex ? "▴" : "▾"}
              </span>
            </button>
            {open === r.roundIndex && <Haul attemptId={p.attemptId} roundIndex={r.roundIndex} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Haul({ attemptId, roundIndex }: { attemptId: string; roundIndex: number }) {
  const [data, setData] = useState<HaulPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TierId | null>(null);

  useEffect(() => {
    let live = true;
    api<HaulPayload>(`/api/attempts/${attemptId}/haul/${roundIndex}`)
      .then((d) => live && setData(d))
      .catch(() => live && setError("Couldn't haul that one up. Try again."));
    return () => {
      live = false;
    };
  }, [attemptId, roundIndex]);

  const shown = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.answers.filter((a) => (!filter || a.tier === filter) && (!q || a.name.toLowerCase().includes(q)));
  }, [data, query, filter]);

  return (
    <div id={`haul-${roundIndex}`} className="mt-3 rounded-lg border border-white/10 p-3">
      <h3 className="font-pixel mb-2 text-[10px] text-cyan">The Haul</h3>
      {error && <p className="text-sm text-coral">{error}</p>}
      {!data && !error && <p className="text-sm text-muted">Hauling…</p>}
      {data && (
        <>
          <input
            type="search"
            aria-label="Search the haul"
            placeholder="search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-2 w-full rounded border border-white/20 bg-deep/60 px-2 py-1.5 text-sm"
          />
          <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter by tier">
            {HAUL_ORDER.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={filter === t}
                onClick={() => setFilter(filter === t ? null : t)}
                className={`rounded-full border px-2 py-0.5 text-xs ${filter === t ? "bg-white/15" : ""}`}
                style={{ borderColor: `var(--tier-${t})` }}
              >
                {TIERS[t].emoji} {TIERS[t].name}
              </button>
            ))}
          </div>
          <p className="mb-1 text-xs text-muted">
            {shown.length} of {data.answers.length}
          </p>
          <ul className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
            {shown.map((a) => (
              <li
                key={a.id}
                className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-sm ${
                  a.id === data.yourAnswerId ? "bg-cyan/15 font-semibold" : ""
                }`}
              >
                <span>
                  {a.name}
                  {a.id === data.yourAnswerId && <span className="ml-1 text-xs text-cyan">(you)</span>}
                </span>
                <TierBadge tier={a.tier} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Share({ p }: { p: ResultsPayload }) {
  const { settings } = useStore();
  const hydrated = useHydrated();
  const [copied, setCopied] = useState(false);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (hydrated ? window.location.origin : null);
  const text = buildShareText(p, { includeLink: settings.includeLink, siteUrl });
  const canShare = hydrated && typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      ta.remove();
    }
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <section className="panel p-4" aria-labelledby="share-h">
      <h2 id="share-h" className="mb-2 text-sm font-semibold text-muted">
        share
      </h2>
      <pre className="mb-3 whitespace-pre-wrap rounded bg-black/30 p-3 font-sans text-base" data-testid="share-text">
        {text}
      </pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => void copy()}>
          {copied ? "Copied!" : "Copy result"}
        </button>
        {canShare && (
          <button
            type="button"
            className="btn"
            onClick={() => void navigator.share({ text }).catch(() => undefined)}
          >
            Share
          </button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {copied ? "Copied!" : ""}
      </p>
    </section>
  );
}

function Rating({ attemptId }: { attemptId: string }) {
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function send() {
    setState("sending");
    try {
      await api("/api/feedback", { method: "POST", body: { attemptId, rating, note } });
      setState("sent");
    } catch {
      setState("error");
    }
  }

  if (state === "sent") {
    return (
      <section className="panel p-4 text-center text-sm" aria-live="polite">
        Thanks. Logged.
      </section>
    );
  }
  return (
    <section className="panel p-4" aria-labelledby="rate-h">
      <h2 id="rate-h" className="mb-2 text-sm font-semibold text-muted">
        rate this dive
      </h2>
      <div className="mb-2 flex gap-1" role="radiogroup" aria-label="Rating, 1 to 5 stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => setRating(rating === n ? null : n)}
            className={`text-2xl ${rating !== null && n <= rating ? "text-[#ffe066]" : "text-white/25"}`}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        aria-label="Optional note"
        placeholder="optional note…"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="mb-2 w-full rounded border border-white/20 bg-deep/60 px-2 py-1.5 text-sm"
        rows={2}
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="btn"
          disabled={state === "sending" || (rating === null && !note.trim())}
          onClick={() => void send()}
        >
          Send
        </button>
        {state === "error" && <span className="text-sm text-coral">Signal lost. Try again.</span>}
      </div>
    </section>
  );
}
