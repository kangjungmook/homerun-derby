-- 티어를 포인트로 가린다. 판이 끝날 때마다 지금 자리의 목표 점수와 견줘 비슷한 크기로 오르고 내린다.
-- 그래서 자기 점수의 한가운데에서 멈추고, 많이 치는 것만으로는 오르지 않는다.
-- 티어마다 300포인트(세 칸), 맨 위 영구결번은 2100부터 끝이 없다. 능력 랭킹전은 세지 않는다
alter table public.players add column rating int not null default 0, add column season date, add column season_runs int not null default 0;
-- 개발자 페이지에서 순위표에서 숨긴 사람
alter table public.players add column hidden boolean not null default false;
alter table public.runs add column gain int;

-- 시즌은 한국 시각 매달 1일에 바뀐다. 첫 시즌은 2027년 1월 끝까지다
create function public.derby_season(at timestamptz) returns date
language sql stable set search_path = '' as $$
  select greatest(date_trunc('month', at at time zone 'Asia/Seoul')::date, date '2027-01-01')
$$;

-- 100포인트마다의 목표 점수. src/rank.ts의 TIERS와 같아야 한다 (test/rank.test.ts가 견준다)
create function public.derby_par(p_rating int) returns int
language sql immutable set search_path = '' as $$
  select (array[100,140,180, 220,260,300, 350,400,450, 500,560,620, 700,780,860, 950,1050,1150, 1300,1450,1600, 1800])[least(p_rating, 2100) / 100 + 1]
$$;

-- 새 시즌에는 지나간 시즌마다 한 티어씩 내려서 시작한다
create function public.derby_rated(p_rating int, p_season date, p_now date) returns int
language sql immutable set search_path = '' as $$
  select case when p_season is null then 0 when p_season >= p_now then p_rating else greatest(0, least(p_rating, 2199)
    - 300 * ((extract(year from p_now) - extract(year from p_season)) * 12 + extract(month from p_now) - extract(month from p_season))::int) end
$$;

-- 한 판을 친 뒤의 포인트. 넘기면 20~30 오르고 못 넘기면 20~30 내린다. 시즌의 처음 다섯 판은 제자리를 빨리 찾게 네 배로 센다
create function public.derby_step(p_rating int, p_points int, p_runs int) returns int
language sql immutable set search_path = '' as $$
  select greatest(0, p_rating + case when p_runs < 5 then 4 else 1 end * case when x >= 1 then least(30, round(20 + 10 * (x - 1))) else -round(20 + 10 * (1 - x)) end)::int
  from (select greatest(p_points, 0)::numeric / public.derby_par(p_rating) as x) s
$$;

-- 판이 끝나는 바로 그 순간에 함께 매긴다. 끝난 판은 다시 끝나지 않으므로 두 번 매기지 않는다
create function public.derby_rate() returns trigger
language plpgsql set search_path = '' as $$
declare v_now date := public.derby_season(new.finished_at); v_old int; v_new int; v_runs int;
begin
  select public.derby_rated(rating, season, v_now), case when season = v_now then season_runs else 0 end into v_old, v_runs from public.players where id = new.player_id for update;
  v_new := public.derby_step(v_old, coalesce(new.points, 0), v_runs);
  update public.players set rating = v_new, season = v_now, season_runs = v_runs + 1 where id = new.player_id;
  new.gain := v_new - v_old;
  return new;
end $$;

-- 지금까지 친 판을 친 순서대로 다시 매긴다
do $$
declare r record; v_old int; v_new int; v_runs int;
begin
  for r in select id, player_id, points, finished_at from public.runs where finished_at is not null and skin is null and points is not null order by finished_at, id loop
    select public.derby_rated(rating, season, public.derby_season(r.finished_at)), season_runs into v_old, v_runs from public.players where id = r.player_id;
    v_new := public.derby_step(v_old, r.points, v_runs);
    update public.players set rating = v_new, season_runs = v_runs + 1, season = public.derby_season(r.finished_at) where id = r.player_id;
    update public.runs set gain = v_new - v_old where id = r.id;
  end loop;
end $$;
create trigger rate before update on public.runs
  for each row when (old.finished_at is null and new.finished_at is not null and new.skin is null)
  execute function public.derby_rate();

-- top(한 판에 가장 많이 친 홈런)은 새로고침하지 않은 예전 화면이 쓴다
drop function public.derby_ranks(date);
create function public.derby_ranks(p_week date)
returns table (rank bigint, player_id bigint, name text, home_runs int, best double precision, points int, most int, rating int)
language sql stable set search_path = '' as $$
  select row_number() over (order by r.points desc nulls last, r.best desc, r.finished_at), r.player_id, p.name, r.home_runs, r.best, coalesce(r.points, 0), r.most,
    public.derby_rated(p.rating, p.season, public.derby_season(now()))
  from (
    select distinct on (player_id) *, max(home_runs) over (partition by player_id) as most from public.runs
    where week = p_week and finished_at is not null and skin is null
    order by player_id, points desc nulls last, best desc, finished_at
  ) r join public.players p on p.id = r.player_id and not p.hidden
$$;

create or replace function public.derby_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name, public.derby_rated(rating, season, public.derby_season(now())) as rp from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  ranks as (select r.rank, r.player_id, jsonb_build_object('rank', r.rank, 'name', r.name, 'pts', r.points, 'hr', r.home_runs, 'best', r.best, 'top', r.most, 'rp', r.rating) as j from public.derby_ranks((select w from now_week)) r)
  select jsonb_build_object(
    'week', (select w from now_week),
    'season', public.derby_season(now()),
    'name', (select name from me),
    'rp', coalesce((select rp from me), 0),
    'runs', (select case when season = public.derby_season(now()) then season_runs else 0 end from public.players where id = (select id from me)),
    'gain', (select gain from public.runs where player_id = (select id from me) and gain is not null order by finished_at desc limit 1),
    'top', coalesce((select jsonb_agg(j order by rank) from ranks where rank <= 50), '[]'),
    'me', (select j from ranks where player_id = (select id from me)),
    'champion', (select jsonb_build_object('rank', 1, 'name', c.name, 'pts', c.points, 'hr', c.home_runs, 'best', c.best, 'top', c.most, 'rp', c.rating) from public.derby_ranks((select w - 7 from now_week)) c where c.rank = 1)
  )
$$;

revoke execute on function public.derby_season(timestamptz), public.derby_par(int), public.derby_rated(int, date, date), public.derby_step(int, int, int), public.derby_rate(), public.derby_ranks(date), public.derby_board(text) from public, anon, authenticated;
grant execute on function public.derby_season(timestamptz), public.derby_par(int), public.derby_rated(int, date, date), public.derby_step(int, int, int), public.derby_ranks(date), public.derby_board(text) to service_role;
