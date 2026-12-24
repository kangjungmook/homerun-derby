import type { Rank, Seat } from "./api";

/** 이번 주가 끝나는 월요일 0시(한국 시간)까지 남은 시간. week은 그 주 월요일 날짜 */
export function timeLeft(week: string, now: number): string {
  const [y, m, d] = week.split("-").map(Number);
  const h = Math.ceil((Date.UTC(y, m - 1, d + 7) - 9 * 3_600_000 - now) / 3_600_000);
  return h > 24 ? `${Math.ceil(h / 24)}일 남음` : h > 0 ? `${h}시간 남음` : "곧 새로 시작";
}

export const pt = (n: number) => `${n.toLocaleString("ko")}점`;

/** 바로 위 사람과의 차이. 순위표 밖이면 순위표 마지막 사람과 견준다 */
export function gap(me: Rank, top: Rank[]): string {
  if (me.rank === 1) return "지금 1등입니다";
  const up = top[Math.min(me.rank - 1, top.length) - 1];
  if (!up) return "";
  return up.pts > me.pts ? `${up.rank}위와 ${pt(up.pts - me.pts)} 차이` : `${up.rank}위와 같은 점수`;
}

/** 티어 순위에서 바로 위 사람과의 차이. 순위표 밖이면 순위표 마지막 사람과 견준다 */
export function seatGap(rank: number, rp: number, seats: Seat[]): string {
  if (rank === 1) return "지금 1등입니다";
  const up = seats[Math.min(rank - 1, seats.length) - 1];
  if (!up) return "";
  return up.rp > rp ? `${up.rank}위와 ${(up.rp - rp).toLocaleString("ko")}포인트 차이` : `${up.rank}위와 같은 포인트`;
}

/** 티어. 한 티어는 100포인트씩 세 칸(3, 2, 1)이고 맨 위만 칸이 없다. goal은 칸마다 넘겨야 하는 한 판의 점수, pay는 한 시즌에 처음 오를 때 받는 코인.
 *  포인트는 서버가 매긴다 (supabase/migrations의 derby_step). goal은 서버의 derby_par와 같아야 한다 */
export const TIERS: { name: string; goal: number[]; pay: number }[] = [
  { name: "신인", goal: [100, 140, 180], pay: 0 },
  { name: "대타", goal: [220, 260, 300], pay: 20 },
  { name: "주전", goal: [350, 400, 450], pay: 40 },
  { name: "4번 타자", goal: [500, 560, 620], pay: 80 },
  { name: "올스타", goal: [700, 780, 860], pay: 150 },
  { name: "전설", goal: [950, 1050, 1150], pay: 300 },
  { name: "명예의 전당", goal: [1300, 1450, 1600], pay: 500 },
  { name: "영구결번", goal: [1800], pay: 1000 },
];
const TOP = TIERS.length - 1;
/** 시즌의 처음 이만큼은 배치라서 포인트가 크게 움직인다 */
export const PLACING = 5;
export const tierOf = (rp: number) => Math.min(TOP, Math.floor(rp / 300));

/** 포인트로 정해지는 자리. name은 "대타 2"처럼 칸까지, k는 다음 칸까지 온 정도(0~1), goal은 다음 판에 넘길 점수, note는 남은 포인트 */
export function place(rp: number): { tier: number; name: string; k: number; goal: number; note: string } {
  const tier = tierOf(rp);
  if (tier === TOP) return { tier, name: TIERS[tier].name, k: 1, goal: TIERS[tier].goal[0], note: `가장 높은 티어, ${rp - TOP * 300}포인트` };
  const step = Math.floor((rp % 300) / 100);
  const next = step < 2 ? `${TIERS[tier].name} ${2 - step}` : tier + 1 === TOP ? TIERS[TOP].name : `${TIERS[tier + 1].name} 3`;
  return { tier, name: `${TIERS[tier].name} ${3 - step}`, k: (rp % 100) / 100, goal: TIERS[tier].goal[step], note: `${next}까지 ${100 - (rp % 100)}포인트` };
}

/** 다음 시즌이 시작하는 날. season은 이번 시즌의 첫날 */
export function nextSeason(season: string): string {
  const m = Number(season.split("-")[1]);
  return `${(m % 12) + 1}월 1일`;
}

/** 치는 도중의 점수면 몇 위인지, 바로 위는 누구인지. 순위표에 다 없는 자리면 rank가 null */
export function standing(pts: number, top: Rank[], me: string | null): { rank: number | null; up: Rank | null } {
  const others = top.filter((r) => r.name !== me);
  const n = others.filter((r) => r.pts >= pts).length;
  return { rank: n >= 50 ? null : n + 1, up: others[n - 1] ?? null };
}

/** 이번 시즌에 아직 받지 않은 티어의 코인. paid: 이미 받은 가장 높은 티어 */
export const tierPay = (tier: number, paid: number) => TIERS.slice(paid + 1, tier + 1).reduce((s, t) => s + t.pay, 0);
