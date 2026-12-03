import type { MascotId } from "@/lib/progress";

/**
 * "Jelly", an original 16×16 pixel-art jellyfish.
 * Legend: . transparent · O outline · B bell · H highlight · E eye · M mouth · T tentacle
 */
export const JELLY_GRID: readonly string[] = [
  "................",
  ".....OOOOOO.....",
  "...OOBBBBBBOO...",
  "..OBBHHBBBBBBO..",
  ".OBHHBBBBBBBBBO.",
  ".OBHBBBBBBBBBBO.",
  "OBBBBEBBBBEBBBBO",
  "OBBBBEBBBBEBBBBO",
  "OBBBBBBMMBBBBBBO",
  ".OOBOOBOOBOOBOO.",
  ".T..T..T..T..T..",
  "..T..T..T..T..T.",
  ".T..T..T..T..T..",
  "..T..T..T..T..T.",
  ".T.....T.....T..",
  "................",
];

export type JellyPalette = Record<"O" | "B" | "H" | "E" | "M" | "T", string>;

/** Palette swaps of the same grid, unlocked by longest streak (see MASCOT_UNLOCKS). */
export const JELLY_VARIANTS: Record<MascotId, { name: string; palette: JellyPalette }> = {
  jelly: {
    name: "Jelly",
    palette: { O: "#7a2d5a", B: "#ff9ecf", H: "#ffe3f1", E: "#021219", M: "#ff5d8f", T: "#ffb8dc" },
  },
  moon: {
    name: "Moon Jelly",
    palette: { O: "#3d5a7a", B: "#cfe6ff", H: "#ffffff", E: "#021219", M: "#8fb3e0", T: "#b8d4f5" },
  },
  lantern: {
    name: "Lantern Jelly",
    palette: { O: "#8a4b0f", B: "#ffb347", H: "#fff1c2", E: "#021219", M: "#ff7a59", T: "#ffd08a" },
  },
  crown: {
    name: "Crown Jelly",
    palette: { O: "#4b2a8a", B: "#b48cff", H: "#ffe066", E: "#021219", M: "#ff5d73", T: "#d9c2ff" },
  },
  ghost: {
    name: "Ghost Jelly",
    palette: { O: "#7fa3a8", B: "#dfe9e7", H: "#ffffff", E: "#3be8d0", M: "#b7cdd0", T: "#c5d6d8" },
  },
};

/** Horizontal runs of identical pixels, so the SVG stays small. */
export function jellyRects(grid: readonly string[] = JELLY_GRID) {
  const out: { x: number; y: number; w: number; c: keyof JellyPalette }[] = [];
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === c) w++;
      if (c !== ".") out.push({ x, y, w, c: c as keyof JellyPalette });
      x += w;
    }
  });
  return out;
}
