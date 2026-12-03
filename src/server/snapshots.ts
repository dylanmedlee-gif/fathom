import "server-only";
import { ENDLESS_SNAPSHOT_MAX_AGE_MS } from "@/lib/constants";
import { computeTiers } from "@/lib/rarity/computeTiers";
import { isTierId, type TierId } from "@/lib/tiers";
import { getBank, getPrompt } from "./bank";
import { prisma } from "./db";

async function computePromptTiers(promptId: string): Promise<Map<string, TierId>> {
  const bank = getBank();
  const tallies = await prisma.answerTally.findMany({ where: { promptId } });
  const counts = new Map(tallies.map((t) => [t.answerId, t.count]));
  return computeTiers(getPrompt(promptId), bank.popularity.get(promptId)!, counts, {
    overrides: bank.overrides.get(promptId),
  });
}

const toJson = (m: Map<string, TierId>) => JSON.stringify(Object.fromEntries(m));
function fromJson(s: string): Map<string, TierId> {
  const obj = JSON.parse(s) as Record<string, string>;
  return new Map(Object.entries(obj).filter((e): e is [string, TierId] => isTierId(e[1])));
}

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

/**
 * Daily boards are frozen: the first request for a board computes and stores one
 * snapshot per prompt; every later attempt (and archive replay) reuses it.
 */
export async function boardTiers(boardKey: string, promptId: string): Promise<Map<string, TierId>> {
  const existing = await prisma.tierSnapshot.findUnique({ where: { boardKey_promptId: { boardKey, promptId } } });
  if (existing) return fromJson(existing.tiersJson);
  const tiers = await computePromptTiers(promptId);
  try {
    await prisma.tierSnapshot.create({ data: { boardKey, promptId, tiersJson: toJson(tiers) } });
    return tiers;
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const won = await prisma.tierSnapshot.findUnique({ where: { boardKey_promptId: { boardKey, promptId } } });
    return won ? fromJson(won.tiersJson) : tiers;
  }
}

/** Endless dives use a rolling per-prompt snapshot, recomputed lazily at most hourly. */
export async function endlessTiers(promptId: string, now = new Date()): Promise<Map<string, TierId>> {
  const latest = await prisma.tierSnapshot.findFirst({
    where: { boardKey: null, promptId },
    orderBy: { computedAt: "desc" },
  });
  if (latest && now.getTime() - latest.computedAt.getTime() < ENDLESS_SNAPSHOT_MAX_AGE_MS) {
    return fromJson(latest.tiersJson);
  }
  const tiers = await computePromptTiers(promptId);
  if (latest) {
    await prisma.tierSnapshot.update({ where: { id: latest.id }, data: { tiersJson: toJson(tiers), computedAt: now } });
  } else {
    await prisma.tierSnapshot.create({ data: { boardKey: null, promptId, tiersJson: toJson(tiers), computedAt: now } });
  }
  return tiers;
}

export function tiersForAttempt(attempt: { boardKey: string; mode: string }, promptId: string) {
  return attempt.boardKey.startsWith("daily:") ? boardTiers(attempt.boardKey, promptId) : endlessTiers(promptId);
}
