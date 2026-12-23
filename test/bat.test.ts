import { expect, it } from "vitest";
import { BATS, CONFIG as C, swingWith, type BatKind } from "../src/config";
import { barrel, resolveSwing } from "../src/sim/contact";
import { playGame } from "../src/sim/game";
import { makePitches, throwPitch } from "../src/sim/pitch";

const kinds = Object.keys(BATS) as BatKind[];
const p = throwPitch("fastball", 125, 0, 0.8, C);
const hit = (bat: BatKind, ms = 0, dx = 0, dy = 0.02) => {
  const c = { ...C, swing: swingWith(C.swing, bat) };
  return resolveSwing(p, {
    t: Math.round((p.plateSec * 1000 + ms) * 10),
    x: Math.round((p.plateX - dx) * 1000), y: Math.round((p.plateY - dy) * 1000), a: 0, s: 5000,
  }, c);
};

it("나무 배트의 속도와 반발은 관성모멘트 공식에서 나온다", () => {
  // 회전속도는 (노브 기준 MOI)^-0.29에 비례 (Crisco-Greenwald, Fleisig 측정의 평균),
  // 충돌 효율 = (e - r) / (1 + r), r = 공 무게 * 거리^2 / MOI, e = 0.5
  const speed = (moi: number) => (1.493 * moi + 1610) ** -0.291;
  for (const k of ["standard", "light", "heavy", "torpedo"] as const) {
    const { moi } = BATS[k];
    const s = swingWith(C.swing, k);
    expect(s.batKmh, k).toBeCloseTo(C.swing.batKmh * (speed(moi) / speed(BATS.standard.moi)), 0);
    const r = (5.125 * 23.2 ** 2) / moi;
    expect(Math.abs(s.restitution - (0.5 - r) / (1 + r)), k).toBeLessThan(0.005);
  }
});

it("배트마다 결과가 다르다", () => {
  const row = kinds.map((k) => [k, hit(k).exitKmh.toFixed(1), hit(k).distance.toFixed(1), hit(k, 0, -0.15).exitKmh.toFixed(1), hit(k, 0, 0.15).exitKmh.toFixed(1)]);
  console.log("배트: 최고 속도, 비거리, 손잡이 쪽, 끝 쪽", row);
  expect(hit("heavy").exitKmh).toBeGreaterThan(hit("standard").exitKmh);
  expect(hit("standard").exitKmh).toBeGreaterThan(hit("light").exitKmh);
  const gain = (hit("metal").exitKmh - hit("standard").exitKmh) / 1.609;
  expect(gain).toBeGreaterThan(5);
  expect(gain).toBeLessThan(7);
  expect(hit("torpedo", 0, -0.15).exitKmh).toBeGreaterThan(hit("standard", 0, -0.15).exitKmh + 3); // 손잡이 쪽에 강하다
  expect(hit("torpedo", 0, 0.2).exitKmh).toBeLessThan(hit("standard", 0, 0.2).exitKmh); // 끝은 약하다
  expect(hit("light", 80).outcome).not.toBe("whiff"); // 가벼우면 늦어도 맞히고
  expect(hit("heavy", 70).outcome).toBe("whiff"); // 무거우면 헛친다
});

it("배럴 기준은 98mph 26~30도, 116mph 8~50도", () => {
  const at = (mph: number, deg: number) => barrel({ ...hit("standard"), outcome: "fly", exitKmh: mph * 1.609344, launchDeg: deg });
  expect([at(97, 28), at(98.1, 28), at(98.1, 24), at(116, 9), at(116, 49), at(116, 51)]).toEqual([false, true, false, true, true, false]);
});

it("서버 재계산에 배트가 반영된다", () => {
  const inputs = makePitches(1, C).map((q) => ({ t: Math.round(q.plateSec * 10000), x: Math.round(q.plateX * 1000), y: Math.round(q.plateY * 1000) - 20, a: 0, s: 5000 }));
  expect(playGame(1, inputs, C, "standard").best).not.toBe(playGame(1, inputs, C, "heavy").best);
});
