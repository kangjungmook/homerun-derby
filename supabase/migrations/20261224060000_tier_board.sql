-- 티어 순위표. 주간 순위(가장 잘 친 한 판)와 티어(평소 실력)를 한 줄에 같이 보이면 3등이 4등보다 낮은 배지를 달게 되어, 티어는 티어 포인트 순서로 따로 보인다.
-- 이번 시즌에 친 사람만 싣는다. 나머지는 앞 파일과 같다
create or replace function public.derby_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name, public.derby_rated(rating, season, public.derby_season(now())) as rp from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  ranks as (select r.rank, r.player_id, jsonb_build_object('rank', r.rank, 'name', r.name, 'pts', r.points, 'hr', r.home_runs, 'best', r.best, 'top', r.most, 'rp', r.rating) as j from public.derby_ranks((select w from now_week)) r),
  tiers as (select row_number() over (order by rating desc, season_runs, id) as rank, id, name, rating from public.players where season = public.derby_season(now()) and season_runs > 0 and not hidden)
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
    'champion', (select jsonb_build_object('rank', 1, 'name', c.name, 'pts', c.points, 'hr', c.home_runs, 'best', c.best, 'top', c.most, 'rp', c.rating) from public.derby_ranks((select w - 7 from now_week)) c where c.rank = 1)
  )
$$;
revoke execute on function public.derby_board(text) from public, anon, authenticated;
grant execute on function public.derby_board(text) to service_role;
