-- Wardrobe app: initial schema (milestone 1).
--
-- Lives in the same Supabase project as Life-organizer; everything here is
-- prefixed `wardrobe_` (tables, functions) or `wardrobe-photos` (bucket, storage
-- policies) so nothing collides. Apply once: dashboard → SQL Editor → paste → Run
-- (see ../README.md), or `supabase db push` from a linked CLI.
--
-- Every table carries user_id (defaults to the signed-in user) and RLS that lets
-- a user see and change only their own rows.

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------
create table public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null
    check (category in ('jacket', 'shirt', 'knit', 'layer', 'bottom', 'shoes', 'belt', 'outerwear')),
  subcategory text,
  -- Colors come from the fixed list in src/lib/vocab.ts; enforced in the app so
  -- adding a color doesn't need a migration.
  color_primary text not null,
  color_secondary text,
  pattern text not null
    check (pattern in ('solid', 'micro', 'check', 'stripe', 'print', 'texture')),
  formality int not null check (formality between 1 and 4),
  warmth text not null check (warmth in ('light', 'mid', 'warm')),
  status text not null default 'undecided'
    check (status in ('keep', 'tailor', 'donate', 'undecided', 'wishlist')),
  fit_notes text,
  condition_notes text,
  brand text,
  photo_path text,            -- storage path in wardrobe-photos: {user_id}/{id}.webp
  in_laundry boolean not null default false,
  wear_count int not null default 0,   -- maintained by the wear-log trigger below
  last_worn_at date,                   -- maintained by the wear-log trigger below
  created_at timestamptz not null default now()
);
create index wardrobe_items_user_idx on public.wardrobe_items (user_id);

-- ---------------------------------------------------------------------------
-- Saved outfits
-- ---------------------------------------------------------------------------
create table public.wardrobe_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  occasion text,
  notes text,
  created_at timestamptz not null default now()
);
create index wardrobe_outfits_user_idx on public.wardrobe_outfits (user_id);

create table public.wardrobe_outfit_items (
  outfit_id uuid not null references public.wardrobe_outfits(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (outfit_id, item_id)
);
create index wardrobe_outfit_items_item_idx on public.wardrobe_outfit_items (item_id);

-- ---------------------------------------------------------------------------
-- Wear log
-- ---------------------------------------------------------------------------
create table public.wardrobe_wear_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  worn_on date not null default current_date,
  occasion text,
  item_ids uuid[] not null default '{}',
  outfit_id uuid references public.wardrobe_outfits(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index wardrobe_wear_log_user_day_idx on public.wardrobe_wear_log (user_id, worn_on desc);
create index wardrobe_wear_log_items_idx on public.wardrobe_wear_log using gin (item_ids);

-- ---------------------------------------------------------------------------
-- Trips
-- ---------------------------------------------------------------------------
-- days: one entry per day, any number of days (a 5-day conference is 5 entries,
-- plus travel days). Shape, as the app writes it:
--   [{ "date": "2026-12-03", "occasion": "conference", "temp_low_f": 34,
--      "temp_high_f": 54, "rain": false }]
-- Kept as jsonb so per-day fields can grow without migrations.
create table public.wardrobe_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  days jsonb not null default '[]'::jsonb check (jsonb_typeof(days) = 'array'),
  notes text,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index wardrobe_trips_user_idx on public.wardrobe_trips (user_id, start_date desc);

-- ---------------------------------------------------------------------------
-- Row level security: own rows only
-- ---------------------------------------------------------------------------
alter table public.wardrobe_items        enable row level security;
alter table public.wardrobe_outfits      enable row level security;
alter table public.wardrobe_outfit_items enable row level security;
alter table public.wardrobe_wear_log     enable row level security;
alter table public.wardrobe_trips        enable row level security;

create policy "wardrobe_items: own rows" on public.wardrobe_items
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "wardrobe_outfits: own rows" on public.wardrobe_outfits
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "wardrobe_outfit_items: own rows" on public.wardrobe_outfit_items
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "wardrobe_wear_log: own rows" on public.wardrobe_wear_log
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "wardrobe_trips: own rows" on public.wardrobe_trips
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on table
  public.wardrobe_items, public.wardrobe_outfits, public.wardrobe_outfit_items,
  public.wardrobe_wear_log, public.wardrobe_trips
from anon;
grant select, insert, update, delete on table
  public.wardrobe_items, public.wardrobe_outfits, public.wardrobe_outfit_items,
  public.wardrobe_wear_log, public.wardrobe_trips
to authenticated;

-- ---------------------------------------------------------------------------
-- Wear log → items.wear_count / last_worn_at
-- ---------------------------------------------------------------------------
-- Recomputed from the log (not incremented), so inserts, edits and deletes of
-- log rows all leave the counts correct. Runs as the caller, so RLS applies.
create or replace function public.wardrobe_recount_items(p_item_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.wardrobe_items i
  set wear_count = (
        select count(*) from public.wardrobe_wear_log w
        where w.user_id = i.user_id and i.id = any (w.item_ids)
      ),
      last_worn_at = (
        select max(w.worn_on) from public.wardrobe_wear_log w
        where w.user_id = i.user_id and i.id = any (w.item_ids)
      )
  where i.id = any (p_item_ids);
$$;

create or replace function public.wardrobe_wear_log_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.wardrobe_recount_items(
    coalesce(case when tg_op <> 'DELETE' then new.item_ids end, '{}')
    || coalesce(case when tg_op <> 'INSERT' then old.item_ids end, '{}')
  );
  return null;
end;
$$;

create trigger wardrobe_wear_log_recount
after insert or update or delete on public.wardrobe_wear_log
for each row execute function public.wardrobe_wear_log_changed();

-- ---------------------------------------------------------------------------
-- Storage: private bucket for item photos, one folder per user
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe-photos', 'wardrobe-photos', false, 2097152,
        array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

-- Paths are {user_id}/{item_id}.webp; a user can touch only their own folder.
create policy "wardrobe-photos: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wardrobe-photos: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wardrobe-photos: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wardrobe-photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = auth.uid()::text);
