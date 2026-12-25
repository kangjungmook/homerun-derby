import { describe, expect, it } from "vitest";
import { taps } from "../src/buzz";
import { BODY_BAT, CONFIG, LEVELS } from "../src/config";
import { makeSwing } from "../src/gesture";
import { createReader, dpsOf, LIGHT, SENSE, tipKmh, type Cut } from "../src/motion";
import { resolveSwing } from "../src/sim/contact";
import { BLOW, blowFar, flyPath, parseBlows, powerOf, shortest, stageOf, type Blow } from "../src/blow";
import { makePitches } from "../src/sim/pitch";

/** 60Hz로 종 모양의 스윙을 넣는다 */
function play(swings: [at: number, top: number, wide: number][], end = 3000, sense = SENSE) {
  const r = createReader(sense), cuts: (Cut & { told: number })[] = [];
  for (let t = 0; t < end; t += 1000 / 60) {
    const c = r.feed({ t, dps: 20 + swings.reduce((s, [at, top, wide]) => s + top * Math.exp(-(((t - at) / wide) ** 2)), 0) });
    if (c) cuts.push({ ...c, told: t });
  }
  return { cuts, r };
}

describe("폰 스윙 읽기", () => {
  it("가장 빠른 순간을 찾아 곧바로 알린다", () => {
    for (const [top, wide] of [[800, 70], [1300, 90], [2000, 110]]) {
      const { cuts } = play([[1000, top, wide]]);
      expect(cuts).toHaveLength(1);
      expect(Math.abs(cuts[0].at - 1000)).toBeLessThan(45);
      expect(cuts[0].told - cuts[0].at).toBeLessThan(75);
    }
  });
  it("자세를 잡거나 뒤로 당기는 움직임은 스윙이 아니다", () => {
    expect(play([[600, 300, 200], [1500, 420, 120]]).cuts).toHaveLength(0);
    expect(play([[700, 400, 120], [1300, 1400, 80]]).cuts).toHaveLength(1);
  });
  it("멈췄다가 다시 휘두르면 또 읽고, 가만히 든 시간을 잰다", () => {
    const { cuts, r } = play([[600, 1200, 80], [1800, 1200, 80]]);
    expect(cuts).toHaveLength(2);
    expect(r.stillFor(3000)).toBeGreaterThan(900);
  });
  it("자이로가 없으면 힘으로 구하고, 값이 없으면 null", () => {
    expect(dpsOf({ rotationRate: { alpha: 300, beta: 400, gamma: 0 }, acceleration: null })).toBe(500);
    expect(dpsOf({ rotationRate: null, acceleration: { x: 200, y: 0, z: 0 } })).toBeGreaterThan(900);
    expect(dpsOf({ rotationRate: { alpha: null, beta: null, gamma: null }, acceleration: { x: null, y: null, z: null } })).toBeNull();
    expect(tipKmh(1300)).toBeGreaterThan(110);
  });
});

it("온 힘으로 제때 휘두르면 홈런, 살살 휘두르거나 많이 어긋나면 아니다", () => {
  const c = structuredClone(CONFIG);
  Object.assign(c.pitch, LEVELS.easy.pitch, BODY_BAT.pitch);
  Object.assign(c.swing, LEVELS.easy.swing, BODY_BAT.swing);
  Object.assign(c.input, BODY_BAT.input);
  const rate = (off: number, dps: number) => {
    const all = [1, 2, 3, 4].flatMap((s) => makePitches(s, c)).map((p) => resolveSwing(p, makeSwing(p, { at: p.plateSec * 1000 + off, deg: 0, speed: ((dps / SENSE.full) * c.swing.fullSpeed) / c.input.power, pull: BODY_BAT.pull }, c), c).outcome);
    return all.filter((o) => o === "homerun").length / all.length;
  };
  expect(makePitches(1, c)).toHaveLength(5);
  expect(rate(0, 1300)).toBeGreaterThan(0.9);
  expect(rate(70, 1300)).toBeGreaterThan(0.8);
  expect(rate(-140, 1300)).toBeLessThan(0.2);
  expect(rate(0, 650)).toBeLessThan(0.1);
});

it("아이폰에서는 길게 울릴 것을 여러 번 톡톡 친다", () => {
  expect(taps([12])).toEqual([0]);
  expect(taps([60, 40, 20])).toEqual([0, 28, 56, 100]);
});

describe("모았다가 한 방", () => {
  const hit = (late: number, dps = 1000, charge = 1): Blow => ({ charge, late, dps });
  const four = (b: Blow) => [b, b, b, b];
  it("살살 휘둘러도 한 번으로 읽고, 가만히 들고 있으면 읽지 않는다", () => {
    expect(play([[600, 520, 90], [1800, 900, 80]], 3000, LIGHT).cuts).toHaveLength(2);
    expect(play([[600, 200, 60], [1200, 280, 90]], 3000, LIGHT).cuts).toHaveLength(0);
  });
  it("가득 찬 순간이 가장 세고, 이르거나 늦으면 약하다", () => {
    expect(powerOf(hit(0))).toBe(1);
    expect(powerOf(hit(400))).toBeGreaterThan(powerOf(hit(700)));
    expect(powerOf(hit(0, 1000, 0.99))).toBeLessThan(0.8);
    expect(powerOf(hit(9000))).toBeCloseTo(0.4);
    expect(powerOf(null)).toBe(0);
  });
  it("세게 휘두르는 것보다 제때 치는 것이 이긴다", () => expect(powerOf(hit(200, 450))).toBeGreaterThan(powerOf(hit(700, 3000))));
  it("잘 모을수록 멀리 가고, 마지막을 치지 않으면 날아가지 않는다", () => {
    expect(blowFar(four(hit(0, 9999)))).toBe(210);
    expect(blowFar(four(hit(400)))).toBeGreaterThan(BLOW.gone);
    expect(blowFar(four(hit(0, 1000, 0.6)))).toBeLessThan(BLOW.homer);
    expect(blowFar([hit(0), hit(0), hit(0), null])).toBe(0);
    expect([0, 1, 3].map(stageOf)).toEqual([0, 1, 2]);
  });
  it("서버는 있을 수 없는 기록을 받지 않는다", () => {
    expect(parseBlows(four(hit(300)))).toHaveLength(4);
    for (const bad of [null, {}, [hit(0)], four({ charge: 2, late: 0, dps: 900 }), four({ charge: 0.5, late: 100, dps: 900 }), four({ charge: 1, late: NaN, dps: 900 }), four({ charge: 1, late: 0, dps: 1e9 }), ["1", "2", "3", "4"]]) expect(parseBlows(bad)).toBeNull();
    expect(shortest(four(hit(0)))).toBe(4 * 1400 + 3 * 1100);
  });
  it("얼굴은 친 곳에서 떠나 적힌 거리에 떨어진다", () => {
    expect(flyPath(150, 0, 0.1, [0, 1, 0], 6)).toEqual([0, 1, 0]);
    const [x, y, z] = flyPath(150, 1, 0.1, [0, 1, 0], 6);
    expect(Math.hypot(x, z)).toBeCloseTo(150);
    expect(y).toBeCloseTo(6);
  });
});
