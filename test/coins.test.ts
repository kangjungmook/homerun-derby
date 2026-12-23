import { expect, it } from "vitest";
import { BAT_IDS, PAY, SHOP, bat, buy, coins, earn, kindOf, owns, skin } from "../src/coins";
import { BATS } from "../src/config";
import { save } from "../src/store";

it("코인을 모아 배트를 산다. 모자라면 못 사고, 같은 배트를 두 번 사지 않는다", () => {
  expect(coins()).toBe(0);
  expect(earn([["완주", 10], ["홈런 0개", 0]], "a")).toEqual({ total: 10 + PAY.daily, why: `완주 10, 오늘 첫 경기 ${PAY.daily}` });
  expect(earn([["완주", 10]], "a").total).toBe(10); // 같은 날에는 첫 경기 몫이 없다
  expect(buy("blossom")).toBe(false);
  save("bat", "blossom");
  expect(skin()).toBe("standard"); // 사지 않은 배트는 쥘 수 없다
  earn([["연습", SHOP.blossom.price]], "a");
  const had = coins();
  expect(buy("blossom")).toBe(true);
  expect(coins()).toBe(had - SHOP.blossom.price);
  expect(buy("blossom")).toBe(false);
  expect([owns("blossom"), skin(), bat()]).toEqual([true, "blossom", "light"]);
});
it("파는 배트도 모두 있는 종류의 성능을 쓴다", () => {
  for (const id of BAT_IDS) expect(BATS[kindOf(id)], id).toBeDefined();
});
