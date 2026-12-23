-- 주간 기록 랭킹. 브라우저는 표에 직접 닿지 못하고 derby 함수만 읽고 쓴다.
create table public.players (
  id bigint generated always as identity primary key,
  token_hash text not null unique,
  name text not null check (char_length(name) between 2 and 8),
  name_key text not null unique,
  created_at timestamptz not null default now()
);
create table public.runs (
  id uuid primary key default gen_random_uuid(),
  player_id bigint not null references public.players on delete cascade,
  seed bigint not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  week date,
  inputs jsonb,
  home_runs int,
  best double precision
);
create index runs_week on public.runs (week, home_runs desc, best desc) where finished_at is not null;
create index runs_player on public.runs (player_id);
alter table public.players enable row level security;
alter table public.runs enable row level security;
revoke all on public.players, public.runs from anon, authenticated;
grant select, insert, update, delete on public.players, public.runs to service_role;

-- 한국 시각 월요일 0시에 새 주가 시작된다
create function public.derby_week(at timestamptz) returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', at at time zone 'Asia/Seoul')::date
$$;

-- 한 사람당 그 주의 가장 좋은 한 판만: 홈런 수, 최고 비거리, 먼저 세운 순
create function public.derby_ranks(p_week date)
returns table (rank bigint, player_id bigint, name text, home_runs int, best double precision)
language sql stable set search_path = '' as $$
  select row_number() over (order by r.home_runs desc, r.best desc, r.finished_at), r.player_id, p.name, r.home_runs, r.best
  from (
    select distinct on (player_id) * from public.runs
    where week = p_week and finished_at is not null
    order by player_id, home_runs desc, best desc, finished_at
  ) r join public.players p on p.id = r.player_id
$$;

create function public.derby_board(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select id, name from public.players where token_hash = p_token),
  now_week as (select public.derby_week(now()) as w),
  ranks as (select * from public.derby_ranks((select w from now_week)))
  select jsonb_build_object(
    'week', (select w from now_week),
    'name', (select name from me),
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', name, 'hr', home_runs, 'best', best) order by rank) from ranks where rank <= 50), '[]'),
    'me', (select jsonb_build_object('rank', rank, 'name', name, 'hr', home_runs, 'best', best) from ranks where player_id = (select id from me)),
    'champion', (select jsonb_build_object('rank', 1, 'name', name, 'hr', home_runs, 'best', best) from public.derby_ranks((select w - 7 from now_week)) where rank = 1)
  )
$$;

-- 끝내지 않은 판은 새로 시작할 때 버린다
create function public.derby_start(p_token text, p_seed bigint) returns uuid
language plpgsql set search_path = '' as $$
declare v_player bigint; v_run uuid;
begin
  select id into v_player from public.players where token_hash = p_token;
  if v_player is null then return null; end if;
  delete from public.runs where player_id = v_player and finished_at is null;
  insert into public.runs (player_id, seed) values (v_player, p_seed) returning id into v_run;
  return v_run;
end $$;

revoke execute on function public.derby_week(timestamptz), public.derby_ranks(date), public.derby_board(text), public.derby_start(text, bigint) from public, anon, authenticated;
grant execute on function public.derby_week(timestamptz), public.derby_ranks(date), public.derby_board(text), public.derby_start(text, bigint) to service_role;
