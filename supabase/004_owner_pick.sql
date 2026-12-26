-- James's own song recommendation (the "James recommends" shelf talker on the home page).
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- One row (id = 1). Everyone can read it; only the site owner can change it.

create table if not exists public.owner_pick (
  id          int primary key default 1 check (id = 1),
  song        text not null check (char_length(song) <= 120),
  artist      text check (artist is null or char_length(artist) <= 120),
  note        text check (note is null or char_length(note) <= 280),
  spotify_id  text check (spotify_id is null or spotify_id ~ '^[A-Za-z0-9]{10,40}$'),
  album       text check (album is null or char_length(album) <= 200),
  cover_url   text check (cover_url is null or cover_url like 'https://i.scdn.co/%'),
  track_url   text check (track_url is null or track_url like 'https://open.spotify.com/%'),
  updated_at  timestamptz not null default now()
);

alter table public.owner_pick enable row level security;

drop policy if exists "everyone can see james's pick" on public.owner_pick;
drop policy if exists "owner can add james's pick"    on public.owner_pick;
drop policy if exists "owner can change james's pick" on public.owner_pick;
drop policy if exists "owner can remove james's pick" on public.owner_pick;

create policy "everyone can see james's pick" on public.owner_pick
  for select to anon, authenticated using (true);
create policy "owner can add james's pick" on public.owner_pick
  for insert to authenticated with check (public.is_site_owner());
create policy "owner can change james's pick" on public.owner_pick
  for update to authenticated using (public.is_site_owner()) with check (public.is_site_owner());
create policy "owner can remove james's pick" on public.owner_pick
  for delete to authenticated using (public.is_site_owner());

revoke all on public.owner_pick from anon, authenticated;
grant select on public.owner_pick to anon, authenticated;
grant insert, update, delete on public.owner_pick to authenticated;

notify pgrst, 'reload schema';
