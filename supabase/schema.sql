-- НеЗабудка: схема базы данных для Supabase
-- Выполните целиком: Supabase → SQL Editor → New query → вставить → Run

create extension if not exists pgcrypto;

-- ───────────── Таблицы ─────────────

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('patient', 'relative', 'doctor')),
  full_name   text not null,
  birth_year  int,
  condition   text,
  invite_code text unique,
  created_at  timestamptz not null default now()
);

create table public.links (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  viewer_id  uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (patient_id, viewer_id)
);

create table public.medications (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  name       text not null,
  dose       text not null,
  time       text not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  note       text,
  created_on date not null default current_date
);

create table public.intake_logs (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  med_id     uuid not null references public.medications(id) on delete cascade,
  date       date not null,
  status     text not null check (status in ('taken', 'missed')),
  at         timestamptz,
  unique (med_id, date)
);

create table public.measurements (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  type       text not null check (type in ('pressure', 'pulse', 'sugar')),
  sys        int,
  dia        int,
  value      double precision,
  ts         timestamptz not null default now()
);

create table public.visits (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  ts         timestamptz not null,
  doctor     text not null,
  place      text not null default '',
  status     text not null default 'upcoming' check (status in ('upcoming', 'confirmed', 'done')),
  note       text
);

create table public.prescriptions (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  text       text not null,
  comment    text not null default '',
  ts         timestamptz not null default now()
);

create table public.events (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('ok', 'miss', 'sos', 'info')),
  text       text not null,
  ts         timestamptz not null default now()
);

create table public.scenarios (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  phrase     text not null,
  action     text not null check (action in ('meds', 'vitals', 'sos'))
);

create index on public.links (viewer_id);
create index on public.links (patient_id);
create index on public.medications (patient_id);
create index on public.intake_logs (patient_id, date);
create index on public.measurements (patient_id, ts);
create index on public.visits (patient_id, ts);
create index on public.prescriptions (patient_id, ts);
create index on public.events (patient_id, ts desc);
create index on public.scenarios (patient_id);

-- ───────────── Функции ─────────────

-- Доступ: сам пациент или привязанный к нему родственник/врач
create or replace function public.can_access(pid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select auth.uid() = pid
      or exists (select 1 from public.links l where l.patient_id = pid and l.viewer_id = auth.uid());
$$;

-- Код-приглашение: 8 символов без похожих (0/O, 1/I)
create or replace function public.gen_invite_code() returns text
language plpgsql set search_path = public as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where invite_code = code);
  end loop;
  return code;
end $$;

-- Создание профиля при регистрации (данные приходят из метаданных signUp)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(meta->>'role', 'patient');
  code text;
  pid uuid;
begin
  if r not in ('patient', 'relative', 'doctor') then r := 'patient'; end if;
  if r = 'patient' then code := public.gen_invite_code(); end if;

  insert into public.profiles (id, role, full_name, birth_year, condition, invite_code)
  values (
    new.id, r,
    coalesce(nullif(trim(meta->>'full_name'), ''), 'Без имени'),
    case when (meta->>'birth_year') ~ '^[0-9]{4}$' then (meta->>'birth_year')::int end,
    nullif(trim(meta->>'condition'), ''),
    code
  );

  -- Родственник/врач могли ввести код пациента прямо при регистрации
  if r <> 'patient' and coalesce(meta->>'invite_code', '') <> '' then
    select id into pid from public.profiles
     where invite_code = upper(regexp_replace(meta->>'invite_code', '[^A-Za-z0-9]', '', 'g'))
       and role = 'patient';
    if pid is not null then
      insert into public.links (patient_id, viewer_id) values (pid, new.id) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Подключение родственника/врача к пациенту по коду
create or replace function public.link_by_code(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  me text;
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select role into me from public.profiles where id = auth.uid();
  if me is null or me = 'patient' then
    raise exception 'Подключаться по коду могут только родственник или врач';
  end if;
  select id into pid from public.profiles where invite_code = clean and role = 'patient';
  if pid is null then
    raise exception 'Код не найден. Проверьте и попробуйте ещё раз';
  end if;
  insert into public.links (patient_id, viewer_id) values (pid, auth.uid()) on conflict do nothing;
  return pid;
end $$;

-- Новый код (старый перестаёт работать; уже подключённые остаются)
create or replace function public.regenerate_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'patient') then
    raise exception 'Только для пациента';
  end if;
  c := public.gen_invite_code();
  update public.profiles set invite_code = c where id = auth.uid();
  return c;
end $$;

grant execute on function public.link_by_code(text) to authenticated;
grant execute on function public.regenerate_invite_code() to authenticated;

-- ───────────── Защита данных (RLS) ─────────────

alter table public.profiles      enable row level security;
alter table public.links         enable row level security;
alter table public.medications   enable row level security;
alter table public.intake_logs   enable row level security;
alter table public.measurements  enable row level security;
alter table public.visits        enable row level security;
alter table public.prescriptions enable row level security;
alter table public.events        enable row level security;
alter table public.scenarios     enable row level security;

-- Профили: свой, привязанных пациентов и тех, кто наблюдает за мной
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.can_access(id)
  or exists (select 1 from public.links l where l.patient_id = auth.uid() and l.viewer_id = profiles.id)
);
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- менять можно только имя, год рождения и диагноз (роль и код — нельзя)
revoke update on public.profiles from authenticated;
grant update (full_name, birth_year, condition) on public.profiles to authenticated;

-- Связи: видят и могут удалить обе стороны; создаются только через link_by_code
create policy links_select on public.links for select to authenticated
  using (patient_id = auth.uid() or viewer_id = auth.uid());
create policy links_delete on public.links for delete to authenticated
  using (patient_id = auth.uid() or viewer_id = auth.uid());

-- Лекарства, визиты, назначения, события, сценарии: все, у кого есть доступ к пациенту
create policy medications_all   on public.medications   for all to authenticated
  using (public.can_access(patient_id)) with check (public.can_access(patient_id));
create policy visits_all        on public.visits         for all to authenticated
  using (public.can_access(patient_id)) with check (public.can_access(patient_id));
create policy prescriptions_all on public.prescriptions for all to authenticated
  using (public.can_access(patient_id)) with check (public.can_access(patient_id));
create policy events_all        on public.events         for all to authenticated
  using (public.can_access(patient_id)) with check (public.can_access(patient_id));
create policy scenarios_all     on public.scenarios      for all to authenticated
  using (public.can_access(patient_id)) with check (public.can_access(patient_id));

-- Приёмы и измерения: читают все с доступом, пишет только сам пациент
create policy intake_select on public.intake_logs for select to authenticated
  using (public.can_access(patient_id));
create policy intake_write  on public.intake_logs for all to authenticated
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());
create policy meas_select   on public.measurements for select to authenticated
  using (public.can_access(patient_id));
create policy meas_write    on public.measurements for all to authenticated
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());

-- ───────────── Обновления в реальном времени ─────────────
alter publication supabase_realtime add table
  public.medications, public.intake_logs, public.measurements, public.visits,
  public.prescriptions, public.events, public.scenarios, public.links;

-- ───────────── Права доступа к таблицам ─────────────
-- В новых проектах Supabase роли не получают доступ к таблицам автоматически.
-- Какие именно строки видны, решают правила RLS выше.
grant usage on schema public to anon, authenticated;
grant select, insert, delete on all tables in schema public to authenticated;
grant update on
  public.links, public.medications, public.intake_logs, public.measurements,
  public.visits, public.prescriptions, public.events, public.scenarios
to authenticated;
grant update (full_name, birth_year, condition) on public.profiles to authenticated;
grant execute on function public.can_access(uuid) to authenticated;
grant execute on function public.link_by_code(text) to authenticated;
grant execute on function public.regenerate_invite_code() to authenticated;
-- НеЗабудка × Яндекс Алиса: связь навыка с пациентом по коду.
-- Выполните целиком: Supabase → SQL Editor → New query → вставить → Run (можно повторно).

create table if not exists public.alice_codes (
  code       text primary key,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists public.alice_links (
  alice_id   text primary key,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.alice_fails (ts timestamptz not null default now());
create index if not exists alice_links_patient on public.alice_links (patient_id);

alter table public.alice_codes enable row level security;  -- без политик: напрямую недоступна
alter table public.alice_fails enable row level security;
alter table public.alice_links enable row level security;
drop policy if exists alice_links_select on public.alice_links;
drop policy if exists alice_links_delete on public.alice_links;
create policy alice_links_select on public.alice_links for select to authenticated
  using (patient_id = auth.uid());
create policy alice_links_delete on public.alice_links for delete to authenticated
  using (patient_id = auth.uid());
grant select, delete on public.alice_links to authenticated;

-- Вспомогательные (наружу не открыты)
create or replace function public.alice_pid(aid text) returns uuid
language sql security definer stable set search_path = public as $$
  select patient_id from public.alice_links where alice_id = aid
$$;

create or replace function public.alice_tz(tz text) returns text
language plpgsql stable as $$
begin
  perform now() at time zone coalesce(nullif(tz, ''), 'Europe/Moscow');
  return coalesce(nullif(tz, ''), 'Europe/Moscow');
exception when others then
  return 'Europe/Moscow';
end $$;

-- Пациент создаёт 6-значный код (живёт 15 минут)
create or replace function public.alice_create_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'patient') then
    raise exception 'Только для пациента';
  end if;
  delete from public.alice_codes where patient_id = auth.uid() or expires_at < now();
  loop
    c := lpad(floor(random() * 1000000)::int::text, 6, '0');
    exit when not exists (select 1 from public.alice_codes where code = c);
  end loop;
  insert into public.alice_codes (code, patient_id, expires_at)
  values (c, auth.uid(), now() + interval '15 minutes');
  return c;
end $$;

-- Навык: привязать устройство Алисы к пациенту по коду. Возвращает имя или null.
create or replace function public.alice_link(aid text, code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  clean text := regexp_replace(coalesce(code, ''), '[^0-9]', '', 'g');
  pid uuid;
  nm text;
begin
  if length(coalesce(aid, '')) < 5 then return null; end if;
  if (select count(*) from public.alice_fails where ts > now() - interval '10 minutes') > 60 then
    return null; -- защита от подбора кода
  end if;
  select patient_id into pid from public.alice_codes where alice_codes.code = clean and expires_at > now();
  if pid is null then
    insert into public.alice_fails default values;
    delete from public.alice_fails where ts < now() - interval '1 hour';
    return null;
  end if;
  insert into public.alice_links (alice_id, patient_id) values (aid, pid)
    on conflict (alice_id) do update set patient_id = excluded.patient_id, created_at = now();
  delete from public.alice_codes where alice_codes.code = clean;
  insert into public.events (patient_id, kind, text) values (pid, 'info', 'Подключена Алиса');
  select full_name into nm from public.profiles where id = pid;
  return nm;
end $$;

create or replace function public.alice_unlink(aid text) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid := public.alice_pid(aid);
begin
  if pid is null then return; end if;
  delete from public.alice_links where alice_id = aid;
  insert into public.events (patient_id, kind, text) values (pid, 'info', 'Алиса отключена');
end $$;

-- Всё, что нужно навыку для ответа: лекарства на сегодня, визит, последние показатели
create or replace function public.alice_context(aid text, tz text) returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare
  pid uuid := public.alice_pid(aid);
  z text := public.alice_tz(tz);
  today date := (now() at time zone public.alice_tz(tz))::date;
  res jsonb;
begin
  if pid is null then return jsonb_build_object('linked', false); end if;
  select jsonb_build_object(
    'linked', true,
    'name', p.full_name,
    'now', to_char(now() at time zone z, 'HH24:MI'),
    'meds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'dose', m.dose, 'time', m.time, 'note', m.note,
        'taken', exists (select 1 from public.intake_logs l
                          where l.med_id = m.id and l.date = today and l.status = 'taken')
      ) order by m.time)
      from public.medications m where m.patient_id = pid and m.created_on <= today), '[]'::jsonb),
    'visit', (
      select jsonb_build_object('id', v.id, 'ts', v.ts, 'doctor', v.doctor, 'place', v.place, 'status', v.status)
      from public.visits v
      where v.patient_id = pid and v.status in ('upcoming', 'confirmed') and v.ts > now() - interval '1 hour'
      order by v.ts limit 1),
    'pressure', (select jsonb_build_object('sys', sys, 'dia', dia, 'ts', ts) from public.measurements
                  where patient_id = pid and type = 'pressure' order by ts desc limit 1),
    'pulse', (select jsonb_build_object('value', value, 'ts', ts) from public.measurements
               where patient_id = pid and type = 'pulse' order by ts desc limit 1),
    'sugar', (select jsonb_build_object('value', value, 'ts', ts) from public.measurements
               where patient_id = pid and type = 'sugar' order by ts desc limit 1)
  ) into res
  from public.profiles p where p.id = pid;
  return res;
end $$;

-- Запись показателя: kind = pressure | pulse | sugar
create or replace function public.alice_record(aid text, kind text, a numeric, b numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid := public.alice_pid(aid);
begin
  if pid is null then return jsonb_build_object('ok', false, 'error', 'not_linked'); end if;
  if kind = 'pressure' then
    if a is null or b is null or a < 60 or a > 260 or b < 30 or b > 160 or a <= b then
      return jsonb_build_object('ok', false, 'error', 'range');
    end if;
    insert into public.measurements (patient_id, type, sys, dia) values (pid, 'pressure', a::int, b::int);
    insert into public.events (patient_id, kind, text)
      values (pid, 'info', format('Алиса: давление %s/%s', a::int, b::int));
  elsif kind = 'pulse' then
    if a is null or a < 30 or a > 220 then return jsonb_build_object('ok', false, 'error', 'range'); end if;
    insert into public.measurements (patient_id, type, value) values (pid, 'pulse', a::int);
    insert into public.events (patient_id, kind, text) values (pid, 'info', format('Алиса: пульс %s', a::int));
  elsif kind = 'sugar' then
    if a is null or a < 1 or a > 40 then return jsonb_build_object('ok', false, 'error', 'range'); end if;
    insert into public.measurements (patient_id, type, value) values (pid, 'sugar', a);
    insert into public.events (patient_id, kind, text) values (pid, 'info', format('Алиса: сахар %s', a));
  else
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Отметить приём. ids = null → все лекарства, время которых уже пришло (или в ближайшие 90 минут)
create or replace function public.alice_take(aid text, tz text, ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pid uuid := public.alice_pid(aid);
  z text := public.alice_tz(tz);
  nowt timestamp := now() at time zone public.alice_tz(tz);
  today date := nowt::date;
  -- «примерно сейчас» = в ближайшие 90 минут. Если окно переходит за полночь, берём конец суток:
  -- иначе после 22:30 лимит выходил «00:15», и вечерние лекарства не отмечались
  lim text := case when (nowt + interval '90 minutes')::date > nowt::date
                   then '23:59'
                   else to_char(nowt + interval '90 minutes', 'HH24:MI') end;
  m record;
  names text[] := '{}';
begin
  if pid is null then return jsonb_build_object('names', '[]'::jsonb); end if;
  for m in
    select * from public.medications
     where patient_id = pid
       and ((ids is not null and id = any (ids)) or (ids is null and medications."time" <= lim))
       and not exists (select 1 from public.intake_logs l
                        where l.med_id = medications.id and l.date = today and l.status = 'taken')
  loop
    insert into public.intake_logs (patient_id, med_id, date, status, at)
      values (pid, m.id, today, 'taken', now())
      on conflict (med_id, date) do update set status = 'taken', at = now();
    insert into public.events (patient_id, kind, text) values (pid, 'ok', format('Принял: %s (через Алису)', m.name));
    names := names || m.name;
  end loop;
  return jsonb_build_object('names', to_jsonb(names));
end $$;

create or replace function public.alice_sos(aid text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid := public.alice_pid(aid);
begin
  if pid is null then return false; end if;
  insert into public.events (patient_id, kind, text)
    values (pid, 'sos', format('Позвал на помощь через Алису в %s', to_char(now() at time zone 'Europe/Moscow', 'HH24:MI')));
  return true;
end $$;

create or replace function public.alice_confirm_visit(aid text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid := public.alice_pid(aid); vid uuid;
begin
  if pid is null then return false; end if;
  select id into vid from public.visits
   where patient_id = pid and status = 'upcoming' and ts > now() order by ts limit 1;
  if vid is null then return false; end if;
  update public.visits set status = 'confirmed' where id = vid;
  insert into public.events (patient_id, kind, text) values (pid, 'ok', 'Визит к врачу подтверждён (через Алису)');
  return true;
end $$;

-- Права: наружу открыты только нужные функции
revoke execute on function public.alice_pid(text), public.alice_tz(text) from public, anon, authenticated;
revoke execute on function public.alice_create_code() from public, anon;
grant execute on function public.alice_create_code() to authenticated;
revoke execute on function
  public.alice_link(text, text), public.alice_unlink(text), public.alice_context(text, text),
  public.alice_record(text, text, numeric, numeric), public.alice_take(text, text, uuid[]),
  public.alice_sos(text), public.alice_confirm_visit(text)
from public;
grant execute on function
  public.alice_link(text, text), public.alice_unlink(text), public.alice_context(text, text),
  public.alice_record(text, text, numeric, numeric), public.alice_take(text, text, uuid[]),
  public.alice_sos(text), public.alice_confirm_visit(text)
to anon, authenticated;
-- НеЗабудка: лекарства, визиты и упражнения назначает ТОЛЬКО врач.
-- Выполните целиком в Supabase → SQL Editor (можно повторно). Нужен уже выполненный schema.sql.

-- Врач ли текущий пользователь для этого пациента
create or replace function public.is_doctor_of(pid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.links l join public.profiles p on p.id = l.viewer_id
     where l.patient_id = pid and l.viewer_id = auth.uid() and p.role = 'doctor')
$$;
grant execute on function public.is_doctor_of(uuid) to authenticated;

-- Новые таблицы
create table if not exists public.exercise_assignments (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.profiles(id) on delete cascade,
  exercise_id text not null,
  time        text not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  created_on  date not null default current_date,
  unique (patient_id, exercise_id, time)
);
create table if not exists public.exercise_logs (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.profiles(id) on delete cascade,
  exercise_id text not null,
  date        date not null,
  at          timestamptz,
  unique (patient_id, exercise_id, date)
);
create index if not exists exercise_assignments_patient on public.exercise_assignments (patient_id);
create index if not exists exercise_logs_patient on public.exercise_logs (patient_id, date);
alter table public.exercise_assignments enable row level security;
alter table public.exercise_logs enable row level security;
grant select, insert, update, delete on public.exercise_assignments, public.exercise_logs to authenticated;

-- Лекарства
drop policy if exists medications_all on public.medications;
drop policy if exists medications_select on public.medications;
drop policy if exists medications_ins on public.medications;
drop policy if exists medications_upd on public.medications;
drop policy if exists medications_del on public.medications;
create policy medications_select on public.medications for select to authenticated using (public.can_access(patient_id));
create policy medications_ins on public.medications for insert to authenticated with check (public.is_doctor_of(patient_id));
create policy medications_upd on public.medications for update to authenticated
  using (public.is_doctor_of(patient_id)) with check (public.is_doctor_of(patient_id));
create policy medications_del on public.medications for delete to authenticated using (public.is_doctor_of(patient_id));

-- Визиты (пациент может только подтвердить свой визит)
drop policy if exists visits_all on public.visits;
drop policy if exists visits_select on public.visits;
drop policy if exists visits_ins on public.visits;
drop policy if exists visits_upd on public.visits;
drop policy if exists visits_upd_patient on public.visits;
drop policy if exists visits_del on public.visits;
create policy visits_select on public.visits for select to authenticated using (public.can_access(patient_id));
create policy visits_ins on public.visits for insert to authenticated with check (public.is_doctor_of(patient_id));
create policy visits_upd on public.visits for update to authenticated
  using (public.is_doctor_of(patient_id)) with check (public.is_doctor_of(patient_id));
create policy visits_upd_patient on public.visits for update to authenticated
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());
create policy visits_del on public.visits for delete to authenticated using (public.is_doctor_of(patient_id));

-- История назначений
drop policy if exists prescriptions_all on public.prescriptions;
drop policy if exists prescriptions_select on public.prescriptions;
drop policy if exists prescriptions_ins on public.prescriptions;
drop policy if exists prescriptions_del on public.prescriptions;
create policy prescriptions_select on public.prescriptions for select to authenticated using (public.can_access(patient_id));
create policy prescriptions_ins on public.prescriptions for insert to authenticated with check (public.is_doctor_of(patient_id));
create policy prescriptions_del on public.prescriptions for delete to authenticated using (public.is_doctor_of(patient_id));

-- Упражнения: назначает врач, видят все, выполнение отмечает пациент
drop policy if exists exassign_select on public.exercise_assignments;
drop policy if exists exassign_ins on public.exercise_assignments;
drop policy if exists exassign_del on public.exercise_assignments;
create policy exassign_select on public.exercise_assignments for select to authenticated using (public.can_access(patient_id));
create policy exassign_ins on public.exercise_assignments for insert to authenticated with check (public.is_doctor_of(patient_id));
create policy exassign_del on public.exercise_assignments for delete to authenticated using (public.is_doctor_of(patient_id));
drop policy if exists exlogs_select on public.exercise_logs;
drop policy if exists exlogs_write on public.exercise_logs;
create policy exlogs_select on public.exercise_logs for select to authenticated using (public.can_access(patient_id));
create policy exlogs_write on public.exercise_logs for all to authenticated
  using (patient_id = auth.uid()) with check (patient_id = auth.uid());

do $$ begin
  alter publication supabase_realtime add table public.exercise_assignments, public.exercise_logs;
exception when others then null;
end $$;

-- Алиса: упражнения в контексте
create or replace function public.alice_context(aid text, tz text) returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare
  pid uuid := public.alice_pid(aid);
  z text := public.alice_tz(tz);
  today date := (now() at time zone public.alice_tz(tz))::date;
  res jsonb;
begin
  if pid is null then return jsonb_build_object('linked', false); end if;
  select jsonb_build_object(
    'linked', true,
    'name', p.full_name,
    'now', to_char(now() at time zone z, 'HH24:MI'),
    'meds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'dose', m.dose, 'time', m.time, 'note', m.note,
        'taken', exists (select 1 from public.intake_logs l
                          where l.med_id = m.id and l.date = today and l.status = 'taken')
      ) order by m.time)
      from public.medications m where m.patient_id = pid and m.created_on <= today), '[]'::jsonb),
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.exercise_id, 'time', a.time,
        'done', exists (select 1 from public.exercise_logs x
                         where x.patient_id = pid and x.exercise_id = a.exercise_id and x.date = today)
      ) order by a.time)
      from public.exercise_assignments a where a.patient_id = pid), '[]'::jsonb),
    'visit', (
      select jsonb_build_object('id', v.id, 'ts', v.ts, 'doctor', v.doctor, 'place', v.place, 'status', v.status)
      from public.visits v
      where v.patient_id = pid and v.status in ('upcoming', 'confirmed') and v.ts > now() - interval '1 hour'
      order by v.ts limit 1),
    'pressure', (select jsonb_build_object('sys', sys, 'dia', dia, 'ts', ts) from public.measurements
                  where patient_id = pid and type = 'pressure' order by ts desc limit 1),
    'pulse', (select jsonb_build_object('value', value, 'ts', ts) from public.measurements
               where patient_id = pid and type = 'pulse' order by ts desc limit 1),
    'sugar', (select jsonb_build_object('value', value, 'ts', ts) from public.measurements
               where patient_id = pid and type = 'sugar' order by ts desc limit 1)
  ) into res
  from public.profiles p where p.id = pid;
  return res;
end $$;

-- Алиса: отметить упражнение (только назначенное врачом)
create or replace function public.alice_exercise_done(aid text, tz text, ex text, title text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  pid uuid := public.alice_pid(aid);
  today date := (now() at time zone public.alice_tz(tz))::date;
begin
  if pid is null then return false; end if;
  if not exists (select 1 from public.exercise_assignments where patient_id = pid and exercise_id = ex) then
    return false;
  end if;
  insert into public.exercise_logs (patient_id, exercise_id, date, at) values (pid, ex, today, now())
    on conflict (patient_id, exercise_id, date) do update set at = now();
  insert into public.events (patient_id, kind, text)
    values (pid, 'ok', format('Сделал упражнение: %s (через Алису)', left(coalesce(title, ex), 80)));
  return true;
end $$;
revoke execute on function public.alice_exercise_done(text, text, text, text) from public;
grant execute on function public.alice_exercise_done(text, text, text, text) to anon, authenticated;
-- НеЗабудка × Алиса, вторая часть: отмена случайно отмеченного.
-- Выполните в Supabase → SQL Editor (можно повторно).

create or replace function public.alice_undo(aid text, tz text, what text, med uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pid uuid := public.alice_pid(aid);
  today date := (now() at time zone public.alice_tz(tz))::date;
  rid uuid;
  nm text;
  r record;
begin
  if pid is null then return jsonb_build_object('ok', false); end if;

  if what = 'take' then
    select l.id, m.name into rid, nm
      from public.intake_logs l join public.medications m on m.id = l.med_id
     where l.patient_id = pid and l.date = today and l.status = 'taken'
       and (med is null or l.med_id = med)
     order by l.at desc nulls last limit 1;
    if rid is null then return jsonb_build_object('ok', false); end if;
    delete from public.intake_logs where id = rid;
    insert into public.events (patient_id, kind, text) values (pid, 'info', format('Отмена приёма: %s (через Алису)', nm));
    return jsonb_build_object('ok', true, 'name', nm);

  elsif what = 'record' then
    select * into r from public.measurements
     where patient_id = pid and ts > now() - interval '6 hours' order by ts desc limit 1;
    if r.id is null then return jsonb_build_object('ok', false); end if;
    delete from public.measurements where id = r.id;
    nm := case r.type
            when 'pressure' then format('давление %s/%s', r.sys, r.dia)
            when 'pulse' then format('пульс %s', r.value::int)
            else format('сахар %s', r.value) end;
    insert into public.events (patient_id, kind, text) values (pid, 'info', format('Отмена записи: %s (через Алису)', nm));
    return jsonb_build_object('ok', true, 'name', nm);

  elsif what = 'exercise' then
    select id, exercise_id into rid, nm from public.exercise_logs
     where patient_id = pid and date = today order by at desc nulls last limit 1;
    if rid is null then return jsonb_build_object('ok', false); end if;
    delete from public.exercise_logs where id = rid;
    insert into public.events (patient_id, kind, text) values (pid, 'info', 'Отмена упражнения (через Алису)');
    return jsonb_build_object('ok', true, 'name', nm, 'exercise', nm);
  end if;
  return jsonb_build_object('ok', false);
end $$;

revoke execute on function public.alice_undo(text, text, text, uuid) from public;
grant execute on function public.alice_undo(text, text, text, uuid) to anon, authenticated;
-- Алиса: запасное хранение диалога («Записать давление? — Да»), если Яндекс не вернул состояние сессии.
create table if not exists public.alice_state (
  alice_id text primary key,
  state    jsonb not null,
  ts       timestamptz not null default now()
);
alter table public.alice_state enable row level security; -- напрямую недоступна

create or replace function public.alice_state_set(aid text, st jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(aid, '')) < 5 then return; end if;
  if st is null or st = '{}'::jsonb then
    delete from public.alice_state where alice_id = aid;
  else
    insert into public.alice_state (alice_id, state, ts) values (aid, st, now())
      on conflict (alice_id) do update set state = excluded.state, ts = now();
  end if;
end $$;

create or replace function public.alice_state_get(aid text) returns jsonb
language sql security definer stable set search_path = public as $$
  select state from public.alice_state where alice_id = aid and ts > now() - interval '10 minutes'
$$;

revoke execute on function public.alice_state_set(text, jsonb), public.alice_state_get(text) from public;
grant execute on function public.alice_state_set(text, jsonb), public.alice_state_get(text) to anon, authenticated;

-- Жалоба/самочувствие голосом через Алису (для ленты родственника и врача)
create or replace function public.alice_note(aid text, txt text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid := public.alice_pid(aid);
begin
  if pid is null or coalesce(trim(txt), '') = '' then return false; end if;
  insert into public.events (patient_id, kind, text) values (pid, 'info', 'Жалоба: ' || left(trim(txt), 100));
  return true;
end $$;
revoke execute on function public.alice_note(text, text) from public;
grant execute on function public.alice_note(text, text) to anon, authenticated;
