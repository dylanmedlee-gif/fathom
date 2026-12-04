/**
 * In-browser stand-in for the Prisma client, covering exactly the queries in
 * src/server (attempts.ts, snapshots.ts). Rows live in memory and are saved to
 * localStorage after every API request (see main.tsx).
 */

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;
type Tables = Record<"attempt" | "round" | "promptExposure" | "answerTally" | "tierSnapshot" | "feedback", Row[]>;

import { brand } from "@/lib/brand";

const storageKey = () => brand().dbKey;
const COMPOSITE: Record<string, string[]> = {
  playerId_promptId: ["playerId", "promptId"],
  promptId_answerId: ["promptId", "answerId"],
  boardKey_promptId: ["boardKey", "promptId"],
};

const empty = (): Tables => ({
  attempt: [],
  round: [],
  promptExposure: [],
  answerTally: [],
  tierSnapshot: [],
  feedback: [],
});

let db: Tables = empty();

const reviveDates = (_k: string, v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && _k.endsWith("At") ? new Date(v) : v;

export function loadDb() {
  try {
    const raw = window.localStorage.getItem(storageKey());
    db = raw ? { ...empty(), ...(JSON.parse(raw, reviveDates) as Tables) } : empty();
  } catch {
    db = empty(); // storage unavailable or corrupt: play in memory
  }
}

export function saveDb() {
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(db));
  } catch {
    // full or disabled: keep going in memory
  }
}

export function resetDb() {
  db = empty();
  saveDb();
}

const id = () => globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 25);
const copy = <T>(r: T): T => structuredClone(r);

function expandWhere(where: Where): Where {
  const out: Where = {};
  for (const [k, v] of Object.entries(where)) {
    if (COMPOSITE[k] && v && typeof v === "object") Object.assign(out, v);
    else out[k] = v;
  }
  return out;
}

function matches(table: keyof Tables, row: Row, where: Where = {}): boolean {
  for (const [k, cond] of Object.entries(expandWhere(where))) {
    if (table === "round" && k === "attempt") {
      const a = db.attempt.find((x) => x.id === row.attemptId);
      if (!a || !matches("attempt", a, cond as Where)) return false;
      continue;
    }
    const v = row[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as { gte?: Date | number };
      if (c.gte !== undefined) {
        if (v === null || v === undefined) return false;
        if ((v as Date | number) < c.gte) return false;
      }
      continue;
    }
    if (cond instanceof Date) {
      if (!(v instanceof Date) || v.getTime() !== cond.getTime()) return false;
      continue;
    }
    if ((v ?? null) !== (cond ?? null)) return false;
  }
  return true;
}

function applyData(row: Row, data: Row) {
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === "object" && !(v instanceof Date) && "increment" in v) {
      row[k] = ((row[k] as number) ?? 0) + (v as { increment: number }).increment;
    } else {
      row[k] = v;
    }
  }
}

function uniqueViolation() {
  return Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
}

const DEFAULTS: Record<keyof Tables, () => Row> = {
  attempt: () => ({
    status: "active",
    isOfficial: false,
    totalScore: 0,
    createdAt: new Date(),
    completedAt: null,
    dayNumber: null,
    endlessNumber: null,
  }),
  round: () => ({
    startedAt: null,
    previewEndsAt: null,
    deadlineAt: null,
    state: "pending",
    answerId: null,
    typedText: "",
    tier: null,
    points: 0,
    missReason: null,
    counted: false,
    eligible: false,
  }),
  promptExposure: () => ({ firstSeenAt: new Date() }),
  answerTally: () => ({ count: 0 }),
  tierSnapshot: () => ({ boardKey: null, computedAt: new Date() }),
  feedback: () => ({ rating: null, note: "", createdAt: new Date() }),
};

const UNIQUE: Partial<Record<keyof Tables, string[]>> = {
  promptExposure: ["playerId", "promptId"],
  answerTally: ["promptId", "answerId"],
  tierSnapshot: ["boardKey", "promptId"],
};

function model(table: keyof Tables) {
  const rows = () => db[table];
  const findRow = (where: Where) => rows().find((r) => matches(table, r, where));

  function insert(data: Row): Row {
    const { rounds, ...rest } = data as Row & { rounds?: { create: Row[] } };
    const row: Row = { id: id(), ...DEFAULTS[table](), ...rest };
    const uniq = UNIQUE[table];
    if (uniq && rows().some((r) => uniq.every((k) => (r[k] ?? null) === (row[k] ?? null)))) throw uniqueViolation();
    rows().push(row);
    if (table === "attempt" && rounds) {
      for (const r of rounds.create) db.round.push({ id: id(), ...DEFAULTS.round(), ...r, attemptId: row.id });
    }
    return row;
  }

  return {
    async findUnique(args: { where: Where; include?: { rounds?: unknown } }) {
      const r = findRow(args.where);
      if (!r) return null;
      const out = copy(r);
      if (table === "attempt" && args.include?.rounds) {
        out.rounds = db.round
          .filter((x) => x.attemptId === r.id)
          .sort((a, b) => (a.roundIndex as number) - (b.roundIndex as number))
          .map(copy);
      }
      return out;
    },
    async findUniqueOrThrow(args: { where: Where }) {
      const r = findRow(args.where);
      if (!r) throw new Error(`${table} not found`);
      return copy(r);
    },
    async findFirst(args: { where: Where; orderBy?: Record<string, "asc" | "desc"> }) {
      let list = rows().filter((r) => matches(table, r, args.where));
      if (args.orderBy) {
        const [[k, dir]] = Object.entries(args.orderBy);
        list = [...list].sort((a, b) => {
          const d = (a[k] as number) < (b[k] as number) ? -1 : (a[k] as number) > (b[k] as number) ? 1 : 0;
          return dir === "desc" ? -d : d;
        });
      }
      return list[0] ? copy(list[0]) : null;
    },
    async findMany(args: { where?: Where; select?: Record<string, boolean> } = {}) {
      return rows()
        .filter((r) => matches(table, r, args.where))
        .map((r) => {
          if (!args.select) return copy(r);
          const o: Row = {};
          for (const k of Object.keys(args.select)) o[k] = r[k];
          return o;
        });
    },
    async count(args: { where?: Where } = {}) {
      return rows().filter((r) => matches(table, r, args.where)).length;
    },
    async aggregate(args: { where?: Where; _max: Record<string, boolean> }) {
      const list = rows().filter((r) => matches(table, r, args.where));
      const _max: Record<string, number | null> = {};
      for (const k of Object.keys(args._max)) {
        _max[k] = list.length ? Math.max(...list.map((r) => r[k] as number)) : null;
      }
      return { _max };
    },
    async create(args: { data: Row }) {
      return copy(insert(args.data));
    },
    async update(args: { where: Where; data: Row }) {
      const r = findRow(args.where);
      if (!r) throw new Error(`${table} not found`);
      applyData(r, args.data);
      return copy(r);
    },
    async updateMany(args: { where: Where; data: Row }) {
      const list = rows().filter((r) => matches(table, r, args.where));
      for (const r of list) applyData(r, args.data);
      return { count: list.length };
    },
    async upsert(args: { where: Where; create: Row; update: Row }) {
      const r = findRow(args.where);
      if (r) {
        applyData(r, args.update);
        return copy(r);
      }
      return copy(insert(args.create));
    },
  };
}

const models = {
  attempt: model("attempt"),
  round: model("round"),
  promptExposure: model("promptExposure"),
  answerTally: model("answerTally"),
  tierSnapshot: model("tierSnapshot"),
  feedback: model("feedback"),
};

export const prisma = {
  ...models,
  async $transaction<T>(fn: (tx: typeof models) => Promise<T>): Promise<T> {
    // single-threaded browser: run against the live tables, rolling back on error
    const snapshot = structuredClone(db);
    try {
      return await fn(models);
    } catch (e) {
      db = snapshot;
      throw e;
    }
  },
};
