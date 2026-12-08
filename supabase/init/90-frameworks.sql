-- Saved Core Framework projects. One row per framework; `preset` is the editor's project JSON.
create table if not exists public.frameworks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  preset jsonb,
  colors text[] not null default '{}', -- a few of its colours, for the library list
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists frameworks_updated_at_idx on public.frameworks (updated_at desc);

create or replace function public.frameworks_touch() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;

drop trigger if exists frameworks_touch on public.frameworks;
create trigger frameworks_touch before update on public.frameworks
  for each row execute function public.frameworks_touch();

-- The app has no sign-in and is only reachable from this computer, so the anonymous
-- API role may read and write frameworks (and nothing else).
alter table public.frameworks enable row level security;
drop policy if exists "local app full access" on public.frameworks;
create policy "local app full access" on public.frameworks
  for all to anon using (true) with check (true);
grant select, insert, update, delete on public.frameworks to anon;

notify pgrst, 'reload schema';
