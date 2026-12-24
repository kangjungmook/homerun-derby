import { expect, test } from "vitest";
import { CONFIG as C, swingWith } from "../src/config";
import { boosted, boostFor } from "../src/power";
import { resolveSwing } from "../src/sim/contact";
import { playGame } from "../src/sim/game";
import { makePitches, type Pitch } from "../src/sim/pitch";
import { gains, goesOn, playRanked, points, RANKED } from "../src/sim/ranked";

const hr = (distance: number) => ({ outcome: "homerun" as const, distance });
const out = { outcome: "fly" as const, distance: 60 };
/** 한가운데를 정확히 맞혀 넘기는 스윙 */
const hit = (p: Pitch) => ({ t: Math.round(p.plateSec * 10000), x: Math.round(p.plateX * 1000), y: Math.round(p.plateY * 1000) - 25, a: 0, s: 9000 });
const swings = (seed: number, n: number) => makePitches(seed, C, n).map(hit);

test("홈런 거리가 점수이고, 이어 치면 더 붙다가 cap에서 멈춘다", () => {
  expect(points([hr(123.4), out, hr(120.6)])).toBe(123 + 121);
  expect(points([hr(120), hr(120), hr(120)])).toBe(360 + 20 + 40);
  expect(gains(Array(8).fill(hr(100))).map((g) => g.bonus)).toEqual([0, 20, 40, 60, 80, 100, 100, 100]);
  expect(points([out, out])).toBe(0);
});

test("넘어가지 않아도 80m를 넘긴 페어 타구는 거리의 절반을 받고, 연속 홈런은 끊긴다", () => {
  const far = (outcome: "fly" | "liner" | "foul", distance: number) => ({ outcome, distance });
  expect(points([far("fly", 110), far("liner", 80), far("fly", 79.9), far("foul", 120)])).toBe(55 + 40);
  expect(points([hr(120), far("fly", 100), hr(120)])).toBe(120 + 50 + 120);
});

test("마지막 공부터는 홈런을 치는 동안만 이어진다", () => {
  expect(goesOn(Array(9).fill(out), 10)).toBe(true);
  expect(goesOn(Array(10).fill(out), 10)).toBe(false);
  expect(goesOn([...Array(9).fill(out), hr(120)], 10)).toBe(true);
  expect(goesOn(Array(RANKED.max).fill(hr(120)), 10)).toBe(false);
});

test("공을 더 던져도 앞의 10구는 그대로다", () => {
  expect(makePitches(74, C, 14).slice(0, 10)).toEqual(makePitches(74, C));
});

test("10구만 친 판은 지금까지와 같은 결과다", () => {
  const i = swings(74, 10);
  const a = playGame(74, i, C);
  const b = playRanked(74, i, C);
  expect([b.homeRuns, b.best]).toEqual([a.homeRuns, a.best]);
  expect(b.points).toBe(points(a.results));
});

test("끝난 판에 공을 더 보내거나 너무 많이 보내면 받지 않는다", () => {
  const i = swings(74, 11);
  expect(playRanked(74, i, C).results[9].outcome).toBe("homerun");
  expect(() => playRanked(74, [...i.slice(0, 9), null, i[10]], C)).toThrow();
  expect(() => playRanked(74, i.slice(0, 9), C)).toThrow();
  expect(() => playRanked(74, swings(74, 31), C)).toThrow();
});

test("능력 랭킹전은 앞의 결과로 정해지는 능력을 공마다 걸고, 그냥 랭킹전에는 걸지 않는다", () => {
  const i = swings(74, 10);
  const plain = playRanked(74, i, C, "standard");
  const able = playRanked(74, i, C, "standard", "melon");
  const changed = able.results.map((r, n) => r.distance !== plain.results[n].distance);
  expect(changed).toEqual(changed.map((_, n) => n % 3 === 2)); // 수박은 세 번째 공마다
  // 화면이 공마다 계산한 것과 같다
  const swing = swingWith(C.swing, "standard");
  const done: typeof able.results = [];
  makePitches(74, C, 10).forEach((p, n) => {
    const b = boostFor("melon", done.map((r) => r.outcome), p.plateX);
    done.push(resolveSwing(p, i[n], { ...C, swing: b ? boosted(swing, b) : swing }));
  });
  expect(able.results).toEqual(done);
});
