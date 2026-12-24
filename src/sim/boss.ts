import type { Config } from "../config";
import { comPitch, next, type Real, type RealTurn } from "./inning";
import type { SwingInput } from "./contact";
import type { Arm, PitchType } from "./pitch";

/** 도장깨기의 투수. 3아웃 전에 goal을 need만큼 채우면 이긴다 */
export interface Boss {
  name: string;
  note: string;
  goal: "hit" | "long" | "base" | "run";
  need: number;
  /** 목표를 말로 쓴 것 */
  task: string;
  /** 던지는 구종. 많이 넣을수록 자주 던지고, 첫 번째는 3볼에서 던지는 공이다 */
  bag: PitchType[];
  /** 존 안에 던질 때 좌우 끝만 노린다 */
  corner?: boolean;
  /** 투구 폼. 없으면 오버핸드 */
  arm?: Arm;
  pitch: Partial<Config["pitch"]>;
  swing: Partial<Config["swing"]>;
  real: Partial<Config["real"]>;
}
/** 앞에서부터 이겨야 다음이 열린다 */
export const BOSSES: Boss[] = [
  { name: "신인 투수", note: "느린 직구만 던집니다", goal: "hit", need: 1, task: "안타 1개", bag: ["fastball"], pitch: { startKmh: 80, endKmh: 92 }, swing: { whiffMs: 100, whiffHeight: 0.145, whiffWidth: 0.34 }, real: { zoneShare: 0.85, aheadShare: 0.8 } },
  { name: "강속구 투수", note: "공이 무섭게 빠르지만 직구뿐입니다", goal: "long", need: 1, task: "2루타 이상 1개", bag: ["fastball"], pitch: { startKmh: 138, endKmh: 152 }, swing: {}, real: { zoneShare: 0.7, aheadShare: 0.6 } },
  { name: "마구 투수", note: "언더핸드로 커브와 흔들리는 너클볼을 던집니다", goal: "run", need: 1, task: "1점", bag: ["curve", "knuckle", "knuckle", "sweeper", "changeup"], arm: "under", pitch: { startKmh: 104, endKmh: 122 }, swing: {}, real: {} },
  { name: "칼제구 투수", note: "사이드암으로 존 끝만 찌릅니다", goal: "base", need: 3, task: "안타나 볼넷으로 3번 출루", bag: ["sinker", "fastball", "slider"], corner: true, arm: "side", pitch: { startKmh: 118, endKmh: 132, targetHalfWidth: 0.23 }, swing: {}, real: { zoneShare: 0.5, behindShare: 0.7, aheadShare: 0.35 } },
  { name: "에이스", note: "빠르고, 휘고, 무엇이든 던집니다", goal: "run", need: 3, task: "3점", bag: ["fastball", "fastball", "sinker", "cutter", "slider", "sweeper", "curve", "changeup", "fork"], pitch: { startKmh: 134, endKmh: 152 }, swing: {}, real: {} },
];

const COUNTS: Record<Boss["goal"], (t: RealTurn) => number> = {
  hit: (t) => Number(t.call === "hit"),
  long: (t) => Number(t.call === "hit" && t.play!.hit > 1),
  base: (t) => Number(t.call === "hit" || t.call === "walk"),
  run: (t) => t.points,
};
export const GOAL: Record<Boss["goal"], string> = { hit: "안타", long: "장타", base: "출루", run: "득점" };
export const progress = (s: Real, b: Boss) => Math.min(b.need, s.turns.reduce((n, t) => n + COUNTS[b.goal](t), 0));

/** 도장깨기의 공 하나. realStart()에서 시작한다. c와 swing은 이 투수의 수치를 입힌 값 */
export function stepBoss(was: Real, seed: number, input: SwingInput | null, swing: Config["swing"], c: Config, b: Boss): Real {
  if (was.pitcher === null) throw new Error("이미 끝난 경기");
  const s = next(was, comPitch(seed, was, c, b), input, swing, c);
  if (progress(s, b) >= b.need) return { ...s, pitcher: null, winner: 1 };
  return s.outs === c.real.outs ? { ...s, pitcher: null, winner: 0 } : s;
}
