-- 능력 랭킹전. skin이 있으면 배트의 능력을 걸고 친 판이고, 원래 순위표와 섞지 않는다
alter table public.runs add column skin text;

create or replace function public.derby_ranks(p_week date)
returns table (rank bigint, player_id bigint, name text, home_runs int, best double precision, points int, most int)
language sql stable set search_path = '' as $$
  select row_number() over (order by r.points desc nulls last, r.best desc, r.finished_at), r.player_id, p.name, r.home_runs, r.best, coalesce(r.points, 0), r.most
  from (
    select distinct on (player_id) *, max(home_runs) over (partition by player_id) as most from public.runs
    where week = p_week and finished_at is not null and skin is null
    order by player_id, points desc nulls last, best desc, finished_at
  ) r join public.players p on p.id = r.player_id
$$;

-- 한 사람당 가장 좋은 한 판으로 순위를 매기고, kings에는 배트마다 가장 점수가 높은 사람을 담는다
create function public.derby_power_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  mine as (
    select r.*, p.name, max(r.home_runs) over (partition by r.player_id) as most
    from public.runs r join public.players p on p.id = r.player_id
    where r.week = (select w from now_week) and r.finished_at is not null and r.skin is not null
  ),
  ranks as (
    select row_number() over (order by b.points desc, b.best desc, b.finished_at) as rank, b.*
    from (select distinct on (player_id) * from mine order by player_id, points desc, best desc, finished_at) b
  ),
  rows as (select rank, player_id, jsonb_build_object('rank', rank, 'name', name, 'pts', points, 'hr', home_runs, 'best', best, 'top', most, 'skin', skin) as j from ranks),
  kings as (select distinct on (skin) skin, name, points from mine order by skin, points desc, best desc, finished_at)
  select jsonb_build_object(
    'week', (select w from now_week),
    'name', (select name from me),
    'top', coalesce((select jsonb_agg(j order by rank) from rows where rank <= 50), '[]'),
    'me', (select j from rows where player_id = (select id from me)),
    'champion', null,
    'kings', coalesce((select jsonb_agg(jsonb_build_object('skin', skin, 'name', name, 'pts', points)) from kings where points > 0), '[]')
  )
$$;

revoke execute on function public.derby_ranks(date), public.derby_power_board(text) from public, anon, authenticated;
grant execute on function public.derby_ranks(date), public.derby_power_board(text) to service_role;
