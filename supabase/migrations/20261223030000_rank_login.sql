-- 랭킹전은 구글로 로그인한 사람만 시작할 수 있다
create or replace function public.derby_start(p_token text, p_seed bigint) returns uuid
language plpgsql set search_path = '' as $$
declare v_player bigint; v_run uuid;
begin
  select id into v_player from public.players where token_hash = p_token and google is not null;
  if v_player is null then return null; end if;
  delete from public.runs where player_id = v_player and finished_at is null;
  insert into public.runs (player_id, seed) values (v_player, p_seed) returning id into v_run;
  return v_run;
end $$;
