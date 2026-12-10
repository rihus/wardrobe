# Wardrobe — notes for Claude

Personal wardrobe PWA for one user. **Read [SPEC.md](SPEC.md) first**: it is the
source of truth for features, data model, the outfit rules and the milestones.
This file records what is built, the decisions made along the way, and what to
settle next. (This repo is public: keep personal details, emails and Supabase
project ids out of committed files.)

## Status (as of 2026-12-10)

- **M1 done and live** at https://rihus.github.io/wardrobe/ — schema + RLS + bucket,
  magic-link auth, Closet, item detail, Add/Edit item, seed import. The 30 seed items
  are imported into the real database.
- **M2 done and live** — outfit engine + Outfits tab (builder), then (same day) the
  re-wear change and the adding-clothes helpers: photo color guess, type hints,
  Settings → "Add items from a file", and the `inbox/` tagging workflow. Save outfit /
  Wear today not yet tried signed in (see follow-ups).
- **Next: M3** — Today/wear log + Cull review. See "Start of the next session" below.
- Later: M4 Gaps + wishlist what-if; M5 Trips +
  packing list + PWA install polish. Settings export/import JSON (SPEC screen 8) is
  not assigned to a milestone yet; only seed import and sign-out exist.

## Start of the next session (handover written 2026-12-10)

1. **The user is cataloguing their whole closet now** (photos into `inbox/`, see
   "Adding clothes" below), and may open the session with "tag the photos in the
   inbox". Shopping help is **on hold** until the catalog is complete.
2. **Gap to fix first:** many of those photos will be of the 30 items already in the
   database (none has a photo). `planItemsImport` skips names already in the closet,
   so it can't attach them. Make the import attach the photo to an existing item with
   the same name when that item has no photo yet (and report it as "photo added"),
   then tag such photos with the item's exact existing name. Add tests.
3. Check Save outfit / Wear today signed in (the user can do it, or Claude in the
   browser pane if the user signs in there).
4. Then M3. Suggested shape (non-style choices; confirm briefly with the user):
   - **Today** tab: date defaults to today (allow yesterday); log in one tap from
     today's suggestions (reuse the builder's engine/settings) or a saved outfit, or
     tick items by hand; list recent log entries with delete. Needs a loader for
     saved outfits (`wardrobe_outfits` + `wardrobe_outfit_items`); writes already
     exist in `src/lib/outfits.ts`. Reload items after a write (the trigger updates
     `wear_count` / `last_worn_at`).
   - **Cull review**: one item at a time, big photo, Keep / Tailor / Donate / Skip,
     showing `wear_count` and `last_worn_at`. Queue: `undecided` first, then the rest
     of the closet least-worn first; Skip moves on without changing anything.
   - Where to put Cull in the UI (a tab, or a button in Closet) is open; the tab bar
     already has 4 tabs, so Today as a tab + Cull from Closet is a sensible default.

**Wishlist snapshot for later (M4 / shopping):** engine what-if on the seed closet
(60°F and 40°F, all occasions) — navy blazer adds the most (+50% dressy outfits),
then mid-grey wool trousers / navy chinos (+28%), dark brown chukkas (+22%), light
blue oxford (+17%). Recommendation given: navy blazer first, and ask a tailor first
whether the charcoal peak-lapel jacket's back can be let out (cheapest second
jacket). Redo this after the full catalog. To find good, cheaper options Claude
needs the user's country, sizes, budget and store preferences — ask; don't record
them in this public repo.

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
  `validOutfits(items, {…, includeWishlist: true})` is the hook for M4 reach/what-if.
- `src/lib/outfits.ts` — save outfit, log wear, undo wear (Supabase writes).
- `src/lib/guess.ts` — Add-item helpers: color guess from the photo's middle
  (nearest swatch in Lab), per-type hints + suggested formality/warmth (`TYPE_INFO`).
  Guesses never overwrite a field the person picked.
- `src/lib/import.ts` + `src/components/FileImport.tsx` — Settings → "Add items from
  a file": `items.json` (seed format + optional `"photo": "<file name>"`) chosen
  together with its photos; photos are resized like any upload.
- `src/screens/Builder.tsx` — Outfits tab; its settings live in the URL query.
- `src/lib/seed.ts` — re-runnable import of `seed_items.json` (skips names already
  present). Note: the seed file is bundled into the built JS.
- `src/screens/` — Login, Closet, ItemDetail, ItemForm, Builder, Settings. `src/App.tsx`
  holds routes and the bottom tab bar (Closet / Outfits / Add / Settings) — add new tabs there.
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
The in-app helpers (color guess, type hints) cover one-off adds on the phone.

## Known small follow-ups

- Deploy workflow uses `actions/*@v4`, which GitHub warns target Node 20 (deprecated);
  bump to the current major versions next time the workflow changes.
- Build warns the JS chunk is ~510 kB (supabase-js + router); fine for now.
- M2's Save outfit / Wear today were not exercised against the real database (no
  sign-in during the session); check them once signed in. Saved outfits aren't shown
  anywhere yet — M3's Today screen should list them.
- Verifying signed-in screens without a login: the M1 session mounted screens in a
  throwaway page with a fake `ItemsContext` value built from the seed items, then
  deleted it. Reuse that trick rather than adding a mock mode to the app. If another
  session's Vite holds port 5173, run a second one with `--port 5174 --bypass-lock`.
