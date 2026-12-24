-- 개발자 계정은 점검 중에도 게임에 들어간다. 게임에 로그인한 토큰이 개발자의 구글 계정에 이어진 것인지 본다
create function public.derby_staff(p_token text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.players p join public.admins a on a.google = p.google where p.token_hash = p_token and p_token <> '')
$$;
revoke execute on function public.derby_staff(text) from public, anon, authenticated;
grant execute on function public.derby_staff(text) to service_role;
