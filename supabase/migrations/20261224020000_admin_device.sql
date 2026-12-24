-- 개발자 페이지의 자동 로그인. 브라우저가 만든 열쇠의 공개된 반쪽만 둔다. 이 표가 새어 나가도 이것으로는 들어올 수 없다
create table public.admin_devices (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null references public.admins (email_hash) on delete cascade,
  google text not null,
  x text not null check (x ~ '^[A-Za-z0-9_-]{43}$'),
  y text not null check (y ~ '^[A-Za-z0-9_-]{43}$'),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index admin_devices_email on public.admin_devices (email_hash, seen_at desc);
alter table public.admin_devices enable row level security;
revoke all on public.admin_devices from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.admin_devices to service_role;

/* 구글 로그인을 마친 관리자의 기기를 적는다. 한 사람이 다섯 대까지 쓰고, 넘으면 오래 안 쓴 것부터 지운다 */
create function public.derby_device_add(p_email text, p_google text, p_x text, p_y text) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.admin_devices (email_hash, google, x, y)
  select email_hash, google, p_x, p_y from public.admins where email_hash = p_email and google = p_google returning id into v_id;
  delete from public.admin_devices where seen_at < now() - interval '30 days'
    or id in (select id from public.admin_devices where email_hash = p_email order by seen_at desc, (id = v_id) desc offset 5);
  return v_id;
end $$;

/* 30일 동안 쓰지 않은 기기는 없는 것으로 본다 */
create function public.derby_device(p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('email', email_hash, 'google', google, 'x', x, 'y', y) from public.admin_devices where id = p_id and seen_at > now() - interval '30 days';
$$;
create function public.derby_device_seen(p_id uuid) returns void
language sql set search_path = '' as $$ update public.admin_devices set seen_at = now() where id = p_id; $$;
create function public.derby_device_drop(p_id uuid) returns void
language sql set search_path = '' as $$ delete from public.admin_devices where id = p_id; $$;

revoke execute on function public.derby_device_add(text, text, text, text), public.derby_device(uuid), public.derby_device_seen(uuid), public.derby_device_drop(uuid) from public, anon, authenticated;
grant execute on function public.derby_device_add(text, text, text, text), public.derby_device(uuid), public.derby_device_seen(uuid), public.derby_device_drop(uuid) to service_role;
