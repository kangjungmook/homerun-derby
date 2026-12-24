import { inShop, kindOf, PRIZES, SHOP, woodSkin, type BatId, type ShopId } from "./bats";
import { isBat, type Level } from "./config";
import { load, save } from "./store";
export * from "./bats";

export const PAY = { daily: 50, play: 10, homer: { easy: 5, normal: 10, hard: 15 }, ranked: 20, win: { easy: 20, normal: 30, hard: 45 }, boss: 100, duel: 30, king: 30, series: { win: 150, play: 60 }, practice: { win: 60, play: 30 } };

// 코인이 생기기 전에 이긴 투수의 몫을 한 번 준다
if (load("coins", -1) < 0) save("coins", PAY.boss * load("beaten", 0));
/** 서버가 개발자 계정이라고 한 동안에는 모든 것이 열려 있다. 저장하지 않으므로 다음에도 서버가 다시 확인해야 한다 */
let all = false;
export const openAll = (on: boolean) => void (all = on);
export const everything = () => all && load("google", false);
const purse = () => load("coins", 0);
export const coins = () => (everything() ? 9_999_999 : purse());
export const give = (n: number) => save("coins", purse() + n);
export const unlock = (id: ShopId) => save("owned", [...new Set([...load<string[]>("owned", []), id])]);
export const owns = (id: BatId) => !inShop(id) || everything() || load<string[]>("owned", []).includes(id);

/** 고른 배트. 겉모습까지 가리킨다 */
export const skin = (): BatId => {
  const id = load<unknown>("bat", "standard");
  return isBat(id) || (inShop(id) && owns(id)) ? id : "standard";
};
/** 고른 배트의 종류. 판정에는 이것만 쓴다 */
export const bat = () => kindOf(skin());

const LEND = (Object.keys(SHOP) as ShopId[]).filter((id) => id !== "gold" && !PRIZES.includes(id)); // 황금 배트의 능력은 코인이라 겨루는 데 쓸모가 없고, 도전과제 배트는 얻은 사람만 쓴다
/** 능력전에서 오늘 누구나 빌려 쓰는 배트. 한국 시간 0시에 바뀐다 */
export const lent = (now = Date.now()): ShopId => LEND[(Math.floor((now + 9 * 3_600_000) / 86_400_000) * 4) % LEND.length];
/** 능력전에 들고 나갈 수 있는 배트. 오늘의 배트가 맨 앞이다 */
export const arms = (ids: BatId[], now?: number): BatId[] => [lent(now), ...ids.filter((id) => woodSkin(id) === id && owns(id) && id !== lent(now))];
/** 능력전에 들고 나갈 배트. 고른 적이 없거나 빌린 날이 지났으면 산 배트, 그것도 없으면 오늘의 배트 */
export const arm = (now?: number): BatId => {
  const id = load<unknown>("arm", "");
  if ((isBat(id) && id !== "metal") || (inShop(id) && (owns(id) || id === lent(now)))) return id;
  return inShop(skin()) ? skin() : lent(now);
};

/** 한 판의 코인을 받는다. 하루의 첫 판에는 더 준다 */
export function earn(parts: [why: string, n: number][], today = new Date().toDateString()) {
  const all = [...parts, ["오늘 첫 경기", load("paidDay", "") === today ? 0 : PAY.daily] as [string, number]].filter(([, n]) => n > 0);
  const total = all.reduce((s, [, n]) => s + n, 0);
  give(total);
  save("paidDay", today);
  return { total, why: all.map(([w, n]) => `${w} ${n}`).join(", ") };
}
export function buy(id: ShopId): boolean {
  if (owns(id) || PRIZES.includes(id) || coins() < SHOP[id].price) return false;
  give(-SHOP[id].price);
  unlock(id);
  return true;
}
export const levelPay = (l: Level, homers: number): [string, number] => [`홈런 ${homers}개`, homers * PAY.homer[l]];
