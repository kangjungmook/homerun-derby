import { BATS, type BatKind } from "./config";

/** 코인으로 여는 배트. 겉모습만 다르고 성능은 kind와 같아서, 코인이 많다고 랭킹전에서 유리하지 않다 */
export const SHOP = {
  blossom: { kind: "light", name: "벚꽃 배트", price: 200 },
  snow: { kind: "light", name: "눈꽃 배트", price: 250 },
  melon: { kind: "standard", name: "수박 배트", price: 300 },
  maple: { kind: "light", name: "단풍 배트", price: 350 },
  honey: { kind: "standard", name: "꿀벌 배트", price: 400 },
  wave: { kind: "standard", name: "파도 배트", price: 450 },
  bolt: { kind: "torpedo", name: "번개 배트", price: 600 },
  nacre: { kind: "standard", name: "자개 배트", price: 700 },
  flame: { kind: "heavy", name: "불꽃 배트", price: 800 },
  celadon: { kind: "standard", name: "청자 배트", price: 900 },
  neon: { kind: "torpedo", name: "네온 배트", price: 1000 },
  galaxy: { kind: "light", name: "은하 배트", price: 1100 },
  dokkaebi: { kind: "heavy", name: "도깨비 방망이", price: 1300 },
  gold: { kind: "heavy", name: "황금 배트", price: 1500 },
  tiger: { kind: "heavy", name: "호랑이 배트", price: 0 },
  firework: { kind: "light", name: "폭죽 배트", price: 0 },
  moon: { kind: "standard", name: "보름달 배트", price: 0 },
  dragon: { kind: "heavy", name: "청룡 배트", price: 0 },
} satisfies Record<string, { kind: BatKind; name: string; price: number }>;
/** 새로 나온 배트. 다음에 배트를 더할 때 바꾼다 */
export const FRESH: string[] = ["maple", "honey", "celadon", "neon", "moon", "dragon"];
export type ShopId = keyof typeof SHOP;
/** 코인으로는 못 사고 도전과제로만 얻는 배트 */
export const PRIZES: string[] = ["tiger", "firework"];
/** 하루도 빠지지 않고 출석한 날수로만 얻는 배트 */
export const STREAKS: { days: number; bat: ShopId }[] = [{ days: 7, bat: "moon" }, { days: 30, bat: "dragon" }];
/** 코인으로 살 수 있는가. 값이 0이면 도전과제나 연속 출석으로만 얻는다 */
export const forSale = (id: ShopId) => SHOP[id].price > 0;
export type BatId = BatKind | ShopId;
export const BAT_IDS = [...Object.keys(BATS), ...Object.keys(SHOP)] as BatId[];
export const inShop = (id: unknown): id is ShopId => typeof id === "string" && Object.hasOwn(SHOP, id);
export const kindOf = (id: BatId): BatKind => (inShop(id) ? SHOP[id].kind : id);
/** 금속 배트는 여럿이 겨루는 데서 쓰지 않는다 */
export const woodSkin = (id: BatId): BatId => (kindOf(id) === "metal" ? "standard" : id);
