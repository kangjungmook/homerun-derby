-- 아깝게 못 넘긴 판은 조금만 내려간다. 예전에는 1점이 모자라도 20이 깎였다. 이제 10부터 30까지 모자란 만큼 깎는다
create or replace function public.derby_step(p_rating int, p_points int, p_runs int) returns int
language sql immutable set search_path = '' as $$
  select greatest(0, p_rating + case
    when p_runs < 5 then case when x >= 1 then greatest(20, round(d)) else least(-10, round(d)) end
    when x >= 1 then least(30, round(20 + 10 * (x - 1))) else -round(10 + 20 * (1 - x)) end)::int
  from (select greatest(p_points, 0)::numeric / public.derby_par(p_rating) as x, (public.derby_seat(greatest(p_points, 0)) - p_rating)::numeric / (p_runs + 2) as d) s
$$;
