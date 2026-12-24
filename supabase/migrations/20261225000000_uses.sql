-- 새로 넣은 것을 얼마나 쓰는지 날마다 개수만 센다. 누구인지는 적지 않는다
create table public.uses (d date not null, kind text not null, item text not null, n int not null, primary key (d, kind, item));
alter table public.uses enable row level security;
revoke all on public.uses from public, anon, authenticated;
grant select, insert, update on public.uses to service_role;

create function public.derby_use(p_uses jsonb) returns void
language sql set search_path = '' as $$
  insert into public.uses as u (d, kind, item, n)
  select (now() at time zone 'Asia/Seoul')::date, x->>'kind', x->>'item', (x->>'n')::int from jsonb_array_elements(p_uses) x
  order by 2, 3 -- 여럿이 한꺼번에 와도 같은 순서로 잠근다
  on conflict (d, kind, item) do update set n = u.n + excluded.n
$$;

-- 모드와 난이도마다 시작한 판, 끝낸 판, 이긴 판과 위에서 센 개수. 관리자인지는 부르는 쪽이 먼저 확인한다
create function public.derby_fresh(p_days int) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'modes', coalesce((select jsonb_agg(m) from (
      select mode, level, count(*) as plays, count(finished_at) as finished, count(won) filter (where finished_at is not null) as judged, count(*) filter (where won and finished_at is not null) as won
      from public.plays where started_at >= ((now() at time zone 'Asia/Seoul')::date - (p_days - 1))::timestamp at time zone 'Asia/Seoul' group by mode, level) m), '[]'),
    'uses', coalesce((select jsonb_agg(u) from (
      select kind, item, sum(n) as n from public.uses where d > (now() at time zone 'Asia/Seoul')::date - p_days group by kind, item) u), '[]'))
$$;
revoke execute on function public.derby_use(jsonb), public.derby_fresh(int) from public, anon, authenticated;
grant execute on function public.derby_use(jsonb), public.derby_fresh(int) to service_role;

-- 개발자 화면이 이미 받는 통계에 얹는다. 관리자 서버는 다시 배포하지 않아도 된다
do $$
declare def text := pg_get_functiondef('public.derby_admin_more(int)'::regprocedure); at text := '    ''site'', (select jsonb_build_object(''rev''';
begin
  if position(at in def) = 0 then raise exception '넣을 자리를 찾지 못했다'; end if;
  execute replace(def, at, '    ''fresh'', public.derby_fresh(p_days),' || chr(10) || at);
end $$;
