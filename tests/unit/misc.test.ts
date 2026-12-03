import { describe, expect, it } from "vitest";
import { boardIndexForDay, extendSchedule } from "@/lib/schedule";
import { getTimings } from "@/lib/timing";
import { validatePrompts } from "@/lib/validate";
import { ans, prompt } from "./helpers";

describe("schedule", () => {
  const ids = Array.from({ length: 23 }, (_, i) => `p${String(i).padStart(2, "0")}`);
  it("is deterministic and chunks into 7s", () => {
    const a = extendSchedule(null, ids);
    const b = extendSchedule(null, [...ids].reverse());
    expect(a).toEqual(b);
    expect(a.boards.every((x) => x.length === 7 && new Set(x).size === 7)).toBe(true);
    expect(new Set(a.boards.flat())).toEqual(new Set(ids));
  });
  it("is idempotent and appends without rewriting history", () => {
    const a = extendSchedule(null, ids);
    expect(extendSchedule(a, ids)).toEqual(a);
    const more = [...ids, ...Array.from({ length: 7 }, (_, i) => `new${i}`)];
    const c = extendSchedule(a, more);
    expect(c.boards.slice(0, a.boards.length)).toEqual(a.boards);
    expect(new Set(c.boards.slice(a.boards.length).flat())).toEqual(new Set(more.filter((x) => x.startsWith("new"))));
  });
  it("maps day N to board (N - 1) mod count", () => {
    expect(boardIndexForDay(1, 11)).toBe(0);
    expect(boardIndexForDay(11, 11)).toBe(10);
    expect(boardIndexForDay(12, 11)).toBe(0);
    expect(boardIndexForDay(0, 11)).toBe(10);
  });
});

describe("timing flag", () => {
  it("fast timers only outside production", () => {
    expect(getTimings({ FATHOM_FAST_TIMERS: "1", NODE_ENV: "development" })).toEqual({ previewMs: 300, answerMs: 3000 });
    expect(getTimings({ FATHOM_FAST_TIMERS: "1", NODE_ENV: "production" })).toEqual({ previewMs: 3000, answerMs: 25000 });
    expect(getTimings({})).toEqual({ previewMs: 3000, answerMs: 25000 });
  });
});

describe("validatePrompts", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ans(`a${i}`, { name: `Answer ${i}x` }));
  const file = (p: ReturnType<typeof prompt>) => ({ file: `${p.id}.json`, prompt: p });
  it("accepts a good prompt", () => {
    expect(validatePrompts([file(prompt(many(40)))])).toEqual([]);
  });
  it("flags small sets, bad text, collisions, two pearls, bad popularity", () => {
    const answers = many(39);
    answers.push(ans("dupe", { name: "Answer 1x" }));
    answers[0].pearl = true;
    answers[1].pearl = true;
    answers[2].manualPopularity = 7;
    const p = { ...prompt(answers), text: "List a thing" };
    const errs = validatePrompts([file(p), file(p)]).join("\n");
    expect(errs).toMatch(/duplicate prompt id/);
    expect(errs).toMatch(/must start with "Name a"/);
    expect(errs).toMatch(/collides/);
    expect(errs).toMatch(/2 pearls/);
    expect(errs).toMatch(/manualPopularity/);
  });
  it("flags plural collisions after normalization", () => {
    const answers = many(40);
    answers.push(ans("cats", { name: "Cats" }), ans("cat-x", { name: "Cat" }));
    expect(validatePrompts([file(prompt(answers))]).join("\n")).toMatch(/collides/);
  });
});
