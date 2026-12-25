import { beforeEach, expect, it } from "vitest";
import { coins, everything, forSale, SHOP, STREAKS, type ShopId, lent, openAll, owns, buy, PRIZES } from "../src/coins";
import { FACES, FREE_FACES } from "../src/face";
import { claim, count, feats, fresh, hasFace, readyCount } from "../src/feats";
import { earnedFace, QUESTS } from "../src/quest";
import { save } from "../src/store";
import { BOSSES } from "../src/sim/boss";

beforeEach(() => {
  for (const k of ["claimed", "told", "owned"]) save(k, []);
  for (const k of ["coins", "beaten"]) save(k, 0);
  save("feats", {});
  save("google", false);
  openAll(false);
});
it("기록이 닿으면 보상을 한 번만 받는다", () => {
  const first = QUESTS[0];
  expect(claim(first)).toBe(false);
  count({ homers: 1, best: 120, won: null });
  expect([readyCount(), fresh().map((q) => q.id), fresh()]).toEqual([1, ["hr1"], []]);
  expect([claim(first), claim(first), coins()]).toEqual([true, false, first.coin]);
});
it("도전과제 배트와 그림은 받아야 쓰고, 코인으로 사거나 빌릴 수 없다", () => {
  save("coins", 99999);
  expect(PRIZES.map((id) => buy(id as "tiger"))).toEqual([false, false]);
  for (let d = 0; d < 30; d++) expect(PRIZES).not.toContain(lent(d * 86_400_000));
  save("beaten", BOSSES.length);
  expect(owns("tiger")).toBe(false);
  expect(claim(QUESTS.find((q) => q.bat === "tiger")!)).toBe(true);
  expect(owns("tiger")).toBe(true);
  expect([hasFace(11), hasFace(12)]).toEqual([true, false]);
  count({ homers: 3, best: 146, won: null });
  claim(QUESTS.find((q) => q.face === 12)!);
  expect(hasFace(12)).toBe(true);
});
it("모든 도전에는 보상이 하나씩 있고, 움직이는 그림과 도전과제 배트는 모두 어딘가에 걸려 있다", () => {
  for (const q of QUESTS) expect([q.coin, q.bat, q.face].filter((v) => v !== undefined), q.id).toHaveLength(1);
  expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
  expect(QUESTS.flatMap((q) => q.face ?? []).sort()).toEqual(FACES.map((_, i) => i).slice(FREE_FACES));
  expect(QUESTS.flatMap((q) => q.bat ?? []).sort()).toEqual([...PRIZES].sort());
  expect((Object.keys(SHOP) as ShopId[]).filter((id) => !forSale(id)).sort()).toEqual([...PRIZES, ...STREAKS.map((s) => s.bat)].sort()); // 팔지 않는 배트는 얻을 길이 하나씩 있다
  expect(QUESTS.filter((q) => q.stat === "boss" && q.face !== undefined)).toEqual([]); // 서버가 확인하지 못한다
  expect(QUESTS.find((q) => q.id === "bossAll")!.goal).toBe(BOSSES.length);
  const p = { games: 1, homers: 0, paid: 0, best: 144.9, most: 0, won: 0, lost: 0, ab: 0, hits: 0 };
  expect([earnedFace(3, p), earnedFace(12, p), earnedFace(12, { ...p, best: 145 })]).toEqual([true, false, true]);
});
it("개발자 계정은 서버가 확인한 동안에만 모두 열리고, 실제 코인은 그대로다", () => {
  save("coins", 30);
  openAll(true);
  expect(everything()).toBe(false); // 로그인하지 않았다
  save("google", true);
  expect([coins(), owns("tiger"), owns("gold")]).toEqual([9_999_999, true, true]);
  openAll(false);
  expect([coins(), owns("gold")]).toEqual([30, false]);
  expect(feats()).toHaveLength(QUESTS.length);
});
