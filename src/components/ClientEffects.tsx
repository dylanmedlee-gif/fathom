"use client";

import { useEffect } from "react";
import { prefersReducedMotion, useStore } from "@/lib/client/storage";
import { setSoundEnabled, unlockAudio } from "@/lib/sfx";

/** Applies settings to <html> and unlocks audio on the first gesture. */
export function ClientEffects() {
  const { settings } = useStore();
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.colorblind = String(settings.colorblind);
    el.dataset.reducedMotion = String(prefersReducedMotion(settings));
    setSoundEnabled(settings.sound);
  }, [settings]);
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  return null;
}
