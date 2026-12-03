import type { RoundTier } from "../tiers";
import type { DiveMode } from "../types";

export interface AttemptInfo {
  attemptId: string;
  mode: DiveMode;
  dayNumber: number | null;
  endlessNumber: number | null;
  attemptIndex: number;
  roundCount: number;
}

export interface RoundResult {
  roundIndex: number;
  status: "accepted" | "missed";
  answerName: string | null;
  tier: RoundTier;
  points: number;
  missReason: "blank" | "unrecognized" | null;
  typedText: string;
}

export interface StartPayload {
  roundIndex: number;
  promptId: string;
  promptText: string;
  notes?: string;
  previewEndsAt: string;
  deadlineAt: string;
  serverNow: string;
  mode: DiveMode;
  rolledOver: boolean;
}

export type SubmitPayload =
  | (RoundResult & { status: "accepted" | "missed" })
  | { status: "correction"; suggestion: string }
  | { status: "rejected" }
  | { status: "expired" };

export interface AttemptState extends AttemptInfo {
  status: "active" | "complete" | "abandoned";
  rolledOver: boolean;
  totalScore: number;
  serverNow: string;
  rounds: {
    roundIndex: number;
    state: "pending" | "active" | "accepted" | "missed";
    promptText: string | null;
    notes?: string;
    previewEndsAt: string | null;
    deadlineAt: string | null;
    result: RoundResult | null;
  }[];
}

export interface ResultsPayload extends AttemptInfo {
  isOfficial: boolean;
  totalScore: number;
  depth: number;
  date: string | null;
  verdictIndex: number;
  verdict: string;
  rounds: (RoundResult & { promptText: string })[];
  tiers: RoundTier[];
  percentile: { value: number | null; sample: number; practice: boolean; enough: boolean } | null;
  histogram: number[] | null;
  playerBin: number;
}

export interface HaulPayload {
  promptText: string;
  roundIndex: number;
  yourAnswerId: string | null;
  answers: { id: string; name: string; tier: Exclude<RoundTier, "miss">; points: number }[];
}

export interface TodayPayload {
  dayNumber: number;
  date: string;
  resetsAt: string;
  gameTz: string;
}

export function modeLabel(a: { mode: DiveMode; dayNumber: number | null; endlessNumber: number | null }) {
  if (a.mode === "endless") return `Endless #${a.endlessNumber ?? "?"}`;
  if (a.mode === "archive") return `Archive #${a.dayNumber ?? "?"}`;
  return `Dive #${a.dayNumber ?? "?"}`;
}
