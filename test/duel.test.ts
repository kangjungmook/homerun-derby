import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config";
import { resolveSwing } from "../src/sim/contact";
import { isStrike, playDuel, pointsFor, throwDuel, type PitchInput, type Turn } from "../src/sim/duel";
import { rng } from "../src/sim/math";
import type { Pitch, PitchType } from "../src/sim/pitch";

const TYPES = Object.keys(C.pitch.types) as PitchType[];
const MID: PitchInput = { type: "fastball", x: 0, y: 810, e: 0 };
const WIDE: PitchInput = { type: "slider", x: 420, y: 810, e: 0 };
const mm = (v: number, [lo, hi]: number[]) => Math.round(Math.min(hi, Math.max(lo, v)) * 1000);
const swingAt = (p: Pitch, ms: number, dx: number, dy: number) => ({
  t: Math.max(0, Math.round((p.plateSec * 1000 + ms) * 10)),
  x: mm(p.plateX - dx, C.input.aimX),
  y: mm(p.plateY - dy, C.input.aimY), a: 0, s: 9000,
});
const homer: Turn = { pitch: MID, swing: swingAt(throwDuel(MID, C), 0, 0, 0.025) };
const ball: Turn = { pitch: WIDE, swing: null };
const looking: Turn = { pitch: MID, swing: null };
const rep = (t: Turn, n: number) => Array<Turn>(n).fill(t);

describe("제구", () => {
  it("정확하면 모든 구종이 노린 곳에 들어간다", () => {
    for (const type of TYPES)
      for (const [x, y] of [[-450, 400], [450, 1250], [0, 810]]) {
        const p = throwDuel({ type, x, y, e: 200 }, C);
        expect(p.plateX * 1000).toBeCloseTo(x, -1);
        expect(p.plateY * 1000).toBeCloseTo(y, -1);
      }
  });

  it("늦으면 가운데로 몰리고, 빠르면 바깥으로 빠지며, 둘 다 느려진다", () => {
    const at = (e: number) => throwDuel({ type: "fastball", x: 200, y: 700, e }, C);
    expect(Math.abs(at(1500).plateX)).toBeLessThan(Math.abs(at(0).plateX) * 0.6);
    expect(at(-1500).plateX).toBeGreaterThan(at(0).plateX + 0.1);
    expect(isStrike(at(0), C)).toBe(true);
    expect(isStrike(at(-2600), C)).toBe(false);
    expect(at(1500).kmh).toBeLessThan(at(0).kmh);
    expect(at(-9000).plateX).toBe(at(-2600).plateX); // 최악에서 멈춘다
  });
});

describe("점수와 교대", () => {
  it("홈런 3점, 참은 볼 1점, 지켜본 스트라이크 0점", () => {
    expect(playDuel([homer], C).score).toEqual([0, 3]);
    expect(playDuel([ball], C).score).toEqual([0, 1]);
    expect(playDuel([looking], C).score).toEqual([0, 0]);
  });

  it("80m 이상 뜬 페어는 1점, 땅볼·헛스윙·파울은 0점", () => {
    const p = throwDuel(MID, C);
    const one = (ms: number, dy: number) => playDuel([{ pitch: MID, swing: swingAt(p, ms, 0, dy) }], C).turns[0];
    const long = one(0, -0.008);
    expect(long.swing.outcome).toBe("liner");
    expect(long.swing.distance).toBeGreaterThanOrEqual(C.duel.longHit);
    expect(long.points).toBe(1);
    for (const [ms, dy, want] of [[0, -0.06, "grounder"], [100, 0, "whiff"], [60, 0.02, "foul"]] as const) {
      expect(one(ms, dy).swing.outcome).toBe(want);
      expect(one(ms, dy).points).toBe(0);
    }
  });

  it("5구씩 던지고 교대하며, 10구 뒤 점수가 높은 쪽이 이긴다", () => {
    const order = Array.from({ length: 10 }, (_, n) => playDuel(rep(looking, n), C).pitcher);
    expect(order).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
    const d = playDuel([...rep(looking, 5), homer, ...rep(looking, 4)], C);
    expect([d.score, d.winner, d.pitcher]).toEqual([[3, 0], 0, null]);
    expect(() => playDuel([...rep(looking, 5), homer, ...rep(looking, 5)], C)).toThrow("이미 끝난");
  });

  it("동점이면 1구씩 승부하고, 양쪽이 모두 던진 뒤에만 끝난다", () => {
    const tied = rep(looking, 10);
    expect(playDuel(tied, C)).toMatchObject({ extra: true, pitcher: 0, winner: null });
    expect(playDuel([...tied, homer], C)).toMatchObject({ extra: true, pitcher: 1, winner: null });
    expect(playDuel([...tied, homer, homer], C)).toMatchObject({ extra: true, pitcher: 0, winner: null });
    expect(playDuel([...tied, homer, ball], C)).toMatchObject({ pitcher: null, winner: 1, score: [1, 3] });
    expect(playDuel(rep(looking, 10 + 2 * C.duel.maxExtraRounds), C).winner).toBe("draw");
  });
});

describe("재계산과 입력 검사", () => {
  it("JSON으로 주고받아도 결과가 완전히 같다", () => {
    const turns = [homer, ball, looking, homer, ball, ball, looking];
    expect(JSON.stringify(playDuel(JSON.parse(JSON.stringify(turns)), C))).toBe(JSON.stringify(playDuel(turns, C)));
  });

  it("조작된 입력은 거부한다", () => {
    const bad = (pitch: object, swing: object | null = null) =>
      expect(() => playDuel([{ pitch: { ...MID, ...pitch }, swing } as Turn], C)).toThrow("잘못된");
    bad({ type: "spitball" });
    bad({ type: "toString" });
    bad({ x: 451 });
    bad({ y: 810.5 });
    bad({ e: NaN });
    bad({}, { t: -1, x: 0, y: 800, a: 0, s: 9000 });
  });
});

it("어느 한쪽 전략이 압도하지 않는다", () => {
  const r = rng(9);
  const gauss = () => (r() + r() + r() + r() + r() + r() - 3) * 1.414;
  // 조준은 매번 가운데(aimStart)에서 출발하므로, 멀리 옮길수록 오차가 커진다고 가정한다.
  // 실제 사람을 잰 값이 아니라 전략끼리 비교하기 위한 가정이다.
  // chaseBall: 존 밖 공에 속아 휘두를 확률
  const average = (aim: () => [number, number], swingStrike: number, chaseBall: number) => {
    let sum = 0;
    const N = 1000;
    for (let i = 0; i < N; i++) {
      const [x, y] = aim();
      const pitch: PitchInput = {
        type: TYPES[Math.floor(r() * 4)], x: mm(x, C.duel.aimX), y: mm(y, C.duel.aimY), e: Math.round(gauss() * 500),
      };
      const p = throwDuel(pitch, C);
      const go = r() < (isStrike(p, C) ? swingStrike : chaseBall);
      const move = Math.hypot(p.plateX - C.input.aimStart[0], p.plateY - C.input.aimStart[1]);
      const sd = 0.03 + 0.25 * move;
      const swing = resolveSwing(p, go ? swingAt(p, gauss() * 40, gauss() * sd, gauss() * sd) : null, C);
      sum += pointsFor(swing, isStrike(p, C), C);
    }
    return (sum / N) * 5;
  };
  const side = () => (r() < 0.5 ? -1 : 1);
  const middle = () => [0, 0.81] as [number, number];
  const edge = () => [side() * 0.22, 0.81 + side() * 0.17] as [number, number];
  const wide = () => [side() * 0.42, 0.81] as [number, number];
  const table = {
    가운데: average(middle, 0.9, 0.4), 구석: average(edge, 0.9, 0.4), "바깥만(40% 속음)": average(wide, 0.9, 0.4), "바깥만(70% 속음)": average(wide, 0.9, 0.7),
    "바깥만(타자가 다 참음)": average(wide, 0, 0), "구석(타자가 다 참음)": average(edge, 0, 0),
  };
  console.log("5구 평균 점수", JSON.stringify(table));
  expect(table.가운데).toBeGreaterThan(table.구석); // 코스를 노릴 이유가 있다
  expect(table["바깥만(타자가 다 참음)"]).toBeGreaterThan(table.구석); // 볼만 던지면 손해
  expect(table["구석(타자가 다 참음)"]).toBeLessThan(table.구석); // 가만히 있으면 손해
}, 60_000); // 판을 많이 돌려서, PC가 바쁘면 기본 5초를 넘긴다
