import { BATS, type BatKind } from "./config";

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
/** 금속 배트는 여럿이 겨루는 데서 쓰지 않는다 */
export const woodSkin = (id: BatId): BatId => (kindOf(id) === "metal" ? "standard" : id);
