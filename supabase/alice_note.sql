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
