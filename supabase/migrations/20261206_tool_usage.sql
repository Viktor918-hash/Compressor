-- round 48: анонімна статистика використання інструментів.
-- Лише агреговані лічильники (день, інструмент, подія) — без IP, cookie,
-- ідентифікаторів користувача. Пише лише серверна функція api/track.js
-- (service role); anon/authenticated доступу немає (RLS без політик + revoke).

create table if not exists public.tool_usage (
  day date not null,
  tool text not null,
  event text not null,
  count integer not null default 0,
  primary key (day, tool, event)
);

alter table public.tool_usage enable row level security;

create or replace function public.increment_tool_usage(p_tool text, p_event text)
returns void
language sql
security definer
set search_path to 'public'
as $$
  insert into public.tool_usage (day, tool, event, count)
  values ((now() at time zone 'utc')::date, p_tool, p_event, 1)
  on conflict (day, tool, event) do update set count = public.tool_usage.count + 1;
$$;

revoke all on function public.increment_tool_usage(text, text) from public, anon, authenticated;
grant execute on function public.increment_tool_usage(text, text) to service_role;
