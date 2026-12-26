-- 개발자 페이지: 랭킹전은 도중에 새 판을 받을 수 있다. 끝내지 않고 10분 안에 랭킹전을 다시 시작한 판은 그만둔 판이 아니므로 따로 센다
create or replace function public.derby_fresh(p_days integer) returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object(
    'modes', coalesce((select jsonb_agg(m) from (
      select mode, level, count(*) as plays, count(finished_at) as finished, count(won) filter (where finished_at is not null) as judged, count(*) filter (where won and finished_at is not null) as won,
        count(*) filter (where finished_at is null and mode = 'ranked' and next_mode = 'ranked' and next_at < started_at + interval '10 min') as again
      from (select *, case when visitor is not null then lead(mode) over w end as next_mode, lead(started_at) over w as next_at from public.plays
        where started_at >= ((now() at time zone 'Asia/Seoul')::date - (p_days - 1))::timestamp at time zone 'Asia/Seoul' window w as (partition by visitor order by started_at)) p
      group by mode, level) m), '[]'),
    'uses', coalesce((select jsonb_agg(u) from (
      select kind, item, sum(n) as n from public.uses where d > (now() at time zone 'Asia/Seoul')::date - p_days group by kind, item) u), '[]'))
$$;
