-- 비거리 순위. 이번 주 랭킹전에서 가장 멀리 보낸 공(파울 제외) 하나로 사람마다 한 자리를 준다. 능력을 건 판은 섞지 않는다.
-- 이미 저장해 둔 runs.best를 읽기만 한다. 나머지는 앞 파일과 같다
create or replace function public.derby_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name, public.derby_rated(rating, season, public.derby_season(now())) as rp from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  ranks as (select r.rank, r.player_id, jsonb_build_object('rank', r.rank, 'name', r.name, 'pts', r.points, 'hr', r.home_runs, 'best', r.best, 'top', r.most, 'rp', r.rating) as j from public.derby_ranks((select w from now_week)) r),
  tiers as (select row_number() over (order by rating desc, season_runs, id) as rank, id, name, rating from public.players where season = public.derby_season(now()) and season_runs > 0 and not hidden),
  fars as (
    select row_number() over (order by r.best desc, r.finished_at, r.player_id) as rank, r.player_id, p.name, r.best, r.home_runs
    from (
      select distinct on (player_id) player_id, best, home_runs, finished_at from public.runs
      where week = (select w from now_week) and finished_at is not null and skin is null and best > 0
      order by player_id, best desc, finished_at
    ) r join public.players p on p.id = r.player_id and not p.hidden
  )
  select jsonb_build_object(
    'week', (select w from now_week),
    'season', public.derby_season(now()),
    'name', (select name from me),
    'rp', coalesce((select rp from me), 0),
    'runs', (select case when season = public.derby_season(now()) then season_runs else 0 end from public.players where id = (select id from me)),
    'gain', (select gain from public.runs where player_id = (select id from me) and gain is not null order by finished_at desc limit 1),
    'top', coalesce((select jsonb_agg(j order by rank) from ranks where rank <= 50), '[]'),
    'me', (select j from ranks where player_id = (select id from me)),
    'tiers', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', name, 'rp', rating) order by rank) from tiers where rank <= 50), '[]'),
    'seat', (select rank from tiers where id = (select id from me)),
    'fars', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', name, 'far', best, 'hr', home_runs) order by rank) from fars where rank <= 50), '[]'),
    'far', (select jsonb_build_object('rank', rank, 'name', name, 'far', best, 'hr', home_runs) from fars where player_id = (select id from me)),
    'champion', (select jsonb_build_object('rank', 1, 'name', c.name, 'pts', c.points, 'hr', c.home_runs, 'best', c.best, 'top', c.most, 'rp', c.rating) from public.derby_ranks((select w - 7 from now_week)) c where c.rank = 1)
  )
$$;
revoke execute on function public.derby_board(text) from public, anon, authenticated;
grant execute on function public.derby_board(text) to service_role;
