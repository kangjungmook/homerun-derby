-- 게임 입장 통계. 서버 시각을 기준으로 집계한다.
create table public.entry_events (
  id uuid primary key default gen_random_uuid(),
  entered_at timestamptz not null default now(),
  method text not null check (method in ('guest', 'google')),
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  browser text not null check (browser in ('chrome', 'safari', 'firefox', 'edge', 'other')),
  platform text not null check (platform in ('android', 'ios', 'windows', 'macos', 'linux', 'other')),
  version text not null,
  language text not null
);
create index entry_events_time on public.entry_events (entered_at desc);
create index entry_events_method_time on public.entry_events (method, entered_at desc);
alter table public.entry_events enable row level security;
revoke all on public.entry_events from anon, authenticated;
grant select, insert, delete on public.entry_events to service_role;
