-- НеЗабудка: push-уведомления родственникам и врачам (SOS, пропуски)
-- Supabase → SQL Editor → New query → вставить → Run. Можно запускать повторно.

create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  platform   text,
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
-- политик нет намеренно: таблица доступна только через функции ниже

create or replace function public.save_push_token(t text, p text) returns void
language sql security definer set search_path = public as $$
  insert into public.push_tokens (token, user_id, platform)
  values (t, auth.uid(), p)
  on conflict (token) do update
    set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
$$;

create or replace function public.delete_push_token(t text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = t and user_id = auth.uid();
$$;

-- Настройки: какие сигналы пользователь хочет получать push-уведомлением
create table if not exists public.push_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  sos     boolean not null default true,
  miss    boolean not null default true
);
alter table public.push_prefs enable row level security;

create or replace function public.get_push_prefs()
returns table (sos boolean, miss boolean)
language sql security definer stable set search_path = public as $$
  select coalesce((select p.sos from public.push_prefs p where p.user_id = auth.uid()), true),
         coalesce((select p.miss from public.push_prefs p where p.user_id = auth.uid()), true);
$$;

create or replace function public.set_push_prefs(s boolean, m boolean) returns void
language sql security definer set search_path = public as $$
  insert into public.push_prefs (user_id, sos, miss) values (auth.uid(), s, m)
  on conflict (user_id) do update set sos = excluded.sos, miss = excluded.miss;
$$;

-- Токены тех, кто наблюдает за пациентом и не отключил этот вид сигналов;
-- вызвать может только сам пациент (k = 'sos' или 'miss')
drop function if exists public.push_targets(uuid);
create or replace function public.push_targets(pid uuid, k text)
returns table (token text)
language sql security definer stable set search_path = public as $$
  select t.token
  from public.push_tokens t
  join public.links l on l.viewer_id = t.user_id
  left join public.push_prefs p on p.user_id = t.user_id
  where l.patient_id = pid and auth.uid() = pid
    and ((k = 'sos' and coalesce(p.sos, true)) or (k = 'miss' and coalesce(p.miss, true)));
$$;

revoke all on function public.save_push_token(text, text) from public, anon;
revoke all on function public.delete_push_token(text) from public, anon;
revoke all on function public.push_targets(uuid, text) from public, anon;
revoke all on function public.get_push_prefs() from public, anon;
revoke all on function public.set_push_prefs(boolean, boolean) from public, anon;
grant execute on function public.save_push_token(text, text) to authenticated;
grant execute on function public.delete_push_token(text) to authenticated;
grant execute on function public.push_targets(uuid, text) to authenticated;
grant execute on function public.get_push_prefs() to authenticated;
grant execute on function public.set_push_prefs(boolean, boolean) to authenticated;


-- Push при SOS через Алису: токены тех, кто наблюдает за пациентом этой привязки.
-- Работает только в течение 2 минут после записи SOS-события от Алисы,
-- поэтому по одному alice_id токены вытащить нельзя.
create or replace function public.alice_sos_targets(aid text)
returns table (token text, name text)
language sql security definer stable set search_path = public as $$
  select t.token, coalesce(pr.full_name, 'Пациент')
  from public.alice_pid(aid) as pid(id)
  join public.links l on l.patient_id = pid.id
  join public.push_tokens t on t.user_id = l.viewer_id
  left join public.push_prefs p on p.user_id = t.user_id
  left join public.profiles pr on pr.id = pid.id
  where coalesce(p.sos, true)
    and exists (
      select 1 from public.events e
      where e.patient_id = pid.id and e.kind = 'sos'
        and e.text like 'Позвал на помощь через Алису%'
        and e.ts > now() - interval '2 minutes'
    );
$$;
revoke all on function public.alice_sos_targets(text) from public;
grant execute on function public.alice_sos_targets(text) to anon, authenticated;


-- Отключение push по конкретному пациенту (для родственника или врача)
create table if not exists public.push_mute (
  user_id    uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  primary key (user_id, patient_id)
);
alter table public.push_mute enable row level security;

create or replace function public.get_push_muted() returns setof uuid
language sql security definer stable set search_path = public as $$
  select patient_id from public.push_mute where user_id = auth.uid()
$$;

create or replace function public.set_push_muted(pid uuid, muted boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if muted then
    insert into public.push_mute (user_id, patient_id) values (auth.uid(), pid) on conflict do nothing;
  else
    delete from public.push_mute where user_id = auth.uid() and patient_id = pid;
  end if;
end $$;

revoke all on function public.get_push_muted() from public, anon;
revoke all on function public.set_push_muted(uuid, boolean) from public, anon;
grant execute on function public.get_push_muted() to authenticated;
grant execute on function public.set_push_muted(uuid, boolean) to authenticated;

-- push_targets и alice_sos_targets теперь пропускают отключивших этого пациента
create or replace function public.push_targets(pid uuid, k text)
returns table (token text)
language sql security definer stable set search_path = public as $$
  select t.token
  from public.push_tokens t
  join public.links l on l.viewer_id = t.user_id
  left join public.push_prefs p on p.user_id = t.user_id
  where l.patient_id = pid and auth.uid() = pid
    and ((k = 'sos' and coalesce(p.sos, true)) or (k = 'miss' and coalesce(p.miss, true)))
    and not exists (select 1 from public.push_mute m where m.user_id = t.user_id and m.patient_id = pid);
$$;

create or replace function public.alice_sos_targets(aid text)
returns table (token text, name text)
language sql security definer stable set search_path = public as $$
  select t.token, coalesce(pr.full_name, 'Пациент')
  from public.alice_pid(aid) as pid(id)
  join public.links l on l.patient_id = pid.id
  join public.push_tokens t on t.user_id = l.viewer_id
  left join public.push_prefs p on p.user_id = t.user_id
  left join public.profiles pr on pr.id = pid.id
  where coalesce(p.sos, true)
    and not exists (select 1 from public.push_mute m where m.user_id = t.user_id and m.patient_id = pid.id)
    and exists (
      select 1 from public.events e
      where e.patient_id = pid.id and e.kind = 'sos'
        and e.text like 'Позвал на помощь через Алису%'
        and e.ts > now() - interval '2 minutes'
    );
$$;
