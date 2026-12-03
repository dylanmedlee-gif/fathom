import { addDays } from "./day";
import type { DiveMode } from "./types";

/**
 * Spec §8.5: official = the first daily attempt a player starts on a given day,
 * completed without a restart, on the same game day.
 */
export function isOfficialAttempt(a: {
  mode: DiveMode;
  attemptIndex: number;
  boardDate: string | null;
  completedDate: string; // game-tz date at completion
}): boolean {
  return a.mode === "daily" && a.attemptIndex === 1 && a.boardDate === a.completedDate;
}

/**
 * Spec §5.3: a submission is counted only if it happened in the round where the
 * player first saw the prompt, the dive ends up official (practice never
 * touches tallies), and the player is under the daily cap.
 */
export function isCountedSubmission(r: {
  exposureFirstRoundId: string | null;
  roundId: string;
  attemptOfficial: boolean;
  countedTodayForPlayer: number;
  dailyCap: number;
}): boolean {
  return (
    r.exposureFirstRoundId === r.roundId && r.attemptOfficial && r.countedTodayForPlayer < r.dailyCap
  );
}

export interface StreakEntry {
  mode: DiveMode;
  /** board date (YYYY-MM-DD) for daily/archive dives */
  date: string | null;
}

/**
 * Spec §8.5: streak = consecutive game days on which the player completed any
 * daily attempt for that day's board. Archive and endless dives never count.
 * The current streak survives until the end of the day after the last dive.
 */
export function computeStreaks(history: StreakEntry[], today: string): { current: number; longest: number } {
  const days = new Set(history.filter((h) => h.mode === "daily" && h.date).map((h) => h.date as string));
  if (days.size === 0) return { current: 0, longest: 0 };
  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let current = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

export const MASCOT_UNLOCKS = [
  { id: "jelly", name: "Jelly", streak: 0 },
  { id: "moon", name: "Moon Jelly", streak: 5 },
  { id: "lantern", name: "Lantern Jelly", streak: 14 },
  { id: "crown", name: "Crown Jelly", streak: 30 },
  { id: "ghost", name: "Ghost Jelly", streak: 45 },
] as const;

export type MascotId = (typeof MASCOT_UNLOCKS)[number]["id"];

export function unlockedMascots(longestStreak: number): MascotId[] {
  return MASCOT_UNLOCKS.filter((m) => longestStreak >= m.streak).map((m) => m.id);
}
