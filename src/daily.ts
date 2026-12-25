import { forSale, give, owns, SHOP, STREAKS, unlock, type ShopId } from "./coins";
import type { End } from "./profile";
import { load, save } from "./store";

/** 출석 도장과 오늘의 도전. 코인처럼 이 폰에만 저장한다. 날은 한국 시간 0시에 바뀐다 */
export const dayOf = (now = Date.now()) => Math.floor((now + 9 * 3_600_000) / 86_400_000);

/** 여섯 번째 도장까지는 코인, 일곱 번째는 배트. 하루 빠져도 찍은 도장은 그대로다 */
export const STAMPS = [30, 40, 50, 60, 80, 100];
export const BOARD = STAMPS.length + 1;
/** 배트를 다 가진 사람이 일곱 번째에 받는 코인 */
export const FULL = 500;
/** 일곱 번째 도장에 받을 배트. 아직 없는 상점 배트 가운데 가장 싼 것이고, 다 가졌으면 없다 */
export const gift = (): ShopId | null =>
  (Object.keys(SHOP) as ShopId[]).filter((id) => forSale(id) && !owns(id)).sort((a, b) => SHOP[a].price - SHOP[b].price)[0] ?? null;

const kept = () => ({ last: 0, n: 0, run: 0, ...load("stamps", {}) });
/** 지금 판에 찍힌 도장 수와, 오늘 찍을 수 있는지. 다 채운 판은 다음 날 새 판이 된다 */
export function stamps(now?: number) {
  const { last, n } = kept(), open = dayOf(now) > last;
  return { n: open && n >= BOARD ? 0 : n, open };
}
/** 하루도 빠지지 않고 찍은 날수. 어제 찍었으면 오늘 찍기 전까지 이어져 있고, 어제 빠졌으면 0 */
export function streak(now?: number) {
  const { last, run } = kept();
  return last >= dayOf(now) - 1 ? run : 0;
}
/** 오늘 도장을 찍고 보상을 받는다. won은 연속 출석으로 얻은 배트. 오늘 이미 찍었으면 null */
export function stamp(now?: number): { n: number; coin: number; bat: ShopId | null; run: number; won: ShopId[] } | null {
  const s = stamps(now);
  if (!s.open) return null;
  const n = s.n + 1, bat = n === BOARD ? gift() : null, coin = bat ? 0 : (STAMPS[n - 1] ?? FULL), run = streak(now) + 1;
  const won = STREAKS.filter((s) => run >= s.days && !owns(s.bat)).map((s) => s.bat);
  save("stamps", { last: dayOf(now), n, run });
  for (const id of bat ? [bat, ...won] : won) unlock(id);
  give(coin);
  return { n, coin, bat, run, won };
}

export type Goal = "games" | "homers" | "best" | "won";
export interface Task { text: string; stat: Goal; goal: number }
/** 날마다 한 묶음씩 돌아간다. 어느 경기로 해도 되고, 처음 온 사람도 하루에 끝낼 만한 것만 둔다 */
export const DAYS: Task[][] = [
  [{ text: "2판 끝까지 하기", stat: "games", goal: 2 }, { text: "홈런 5개 치기", stat: "homers", goal: 5 }, { text: "120m 넘는 타구 치기", stat: "best", goal: 120 }],
  [{ text: "3판 끝까지 하기", stat: "games", goal: 3 }, { text: "홈런 3개 치기", stat: "homers", goal: 3 }, { text: "실전이나 도장깨기 1번 이기기", stat: "won", goal: 1 }],
  [{ text: "2판 끝까지 하기", stat: "games", goal: 2 }, { text: "홈런 8개 치기", stat: "homers", goal: 8 }, { text: "125m 넘는 타구 치기", stat: "best", goal: 125 }],
];
export const TASK_PAY = 20;
/** 셋을 모두 받으면 더 주는 코인 */
export const ALL_PAY = 40;

const NONE = { games: 0, homers: 0, best: 0, won: 0, got: [] as number[] };
/** 오늘 한 것. 날이 바뀌면 처음부터 센다 */
function today(now?: number) {
  const t = { d: 0, ...NONE, ...load("today", {}) }, d = dayOf(now);
  return t.d === d ? t : { ...NONE, d };
}
/** 끝낸 판을 오늘의 도전에 더한다 */
export function countDay(e: End, now?: number) {
  const t = today(now);
  save("today", { ...t, games: t.games + 1, homers: t.homers + (e.homers ?? 0), best: Math.max(t.best, e.best ?? 0), won: t.won + (e.won ? 1 : 0) });
}
export function tasks(now?: number) {
  const t = today(now);
  return DAYS[t.d % DAYS.length].map((q, i) => {
    const done = Math.min(q.goal, t[q.stat]), got = t.got.includes(i);
    return { ...q, i, done, got, ready: done >= q.goal && !got };
  });
}
/** 오늘의 도전 하나의 보상을 받는다. 마지막 하나면 덤까지 받는다. 받을 것이 없으면 0 */
export function takeTask(i: number, now?: number): number {
  if (!tasks(now)[i]?.ready) return 0;
  const t = today(now), got = [...t.got, i], coin = TASK_PAY + (got.length === DAYS[t.d % DAYS.length].length ? ALL_PAY : 0);
  save("today", { ...t, got });
  give(coin);
  return coin;
}
/** 지금 받을 수 있는 것의 수 */
export const dailyDue = (now?: number) => (stamps(now).open ? 1 : 0) + tasks(now).filter((t) => t.ready).length;
