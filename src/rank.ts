import type { Rank } from "./api";

/** 이번 주가 끝나는 월요일 0시(한국 시간)까지 남은 시간. week은 그 주 월요일 날짜 */
export function timeLeft(week: string, now: number): string {
  const [y, m, d] = week.split("-").map(Number);
  const h = Math.ceil((Date.UTC(y, m - 1, d + 7) - 9 * 3_600_000 - now) / 3_600_000);
  return h > 24 ? `${Math.ceil(h / 24)}일 남음` : h > 0 ? `${h}시간 남음` : "곧 새로 시작";
}

/** 바로 위 사람과의 차이. 순위표 밖이면 순위표 마지막 사람과 견준다 */
export function gap(me: Rank, top: Rank[]): string {
  if (me.rank === 1) return "지금 1등입니다";
  const up = top[Math.min(me.rank - 1, top.length) - 1];
  if (!up) return "";
  if (up.hr > me.hr) return `${up.rank}위와 홈런 ${up.hr - me.hr}개 차이`;
  const m = up.best - me.best;
  return m >= 0.05 ? `${up.rank}위와 비거리 ${m.toFixed(1)}m 차이` : `${up.rank}위와 같은 기록`;
}
