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
- **Next: M2** — outfit engine (pure TS module + unit tests) and the builder screen.
- Later: M3 Today/wear log + Cull review; M4 Gaps + wishlist what-if; M5 Trips +
  packing list + PWA install polish. Settings export/import JSON (SPEC screen 8) is
  not assigned to a milestone yet; only seed import and sign-out exist.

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
- `src/lib/seed.ts` — re-runnable import of `seed_items.json` (skips names already
  present). Note: the seed file is bundled into the built JS.
- `src/screens/` — Login, Closet, ItemDetail, ItemForm, Settings. `src/App.tsx`
  holds routes and the bottom tab bar (Closet / Add / Settings) — add new tabs there.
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
  day, any length. **How the blazer rule ("preferred day 1, optional after") applies
  across a multi-day conference was deliberately deferred — ask the user in M2/M5.**
- Colors are validated in the app only (no DB check), so adding one needs no migration.

## Open questions to raise at the start of M2

The spec leaves these unclear; ask before coding the engine (the user prefers to be
asked rather than have Claude guess):

1. **Cold weather vs formality**: rule 7 requires outerwear when `temp_high_f < 50`,
   but the only outerwear (olive puffer) is formality 1, so rule 1 (±1 of target)
   makes every conference/dinner outfit invalid in the cold. Exempt outerwear from
   rule 1? Treat it as "worn over, taken off"?
2. **Category → slot mapping**: where do `layer` items (fleeces) go — `mid`,
   `outerwear`, or casual-only? Can a `knit` sweater be the `top` on its own, or only a
   `mid` over a shirt? A sweater vest is presumably `mid` only.
3. **Accent rule "visible items"**: does `color_secondary` count (e.g. navy vest with
   orange secondary)? Does the belt count? Is the shirt "visible" under a mid?
4. **Occasion targets that are ranges** (dinner 3–4, office 2–3, casual 1–2): which
   value is "the target" for the ±1 rule and the "+3 if average equals target" score?
5. **Belt**: there is no belt-loops field; spec default is "required when formality ≥ 3".
   Is that the occasion target or the outfit's average? Rule 4 leather family for
   non-leather shoes (sneakers, grey nubuck) — which belt, if any?
6. Rule 5 "formality ≥ 3": occasion target or the outfit?
7. "Wear today" on the builder needs the wear log (M3) — the table and trigger
   already exist, so it can simply insert a row in M2.

## Known small follow-ups

- Deploy workflow uses `actions/*@v4`, which GitHub warns target Node 20 (deprecated);
  bump to the current major versions next time the workflow changes.
- Build warns the JS chunk is ~510 kB (supabase-js + router); fine for now.
- Verifying signed-in screens without a login: the M1 session mounted screens in a
  throwaway page with a fake `ItemsContext` value built from the seed items, then
  deleted it. Reuse that trick rather than adding a mock mode to the app.
