-- One online copy per user. Run once in the Supabase SQL editor (running it again is harmless).

create table if not exists public.backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 1000000),
  updated_at timestamptz not null default now()
);

alter table public.backups enable row level security;
revoke all on public.backups from anon;
grant select, insert, update, delete on public.backups to authenticated;

-- Every user can reach only their own row.
drop policy if exists "own copy" on public.backups;
create policy "own copy" on public.backups
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.touch_backup() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists touch_backup on public.backups;
create trigger touch_backup before update on public.backups
  for each row execute function public.touch_backup();

-- Lets a signed-in user delete their own account; the copy goes with it.
create or replace function public.delete_my_account() returns void
  language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
