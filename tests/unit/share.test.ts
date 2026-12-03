import { describe, expect, it } from "vitest";
import { buildShareText, type ShareableResult } from "@/lib/share";

const tiers: ShareableResult["tiers"] = ["shoal", "abyss", "shoal", "reef", "surface", "reef", "pearl"];
const base: ShareableResult = { mode: "daily", dayNumber: 140, endlessNumber: null, isOfficial: true, totalScore: 335, tiers };
const off = { includeLink: false, siteUrl: "https://fathom.example" };

describe("buildShareText", () => {
  it("official daily", () => {
    expect(buildShareText(base, off)).toBe("Fathom #140 🪼 335\n🐠🐙🐠🪸🌊🪸🦪");
  });
  it("practice daily", () => {
    expect(buildShareText({ ...base, isOfficial: false, totalScore: 410 }, off)).toBe("Fathom #140 ↻ 🪼 410\n🐠🐙🐠🪸🌊🪸🦪");
  });
  it("archive", () => {
    expect(buildShareText({ ...base, mode: "archive", dayNumber: 98, isOfficial: false, totalScore: 250 }, off)).toBe(
      "Fathom #98 (archive) 🪼 250\n🐠🐙🐠🪸🌊🪸🦪",
    );
  });
  it("endless", () => {
    expect(
      buildShareText({ ...base, mode: "endless", dayNumber: null, endlessNumber: 12, isOfficial: false, totalScore: 185 }, off),
    ).toBe("Fathom ∞ #12 🪼 185\n🐠🐙🐠🪸🌊🪸🦪");
  });
  it("misses and red herrings", () => {
    const t = buildShareText({ ...base, tiers: ["miss", "red_herring", null, "surface", "miss", "miss", "miss"] }, off);
    expect(t.split("\n")[1]).toBe("⚫🎣⚫🌊⚫⚫⚫");
  });
  it("adds the link line only when enabled", () => {
    expect(buildShareText(base, { includeLink: true, siteUrl: "https://fathom.example" })).toBe(
      "Fathom #140 🪼 335\n🐠🐙🐠🪸🌊🪸🦪\nhttps://fathom.example",
    );
    expect(buildShareText(base, { includeLink: true, siteUrl: null }).split("\n")).toHaveLength(2);
  });
  it("never includes answers", () => {
    expect(buildShareText(base, off).replace("Fathom", "")).not.toMatch(/[a-z]/i);
  });
});
