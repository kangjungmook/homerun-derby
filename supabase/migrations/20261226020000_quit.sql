-- 3연전 기권. 기권한 구단은 지고, 첫 경기 전이면 전적 없이 취소한다
alter table public.club_series add column quit_by bigint references public.clubs;

-- 3연전을 끝낸다. 부르는 쪽이 이미 series 줄을 잠갔다
create function public.club_finish(p_series bigint, p_wins int[], p_quit bigint, p_at timestamptz) returns void language plpgsql set search_path = '' as $$
declare s public.club_series; a public.clubs; b public.clubs; k int; r double precision; v_quit jsonb := case when p_quit is null then '{}'::jsonb else '{"quit": true}'::jsonb end;
begin
  update public.club_series set state = 'done', wins = p_wins, quit_by = p_quit, ended_at = p_at where id = p_series and state = 'on' returning * into s;
  if s.id is null then return; end if;
  if s.away is not null then
    perform 1 from public.clubs where id in (s.home, s.away) order by id for update;
    select * into a from public.clubs where id = s.home; select * into b from public.clubs where id = s.away;
    r := case when p_wins[1] > p_wins[2] then 1 when p_wins[1] < p_wins[2] then 0 else 0.5 end;
    k := round(32 * (r - 1 / (1 + power(10::double precision, (b.rating - a.rating) / 400.0))));
    update public.clubs set rating = rating + k, won = won + (p_wins[1] > p_wins[2])::int, lost = lost + (p_wins[1] < p_wins[2])::int, drew = drew + (p_wins[1] = p_wins[2])::int where id = s.home;
    update public.clubs set rating = rating - k, won = won + (p_wins[2] > p_wins[1])::int, lost = lost + (p_wins[2] < p_wins[1])::int, drew = drew + (p_wins[1] = p_wins[2])::int where id = s.away;
    perform public.club_news(s.away, jsonb_build_object('k', 'end', 'them', a.name, 'w', array[p_wins[2], p_wins[1]]) || v_quit);
  end if;
  perform public.club_news(s.home, jsonb_build_object('k', 'end', 'them', coalesce(b.name, '연습 구단'), 'w', p_wins) || v_quit);
end $$;

-- 하던 3연전을 그만둔다. 시작한 경기면 p_club이 지고, 연습이나 시작 전이면 없던 일이 된다
create function public.club_give_up(p_series bigint, p_club bigint) returns void language plpgsql set search_path = '' as $$
declare s public.club_series; v_foe bigint;
begin
  select * into s from public.club_series where id = p_series and state = 'on' and p_club in (home, away) for update;
  if s.id is null then return; end if;
  if s.away is not null and public.club_today() >= s.day then
    perform public.club_finish(s.id, case when s.home = p_club then array[0, 3] else array[3, 0] end, p_club, now());
    return;
  end if;
  update public.club_series set state = 'off', ended_at = now() where id = s.id;
  perform public.club_news(p_club, jsonb_build_object('k', 'off', 'them', coalesce((select name from public.clubs where id = case when s.home = p_club then s.away else s.home end), '연습 구단')));
  v_foe := case when s.home = p_club then s.away else s.home end;
  perform public.club_news(v_foe, jsonb_build_object('k', 'off', 'them', (select name from public.clubs where id = p_club)));
end $$;

-- p_lose: 지는 것을 알고 눌렀는가. 취소하려는 사이 첫 경기가 시작됐으면 다시 묻는다
create function public.club_quit(p_token text, p_id bigint, p_lose boolean) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true); s public.club_series;
begin
  perform public.club_settle(m.club_id);
  select * into s from public.club_series where id = p_id and state = 'on' and m.club_id in (home, away);
  if s.id is null then raise exception '이미 끝난 3연전입니다'; end if;
  if public.club_today() - s.day >= 3 then raise exception '마지막 경기를 집계하고 있습니다'; end if;
  if s.away is not null and public.club_today() >= s.day and not p_lose then raise exception '1차전이 시작됐습니다. 이제 그만두면 기권패가 됩니다'; end if;
  perform public.club_give_up(s.id, m.club_id);
  return public.club_home(p_token);
end $$;

create or replace function public.club_settle(p_club bigint) returns void language plpgsql set search_path = '' as $$
declare s public.club_series; v_new bigint;
begin
  update public.club_series set state = 'off', ended_at = now() where state = 'asked' and asked_at < now() - interval '3 days' and p_club in (home, away);
  for s in select * from public.club_series where state = 'on' and p_club in (home, away)
      and now() >= ((day + 3)::timestamp at time zone 'Asia/Seoul') + interval '10 min' for update loop
    perform public.club_finish(s.id, public.club_wins(s.id), null, (s.day + 3)::timestamp at time zone 'Asia/Seoul');
  end loop;
  if exists (select 1 from public.club_members where club_id = p_club and boss and seen_at < now() - interval '14 days') then
    perform 1 from public.clubs where id = p_club for update;
    select player_id into v_new from public.club_members where club_id = p_club and not boss and seen_at > now() - interval '7 days' order by joined_at limit 1;
    if v_new is not null then
      update public.club_members set boss = false where club_id = p_club and boss;
      update public.club_members set boss = true where player_id = v_new;
      perform public.club_news(p_club, jsonb_build_object('k', 'boss', 'name', (select name from public.players where id = v_new)));
    end if;
  end if;
end $$;

-- 마지막 선수가 나가 구단이 없어지면 하던 3연전은 기권이다. 다 치르고 집계만 남았으면 그 점수대로 끝낸다
create or replace function public.club_vacancy() returns trigger language plpgsql set search_path = '' as $$
declare v_next bigint; s public.club_series;
begin
  perform 1 from public.clubs where id = old.club_id for update;
  select player_id into v_next from public.club_members where club_id = old.club_id order by boss desc, joined_at, player_id limit 1;
  if v_next is null then
    for s in select * from public.club_series where state = 'on' and old.club_id in (home, away) loop
      if public.club_today() - s.day >= 3 then perform public.club_finish(s.id, public.club_wins(s.id), null, now());
      else perform public.club_give_up(s.id, old.club_id); end if;
    end loop;
    update public.clubs set gone_at = now(), name_key = null where id = old.club_id and gone_at is null;
    update public.club_series set state = 'off', ended_at = now() where state = 'asked' and old.club_id in (home, away);
    delete from public.club_asks where club_id = old.club_id;
    delete from public.club_chats where club_id = old.club_id;
  else
    update public.clubs set ping = gen_random_uuid()::text where id = old.club_id;
    if old.boss then
      update public.club_members set boss = true where player_id = v_next;
      perform public.club_news(old.club_id, jsonb_build_object('k', 'boss', 'name', (select name from public.players where id = v_next)));
    end if;
  end if;
  return null;
end $$;

-- 있던 함수에 덧붙인다: 3연전에는 누가 기권했는지, 소식에는 기권이면 v = 1. 그만둔 연습의 홈런은 소식에 올리지 않는다
do $$
declare d text; r record;
begin
  for r in select * from (values
    ('public.club_series_view(bigint,bigint,bigint)', '''over'', s.state = ''on'' and s.g > 3,', '''over'', s.state = ''on'' and s.g > 3, ''quit'', case when s.quit_by = p_club then ''us'' when s.quit_by is not null then ''them'' end,'),
    ('public.club_feed()', 'public.club_brief(s.away), null, s.wins', 'public.club_brief(s.away), case when s.quit_by is null then null else 1 end, s.wins'),
    ('public.club_feed()', 'and b.hr >= 6 and not p.hidden', 'and b.hr >= 6 and not p.hidden and exists (select 1 from public.club_series s where s.id = b.series_id and s.state <> ''off'')')) x(f, was, now) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if position(r.was in d) = 0 then raise exception '넣을 자리를 찾지 못했다: %', r.f; end if;
    execute replace(d, r.was, r.now);
  end loop;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'club\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
