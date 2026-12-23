-- 닉네임은 한 번 정하면 바꿀 수 없다
create function public.derby_name_once() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '닉네임은 바꿀 수 없습니다';
end $$;
revoke execute on function public.derby_name_once() from public, anon, authenticated;
create trigger name_once before update on public.players
  for each row when (old.name is distinct from new.name or old.name_key is distinct from new.name_key)
  execute function public.derby_name_once();
