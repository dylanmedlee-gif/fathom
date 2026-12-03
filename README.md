# Fathom · the daily dive

A daily rarity-trivia game. Each dive is 7 prompts ("Name a pasta shape"), 25 seconds each. Any valid answer
scores, but rarer answers sink you deeper: every point is 10 m, and 700 points is the trench floor at 7,000 m.

Next.js (App Router) · TypeScript (strict) · Tailwind CSS v4 · Prisma + SQLite · Vitest · Playwright.
All art is inline SVG and all sound is synthesized with the Web Audio API. There are no external assets.

## Setup

```bash
cp .env.example .env # DATABASE_URL for the local SQLite file
npm install          # also runs `prisma generate`
npm run db:push      # creates prisma/dev.db from prisma/schema.prisma
npm run db:seed      # ensures the DB exists (prompts live in JSON, not the DB)
npm run build:rarity # refreshes data/cache/popularity.json (works offline)
npm run dev          # http://localhost:3000
```

`.env` (copied from `.env.example`) holds `DATABASE_URL="file:./dev.db"`. Optional variables:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Link used in share text when "Include link" is on (falls back to `window.location.origin`). |
| `FATHOM_CONTACT` | Contact string put in the Wikipedia API `User-Agent` by `build:rarity`. Please set it. |
| `FATHOM_OFFLINE=1` | Makes `build:rarity` skip the network (same as `--offline`). |
| `FATHOM_FAST_TIMERS=1` | Test only: 300 ms preview and 3 s answer window. Ignored when `NODE_ENV=production`. |

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server, production build, production server |
| `npm run lint` | ESLint (`eslint-config-next`, flat config) |
| `npm test` | Vitest unit tests (`tests/unit`) |
| `npm run test:e2e` | Playwright smoke test (`e2e/smoke.spec.ts`). Starts its own dev server on port 3123 with fast timers |
| `npm run validate:data` | Validates every prompt file and prints a summary table. Exits non-zero on any error |
| `npm run build:schedule` | Writes `data/schedule.json` deterministically (seed `fathom-v1`) |
| `npm run build:rarity` | Fetches popularity, writes `data/cache/popularity.json`, prints a tier preview |
| `npm run db:push` / `db:seed` | Create or update the database schema |

## Adding prompts

1. Create `data/prompts/<id>.json` (the file name must match `id`, kebab-case):

   ```json
   {
     "id": "dog-breeds",
     "text": "Name a dog breed",
     "category": "animals",
     "notes": "Recognised breeds only.",
     "showNotes": true,
     "answers": [
       { "id": "labrador-retriever", "name": "Labrador Retriever", "aliases": ["lab", "labrador"],
         "wikiTitle": "Labrador Retriever", "manualPopularity": 5 },
       { "id": "lagotto-romagnolo", "name": "Lagotto Romagnolo", "aliases": ["lagotto"],
         "wikiTitle": "Lagotto Romagnolo", "manualPopularity": 1, "pearl": true }
     ]
   }
   ```

   - `text` must start with "Name a" or "Name an". You need at least 40 answers.
   - `manualPopularity` is required: 1 (specialist knowledge) to 5 (household name).
   - Flag at most one `"pearl": true` and zero to two `"redHerring": true` answers.
   - No two names or aliases may collide after normalization. The validator checks this, including plural forms.
2. Run `npm run validate:data` and fix anything it reports.
3. Run `npm run build:schedule`. Existing boards are kept and new prompts are appended as new boards, so past days never
   change. A partial last board is topped up with already-used prompts from a fresh seeded shuffle. Day N plays board
   `(N - 1) mod boardCount`.
4. Run `npm run build:rarity` and look over the tier preview.

The shipped bank has 75 prompts and 5,703 answers (11 boards).

## Answer matching

Matching runs only on the server, and answer lists are never sent to the client until a dive is complete (The Haul).

- **Normalization:** Unicode NFKD with accents stripped, lowercase, `&` becomes "and", then punctuation is dropped,
  whitespace collapsed and a leading "the/a/an" removed. One addition to the spec: `+` becomes "plus" and `#` becomes
  "sharp" first, so that C, C++ and C# stay distinct answers.
- **Order:** exact match on names, aliases and simple plural/singular forms, then fuzzy matching (optimal-string-alignment
  Damerau–Levenshtein). Fuzzy matching needs an input of 5+ characters with the same first letter, and allows 1 edit for
  5–8-letter answers and 2 for 9+. Abyss and pearl answers allow only 1 edit. Answers shorter than 5 letters never fuzzy-match.
- A fuzzy hit returns "Did you mean …?" unless Answer corrections are turned off. At timeout, only exact matches score
  (or fuzzy ones when corrections are off), because there is no time left to confirm a suggestion.

## How the rarity blend works

Validity always comes from the curated answer set. Popularity only decides how **rare** a valid answer is.

1. **Popularity per answer** (`src/lib/rarity/sources/`): each source returns a positive score or nothing.
   - `wikipedia` (weight 1): median monthly English Wikipedia pageviews × 12 over the last 12 complete months, after
     resolving redirects. Results are cached in `data/cache/pageviews.json` for 30 days. Requests use at most 5 at a
     time, a descriptive User-Agent, and 3 retries with backoff.
   - `google` (weight 1, optional): reads `data/popularity/google.csv` (see below).
   - `manual` (weight 0.5, always present): `10 ** (1 + manualPopularity)`.
   - The final score is `10 ** (weighted mean of log10(score))` over the sources that returned something.
2. **Prior share** within a prompt: `prior_i = pop_i^0.75 / Σ pop_j^0.75`.
3. **Blend with real players:** `blended_i = (count_i + 150 · prior_i) / (N + 150)`. With few players the prior
   dominates. As counted submissions `N` grow, real picks take over.
4. **Tiers by cumulative mass:** sort by blended share and walk down. A running total of ≤ 0.50 is surface, ≤ 0.80
   shoal, ≤ 0.95 reef, and anything beyond is abyss. The top answer is always surface. Answers with exactly equal share
   form a tie group, and the whole group takes the tier of its median member, so equal answers never split
   alphabetically. Red herrings become `red_herring` unless they would be surface. The pearl is always `pearl`.
   `data/popularity/overrides.csv` (`promptId,answerId,tier`) is applied last but cannot add or remove a pearl.
5. **What counts:** a submission counts toward `AnswerTally` only if it was accepted in the first round where that
   player ever saw the prompt, and only in an **official** dive (the first daily dive the player started that day, finished
   without a restart and before midnight). Each player is capped at 200 counted submissions per day. Tallies are written
   when the dive completes, so practice (replays, restarts, archive, endless) never changes rankings.
6. **Fairness:** a daily board's tiers are frozen in `TierSnapshot` the first time the board is requested, and every
   replay of that day uses the same snapshot. Endless uses a rolling per-prompt snapshot that is recomputed at most hourly.

`build:rarity` probes Wikipedia first. If the network is unavailable it prints a warning and falls back to manual
popularity, so it never blocks a build. Answers missing from the cache are scored from `manual` on the fly by the server.

### Feeding in Google popularity

Google has no generally available public popularity API, so the `google` source is a CSV adapter. Export numbers from
Google Trends or Keyword Planner and write them to `data/popularity/google.csv`:

```csv
promptId,answerId,score
dog-breeds,labrador-retriever,201000
dog-breeds,lagotto-romagnolo,9900
```

`score` can be any positive popularity number, such as average monthly searches or a Trends index. Use one kind of number
consistently within a prompt. Lines starting with `#` are ignored. Re-run `npm run build:rarity` afterwards. If the file is
missing, the source contributes nothing. See `data/popularity/google.csv.example`.

## Browser-only build

`npm run build:standalone` writes `dist-standalone/` (`index.html`, `app.js`, `app.css`, `data.json`). Host it on any
static file server. It runs the same pages and the same API route handlers inside the page: `fetch('/api/…')` is answered
in-page and Prisma is swapped for an in-memory database saved to `localStorage` (`standalone/memdb.ts`). Pages use
`#home`, `#dive`, `#archive`, `#logbook`, `#options` and `#how-to-play` addresses.

The trade-offs: answers ship to the browser (so they are not hidden from someone who opens dev tools), progress lives
only in that browser, and the percentile only counts your own dives. Use the full server build for a real launch.

## Switching to Postgres for deployment

The schema avoids SQLite-only features (JSON is stored as strings), so it moves over cleanly:

1. In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL="postgresql://user:pass@host:5432/fathom?schema=public"` in the deployment environment.
3. Run `npx prisma db push` (or `npx prisma migrate dev --name init` locally, then `npx prisma migrate deploy` in CI).
4. Run `npm run build`. `next.config.ts` already ships `data/` with the API routes, which read prompts, schedule and the
   popularity cache from disk at runtime.

Run `npm run build:rarity` before deploying so the popularity cache is fresh. SQLite is fine for a single server, but
serverless platforms need Postgres because their filesystem is ephemeral.

## Project map

```
data/prompts/*.json          answer bank (one prompt per file)
data/schedule.json           daily boards
data/cache/popularity.json   per-answer popularity (from build:rarity)
data/popularity/*.csv        google.csv (optional), overrides.csv
prisma/schema.prisma         Attempt, Round, PromptExposure, AnswerTally, TierSnapshot, Feedback
scripts/                     validate-data, build-schedule, build-rarity
src/lib/                     pure logic: constants, normalize, match, rarity/, tiers, day, schedule, share, progress
src/lib/client/              localStorage store (key `fathom:v1`), API client, response types
src/lib/sfx.ts               synthesized sound effects
src/server/                  attempts (state machine), bank, snapshots, http helpers
src/app/api/                 route handlers (all expect header `x-fathom-player: <uuid>`)
src/app/                     pages: / · /dive · /archive · /stats · /settings · /how-to-play
src/components/              Jelly sprite, depth gauge, tier badge, dialogs
tests/unit, e2e/             Vitest and Playwright
```

## Notes

- Game day: Dive #1 is 2026-12-01 and the board resets at local midnight in `America/New_York`, DST-aware via
  `Intl.DateTimeFormat`.
- Shift+R opens the restart dialog whenever focus is not in a text field. Inside the answer box, Shift+R just types "R".
- The depth-gauge landmarks are rounded real-world figures: the deepest scuba dive record is 332.35 m (Guinness, 2014),
  NOAA estimates the average ocean depth at about 3,682 m, and sperm whales have been recorded diving to about
  2,000–2,250 m. The 7,000 m floor is the game's limit; real trenches go deeper (Challenger Deep ≈ 10,935 m).
