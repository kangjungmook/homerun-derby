-- 구글 로그인. 계정 번호를 그대로 두지 않고 해시만 남긴다. 이메일과 이름은 저장하지 않는다
alter table public.players add column google text unique;

-- p_google: 계정의 해시, p_token: 이 폰의 토큰 해시, p_new: 이 계정으로 로그인한 모든 폰이 함께 쓸 토큰의 해시
-- 처음 보는 계정이면 이 폰의 닉네임에 잇고, 이미 있으면 그 닉네임을 돌려준다. 이을 닉네임이 없으면 null
create function public.derby_google(p_google text, p_token text, p_new text) returns jsonb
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
    delete from public.players where id = v_me.id;
    v_merged := true;
  end if;
  update public.players set google = p_google, token_hash = p_new where id = v_own.id;
  return jsonb_build_object('name', v_own.name, 'merged', v_merged);
end $$;
revoke execute on function public.derby_google(text, text, text) from public, anon, authenticated;
grant execute on function public.derby_google(text, text, text) to service_role;
