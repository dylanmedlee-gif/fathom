import { describe, expect, it } from "vitest";
import { dateForDayNumber, dateInGameTz, dayNumberFor, nextResetISO } from "@/lib/day";

describe("dayNumberFor", () => {
  it("epoch is dive #1", () => {
    expect(dayNumberFor("2026-12-01")).toBe(1);
    expect(dayNumberFor("2026-12-02")).toBe(2);
    expect(dayNumberFor("2027-01-01")).toBe(32);
    expect(dayNumberFor("2027-12-01")).toBe(366);
  });
  it("is unaffected by DST transitions", () => {
    expect(dayNumberFor("2027-03-15", "2027-03-13")).toBe(3);
    expect(dayNumberFor("2027-11-08", "2027-11-06")).toBe(3);
  });
  it("round-trips with dateForDayNumber", () => {
    for (const n of [1, 2, 31, 100, 365, 1000]) expect(dayNumberFor(dateForDayNumber(n))).toBe(n);
  });
});

describe("dateInGameTz", () => {
  it("uses New York local date", () => {
    expect(dateInGameTz(new Date("2026-12-02T04:59:59Z"))).toBe("2026-12-01"); // 23:59:59 EST
    expect(dateInGameTz(new Date("2026-12-02T05:00:00Z"))).toBe("2026-12-02"); // 00:00 EST
    expect(dateInGameTz(new Date("2027-07-01T03:59:59Z"))).toBe("2027-06-30"); // 23:59:59 EDT
    expect(dateInGameTz(new Date("2027-07-01T04:00:00Z"))).toBe("2027-07-01");
  });
});

describe("nextResetISO", () => {
  it("is local midnight in winter (EST, UTC-5)", () => {
    expect(nextResetISO(new Date("2026-12-02T18:00:00Z"))).toBe("2026-12-03T05:00:00.000Z");
  });
  it("is local midnight in summer (EDT, UTC-4)", () => {
    expect(nextResetISO(new Date("2027-07-04T12:00:00Z"))).toBe("2027-07-05T04:00:00.000Z");
  });
  it("handles the March DST week (spring forward 2027-03-14)", () => {
    expect(nextResetISO(new Date("2027-03-13T12:00:00Z"))).toBe("2027-03-14T05:00:00.000Z"); // midnight EST
    expect(nextResetISO(new Date("2027-03-14T12:00:00Z"))).toBe("2027-03-15T04:00:00.000Z"); // midnight EDT
    expect(nextResetISO(new Date("2027-03-14T06:59:00Z"))).toBe("2027-03-15T04:00:00.000Z"); // 01:59 EST, before jump
  });
  it("handles the November DST week (fall back 2027-11-07)", () => {
    expect(nextResetISO(new Date("2027-11-06T12:00:00Z"))).toBe("2027-11-07T04:00:00.000Z"); // midnight EDT
    expect(nextResetISO(new Date("2027-11-07T12:00:00Z"))).toBe("2027-11-08T05:00:00.000Z"); // midnight EST
    expect(nextResetISO(new Date("2027-11-07T05:30:00Z"))).toBe("2027-11-08T05:00:00.000Z"); // 01:30 EDT (first)
    expect(nextResetISO(new Date("2027-11-07T06:30:00Z"))).toBe("2027-11-08T05:00:00.000Z"); // 01:30 EST (second)
  });
  it("just before and at midnight", () => {
    expect(nextResetISO(new Date("2026-12-03T04:59:59Z"))).toBe("2026-12-03T05:00:00.000Z");
    expect(nextResetISO(new Date("2026-12-03T05:00:00Z"))).toBe("2026-12-04T05:00:00.000Z");
  });
});
