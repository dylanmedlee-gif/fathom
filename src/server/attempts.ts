import "server-only";
import crypto from "node:crypto";
import {
  COUNTED_PER_PLAYER_PER_DAY,
  MIN_PERCENTILE_SAMPLE,
  ROUNDS_PER_DIVE,
  SERVER_GRACE_MS,
} from "@/lib/constants";
import { dateForDayNumber, dateInGameTz, startOfDayUtc, todayInfo } from "@/lib/day";
import { matchAnswer } from "@/lib/match";
import { isCountedSubmission, isOfficialAttempt } from "@/lib/progress";
import { HAUL_ORDER, TIERS, isTierId, verdictIndex, VERDICTS, type RoundTier, type TierId } from "@/lib/tiers";
import { getTimings } from "@/lib/timing";
import type { DiveMode } from "@/lib/types";
import type { Attempt, Round } from "@prisma/client";
import { boardForDay, getBank, getPrompt } from "./bank";
import { prisma } from "./db";
import { HttpError } from "./errors";
import { tiersForAttempt } from "./snapshots";

type AttemptWithRounds = Attempt & { rounds: Round[] };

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

const boardDateOf = (boardKey: string) => (boardKey.startsWith("daily:") ? boardKey.slice(6) : null);

function info(a: Attempt): AttemptInfo {
  return {
    attemptId: a.id,
    mode: a.mode as DiveMode,
    dayNumber: a.dayNumber,
    endlessNumber: a.endlessNumber,
    attemptIndex: a.attemptIndex,
    roundCount: ROUNDS_PER_DIVE,
  };
}

function roundResult(r: Round): RoundResult | null {
  if (r.state !== "accepted" && r.state !== "missed") return null;
  const answerName =
    r.state === "accepted" && r.answerId
      ? (getPrompt(r.promptId).answers.find((a) => a.id === r.answerId)?.name ?? null)
      : null;
  return {
    roundIndex: r.roundIndex,
    status: r.state,
    answerName,
    tier: r.state === "accepted" && isTierId(r.tier) ? r.tier : "miss",
    points: r.points,
    missReason: (r.missReason as RoundResult["missReason"]) ?? null,
    typedText: r.typedText,
  };
}

async function loadAttempt(attemptId: string, playerId: string): Promise<AttemptWithRounds> {
  const a = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { rounds: { orderBy: { roundIndex: "asc" } } },
  });
  if (!a || a.playerId !== playerId) throw new HttpError(404, "attempt not found");
  return a;
}

/** Midnight rollover: an unfinished daily from a past day becomes an archive dive. */
async function applyRollover(a: AttemptWithRounds, now: Date): Promise<boolean> {
  if (a.mode !== "daily" || a.status !== "active") return false;
  if (boardDateOf(a.boardKey) === dateInGameTz(now)) return false;
  await prisma.attempt.update({ where: { id: a.id }, data: { mode: "archive" } });
  a.mode = "archive";
  return true;
}

/** Server is authoritative: active rounds past deadline + grace become misses. */
async function expireOverdue(a: AttemptWithRounds, now: Date): Promise<void> {
  if (a.status !== "active") return; // abandoned (restarted) dives never get ghost misses
  for (const r of a.rounds) {
    if (r.state === "active" && r.deadlineAt && now.getTime() > r.deadlineAt.getTime() + SERVER_GRACE_MS) {
      const res = await prisma.round.updateMany({
        where: { id: r.id, state: "active" },
        data: { state: "missed", points: 0, missReason: r.typedText.trim() ? "unrecognized" : "blank" },
      });
      if (res.count > 0) {
        r.state = "missed";
        r.points = 0;
        r.missReason = r.typedText.trim() ? "unrecognized" : "blank";
      }
    }
  }
}

function pickEndlessPrompts(excludeToday: Set<string>, recent: string[]): string[] {
  const all = [...getBank().prompts.keys()];
  const recentList = [...recent];
  let pool = all.filter((id) => !excludeToday.has(id) && !recentList.includes(id));
  // relax the exclusion oldest-first if the bank is too small
  while (pool.length < ROUNDS_PER_DIVE && recentList.length > 0) {
    recentList.shift();
    pool = all.filter((id) => !excludeToday.has(id) && !recentList.includes(id));
  }
  if (pool.length < ROUNDS_PER_DIVE) pool = all.filter((id) => !excludeToday.has(id));
  if (pool.length < ROUNDS_PER_DIVE) pool = all;
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, ROUNDS_PER_DIVE);
}

async function insertAttempt(data: {
  playerId: string;
  mode: DiveMode;
  boardKey: string;
  dayNumber: number | null;
  endlessNumber: number | null;
  promptIds: string[];
}): Promise<Attempt> {
  const prior = await prisma.attempt.aggregate({
    where: { playerId: data.playerId, boardKey: data.boardKey },
    _max: { attemptIndex: true },
  });
  return prisma.attempt.create({
    data: {
      ...data,
      promptIds: JSON.stringify(data.promptIds),
      attemptIndex: (prior._max.attemptIndex ?? 0) + 1,
      rounds: { create: data.promptIds.map((promptId, roundIndex) => ({ promptId, roundIndex })) },
    },
  });
}

export async function createAttempt(
  playerId: string,
  body: { mode: DiveMode; dayNumber?: number; recentPromptIds?: string[] },
): Promise<AttemptInfo> {
  const today = todayInfo();
  if (body.mode === "endless") {
    const endlessNumber =
      (await prisma.attempt.count({ where: { playerId, mode: "endless", attemptIndex: 1 } })) + 1;
    const promptIds = pickEndlessPrompts(new Set(boardForDay(today.dayNumber)), body.recentPromptIds ?? []);
    const a = await insertAttempt({
      playerId,
      mode: "endless",
      boardKey: `endless:${crypto.randomUUID()}`,
      dayNumber: null,
      endlessNumber,
      promptIds,
    });
    await Promise.all(promptIds.map((id) => tiersForAttempt(a, id))); // warm rolling snapshots
    return info(a);
  }
  let dayNumber = today.dayNumber;
  if (body.mode === "archive") {
    if (!body.dayNumber || body.dayNumber < 1 || body.dayNumber >= today.dayNumber) {
      throw new HttpError(400, "archive dives must be for a past day");
    }
    dayNumber = body.dayNumber;
  }
  const date = dateForDayNumber(dayNumber);
  const promptIds = boardForDay(dayNumber);
  const a = await insertAttempt({
    playerId,
    mode: body.mode,
    boardKey: `daily:${date}`,
    dayNumber,
    endlessNumber: null,
    promptIds,
  });
  // freeze the board: first request for a day computes and stores its tier snapshot
  await Promise.all(promptIds.map((id) => tiersForAttempt(a, id)));
  return info(a);
}

export async function startRound(attemptId: string, roundIndex: number, playerId: string) {
  const now = new Date();
  const a = await loadAttempt(attemptId, playerId);
  if (a.status !== "active") throw new HttpError(409, "attempt is not active");
  const rolledOver = await applyRollover(a, now);
  await expireOverdue(a, now);
  const r = a.rounds[roundIndex];
  if (!r) throw new HttpError(404, "round not found");
  const prompt = getPrompt(r.promptId);
  const payload = (round: Round) => ({
    roundIndex,
    promptId: prompt.id,
    promptText: prompt.text,
    notes: prompt.showNotes ? prompt.notes : undefined,
    previewEndsAt: round.previewEndsAt!.toISOString(),
    deadlineAt: round.deadlineAt!.toISOString(),
    serverNow: new Date().toISOString(),
    mode: a.mode,
    rolledOver,
  });
  if (r.state === "active") return payload(r); // idempotent resume
  if (r.state !== "pending") throw new HttpError(409, "round already finished");
  if (a.rounds.some((x) => x.roundIndex < roundIndex && (x.state === "pending" || x.state === "active"))) {
    throw new HttpError(409, "rounds must be played in order");
  }
  const { previewMs, answerMs } = getTimings();
  const previewEndsAt = new Date(now.getTime() + previewMs);
  const deadlineAt = new Date(previewEndsAt.getTime() + answerMs);
  // exposure ledger: only the first round in which a player ever sees a prompt
  await prisma.promptExposure.upsert({
    where: { playerId_promptId: { playerId, promptId: r.promptId } },
    create: { playerId, promptId: r.promptId, firstSeenAt: now, firstRoundId: r.id },
    update: {},
  });
  const updated = await prisma.round.update({
    where: { id: r.id },
    data: { state: "active", startedAt: now, previewEndsAt, deadlineAt },
  });
  return payload(updated);
}

async function acceptRound(a: Attempt, r: Round, answerId: string, tier: TierId, typedText: string) {
  const exposure = await prisma.promptExposure.findUnique({
    where: { playerId_promptId: { playerId: a.playerId, promptId: r.promptId } },
  });
  // eligibility is decided now; tallies are only written if the dive ends up official
  const eligible = exposure?.firstRoundId === r.id && a.mode === "daily" && a.attemptIndex === 1;
  const points = TIERS[tier].points;
  const res = await prisma.round.updateMany({
    where: { id: r.id, state: "active" },
    data: { state: "accepted", answerId, tier, points, typedText, eligible, missReason: null },
  });
  if (res.count > 0) {
    await prisma.attempt.update({ where: { id: a.id }, data: { totalScore: { increment: points } } });
  }
  const fresh = await prisma.round.findUniqueOrThrow({ where: { id: r.id } });
  return roundResult(fresh)!;
}

async function missRound(r: Round, typedText: string, reason: "blank" | "unrecognized") {
  await prisma.round.updateMany({
    where: { id: r.id, state: "active" },
    data: { state: "missed", points: 0, typedText, missReason: reason },
  });
  return roundResult(await prisma.round.findUniqueOrThrow({ where: { id: r.id } }))!;
}

async function matchFor(a: Attempt, r: Round, text: string) {
  const bank = getBank();
  const tiers = await tiersForAttempt(a, r.promptId);
  const result = matchAnswer(bank.indexes.get(r.promptId)!, text, tiers, bank.popularity.get(r.promptId)!);
  return { result, tiers };
}

export async function submitAnswer(
  attemptId: string,
  roundIndex: number,
  playerId: string,
  body: { text: string; confirmCorrection?: boolean; corrections?: boolean },
) {
  const now = new Date();
  const a = await loadAttempt(attemptId, playerId);
  const r = a.rounds[roundIndex];
  if (!r) throw new HttpError(404, "round not found");
  if (r.state === "accepted" || r.state === "missed") return { ...roundResult(r)!, status: r.state };
  if (r.state !== "active" || a.status !== "active") throw new HttpError(409, "round is not active");
  if (now.getTime() < r.previewEndsAt!.getTime() - SERVER_GRACE_MS) throw new HttpError(409, "preview still running");
  if (now.getTime() > r.deadlineAt!.getTime() + SERVER_GRACE_MS) return { status: "expired" as const };

  const text = body.text.slice(0, 256);
  const { result, tiers } = await matchFor(a, r, text);
  if (result.kind === "none") {
    await prisma.round.update({ where: { id: r.id }, data: { typedText: text } });
    return { status: "rejected" as const };
  }
  const answer = getPrompt(r.promptId).answers.find((x) => x.id === result.answerId)!;
  if (result.kind === "fuzzy" && body.corrections !== false && !body.confirmCorrection) {
    return { status: "correction" as const, suggestion: answer.name };
  }
  const res = await acceptRound(a, r, answer.id, tiers.get(answer.id) ?? "abyss", text);
  return { ...res, status: "accepted" as const };
}

export async function timeoutRound(
  attemptId: string,
  roundIndex: number,
  playerId: string,
  body: { text: string; corrections?: boolean },
): Promise<RoundResult> {
  const now = new Date();
  const a = await loadAttempt(attemptId, playerId);
  const r = a.rounds[roundIndex];
  if (!r) throw new HttpError(404, "round not found");
  const done = roundResult(r);
  if (done) return done;
  if (r.state !== "active") throw new HttpError(409, "round is not active");
  if (now.getTime() < r.deadlineAt!.getTime() - SERVER_GRACE_MS) throw new HttpError(409, "deadline not reached");
  const text = body.text.slice(0, 256);
  if (!text.trim()) return missRound(r, text, "blank");
  if (now.getTime() > r.deadlineAt!.getTime() + SERVER_GRACE_MS) return missRound(r, text, "unrecognized");
  const { result, tiers } = await matchFor(a, r, text);
  // a correction can't be confirmed after the clock runs out, so fuzzy only counts with corrections off
  if (result.kind === "exact" || (result.kind === "fuzzy" && body.corrections === false)) {
    return acceptRound(a, r, result.answerId, tiers.get(result.answerId) ?? "abyss", text);
  }
  return missRound(r, text, "unrecognized");
}

export async function restartAttempt(attemptId: string, playerId: string): Promise<AttemptInfo> {
  const now = new Date();
  const a = await loadAttempt(attemptId, playerId);
  if (a.status === "abandoned") throw new HttpError(409, "attempt was already restarted");
  if (a.status === "active") {
    await prisma.attempt.update({ where: { id: a.id }, data: { status: "abandoned" } });
  }
  let mode = a.mode as DiveMode;
  if (mode === "daily" && boardDateOf(a.boardKey) !== dateInGameTz(now)) mode = "archive";
  const next = await insertAttempt({
    playerId,
    mode,
    boardKey: a.boardKey,
    dayNumber: a.dayNumber,
    endlessNumber: a.endlessNumber,
    promptIds: JSON.parse(a.promptIds) as string[],
  });
  return info(next);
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

const binFor = (score: number) => Math.min(13, Math.floor(score / 50));

async function buildResults(a: AttemptWithRounds): Promise<ResultsPayload> {
  const rounds = a.rounds.map((r) => ({ ...roundResult(r)!, promptText: getPrompt(r.promptId).text }));
  const total = rounds.reduce((s, r) => s + r.points, 0);
  let percentile: ResultsPayload["percentile"] = null;
  let histogram: number[] | null = null;
  if (a.boardKey.startsWith("daily:")) {
    const pool = await prisma.attempt.findMany({
      where: { boardKey: a.boardKey, isOfficial: true, status: "complete" },
      select: { id: true, totalScore: true },
    });
    histogram = new Array(14).fill(0);
    for (const p of pool) histogram[binFor(p.totalScore)]++;
    const others = pool.filter((p) => p.id !== a.id);
    const below = others.filter((p) => p.totalScore < total).length;
    const denominator = a.isOfficial ? pool.length : pool.length + 1;
    const enough = pool.length >= MIN_PERCENTILE_SAMPLE;
    percentile = {
      value: enough && denominator > 0 ? Math.round((100 * below) / denominator) : null,
      sample: pool.length,
      practice: !a.isOfficial,
      enough,
    };
  }
  const vi = verdictIndex(total);
  return {
    ...info(a),
    isOfficial: a.isOfficial,
    totalScore: total,
    depth: total * 10,
    date: boardDateOf(a.boardKey),
    verdictIndex: vi,
    verdict: VERDICTS[vi].text,
    rounds,
    tiers: rounds.map((r) => r.tier),
    percentile,
    histogram,
    playerBin: binFor(total),
  };
}

export async function completeAttempt(attemptId: string, playerId: string): Promise<ResultsPayload> {
  const now = new Date();
  const a = await loadAttempt(attemptId, playerId);
  if (a.status === "complete") return buildResults(a);
  if (a.status !== "active") throw new HttpError(409, "attempt was abandoned");
  await applyRollover(a, now);
  await expireOverdue(a, now);
  if (a.rounds.some((r) => r.state === "pending" || r.state === "active")) {
    throw new HttpError(409, "all rounds must be finished first");
  }
  const completedDate = dateInGameTz(now);
  const official = isOfficialAttempt({
    mode: a.mode as DiveMode,
    attemptIndex: a.attemptIndex,
    boardDate: boardDateOf(a.boardKey),
    completedDate,
  });
  const total = a.rounds.reduce((s, r) => s + r.points, 0);

  await prisma.$transaction(async (tx) => {
    const res = await tx.attempt.updateMany({
      where: { id: a.id, status: "active" },
      data: { status: "complete", isOfficial: official, totalScore: total, completedAt: now },
    });
    if (res.count === 0 || !official) return; // practice never touches AnswerTally
    let countedToday = await tx.round.count({
      where: { counted: true, attempt: { playerId, completedAt: { gte: startOfDayUtc(completedDate) } } },
    });
    for (const r of a.rounds) {
      if (r.state !== "accepted" || !r.answerId || !r.eligible) continue;
      const exposure = await tx.promptExposure.findUnique({
        where: { playerId_promptId: { playerId, promptId: r.promptId } },
      });
      const counted = isCountedSubmission({
        exposureFirstRoundId: exposure?.firstRoundId ?? null,
        roundId: r.id,
        attemptOfficial: official,
        countedTodayForPlayer: countedToday,
        dailyCap: COUNTED_PER_PLAYER_PER_DAY,
      });
      if (!counted) continue;
      await tx.answerTally.upsert({
        where: { promptId_answerId: { promptId: r.promptId, answerId: r.answerId } },
        create: { promptId: r.promptId, answerId: r.answerId, count: 1 },
        update: { count: { increment: 1 } },
      });
      await tx.round.update({ where: { id: r.id }, data: { counted: true } });
      countedToday++;
    }
  });
  return buildResults(await loadAttempt(attemptId, playerId));
}

export async function getAttemptState(attemptId: string, playerId: string) {
  const now = new Date();
  const a = await loadAttempt(attemptId, playerId);
  const rolledOver = await applyRollover(a, now);
  await expireOverdue(a, now);
  return {
    ...info(a),
    status: a.status,
    rolledOver,
    totalScore: a.rounds.reduce((s, r) => s + r.points, 0),
    serverNow: now.toISOString(),
    rounds: a.rounds.map((r) => {
      const started = r.state !== "pending";
      const p = getPrompt(r.promptId);
      return {
        roundIndex: r.roundIndex,
        state: r.state,
        promptText: started ? p.text : null,
        notes: started && p.showNotes ? p.notes : undefined,
        previewEndsAt: r.previewEndsAt?.toISOString() ?? null,
        deadlineAt: r.deadlineAt?.toISOString() ?? null,
        result: roundResult(r),
      };
    }),
  };
}

export async function getResults(attemptId: string, playerId: string) {
  const a = await loadAttempt(attemptId, playerId);
  if (a.status !== "complete") throw new HttpError(409, "attempt is not complete");
  return buildResults(a);
}

export async function getHaul(attemptId: string, roundIndex: number, playerId: string) {
  const a = await loadAttempt(attemptId, playerId);
  if (a.status !== "complete") throw new HttpError(403, "the haul opens after the dive is complete");
  const r = a.rounds[roundIndex];
  if (!r) throw new HttpError(404, "round not found");
  const prompt = getPrompt(r.promptId);
  const tiers = await tiersForAttempt(a, r.promptId);
  const order = new Map(HAUL_ORDER.map((t, i) => [t, i]));
  const answers = prompt.answers
    .map((x) => {
      const tier = tiers.get(x.id) ?? "abyss";
      return { id: x.id, name: x.name, tier, points: TIERS[tier].points };
    })
    .sort((x, y) => order.get(x.tier)! - order.get(y.tier)! || x.name.localeCompare(y.name));
  return { promptText: prompt.text, roundIndex, yourAnswerId: r.answerId, answers };
}

export async function listArchive(now = new Date()) {
  const { dayNumber } = todayInfo(now);
  const out: { dayNumber: number; date: string }[] = [];
  for (let n = dayNumber - 1; n >= 1; n--) out.push({ dayNumber: n, date: dateForDayNumber(n) });
  return out;
}

export async function saveFeedback(playerId: string, body: { attemptId: string; rating?: number | null; note?: string }) {
  const a = await prisma.attempt.findUnique({ where: { id: body.attemptId } });
  if (!a || a.playerId !== playerId) throw new HttpError(404, "attempt not found");
  await prisma.feedback.create({
    data: { attemptId: a.id, rating: body.rating ?? null, note: (body.note ?? "").slice(0, 500) },
  });
  return { ok: true };
}
