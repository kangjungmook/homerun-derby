-- 온 사람에 가입한 사람을, 게임에 예전 랭킹전을 더하고, 오늘을 시간별로 준다. 권한은 앞 파일에서 준 그대로다
create or replace function public.derby_admin(p_email text, p_google text, p_days int) returns jsonb
language plpgsql set search_path = '' as $$
declare v_days int := least(greatest(coalesce(p_days, 30), 1), 90); v_today date := (now() at time zone 'Asia/Seoul')::date; v_from timestamptz; v_out jsonb;
begin
  update public.admins set google = coalesce(google, p_google), last_seen = now()
  where email_hash = p_email and p_google <> '' and (google is null or google = p_google);
  if not found then return null; end if;
  v_from := (v_today - v_days + 1)::timestamp at time zone 'Asia/Seoul';

  with link as (select visitor, max(player_id) as pid from (
      select visitor, player_id from public.entry_events union all select visitor, player_id from public.plays) u
      where visitor is not null and player_id is not null group by visitor),
  -- 같은 폰에서 나중에 로그인했으면 로그인 전의 이용도 그 사람으로 센다
  e as materialized (select x.*, (x.entered_at at time zone 'Asia/Seoul')::date as d, coalesce('p' || coalesce(x.player_id, l.pid), 'v' || x.visitor) as who
    from public.entry_events x left join link l on l.visitor = x.visitor),
  -- 게임을 세기 전에 한 랭킹전도 게임이다. 이미 센 판은 같은 사람이 같은 때 시작했으므로 뺀다
  g as materialized (select x.player_id, x.mode, x.started_at, x.finished_at, x.homers, x.best, x.won, (x.started_at at time zone 'Asia/Seoul')::date as d, coalesce('p' || coalesce(x.player_id, l.pid), 'v' || x.visitor) as who
    from public.plays x left join link l on l.visitor = x.visitor
    union all select x.player_id, 'ranked', x.started_at, x.finished_at, x.home_runs, x.best, null, (x.started_at at time zone 'Asia/Seoul')::date, 'p' || x.player_id
    from public.runs x where not exists (select 1 from public.plays y where y.player_id = x.player_id and y.mode = 'ranked' and y.started_at between x.started_at - interval '30 s' and x.started_at + interval '30 s')),
  r as materialized (select x.*, (x.finished_at at time zone 'Asia/Seoul')::date as d from public.runs x where x.finished_at is not null),
  p as materialized (select x.id, x.name, x.google is not null as google, x.created_at, (x.created_at at time zone 'Asia/Seoul')::date as d from public.players x),
  -- 가입한 사람도 그때 온 사람이다
  act as materialized (select who, d, entered_at as at from e where who is not null union all select who, d, started_at from g where who is not null union all select 'p' || id, d, created_at from p),
  seen as materialized (select distinct who, d from act),
  born as (select who, min(d) as d from seen group by who),
  ranks as (select * from public.derby_ranks(public.derby_week(now()))),
  ea as (select player_id, count(*) as entries, max(entered_at) as last from e where player_id is not null group by player_id),
  da as (select who, count(*) as days from seen group by who),
  ga as (select player_id, count(*) as plays, count(finished_at) as finished, max(started_at) as last, sum(homers) as homers, max(best) as best from g where player_id is not null group by player_id),
  gm as (select player_id, jsonb_object_agg(mode, n) as modes from (select player_id, mode, count(*) as n from g where player_id is not null group by 1, 2) m group by player_id),
  ra as (select player_id, count(*) as ranked, max(home_runs) as top, max(best) as best, max(finished_at) as last from r group by player_id),
  dev as (select distinct on (player_id) player_id, platform, browser from e where player_id is not null order by player_id, entered_at desc)
  select jsonb_build_object(
    'now', now(), 'days', v_days,
    'since', jsonb_build_object('entries', (select min(entered_at) from e), 'people', (select min(at) from act), 'plays', (select min(started_at) from g), 'log', (select min(entered_at) from e where visitor is not null)),
    'total', jsonb_build_object('accounts', (select count(*) from p), 'google', (select count(*) from p where google), 'entries', (select count(*) from e),
      'people', (select count(*) from born), 'plays', (select count(*) from g), 'finished', (select count(finished_at) from g), 'ranked', (select count(*) from r)),
    'daily', (select jsonb_agg(jsonb_build_object('d', t.d,
        'entries', coalesce(de.n, 0), 'people', coalesce(ds.n, 0), 'plays', coalesce(dg.n, 0), 'signups', coalesce(dp.n, 0), 'ranked', coalesce(dr.n, 0)) order by t.d)
      from (select v_today - i as d from generate_series(0, greatest(v_days, 7) - 1) i) t
        left join (select d, count(*) as n from e group by d) de on de.d = t.d left join (select d, count(*) as n from seen group by d) ds on ds.d = t.d
        left join (select d, count(*) as n from g group by d) dg on dg.d = t.d left join (select d, count(*) as n from p group by d) dp on dp.d = t.d
        left join (select d, count(*) as n from r group by d) dr on dr.d = t.d),
    'today', (select jsonb_agg(jsonb_build_object('h', h, 'entries', (select count(*) from e where e.d = v_today and extract(hour from e.entered_at at time zone 'Asia/Seoul') = h),
        'people', (select count(distinct who) from act where act.d = v_today and extract(hour from act.at at time zone 'Asia/Seoul') = h),
        'plays', (select count(*) from g where g.d = v_today and extract(hour from g.started_at at time zone 'Asia/Seoul') = h),
        'signups', (select count(*) from p where p.d = v_today and extract(hour from p.created_at at time zone 'Asia/Seoul') = h)) order by h)
      from generate_series(0, extract(hour from now() at time zone 'Asia/Seoul')::int) h),
    'hours', (select jsonb_agg(coalesce(c.n, 0) order by h) from generate_series(0, 23) h
      left join (select extract(hour from entered_at at time zone 'Asia/Seoul')::int as at, count(*) as n from e where entered_at >= v_from group by 1) c on c.at = h),
    'modes', coalesce((select jsonb_agg(m order by (m->>'plays')::int desc) from (
      select jsonb_build_object('mode', mode, 'plays', count(*), 'finished', count(finished_at), 'people', count(distinct who), 'homers', round(avg(homers), 1),
        'won', round(100.0 * count(*) filter (where won) / nullif(count(won), 0)),
        'secs', round((percentile_cont(0.5) within group (order by extract(epoch from finished_at - started_at)) filter (where finished_at > started_at))::numeric)) as m
      from g where started_at >= v_from group by mode) q), '[]'),
    'funnel', (select jsonb_build_object('entered', count(*), 'played', count(x.who), 'finished', count(*) filter (where x.finished > 0),
        'account', count(*) filter (where w.who like 'p%'))
      from (select distinct who from e where visitor is not null and entered_at >= v_from) w
        left join (select who, count(finished_at) as finished from g where who is not null and started_at >= v_from group by who) x on x.who = w.who),
    -- 처음 온 날에서 1일, 7일 뒤에 다시 왔는가. 그날이 다 지난 사람만 센다
    'back', (select jsonb_agg(jsonb_build_object('after', k, 'of', (select count(*) from born where born.d + k < v_today),
        'came', (select count(*) from born where born.d + k < v_today and exists (select 1 from seen where seen.who = born.who and seen.d = born.d + k))) order by k) from (values (1), (3), (7)) b(k)),
    'mix', (select jsonb_object_agg(k, items) from (select k, jsonb_object_agg(v, n) as items from (
        select k, v, count(*) as n from e cross join lateral (values ('method', method), ('device', device), ('platform', platform), ('browser', browser), ('language', language), ('version', version)) c(k, v)
        where entered_at >= v_from group by k, v) c group by k) c),
    'accounts', coalesce((select jsonb_agg(a order by a->>'last' desc) from (
      select jsonb_build_object('id', p.id, 'name', p.name, 'google', p.google, 'created', p.created_at,
        'last', to_char(greatest(p.created_at, ea.last, ga.last, ra.last) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'entries', coalesce(ea.entries, 0), 'days', coalesce(da.days, 0), 'plays', coalesce(ga.plays, 0), 'finished', coalesce(ga.finished, 0), 'homers', coalesce(ga.homers, 0),
        'ranked', coalesce(ra.ranked, 0), 'top', ra.top, 'best', greatest(ga.best, ra.best), 'rank', ranks.rank, 'modes', coalesce(gm.modes, '{}'), 'platform', dev.platform, 'browser', dev.browser) as a
      from p left join ea on ea.player_id = p.id left join da on da.who = 'p' || p.id left join ga on ga.player_id = p.id left join gm on gm.player_id = p.id
        left join ra on ra.player_id = p.id left join ranks on ranks.player_id = p.id left join dev on dev.player_id = p.id
      order by greatest(p.created_at, ea.last, ga.last, ra.last) desc limit 2000) q), '[]')
  ) into v_out;
  return v_out;
end $$;
