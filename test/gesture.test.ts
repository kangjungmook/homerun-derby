import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config";
import { again, letGo, makeSwing, readSwing, track, type Touch } from "../src/gesture";
import { resolveSwing } from "../src/sim/contact";
import { realSwing } from "../src/sim/inning";
import { rng } from "../src/sim/math";
import { makePitches, throwPitch, type Pitch } from "../src/sim/pitch";

const mid = throwPitch("fastball", 110, 0.05, 0.8, C);
/** 아무 데서나 pull만큼 당겨 멈췄다가, ms만큼 어긋나게 speed까지 빨라지며 deg 방향으로 휘두른다. 60Hz로 읽는다 */
function swipe({ p = mid as Pitch, pull = 0.9, ms = 0, speed = 6, deg = 0, x = 0, y = 0.8, stop = 9, phase = 0, c = C } = {}) {
  const path: Touch[] = [];
  const start = p.plateSec * 1000 + ms - C.input.swingMs;
  track(path, { t: start - 1500, x, y });
  track(path, { t: start - 1450, x, y: y - pull });
  const [ux, uy] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  for (let t = phase; t < 700; t += 16.7) {
    const s = t / 1000;
    const d = Math.min(stop, s < 0.04 ? (speed * s * s) / 0.08 : speed * (s - 0.02)); // 40ms 동안 빨라진다
    track(path, { t: start + t, x: x + d * ux, y: y - pull + d * uy });
    const hit = readSwing(path, c) ?? (d >= stop ? readSwing(path, c, true) : null);
    if (hit) return resolveSwing(p, makeSwing(p, hit, c), c);
    if (d >= stop) return null;
  }
  return null;
}

it("제때 휘두르면 화면 어디서든 똑같이 맞고, 민 방향으로 날아간다", () => {
  const r = swipe()!;
  expect(Math.abs(r.timingMs!)).toBeLessThan(17);
  expect(r.outcome).toBe("homerun");
  expect(swipe({ x: -0.6, y: 0.3 })).toEqual(r);
  expect(swipe({ deg: -25 })!.sprayDeg - r.sprayDeg).toBeCloseTo(-25, 0);
  expect(swipe({ deg: 58 })!.outcome).toBe("foul");
});

it("깊이 당겨도 높이 뜨기만 하지 않는다", () => {
  const deg = [0.1, 0.6, 0.9, 1.4].map((pull) => swipe({ pull })!.launchDeg);
  expect(deg[0]).toBeLessThan(deg[1]);
  expect(deg[1]).toBeLessThan(deg[2]);
  expect(deg[3]).toBeLessThan(32);
});

it("빠르게 휘두를수록 세게 맞고, 천천히 움직이면 스윙이 아니다", () => {
  const v = [1.6, 3, 5].map((speed) => swipe({ speed })!.exitKmh);
  expect(v[0]).toBeLessThan(v[1]);
  expect(v[1]).toBeLessThan(v[2]);
  expect(swipe({ speed: 0.6 })).toBeNull();
});

it("때가 크게 어긋나거나 존을 크게 벗어난 공은 헛스윙이다", () => {
  expect(swipe({ ms: 110 })!.outcome).toBe("whiff");
  expect(swipe({ ms: -110 })!.outcome).toBe("whiff");
  expect(swipe({ p: throwPitch("slider", 110, 0.42, 0.8, C) })!.outcome).toBe("whiff");
  expect(swipe({ p: throwPitch("curve", 100, 0, 0.3, C) })!.outcome).toBe("whiff");
  expect(swipe({ p: throwPitch("fastball", 110, 0.22, 0.6, C) })!.outcome).not.toBe("whiff");
});

it("짧게 튕기고 떼도 친 것으로 본다", () => {
  expect(swipe({ stop: 0.1 })!.flight).not.toBeNull();
  expect(swipe({ stop: 0.04 })).toBeNull();
});

it("다시 휘두를 틈이 있는 헛스윙만 무른다", () => {
  const plate = mid.plateSec * 1000;
  expect(again(mid, -50, C)).toBe(true); // 공이 오기 전
  expect(again(mid, 100, C)).toBe(true);
  expect(again(mid, plate - 200, C)).toBe(false); // 다시 휘두르기에는 늦었다
  expect(again(mid, plate, C)).toBe(false);
  // 무른 스윙은 그대로 두면 언제나 헛스윙이다
  for (let at = 0; again(mid, at, C); at += 5) expect(resolveSwing(mid, makeSwing(mid, { at, deg: 0, speed: 6, pull: 0.6 }, C), C).outcome).toBe("whiff");
});

/** 손이 사람처럼 흔들릴 때의 결과 비율. sd는 타이밍의 흔들림 (ms) */
function spread(sd: number, c = C) {
  const r = rng(5);
  const gauss = () => (r() + r() + r() + r() + r() + r() - 3) * 1.414;
  const n: Record<string, number> = { take: 0, whiff: 0, foul: 0, grounder: 0, liner: 0, fly: 0, homerun: 0 };
  const N = 250;
  for (let i = 0; i < N; i++) {
    const p = throwPitch("fastball", 100 + r() * 28, (r() - 0.5) * 0.4, 0.64 + r() * 0.34, c);
    const s = swipe({ p, c, pull: Math.max(0.1, 0.6 + gauss() * 0.2), ms: gauss() * sd - 8, deg: gauss() * 12, speed: Math.max(1.2, 4.5 + gauss() * 1.5), phase: r() * 16.7 });
    n[s?.outcome ?? "take"] += 1 / N;
  }
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, Math.round(v * 100)]));
}
it("사람처럼 흔들려도 골고루 나오고, 뜬공으로 쏠리지 않는다", () => {
  const real = { ...C, swing: realSwing(C.swing, C, "standard") };
  const [a, good, bad, nine] = [spread(35), spread(20), spread(55), spread(35, real)];
  console.log("보통", a, "\n잘 침", good, "\n서툼", bad, "\n실전", nine);
  expect(a.take).toBeLessThan(2);
  expect(a.homerun).toBeGreaterThan(8);
  expect(a.homerun).toBeLessThan(20);
  expect(good.homerun).toBeGreaterThan(a.homerun);
  expect(bad.whiff).toBeGreaterThan(a.whiff);
  for (const n of [a, nine]) expect(n.fly).toBeLessThan(n.liner + n.grounder);
});

/** pull만큼 당기고 있다가 ms만큼 어긋나게 손을 뗀다 */
function lift(pull: number, ms = 0, p = mid as Pitch) {
  const path: Touch[] = [];
  track(path, { t: 0, x: 0, y: 0.8 });
  if (pull) track(path, { t: 100, x: 0, y: 0.8 - pull });
  return resolveSwing(p, makeSwing(p, letGo(path, p.plateSec * 1000 + ms, C), C), C);
}

it("손을 떼면 스윙하고, 당길수록 세게 맞는다. 힘껏 휘두른 스윙보다는 약하다", () => {
  const [none, half, whole] = [0, 0.3, 0.9].map((pull) => lift(pull));
  expect(none.outcome).not.toBe("homerun");
  expect(none.exitKmh).toBeLessThan(half.exitKmh);
  expect(half.distance).toBeLessThan(whole.distance);
  expect(whole.exitKmh).toBeLessThan(swipe()!.exitKmh);
  expect(lift(0.9, 110).outcome).toBe("whiff");
  expect(lift(0.9, -110).outcome).toBe("whiff");
});

it("사람이 칠 때 손 떼기의 홈런 비율은 위로 휘두르기와 비슷하고, 잘 휘두르는 쪽을 넘지 못한다", () => {
  const share = (seed: number, sd: number, hit: (p: Pitch, ms: number, gauss: () => number) => { outcome: string } | null) => {
    const r = rng(seed);
    const gauss = () => (r() + r() + r() + r() + r() + r() - 3) * 1.414;
    const all = Array.from({ length: 40 }, (_, i) => makePitches(i + 1, C)).flat().map((p) => hit(p, gauss() * sd, gauss));
    return all.filter((x) => x?.outcome === "homerun").length / all.length;
  };
  // 손 떼기는 때만 맞추면 되므로 덜 어긋난다고 본다
  const off = share(3, 20, (p, ms) => lift(0.9, ms, p));
  const tap = share(3, 20, (p, ms) => lift(0, ms, p));
  const human = share(3, 28, (p, ms, g) => swipe({ p, ms: ms - 8, deg: g() * 12, speed: Math.max(1.2, 4.5 + g() * 1.5), pull: Math.max(0.1, 0.6 + g() * 0.2) }));
  const expert = share(3, 20, (p, ms) => swipe({ p, ms: ms - 8, speed: 6 }));
  console.log("홈런 비율", { tap, off, human, expert });
  expect(tap).toBeLessThan(off);
  expect(off).toBeGreaterThan(0.04);
  expect(off).toBeLessThan(human * 1.25);
  expect(off).toBeLessThan(expert * 0.6);
});
