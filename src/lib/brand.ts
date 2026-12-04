/**
 * Which edition is running. Fathom is the default; the browser build can switch to
 * Seaweed mode (cannabis trivia), which has its own prompts, saves and look.
 */
export type BrandId = "fathom" | "seaweed";

export interface Brand {
  id: BrandId;
  /** used in share text, e.g. "Fathom #3 🪼 335" */
  name: string;
  logo: string;
  tagline: string;
  /** localStorage key for the player's settings and logbook */
  storageKey: string;
  /** localStorage key for the browser build's in-page database */
  dbKey: string;
}

export const BRANDS: Record<BrandId, Brand> = {
  fathom: {
    id: "fathom",
    name: "Fathom",
    logo: "FATHOM",
    tagline: "the daily dive",
    storageKey: "fathom:v1",
    dbKey: "fathom:db:v1",
  },
  seaweed: {
    id: "seaweed",
    name: "Seaweed",
    logo: "SEAWEED",
    tagline: "the daily dive, but greener",
    storageKey: "seaweed:v1",
    dbKey: "seaweed:db:v1",
  },
};

let current: Brand = BRANDS.fathom;
let switchable = false;

export const brand = () => current;
/** true only in builds that ship both question sets */
export const canSwitchBrand = () => switchable;

export function setBrand(id: BrandId, opts: { switchable?: boolean } = {}) {
  current = BRANDS[id];
  switchable = opts.switchable ?? switchable;
}

/** Remembered choice for the browser build. */
export const PACK_KEY = "fathom:pack";
