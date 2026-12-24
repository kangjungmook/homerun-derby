-- 프로필. 로그인한 사람이 자기 기록을 본다. 폰이 알려 준 값이라 본인에게만 보이고 랭킹에는 쓰지 않는다
alter table public.plays
  add column ab int check (ab between 0 and 500),
  add column hits int,
  add constraint plays_hits check (hits between 0 and ab);

create or replace function public.derby_play(p_token text, p_visitor uuid, p_play jsonb) returns void
language sql set search_path = '' as $$
  insert into public.plays as old (id, player_id, visitor, mode, level, finished_at, homers, best, won, ab, hits)
  values ((p_play->>'id')::uuid, (select id from public.players where token_hash = p_token), p_visitor, p_play->>'mode', p_play->>'level',
    case when (p_play->>'done')::boolean then now() end, (p_play->>'homers')::int, (p_play->>'best')::double precision, (p_play->>'won')::boolean,
    (p_play->>'ab')::int, (p_play->>'hits')::int)
  on conflict (id) do update set finished_at = excluded.finished_at, homers = excluded.homers, best = excluded.best, won = excluded.won, ab = excluded.ab, hits = excluded.hits
  where old.finished_at is null and excluded.finished_at is not null and old.visitor is not distinct from excluded.visitor and old.mode = excluded.mode
$$;

-- 끝까지 한 판만 센다. 경험치는 src/profile.ts가 이 수로 셈한다. 없는 계정이면 null
create function public.derby_profile(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  select (select jsonb_build_object('games', count(*), 'homers', coalesce(sum(homers), 0), 'paid', coalesce(sum(least(homers, 40)), 0),
      'best', coalesce(max(best), 0), 'most', coalesce(max(homers), 0), 'won', count(*) filter (where won), 'lost', count(*) filter (where not won),
      'ab', coalesce(sum(ab), 0), 'hits', coalesce(sum(hits), 0))
    from public.plays where player_id = p.id and finished_at is not null)
  from public.players p where p.token_hash = p_token and p_token <> ''
$$;
revoke execute on function public.derby_profile(text) from public, anon, authenticated;
grant execute on function public.derby_profile(text) to service_role;
