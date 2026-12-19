begin;

-- A successful reservation returns a unique, one-based call number for the day.
-- Older deployments can still call rag_allow_generation against the same row.
create function public.rag_reserve_generation(p_max integer)
returns integer language sql security invoker set search_path = '' as $$
  insert into public.rag_gemini_calls as g (local_day, calls)
    select (now() at time zone 'Asia/Ho_Chi_Minh')::date, 1 where p_max > 0
  on conflict (local_day) do update set calls = g.calls + 1 where g.calls < p_max
  returning g.calls;
$$;

revoke all on function public.rag_reserve_generation(integer) from public, anon, authenticated;
grant execute on function public.rag_reserve_generation(integer) to service_role;
notify pgrst, 'reload schema';
commit;
