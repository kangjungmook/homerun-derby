import { expect, it } from "vitest";
import { CONFIG as C, LEVELS } from "../src/config";
import { isStrike } from "../src/sim/duel";
import { RUSH, rushBonus, rushPitch, rushScore } from "../src/sim/rush";

it("이어서 친 홈런일수록 점수가 크고, 끊기면 1점부터 다시 센다", () => {
  expect(rushScore([])).toEqual({ points: 0, homeRuns: 0, longest: 0, streak: 0 });
  expect(rushScore(["homerun", "homerun", "homerun", "fly", "homerun"])).toEqual({ points: 1 + 2 + 3 + 1, homeRuns: 4, longest: 3, streak: 1 });
  expect(rushScore(Array(7).fill("homerun")).points).toBe(1 + 2 + 3 + 4 + 5 + 5 + 5);
});

it("같은 시드면 같은 공이고, 갈수록 빨라지며, 언제나 칠 수 있는 곳으로 온다", () => {
  expect(rushPitch(9, 12, C)).toEqual(rushPitch(9, 12, C));
  expect(rushPitch(9, 12, C).path).not.toEqual(rushPitch(10, 12, C).path);
  for (let n = 0; n < 40; n++) expect(rushPitch(9, n, C).type).toBe("fastball");
  const mean = (from: number) => Array.from({ length: 10 }, (_, i) => rushPitch(3, from + i, C).kmh).reduce((a, b) => a + b) / 10;
  expect(mean(30)).toBeGreaterThan(mean(3) + 10);
  for (const l of Object.values(LEVELS))
    for (let n = 0; n < 60; n++) expect(isStrike(rushPitch(5, n, { ...C, pitch: { ...C.pitch, ...l.pitch } }), C), `${n}구`).toBe(true);
});

it("모든 공을 홈런으로 만들어도 끝난다", () => {
  let [left, n] = [RUSH.startSec, 0];
  while (left > 0 && n < 1000) {
    left += rushBonus(n) - RUSH.windupMs / 1000 - rushPitch(1, n, C).plateSec;
    n++;
  }
  expect(n).toBeGreaterThan(40);
  expect(n).toBeLessThan(100);
});
