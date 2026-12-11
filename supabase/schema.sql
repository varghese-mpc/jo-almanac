-- ============================================================
--  The Jo & Varghese Almanac — database schema
--  Paste this whole file into Supabase → SQL Editor → Run.
-- ============================================================

-- Who is allowed in. Only these two emails can read or write anything.
create table if not exists members (
  email text primary key,
  name  text not null
);

create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where email = auth.jwt() ->> 'email');
$$;

-- The Lexicon: every name, and what it meant.
create table if not exists names (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  pronounce   text,
  first_used  date,
  origin      text,
  meaning     text,
  example     text,
  status      text default 'in use',   -- 'in use' | 'retired' | 'rare'
  created_at  timestamptz default now()
);

-- The Calendar of Firsts (also powers "On this day").
create table if not exists firsts (
  id          uuid primary key default gen_random_uuid(),
  date        date not null,
  title       text not null,
  story       text,
  photos      text[] default '{}',      -- storage paths in the `photos` bucket
  created_by  text default (auth.jwt() ->> 'email'),
  created_at  timestamptz default now()
);

-- Moments: little snaps through the day.
create table if not exists moments (
  id          uuid primary key default gen_random_uuid(),
  author      text not null default (auth.jwt() ->> 'email'),
  note        text,
  photo       text,
  reactions   jsonb default '{}'::jsonb,   -- { email: emoji }
  created_at  timestamptz default now()
);
alter table moments add column if not exists reactions jsonb default '{}'::jsonb;

-- Sticky notes left for the other person.
create table if not exists notes (
  id          uuid primary key default gen_random_uuid(),
  author      text not null default (auth.jwt() ->> 'email'),
  body        text not null,
  color       text default 'yellow',
  read_at     timestamptz,
  created_at  timestamptz default now()
);

-- Records & statistics (aggregates only — never raw chats).
create table if not exists records (
  id          text primary key,           -- e.g. 'whatsapp'
  data        jsonb not null,
  updated_at  timestamptz default now()
);

-- ---------- Row level security: members only ----------
alter table members enable row level security;
alter table names   enable row level security;
alter table firsts  enable row level security;
alter table moments enable row level security;
alter table notes   enable row level security;
alter table records enable row level security;

drop policy if exists "members read members" on members;
create policy "members read members" on members for select using (is_member());

do $$
declare t text;
begin
  foreach t in array array['names','firsts','moments','notes','records'] loop
    execute format('drop policy if exists "members all" on %I', t);
    execute format('create policy "members all" on %I for all using (is_member()) with check (is_member())', t);
  end loop;
end $$;

-- ---------- Photo storage (private bucket) ----------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "members photos" on storage.objects;
create policy "members photos" on storage.objects for all
  using (bucket_id = 'photos' and is_member())
  with check (bucket_id = 'photos' and is_member());

-- ---------- Realtime (live updates for moments & notes) ----------
do $$ begin
  alter publication supabase_realtime add table moments;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table notes;
exception when others then null; end $$;


-- ============================================================
--  The Treasure Chest
--  'dated'  : she can see a locked chest with a countdown.
--  'hidden' : invisible until its day; she finds it by opening the app.
--  Contents live in a separate table that the database itself
--  refuses to return before the unlock date (India time).
-- ============================================================
create or replace function today_ist() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create table if not exists treasures (
  id          uuid primary key default gen_random_uuid(),
  author      text not null default (auth.jwt() ->> 'email'),
  recipient   text not null,
  kind        text not null default 'dated' check (kind in ('dated','hidden')),
  unlock_on   date not null,
  title       text,          -- shown on the locked chest, e.g. "For a rainy day"
  hint        text,
  opened_at   timestamptz,
  created_at  timestamptz default now()
);

create table if not exists treasure_contents (
  id     uuid primary key references treasures(id) on delete cascade,
  body   text,
  photo  text,
  link   text
);

alter table treasures enable row level security;
alter table treasure_contents enable row level security;

drop policy if exists "see treasures" on treasures;
create policy "see treasures" on treasures for select using (
  is_member() and (
    author = auth.jwt() ->> 'email'
    or (recipient = auth.jwt() ->> 'email' and (kind = 'dated' or unlock_on <= today_ist()))
  ));
drop policy if exists "plant treasures" on treasures;
create policy "plant treasures" on treasures for insert with check (is_member() and author = auth.jwt() ->> 'email');
drop policy if exists "edit own treasures" on treasures;
create policy "edit own treasures" on treasures for update using (author = auth.jwt() ->> 'email');
drop policy if exists "remove own treasures" on treasures;
create policy "remove own treasures" on treasures for delete using (author = auth.jwt() ->> 'email');

drop policy if exists "see unlocked contents" on treasure_contents;
create policy "see unlocked contents" on treasure_contents for select using (
  exists (select 1 from treasures t where t.id = treasure_contents.id and (
    t.author = auth.jwt() ->> 'email'
    or (t.recipient = auth.jwt() ->> 'email' and t.unlock_on <= today_ist()))));
drop policy if exists "author writes contents" on treasure_contents;
create policy "author writes contents" on treasure_contents for all
  using (exists (select 1 from treasures t where t.id = treasure_contents.id and t.author = auth.jwt() ->> 'email'))
  with check (exists (select 1 from treasures t where t.id = treasure_contents.id and t.author = auth.jwt() ->> 'email'));

-- The recipient may only mark an unlocked treasure as opened.
create or replace function open_treasure(tid uuid) returns void
language sql security definer set search_path = public as $$
  update treasures set opened_at = coalesce(opened_at, now())
  where id = tid and recipient = auth.jwt() ->> 'email' and unlock_on <= today_ist();
$$;

-- How many hidden treasures are still waiting (count only, no dates).
create or replace function hidden_treasure_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from treasures
  where recipient = auth.jwt() ->> 'email' and kind = 'hidden' and unlock_on > today_ist();
$$;

-- Treasure photos: a separate private bucket, readable only once unlocked.
insert into storage.buckets (id, name, public) values ('treasures', 'treasures', false)
on conflict (id) do nothing;
drop policy if exists "treasure photos read" on storage.objects;
create policy "treasure photos read" on storage.objects for select using (
  bucket_id = 'treasures' and exists (select 1 from treasure_contents c where c.photo = storage.objects.name));
drop policy if exists "treasure photos write" on storage.objects;
create policy "treasure photos write" on storage.objects for insert with check (bucket_id = 'treasures' and is_member());
drop policy if exists "treasure photos delete" on storage.objects;
create policy "treasure photos delete" on storage.objects for delete using (bucket_id = 'treasures' and is_member());

-- ---------- Invites (Jo joins through a private link) ----------
create table if not exists invites (
  code        text primary key,
  name        text not null,
  claimed_by  text,
  claimed_at  timestamptz
);
alter table invites enable row level security;   -- no policies: functions only

create or replace function claim_invite(c text) returns text
language plpgsql security definer set search_path = public as $$
declare inv invites; who text := auth.jwt() ->> 'email';
begin
  if who is null then return null; end if;
  select * into inv from invites where code = c and claimed_at is null for update;
  if not found then return null; end if;
  insert into members (email, name) values (who, inv.name) on conflict do nothing;
  update invites set claimed_by = who, claimed_at = now() where code = c;
  return inv.name;
end $$;

-- Functions are callable by signed-in users only (not anonymous visitors).
revoke execute on function claim_invite(text), open_treasure(uuid), hidden_treasure_count(), is_member() from public, anon;
grant execute on function claim_invite(text), open_treasure(uuid), hidden_treasure_count(), is_member() to authenticated;

-- ---------- Varghese (Jo is added via invite; create her invite separately) ----------
insert into members (email, name) values ('vgmonly1@gmail.com', 'Varghese')
on conflict (email) do update set name = excluded.name;

-- ---------- The book (private page images) ----------
insert into storage.buckets (id, name, public) values ('book', 'book', false) on conflict (id) do nothing;
drop policy if exists "book read" on storage.objects;
create policy "book read" on storage.objects for select using (bucket_id = 'book' and is_member());
drop policy if exists "book insert" on storage.objects;
create policy "book insert" on storage.objects for insert with check (bucket_id = 'book' and is_member());
drop policy if exists "book update" on storage.objects;
create policy "book update" on storage.objects for update using (bucket_id = 'book' and is_member()) with check (bucket_id = 'book' and is_member());
drop policy if exists "book delete" on storage.objects;
create policy "book delete" on storage.objects for delete using (bucket_id = 'book' and is_member());

-- ---------- Find (suitors parody) ----------
create table if not exists suitors (
  id uuid primary key default gen_random_uuid(),
  author uuid default auth.uid(),
  photo text not null,
  name text, age int, distance text, bio text, prompt text, answer text,
  created_at timestamptz default now()
);
create table if not exists suitor_swipes (
  suitor_id uuid references suitors on delete cascade,
  user_id uuid default auth.uid(),
  liked boolean,
  created_at timestamptz default now(),
  primary key (suitor_id, user_id)
);
alter table suitors enable row level security;
alter table suitor_swipes enable row level security;
drop policy if exists "members all" on suitors;
create policy "members all" on suitors for all using (is_member()) with check (is_member());
drop policy if exists "members all" on suitor_swipes;
create policy "members all" on suitor_swipes for all using (is_member()) with check (is_member());


-- ============================================================
--  Permission Booklet: one person requests, the other decides.
-- ============================================================
create table if not exists permissions (
  id           uuid primary key default gen_random_uuid(),
  author       text not null default (auth.jwt() ->> 'email'),   -- requester
  request      text not null,
  note         text,
  status       text not null default 'pending' check (status in ('pending','granted','rejected')),
  verdict_note text,
  decided_at   timestamptz,
  created_at   timestamptz default now()
);
alter table permissions enable row level security;
drop policy if exists "members all" on permissions;
create policy "members all" on permissions for all using (is_member()) with check (is_member());

create or replace function permissions_guard() returns trigger
language plpgsql set search_path = public as $$
declare me text := auth.jwt() ->> 'email';
begin
  if me is null then return new; end if;  -- service role / SQL editor
  if new.author is distinct from old.author then raise exception 'author is fixed'; end if;
  if me = old.author then
    if new.status is distinct from old.status or new.verdict_note is distinct from old.verdict_note
       or new.decided_at is distinct from old.decided_at then
      raise exception 'only the other person can decide a request';
    end if;
  else
    if new.request is distinct from old.request or new.note is distinct from old.note then
      raise exception 'only the requester can edit a request';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists permissions_guard on permissions;
create trigger permissions_guard before update on permissions for each row execute function permissions_guard();

do $$ begin
  alter publication supabase_realtime add table permissions;
exception when others then null; end $$;


-- ============================================================
--  Web Push (notify edge function)
--  Secrets (vapid_private, vapid_public, vapid_subject, notify_secret)
--  are inserted into app_secrets by hand, never committed:
--    insert into app_secrets(k,v) values ('vapid_private','<PRIVATE KEY>'), ...
-- ============================================================
create table if not exists push_subs (endpoint text primary key, email text not null default (auth.jwt() ->> 'email'), p256dh text, auth text, ua text, created_at timestamptz default now());
alter table push_subs enable row level security;
create table if not exists app_secrets (k text primary key, v text);
alter table app_secrets enable row level security;  -- no policies: service role only
create extension if not exists pg_net with schema extensions;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subs' and policyname='own subs select') then
    create policy "own subs select" on push_subs for select using (is_member() and email = auth.jwt() ->> 'email'); end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subs' and policyname='own subs insert') then
    create policy "own subs insert" on push_subs for insert with check (is_member() and email = auth.jwt() ->> 'email'); end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subs' and policyname='own subs update') then
    create policy "own subs update" on push_subs for update using (is_member() and email = auth.jwt() ->> 'email') with check (is_member() and email = auth.jwt() ->> 'email'); end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='push_subs' and policyname='own subs delete') then
    create policy "own subs delete" on push_subs for delete using (is_member() and email = auth.jwt() ->> 'email'); end if;
end $$;

create or replace function notify_push() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  select v into s from public.app_secrets where k = 'notify_secret';
  if s is null then return null; end if;
  perform net.http_post(url := 'https://knpiimncwcolpuexphbu.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type','application/json','x-notify-secret', s),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP, 'record', to_jsonb(NEW)));
  return null;
exception when others then return null;
end $$;
revoke all on function notify_push() from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname='notify_push_moments') then create trigger notify_push_moments after insert on moments for each row execute function notify_push(); end if;
  if not exists (select 1 from pg_trigger where tgname='notify_push_notes') then create trigger notify_push_notes after insert on notes for each row execute function notify_push(); end if;
  if not exists (select 1 from pg_trigger where tgname='notify_push_perm_ins') then create trigger notify_push_perm_ins after insert on permissions for each row execute function notify_push(); end if;
  if not exists (select 1 from pg_trigger where tgname='notify_push_perm_upd') then create trigger notify_push_perm_upd after update of status on permissions for each row when (old.status is distinct from new.status) execute function notify_push(); end if;
  if not exists (select 1 from pg_trigger where tgname='notify_push_treasures') then create trigger notify_push_treasures after insert on treasures for each row execute function notify_push(); end if;
end $$;
