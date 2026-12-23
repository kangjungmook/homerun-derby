import { BATS, isBat, type BatKind, type Level } from "./config";
import { load, save } from "./store";

/** 코인으로 여는 배트. 겉모습만 다르고 성능은 kind와 같아서, 코인이 많다고 랭킹전에서 유리하지 않다 */
export const SHOP = {
  blossom: { kind: "light", name: "벚꽃 배트", price: 200 },
  melon: { kind: "standard", name: "수박 배트", price: 300 },
  wave: { kind: "standard", name: "파도 배트", price: 450 },
  bolt: { kind: "torpedo", name: "번개 배트", price: 600 },
  flame: { kind: "heavy", name: "불꽃 배트", price: 800 },
  galaxy: { kind: "light", name: "은하 배트", price: 1100 },
  gold: { kind: "heavy", name: "황금 배트", price: 1500 },
} satisfies Record<string, { kind: BatKind; name: string; price: number }>;
export type ShopId = keyof typeof SHOP;
export type BatId = BatKind | ShopId;
export const BAT_IDS = [...Object.keys(BATS), ...Object.keys(SHOP)] as BatId[];
export const inShop = (id: unknown): id is ShopId => typeof id === "string" && Object.hasOwn(SHOP, id);
export const kindOf = (id: BatId): BatKind => (inShop(id) ? SHOP[id].kind : id);

export const PAY = { daily: 50, play: 10, homer: { easy: 5, normal: 10, hard: 15 }, ranked: 20, win: { easy: 20, normal: 30, hard: 45 }, boss: 100, duel: 30 };

// 코인이 생기기 전에 이긴 투수의 몫을 한 번 준다
if (load("coins", -1) < 0) save("coins", PAY.boss * load("beaten", 0));
export const coins = () => load("coins", 0);
export const owns = (id: BatId) => !inShop(id) || load<string[]>("owned", []).includes(id);

/** 고른 배트. 겉모습까지 가리킨다 */
export const skin = (): BatId => {
  const id = load<unknown>("bat", "standard");
  return isBat(id) || (inShop(id) && owns(id)) ? id : "standard";
};
/** 고른 배트의 종류. 판정에는 이것만 쓴다 */
export const bat = () => kindOf(skin());

/** 한 판의 코인을 받는다. 하루의 첫 판에는 더 준다 */
export function earn(parts: [why: string, n: number][], today = new Date().toDateString()) {
  const all = [...parts, ["오늘 첫 경기", load("paidDay", "") === today ? 0 : PAY.daily] as [string, number]].filter(([, n]) => n > 0);
  const total = all.reduce((s, [, n]) => s + n, 0);
  save("coins", coins() + total);
  save("paidDay", today);
  return { total, why: all.map(([w, n]) => `${w} ${n}`).join(", ") };
}
export function buy(id: ShopId): boolean {
  if (owns(id) || coins() < SHOP[id].price) return false;
  save("coins", coins() - SHOP[id].price);
  save("owned", [...load<string[]>("owned", []), id]);
  return true;
}
export const levelPay = (l: Level, homers: number): [string, number] => [`홈런 ${homers}개`, homers * PAY.homer[l]];
