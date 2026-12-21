-- Q's Notebook, version 2. Run once in the SQL Editor of a NEW Supabase project.
-- Create private users in Authentication > Users. Use the anon/publishable key.
-- Soft deletion and record modification times support incremental offline sync.
begin;
create table if not exists public.sources (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  title text not null,
  authors text not null default '',
  year text not null default '',
  publication text not null default '',
  doi_url text not null default '',
  language text not null default '',
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (owner_id,id)
);
create table if not exists public.quotes (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  source_id text not null,
  verbatim_text text not null,
  translation_or_paraphrase text not null default '',
  page_number text not null default '',
  commentary text not null default '',
  topic_tags text[] not null default '{}',
  role_tag text not null default '' check (role_tag in ('','#dinh-nghia','#ung-ho','#phan-bien','#so-lieu','#phuong-phap')),
  status text not null default 'chua-dung' check (status in ('chua-dung','da-dung')),
  related_quote_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  usage_location text not null default '',
  pinned boolean not null default false,
  deleted boolean not null default false,
  primary key (owner_id,id),
  foreign key (owner_id,source_id) references public.sources(owner_id,id)
);
create index if not exists qs_quotes_source_idx on public.quotes(owner_id,source_id);
alter table public.sources enable row level security;
alter table public.quotes enable row level security;
revoke all on public.sources,public.quotes from anon, authenticated;
grant select,insert,update on public.sources,public.quotes to authenticated;
drop policy if exists qs_sources_owner on public.sources;
create policy qs_sources_owner on public.sources for all to authenticated
using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists qs_quotes_owner on public.quotes;
create policy qs_quotes_owner on public.quotes for all to authenticated
using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
-- Prevent a stale simultaneous device from overwriting a newer version.
create or replace function public.qs_keep_newest()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;
drop trigger if exists qs_sources_newest on public.sources;
create trigger qs_sources_newest before update on public.sources
for each row execute function public.qs_keep_newest();
drop trigger if exists qs_quotes_newest on public.quotes;
create trigger qs_quotes_newest before update on public.quotes
for each row execute function public.qs_keep_newest();
commit;
