import type { Config, Level } from "../config";
import type { SwingInput } from "./contact";
import { throwDuel, type Turn } from "./duel";
import { lineup, next, realStart, realSwing, type Real } from "./inning";
import { rng } from "./math";
import type { Pitch } from "./pitch";

/** 앞선 점수. 다 따라잡히기 전에 3아웃을 잡으면 세이브 */
export const LEAD: Record<Level, number> = { easy: 2, normal: 1, hard: 1 };
export const saveStart = (l: Level) => realStart([LEAD[l], 0]);

/** 컴퓨터 타자의 솜씨. ms와 m는 손이 흔들리는 정도, fooled는 구속과 변화에 속는 정도(0~1), eye는 볼을 골라내는 정도(0~1) */
const SKILL: Record<Level, { ms: number; m: number; fooled: number; eye: number }> = {
  easy: { ms: 40, m: 0.055, fooled: 0.72, eye: 0.4 },
  normal: { ms: 28, m: 0.039, fooled: 0.56, eye: 0.8 },
  hard: { ms: 20, m: 0.03, fooled: 0.42, eye: 1.3 },
};
/** 3, 4, 5번은 더 잘 친다 */
export const slugger = (batter: number) => batter >= 2 && batter <= 4;

/** 타자마다 강한 칸(1)과 약한 칸(-1). 존을 아홉으로 나눠 위에서 아래로, x가 작은 쪽부터 센다. 중심 타자는 강한 칸이 많다 */
export function hotCells(seed: number, batter: number): number[] {
  const r = rng(seed ^ Math.imul(batter + 7, 0x85ebca6b));
  const order = Array.from({ length: 9 }, (_, i) => [r(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const hot = slugger(batter) ? 4 : 2;
  const cold = slugger(batter) ? 2 : 3;
  return Array.from({ length: 9 }, (_, i) => (order.indexOf(i) < hot ? 1 : order.indexOf(i) < hot + cold ? -1 : 0));
}
/** 공이 지나간 칸. 존을 벗어나면 가장 가까운 칸 */
export function cellOf(x: number, y: number, Z: Config["zone"]): number {
  const third = (v: number) => Math.min(2, Math.max(0, Math.floor(v * 3)));
  return third((Z.high - y) / (Z.high - Z.low)) * 3 + third((x + Z.halfWidth) / (2 * Z.halfWidth));
}

/** 컴퓨터 타자의 답. 앞서 본 공의 빠르기와 휨을 기다리므로, 같은 공이 이어지면 맞고 섞이면 속는다 */
export function botSwing(seed: number, s: Real, pitch: Pitch, level: Level, c: Config, first = 0): SwingInput | null {
  const r = rng(seed + Math.imul(s.turns.length + 1, 0x9e3779b1));
  const g = () => (r() + r() + r() + r() - 2) * 1.73;
  const k = SKILL[level];
  const { batter } = lineup(s, first);
  const heat = hotCells(seed, batter)[cellOf(pitch.plateX, pitch.plateY, c.zone)];
  const sharp = (slugger(batter) ? 0.8 : 1) * [1.6, 1, 0.65][heat + 1];
  // 직전 두 공을 떠올린다. 처음에는 직구를 기다린다
  const straight = throwDuel({ type: "fastball", x: 0, y: 800, e: 0 }, c);
  const seen = [s.turns.at(-1)?.pitch ?? straight, s.turns.at(-2)?.pitch ?? straight];
  const mean = (f: (p: Pitch) => number) => 0.65 * f(seen[0]) + 0.35 * f(seen[1]);
  // 마지막 순간에 휘어 들어온 거리: 중간까지 본 대로 곧게 왔을 때와의 차이
  const bend = (p: Pitch) => {
    const [a, b] = [Math.round(p.plateSec * 0.3 / c.physics.dt), Math.round(p.plateSec * 0.55 / c.physics.dt)];
    const left = (p.plateSec / c.physics.dt - b) / (b - a);
    const to = (i: number) => p.path[b * 3 + i] + (p.path[b * 3 + i] - p.path[a * 3 + i]) * left;
    return [p.plateX - to(0), p.plateY - to(1)];
  };
  const [was, now] = [[0, 1].map((i) => mean((p) => bend(p)[i])), bend(pitch)];
  const trick = [0, 1].map((i) => (now[i] - was[i]) * k.fooled * sharp);

  // 눈에 보인 자리가 존에서 얼마나 떨어졌는지로 칠지 정한다
  const Z = c.zone;
  const [x, y] = [pitch.plateX - trick[0] * 0.8 + g() * 0.04, pitch.plateY - trick[1] * 0.8 + g() * 0.04];
  const off = Math.max(Math.abs(x) - Z.halfWidth, Z.low - y, y - Z.high) / 0.12;
  const full = s.strikes === c.real.strikes - 1;
  const eager = (full ? 0.94 : 0.68) - (s.balls === c.real.balls - 1 && !full ? 0.35 : 0);
  if (r() > eager * (off < 0 ? 1 : Math.max(0, 1 - off * (0.45 + k.eye)))) return null;

  const early = (mean((p) => p.plateSec) - pitch.plateSec) * 1000 * k.fooled * sharp * 0.5;
  const mm = (v: number, [lo, hi]: number[]) => Math.round(Math.min(hi, Math.max(lo, v)) * 1000);
  return {
    t: Math.max(0, Math.round((pitch.plateSec * 1000 + early + g() * k.ms * sharp) * 10)),
    x: mm(pitch.plateX - trick[0] * 0.5 + g() * k.m * 1.6 * sharp, c.input.aimX),
    y: mm(pitch.plateY - trick[1] * 0.5 + g() * k.m * sharp, c.input.aimY),
    a: Math.round(Math.min(45, Math.max(-45, g() * 16)) * 10),
    s: Math.round((slugger(batter) ? 5.6 : 3.8) * 1000),
  };
}

/** 투수 모드의 공 하나. saveStart()에서 시작한다. 0번이 던지는 사람 */
export function stepSave(was: Real, t: Turn, c: Config): Real {
  if (was.pitcher === null) throw new Error("이미 끝난 경기");
  const s = next(was, throwDuel(t.pitch, c), t.swing, realSwing(c.swing, c), c);
  if (s.score[1] >= s.score[0]) return { ...s, pitcher: null, winner: 1 };
  return s.outs === c.real.outs ? { ...s, pitcher: null, winner: 0 } : s;
}
