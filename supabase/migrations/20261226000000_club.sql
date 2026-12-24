-- 구단: 최대 5명, 구단 채팅, 하루 한 경기씩 사흘 붙는 3연전, 모두가 보는 전체 소식.
-- 브라우저는 표에 닿지 못한다. 함수 derby-club만 아래 함수들을 부른다. 사람에게 보여 줄 거절은 코드 P0001로 던진다
create table public.clubs (
  id bigint generated always as identity primary key,
  code int not null unique,
  name text not null check (char_length(name) between 2 and 10),
  name_key text unique, -- 없어진 구단은 비워서 이름을 다시 쓸 수 있게 한다
  say text not null default '' check (char_length(say) <= 30),
  shape smallint not null check (shape between 0 and 20),
  mark smallint not null check (mark between 0 and 40),
  color smallint not null check (color between 0 and 20),
  entry text not null check (entry in ('open', 'ask', 'invite')),
  tier smallint not null default 0 check (tier between 0 and 7),
  invite text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), -- 초대 링크의 열쇠
  ping text not null default gen_random_uuid()::text, -- 새 글이 왔다는 신호만 주고받는 방 이름. 나간 사람이 듣지 못하게 바꾼다
  rating int not null default 1000,
  won int not null default 0, lost int not null default 0, drew int not null default 0,
  created_at timestamptz not null default now(),
  gone_at timestamptz
);
create table public.club_members (
  player_id bigint primary key references public.players on delete cascade,
  club_id bigint not null references public.clubs,
  boss boolean not null default false,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index club_members_club on public.club_members (club_id);
create unique index club_members_boss on public.club_members (club_id) where boss;
create table public.club_asks (
  club_id bigint not null references public.clubs, player_id bigint not null references public.players on delete cascade,
  at timestamptz not null default now(), primary key (club_id, player_id)
);
create index club_asks_player on public.club_asks (player_id);
-- 내보낸 사람은 7일 동안 다시 못 들어온다
create table public.club_kicks (
  club_id bigint not null references public.clubs, player_id bigint not null references public.players on delete cascade,
  at timestamptz not null default now(), primary key (club_id, player_id)
);
create index club_kicks_player on public.club_kicks (player_id);
create table public.club_chats (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs,
  player_id bigint references public.players on delete cascade, -- 비어 있으면 저절로 올라온 소식
  text text not null default '' check (char_length(text) <= 100),
  news jsonb,
  at timestamptz not null default now()
);
create index club_chats_club on public.club_chats (club_id, id desc);
create index club_chats_at on public.club_chats (at);
create index club_chats_player on public.club_chats (player_id, id desc) where player_id is not null;
-- 글을 안 보기로 한 사람
create table public.club_blocks (
  player_id bigint not null references public.players on delete cascade, other_id bigint not null references public.players on delete cascade,
  primary key (player_id, other_id)
);
create index club_blocks_other on public.club_blocks (other_id);
create table public.club_series (
  id bigint generated always as identity primary key,
  home bigint not null references public.clubs, away bigint references public.clubs, -- away가 비면 연습 구단
  say text not null default '' check (char_length(say) <= 20),
  state text not null check (state in ('asked', 'on', 'done', 'off')),
  asked_at timestamptz not null default now(),
  day date, seeds bigint[], cpu int[], -- 1차전 날짜, 경기마다 같은 공, 연습 구단의 점수
  wins int[], ended_at timestamptz
);
create index club_series_home on public.club_series (home, state);
create index club_series_away on public.club_series (away, state);
create index club_series_done on public.club_series (ended_at desc) where state = 'done';
create table public.club_bats (
  id uuid primary key default gen_random_uuid(),
  series_id bigint not null references public.club_series, game smallint not null check (game between 1 and 3),
  club_id bigint not null references public.clubs, player_id bigint references public.players on delete set null,
  tries smallint not null default 1, started_at timestamptz not null default now(), finished_at timestamptz,
  hr int, best double precision, inputs jsonb,
  unique (series_id, game, player_id)
);
create index club_bats_player on public.club_bats (player_id);
create index club_bats_club on public.club_bats (club_id);
create table public.club_reports (
  id bigint generated always as identity primary key,
  by_id bigint references public.players on delete set null,
  target_id bigint references public.players on delete cascade,
  club_id bigint references public.clubs, chat_id bigint,
  text text not null default '', reason smallint not null check (reason between 0 and 3),
  at timestamptz not null default now(), done_at timestamptz, did text
);
create index club_reports_open on public.club_reports (at desc) where done_at is null;
create index club_reports_by on public.club_reports (by_id);
create index club_reports_target on public.club_reports (target_id);
create index club_reports_club on public.club_reports (club_id);
create table public.claps (
  key text not null, player_id bigint not null references public.players on delete cascade, at timestamptz not null default now(), primary key (key, player_id)
);
create index claps_player on public.claps (player_id);
alter table public.players add column muted_until timestamptz;

do $$ declare t text; begin
  foreach t in array array['clubs','club_members','club_asks','club_kicks','club_chats','club_blocks','club_series','club_bats','club_reports','claps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

create function public.club_today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Seoul')::date $$;

-- 구단은 구글로 로그인한 사람만 쓴다
create function public.club_player(p_token text) returns public.players
language plpgsql stable set search_path = '' as $$
declare p public.players;
begin
  select * into p from public.players where token_hash = p_token and p_token <> '' and google is not null;
  if p.id is null then raise exception '구글로 로그인하면 구단에 들어갈 수 있습니다'; end if;
  return p;
end $$;
create function public.club_mine(p_token text, p_boss boolean default false) returns public.club_members
language plpgsql stable set search_path = '' as $$
declare m public.club_members;
begin
  select * into m from public.club_members where player_id = (public.club_player(p_token)).id;
  if m.club_id is null then raise exception '지금은 들어가 있는 구단이 없습니다'; end if;
  if p_boss and not m.boss then raise exception '감독만 할 수 있습니다'; end if;
  return m;
end $$;
create function public.club_rp(p public.players) returns int language sql stable set search_path = '' as $$
  select coalesce(public.derby_rated(p.rating, p.season, public.derby_season(now())), 0)
$$;
create function public.club_news(p_club bigint, p_news jsonb) returns void language sql set search_path = '' as $$
  insert into public.club_chats (club_id, news) select p_club, p_news where p_club is not null
$$;
create function public.club_brief(p_club bigint) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('code', code, 'name', name, 'say', say, 'shape', shape, 'mark', mark, 'color', color, 'entry', entry, 'tier', tier,
    'n', (select count(*) from public.club_members m where m.club_id = c.id), 'won', won, 'lost', lost, 'drew', drew, 'rating', rating, 'gone', gone_at is not null)
  from public.clubs c where id = p_club
$$;

-- 선수가 빠지면(나가기, 내보내기, 탈퇴) 감독 자리를 가장 오래된 선수에게 넘기고, 아무도 없으면 구단을 닫는다
create function public.club_vacancy() returns trigger language plpgsql set search_path = '' as $$
declare v_next bigint;
begin
  perform 1 from public.clubs where id = old.club_id for update;
  select player_id into v_next from public.club_members where club_id = old.club_id order by boss desc, joined_at, player_id limit 1;
  if v_next is null then
    update public.clubs set gone_at = now(), name_key = null where id = old.club_id and gone_at is null;
    update public.club_series set state = 'off', ended_at = now() where state in ('asked', 'on') and old.club_id in (home, away);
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
create trigger club_vacancy after delete on public.club_members for each row execute function public.club_vacancy();

-- 그 경기에서 홈런을 많이 친 세 명의 합
create function public.club_score(p_series bigint, p_game int, p_club bigint) returns int language sql stable set search_path = '' as $$
  select case when p_club is null then (select cpu[p_game] from public.club_series where id = p_series)
    else coalesce((select sum(hr) from (select hr from public.club_bats where series_id = p_series and game = p_game and club_id = p_club and finished_at is not null order by hr desc limit 3) x), 0)::int end
$$;
create function public.club_wins(p_series bigint) returns int[] language sql stable set search_path = '' as $$
  select array[count(*) filter (where a > b), count(*) filter (where b > a)]::int[] from (
    select public.club_score(s.id, g, s.home) as a, public.club_score(s.id, g, s.away) as b from public.club_series s, generate_series(1, 3) g where s.id = p_series) x
$$;

-- 끝난 3연전을 마무리하고, 오래된 도전장을 걷고, 14일 동안 안 온 감독의 자리를 넘긴다. 누가 구단을 열 때마다 부른다
create function public.club_settle(p_club bigint) returns void language plpgsql set search_path = '' as $$
declare s public.club_series; w int[]; a public.clubs; b public.clubs; k int; r double precision; v_new bigint;
begin
  update public.club_series set state = 'off', ended_at = now() where state = 'asked' and asked_at < now() - interval '3 days' and p_club in (home, away);
  for s in select * from public.club_series where state = 'on' and p_club in (home, away)
      and now() >= ((day + 3)::timestamp at time zone 'Asia/Seoul') + interval '10 min' for update loop
    w := public.club_wins(s.id);
    update public.club_series set state = 'done', wins = w, ended_at = ((s.day + 3)::timestamp at time zone 'Asia/Seoul') where id = s.id and state = 'on';
    if s.away is not null then
      perform 1 from public.clubs where id in (s.home, s.away) order by id for update;
      select * into a from public.clubs where id = s.home; select * into b from public.clubs where id = s.away;
      r := case when w[1] > w[2] then 1 when w[1] < w[2] then 0 else 0.5 end;
      k := round(32 * (r - 1 / (1 + power(10::double precision, (b.rating - a.rating) / 400.0))));
      update public.clubs set rating = rating + k, won = won + (w[1] > w[2])::int, lost = lost + (w[1] < w[2])::int, drew = drew + (w[1] = w[2])::int where id = s.home;
      update public.clubs set rating = rating - k, won = won + (w[2] > w[1])::int, lost = lost + (w[2] < w[1])::int, drew = drew + (w[1] = w[2])::int where id = s.away;
      perform public.club_news(s.away, jsonb_build_object('k', 'end', 'them', a.name, 'w', array[w[2], w[1]]));
    end if;
    perform public.club_news(s.home, jsonb_build_object('k', 'end', 'them', coalesce(b.name, '연습 구단'), 'w', w));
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

-- 한 구단의 눈으로 본 3연전
create function public.club_series_view(p_series bigint, p_club bigint, p_player bigint) returns jsonb language sql stable set search_path = '' as $$
  with s as (select *, public.club_today() - day + 1 as g, case when home = p_club then away else home end as foe from public.club_series where id = p_series)
  select jsonb_build_object('id', s.id, 'state', s.state, 'practice', s.away is null, 'day', s.day, 'game', case when s.state = 'on' then greatest(0, least(s.g, 3)) else 0 end,
    'left', case when s.state = 'on' then ceil(extract(epoch from ((case when s.g < 1 then s.day else public.club_today() + 1 end)::timestamp at time zone 'Asia/Seoul') - now()))::int end,
    'over', s.state = 'on' and s.g > 3,
    'them', case when s.away is null then null else public.club_brief(s.foe) end,
    'scores', coalesce((select jsonb_agg(jsonb_build_array(public.club_score(s.id, i, p_club), public.club_score(s.id, i, s.foe)) order by i) from generate_series(1, 3) i where s.state = 'done' or i <= s.g), '[]'),
    'bats', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'face', p.face, 'hr', b.hr) order by b.hr desc nulls last, m.joined_at)
      from public.club_members m join public.players p on p.id = m.player_id
      left join public.club_bats b on b.series_id = s.id and b.game = s.g and b.player_id = m.player_id and b.club_id = p_club and b.finished_at is not null where m.club_id = p_club), '[]'),
    'mine', (select jsonb_build_object('tries', tries, 'done', finished_at is not null, 'hr', hr) from public.club_bats where series_id = s.id and game = s.g and player_id = p_player),
    'did', (select coalesce(count(*), 0) from public.club_bats where series_id = s.id and player_id = p_player and club_id = p_club and finished_at is not null),
    'mvp', (select jsonb_build_object('name', p.name, 'face', p.face, 'hr', x.hr) from (select player_id, sum(hr) as hr, max(best) as best from public.club_bats where series_id = s.id and club_id = p_club and finished_at is not null group by player_id) x
      join public.players p on p.id = x.player_id where x.hr > 0 order by x.hr desc, x.best desc limit 1),
    'past', case when s.away is null then null else (select jsonb_build_array(count(*) filter (where (o.home = p_club and wins[1] > wins[2]) or (o.away = p_club and wins[2] > wins[1])), count(*) filter (where (o.home = p_club and wins[1] < wins[2]) or (o.away = p_club and wins[2] < wins[1])))
      from public.club_series o where o.state = 'done' and ((o.home = p_club and o.away = s.foe) or (o.away = p_club and o.home = s.foe))) end)
  from s
$$;

-- 내 구단의 지금 모습. 구단이 없으면 club이 null
create function public.club_home(p_token text) returns jsonb language plpgsql set search_path = '' as $$
declare p public.players := public.club_player(p_token); m public.club_members; c public.clubs; v_on bigint; v_last bigint;
begin
  select * into m from public.club_members where player_id = p.id;
  if m.club_id is null then
    return jsonb_build_object('me', p.name, 'rp', public.club_rp(p), 'club', null, 'asked', coalesce((select jsonb_agg(c2.code) from public.club_asks a join public.clubs c2 on c2.id = a.club_id where a.player_id = p.id), '[]'));
  end if;
  if m.seen_at < now() - interval '30 s' then update public.club_members set seen_at = now() where player_id = p.id; end if;
  perform public.club_settle(m.club_id);
  select * into m from public.club_members where player_id = p.id;
  select * into c from public.clubs where id = m.club_id;
  select id into v_on from public.club_series where state = 'on' and m.club_id in (home, away) order by id desc limit 1;
  select id into v_last from public.club_series where state = 'done' and m.club_id in (home, away) order by ended_at desc, id desc limit 1;
  return jsonb_build_object('me', p.name, 'rp', public.club_rp(p), 'asked', '[]'::jsonb, 'club', public.club_brief(c.id) || jsonb_build_object(
    'boss', m.boss, 'invite', c.invite, 'ping', c.ping,
    'rank', (select count(*) + 1 from public.clubs o where o.gone_at is null and o.won + o.lost + o.drew > 0 and o.rating > c.rating),
    'chat', coalesce((select max(id) from public.club_chats where club_id = c.id), 0),
    'men', (select jsonb_agg(jsonb_build_object('name', q.name, 'face', q.face, 'rp', public.club_rp(q), 'boss', x.boss, 'me', q.id = p.id,
        'ago', case when exists (select 1 from public.stays st where st.player_id = q.id and st.seen > now() - interval '200 s') or x.seen_at > now() - interval '60 s' then 0 else ceil(extract(epoch from now() - x.seen_at))::int end,
        'off', exists (select 1 from public.club_blocks b where b.player_id = p.id and b.other_id = q.id),
        'hr', coalesce((select sum(hr) from public.club_bats b where b.series_id = coalesce(v_on, v_last) and b.player_id = q.id and b.club_id = c.id and b.finished_at is not null), 0)) order by x.boss desc, x.joined_at)
      from public.club_members x join public.players q on q.id = x.player_id where x.club_id = c.id),
    'asks', case when m.boss then coalesce((select jsonb_agg(jsonb_build_object('name', q.name, 'face', q.face, 'rp', public.club_rp(q)) order by a.at) from public.club_asks a join public.players q on q.id = a.player_id where a.club_id = c.id), '[]') else '[]' end,
    'calls', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'say', s.say, 'club', public.club_brief(s.home)) order by s.id) from public.club_series s where s.away = c.id and s.state = 'asked'), '[]'),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'club', public.club_brief(s.away)) order by s.id) from public.club_series s where s.home = c.id and s.state = 'asked'), '[]'),
    'series', public.club_series_view(v_on, c.id, p.id), 'last', public.club_series_view(v_last, c.id, p.id)));
end $$;

-- 선수를 모집하는 구단. 찾는 말이 있으면 이름이나 번호로 찾는다
create function public.club_list(p_token text, p_q text) returns jsonb language sql stable set search_path = '' as $$
  with me as (select p.id, public.club_rp(p) / 300 as tier from public.players p where token_hash = p_token and p_token <> ''),
  c as (select c.*, (select count(*) from public.club_members m where m.club_id = c.id) as n, (select max(seen_at) from public.club_members m where m.club_id = c.id) as seen,
      (select count(distinct b.player_id) from public.club_bats b where b.club_id = c.id and b.finished_at >= public.club_today()::timestamp at time zone 'Asia/Seoul') as today
    from public.clubs c where gone_at is null)
  select coalesce(jsonb_agg(public.club_brief(id) || jsonb_build_object('today', today, 'ago', ceil(extract(epoch from now() - seen))::int) order by o), '[]') from (
    select c.*, row_number() over (order by case when p_q <> '' then 0 when c.tier <= coalesce((select tier from me), 0) then 0 else 1 end, (seen > now() - interval '2 days') desc, random()) as o
    from c where case when p_q <> '' then position(p_q in name_key) > 0 or code::text = p_q
      else entry <> 'invite' and n < 5 and seen > now() - interval '14 days' and not exists (select 1 from public.club_kicks k where k.club_id = c.id and k.player_id = (select id from me) and k.at > now() - interval '7 days') end
    order by o limit 20) x
$$;
create function public.club_look(p_code int, p_key text) returns jsonb language sql stable set search_path = '' as $$
  select public.club_brief(c.id) || jsonb_build_object('key', p_key <> '' and c.invite = p_key,
    'men', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'face', p.face, 'rp', public.club_rp(p), 'boss', m.boss) order by m.boss desc, m.joined_at) from public.club_members m join public.players p on p.id = m.player_id where m.club_id = c.id), '[]'))
  from public.clubs c where c.code = p_code and c.gone_at is null
$$;

create function public.club_make(p_token text, p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare v public.players := public.club_player(p_token); v_id bigint; v_code int;
begin
  perform 1 from public.players where id = v.id for update;
  if exists (select 1 from public.club_members where player_id = v.id) then raise exception '이미 구단에 들어가 있습니다'; end if;
  loop
    v_code := 1000 + floor(random() * 99000)::int;
    exit when not exists (select 1 from public.clubs where code = v_code);
  end loop;
  begin
    insert into public.clubs (code, name, name_key, say, shape, mark, color, entry, tier)
    values (v_code, p->>'name', p->>'key', p->>'say', (p->>'shape')::int, (p->>'mark')::int, (p->>'color')::int, p->>'entry', (p->>'tier')::int) returning id into v_id;
  exception when unique_violation then raise exception '이미 다른 구단이 쓰는 이름입니다'; end;
  insert into public.club_members (player_id, club_id, boss) values (v.id, v_id, true);
  delete from public.club_asks where player_id = v.id;
  perform public.club_news(v_id, jsonb_build_object('k', 'new', 'name', v.name));
  return public.club_home(p_token);
end $$;
-- 이름은 한 번 정하면 못 바꾼다
create function public.club_edit(p_token text, p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true);
begin
  update public.clubs set say = p->>'say', shape = (p->>'shape')::int, mark = (p->>'mark')::int, color = (p->>'color')::int, entry = p->>'entry', tier = (p->>'tier')::int where id = m.club_id;
  return public.club_home(p_token);
end $$;

create function public.club_enter(p_club bigint, p_player bigint) returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.clubs where id = p_club and gone_at is null for update;
  if not found then raise exception '없어진 구단입니다'; end if;
  if (select count(*) from public.club_members where club_id = p_club) >= 5 then raise exception '자리가 다 찼습니다'; end if;
  begin insert into public.club_members (player_id, club_id) values (p_player, p_club);
  exception when unique_violation then raise exception '이미 구단에 들어가 있습니다'; end;
  delete from public.club_asks where player_id = p_player;
  delete from public.club_kicks where player_id = p_player and club_id = p_club;
  perform public.club_news(p_club, jsonb_build_object('k', 'in', 'name', (select name from public.players where id = p_player)));
end $$;
create function public.club_join(p_token text, p_code int, p_key text) returns jsonb language plpgsql set search_path = '' as $$
declare v public.players := public.club_player(p_token); c public.clubs; v_key boolean;
begin
  select * into c from public.clubs where code = p_code and gone_at is null;
  if c.id is null then raise exception '없어진 구단입니다'; end if;
  v_key := p_key <> '' and c.invite = p_key;
  if exists (select 1 from public.club_members where player_id = v.id) then raise exception '지금 구단에서 나온 뒤에 들어갈 수 있습니다'; end if;
  if exists (select 1 from public.club_kicks where club_id = c.id and player_id = v.id and at > now() - interval '7 days') then raise exception '이 구단에는 아직 들어갈 수 없습니다'; end if;
  if not v_key then
    if c.entry = 'invite' then raise exception '초대 링크로만 들어갈 수 있는 구단입니다'; end if;
    if public.club_rp(v) / 300 < c.tier then raise exception '이 구단이 정한 티어보다 낮습니다'; end if;
    if c.entry = 'ask' then
      if (select count(*) from public.club_asks where player_id = v.id) >= 5 then raise exception '가입 신청은 다섯 곳까지 할 수 있습니다'; end if;
      insert into public.club_asks (club_id, player_id) values (c.id, v.id) on conflict do nothing;
      return public.club_home(p_token);
    end if;
  end if;
  perform public.club_enter(c.id, v.id);
  return public.club_home(p_token);
end $$;
create function public.club_answer(p_token text, p_name text, p_ok boolean) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true); v_id bigint;
begin
  delete from public.club_asks a using public.players p where a.club_id = m.club_id and a.player_id = p.id and p.name = p_name returning p.id into v_id;
  if v_id is null then raise exception '신청을 거둔 사람입니다'; end if;
  if p_ok then perform public.club_enter(m.club_id, v_id); end if;
  return public.club_home(p_token);
end $$;
create function public.club_drop_ask(p_token text, p_code int) returns jsonb language plpgsql set search_path = '' as $$
declare v public.players := public.club_player(p_token);
begin
  delete from public.club_asks where player_id = v.id and club_id = (select id from public.clubs where code = p_code);
  return public.club_home(p_token);
end $$;
create function public.club_leave(p_token text) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token);
begin
  delete from public.club_members where player_id = m.player_id;
  if exists (select 1 from public.club_members where club_id = m.club_id) then
    perform public.club_news(m.club_id, jsonb_build_object('k', 'out', 'name', (select name from public.players where id = m.player_id)));
  end if;
  return public.club_home(p_token);
end $$;
create function public.club_kick(p_token text, p_name text) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true); v_id bigint;
begin
  select p.id into v_id from public.club_members x join public.players p on p.id = x.player_id where x.club_id = m.club_id and p.name = p_name and not x.boss;
  if v_id is null then raise exception '우리 구단에 없는 선수입니다'; end if;
  delete from public.club_members where player_id = v_id;
  insert into public.club_kicks (club_id, player_id) values (m.club_id, v_id) on conflict (club_id, player_id) do update set at = now();
  update public.clubs set invite = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) where id = m.club_id;
  perform public.club_news(m.club_id, jsonb_build_object('k', 'out', 'name', p_name));
  return public.club_home(p_token);
end $$;
create function public.club_boss(p_token text, p_name text) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true); v_id bigint;
begin
  perform 1 from public.clubs where id = m.club_id for update;
  select p.id into v_id from public.club_members x join public.players p on p.id = x.player_id where x.club_id = m.club_id and p.name = p_name and not x.boss;
  if v_id is null then raise exception '우리 구단에 없는 선수입니다'; end if;
  update public.club_members set boss = false where player_id = m.player_id;
  update public.club_members set boss = true where player_id = v_id;
  perform public.club_news(m.club_id, jsonb_build_object('k', 'boss', 'name', p_name));
  return public.club_home(p_token);
end $$;

-- 채팅. 안 보기로 한 사람의 글은 오지 않는다. after 뒤의 글만 준다
create function public.club_chat(p_token text, p_after bigint) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token);
begin
  if m.seen_at < now() - interval '30 s' then update public.club_members set seen_at = now() where player_id = m.player_id; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'text', x.text, 'news', x.news, 'at', x.at, 'name', p.name, 'face', p.face, 'me', x.player_id = m.player_id, 'boss', b.boss) order by x.id), '[]')
    from (select * from public.club_chats c where club_id = m.club_id and id > p_after and at >= m.joined_at - interval '1 day' and at > now() - interval '30 days'
      and not exists (select 1 from public.club_blocks o where o.player_id = m.player_id and o.other_id = c.player_id) order by id desc limit 60) x
    left join public.players p on p.id = x.player_id left join public.club_members b on b.player_id = x.player_id and b.club_id = m.club_id);
end $$;
create function public.club_say(p_token text, p_text text) returns bigint language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token); v_until timestamptz; v_id bigint;
begin
  select muted_until into v_until from public.players where id = m.player_id for update;
  if v_until > now() then raise exception '신고가 확인되어 %까지 채팅을 할 수 없습니다', to_char(v_until at time zone 'Asia/Seoul', 'FMMM"월" FMDD"일"'); end if;
  if (select count(*) from public.club_chats where player_id = m.player_id and at > now() - interval '10 s') >= 5
    or (select count(*) from public.club_chats where player_id = m.player_id and at > now() - interval '1 min') >= 15 then raise exception '조금 천천히 보내 주세요'; end if;
  if (select count(*) from (select text from public.club_chats where player_id = m.player_id and at > now() - interval '1 min' order by id desc limit 2) x where text = p_text) = 2 then raise exception '같은 말을 계속 보낼 수 없습니다'; end if;
  insert into public.club_chats (club_id, player_id, text) values (m.club_id, m.player_id, p_text) returning id into v_id;
  delete from public.club_chats where at < now() - interval '30 days';
  return v_id;
end $$;
create function public.club_hide(p_token text, p_name text, p_on boolean) returns jsonb language plpgsql set search_path = '' as $$
declare v public.players := public.club_player(p_token); v_id bigint;
begin
  select id into v_id from public.players where name = p_name and id <> v.id;
  if v_id is null then raise exception '없는 선수입니다'; end if;
  if p_on then insert into public.club_blocks values (v.id, v_id) on conflict do nothing;
  else delete from public.club_blocks where player_id = v.id and other_id = v_id; end if;
  return public.club_home(p_token);
end $$;
-- 신고. 글을 신고하면 그때의 글을 함께 남긴다. 다른 구단의 채팅은 신고할 수도 볼 수도 없다
create function public.club_report(p_token text, p_chat bigint, p_name text, p_code int, p_reason int) returns void language plpgsql set search_path = '' as $$
declare v public.players := public.club_player(p_token); v_target bigint; v_club bigint; v_text text := '';
begin
  if (select count(*) from public.club_reports where by_id = v.id and at > now() - interval '1 day') >= 20 then raise exception '오늘은 더 신고할 수 없습니다'; end if;
  if p_chat is not null then
    select c.player_id, c.club_id, c.text into v_target, v_club, v_text from public.club_chats c join public.club_members m on m.club_id = c.club_id and m.player_id = v.id where c.id = p_chat and c.player_id is not null;
  elsif p_name is not null then
    select p.id, m.club_id, p.name into v_target, v_club, v_text from public.players p left join public.club_members m on m.player_id = p.id where p.name = p_name;
  else
    select c.id, c.name || ' / ' || c.say into v_club, v_text from public.clubs c where c.code = p_code and c.gone_at is null;
  end if;
  if (v_target is null and v_club is null) or v_target = v.id then raise exception '신고할 수 없습니다'; end if;
  if exists (select 1 from public.club_reports where by_id = v.id and done_at is null and target_id is not distinct from v_target and chat_id is not distinct from p_chat and club_id is not distinct from v_club) then return; end if;
  insert into public.club_reports (by_id, target_id, club_id, chat_id, text, reason) values (v.id, v_target, v_club, p_chat, v_text, p_reason);
end $$;

-- 도전장을 보낼 구단. 선수가 있고 최근에 켠 구단만. 붙은 적이 있으면 통산 전적을 함께 준다
create function public.club_foes(p_token text, p_q text) returns jsonb language plpgsql stable set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token);
begin
  return (select coalesce(jsonb_agg(public.club_brief(id) || jsonb_build_object('past', past, 'busy', busy) order by busy, gap, id), '[]') from (
    select c.id, abs(c.rating - (select rating from public.clubs where id = m.club_id)) as gap,
      exists (select 1 from public.club_series s where s.state = 'on' and s.away is not null and c.id in (s.home, s.away)) as busy,
      (select jsonb_build_array(count(*) filter (where (o.home = m.club_id and wins[1] > wins[2]) or (o.away = m.club_id and wins[2] > wins[1])), count(*) filter (where (o.home = m.club_id and wins[1] < wins[2]) or (o.away = m.club_id and wins[2] < wins[1])))
        from public.club_series o where o.state = 'done' and ((o.home = m.club_id and o.away = c.id) or (o.away = m.club_id and o.home = c.id))) as past
    from public.clubs c where c.gone_at is null and c.id <> m.club_id
      and case when p_q <> '' then position(p_q in c.name_key) > 0 or c.code::text = p_q else exists (select 1 from public.club_members x where x.club_id = c.id and x.seen_at > now() - interval '3 days') end
    order by busy, gap, random() limit 20) x);
end $$;
create function public.club_call(p_token text, p_code int, p_say text) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true); v_foe bigint;
begin
  select id into v_foe from public.clubs where code = p_code and gone_at is null and id <> m.club_id;
  if v_foe is null then raise exception '없어진 구단입니다'; end if;
  perform 1 from public.clubs where id in (m.club_id, v_foe) order by id for update;
  perform public.club_settle(m.club_id);
  if exists (select 1 from public.club_series where state = 'on' and away is not null and m.club_id in (home, away)) then raise exception '지금 하는 3연전이 끝나면 보낼 수 있습니다'; end if;
  if exists (select 1 from public.club_series where state = 'asked' and ((home = m.club_id and away = v_foe) or (home = v_foe and away = m.club_id))) then raise exception '이미 도전장이 오간 구단입니다'; end if;
  if (select count(*) from public.club_series where state = 'asked' and home = m.club_id) >= 3 then raise exception '도전장은 세 곳까지 보낼 수 있습니다'; end if;
  insert into public.club_series (home, away, say, state) values (m.club_id, v_foe, p_say, 'asked');
  perform public.club_news(v_foe, jsonb_build_object('k', 'call', 'them', (select name from public.clubs where id = m.club_id)));
  return public.club_home(p_token);
end $$;
-- 받아들이면 다음 날부터 사흘 동안 붙는다. 하던 연습 경기는 그만둔다
create function public.club_reply(p_token text, p_id bigint, p_ok boolean, p_seeds bigint[]) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token, true); s public.club_series;
begin
  select * into s from public.club_series where id = p_id and state = 'asked' and m.club_id in (home, away);
  if s.id is null then raise exception '거둔 도전장입니다'; end if;
  perform 1 from public.clubs where id in (s.home, s.away) order by id for update;
  if not exists (select 1 from public.club_series where id = p_id and state = 'asked') then raise exception '거둔 도전장입니다'; end if;
  if not p_ok or s.home = m.club_id then
    update public.club_series set state = 'off', ended_at = now() where id = p_id;
    return public.club_home(p_token);
  end if;
  perform public.club_settle(s.home); perform public.club_settle(s.away);
  if exists (select 1 from public.club_series where state = 'on' and away is not null and (home in (s.home, s.away) or away in (s.home, s.away))) then raise exception '두 구단 중 한 곳이 다른 3연전을 하고 있습니다'; end if;
  update public.club_series set state = 'off', ended_at = now() where (state = 'on' and away is null and home in (s.home, s.away))
    or (state = 'asked' and id <> p_id and (home in (s.home, s.away) or away in (s.home, s.away)));
  update public.club_series set state = 'on', day = public.club_today() + 1, seeds = p_seeds where id = p_id;
  perform public.club_news(s.home, jsonb_build_object('k', 'on', 'them', (select name from public.clubs where id = s.away)));
  perform public.club_news(s.away, jsonb_build_object('k', 'on', 'them', (select name from public.clubs where id = s.home)));
  return public.club_home(p_token);
end $$;
-- 연습 구단과는 바로 오늘부터 붙는다. 전적과 순위에 남지 않는다
create function public.club_practice(p_token text, p_seeds bigint[]) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token); n int;
begin
  perform 1 from public.clubs where id = m.club_id for update;
  perform public.club_settle(m.club_id);
  if exists (select 1 from public.club_series where state = 'on' and m.club_id in (home, away)) then raise exception '지금 하는 3연전이 끝나면 할 수 있습니다'; end if;
  n := least(3, (select count(*) from public.club_members where club_id = m.club_id));
  insert into public.club_series (home, state, day, seeds, cpu) values (m.club_id, 'on', public.club_today(), p_seeds, array(select n * 2 + floor(random() * (n * 2 + 1))::int from generate_series(1, 3)));
  perform public.club_news(m.club_id, jsonb_build_object('k', 'on', 'them', '연습 구단'));
  return public.club_home(p_token);
end $$;

-- 오늘 타석. 끊겼을 때를 위해 두 번까지 시작할 수 있고, 끝낸 뒤에는 다시 못 친다
create function public.club_bat(p_token text) returns jsonb language plpgsql set search_path = '' as $$
declare m public.club_members := public.club_mine(p_token); s public.club_series; g int; b public.club_bats;
begin
  select * into s from public.club_series where state = 'on' and m.club_id in (home, away) order by id desc limit 1;
  g := public.club_today() - s.day + 1;
  if s.id is null or g > 3 then raise exception '오늘은 경기가 없습니다'; end if;
  if g < 1 then raise exception '첫 경기는 내일 시작합니다'; end if;
  insert into public.club_bats as o (series_id, game, club_id, player_id) values (s.id, g, m.club_id, m.player_id)
    on conflict (series_id, game, player_id) do update set tries = o.tries + 1, started_at = now(), club_id = excluded.club_id where o.finished_at is null and o.tries < 2 returning * into b;
  if b.id is null then raise exception '오늘 타석은 끝났습니다'; end if;
  return jsonb_build_object('id', b.id, 'seed', s.seeds[g], 'us', public.club_score(s.id, g, m.club_id), 'them', public.club_score(s.id, g, case when s.home = m.club_id then s.away else s.home end),
    'low', coalesce((select hr from public.club_bats where series_id = s.id and game = g and club_id = m.club_id and finished_at is not null order by hr desc offset 2 limit 1), 0));
end $$;
create function public.club_open_bat(p_token text, p_id uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('seed', s.seeds[b.game], 'took', extract(epoch from now() - b.started_at), 'done', b.finished_at is not null)
  from public.club_bats b join public.club_series s on s.id = b.series_id join public.players p on p.id = b.player_id where b.id = p_id and p.token_hash = p_token and p_token <> ''
$$;
create function public.club_swung(p_token text, p_id uuid, p_hr int, p_best double precision, p_inputs jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare b public.club_bats; s public.club_series; v_foe bigint;
begin
  select x.* into b from public.club_bats x join public.players p on p.id = x.player_id where x.id = p_id and p.token_hash = p_token and p_token <> '';
  if b.id is null then raise exception '시작한 기록이 없는 타석입니다'; end if;
  select * into s from public.club_series where id = b.series_id for update;
  if b.finished_at is null then
    if s.state <> 'on' or now() > ((s.day + b.game)::timestamp at time zone 'Asia/Seoul') + interval '9 min' then raise exception '이 경기는 이미 끝났습니다'; end if;
    update public.club_bats set finished_at = now(), hr = p_hr, best = p_best, inputs = p_inputs where id = p_id and finished_at is null;
    if found then
      v_foe := case when s.home = b.club_id then s.away else s.home end;
      perform public.club_news(b.club_id, jsonb_build_object('k', 'bat', 'name', (select name from public.players where id = b.player_id), 'hr', p_hr, 'us', public.club_score(s.id, b.game, b.club_id), 'them', public.club_score(s.id, b.game, v_foe)));
    end if;
  end if;
  return public.club_home(p_token);
end $$;

-- 전체 소식. 서버가 확인한 일만 올린다. 이미 있는 표에서 뽑으므로 따로 적지 않는다
create function public.club_feed() returns table (key text, k text, at timestamptz, who text, face smallint, a jsonb, b jsonb, v double precision, w int[])
language sql stable set search_path = '' as $$
  select * from (
    (select 'run:' || r.id, 'far', r.finished_at, p.name, p.face, null::jsonb, null::jsonb, r.best, null::int[]
      from (select distinct on (player_id, (finished_at at time zone 'Asia/Seoul')::date) * from public.runs where finished_at > now() - interval '3 days' and best >= 125 order by player_id, (finished_at at time zone 'Asia/Seoul')::date, best desc) r
      join public.players p on p.id = r.player_id where not p.hidden order by r.finished_at desc limit 15)
    union all (select 'bat:' || b.id, 'bat', b.finished_at, p.name, p.face, public.club_brief(b.club_id), null, b.hr, null
      from public.club_bats b join public.players p on p.id = b.player_id where b.finished_at > now() - interval '3 days' and b.hr >= 6 and not p.hidden order by b.finished_at desc limit 10)
    union all (select 'series:' || s.id, 'end', s.ended_at, null, null, public.club_brief(s.home), public.club_brief(s.away), null, s.wins
      from public.club_series s where s.state = 'done' and s.away is not null and s.ended_at > now() - interval '7 days' order by s.ended_at desc limit 10)
    union all (select 'club:' || c.id, 'new', c.created_at, null, null, public.club_brief(c.id), null, null, null
      from public.clubs c where c.gone_at is null and c.created_at > now() - interval '7 days' order by c.created_at desc limit 10)) x
  order by 3 desc limit 30
$$;
create function public.club_league(p_token text) returns jsonb language sql stable set search_path = '' as $$
  with me as (select id from public.players where token_hash = p_token and p_token <> ''), mine as (select club_id from public.club_members where player_id = (select id from me)),
  r as (select id, row_number() over (order by rating desc, won desc, id) as rank from public.clubs where gone_at is null and won + lost + drew > 0)
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(public.club_brief(id) || jsonb_build_object('rank', rank, 'mine', id = (select club_id from mine)) order by rank) from r where rank <= 30 or id = (select club_id from mine)), '[]'),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('key', f.key, 'k', f.k, 'at', f.at, 'who', f.who, 'face', f.face, 'a', f.a, 'b', f.b, 'v', f.v, 'w', f.w,
      'claps', (select count(*) from public.claps c where c.key = f.key), 'mine', exists (select 1 from public.claps c where c.key = f.key and c.player_id = (select id from me))) order by f.at desc) from public.club_feed() f), '[]'))
$$;
create function public.club_clap(p_token text, p_key text) returns int language plpgsql set search_path = '' as $$
declare v public.players := public.club_player(p_token);
begin
  if not exists (select 1 from public.club_feed() where key = p_key) then raise exception '지나간 소식입니다'; end if;
  insert into public.claps (key, player_id) values (p_key, v.id) on conflict do nothing;
  delete from public.claps where at < now() - interval '14 days';
  return (select count(*) from public.claps where key = p_key);
end $$;

-- 개발자 화면: 신고 목록과 처리. 채팅은 신고된 글만 보인다
create function public.club_reports_open() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', r.at, 'reason', r.reason, 'text', r.text, 'chat', r.chat_id is not null, 'name', p.name, 'player', p.id, 'muted', p.muted_until > now(),
    'club', case when c.id is null then null else c.name end, 'before', (select count(*) from public.club_reports o where o.target_id = r.target_id and o.did in ('mute', 'drop'))) order by r.at desc), '[]')
  from (select * from public.club_reports where done_at is null order by at desc limit 100) r left join public.players p on p.id = r.target_id left join public.clubs c on c.id = r.club_id
$$;
create function public.club_judge(p_email text, p_google text, p_id bigint, p_did text) returns jsonb language plpgsql set search_path = '' as $$
declare r public.club_reports;
begin
  if not public.derby_is_admin(p_email, p_google) then return null; end if;
  select * into r from public.club_reports where id = p_id and done_at is null for update;
  if r.id is null then return jsonb_build_object('left', public.club_reports_open()); end if;
  if p_did in ('drop', 'mute') then delete from public.club_chats where id = r.chat_id; end if;
  if p_did = 'mute' then
    update public.players set muted_until = greatest(coalesce(muted_until, now()), now()) + interval '7 days' where id = r.target_id;
  elsif p_did = 'rename' then
    update public.clubs set name = '구단 ' || code, name_key = '구단' || code, say = '' where id = r.club_id and gone_at is null;
  end if;
  update public.club_reports set done_at = now(), did = p_did where done_at is null and (id = p_id or (chat_id is not null and chat_id = r.chat_id));
  insert into public.site_log (who, what) values (p_email, array['신고 처리: ' || case p_did when 'drop' then '글 지움' when 'mute' then '7일 채팅 막음' when 'rename' then '구단 이름과 소개 지움' else '문제없음' end]);
  return jsonb_build_object('left', public.club_reports_open());
end $$;
do $$
declare def text := pg_get_functiondef('public.derby_admin_more(int)'::regprocedure); at text := '    ''site'', (select jsonb_build_object(''rev''';
begin
  if position(at in def) = 0 then raise exception '넣을 자리를 찾지 못했다'; end if;
  execute replace(def, at, '    ''reports'', public.club_reports_open(),' || chr(10) || at);
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'club\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
