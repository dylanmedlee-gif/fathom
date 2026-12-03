import { EPOCH_DATE, GAME_TZ } from "./constants";

const DAY_MS = 86_400_000;

function partsIn(now: Date, tz: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(now)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return { y: p.year, m: p.month, d: p.day, h: p.hour % 24, mi: p.minute, s: p.second };
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** "YYYY-MM-DD" for `now` as seen in the game time zone. */
export function dateInGameTz(now: Date = new Date(), tz: string = GAME_TZ): string {
  const { y, m, d } = partsIn(now, tz);
  return `${y}-${pad(m)}-${pad(d)}`;
}

function utcMidnight(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days since EPOCH_DATE + 1 (Dive #1 is the epoch date). */
export function dayNumberFor(date: string, epoch: string = EPOCH_DATE): number {
  return Math.round((utcMidnight(date) - utcMidnight(epoch)) / DAY_MS) + 1;
}

/** Inverse of dayNumberFor. */
export function dateForDayNumber(dayNumber: number, epoch: string = EPOCH_DATE): string {
  return new Date(utcMidnight(epoch) + (dayNumber - 1) * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(utcMidnight(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Offset of `tz` from UTC at the instant `t`, in ms (local - UTC). */
function tzOffsetMs(t: number, tz: string): number {
  const p = partsIn(new Date(t), tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return asUtc - Math.floor(t / 1000) * 1000;
}

/** The UTC instant of local midnight at the start of `date` in `tz`. */
export function startOfDayUtc(date: string, tz: string = GAME_TZ): Date {
  const guess = utcMidnight(date);
  let t = guess - tzOffsetMs(guess, tz);
  // re-evaluate the offset at the candidate (handles DST changes between guess and candidate)
  t = guess - tzOffsetMs(t, tz);
  return new Date(t);
}

/** ISO timestamp of the next local midnight in GAME_TZ after `now`. DST aware. */
export function nextResetISO(now: Date = new Date(), tz: string = GAME_TZ): string {
  const tomorrow = addDays(dateInGameTz(now, tz), 1);
  return startOfDayUtc(tomorrow, tz).toISOString();
}

export function todayInfo(now: Date = new Date()) {
  const date = dateInGameTz(now);
  return { date, dayNumber: dayNumberFor(date), resetsAt: nextResetISO(now), gameTz: GAME_TZ };
}
