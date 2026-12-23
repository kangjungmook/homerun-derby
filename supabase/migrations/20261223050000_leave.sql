-- 계정 탈퇴. 닉네임, 구글 계정의 해시, 경기 기록을 모두 지운다
create function public.derby_leave(p_token text) returns boolean
language plpgsql set search_path = '' as $$
declare v_player bigint;
begin
  select id into v_player from public.players where token_hash = p_token for update;
  if v_player is null then return false; end if;
  delete from public.runs where player_id = v_player;
  delete from public.players where id = v_player;
  return true;
end $$;
revoke execute on function public.derby_leave(text) from public, anon, authenticated;
grant execute on function public.derby_leave(text) to service_role;
