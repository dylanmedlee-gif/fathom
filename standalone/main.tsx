/**
 * Fathom, browser-only build. The real pages and the real API route handlers run
 * unchanged; window.fetch for /api/* is answered in-page, and Prisma is replaced
 * by an in-memory database saved to localStorage (standalone/memdb.ts).
 */
import { createRoot } from "react-dom/client";
import { Suspense, type ReactNode } from "react";

import HomePage from "@/app/page";
import DivePage from "@/app/dive/page";
import ArchivePage from "@/app/archive/page";
import StatsPage from "@/app/stats/page";
import SettingsPage from "@/app/settings/page";
import HowToPlayPage from "@/app/how-to-play/page";
import { ClientEffects } from "@/components/ClientEffects";
import { MarineSnow } from "@/components/MarineSnow";

import * as today from "@/app/api/today/route";
import * as archive from "@/app/api/archive/route";
import * as feedback from "@/app/api/feedback/route";
import * as attempts from "@/app/api/attempts/route";
import * as attemptState from "@/app/api/attempts/[id]/route";
import * as restart from "@/app/api/attempts/[id]/restart/route";
import * as complete from "@/app/api/attempts/[id]/complete/route";
import * as haul from "@/app/api/attempts/[id]/haul/[i]/route";
import * as start from "@/app/api/attempts/[id]/rounds/[i]/start/route";
import * as submit from "@/app/api/attempts/[id]/rounds/[i]/submit/route";
import * as timeout from "@/app/api/attempts/[id]/rounds/[i]/timeout/route";

import { setBankData, type StandaloneData } from "./shims/bank";
import { loadDb, saveDb } from "./memdb";
import { initRouter, useRoute } from "./router";
import { PACK_KEY, brand, setBrand } from "@/lib/brand";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;
type RouteModule = Partial<Record<"GET" | "POST", Handler>>;
// Each handler types its own params; the dispatcher below always supplies the right keys.
const mod = (m: unknown) => m as RouteModule;

const API: [RegExp, string[], RouteModule][] = [
  [/^\/api\/today$/, [], mod(today)],
  [/^\/api\/archive$/, [], mod(archive)],
  [/^\/api\/feedback$/, [], mod(feedback)],
  [/^\/api\/attempts$/, [], mod(attempts)],
  [/^\/api\/attempts\/([^/]+)$/, ["id"], mod(attemptState)],
  [/^\/api\/attempts\/([^/]+)\/restart$/, ["id"], mod(restart)],
  [/^\/api\/attempts\/([^/]+)\/complete$/, ["id"], mod(complete)],
  [/^\/api\/attempts\/([^/]+)\/haul\/([^/]+)$/, ["id", "i"], mod(haul)],
  [/^\/api\/attempts\/([^/]+)\/rounds\/([^/]+)\/start$/, ["id", "i"], mod(start)],
  [/^\/api\/attempts\/([^/]+)\/rounds\/([^/]+)\/submit$/, ["id", "i"], mod(submit)],
  [/^\/api\/attempts\/([^/]+)\/rounds\/([^/]+)\/timeout$/, ["id", "i"], mod(timeout)],
];

let queue: Promise<unknown> = Promise.resolve();

function installApi() {
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, window.location.href);
    if (!url.pathname.startsWith("/api/")) return realFetch(input, init);
    // one request at a time, like a tiny single-threaded server
    const run = queue.then(async () => {
      const route = API.find(([re]) => re.test(url.pathname));
      const method = (init?.method ?? "GET").toUpperCase() as "GET" | "POST";
      const handler = route?.[2][method];
      if (!route || !handler) {
        return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
      }
      const m = url.pathname.match(route[0])!;
      const params = Object.fromEntries(route[1].map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const req = new Request(url, { method, headers: init?.headers, body: method === "POST" ? init?.body : undefined });
      try {
        return await handler(req, { params: Promise.resolve(params) });
      } finally {
        saveDb();
      }
    });
    queue = run.catch(() => undefined);
    return run;
  };
}

const PAGES: Record<string, () => ReactNode> = {
  "/": () => <HomePage />,
  "/dive": () => <DivePage />,
  "/archive": () => <ArchivePage />,
  "/stats": () => <StatsPage />,
  "/settings": () => <SettingsPage />,
  "/how-to-play": () => <HowToPlayPage />,
};

function App() {
  const route = useRoute();
  const page = PAGES[route.path] ?? PAGES["/"];
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-cyan focus:px-3 focus:py-2 focus:text-deep"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <ClientEffects />
      <MarineSnow />
      <Suspense fallback={<p className="p-8 text-center text-muted">Descending…</p>}>
        <div key={route.n}>{page()}</div>
      </Suspense>
    </>
  );
}

async function loadData(file: string, status: HTMLElement | null): Promise<StandaloneData> {
  const res = await fetch(file);
  if (!res.ok || !res.body) throw new Error(`${file}: HTTP ${res.status}`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (status) status.textContent = `Filling the ocean… ${Math.round(received / 1024)} KB`;
  }
  const text = new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
  return JSON.parse(text) as StandaloneData;
}

async function boot() {
  const root = document.getElementById("root")!;
  const status = document.getElementById("boot-status");
  // Fathom or Seaweed mode: chosen on the home screen, remembered in this browser
  let pack: string | null = null;
  try {
    pack = window.localStorage.getItem(PACK_KEY);
  } catch {
    pack = null;
  }
  setBrand(pack === "seaweed" ? "seaweed" : "fathom", { switchable: true });
  document.documentElement.dataset.pack = brand().id;
  document.title = brand().name;
  try {
    setBankData(await loadData(brand().id === "seaweed" ? "seaweed.json" : "data.json", status));
  } catch (e) {
    if (status) status.textContent = `Couldn't load the game data (${e instanceof Error ? e.message : "unknown error"}).`;
    return;
  }
  // Web Share is refused inside the artifact frame; hide the button rather than offer a dead one.
  try {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  } catch {
    /* ignore */
  }
  loadDb();
  installApi();
  initRouter();
  createRoot(root).render(<App />);
}

void boot();
