import type { AnswerRecord, PromptRecord } from "@/lib/types";

export function ans(id: string, extra: Partial<AnswerRecord> = {}): AnswerRecord {
  return { id, name: extra.name ?? id, aliases: [], manualPopularity: 3, ...extra };
}

export function prompt(answers: AnswerRecord[], id = "test"): PromptRecord {
  return { id, text: "Name a thing", category: "test", answers };
}
