import type { Config } from "../config";
import type { Outcome } from "./contact";
import { rng } from "./math";
import { throwPitch, type Pitch, type PitchType } from "./pitch";

/** 30초 더비: 시간이 다 될 때까지 친다. 홈런을 치면 시간이 늘고, 이어서 치면 점수가 커진다 */
export const RUSH = {
  startSec: 30, // 공을 기다리고 치는 동안에만 흐른다. 타구가 나는 동안에는 멈춘다
  windupMs: 650,
  bonusSec: [3, 2, 1, 1], // 1~10구, 11~20구 ... 에 친 홈런이 늘려 주는 시간. 그 뒤로는 늘지 않아 언젠가는 끝난다
  topPoints: 5, // 이어서 친 홈런의 점수는 1, 2, 3점으로 커지다 여기서 멈춘다
  rampBalls: 25, // 이만큼 던지면 그 난이도의 가장 빠른 공이 된다
  paidHomers: 10, // 코인을 주는 홈런 수의 한계
};

/** n번째(0부터) 공. 시드가 같으면 언제나 같다 */
export function rushPitch(seed: number, n: number, c: Config): Pitch {
  const rand = rng((seed + Math.imul(n + 1, 0x9e3779b1)) >>> 0);
  const P = c.pitch;
  const warm = n < P.warmupKmh.length;
  const kinds: PitchType[] = ["fastball", "fastball", "sinker", "slider", "sweeper", "curve", "changeup"];
  const type = warm ? "fastball" : kinds[Math.floor(rand() * kinds.length)];
  const top = P.warmupKmh[0] + (P.endKmh - P.warmupKmh[0]) * Math.min(1, n / RUSH.rampBalls);
  const spread = warm ? 0.5 : 1;
  const tx = (rand() * 2 - 1) * P.targetHalfWidth * spread;
  const ty = (P.targetLow + P.targetHigh) / 2 + (rand() - 0.5) * (P.targetHigh - P.targetLow) * spread;
  return throwPitch(type, top * P.types[type].speed + (rand() - 0.5) * 3, tx, ty, c);
}

/** n번째(0부터) 공을 홈런으로 만들면 늘어나는 시간 (초) */
export const rushBonus = (n: number) => RUSH.bonusSec[Math.floor(n / 10)] ?? 0;
/** 이번까지 streak개를 이어 친 홈런의 점수 */
export const rushPoints = (streak: number) => Math.min(streak, RUSH.topPoints);

export function rushScore(all: Outcome[]) {
  let [points, homeRuns, streak, longest] = [0, 0, 0, 0];
  for (const o of all) {
    streak = o === "homerun" ? streak + 1 : 0;
    if (!streak) continue;
    homeRuns++;
    points += rushPoints(streak);
    longest = Math.max(longest, streak);
  }
  return { points, homeRuns, longest, streak };
}
