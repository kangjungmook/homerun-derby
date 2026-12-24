-- 남의 프로필 보기, 비공개, 치는 법
alter table public.players add column private boolean not null default false;
alter table public.plays add column way text check (way in ('up', 'aim'));

-- 랭킹전은 스윙이 남아 있어 지난 판의 치는 법도 안다: 조준하고 떼기는 힘(s)이 늘 5400이다. 그 방식이 생긴 뒤의 판만 채운다
update public.plays p set way = r.way from (
  select r.player_id, r.finished_at, case when count(*) filter (where (i->>'s')::int = 5400) * 2 >= count(*) then 'aim' else 'up' end as way
  from public.runs r, jsonb_array_elements(r.inputs::jsonb) i
  where r.finished_at >= '2026-12-23 16:50+00' and jsonb_typeof(i) = 'object' group by r.id) r
where p.mode = 'ranked' and p.player_id = r.player_id and p.finished_at between r.finished_at - interval '20 seconds' and r.finished_at + interval '20 seconds';

create or replace function public.derby_play(p_token text, p_visitor uuid, p_play jsonb) returns void
language sql set search_path = '' as $$
  insert into public.plays as old (id, player_id, visitor, mode, level, finished_at, homers, best, won, ab, hits, way)
  values ((p_play->>'id')::uuid, (select id from public.players where token_hash = p_token), p_visitor, p_play->>'mode', p_play->>'level',
    case when (p_play->>'done')::boolean then now() end, (p_play->>'homers')::int, (p_play->>'best')::double precision, (p_play->>'won')::boolean,
    (p_play->>'ab')::int, (p_play->>'hits')::int, p_play->>'way')
  on conflict (id) do update set finished_at = excluded.finished_at, homers = excluded.homers, best = excluded.best, won = excluded.won, ab = excluded.ab, hits = excluded.hits
  where old.finished_at is null and excluded.finished_at is not null and old.visitor is not distinct from excluded.visitor and old.mode = excluded.mode
$$;

-- 한 사람의 지금까지 기록. 끝까지 한 판만 센다. 경험치는 src/profile.ts가 이 수로 셈한다
create function public.derby_record(p_id bigint) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('games', count(*), 'homers', coalesce(sum(homers), 0), 'paid', coalesce(sum(least(homers, 40)), 0),
    'best', coalesce(max(best), 0), 'most', coalesce(max(homers), 0), 'won', count(*) filter (where won), 'lost', count(*) filter (where not won),
    'ab', coalesce(sum(ab), 0), 'hits', coalesce(sum(hits), 0))
  from public.plays where player_id = p_id and finished_at is not null
$$;
create or replace function public.derby_profile(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  select public.derby_record(id) || jsonb_build_object('private', private) from public.players where token_hash = p_token and p_token <> ''
$$;
-- 순위표에 있는 이름으로 남의 프로필을 본다. 비공개면 그렇다는 것만 알려 준다
create function public.derby_peek(p_name text) returns jsonb
language sql stable set search_path = '' as $$
  select case when private then jsonb_build_object('private', true) else public.derby_record(id) || jsonb_build_object('private', false) end
  from public.players where name = p_name and not hidden
$$;
create function public.derby_private(p_token text, p_on boolean) returns boolean
language sql set search_path = '' as $$
  update public.players set private = p_on where token_hash = p_token and p_token <> '' returning private
$$;
-- 치는 법마다 몇 명이 몇 판을 했고 홈런을 얼마나 쳤나. 사람은 마지막에 쓴 방식으로 한 번만 센다
create function public.derby_ways(p_days int) returns jsonb
language sql stable set search_path = '' as $$
  with p as (select way, mode, homers, finished_at, started_at, coalesce(player_id::text, visitor::text) as who from public.plays
    where way is not null and started_at >= ((now() at time zone 'Asia/Seoul')::date - (p_days - 1)) at time zone 'Asia/Seoul'),
  last as (select distinct on (who) who, way from p where who is not null order by who, started_at desc)
  select jsonb_object_agg(w, jsonb_build_object('plays', (select count(*) from p where way = w), 'people', (select count(*) from last where way = w),
    'homers', (select round(avg(homers), 1) from p where way = w and mode in ('derby', 'ranked') and finished_at is not null)))
  from unnest(array['up', 'aim']) w
$$;
revoke execute on function public.derby_record(bigint), public.derby_peek(text), public.derby_private(text, boolean), public.derby_ways(int) from public, anon, authenticated;
grant execute on function public.derby_record(bigint), public.derby_peek(text), public.derby_private(text, boolean), public.derby_ways(int) to service_role;
