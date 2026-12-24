import { expect, test } from "vitest";
import { CONFIG as C } from "../src/config";
import { throwDuel } from "../src/sim/duel";
import { armOf, comPitch, realStart } from "../src/sim/inning";
import { ARMS, throwPitch, type Arm, type PitchType } from "../src/sim/pitch";
import { windupPose } from "../src/view/people";

const all = Object.keys(ARMS) as Arm[];

test("어느 폼, 어느 구종이든 노린 곳에 꽂히고, 도중에 땅에 닿지 않는다", () => {
  for (const arm of all) for (const t of Object.keys(C.pitch.types) as PitchType[]) for (const kmh of [75, 150]) for (const [x, y] of [[-0.25, 0.5], [0.2, 1.05]]) {
    const p = throwPitch(t, kmh, x, y, C, arm);
    expect(Math.hypot(p.plateX - x, p.plateY - y)).toBeLessThan(0.01);
    const n = Math.floor(p.plateSec / C.physics.dt);
    for (let i = 0; i <= n; i++) expect(p.path[i * 3 + 1]).toBeGreaterThan(0.1);
  }
});

test("공을 놓는 손이 공이 나오는 자리와 맞는다", () => {
  for (const arm of all) {
    const [x, y, z] = windupPose(1, 0, 0, arm).handR, p = throwPitch("fastball", 120, 0, 0.8, C, arm).path;
    expect(x + 0.45).toBeCloseTo(p[0], 5);
    expect(y).toBeCloseTo(p[1], 5);
    expect(z).toBeCloseTo(1.56, 5);
  }
});

test("던지는 사람이 고른 폼만 받고, 없으면 오버핸드다", () => {
  const i = { type: "fastball", x: 0, y: 800, e: 0 } as const;
  expect(throwDuel(i, C).arm).toBeUndefined();
  expect(throwDuel({ ...i, a: "under" }, C)).toMatchObject({ arm: "under" });
  expect(throwDuel({ ...i, a: "under" }, C).kmh).toBeLessThan(throwDuel(i, C).kmh);
  for (const a of ["over", "x", "toString", null, 1]) expect(() => throwDuel({ ...i, a } as never, C)).toThrow();
});

test("컴퓨터 투수는 한 경기 동안 한 폼으로 던지고, 세 폼이 고루 나온다", () => {
  const seen = { over: 0, side: 0, under: 0 };
  for (let seed = 0; seed < 600; seed++) {
    seen[armOf(seed)]++;
    expect(comPitch(seed, realStart(), C).arm ?? "over").toBe(armOf(seed));
  }
  for (const n of Object.values(seen)) expect(n).toBeGreaterThan(120);
});
