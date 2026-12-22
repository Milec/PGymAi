# STRIDE — Holographic Strength-Tracking PWA

**STRIDE** is an offline-first Progressive Web App for tracking workouts and
strength progression over time. It blends **structured program following**
(Boostcamp-style) with **adaptive auto-regulation** (LiftOff-style), and adds a
distinctive differentiator: **bodyweight-relative strength comparison** that
places each of your lifts against published strength-standard bands for your
sex and bodyweight.

By default everything runs **100% client-side** in your browser (IndexedDB via
Dexie) — no account or network required. **Optional Supabase cloud sync** adds
accounts and multi-device sync while keeping the app fully offline-first.

The interface is a dark **"Starship HUD"**: frosted-glass chamfered panels with
glowing corner brackets, a drifting cyan/violet aurora over a dotted-grid
space-navy field, luminous scanlines, and instrument-panel numeric readouts.

![Dashboard](artifacts/screenshots/dashboard-desktop.png)

---

## Feature Tour

| Area | What it does |
| --- | --- |
| **Flight Deck (Dashboard)** | App-wide overview: weekly volume, session streak, muscle-group balance radar, recent estimated-1RM PRs, and a **FUEL TODAY** panel — calories + macro bars vs targets, hydration progress with a one-tap glass add — linking into Fuel. Start/resume a session. |
| **Workout Logging** | Freestyle or program-driven sessions. Log weight / reps / RPE / notes per set, mark sets complete. Per-set **rest timer** (auto-starts on completion) that **beeps and vibrates when it hits zero**, plus a running **workout duration timer**; both survive backgrounding via persisted timestamps. Editable, deletable sets. **Auto-fill weight** from your 1RM by **%1RM** or **RPE + reps** — it fills only the sets you haven't logged yet. |
| **Planner** | Build a workout **before** you train — exercises, sets, target reps & weight — right on the Workout tab. **Save** plans by name, **edit/reorder/delete** them, and **launch** one any day: sets are pre-created with weights filled and target reps as placeholders. Plans sync with Cloud Sync. |
| **Exercise Library** | 162 preloaded exercises with muscle groups, equipment, movement pattern, and category. Search + filter by muscle/equipment. Add custom exercises. **Set a 1RM PR per lift** — used to auto-fill working weights. |
| **Progress** | Per-exercise charts: estimated 1RM over time (Epley or Brzycki), top set, session volume, and a PR timeline. **Settable period** (3M/6M/1Y/All); the dashboard volume chart has a 4w–1y window. |
| **Strength Standards** | The differentiator — see below. |
| **Programs** | Import multi-week programs (file upload or paste-JSON, Zod-validated), follow week/day with adaptive load suggestions, export any program back to JSON. **Progress is tracked from your training log** — finished days are ticked off, the next one is flagged, and reopening a program jumps to the week you're up to. Ships 3 example programs. |
| **Activity Log** | Browse every finished session (date, duration, volume, sets, lifts) and expand any one for full per-exercise set detail. A month **calendar** shows training days (cyan) *and* days with meals logged (violet dot); tap a day to see that day's sessions **and** its meal breakdown, with a one-tap jump into Fuel. |
| **Fuel (Nutrition)** | MyFitnessPal-style daily food journal divided into meals, with calorie + protein/carb/fat bars against your targets. **Auto-calculated goals** (Mifflin-St Jeor from weight/height/age/sex, training frequency, and cut/maintain/bulk rate) or manual targets. Log food by **searching two live catalogues** — Open Food Facts plus USDA FoodData Central's US branded-foods database — **scanning a barcode** (native BarcodeDetector with a lazy-loaded ZXing fallback; both catalogues tried, with UPC/EAN leading-zero variants), re-logging from **My Foods**, or creating custom foods. Amounts are **servings × serving size** (labelled serving, 100 g, exact grams, or oz), MyFitnessPal-style. A **hydration tracker** with an auto-calculated water target (~33 ml/kg bodyweight + activity bump, or manual) offers one-tap +250 ml/+500 ml/+1 L logging with undo. Journal, My Foods, and water logs back up via Cloud Sync. |
| **Nutrition Trends** | Derived metrics over a **settable period** (1W/2W/1M/3M/All): average kcal / protein / carbs / fat / water per logged day vs your targets, plus daily calorie, protein, and **water** charts with target reference lines. Averages skip unlogged days. |
| **Profile** | Sex, bodyweight, height, age, kg/lb units (toggles everywhere), default rest time, end-of-rest alert toggle, **JSON backup export + restore**, erase, and a "Load Sample Data" button. **Theme picker**: Starship HUD (default), Dark Night, Light, and Bubblegum. |

Navigation is an **expandable side menu**: collapsible TRAINING / NUTRITION
groups on the desktop rail, and on mobile a slim bottom bar (Deck · Lift ·
Fuel · Log) plus a Menu tab that opens the full slide-in menu.

### Screenshots

Mobile (390×844) and desktop (1440×900) captures of every screen live in
[`artifacts/screenshots/`](artifacts/screenshots/), regenerated by the
Playwright loop (`pnpm shots`).

| Workout logging | Strength standards |
| --- | --- |
| ![Workout](artifacts/screenshots/workout-mobile.png) | ![Strength](artifacts/screenshots/strength-desktop.png) |

Themes (Bubblegum / Light / Dark Night):

| Bubblegum | Light |
| --- | --- |
| ![Bubblegum](artifacts/screenshots/theme-bubblegum-desktop.png) | ![Light](artifacts/screenshots/theme-light-desktop.png) |

---

## Bodyweight-Relative Strength Comparison

For each big lift (Back Squat, Bench Press, Deadlift, Overhead Press, Barbell
Row, Front Squat), STRIDE takes your **best estimated 1RM**, divides by your
**bodyweight**, and places the resulting ratio on a labelled band scale:

`Untrained → Novice → Intermediate → Advanced → Elite`

It computes your **Wilks score** (the lift normalised for bodyweight and sex),
shows your training level, an **approximate percentile**, and your **delta vs.
the average reference** (green up / red down).

**Honesty matters here.** The Wilks coefficient is the published formula; the
per-lift level bands are **approximate** references derived by running openly
published ratio standards (ExRx.net / Symmetric Strength) through Wilks — not
official standards, and percentiles are approximate. Full details are in
[`DECISIONS.md` §3](DECISIONS.md). Nothing is presented as authoritative.

---

## Program Import Format

Programs are validated with [Zod](https://zod.dev) (`src/schema/program.ts`).
Import via **file upload** or **paste-JSON** on the Programs screen; export any
stored program back to JSON. Minimal example:

```json
{
  "schemaVersion": 1,
  "name": "Novice Linear Progression",
  "units": "kg",
  "weeks": [
    {
      "name": "Week 1",
      "days": [
        {
          "name": "Day A",
          "exercises": [
            {
              "exerciseName": "Back Squat",
              "sets": 3,
              "reps": 5,
              "intensity": { "type": "rpe", "value": 8 },
              "progression": { "type": "linear", "incrementKg": 2.5, "onSuccessRepTarget": 5 }
            }
          ]
        }
      ]
    }
  ]
}
```

- **`reps`** — a number (`5`) or an inclusive range (`[8, 12]`).
- **`intensity`** — `{ "type": "absolute", "value": 100 }` (in `units`),
  `{ "type": "percent1rm", "value": 80 }`, or `{ "type": "rpe", "value": 8 }`.
- **`progression`** (optional auto-regulation) —
  `{ "type": "linear", "incrementKg": 2.5, "onSuccessRepTarget": 5 }`,
  `{ "type": "double", "repRange": [6, 10], "incrementKg": 2.5 }`, or
  `{ "type": "percent-e1rm", "percent": 90 }`.

See [`DECISIONS.md` §4](DECISIONS.md) for the full schema and semantics.

---

## Cloud Sync (optional, Supabase)

STRIDE is **offline-first**: IndexedDB is always the source of truth and the app
works with no backend. When you configure Supabase and sign in, your **workouts,
programs, custom exercises, food journal + My Foods, and profile** sync across
devices in the background.

- **Architecture** — local-first with background sync. On sign-in, local and
  remote data are reconciled **last-write-wins** using per-record `updatedAt`
  timestamps; deletions propagate via tombstones. Supabase **Realtime** pushes
  changes to other signed-in devices live. If you're offline, everything keeps
  working and syncs when you reconnect.
- **Auth** — email/password and passwordless magic-link (Supabase Auth).
- **Isolation** — Postgres **Row Level Security** scopes every row to its owner
  (`user_id = auth.uid()`), so users only ever see their own data.

### Enable it

1. Create a Supabase project. Copy the **Project URL** and the **anon /
   publishable key** (safe to expose in a browser).
2. Run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL
   Editor (creates the tables, RLS policies, and Realtime publication). The
   script is idempotent — re-run it after updating STRIDE to pick up new
   tables (e.g. the Fuel journal's `food_logs` / `foods`).
3. Configure auth URLs (Supabase dashboard → **Authentication → URL
   Configuration**) so signup-confirmation and magic-link emails point at the
   deployed app instead of the default `http://localhost:3000`:
   - **Site URL**: your deployed base URL, e.g.
     `https://<user>.github.io/<repo>/`.
   - **Redirect URLs**: add the same URL (and `http://localhost:5173/` if you
     also sign in from local dev). The app requests a redirect to its own
     base URL, but Supabase only honours URLs on this allowlist.
4. Set env vars (local `.env`, or repo secrets for the Pages deploy):
   ```bash
   VITE_SUPABASE_URL=https://<project>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-or-publishable-key>
   ```
5. Run the app, open **Profile → Cloud Sync**, and sign in.

If the env vars are unset the app simply runs local-only. If you sign in before
running the schema, the Cloud Sync panel tells you the tables are missing.

**Limitations**: last-write-wins resolves conflicts at the record (whole
workout/program) level, not field-by-field; the seeded exercise library is
identical for everyone and isn't synced (only your custom exercises are).

## AI Agent Access (read & log, requires Cloud Sync account)

Signed-in users can generate revocable **personal access tokens** in
**Profile → AI Agent Access** so external AI agents (Claude, ChatGPT, Cursor,
Antigravity, or custom scripts) can read their synced workouts, estimated 1RMs,
programs, plans, food journal, and hydration logs — and **log new meals (e.g.
from a food photo), saved foods, water, workouts, and workout plans** directly
into STRIDE, syncing live via Supabase Realtime.

- **Non-destructive by design** — tokens resolve through Postgres
  `SECURITY DEFINER` RPCs (`public.agent_read_data` and
  `public.agent_write_record`) scoped strictly to the token owner. Writes are
  allowlisted to `food_logs`, `foods`, `water_logs`, `workouts`, and `plans`
  (create/update only — agents can never delete data or overwrite your profile).
- **Hashed at rest** — raw tokens (`stride_<random>`) are shown once at
  creation and stored only as SHA-256 hashes in `public.agent_tokens`. Revoke
  any token instantly from Profile.
- **Two ways to connect**:
  1. **Direct SQL RPC (zero extra deploy)** — works immediately once
     [`supabase/schema.sql`](supabase/schema.sql) is applied (`agent_read_data`
     and `agent_write_record`):
     ```bash
     curl -X POST "https://<project>.supabase.co/rest/v1/rpc/agent_read_data" \
       -H "apikey: <VITE_SUPABASE_ANON_KEY>" \
       -H "Content-Type: application/json" \
       -d '{"p_token":"stride_<your_token>","p_limit":50}'
     ```
  2. **Remote MCP Server + Clean Bearer REST API (Supabase Edge Function)** —
     deploy [`supabase/functions/agent-api`](supabase/functions/agent-api/index.ts)
     once to get native **MCP over Streamable HTTP** (`/functions/v1/agent-api/mcp`),
     clean `Authorization: Bearer stride_...` JSON endpoints (GET `/overview`,
     `/profile`, `/workouts`, `/exercises`, `/nutrition`, `/hydration`,
     `/programs`, `/export`; POST `/nutrition`, `/foods`, `/hydration`,
     `/workouts`, `/plans`), and an OpenAPI 3.1 spec (`/openapi.json`) for
     Custom GPT Actions:
     ```bash
     supabase functions deploy agent-api --no-verify-jwt
     ```
     (`supabase/config.toml` also sets `verify_jwt = false` for `agent-api`.)
     No service-role key is needed — the Edge Function calls `agent_read_data`
     and `agent_write_record` using Supabase's built-in `SUPABASE_URL` and
     `SUPABASE_ANON_KEY`.

Profile's **Connection Guide** generates ready-to-paste MCP JSON and `curl`
snippets pre-filled with your project's URLs.

## Backup & Restore (no account needed)

**Profile → Export All Data** writes a dated JSON file holding your profile,
sessions, programs, custom exercises, workout plans, food journal, saved foods,
and water logs — everything cloud sync would carry, minus the seeded exercise
library (identical in every install). **Restore Backup** reads one back.

Restore **merges by record id**: anything in the file overwrites the local copy
of the same record, and anything only on this device is kept. It is safe to run
onto a populated install; use *Erase Everything* first if you want a clean
replace. Restored records are re-stamped as the newest version, so a restore
also wins against whatever is in your cloud account rather than being undone by
the next sync.

## Food Catalogue Sources (optional USDA key)

Fuel searches **Open Food Facts** out of the box. For much better coverage of
**US branded products** (protein bars, new releases), add a free **USDA
FoodData Central** key:

1. Request a key at <https://fdc.nal.usda.gov/api-key-signup> (instant, free,
   1000 requests/hour).
2. Set it as `VITE_USDA_FDC_KEY` (local `.env`, or a repo secret for the Pages
   deploy) and rebuild.

With a key, USDA joins both **search** (results merged and deduped) and
**barcode lookup**. Without one, barcode scans still fall back to USDA's
shared `DEMO_KEY` on a best-effort basis; search stays OFF-only.

## Deployment (GitHub Pages)

A workflow at [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
builds and publishes the app to GitHub Pages on every push to `main`.

1. In the repo, go to **Settings → Pages → Build and deployment → Source** and
   choose **GitHub Actions**.
2. (Optional, for cloud sync on the live site) add repository **secrets**
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under
   **Settings → Secrets and variables → Actions**.
3. Push to `main` (or run the workflow manually). The site publishes at
   `https://<owner>.github.io/<repo>/`.

The build sets Vite's `base` to `/<repo>/` automatically (via `VITE_BASE`), and
the app uses hash-based routing so deep links work on Pages without server
rewrites. The PWA manifest scope/start_url follow the base path.

## Getting Started

Requires **Node ≥ 20** and **pnpm**.

```bash
pnpm install        # install dependencies
pnpm dev            # start the dev server (http://localhost:5173)
pnpm build          # type-check (strict) + production build to dist/
pnpm preview        # preview the production build (installable PWA + offline)
```

Quality gates:

```bash
pnpm lint           # ESLint (zero warnings)
pnpm test           # Vitest unit tests (e1RM, progression, standards, import, analytics, units, nutrition, sync, backup)
pnpm e2e            # Playwright smoke tests (boots its own dev server)
pnpm e2e:offline    # Playwright offline PWA check against the production build
pnpm shots          # regenerate screenshots into artifacts/screenshots/
```

### Installing as a PWA / using offline

1. `pnpm build && pnpm preview`, open the served URL.
2. Use the browser's **Install** action (address-bar icon on desktop, "Add to
   Home Screen" on mobile).
3. After the first load, disconnect from the network — the app shell, fonts,
   seeded data, and all screens continue to work. Data persists locally in
   IndexedDB.

Fonts (Orbitron, IBM Plex Mono, Space Grotesk) are **self-hosted** in
`public/fonts/` and precached by the service worker, so typography renders
offline.

---

## Tech Stack

React 19 · TypeScript (strict) · Vite 8 · Tailwind CSS v4 · vite-plugin-pwa
(Workbox) · Dexie (IndexedDB) · Zustand · Recharts · Zod · Supabase (optional
cloud sync) · Vitest · Playwright · GitHub Actions (Pages deploy).

Rationale for each choice, the strength-standards source, and the schema docs
are in [`DECISIONS.md`](DECISIONS.md).

## Project Structure

```
src/
  components/hud/   Reusable HUD primitives: HudPanel, CornerBrackets, Readout,
                    HudButton, BandScale, Scanlines, AuroraBg, Modal, controls
  components/fuel/  Nutrition UI: add-food flow, barcode scanner, quantity
                    editor, goal calculator, entry editor
  data/             162-exercise seed library, muscle taxonomy, strength standards
  db/               Dexie schema, types, first-run seeding
  fixtures/         3 example importable programs
  hooks/            Live queries (dexie-react-hooks), ticking clock
  lib/              units, e1RM, progression engine, analytics, program runner,
                    nutrition math (BMR/TDEE/macros), Open Food Facts client
  routes/           Dashboard, Workout, Library, Progress, Strength, Programs,
                    History, Fuel, Profile
  schema/           Zod program schema + validation
  store/            Zustand stores (app state + auth/sync)
  sync/             Supabase sync engine, last-write-wins merge, local helpers
  lib/supabase.ts   env-gated Supabase client (null when unconfigured)
tests/              Playwright smoke tests
supabase/           schema.sql (tables, RLS policies, Realtime)
.github/workflows/  GitHub Pages deploy
scripts/            icon + screenshot generators
```

## Guardrails & Limitations

- **Local-first**: no secrets; your data never leaves the device. The only
  external runtime call is the optional Open Food Facts lookup when you search
  or scan a food on the Fuel page — logged foods are snapshotted locally, so
  the journal itself works fully offline.
- The strength comparison is a **ratio model of approximate reference bands**,
  not authoritative or medical guidance — see `DECISIONS.md`.
- Estimated 1RM formulas lose accuracy above ~12 reps (flagged in-app).
- Macro targets use the published Mifflin-St Jeor equation and standard
  activity multipliers — planning estimates, not medical advice.
