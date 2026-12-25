import { beforeEach, expect, it } from "vitest";
import { BAT_IDS, buy, SHOP, STREAKS, coins, inShop, forSale, openAll, owns } from "../src/coins";
import { ALL_PAY, BOARD, DAYS, FULL, STAMPS, TASK_PAY, countDay, dailyDue, dayOf, gift, stamp, stamps, streak, takeTask, tasks } from "../src/daily";
import { save } from "../src/store";

const DAY = 86_400_000, noon = Date.parse("2026-12-25T12:00:00+09:00");
beforeEach(() => {
  for (const k of ["stamps", "today"]) save(k, {});
  save("owned", []);
  save("coins", 0);
  openAll(false);
});
it("날은 한국 시간 0시에 바뀐다", () => {
  const a = Date.parse("2026-12-25T23:59:59+09:00");
  expect([dayOf(a) === dayOf(noon), dayOf(a + 1000) - dayOf(a)]).toEqual([true, 1]);
});
it("도장은 하루에 한 번만 찍고, 폰의 날짜를 되돌려도 다시 찍지 못한다", () => {
  expect(stamp(noon)).toEqual({ n: 1, coin: STAMPS[0], bat: null, run: 1, won: [] });
  expect([stamp(noon + 1000), stamp(noon - DAY), coins()]).toEqual([null, null, STAMPS[0]]);
  expect(stamps(noon + DAY)).toEqual({ n: 1, open: true });
});
it("하루 이틀 빠져도 이어서 찍고, 일곱 번째에 가장 싼 없는 배트를 받는다. 그다음 날 새 판이 된다", () => {
  save("owned", ["blossom"]);
  let got = null;
  for (let i = 0; i < BOARD; i++) got = stamp(noon + i * 3 * DAY);
  expect(got).toEqual({ n: BOARD, coin: 0, bat: "snow", run: 1, won: [] });
  expect([owns("snow"), coins()]).toEqual([true, STAMPS.reduce((a, b) => a + b, 0)]);
  const end = noon + (BOARD - 1) * 3 * DAY;
  expect([stamps(end), stamps(end + DAY)]).toEqual([{ n: BOARD, open: false }, { n: 0, open: true }]);
  expect(stamp(end + DAY)?.n).toBe(1);
});
it("배트를 다 가졌으면 코인을 받고, 팔지 않는 배트는 주지 않는다", () => {
  save("owned", BAT_IDS.filter((id) => inShop(id) && forSale(id)));
  expect(gift()).toBe(null);
  save("stamps", { last: dayOf(noon) - 1, n: BOARD - 1 });
  expect(stamp(noon)).toEqual({ n: BOARD, coin: FULL, bat: null, run: 1, won: [] });
  expect(FULL).toBeLessThan(SHOP.gold.price);
});
it("하루도 빠지지 않아야 연속 출석 배트를 받고, 하루 빠지면 처음부터 센다", () => {
  save("coins", 99999);
  for (const s of STREAKS) expect(buy(s.bat)).toBe(false);
  for (let d = 0; d < 6; d++) expect(stamp(noon + d * DAY)?.won).toEqual([]);
  expect([streak(noon + 6 * DAY), streak(noon + 7 * DAY)]).toEqual([6, 0]); // 6일째 다음 날까지는 이어져 있다
  expect(stamp(noon + 7 * DAY)?.run).toBe(1);
  let got: string[] = [];
  for (let d = 8; d < 37; d++) got = [...got, ...stamp(noon + d * DAY)!.won.map((id) => `${id} ${streak(noon + d * DAY)}`)];
  expect(got).toEqual(["moon 7", "dragon 30"]);
  expect([owns("moon"), owns("dragon")]).toEqual([true, true]);
});
it("오늘의 도전은 끝낸 판으로 채우고 한 번씩만 받는다. 셋을 다 받으면 덤이 있고, 다음 날 처음부터 센다", () => {
  expect(takeTask(0, noon)).toBe(0);
  for (let i = 0; i < 3; i++) countDay({ homers: 4, best: 131, won: true }, noon);
  expect(tasks(noon).every((t) => t.ready)).toBe(true);
  expect(dailyDue(noon)).toBe(4); // 도장까지
  expect([0, 1, 1, 2].map((i) => takeTask(i, noon))).toEqual([TASK_PAY, TASK_PAY, 0, TASK_PAY + ALL_PAY]);
  expect(coins()).toBe(3 * TASK_PAY + ALL_PAY);
  expect(tasks(noon + DAY).map((t) => [t.done, t.got])).toEqual([[0, false], [0, false], [0, false]]);
});
it("날마다 다른 묶음이 나오고, 묶음마다 셋이다", () => {
  expect(new Set([0, 1, 2].map((d) => tasks(noon + d * DAY).map((t) => t.text).join())).size).toBe(DAYS.length);
  for (const d of DAYS) expect(d).toHaveLength(3);
});
