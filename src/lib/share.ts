import { SHARE_ICON } from "./constants";
import { brand } from "./brand";
import { tierEmoji, type RoundTier } from "./tiers";
import type { DiveMode } from "./types";

export interface ShareableResult {
  mode: DiveMode;
  dayNumber: number | null;
  endlessNumber: number | null;
  isOfficial: boolean;
  totalScore: number;
  tiers: (RoundTier | null)[];
}

export interface ShareSettings {
  includeLink: boolean;
  siteUrl?: string | null;
}

/** Spec §13. Never includes answers. */
export function buildShareText(result: ShareableResult, settings: ShareSettings): string {
  const GAME_NAME = brand().name;
  let line1: string;
  if (result.mode === "endless") {
    line1 = `${GAME_NAME} ∞ #${result.endlessNumber ?? 0} ${SHARE_ICON} ${result.totalScore}`;
  } else if (result.mode === "archive") {
    line1 = `${GAME_NAME} #${result.dayNumber ?? 0} (archive) ${SHARE_ICON} ${result.totalScore}`;
  } else if (result.isOfficial) {
    line1 = `${GAME_NAME} #${result.dayNumber ?? 0} ${SHARE_ICON} ${result.totalScore}`;
  } else {
    line1 = `${GAME_NAME} #${result.dayNumber ?? 0} ↻ ${SHARE_ICON} ${result.totalScore}`;
  }
  const line2 = result.tiers.map((t) => tierEmoji(t)).join("");
  const lines = [line1, line2];
  if (settings.includeLink && settings.siteUrl) lines.push(settings.siteUrl);
  return lines.join("\n");
}
