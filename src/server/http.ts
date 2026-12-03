import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_ANSWER_CHARS } from "@/lib/constants";
import { HttpError } from "./errors";

const playerIdSchema = z.uuid();

export function playerIdFrom(req: Request): string {
  const parsed = playerIdSchema.safeParse(req.headers.get("x-fathom-player"));
  if (!parsed.success) throw new HttpError(400, "missing or invalid x-fathom-player header");
  return parsed.data;
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown = {};
  try {
    const text = await req.text();
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "invalid JSON body");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues.map((i) => i.message).join("; "));
  return parsed.data;
}

export const roundIndexSchema = z.coerce.number().int().min(0).max(6);

export function parseRoundIndex(i: string): number {
  const parsed = roundIndexSchema.safeParse(i);
  if (!parsed.success) throw new HttpError(400, "invalid round index");
  return parsed.data;
}

export const textSchema = z.string().max(MAX_ANSWER_CHARS);

export async function handle(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const data = await fn();
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "internal error" }, { status: 500 });
  }
}
