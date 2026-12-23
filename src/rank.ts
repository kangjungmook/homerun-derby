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

/** 등급. 이번 주 한 판에 친 가장 많은 홈런으로 정하고, 순위와 함께 월요일에 새로 시작한다. pay는 그 주에 처음 오를 때 받는 코인 */
export const TIERS = [
  { name: "신인", hr: 0, pay: 0 },
  { name: "대타", hr: 2, pay: 20 },
  { name: "주전", hr: 4, pay: 40 },
  { name: "4번 타자", hr: 6, pay: 80 },
  { name: "올스타", hr: 8, pay: 150 },
  { name: "전설", hr: 10, pay: 300 },
] as const;
export const tierOf = (hr: number) => TIERS.filter((t) => hr >= t.hr).length - 1;

/** 다음 등급까지 온 정도(0~1)와 남은 홈런. 맨 위 등급이면 left가 0 */
export function climb(hr: number): { tier: number; k: number; left: number } {
  const tier = tierOf(hr);
  const next = TIERS[tier + 1];
  return next ? { tier, k: (hr - TIERS[tier].hr) / (next.hr - TIERS[tier].hr), left: next.hr - hr } : { tier, k: 1, left: 0 };
}

const above = (a: Rank, hr: number, best: number) => a.hr > hr || (a.hr === hr && a.best >= best);

/** 치는 도중의 기록이면 몇 위인지, 바로 위는 누구인지. 순위표에 다 없는 자리면 rank가 null */
export function standing(hr: number, best: number, top: Rank[], me: string | null): { rank: number | null; up: Rank | null } {
  const others = top.filter((r) => r.name !== me);
  const n = others.filter((r) => above(r, hr, best)).length;
  return { rank: n >= 50 ? null : n + 1, up: others[n - 1] ?? null };
}

/** 이번 주에 아직 받지 않은 등급의 코인. paid: 이번 주에 이미 받은 가장 높은 등급 */
export const tierPay = (tier: number, paid: number) => TIERS.slice(paid + 1, tier + 1).reduce((s, t) => s + t.pay, 0);
