import { describe, expect, it } from "vitest";
import { computeStreaks, isCountedSubmission, isOfficialAttempt, unlockedMascots } from "@/lib/progress";

describe("official vs practice", () => {
  const ok = { mode: "daily" as const, attemptIndex: 1, boardDate: "2026-12-02", completedDate: "2026-12-02" };
  it("first daily attempt completed on the day is official", () => {
    expect(isOfficialAttempt(ok)).toBe(true);
  });
  it("replays and restarts (attemptIndex > 1) are practice", () => {
    expect(isOfficialAttempt({ ...ok, attemptIndex: 2 })).toBe(false);
  });
  it("archive and endless are practice", () => {
    expect(isOfficialAttempt({ ...ok, mode: "archive" })).toBe(false);
    expect(isOfficialAttempt({ ...ok, mode: "endless", boardDate: null })).toBe(false);
  });
  it("a daily finished after midnight is practice", () => {
    expect(isOfficialAttempt({ ...ok, completedDate: "2026-12-03" })).toBe(false);
  });
});

describe("counted submissions", () => {
  const base = { exposureFirstRoundId: "r1", roundId: "r1", attemptOfficial: true, countedTodayForPlayer: 0, dailyCap: 200 };
  it("counts first exposure in an official dive", () => {
    expect(isCountedSubmission(base)).toBe(true);
  });
  it("never counts a prompt the player already saw (replay/restart/archive/endless repeat)", () => {
    expect(isCountedSubmission({ ...base, roundId: "r2" })).toBe(false);
  });
  it("never counts practice dives", () => {
    expect(isCountedSubmission({ ...base, attemptOfficial: false })).toBe(false);
  });
  it("respects the per-player daily cap", () => {
    expect(isCountedSubmission({ ...base, countedTodayForPlayer: 199 })).toBe(true);
    expect(isCountedSubmission({ ...base, countedTodayForPlayer: 200 })).toBe(false);
  });
});

describe("streaks", () => {
  const d = (date: string) => ({ mode: "daily" as const, date });
  it("counts consecutive daily days ending today", () => {
    expect(computeStreaks([d("2026-12-01"), d("2026-12-02"), d("2026-12-03")], "2026-12-03")).toEqual({ current: 3, longest: 3 });
  });
  it("stays alive until the end of the next day", () => {
    expect(computeStreaks([d("2026-12-01"), d("2026-12-02")], "2026-12-03").current).toBe(2);
    expect(computeStreaks([d("2026-12-01"), d("2026-12-02")], "2026-12-04").current).toBe(0);
  });
  it("practice dailies count, duplicates count once", () => {
    expect(computeStreaks([d("2026-12-01"), d("2026-12-01"), d("2026-12-02")], "2026-12-02")).toEqual({ current: 2, longest: 2 });
  });
  it("archive and endless dives never count", () => {
    const h = [d("2026-12-01"), { mode: "archive" as const, date: "2026-12-02" }, { mode: "endless" as const, date: null }, d("2026-12-03")];
    expect(computeStreaks(h, "2026-12-03")).toEqual({ current: 1, longest: 1 });
  });
  it("tracks longest separately from current", () => {
    const h = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07"].map(d);
    expect(computeStreaks(h, "2026-12-07")).toEqual({ current: 1, longest: 4 });
  });
  it("unlocks mascots by longest streak", () => {
    expect(unlockedMascots(0)).toEqual(["jelly"]);
    expect(unlockedMascots(14)).toEqual(["jelly", "moon", "lantern"]);
    expect(unlockedMascots(45)).toHaveLength(5);
  });
});
