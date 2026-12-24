-- 개발자 페이지에서 정하는 운영 값: 공지, 점검, 쉬는 경기, 코인 이벤트. 모양은 src/site.ts가 지킨다
create table public.site (
  id boolean primary key default true check (id),
  rev int not null default 0,
  doc jsonb,
  at timestamptz not null default now()
);
insert into public.site default values;
-- 누가 언제 무엇을 바꿨는지
create table public.site_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who text not null,
  what text[] not null
);
-- 화면을 보며 쓴 시간. 방문자와 날짜마다 한 줄
create table public.stays (
  visitor uuid not null,
  d date not null,
  player_id bigint references public.players on delete set null,
  secs int not null check (secs between 0 and 86400),
  at timestamptz not null default now(),
  primary key (visitor, d)
);
create index stays_player on public.stays (player_id);
alter table public.site enable row level security;
alter table public.site_log enable row level security;
alter table public.stays enable row level security;
revoke all on public.site, public.site_log, public.stays from public, anon, authenticated, service_role;
grant select, update on public.site to service_role;
grant select, insert on public.site_log to service_role;
grant select, insert, update on public.stays to service_role;
grant update on public.entry_events to service_role; -- 탈퇴와 닉네임 합치기가 고친다

create function public.derby_site() returns jsonb
language sql stable set search_path = '' as $$ select jsonb_build_object('rev', rev, 'doc', doc) from public.site $$;

-- 폰이 보낸 초를 그대로 믿지 않는다. 앞에 보낸 때부터 실제로 지난 시간보다 많이 더하지 않는다
create function public.derby_stay(p_token text, p_visitor uuid, p_secs int) returns void
language sql set search_path = '' as $$
  insert into public.stays as s (visitor, d, player_id, secs)
  values (p_visitor, (now() at time zone 'Asia/Seoul')::date, (select id from public.players where token_hash = p_token), least(greatest(p_secs, 0), 300))
  on conflict (visitor, d) do update set player_id = coalesce(excluded.player_id, s.player_id), at = now(),
    secs = least(86400, s.secs + least(excluded.secs, ceil(extract(epoch from now() - s.at))::int))
$$;

create function public.derby_is_admin(p_email text, p_google text) returns boolean
language sql stable set search_path = '' as $$ select exists (select 1 from public.admins where email_hash = p_email and google = p_google and p_google <> '') $$;

-- 저장하는 사이 다른 창에서 먼저 바꿨으면 덮어쓰지 않는다
create function public.derby_site_save(p_email text, p_google text, p_rev int, p_doc jsonb, p_what text[]) returns jsonb
language plpgsql set search_path = '' as $$
declare v_rev int;
begin
  if not public.derby_is_admin(p_email, p_google) then return null; end if;
  update public.site set doc = p_doc, rev = rev + 1, at = now() where rev = p_rev returning rev into v_rev;
  if v_rev is null then return jsonb_build_object('stale', true); end if;
  insert into public.site_log (who, what) values (p_email, p_what);
  return jsonb_build_object('rev', v_rev);
end $$;

-- 순위표에서 숨기거나 다시 보인다. 기록은 지우지 않는다
create function public.derby_hide(p_email text, p_google text, p_player bigint, p_on boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare v_name text;
begin
  if not public.derby_is_admin(p_email, p_google) then return null; end if;
  update public.players set hidden = p_on where id = p_player and hidden <> p_on returning name into v_name;
  if v_name is not null then insert into public.site_log (who, what) values (p_email, array[v_name || case when p_on then ' 순위에서 숨김' else ' 순위에 다시 보임' end]); end if;
  return jsonb_build_object('done', true);
end $$;

-- 개발자 페이지에 더 보일 것: 운영 값과 바꾼 기록, 사람마다 쓴 시간. 관리자인지는 부르는 쪽이 먼저 확인한다
create function public.derby_admin_more(p_days int) returns jsonb
language sql stable set search_path = '' as $$
  with cal as (select (now() at time zone 'Asia/Seoul')::date as today),
  link as (select visitor, max(player_id) as pid from (
      select visitor, player_id from public.entry_events union all select visitor, player_id from public.plays union all select visitor, player_id from public.stays) u
      where visitor is not null and player_id is not null group by visitor),
  -- 끝까지 한 경기의 시간. 켜 둔 채 자리를 비운 판이 섞이지 않게 한 판은 30분까지만 센다
  g as materialized (select coalesce('p' || coalesce(x.player_id, l.pid), 'v' || x.visitor) as who, x.mode, x.started_at, extract(epoch from x.finished_at - x.started_at) as secs
      from public.plays x left join link l on l.visitor = x.visitor where x.finished_at > x.started_at
    union all select 'p' || x.player_id, 'ranked', x.started_at, extract(epoch from x.finished_at - x.started_at) from public.runs x where x.finished_at > x.started_at
      and not exists (select 1 from public.plays y where y.player_id = x.player_id and y.mode = 'ranked' and y.started_at between x.started_at - interval '30 s' and x.started_at + interval '30 s')),
  gd as (select who, (started_at at time zone 'Asia/Seoul')::date as d, sum(least(secs, 1800))::int as play from g where who is not null group by 1, 2),
  sd as (select coalesce('p' || coalesce(x.player_id, l.pid), 'v' || x.visitor) as who, x.d, sum(x.secs)::int as stay from public.stays x left join link l on l.visitor = x.visitor group by 1, 2),
  -- 머문 시간을 세기 전의 날은 경기한 시간만 안다
  day as materialized (select who, d, coalesce(play, 0) as play, coalesce(stay, 0) as stay, greatest(coalesce(play, 0), coalesce(stay, 0)) as secs from gd full join sd using (who, d)),
  -- 보는 기간의 사람마다
  who as (select who, sum(secs)::int as secs from day, cal where d > today - p_days group by who having sum(secs) > 0),
  each as (select who, sum(secs)::int as secs, sum(play)::int as play, sum(secs) filter (where d = today)::int as today, sum(secs) filter (where d > today - 7)::int as week, max(secs) as most, count(*) filter (where secs > 0) as days,
      jsonb_object_agg(d, secs) filter (where d > today - 14) as last from day, cal group by who),
  games as (select who, max(least(secs, 1800))::int as longest, round(percentile_cont(0.5) within group (order by secs))::int as usual from g where who is not null group by who),
  modes as (select who, jsonb_object_agg(mode, secs) as modes from (select who, mode, sum(least(secs, 1800))::int as secs from g where who is not null group by 1, 2) m group by who),
  clock as (select who, jsonb_object_agg(h, n) as hours from (select who, extract(hour from started_at at time zone 'Asia/Seoul')::int as h, count(*) as n from g where who is not null group by 1, 2) c group by who)
  select jsonb_build_object(
    'site', (select jsonb_build_object('rev', rev, 'doc', doc, 'at', at) from public.site),
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'what', what) order by id desc) from (select * from public.site_log order by id desc limit 20) l), '[]'),
    'time', jsonb_build_object(
      'since', (select min(d) from public.stays),
      'people', (select count(*) from who), 'secs', coalesce((select sum(secs) from who), 0),
      'usual', (select round(percentile_cont(0.5) within group (order by secs)) from who),
      'daily', (select jsonb_agg(jsonb_build_object('d', t.d, 'secs', coalesce(x.secs, 0), 'people', coalesce(x.n, 0)) order by t.d) from (select today - i as d from cal, generate_series(0, greatest(p_days, 7) - 1) i) t
        left join (select d, sum(secs) as secs, count(*) filter (where secs > 0) as n from day group by d) x on x.d = t.d),
      'spread', (select jsonb_agg((select count(*) from who where secs >= lo and secs < hi) order by lo) from (values (0, 60), (60, 300), (300, 900), (900, 1800), (1800, 3600), (3600, 2147483647)) b(lo, hi))),
    'who', coalesce((select jsonb_object_agg(p.id, jsonb_build_object('hidden', p.hidden, 'rp', public.derby_rated(p.rating, p.season, public.derby_season(now())), 'secs', coalesce(e.secs, 0), 'play', coalesce(e.play, 0), 'today', coalesce(e.today, 0), 'week', coalesce(e.week, 0),
        'most', coalesce(e.most, 0), 'days', coalesce(e.days, 0), 'last', coalesce(e.last, '{}'), 'longest', o.longest, 'usual', o.usual, 'modes', coalesce(m.modes, '{}'), 'hours', coalesce(c.hours, '{}')))
      from public.players p left join each e on e.who = 'p' || p.id left join games o on o.who = 'p' || p.id left join modes m on m.who = 'p' || p.id left join clock c on c.who = 'p' || p.id), '{}')
  )
$$;

-- 탈퇴한 사람의 시간은 누구 것인지 알 수 없게 남긴다. 나머지는 앞 파일과 같다
create or replace function public.derby_leave(p_token text) returns boolean
language plpgsql set search_path = '' as $$
declare v_player bigint;
begin
  select id into v_player from public.players where token_hash = p_token for update;
  if v_player is null then return false; end if;
  update public.stays set visitor = gen_random_uuid(), player_id = null where player_id = v_player or visitor in (select visitor from public.entry_events where player_id = v_player);
  update public.plays set visitor = null where player_id = v_player or visitor in (select visitor from public.entry_events where player_id = v_player);
  update public.entry_events set visitor = null where player_id = v_player or visitor in (select visitor from public.entry_events where player_id = v_player);
  delete from public.runs where player_id = v_player;
  delete from public.players where id = v_player;
  return true;
end $$;

-- 숨긴 사람은 능력 순위표에서도 뺀다. 나머지는 앞 파일과 같다
create or replace function public.derby_power_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  mine as (
    select r.*, p.name, max(r.home_runs) over (partition by r.player_id) as most
    from public.runs r join public.players p on p.id = r.player_id
    where r.week = (select w from now_week) and r.finished_at is not null and r.skin is not null and not p.hidden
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

revoke execute on function public.derby_site(), public.derby_stay(text, uuid, int), public.derby_is_admin(text, text), public.derby_site_save(text, text, int, jsonb, text[]), public.derby_hide(text, text, bigint, boolean), public.derby_admin_more(int), public.derby_power_board(text) from public, anon, authenticated;
grant execute on function public.derby_site(), public.derby_stay(text, uuid, int), public.derby_is_admin(text, text), public.derby_site_save(text, text, int, jsonb, text[]), public.derby_hide(text, text, bigint, boolean), public.derby_admin_more(int), public.derby_power_board(text) to service_role;
