"use client";

import type { TierId } from "./tiers";

/**
 * Tiny synthesized sound effects (Web Audio API, no files). The AudioContext is
 * created lazily on the first user gesture; every call is a no-op when muted.
 */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

export function unlockAudio() {
  if (ctx || typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.12, slideTo?: number) {
  if (!ctx || !enabled) return;
  if (ctx.state === "suspended") void ctx.resume();
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const TIER_PITCH: Record<TierId, number> = {
  surface: 392,
  red_herring: 415,
  shoal: 466,
  reef: 523,
  abyss: 622,
  pearl: 784,
};

export const sfx = {
  tick() {
    tone(1100, 0, 0.05, "square", 0.05);
  },
  reject() {
    tone(220, 0, 0.18, "sine", 0.14, 130);
  },
  accept(tier: TierId) {
    const f = TIER_PITCH[tier];
    tone(f, 0, 0.14, "triangle", 0.12);
    tone(f * 1.5, 0.09, 0.22, "triangle", 0.1);
    if (tier === "pearl") {
      tone(f * 2, 0.22, 0.18, "sine", 0.08);
      tone(f * 2.5, 0.32, 0.3, "sine", 0.07);
    }
  },
  miss() {
    tone(110, 0, 0.25, "sine", 0.18, 60);
  },
  surface() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.2, "triangle", 0.09));
  },
};
