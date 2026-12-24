-- 배치 판은 얼마나 넘겼는지까지 본다. 100점이나 2,941점이나 똑같이 120포인트가 올라 1등이 대타에 묶이던 것을 고친다.
-- 한 판의 점수가 어느 자리의 목표인지 찾아 그쪽으로 옮긴다. 판이 늘수록 덜 움직여 다섯 판의 평균 자리에 선다
create function public.derby_seat(p_points int) returns int
language sql immutable set search_path = '' as $$
  select case when p_points >= public.derby_par(2100) then 2100 else coalesce((
    select i * 100 + floor(100.0 * (p_points - public.derby_par(i * 100)) / (public.derby_par(i * 100 + 100) - public.derby_par(i * 100)))::int
    from generate_series(0, 20) i where p_points >= public.derby_par(i * 100) order by i desc limit 1), 0) end
$$;

-- 넘기면 오르고 못 넘기면 내리는 것은 배치에서도 같다. 배치에서는 적어도 20은 움직인다
create or replace function public.derby_step(p_rating int, p_points int, p_runs int) returns int
language sql immutable set search_path = '' as $$
  select greatest(0, p_rating + case
    when p_runs < 5 then case when x >= 1 then greatest(20, round(d)) else least(-20, round(d)) end
    when x >= 1 then least(30, round(20 + 10 * (x - 1))) else -round(20 + 10 * (1 - x)) end)::int
  from (select greatest(p_points, 0)::numeric / public.derby_par(p_rating) as x, (public.derby_seat(greatest(p_points, 0)) - p_rating)::numeric / (p_runs + 2) as d) s
$$;

-- 지금까지 친 판을 다시 매긴다. 우리가 고치는 것이므로 지금보다 내려가는 사람은 그대로 둔다
do $$
declare p record; r record; v_old int; v_new int; v_runs int; v_season date; v_gain int; v_last uuid;
begin
  for p in select id, public.derby_rated(rating, season, public.derby_season(now())) as rating from public.players where season is not null for update loop
    v_new := 0; v_runs := 0; v_season := null; v_last := null;
    for r in select id, points, finished_at from public.runs where player_id = p.id and finished_at is not null and skin is null and points is not null order by finished_at, id loop
      v_old := public.derby_rated(v_new, v_season, public.derby_season(r.finished_at));
      if v_season is distinct from public.derby_season(r.finished_at) then v_runs := 0; end if;
      v_season := public.derby_season(r.finished_at);
      v_new := public.derby_step(v_old, r.points, v_runs);
      v_runs := v_runs + 1; v_gain := v_new - v_old; v_last := r.id;
    end loop;
    if v_last is not null and public.derby_rated(v_new, v_season, public.derby_season(now())) > p.rating then
      update public.players set rating = v_new, season = v_season, season_runs = v_runs where id = p.id;
      update public.runs set gain = v_gain where id = v_last;
    end if;
  end loop;
end $$;

revoke execute on function public.derby_seat(int), public.derby_step(int, int, int) from public, anon, authenticated;
grant execute on function public.derby_seat(int), public.derby_step(int, int, int) to service_role;
