import fs from "node:fs";
import path from "node:path";
import { PAGEVIEWS_CACHE_FILE } from "../../data";
import type { AnswerRecord } from "../../types";
import type { PopularitySource } from "./types";

const CACHE_MAX_AGE_DAYS = 30;
const MAX_CONCURRENCY = 5;

interface PageviewCacheEntry {
  views: number | null; // median monthly views x 12; null = no data
  fetchedAt: string; // ISO date
  missing?: boolean;
  disambiguation?: boolean;
}

interface PageviewCache {
  resolved: Record<string, { title: string | null; fetchedAt: string; disambiguation?: boolean }>;
  views: Record<string, PageviewCacheEntry>;
}

export function userAgent(): string {
  const contact = process.env.FATHOM_CONTACT || "set FATHOM_CONTACT env";
  return `FathomGame/1.0 (rarity builder; contact: ${contact})`;
}

/** Last 12 complete months as [startStamp, endStamp] in YYYYMM0100 form. */
export function last12MonthsRange(now: Date = new Date()): [string, string] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth(); // 0-based current month (incomplete)
  const end = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(Date.UTC(y, m - 12, 1));
  const stamp = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}0100`;
  return [stamp(start), stamp(end)];
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchImpl(url, { headers: { "User-Agent": userAgent(), Accept: "application/json" } });
      if (res.status === 404) return { __notFound: true };
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await sleep(500 * 2 ** attempt);
    }
  }
  throw lastErr;
}

function isFresh(iso: string | undefined, now: Date): boolean {
  if (!iso) return false;
  return now.getTime() - new Date(iso).getTime() < CACHE_MAX_AGE_DAYS * 86_400_000;
}

/**
 * Wikipedia pageview popularity source. Call `prepare()` with every answer first so
 * titles are normalized and redirect-resolved in batches of 50, then `getScore`.
 */
export class WikipediaSource implements PopularitySource {
  id = "wikipedia" as const;
  weight: number;
  online = true;
  warnings: string[] = [];
  private cache: PageviewCache;
  private now: Date;
  private fetchImpl: typeof fetch;
  private cacheFile: string;
  private active = 0;
  private queue: (() => void)[] = [];

  constructor(opts: { weight?: number; now?: Date; fetchImpl?: typeof fetch; cacheFile?: string } = {}) {
    this.weight = opts.weight ?? 1.0;
    this.now = opts.now ?? new Date();
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.cacheFile = opts.cacheFile ?? PAGEVIEWS_CACHE_FILE;
    this.cache = this.loadCache();
  }

  private loadCache(): PageviewCache {
    try {
      const raw = JSON.parse(fs.readFileSync(this.cacheFile, "utf8")) as Partial<PageviewCache>;
      return { resolved: raw.resolved ?? {}, views: raw.views ?? {} };
    } catch {
      return { resolved: {}, views: {} };
    }
  }

  saveCache(): void {
    fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true });
    fs.writeFileSync(this.cacheFile, JSON.stringify(this.cache, null, 1) + "\n");
  }

  private async limit<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= MAX_CONCURRENCY) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }

  /** Quick connectivity probe; flips the source offline on failure. */
  async probe(): Promise<boolean> {
    try {
      const res = await this.fetchImpl("https://en.wikipedia.org/w/api.php?action=query&format=json&meta=siteinfo", {
        headers: { "User-Agent": userAgent() },
        signal: AbortSignal.timeout(8000),
      });
      this.online = res.ok;
    } catch {
      this.online = false;
    }
    return this.online;
  }

  /** Normalize titles and resolve redirects (50 per MediaWiki call). */
  async prepare(answers: AnswerRecord[]): Promise<void> {
    const titles = [...new Set(answers.map((a) => a.wikiTitle).filter((t): t is string => !!t))];
    const todo = titles.filter((t) => !isFresh(this.cache.resolved[t]?.fetchedAt, this.now));
    if (!this.online || todo.length === 0) return;
    const stamp = this.now.toISOString();
    for (let i = 0; i < todo.length; i += 50) {
      const batch = todo.slice(i, i + 50);
      const url =
        "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops&ppprop=disambiguation&titles=" +
        encodeURIComponent(batch.join("|"));
      let data: {
        query?: {
          normalized?: { from: string; to: string }[];
          redirects?: { from: string; to: string }[];
          pages?: Record<string, { title: string; missing?: string; pageprops?: { disambiguation?: string } }>;
        };
      };
      try {
        data = (await this.limit(() => fetchJson(url, this.fetchImpl))) as typeof data;
      } catch (e) {
        this.warnings.push(`title resolution failed (${String(e)}); continuing offline`);
        this.online = false;
        return;
      }
      const norm = new Map((data.query?.normalized ?? []).map((n) => [n.from, n.to]));
      const redir = new Map((data.query?.redirects ?? []).map((n) => [n.from, n.to]));
      const pages = new Map(Object.values(data.query?.pages ?? {}).map((p) => [p.title, p]));
      for (const original of batch) {
        let t = norm.get(original) ?? original;
        t = redir.get(t) ?? t;
        const page = pages.get(t);
        const missing = !page || page.missing !== undefined;
        const disambiguation = !!page?.pageprops && "disambiguation" in page.pageprops;
        if (missing) this.warnings.push(`wikiTitle not found: "${original}"`);
        if (disambiguation) this.warnings.push(`wikiTitle is a disambiguation page: "${original}"`);
        this.cache.resolved[original] = { title: missing || disambiguation ? null : t, fetchedAt: stamp, disambiguation };
      }
    }
  }

  async getScore(answer: AnswerRecord): Promise<number | null> {
    if (!answer.wikiTitle) return null;
    const resolved = this.cache.resolved[answer.wikiTitle];
    const title = resolved ? resolved.title : answer.wikiTitle;
    if (!title) return null;
    const cached = this.cache.views[title];
    if (cached && isFresh(cached.fetchedAt, this.now)) return cached.views;
    if (!this.online) return cached?.views ?? null; // stale cache beats nothing offline
    const [start, end] = last12MonthsRange(this.now);
    const encoded = encodeURIComponent(title.replace(/ /g, "_"));
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/${encoded}/monthly/${start}/${end}`;
    try {
      const data = (await this.limit(() => fetchJson(url, this.fetchImpl))) as {
        items?: { views: number }[];
        __notFound?: boolean;
      };
      const med = median((data.items ?? []).map((i) => i.views));
      const views = med === null ? null : Math.max(1, med * 12);
      this.cache.views[title] = { views, fetchedAt: this.now.toISOString(), missing: !!data.__notFound };
      return views;
    } catch (e) {
      this.warnings.push(`pageviews failed for "${title}" (${String(e)})`);
      return cached?.views ?? null;
    }
  }
}
