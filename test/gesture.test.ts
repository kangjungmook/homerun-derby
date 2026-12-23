import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config";
import { readSwing, track, type Touch } from "../src/gesture";
import { resolveSwing } from "../src/sim/contact";
import { rng } from "../src/sim/math";
import { throwPitch } from "../src/sim/pitch";

const p = throwPitch("fastball", 110, 0.1, 0.8, C);
const plate = p.plateSec * 1000;
/** low까지 당겨 멈췄다가, 공이 올 때(ms만큼 어긋나게) speed로 deg 방향을 향해 민다. 60Hz로 읽는다 */
function swipe({ low = 0.4, ms = 0, dx = 0, speed = 6, deg = 0, stop = 9 } = {}) {
  const path: Touch[] = [];
  const [ux, uy] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  const need = ((p.plateY - low) / uy / speed) * 1000;
  track(path, { t: plate - 900, x: 0, y: 0.8 });
  track(path, { t: plate - 850, x: 0, y: low });
  for (let t = 0; ; t += 16.7) {
    const d = (speed * (t - need)) / 1000; // 공까지 남은 거리
    track(path, { t: plate + ms - need + t, x: p.plateX + dx + d * ux, y: p.plateY + d * uy });
    const at = path.at(-1)!;
    const s = readSwing(path, p.plateY, C) ?? (at.y > stop ? readSwing(path, p.plateY, C, true) : null);
    if (s) return resolveSwing(p, s, C);
    if (at.y > 1.4 || at.y > stop) return null;
  }
}

it("제때 공을 지나면 맞고, 민 방향으로 날아간다", () => {
  const r = swipe()!;
  expect(Math.abs(r.timingMs!)).toBeLessThan(1);
  expect(Math.abs(r.missX!)).toBeLessThan(0.005);
  expect(r.outcome).toBe("homerun");
  expect(swipe({ deg: -25 })!.sprayDeg).toBeCloseTo(-25, 0);
  expect(swipe({ deg: 25 })!.sprayDeg).toBeCloseTo(25, 0);
  expect(swipe({ deg: 55 })!.outcome).toBe("foul");
});

it("얕게 당기면 낮게, 깊게 당기면 높게 뜬다", () => {
  expect([0.65, 0.55, 0.4, 0.1].map((low) => swipe({ low })!.outcome)).toEqual(["grounder", "liner", "homerun", "fly"]);
});

it("빠르게 밀수록 세게 맞는다", () => {
  const v = [1.5, 3, 5, 9].map((speed) => swipe({ speed })!.exitKmh);
  expect(v[0]).toBeLessThan(v[1]);
  expect(v[1]).toBeLessThan(v[2]);
  expect(v[3]).toBeCloseTo(v[2], 0);
});

it("때나 자리가 크게 어긋나면 헛스윙이고, 천천히 움직이면 스윙이 아니다", () => {
  expect(swipe({ ms: 100 })!.outcome).toBe("whiff");
  expect(swipe({ dx: 0.35 })!.outcome).toBe("whiff");
  expect(swipe({ speed: 0.5 })).toBeNull();
  expect(swipe({ low: 0.79 })).toMatchObject({ outcome: "whiff" }); // 공보다 위를 휘둘렀다
});

it("공 바로 앞에서 튕기듯 떼도 친 것으로 본다", () => {
  expect(swipe({ stop: 0.6 })!.outcome).toBe("homerun");
  expect(swipe({ stop: 0.45, speed: 1.5 })).toBeNull();
});

it("사람처럼 손이 흔들려도 결과가 골고루 나온다", () => {
  const r = rng(5);
  const gauss = () => (r() + r() + r() + r() + r() + r() - 3) * 1.414;
  const count: Record<string, number> = {};
  const N = 1500;
  for (let i = 0; i < N; i++) {
    const s = swipe({ low: 0.42 + gauss() * 0.09, ms: gauss() * 35, dx: gauss() * 0.07, deg: gauss() * 12, speed: Math.max(1.5, 4.5 + gauss() * 1.5) });
    const k = s?.outcome ?? "take";
    count[k] = (count[k] ?? 0) + 1;
  }
  console.log("밀어 치기 분포", count);
  expect(count.homerun / N).toBeGreaterThan(0.12);
  expect(count.homerun / N).toBeLessThan(0.45);
  expect(count.whiff / N).toBeGreaterThan(0.03);
  expect((count.take ?? 0) / N).toBeLessThan(0.02);
});
