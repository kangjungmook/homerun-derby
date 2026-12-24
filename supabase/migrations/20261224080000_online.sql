-- 지금 게임을 켜 둔 사람. 켜 둔 동안 2분마다 오는 시간 신호에 때를 적고, 화면을 떠나면 지운다
alter table public.stays add column seen timestamptz;
create index stays_seen on public.stays (seen) where seen is not null;

drop function public.derby_stay(text, uuid, int);
create function public.derby_stay(p_token text, p_visitor uuid, p_secs int, p_left boolean default false) returns void
language sql set search_path = '' as $$
  insert into public.stays as s (visitor, d, player_id, secs, seen)
  values (p_visitor, (now() at time zone 'Asia/Seoul')::date, (select id from public.players where token_hash = p_token), least(greatest(p_secs, 0), 300), case when p_left then null else now() end)
  on conflict (visitor, d) do update set player_id = coalesce(excluded.player_id, s.player_id), at = now(), seen = excluded.seen,
    secs = least(86400, s.secs + least(excluded.secs, ceil(extract(epoch from now() - s.at))::int));
  -- 자정을 넘겨 떠나면 어제 줄에 남은 것도 지운다
  update public.stays set seen = null where p_left and visitor = p_visitor and seen is not null;
$$;

-- 신호가 한 번 늦어도 끊긴 것으로 보지 않게 200초까지 본다. 계정이 없는 사람은 수만 센다. 관리자인지는 부르는 쪽이 먼저 확인한다
create function public.derby_online() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('guests', count(*) filter (where pid is null), 'ids', coalesce(jsonb_agg(pid order by pid) filter (where pid is not null), '[]'))
  from (select distinct player_id as pid, case when player_id is null then visitor end from public.stays where seen > now() - interval '200 s') x
$$;
revoke execute on function public.derby_stay(text, uuid, int, boolean), public.derby_online() from public, anon, authenticated;
grant execute on function public.derby_stay(text, uuid, int, boolean), public.derby_online() to service_role;
