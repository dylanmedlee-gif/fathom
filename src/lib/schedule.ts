import { ROUNDS_PER_DIVE } from "./constants";
import { seededShuffle } from "./prng";

export const SCHEDULE_SEED = "fathom-v1";

export interface Schedule {
  version: 1;
  seed: string;
  /** index into `boards` where each seeded cycle starts */
  cycleStarts: number[];
  boards: string[][];
}

export function emptySchedule(): Schedule {
  return { version: 1, seed: SCHEDULE_SEED, cycleStarts: [0], boards: [] };
}

/**
 * Extends `existing` (never rewriting history) so that every prompt id appears in
 * the current cycle. Deterministic: same inputs -> same output.
 * - New prompts are seeded-shuffled and chunked into boards of 7.
 * - A final partial chunk is topped up with prompts drawn from a fresh seeded
 *   cycle (excluding ids already on that board), so no prompt is left waiting.
 */
export function extendSchedule(
  existing: Schedule | null,
  allPromptIds: string[],
  size: number = ROUNDS_PER_DIVE,
): Schedule {
  const sched: Schedule = existing
    ? { ...existing, cycleStarts: [...existing.cycleStarts], boards: existing.boards.map((b) => [...b]) }
    : emptySchedule();
  const ids = [...new Set(allPromptIds)].sort();
  const cycleStart = sched.cycleStarts[sched.cycleStarts.length - 1] ?? 0;
  const inCycle = new Set(sched.boards.slice(cycleStart).flat());
  const unscheduled = ids.filter((id) => !inCycle.has(id));
  if (unscheduled.length === 0) return sched;

  const order = seededShuffle(unscheduled, `${sched.seed}:cycle${sched.cycleStarts.length}:from${sched.boards.length}`);
  for (let i = 0; i + size <= order.length; i += size) sched.boards.push(order.slice(i, i + size));
  const rest = order.slice(order.length - (order.length % size));
  if (rest.length > 0) {
    const filler = seededShuffle(
      ids.filter((id) => !rest.includes(id)),
      `${sched.seed}:fill${sched.boards.length}`,
    );
    sched.boards.push([...rest, ...filler.slice(0, size - rest.length)]);
  }
  return sched;
}

/** Board for a given day number: (N - 1) mod boardCount. */
export function boardIndexForDay(dayNumber: number, boardCount: number): number {
  if (boardCount <= 0) throw new Error("schedule has no boards");
  return (((dayNumber - 1) % boardCount) + boardCount) % boardCount;
}
