import { describe, expect, it } from "vitest";
import { CONFIG as C, LEVELS } from "../src/config";
import { launch, resolveSwing, type SwingInput } from "../src/sim/contact";
import { flyHit, step } from "../src/sim/flight";
import { playGame } from "../src/sim/game";
import { cos, RPM, rng, sin } from "../src/sim/math";
import { makePitches, throwPitch, type Pitch } from "../src/sim/pitch";

const hit = (kmh: number, deg: number, rpm: number, spray = 0) =>
  flyHit(launch(kmh, deg, spray, rpm, 0, [0, 0.8, 0]), C);

/** 오차를 지정해 스윙한다 */
const swing = (p: Pitch, ms: number, dx = 0, dy = 0): SwingInput => ({
  t: Math.round((p.plateSec * 1000 + ms) * 10),
  x: Math.round((p.plateX - dx) * 1000),
  y: Math.round((p.plateY - dy) * 1000), a: 0, s: 9000,
});

describe("타구 비행", () => {
  it("백스핀별 비거리가 Nathan의 표와 1.5m 안에서 같다 (103mph, 27도)", () => {
    const c = { ...C, park: { ...C.park, fenceLine: 200, fenceCenter: 200 } }; // 담장에 막히지 않게
    for (const [rpm, ft] of [[0, 336], [500, 368], [1000, 386], [1500, 395], [2000, 400], [2500, 403], [3000, 403]])
      expect(Math.abs(flyHit(launch(103 * 1.609344, 27, 0, rpm, 0, [0, 0.8, 0]), c).distance - ft * 0.3048), `${rpm}rpm`).toBeLessThan(1.5);
  });

  it("게임에서 나올 수 있는 최대 비거리는 약 135m", () => {
    let best = 0;
    const p = throwPitch("fastball", C.pitch.endKmh + 1.5, 0, 0.8, C);
    for (let dy = -0.02; dy <= 0.08; dy += 0.002)
      for (let ms = -40; ms <= 40; ms += 10)
        best = Math.max(best, resolveSwing(p, swing(p, ms, 0, dy), C).distance);
    console.log("최대 비거리", best.toFixed(1));
    expect(best).toBeGreaterThan(128);
    expect(best).toBeLessThan(145);
  });

  it("백스핀은 더 멀리, 톱스핀은 더 짧게", () => {
    expect(hit(160, 25, 2200).distance).toBeGreaterThan(hit(160, 25, 0).distance);
    expect(hit(160, 25, -2200).distance).toBeLessThan(hit(160, 25, 0).distance);
  });

  it("45도 밖은 파울, 낮은 타구는 담장을 못 넘는다", () => {
    expect(hit(160, 28, 2200, 50).fair).toBe(false);
    expect(hit(172, 28, 2200).homeRun).toBe(true);
    expect(hit(170, 6, 500).homeRun).toBe(false);
  });
});

describe("투구", () => {
  const pitches = Array.from({ length: 50 }, (_, s) => makePitches(s, C));

  it("같은 시드는 같은 10구, 다른 시드는 다른 10구", () => {
    expect(makePitches(7, C)).toEqual(makePitches(7, C));
    expect(makePitches(7, C)).not.toEqual(makePitches(8, C));
  });

  it("직구만 오고, 처음 3구는 느리며, 갈수록 고르게 빨라진다", () => {
    for (const ps of pitches) {
      expect(ps).toHaveLength(10);
      expect(ps.slice(0, 3).every((p) => p.type === "fastball" && p.kmh < 100)).toBe(true);
      expect(ps.every((p) => p.type === "fastball")).toBe(true);
      for (let i = 1; i < 10; i++) expect(ps[i].kmh, `${i + 1}구`).toBeGreaterThan(ps[i - 1].kmh - 3);
    }
  });

  it("폰으로 칠 수 있는 도달 시간이고 스트라이크 존에 들어온다", () => {
    const all = pitches.flat();
    const times = all.map((p) => p.plateSec);
    console.log("도달 시간", Math.min(...times).toFixed(2), "~", Math.max(...times).toFixed(2));
    for (const p of all) {
      expect(p.plateSec).toBeGreaterThan(0.5);
      expect(p.plateSec).toBeLessThan(0.95);
      expect(Math.abs(p.plateX)).toBeLessThan(C.pitch.targetHalfWidth + 0.005);
      expect(p.plateY).toBeGreaterThan(C.pitch.targetLow - 0.005);
      expect(p.plateY).toBeLessThan(C.pitch.targetHigh + 0.005);
    }
  });

  it("회전 방향대로 휜다", () => {
    const still = structuredClone(C);
    for (const t of Object.values(still.pitch.types)) t.rpm = 0;
    // 같은 출발 방향에서 회전 유무에 따른 도착점 차이는 조준 보정량으로 드러난다
    const vy = (type: "fastball" | "curve", c: typeof C) => throwPitch(type, 110, 0, 0.8, c).path[4];
    const vx = (type: "slider" | "changeup", c: typeof C) => throwPitch(type, 110, 0, 0.8, c).path[3];
    expect(vy("curve", C)).toBeGreaterThan(vy("curve", still)); // 떨어지니 높게 출발
    expect(vy("fastball", C)).toBeLessThan(vy("fastball", still));
    expect(vx("slider", C)).toBeLessThan(0); // 오른쪽으로 휘니 왼쪽으로 출발
    expect(vx("changeup", C)).toBeGreaterThan(0);
  });

  it("평균 구속에서 휘는 양이 2025 MLB 우투수 평균과 1.5cm 안에서 같다", () => {
    // [구종, mph, 좌우(+면 1루 쪽), 회전으로 뜨는 양] 인치
    const real = [["fastball", 95.1, -7.7, 15.8], ["sinker", 94, -15.1, 7.3], ["slider", 86.9, 4.2, 1.9],
      ["sweeper", 83.2, 13.9, 0.9], ["curve", 80.7, 9.1, -10.4], ["changeup", 86.7, -14.5, 4]] as const;
    const fly = (v: number, w: [number, number, number]) => {
      const b = { p: [0, 1.8, -16.6] as [number, number, number], v: [0, 0, v / 3.6] as [number, number, number], w };
      while (b.p[2] < 0) step(b, C.physics);
      return b.p;
    };
    for (const [type, mph, hb, ivb] of real) {
      const t = C.pitch.types[type];
      const a = fly(mph * 1.609, t.axis.map((n) => n * t.rpm * RPM) as [number, number, number]);
      const z = fly(mph * 1.609, [0, 0, 0]);
      expect(Math.hypot(a[0] - z[0] - hb * 0.0254, a[1] - z[1] - ivb * 0.0254), type).toBeLessThan(0.015);
    }
  });
});

describe("판정", () => {
  const p = throwPitch("fastball", 110, 0, 0.8, C);

  it("타이밍이 빠르면 왼쪽, 늦으면 오른쪽", () => {
    expect(resolveSwing(p, swing(p, -25), C).sprayDeg).toBeLessThan(-15);
    expect(resolveSwing(p, swing(p, 25), C).sprayDeg).toBeGreaterThan(15);
  });

  it("상하 어긋남과 타이밍에 따라 결과가 나뉜다", () => {
    const o = (ms: number, dx: number, dy: number) => resolveSwing(p, swing(p, ms, dx, dy), C);
    expect(o(0, 0, 0.025).outcome).toBe("homerun");
    expect(o(0, 0, 0.025).solid).toBe(true);
    expect(o(0, 0, -0.01).outcome).toBe("liner");
    expect(o(0, 0, -0.06).outcome).toBe("grounder");
    expect(o(0, 0, 0.1).outcome).toBe("fly");
    expect(o(60, 0, 0.02).outcome).toBe("foul");
    expect(o(100, 0, 0).outcome).toBe("whiff");
    expect(o(0, 0, 0.14).outcome).toBe("whiff");
    expect(resolveSwing(p, null, C).outcome).toBe("take");
  });

  it("사람 수준의 오차면 모든 결과가 골고루 나온다", () => {
    const r = rng(1);
    const gauss = () => (r() + r() + r() + r() + r() + r() - 3) * 1.414;
    const count: Record<string, number> = {};
    const N = 3000;
    const ps = makePitches(3, C);
    for (let i = 0; i < N; i++) {
      const q = ps[i % 10];
      const res = resolveSwing(q, swing(q, gauss() * 35, gauss() * 0.08, gauss() * 0.05), C);
      count[res.outcome] = (count[res.outcome] ?? 0) + 1;
    }
    console.log("분포", count);
    for (const k of ["whiff", "foul", "grounder", "liner", "fly", "homerun"])
      expect(count[k] / N, k).toBeGreaterThan(0.04);
    expect(Math.max(...Object.values(count)) / N).toBeLessThan(0.5);
  });
});

describe("재현성", () => {
  const inputs = makePitches(42, C).map((p, i) => (i === 4 ? null : swing(p, i * 6 - 25, 0.02, 0.02)));

  it("같은 시드, 같은 입력(JSON 왕복 포함)이면 결과가 완전히 같다", () => {
    const a = playGame(42, inputs, C);
    const b = playGame(42, JSON.parse(JSON.stringify(inputs)), structuredClone(C));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it("잘못된 입력은 거부한다", () => {
    expect(() => playGame(1.5, inputs, C)).toThrow();
    expect(() => playGame(42, inputs.slice(1), C)).toThrow();
    expect(() => playGame(42, inputs.map(() => ({ t: 1.5, x: 0, y: 800, a: 0, s: 9000 })), C)).toThrow();
    expect(() => playGame(42, inputs.map(() => ({ t: 1, x: 9000, y: 800, a: 0, s: 9000 })), C)).toThrow();
  });

  it("자체 sin/cos이 정확하고, sim은 엔진별로 다른 함수를 쓰지 않는다", () => {
    for (let x = -3.1; x < 3.1; x += 0.05) {
      expect(sin(x)).toBeCloseTo(Math.sin(x), 12);
      expect(cos(x)).toBeCloseTo(Math.cos(x), 12);
    }
    const src = import.meta.glob("../src/sim/*.ts", { query: "?raw", import: "default", eager: true });
    for (const [file, code] of Object.entries(src))
      expect((code as string).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""), file)
        .not.toMatch(/Math\.(sin|cos|tan|atan2?|exp|log|pow|hypot|random)|\*\*|Date\.|performance|three/);
  });
});

describe("난이도", () => {
  /** 타이밍 ±60ms, 높이 ±6cm로 고르게 흩어진 스윙이 담장을 넘는 비율 */
  const rate = (l: keyof typeof LEVELS) => {
    const c = { ...C, pitch: { ...C.pitch, ...LEVELS[l].pitch }, swing: { ...C.swing, ...LEVELS[l].swing } };
    let hr = 0, hit = 0, n = 0, far = 0;
    for (let seed = 0; seed < 12; seed++)
      for (const p of makePitches(seed, c))
        for (let ms = -60; ms <= 60; ms += 15)
          for (let dy = -0.06; dy <= 0.06; dy += 0.03) {
            const r = resolveSwing(p, swing(p, ms, 0, dy), c);
            n++;
            if (r.flight) hit++;
            if (r.outcome === "homerun") hr++;
            far = Math.max(far, r.distance);
          }
    return { hr: hr / n, hit: hit / n, far };
  };
  it("쉬울수록 잘 맞고 잘 넘어가며, 어려워도 비거리가 튀지 않는다", () => {
    const [e, n, h] = [rate("easy"), rate("normal"), rate("hard")];
    console.log("난이도", e, n, h);
    expect(e.hr).toBeGreaterThan(n.hr);
    expect(n.hr).toBeGreaterThan(h.hr);
    expect(h.hr).toBeGreaterThan(0);
    expect(h.far).toBeLessThan(155);
  }, 20_000);
});

it("땅볼은 튀어도 살아서 내야를 지나고, 외야에서 멈춘다", () => {
  const roll = (kmh: number) => {
    const { path } = flyHit(launch(kmh, -7, 5, 0, 0, [0, 0.8, 0]), C);
    let i = 0;
    while (i < path.length / 3 - 1 && -path[i * 3 + 2] < 36) i++;
    return { sec: i / 240, end: -path.at(-1)! };
  };
  expect(roll(160).sec).toBeLessThan(1.4);
  expect(roll(160).end).toBeGreaterThan(70);
  expect(roll(160).end).toBeLessThan(100);
  expect(roll(128).end).toBeLessThan(roll(160).end);
});
