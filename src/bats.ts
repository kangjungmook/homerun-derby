import { BATS, type BatKind } from "./config";

/** 코인으로 여는 배트. 겉모습만 다르고 성능은 kind와 같아서, 코인이 많다고 랭킹전에서 유리하지 않다 */
export const SHOP = {
  blossom: { kind: "light", name: "벚꽃 배트", price: 200 },
  snow: { kind: "light", name: "눈꽃 배트", price: 250 },
  melon: { kind: "standard", name: "수박 배트", price: 300 },
  wave: { kind: "standard", name: "파도 배트", price: 450 },
  bolt: { kind: "torpedo", name: "번개 배트", price: 600 },
  nacre: { kind: "standard", name: "자개 배트", price: 700 },
  flame: { kind: "heavy", name: "불꽃 배트", price: 800 },
  galaxy: { kind: "light", name: "은하 배트", price: 1100 },
  dokkaebi: { kind: "heavy", name: "도깨비 방망이", price: 1300 },
  gold: { kind: "heavy", name: "황금 배트", price: 1500 },
  tiger: { kind: "heavy", name: "호랑이 배트", price: 0 },
  firework: { kind: "light", name: "폭죽 배트", price: 0 },
} satisfies Record<string, { kind: BatKind; name: string; price: number }>;
/** 새로 나온 배트. 다음에 배트를 더할 때 바꾼다 */
export const FRESH: string[] = ["tiger", "firework"];
export type ShopId = keyof typeof SHOP;
/** 코인으로는 못 사고 도전과제로만 얻는 배트 */
export const PRIZES: string[] = ["tiger", "firework"];
export type BatId = BatKind | ShopId;
export const BAT_IDS = [...Object.keys(BATS), ...Object.keys(SHOP)] as BatId[];
export const inShop = (id: unknown): id is ShopId => typeof id === "string" && Object.hasOwn(SHOP, id);
export const kindOf = (id: BatId): BatKind => (inShop(id) ? SHOP[id].kind : id);
/** 금속 배트는 여럿이 겨루는 데서 쓰지 않는다 */
export const woodSkin = (id: BatId): BatId => (kindOf(id) === "metal" ? "standard" : id);
