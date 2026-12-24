import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config";
import { again, aimSwing, guess, makeSwing, readSwing, steady, track, type Touch } from "../src/gesture";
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

/** 동그라미가 공에서 dx, dy만큼 벗어난 채 ms만큼 어긋나게 손을 뗀다 */
const aimed = (dx = 0, dy = 0, ms = 0, p = mid as Pitch) => resolveSwing(p, aimSwing(p, p.plateX + dx, p.plateY + dy, p.plateSec * 1000 + ms, C), C);

it("배트를 맞추고 떼면 넘어가고, 벗어난 만큼 빗맞는다", () => {
  expect(aimed().outcome).toBe("homerun");
  expect(aimed(0, C.input.aimLock * 0.99)).toEqual(aimed()); // 금색이면 정확히 맞춘 것과 같다
  expect(aimed(0, 0.1).launchDeg).toBeLessThan(aimed().launchDeg); // 공 위를 겨누면 구른다
  expect(aimed(0, -0.1).launchDeg).toBeGreaterThan(aimed().launchDeg);
  expect(aimed(0.2).exitKmh).toBeLessThan(aimed().exitKmh);
  for (const r of [aimed(0, 0.3), aimed(0, -0.3), aimed(0.6), aimed(0, 0, 110), aimed(0, 0, -110)]) expect(r.outcome).toBe("whiff");
});

it("손을 떼면서 밀린 것은 치지 않고, 맞춘 적 없는 조준은 봐주지 않는다", () => {
  const path: Touch[] = [];
  const [x, y] = [mid.plateX, mid.plateY];
  for (const [t, dx] of [[0, 0.4], [200, 0.1], [300, 0]]) track(path, { t, x: x + dx, y });
  expect(steady(path, mid, 600, C).x).toBe(x); // 멈춰 있다가 뗐다
  track(path, { t: 590, x: x + 0.12, y });
  expect(steady(path, mid, 600, C).x).toBe(x); // 떼기 직전에 밀렸다
  track(path, { t: 700, x: x + 0.12, y });
  expect(steady(path, mid, 700, C).x).toBe(x + 0.12); // 옮겨 놓고 한참 뒤에 뗐다
  expect(steady([{ t: 0, x, y: 0.8 }], mid, 500, C).y).toBe(0.8); // 한 번도 움직이지 않았다
});

it("휘는 공의 도착점은 다가올수록 제자리로 온다", () => {
  const off = [0, 0.5, 1].map((k) => Math.hypot(...guess(mid, k * mid.plateSec * 1000, [0.3, 0.2]).map((v, i) => v - [mid.plateX, mid.plateY][i])));
  expect(off[0]).toBeGreaterThan(off[1]);
  expect(off[2]).toBeCloseTo(0);
  const far = guess(mid, 0, [-0.56, 1.65]); // 커브. 전광판까지 올라가면 어디를 볼지 알 수 없다
  expect(Math.hypot(far[0] - mid.plateX, far[1] - mid.plateY)).toBeLessThan(0.45);
});

it("사람이 칠 때 두 방식의 홈런 비율이 비슷하고, 조준 실력이 결과를 가른다", () => {
  const pitches = Array.from({ length: 40 }, (_, i) => makePitches(i + 1, C)).flat();
  const share = (hit: (p: Pitch, gauss: () => number) => { outcome: string } | null) => {
    const r = rng(3);
    const gauss = () => (r() + r() + r() + r() + r() + r() - 3) * 1.414;
    return pitches.filter((p) => hit(p, gauss)?.outcome === "homerun").length / pitches.length;
  };
  const aim = (cm: number, ms: number) => share((p, g) => aimed((g() * cm) / 100, (g() * cm) / 100, g() * ms, p));
  const swiped = share((p, g) => swipe({ p, ms: g() * 28 - 8, deg: g() * 12, speed: Math.max(1.2, 4.5 + g() * 1.5), pull: Math.max(0.1, 0.6 + g() * 0.2) }));
  const [good, usual, rough] = [aim(2, 12), aim(6, 28), aim(10, 40)];
  expect(Math.abs(usual - swiped)).toBeLessThan(0.06);
  expect(good).toBeGreaterThan(usual * 2);
  expect(rough).toBeLessThan(usual * 0.6);
});

it("조준한 스윙은 늦으면 뜨고 이르면 깔리며, 정확한 타이밍은 웬만한 공을 넘긴다", () => {
  expect(aimed(0, 0, 25).launchDeg).toBeGreaterThan(aimed().launchDeg);
  expect(aimed(0, 0, -25).launchDeg).toBeLessThan(aimed().launchDeg);
  const pitches = Array.from({ length: 30 }, (_, i) => makePitches(i + 1, C)).flat();
  const share = (ms: number) => pitches.filter((p) => aimed(0, 0, ms, p).outcome === "homerun").length / pitches.length;
  expect(share(0)).toBeGreaterThan(0.8);
  for (const ms of [-27, 27]) expect(share(ms), `${ms}ms`).toBeLessThan(0.6);
});
