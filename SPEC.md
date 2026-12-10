# Wardrobe app: build spec

A personal wardrobe app for one user (me). Its job is to help me **choose** what to wear and **decide what to buy**, not just store photos. Outfit suggestions come from plain rules, not AI.

## Goals

1. Catalog every clothing item with a photo and a few consistent tags.
2. Cull: mark each item keep / tailor / donate / undecided.
3. Suggest 2–3 good outfits for an occasion and weather.
4. Log what I wear, so I can see what earns its place.
5. Show wardrobe gaps and let me test a possible purchase ("wishlist") before buying.
6. Build packing lists for trips.

Non-goals for v1: AI suggestions, shopping links, social features, multi-user.

## Stack

- Vite + React + TypeScript, single-page app.
- PWA (vite-plugin-pwa) so it installs on my Android phone and works on my Mac browser.
- Hosted on GitHub Pages (repo `rihus/wardrobe`).
- Supabase (existing account, same project as my life organizer app):
  - Postgres tables prefixed `wardrobe_`
  - Storage bucket `wardrobe-photos` (private)
  - Auth: email magic link; I am the only user
- Mobile-first layout. Large tap targets. Works one-handed.

## Data model

All tables have `user_id uuid references auth.users not null default auth.uid()` and Row Level Security: a user can select/insert/update/delete only rows where `user_id = auth.uid()`.

### `wardrobe_items`
| column | type | notes |
|---|---|---|
| id | uuid pk default gen_random_uuid() | |
| name | text not null | e.g. "Cream corduroy blazer" |
| category | text not null | enum: `jacket`, `shirt`, `knit`, `layer`, `bottom`, `shoes`, `belt`, `outerwear` |
| subcategory | text | e.g. blazer, oxford, sweater vest, jeans, chinos, derby |
| color_primary | text not null | from a fixed list (see Colors) |
| color_secondary | text | optional |
| pattern | text not null | enum: `solid`, `micro` (tiny print/check, reads solid at distance), `check`, `stripe`, `print`, `texture` |
| formality | int not null check 1–4 | 1 casual, 2 smart casual, 3 business casual, 4 formal |
| warmth | text not null | enum: `light`, `mid`, `warm` |
| status | text not null default 'undecided' | enum: `keep`, `tailor`, `donate`, `undecided`, `wishlist` |
| fit_notes | text | e.g. "tight across back" |
| condition_notes | text | e.g. "scuffed toes" |
| brand | text | |
| photo_path | text | storage path `{user_id}/{id}.webp` |
| in_laundry | boolean default false | excluded from suggestions while true |
| wear_count | int default 0 | maintained by wear log |
| last_worn_at | date | maintained by wear log |
| created_at | timestamptz default now() | |

### `wardrobe_outfits` and `wardrobe_outfit_items`
Saved outfits. `wardrobe_outfits(id, name, occasion, notes, created_at)`; join table `wardrobe_outfit_items(outfit_id, item_id)` with composite pk.

### `wardrobe_wear_log`
`(id, worn_on date, occasion text, item_ids uuid[], outfit_id uuid null, notes text)`. Inserting a row updates `wear_count` and `last_worn_at` on each item (do this in app code or a Postgres trigger).

### `wardrobe_trips`
`(id, name, start_date, end_date, days jsonb, notes)`. `days` = `[{ "date": "2026-12-03", "occasion": "conference", "temp_low_f": 34, "temp_high_f": 54, "rain": false }]`.

### Storage
Bucket `wardrobe-photos`, private. Read via signed URLs. On upload, resize on the client to max 800 px on the long edge, convert to WebP (~quality 0.8), aim for <150 KB.

## Fixed vocabularies

**Colors**: navy, charcoal, grey, light grey, black, white, cream, tan, brown, cognac, olive, burgundy, pink, light blue, blue, teal, denim dark, denim mid, denim light, green, orange, mustard.

**Neutrals** (for the color rule): navy, charcoal, grey, light grey, black, white, cream, tan, brown, cognac, olive, denim dark, denim mid. Everything else counts as an **accent**.

**Occasions → target formality**
| occasion | target | blazer |
|---|---|---|
| conference / meeting | 3 | preferred day 1, optional after |
| dinner (nice) | 3–4 | preferred |
| office | 2–3 | optional |
| casual / weekend | 1–2 | no |
| travel | 1–2 | optional (wear bulkiest items) |

## Outfit engine (rules, no AI)

An outfit = one item per slot:
- required: `top` (shirt or knit), `bottom`, `shoes`
- optional: `mid` (sweater vest, sweater over shirt), `jacket` (blazer), `outerwear`, `belt` (required if bottom has belt loops and a jacket or tucked shirt is used; default: required when formality ≥ 3)

Candidate pool: items with `status` `keep` or `undecided`. Never `tailor` (until fixed and set back to keep), `donate`, or `wishlist` (wishlist is used only in what-if mode). Exclude `in_laundry`.

Hard rules (combination is rejected if any fails):
1. Every item's formality is within ±1 of the occasion target.
2. At most one item with pattern `check`, `stripe` or `print` (micro and texture don't count).
3. At most one accent color across all visible items.
4. Belt leather matches shoe leather family (brown/cognac/tan together; black with black).
5. Black shoes only with bottoms that are charcoal, grey, navy or black, and formality ≥ 3.
6. No denim jacket with denim bottom (future-proofing).
7. Warmth: if `temp_high_f < 50`, require an outerwear item; if `temp_high_f > 70`, exclude `warm` knits.
8. If `rain`, prefer outerwear and exclude shoes tagged suede/nubuck (subcategory contains "nubuck" or "suede").
9. A `mid` layer under a `jacket` only if the jacket has no fit note containing "tight".

Scoring (higher is better), then return the top 3 distinct outfits (no two sharing more than 2 items):
- +3 if average formality equals the target exactly
- +2 if exactly one accent color (an outfit with some color beats all-grey), +1 if zero
- +2 if a jacket is used and the occasion prefers one
- −2 per item worn in the last 2 days, −1 per item worn in the last 3–5 days
- +1 per item with `wear_count = 0` in the last 60 days (to surface forgotten pieces)

UI controls on the builder: occasion, temp high/low, rain toggle, "lock" an item (outfit must include it), "shuffle" (next 3), "save outfit", "wear today".

## Screens

1. **Closet**: photo grid, filter by category / status / formality / color. Tap → item detail.
2. **Add / edit item**: take photo or pick from gallery; tag with chips (no free typing except name and notes). Default status `undecided`.
3. **Cull review**: one item at a time, big photo, buttons Keep / Tailor / Donate / Skip. Shows wear_count and last_worn_at.
4. **Outfit builder**: the engine above. Shows each suggestion as a vertical stack of item photos.
5. **Today**: quick "what I wore" log; one tap from a suggested or saved outfit.
6. **Gaps**:
   - Matrix of counts: category × formality (only `keep` items).
   - "Outfit reach" per item: how many valid outfits (for conference and casual) each item appears in. Low reach = candidate to cut; high reach = core piece.
   - Wishlist what-if: add a `wishlist` item, see how many new valid outfits it would create. Sort wishlist by that number.
7. **Trips**: enter days with occasion and weather → suggest one outfit per day, maximizing reuse, then produce a packing list grouped by "wear on travel day" (bulkiest jacket, outerwear, heaviest shoes) and "bag".
8. **Settings**: export all data as JSON (items, outfits, wear log, trips) and import JSON; sign out.

## Milestones

1. **M1**: Supabase schema + RLS + bucket, auth, Add item, Closet. Import `seed_items.json`.
2. **M2**: Outfit engine (pure TypeScript module with unit tests) + builder screen.
3. **M3**: Today/wear log + Cull review.
4. **M4**: Gaps + wishlist what-if.
5. **M5**: Trips + packing list. PWA install polish.

## Notes for the build

- Keep the outfit engine a pure function `suggest(items, context) → Outfit[]` with tests covering each hard rule.
- Write the SQL migration in `supabase/migrations/` so it can be applied with the Supabase CLI.
- Put the Supabase URL and anon key in `.env` (not committed); GitHub Pages build reads them from repo secrets via a GitHub Action.
- Seed data has `photo_path: null`; I will add photos from the phone.
