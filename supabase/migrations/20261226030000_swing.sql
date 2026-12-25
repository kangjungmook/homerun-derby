-- 진짜 스윙(폰을 휘둘러 치는 경기)도 통계에 센다
alter table public.plays drop constraint plays_mode_check;
alter table public.plays add constraint plays_mode_check check (mode in ('derby', 'rush', 'real', 'save', 'boss', 'swing', 'ranked', 'duel', 'duel-real'));
