# Wardrobe — notes for Claude

Personal wardrobe PWA for one user. **Read [SPEC.md](SPEC.md) first**: it is the
source of truth for features, data model, the outfit rules and the milestones.
This file records what is built, the decisions made along the way, and what to
settle next. (This repo is public: keep personal details, emails and Supabase
project ids out of committed files.)

## Status (as of 2026-12-10, evening)

All five milestones are built and live at https://rihus.github.io/wardrobe/.

- **M1** schema + RLS + bucket, magic-link auth, Closet, item detail, Add/Edit, seed
  import (the 30 seed items are in the real database).
- **M2** outfit engine + Outfits → Suggest (builder); re-wear change; adding-clothes
  helpers (photo color guess, type hints, Settings → "Add items from a file", `inbox/`).
- **M3** Outfits → Today (wear log) and Closet → Cull review.
- **M4** Closet → Gaps (coverage, best buys / wishlist what-if, outfit reach, keep
  matrix); engine made fast for big closets.
- **M5** Outfits → Trips (per-day outfits + packing list, weather lookup), PWA
  (installable, offline app shell), Settings → export/import JSON.
- **None of the M2–M5 database writes have been tried signed in** (save outfit, wear
  log, cull status, trips, backup import). They were checked against an in-memory
  fake of the Supabase client only. Check them first (see below).

## Start of the next session (handover written 2026-12-10, evening)

1. **Check the writes signed in** (the user signs in in the browser pane, or tries on
   the phone): Today → log an outfit and delete it; Suggest → Save outfit (then it
   shows in Today → Saved outfits); Cull → Keep/Tailor/Donate; Trips → save a trip,
   plan, reopen it; Settings → Export (downloads a JSON). `wardrobe_trips` exists
   from the init migration; no new migration was needed for M3–M5.
2. **The user is cataloguing their whole closet** (photos into `inbox/`, see "Adding
   clothes"). Photos of items already in the database: tag them with the item's exact
   existing name; the import now attaches the photo to that item if it has none
   ("will get a photo"). Shopping help is on hold until the catalog is complete;
   after it, re-read Closet → Gaps → Best buys and explain it to the user.
3. Small follow-ups below.

**Shopping (later):** Closet → Gaps → Best buys does the what-if (see the M3–M5
decisions for how it counts). Earlier advice to the user was "navy blazer first, and
ask a tailor whether the charcoal peak-lapel jacket's back can be let out"; the new
measure puts shirts and bottoms ahead. Re-read Gaps after the full catalog and explain.
To find good, cheaper options Claude needs the user's country, sizes, budget and store
preferences — ask; don't record them in this public repo.

## Commands

```bash
npm run dev        # http://localhost:5173/wardrobe/ (base path is /wardrobe/ locally too)
npm test           # vitest
npm run typecheck  # tsc -b (TypeScript 7)
npm run lint       # oxlint
npm run build      # typecheck + vite build to dist/
```

Run typecheck, lint and tests before every commit. Pushing to `main` deploys to
GitHub Pages via `.github/workflows/deploy.yml` (secrets `VITE_SUPABASE_URL`,
`VITE_SUPABASE_ANON_KEY` are set in the repo).

## Stack and layout

Vite 8, React 19, TypeScript 7, react-router 7 (`HashRouter`, because GitHub Pages
has no SPA fallback), supabase-js 2, vitest 5, oxlint. No state library: the
whole closet is loaded once into React context.

- `src/lib/vocab.ts` — fixed vocabularies from the spec (categories, colors + UI
  swatches, NEUTRALS / `isAccent`, patterns, formality labels, statuses,
  subcategory presets per category). The engine should import from here.
- `src/lib/types.ts` — `Item` (row of `wardrobe_items`), `ItemInput`, and
  `parseItemInput` (validation used for seed/JSON import).
- `src/lib/items-context.ts` — `ItemsContext` + `useItems()` hook.
  `src/lib/store.tsx` — `ItemsProvider` (load, create, update, delete, insertMany).
  Split into two files only so oxlint's fast-refresh rule passes.
- `src/lib/photos.ts` — upload to `wardrobe-photos/{user_id}/{item_id}.webp`,
  batched + cached signed URLs (`usePhotoUrl`). `src/lib/image.ts` — client resize
  to 800 px WebP, quality stepped down to stay under ~150 KB (JPEG fallback when
  the browser can't encode WebP; the path then ends `.jpg`).
- `src/lib/engine.ts` — the outfit engine (pure; `suggest`, `rankOutfits`, `validOutfits`,
  `pickDistinct`, `candidatesBySlot`). Its header comment lists every interpretation
  decision; tests in `engine.test.ts` cover each hard rule and the seed closet.
  `rankOutfits` works one top + bottom pair at a time with branch and bound
  (`bestCompletions`, `upperBound`), keeping the best few per pair; `validOutfits`
  lists everything and is only for tests/small sets (a 90-item closet has millions
  of outfits). If a new score part is added, add its maximum to `upperBound` too, or
  the ranking may miss outfits (the test comparing with `validOutfits` catches it).
- `src/lib/outfits.ts` — save outfit, log wear, undo wear (Supabase writes).
  `src/lib/history.ts` — reads: wear log, saved outfits (with item ids), delete outfit.
- `src/lib/prefs.ts` — the builder's last occasion/weather, kept in localStorage;
  Suggest and Today start from it.
- `src/lib/cull.ts` — cull queue order. `src/lib/reach.ts` — Gaps math (outfit reach,
  `whatIf`). `src/lib/ideas.ts` — classic pieces Gaps tests as purchase ideas.
- `src/lib/trips.ts` — trip days, `planTrip`, `packingList`, trip DB calls.
  `src/lib/weather.ts` — Open-Meteo lookup (city + dates only).
- `src/lib/backup.ts` + `src/components/BackupPanel.tsx` — Settings export/import JSON.
- `src/lib/labels.ts` — occasion labels, outfit names, day labels, sub-nav paths.
- `src/lib/guess.ts` — Add-item helpers: color guess from the photo's middle
  (nearest swatch in Lab), per-type hints + suggested formality/warmth (`TYPE_INFO`).
  Guesses never overwrite a field the person picked.
- `src/lib/import.ts` + `src/components/FileImport.tsx` — Settings → "Add items from
  a file": `items.json` (seed format + optional `"photo": "<file name>"`) chosen
  together with its photos; photos are resized like any upload.
- `src/screens/Builder.tsx` — Outfits tab; its settings live in the URL query.
- `src/lib/seed.ts` — re-runnable import of `seed_items.json` (skips names already
  present). Note: the seed file is bundled into the built JS.
- `src/screens/` — Login, Closet, Cull, Gaps, ItemDetail, ItemForm, Builder (Suggest),
  Today, Trips (list + edit), Settings. `src/App.tsx` holds routes and the 4-tab bar;
  `AppRoutes` is exported so screens can be mounted without a login (see follow-ups).
  `src/components/SubNav.tsx`: the second-level links (Closet: Items / Cull / Gaps;
  Outfits: Suggest / Today / Trips).
- PWA: `vite-plugin-pwa` in `vite.config.ts` (manifest, shortcuts, generateSW);
  icons in `public/` were rendered from `favicon.svg` (a throwaway Swift script).
- `supabase/migrations/20261210000000_wardrobe_init.sql` — the schema.

## Supabase

- Shares the Supabase project with the user's Life-organizer app (repo
  `rihus/Life-organizer`); everything here is prefixed `wardrobe_` / `wardrobe-photos`.
- The project is **not** CLI-linked. Migrations are applied by pasting into the
  dashboard SQL Editor. The init migration **has been applied** (2026-12-10) — never
  re-run it; schema changes go in a new timestamped file under `supabase/migrations/`
  and get applied the same way.
- `wardrobe_wear_log` has a trigger that recomputes `wear_count` / `last_worn_at` for
  the affected items on insert/update/delete — app code should just write log rows.
- Auth: magic link with PKCE (`?code=` in the query, no clash with the hash router),
  `shouldCreateUser: false` (only the existing user can sign in). The link must be
  opened in the same browser that requested it. Redirect URLs allowed:
  `http://localhost:5173/wardrobe/` and `https://rihus.github.io/wardrobe/`.
  The login screen also accepts a typed OTP code, which only works if the email
  template includes `{{ .Token }}` (it currently does not; the template is shared
  with Life-organizer).

## Decisions made with the user

- Subcategory and brand: chips from presets + values already used, plus a "+ new"
  chip to type a new one. All other tags are fixed chips; only name and notes are free text.
- Multi-day events: a conference can last 5 days. Trips store one `days` entry per
  day, any length. The builder has a per-day "first day" switch; how Trips (M5) sets
  it across a multi-day conference is still to decide (style call: Claude decides).
- Colors are validated in the app only (no DB check), so adding one needs no migration.

## Outfit engine decisions (M2, 2026-12-10)

Answered by the user: outerwear skips the formality rule and average (taken off on
arrival); a sweater can be the top alone or a mid over a shirt, vests and fleeces are
mids over a shirt; the accent rule counts primary + secondary colors of every item
(same accent twice = once); occasion ranges use the whole range (±1 beyond each end;
+3 when the rounded average is inside); "formality ≥ 3" means the occasion
(conference, dinner); shoes outside the brown/black leather families take any belt
or none; conference prefers a blazer on the first day only (a switch in the builder).

**The user asked Claude to make style calls itself rather than ask** (they're not
confident about style; the goal is to look good, dates included). Choices made on
that basis: a `date` occasion (2–3; a date may be a drink or a walk, so the blazer is
optional — a dressy dinner date is the `dinner` occasion; nothing level 1 except the
coat and shoes); above 70°F only light knits/layers; a blazer brings a belt; +1 for light/dark
contrast between the upper half and the bottom; −1 per worn-looking item (condition
notes) for conference/date/dinner; the 3 suggestions differ in top or bottom. Also
outerwear is only offered when cold, rainy or the low is under 50°F.

**Re-wearing (changed with the user after M2 went live):** they re-wear pants etc.
and have neither the clothes nor the laundry for a 60-day cycle. Only the top gets
the recently-worn penalty (−2 last 2 days, −1 3–5 days), a mid layer −1 for the last
2 days; bottoms, shoes, belts, jackets and coats are re-worn freely; the spec's
60-day "forgotten piece" bonus is dropped. Locked items don't count toward the
"share at most 2 items" rule, so locking the pants gives three different shirts.
All of it is in the header of `src/lib/engine.ts`.

**M3–M5 decisions (2026-12-10):** the user chose: push each finished milestone (it
deploys); keep the 4-tab bar and reach new screens through sub-links (Closet → Items /
Cull / Gaps, Outfits → Suggest / Today / Trips); trip weather is typed, with an
optional "Fill from forecast" (Open-Meteo, free, no key; sends only the city name and
dates; beyond ~15 days it uses last year's weather on the same dates).
Claude's calls, made on that basis:
- Today: any past date (not future); log from today's suggestions (weather from the
  builder's last settings), a saved outfit, or by ticking items (wishlist excluded).
- Cull: queue = undecided least-worn first, then keep + tailor least-worn first;
  donate and wishlist are skipped; the queue is frozen once you start; Tailor asks
  what to fix (saved to fit notes). Shows outfit reach (counted as if all kept).
- Gaps "an outfit" = a top + bottom pair that makes at least one valid outfit, for
  one occasion and weather (6 occasions × mild 62°F / cold 40°F). Reach = pairs an
  item can be worn in. Best buys = **good outfits gained**: pairs whose best score
  reaches the closet's current best for that context minus 1, new or lifted. Plain
  counts favored any extra shirt and duplicates (a second brown belt was "+100%").
  On the seed closet this ranks shirts and bottoms first and the navy blazer low
  (the cream blazer already covers dressy days, and jackets are re-worn freely),
  which supersedes the earlier "navy blazer first" advice; redo after the catalog.
- Engine additions: +1 smart coat (outerwear formality ≥3) for conference/dinner;
  `ctx.packed` (+1 per packed item except the top) for trips.
- Trips: first/last day default to travel, middle days to casual ("Days in between"
  sets them all); a conference day is a "first day" (blazer preferred) when the day
  before wasn't a conference; planning ignores past wear and the laundry; packing
  list wears the heaviest shoes, bulkiest jacket and warmest coat on the way when
  they still pass the rules; tick boxes for packing live in localStorage.
- Backup: export strips user_id; import upserts by id (items, outfits, outfit items,
  wear log, trips), never deletes; photos are not in the file.

**Working style:** the user wants Claude to make style and buying judgments itself
(what pairs well, which purchase helps most) and to explain them simply; ask only
about non-style things (data, money, sizes, deploys, scope).

## Adding clothes: Claude tags photos (agreed 2026-12-10)

The user is unsure about colors and types, so Claude does the tagging:
1. The user puts photos in `inbox/` (gitignored — the repo is public; see
   `inbox/README.txt`). Convert HEIC with `sips -s format jpeg` if needed.
2. Claude looks at each photo and writes `inbox/items.json` (name, category,
   subcategory, colors, pattern, formality, warmth, status `keep` unless obviously
   worn out, notes on fit/condition visible in the photo, `photo` = file name), then
   tells the user in plain words what it chose, flagging anything uncertain.
3. The user imports on the Mac: Settings → Add items from a file → select all files
   in `inbox/`. Afterwards Claude moves the imported photos to `inbox/done/`.
   An entry whose name matches an item already in the closet only attaches its photo
   (if that item has none); `{ "name", "photo" }` is enough for those.
The in-app helpers (color guess, type hints) cover one-off adds on the phone.

## Known small follow-ups

- Deploy workflow uses `actions/*@v4`, which GitHub warns target Node 20 (deprecated);
  bump to the current major versions next time the workflow changes.
- Build warns the JS chunk is ~580 kB (supabase-js + router); fine for now (cached by
  the service worker).
- Photos aren't cached offline (signed URLs change hourly); only the app shell is.
- Gaps/Cull count reach on the main thread (~0.2 s at 90 items on a Mac, ~1 s at 150);
  move to a Web Worker if it feels slow on the phone with the full closet.
- Verifying signed-in screens without a login: mount `AppRoutes` in a throwaway
  `harness.html` + `src/harness.tsx` (keep them out of git via `.git/info/exclude`)
  with `ItemsProvider` and `supabase.from` replaced by an in-memory fake built from
  the seed items. The M3–M5 session did this and deleted the files after; rebuild it
  the same way rather than adding a mock mode to the app. If another session's Vite
  holds port 5173, run a second one with `--port 5174 --bypass-lock`.
