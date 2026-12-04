/**
 * npm run build:standalone → dist-standalone/{index.html, app.js, app.css, data.json}
 *
 * A browser-only build of Fathom: the same pages and API route handlers, with the
 * database swapped for localStorage. Host the folder on any static file server.
 */
import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { POPULARITY_FILE, readJsonIfExists, readPromptFiles, readSchedule } from "../src/lib/data";
import { loadOverrides } from "../src/lib/rarity/sources/override";
import { extendSchedule } from "../src/lib/schedule";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "dist-standalone");
const SA = path.join(ROOT, "standalone");

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  // 1. game data: the main bank, plus each pack under data/packs/<name>/prompts
  const ids = (ps: { id: string }[]) => ps.map((p) => p.id);
  const main = readPromptFiles().map((p) => p.prompt);
  const mainData = {
    prompts: main,
    schedule: readSchedule() ?? extendSchedule(null, ids(main)),
    popularity: readJsonIfExists<Record<string, Record<string, number>>>(POPULARITY_FILE) ?? {},
    overrides: Object.fromEntries([...loadOverrides()].map(([k, v]) => [k, Object.fromEntries(v)])),
  };
  fs.writeFileSync(path.join(OUT, "data.json"), JSON.stringify(mainData));
  const seaweedDir = path.join(ROOT, "data", "packs", "seaweed", "prompts");
  const seaweed = readPromptFiles(seaweedDir).map((p) => p.prompt);
  if (seaweed.length < 7) throw new Error("Seaweed pack needs at least 7 prompts");
  // deterministic schedule built from the pack's own prompts; popularity comes from manualPopularity
  fs.writeFileSync(
    path.join(OUT, "seaweed.json"),
    JSON.stringify({ prompts: seaweed, schedule: extendSchedule(null, ids(seaweed)), popularity: {}, overrides: {} }),
  );

  // 2. JavaScript: the real app, with server-only modules swapped for browser shims
  const swap = (to: string) => ({ path: path.join(SA, to) });
  await esbuild.build({
    entryPoints: [path.join(SA, "main.tsx")],
    outfile: path.join(OUT, "app.js"),
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2022",
    jsx: "automatic",
    tsconfig: path.join(ROOT, "tsconfig.json"),
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_SITE_URL": '""',
      "process.env": "{}",
    },
    loader: { ".css": "empty" },
    logLevel: "warning",
    plugins: [
      {
        name: "fathom-standalone",
        setup(b) {
          b.onResolve({ filter: /^server-only$/ }, () => swap("shims/empty.ts"));
          b.onResolve({ filter: /^node:crypto$/ }, () => swap("shims/crypto.ts"));
          b.onResolve({ filter: /^next\/link$/ }, () => swap("shims/next-link.tsx"));
          b.onResolve({ filter: /^next\/navigation$/ }, () => swap("shims/next-navigation.ts"));
          b.onResolve({ filter: /^next\/server$/ }, () => swap("shims/next-server.ts"));
          b.onResolve({ filter: /^@\/lib\/client\/nav$/ }, () => swap("shims/nav.ts"));
          b.onResolve({ filter: /^\.\/(db|bank)$/ }, (a) => {
            if (!a.importer.includes(`${path.sep}src${path.sep}server${path.sep}`)) return undefined;
            return swap(a.path === "./db" ? "memdb.ts" : "shims/bank.ts");
          });
          b.onResolve({ filter: /^node:(fs|path)$/ }, (a) => {
            throw new Error(`${a.path} leaked into the browser bundle via ${a.importer}`);
          });
        },
      },
    ],
  });

  // 3. CSS: the same Tailwind stylesheet, scanning the app and the shims
  const css = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8") + '\n@source "../../standalone";\n';
  const plugin = tailwind({ base: ROOT, optimize: { minify: true } }) as postcss.AcceptedPlugin;
  const out = await postcss([plugin]).process(css, {
    from: path.join(ROOT, "src/app/globals.css"),
  });
  fs.writeFileSync(path.join(OUT, "app.css"), out.css);

  // 4. page shell
  fs.writeFileSync(
    path.join(OUT, "index.html"),
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
<meta name="theme-color" content="#06303a">
<title>Fathom</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@100..900&family=Press+Start+2P&display=swap">
<link rel="stylesheet" href="app.css">
</head>
<body class="min-h-screen">
<div id="root"><p id="boot-status" style="padding:4rem 1rem;text-align:center;color:#7fa3a8;font-family:Inter,system-ui,sans-serif">Descending…</p></div>
<script type="module" src="app.js"></script>
</body>
</html>
`,
  );

  for (const f of fs.readdirSync(OUT)) {
    console.log(`${f.padEnd(12)} ${(fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0).padStart(6)} KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
