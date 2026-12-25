-- 풀스윙 "모았다가 한 방"의 주간 거리 순위. 티어나 코인과는 이어지지 않는다.
-- 한 사람의 그 주 가장 먼 한 번만 남기고, 치고 있는 판은 사람마다 하나만 둔다
create table public.blows (
  player_id bigint not null references public.players on delete cascade,
  week date not null,
  far numeric(4, 1) not null check (far > 0 and far <= 210),
  at timestamptz not null default now(),
  primary key (player_id, week)
);
create index blows_week on public.blows (week, far desc, at);
create table public.blow_runs (
  player_id bigint primary key references public.players on delete cascade,
  id uuid not null default gen_random_uuid(),
  started_at timestamptz not null default now()
);
alter table public.blows enable row level security;
alter table public.blow_runs enable row level security;
revoke all on public.blows, public.blow_runs from public, anon, authenticated;
grant select, insert, update, delete on public.blows, public.blow_runs to service_role;

create function public.blow_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id from public.players where token_hash = p_token and p_token <> ''),
  ranks as (
    select row_number() over (order by b.far desc, b.at, b.player_id) as rank, b.player_id, p.name, b.far
    from public.blows b join public.players p on p.id = b.player_id
    where b.week = public.derby_week(now()) and not p.hidden
  ),
  mine as (select rank from ranks where player_id = (select id from me))
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', name, 'far', far) order by rank) from ranks where rank <= 50), '[]'),
    'me', (select jsonb_build_object('rank', rank, 'name', name, 'far', far) from ranks where player_id = (select id from me)),
    'next', (select jsonb_build_object('rank', rank, 'name', name, 'far', far) from ranks where rank = (select rank - 1 from mine)),
    'people', (select count(*) from ranks)
  )
$$;

create function public.blow_start(p_token text) returns uuid
language sql set search_path = '' as $$
  insert into public.blow_runs as r (player_id)
  select id from public.players where token_hash = p_token and p_token <> '' and google is not null
  on conflict (player_id) do update set id = gen_random_uuid(), started_at = now()
  returning r.id
$$;

-- p_least: 이 기록을 치는 데 드는 가장 짧은 시간(ms). 판 하나로 한 번만 올릴 수 있다
create function public.blow_finish(p_token text, p_run uuid, p_far numeric, p_least int) returns jsonb
language plpgsql set search_path = '' as $$
declare v_player bigint; v_start timestamptz;
begin
  delete from public.blow_runs r using public.players p
    where p.id = r.player_id and p.token_hash = p_token and p_token <> '' and r.id = p_run
    returning r.player_id, r.started_at into v_player, v_start;
  if v_player is null or v_start > now() - make_interval(secs => p_least / 1000.0) or v_start < now() - interval '10 minutes' then return null; end if;
  insert into public.blows as b (player_id, week, far) values (v_player, public.derby_week(now()), p_far)
  on conflict (player_id, week) do update set far = excluded.far, at = now() where excluded.far > b.far;
  return public.blow_board(p_token);
end $$;
revoke execute on function public.blow_board(text), public.blow_start(text), public.blow_finish(text, uuid, numeric, int) from public, anon, authenticated;
grant execute on function public.blow_board(text), public.blow_start(text), public.blow_finish(text, uuid, numeric, int) to service_role;
