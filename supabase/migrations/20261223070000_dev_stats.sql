-- 개발자 페이지. 입장과 모든 모드의 경기를 계정에 잇고, 관리자만 통계를 읽는다.

-- visitor: 로그인하지 않은 사람도 한 명으로 세기 위해 폰이 만든 무작위 번호. 누구인지는 알 수 없다
alter table public.entry_events
  add column player_id bigint references public.players on delete set null,
  add column visitor uuid;
create index entry_events_player on public.entry_events (player_id);

create table public.plays (
  id uuid primary key,
  player_id bigint references public.players on delete set null,
  visitor uuid,
  mode text not null check (mode in ('derby', 'rush', 'real', 'save', 'boss', 'ranked', 'duel', 'duel-real')),
  level text not null check (level in ('easy', 'normal', 'hard')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- 아래는 폰이 알려 준 값이다. 통계로만 쓰고 랭킹에는 쓰지 않는다
  homers int check (homers between 0 and 999),
  best double precision check (best between 0 and 300),
  won boolean
);
create index plays_time on public.plays (started_at desc);
create index plays_player on public.plays (player_id);
alter table public.plays enable row level security;
revoke all on public.plays from public, anon, authenticated;
grant select, insert, update, delete on public.plays to service_role;

-- 들어올 수 있는 사람. 이메일은 해시로만 두고, 처음 로그인한 구글 계정 번호에 묶는다. 넣는 일은 SQL로만 한다
create table public.admins (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  google text unique,
  last_seen timestamptz
);
alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated, service_role;
grant select, update on public.admins to service_role;

create function public.derby_entry(p_token text, p_visitor uuid, p_event jsonb) returns void
language sql set search_path = '' as $$
  insert into public.entry_events (player_id, visitor, method, device, browser, platform, version, language)
  values ((select id from public.players where token_hash = p_token), p_visitor, p_event->>'method', p_event->>'device',
    p_event->>'browser', p_event->>'platform', p_event->>'version', p_event->>'language')
$$;

-- 시작할 때 한 번, 끝낼 때 한 번 부른다. 끝난 판은 다시 바꿀 수 없다
create function public.derby_play(p_token text, p_visitor uuid, p_play jsonb) returns void
language sql set search_path = '' as $$
  insert into public.plays as old (id, player_id, visitor, mode, level, finished_at, homers, best, won)
  values ((p_play->>'id')::uuid, (select id from public.players where token_hash = p_token), p_visitor, p_play->>'mode', p_play->>'level',
    case when (p_play->>'done')::boolean then now() end, (p_play->>'homers')::int, (p_play->>'best')::double precision, (p_play->>'won')::boolean)
  on conflict (id) do update set finished_at = excluded.finished_at, homers = excluded.homers, best = excluded.best, won = excluded.won
  where old.finished_at is null and excluded.finished_at is not null and old.visitor is not distinct from excluded.visitor and old.mode = excluded.mode
$$;

-- 닉네임을 합칠 때 이용 기록도 함께 옮긴다
create or replace function public.derby_google(p_google text, p_token text, p_new text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_own public.players; v_me public.players; v_merged boolean := false;
begin
  select * into v_own from public.players where google = p_google for update;
  select * into v_me from public.players where token_hash = p_token for update;
  if v_own.id is null then
    if v_me.id is null or v_me.google is not null then return null; end if;
    v_own := v_me;
  elsif v_me.id is not null and v_me.id <> v_own.id and v_me.google is null then
    -- 로그인하지 않고 치던 기록은 계정으로 옮기고, 남은 닉네임은 다시 쓸 수 있게 푼다
    update public.runs set player_id = v_own.id where player_id = v_me.id;
    update public.plays set player_id = v_own.id where player_id = v_me.id;
    update public.entry_events set player_id = v_own.id where player_id = v_me.id;
    delete from public.players where id = v_me.id;
    v_merged := true;
  end if;
  update public.players set google = p_google, token_hash = p_new where id = v_own.id;
  return jsonb_build_object('name', v_own.name, 'merged', v_merged);
end $$;

-- 탈퇴하면 이용 기록에서 누구인지 알 수 있는 것을 지운다. 이름 없는 횟수만 남는다
create or replace function public.derby_leave(p_token text) returns boolean
language plpgsql set search_path = '' as $$
declare v_player bigint;
begin
  select id into v_player from public.players where token_hash = p_token for update;
  if v_player is null then return false; end if;
  update public.plays set visitor = null where player_id = v_player or visitor in (select visitor from public.entry_events where player_id = v_player);
  update public.entry_events set visitor = null where player_id = v_player or visitor in (select visitor from public.entry_events where player_id = v_player);
  delete from public.runs where player_id = v_player;
  delete from public.players where id = v_player;
  return true;
end $$;

-- 통계 전부. 관리자가 아니면 null. 권한 확인과 읽기를 한 함수에 두어 확인을 빠뜨릴 수 없게 한다
create function public.derby_admin(p_email text, p_google text, p_days int) returns jsonb
language plpgsql set search_path = '' as $$
declare v_days int := least(greatest(coalesce(p_days, 30), 7), 90); v_today date := (now() at time zone 'Asia/Seoul')::date; v_from timestamptz; v_out jsonb;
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
  g as materialized (select x.*, (x.started_at at time zone 'Asia/Seoul')::date as d, coalesce('p' || coalesce(x.player_id, l.pid), 'v' || x.visitor) as who
    from public.plays x left join link l on l.visitor = x.visitor),
  r as materialized (select x.*, (x.finished_at at time zone 'Asia/Seoul')::date as d from public.runs x where x.finished_at is not null),
  p as materialized (select x.id, x.name, x.google is not null as google, x.created_at, (x.created_at at time zone 'Asia/Seoul')::date as d from public.players x),
  seen as materialized (select distinct who, d from (select who, d from e union all select who, d from g) s where who is not null),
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
    'since', jsonb_build_object('entries', (select min(entered_at) from e), 'people', (select min(entered_at) from e where visitor is not null), 'plays', (select min(started_at) from g)),
    'total', jsonb_build_object('accounts', (select count(*) from p), 'google', (select count(*) from p where google), 'entries', (select count(*) from e),
      'people', (select count(*) from born), 'plays', (select count(*) from g), 'finished', (select count(finished_at) from g), 'ranked', (select count(*) from r)),
    'daily', (select jsonb_agg(jsonb_build_object('d', t.d,
        'entries', coalesce(de.n, 0), 'people', coalesce(ds.n, 0), 'plays', coalesce(dg.n, 0), 'signups', coalesce(dp.n, 0), 'ranked', coalesce(dr.n, 0)) order by t.d)
      from (select v_today - i as d from generate_series(0, v_days - 1) i) t
        left join (select d, count(*) as n from e group by d) de on de.d = t.d left join (select d, count(*) as n from seen group by d) ds on ds.d = t.d
        left join (select d, count(*) as n from g group by d) dg on dg.d = t.d left join (select d, count(*) as n from p group by d) dp on dp.d = t.d
        left join (select d, count(*) as n from r group by d) dr on dr.d = t.d),
    'hours', (select jsonb_agg(coalesce(c.n, 0) order by h) from generate_series(0, 23) h
      left join (select extract(hour from entered_at at time zone 'Asia/Seoul')::int as at, count(*) as n from e where entered_at >= v_from group by 1) c on c.at = h),
    'modes', coalesce((select jsonb_agg(m order by (m->>'plays')::int desc) from (
      select jsonb_build_object('mode', mode, 'plays', count(*), 'finished', count(finished_at), 'people', count(distinct who), 'homers', round(avg(homers), 1),
        'won', round(100.0 * count(*) filter (where won) / nullif(count(won), 0)),
        'secs', round((percentile_cont(0.5) within group (order by extract(epoch from finished_at - started_at)) filter (where finished_at > started_at))::numeric)) as m
      from g where started_at >= v_from group by mode) q), '[]'),
    'funnel', (select jsonb_build_object('entered', count(*), 'played', count(x.who), 'finished', count(*) filter (where x.finished > 0),
        'account', count(*) filter (where w.who like 'p%'))
      from (select distinct who from e where who is not null and entered_at >= v_from) w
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

revoke execute on function public.derby_entry(text, uuid, jsonb), public.derby_play(text, uuid, jsonb), public.derby_admin(text, text, int) from public, anon, authenticated;
grant execute on function public.derby_entry(text, uuid, jsonb), public.derby_play(text, uuid, jsonb), public.derby_admin(text, text, int) to service_role;
