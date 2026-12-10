-- ============================================================
--  The Jo & Varghese Almanac — database schema
--  Paste this whole file into Supabase → SQL Editor → Run.
--  Before running, replace the two emails in the `members`
--  insert at the bottom with your real login emails.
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
  created_at  timestamptz default now()
);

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

-- ---------- The two of you (EDIT THESE EMAILS) ----------
insert into members (email, name) values
  ('varghese@example.com', 'Varghese'),
  ('jo@example.com',       'Jo')
on conflict (email) do update set name = excluded.name;
