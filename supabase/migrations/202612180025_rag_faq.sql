begin;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = pg_catalog, extensions, public;

create table public.rag_faq_vectors (
  faq_id uuid primary key references public.qa_faqs(id) on delete cascade,
  source_version integer not null,
  model_id text not null,
  content_hash text not null,
  embedding vector(384) not null
);
alter table public.rag_faq_vectors enable row level security;
revoke all on public.rag_faq_vectors from public, anon, authenticated;
grant select, insert, update, delete on public.rag_faq_vectors to service_role;
grant select on public.rag_faq_vectors to authenticated;
-- Visibility and freshness are inherited from the existing FAQ policy.
create policy rag_faq_read on public.rag_faq_vectors for select to authenticated
  using (exists (select 1 from public.qa_faqs f
    where f.id = faq_id and f.version = source_version));

create function public.rag_match_faq(p_embedding vector(384))
returns table (faq_id uuid, source_version integer, similarity double precision)
language sql stable security invoker set search_path = pg_catalog, extensions, public as $$
  select v.faq_id, v.source_version, 1 - (v.embedding <=> p_embedding)
  from public.rag_faq_vectors v
  join public.qa_faqs f on f.id = v.faq_id and f.version = v.source_version
  where v.model_id = 'multilingual-e5-small:faq-v1'
  order by v.embedding <=> p_embedding, f.position, f.id limit 10;
$$;
revoke all on function public.rag_match_faq(vector) from public, anon;
grant execute on function public.rag_match_faq(vector) to authenticated;

create table public.rag_daily_usage (
  user_id uuid not null references public.users(id) on delete cascade,
  local_day date not null,
  requests uuid[] not null check (cardinality(requests) <= 3),
  primary key (user_id, local_day)
);
create table public.rag_gemini_calls (
  local_day date primary key,
  calls integer not null check (calls > 0)
);
alter table public.rag_daily_usage enable row level security;
alter table public.rag_gemini_calls enable row level security;
revoke all on public.rag_daily_usage, public.rag_gemini_calls from public, anon, authenticated;
grant select, insert, update, delete on public.rag_daily_usage, public.rag_gemini_calls to service_role;

-- Concurrent requests for one user serialize on the same daily row.
create function public.rag_reserve(p_user uuid, p_request uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  taken uuid[];
  result text := 'ok';
begin
  if p_request is null then raise exception 'REQUEST_REQUIRED'; end if;
  insert into public.rag_daily_usage as u values (p_user, today, array[p_request])
    on conflict (user_id, local_day) do update set requests = array_append(u.requests, p_request)
    where cardinality(u.requests) < 3 and not (p_request = any(u.requests))
    returning requests into taken;
  if not found then
    select requests into taken from public.rag_daily_usage where user_id=p_user and local_day=today;
    result := case when p_request = any(taken) then 'duplicate' else 'limit' end;
  end if;
  return jsonb_build_object('status', result, 'remaining', 3-cardinality(taken), 'day', today);
end;
$$;

create function public.rag_release(p_user uuid, p_request uuid, p_day date)
returns void language sql security invoker set search_path = '' as $$
  update public.rag_daily_usage set requests=array_remove(requests,p_request)
    where user_id=p_user and local_day=p_day and p_request=any(requests);
$$;

create function public.rag_allow_generation(p_max integer)
returns boolean language sql security invoker set search_path = '' as $$
  with taken as (
    insert into public.rag_gemini_calls as g
      select (now() at time zone 'Asia/Ho_Chi_Minh')::date, 1 where p_max > 0
    on conflict (local_day) do update set calls = g.calls+1 where g.calls < p_max
    returning 1
  ) select exists(select 1 from taken);
$$;
revoke all on function public.rag_reserve(uuid,uuid), public.rag_release(uuid,uuid,date),
  public.rag_allow_generation(integer) from public, anon, authenticated;
grant execute on function public.rag_reserve(uuid,uuid), public.rag_release(uuid,uuid,date),
  public.rag_allow_generation(integer) to service_role;
commit;
notify pgrst, 'reload schema';
