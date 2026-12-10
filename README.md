# Wardrobe

Personal wardrobe app: catalog, cull, outfit suggestions, wear log, gaps, packing lists.
See [SPEC.md](SPEC.md). Vite + React + TypeScript, Supabase backend, hosted on GitHub Pages.

**Status:** milestone 1: schema, auth, closet, add/edit item, seed import.

## Run locally

```bash
cp .env.example .env   # fill in the Supabase URL and anon (publishable) key
npm install
npm run dev            # http://localhost:5173/wardrobe/
```

`npm test` runs unit tests, `npm run build` type-checks and builds to `dist/`.

## Supabase setup (once)

The app shares the Supabase project with Life-organizer. Everything it creates is
prefixed `wardrobe_` / `wardrobe-photos`.

1. **Schema:** Dashboard → SQL Editor → paste
   `supabase/migrations/20261210000000_wardrobe_init.sql` → Run. It creates the tables,
   row level security, the wear-log trigger, and the private `wardrobe-photos` bucket
   with per-user folder policies.
2. **Auth redirect URLs:** Authentication → URL Configuration → Redirect URLs, add:
   - `http://localhost:5173/wardrobe/`
   - `https://rihus.github.io/wardrobe/`
3. **Login:** the app sends a magic link and never creates accounts
   (`shouldCreateUser: false`), so sign in with the email of your existing account in
   this project. Open the link in the same browser that asked for it (PKCE).
   Optional: add `{{ .Token }}` to the Magic Link email template to also get a code
   you can type in the app. This is handy for the installed PWA, but the template is
   shared with Life-organizer.

## Deploy

`.github/workflows/deploy.yml` builds on push to `main` and publishes to Pages.
In the GitHub repo: Settings → Pages → Source: **GitHub Actions**, and add the repo
secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Layout

- `src/lib/vocab.ts`: fixed vocabularies (categories, colors, neutrals, …)
- `src/lib/types.ts`: `Item` type and `parseItemInput` validation
- `src/lib/store.tsx`: items loaded once into React context, with CRUD
- `src/lib/photos.ts`, `src/lib/image.ts`: resize to WebP, upload, batched signed URLs
- `src/lib/seed.ts`: import of `seed_items.json` (skips names already present)
- `src/screens/`: Login, Closet, ItemDetail, ItemForm, Settings
