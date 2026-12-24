import { expect, it } from "vitest";
import { BAT_IDS, PAY, SHOP, arm, arms, bat, buy, coins, earn, kindOf, lent, owns, skin } from "../src/coins";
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
it("오늘의 배트는 한국 시간 0시에 바뀌고, 황금 배트를 뺀 모두가 돌아가며 나온다", () => {
  const day = 86_400_000, noon = Date.parse("2026-12-24T12:00:00+09:00");
  expect(lent(Date.parse("2026-12-24T00:00:00+09:00"))).toBe(lent(Date.parse("2026-12-24T23:59:59+09:00")));
  const days = Array.from({ length: 9 }, (_, i) => lent(noon + i * day));
  expect(new Set(days).size).toBe(9);
  expect(days).not.toContain("gold");
});
it("능력전에는 가진 나무 배트와 오늘의 배트만 들고 나간다", () => {
  const now = Date.parse("2026-12-24T12:00:00+09:00"), next = now + 86_400_000;
  for (const k of ["owned", "bat", "arm"]) save(k, k === "owned" ? [] : "standard");
  expect(arms(BAT_IDS, now)).toEqual([lent(now), "standard", "light", "heavy", "torpedo"]);
  save("arm", lent(now));
  expect([arm(now), arm(next)]).toEqual([lent(now), lent(next)]); // 빌린 배트는 하루뿐이다
  save("arm", "metal");
  expect(arm(now)).toBe(lent(now));
  save("arm", "heavy");
  expect(arm(now)).toBe("heavy");
  save("owned", ["gold"]);
  save("arm", "gold");
  expect([arm(now), arms(BAT_IDS, now).includes("gold")]).toEqual(["gold", true]);
});
