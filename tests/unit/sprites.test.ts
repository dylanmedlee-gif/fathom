import { describe, expect, it } from "vitest";
import { JELLY_GRID, JELLY_VARIANTS, jellyRects } from "@/components/sprites/jelly";
import { MASCOT_UNLOCKS } from "@/lib/progress";

describe("jelly sprite", () => {
  it("is a 16×16 grid using only palette keys", () => {
    expect(JELLY_GRID).toHaveLength(16);
    for (const row of JELLY_GRID) expect(row).toMatch(/^[.OBHEMT]{16}$/);
  });
  it("has a palette for every unlockable variant", () => {
    for (const m of MASCOT_UNLOCKS) expect(JELLY_VARIANTS[m.id].name).toBe(m.name);
  });
  it("run-length rects cover exactly the opaque pixels", () => {
    const opaque = JELLY_GRID.join("").replace(/\./g, "").length;
    expect(jellyRects().reduce((s, r) => s + r.w, 0)).toBe(opaque);
  });
});
