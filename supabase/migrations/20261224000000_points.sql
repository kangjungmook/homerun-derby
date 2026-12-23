-- 랭킹전을 점수로 가린다: 홈런 거리와 연속 홈런 점수. 점수는 서버가 스윙으로 다시 계산해 넣는다
alter table public.runs add column points int;

-- 한 사람당 그 주의 점수가 가장 높은 한 판만: 점수, 최고 비거리, 먼저 세운 순.
-- most는 그 주 한 판에 가장 많이 친 홈런이고 단계를 정한다
drop function public.derby_ranks(date);
create function public.derby_ranks(p_week date)
returns table (rank bigint, player_id bigint, name text, home_runs int, best double precision, points int, most int)
language sql stable set search_path = '' as $$
  select row_number() over (order by r.points desc nulls last, r.best desc, r.finished_at), r.player_id, p.name, r.home_runs, r.best, coalesce(r.points, 0), r.most
  from (
    select distinct on (player_id) *, max(home_runs) over (partition by player_id) as most from public.runs
    where week = p_week and finished_at is not null
    order by player_id, points desc nulls last, best desc, finished_at
  ) r join public.players p on p.id = r.player_id
$$;

create or replace function public.derby_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  ranks as (select r.rank, r.player_id, jsonb_build_object('rank', r.rank, 'name', r.name, 'pts', r.points, 'hr', r.home_runs, 'best', r.best, 'top', r.most) as j from public.derby_ranks((select w from now_week)) r)
  select jsonb_build_object(
    'week', (select w from now_week),
    'name', (select name from me),
    'top', coalesce((select jsonb_agg(j order by rank) from ranks where rank <= 50), '[]'),
    'me', (select j from ranks where player_id = (select id from me)),
    'champion', (select jsonb_build_object('rank', 1, 'name', c.name, 'pts', c.points, 'hr', c.home_runs, 'best', c.best, 'top', c.most) from public.derby_ranks((select w - 7 from now_week)) c where c.rank = 1)
  )
$$;

revoke execute on function public.derby_ranks(date), public.derby_board(text) from public, anon, authenticated;
grant execute on function public.derby_ranks(date), public.derby_board(text) to service_role;
