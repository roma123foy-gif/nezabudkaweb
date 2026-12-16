-- НеЗабудка: исправление «я принял таблетки» через Алису после 22:30.
-- Если вы уже выполняли schema.sql — выполните этот файл ОДИН раз в Supabase → SQL Editor.
-- Новая установка: ничего делать не нужно, исправление уже есть в schema.sql.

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
