-- 프로필 그림의 번호 (src/face.ts의 차례). 고른 적이 없으면 null. 도전과제로 얻는 그림인지는 함수 derby가 기록을 보고 가린다
alter table public.players add column face smallint check (face between 0 and 99);

create or replace function public.derby_profile(p_token text) returns jsonb
language sql stable set search_path = '' as $$
  select public.derby_record(id) || jsonb_build_object('private', private, 'face', face, 'staff', public.derby_staff(p_token)) from public.players where token_hash = p_token and p_token <> ''
$$;
create or replace function public.derby_peek(p_name text) returns jsonb
language sql stable set search_path = '' as $$
  select case when private then jsonb_build_object('private', true) else public.derby_record(id) || jsonb_build_object('private', false, 'face', face) end
  from public.players where name = p_name and not hidden
$$;
create function public.derby_face(p_token text, p_face int) returns int
language sql set search_path = '' as $$
  update public.players set face = p_face where token_hash = p_token and p_token <> '' returning face
$$;
revoke execute on function public.derby_face(text, int) from public, anon, authenticated;
grant execute on function public.derby_face(text, int) to service_role;
