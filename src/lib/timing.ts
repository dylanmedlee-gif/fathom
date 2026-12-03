import { ANSWER_MS, PREVIEW_MS } from "./constants";

/**
 * Server-side round timings. `FATHOM_FAST_TIMERS=1` shortens them for the e2e
 * smoke test, but only outside production builds: in production the flag is ignored.
 */
export function getTimings(env: Record<string, string | undefined> = process.env): {
  previewMs: number;
  answerMs: number;
} {
  const fast = env.FATHOM_FAST_TIMERS === "1" && env.NODE_ENV !== "production";
  return fast ? { previewMs: 300, answerMs: 3000 } : { previewMs: PREVIEW_MS, answerMs: ANSWER_MS };
}
