import { CONFIG } from "./config";
import { throwPitch, type PitchType } from "./sim/pitch";

/** 같은 곳으로 출발시켰을 때 홈에서 직구와 얼마나 벌어지는지. 투수가 보는 쪽 기준 [오른쪽, 아래] m */
export function bend(type: PitchType): [number, number] {
  const off = (t: PitchType) => {
    const { path, plateSec } = throwPitch(t, CONFIG.duel.fastballKmh * CONFIG.pitch.types[t].speed, 0, 0.75, CONFIG);
    const i = Math.round(plateSec / CONFIG.physics.dt);
    return [0, 1].map((a) => path[i * 3 + a] - path[a] - (path[3 + a] - path[a]) * i);
  };
  const [a, b] = [off(type), off("fastball")];
  return [b[0] - a[0], b[1] - a[1]];
}

export const FLICK_PX = 44; // 이만큼 그으면 던진다
const FREE_DEG = 25; // 이 안이면 방향은 정확한 것
const MS_PER_DEG = 2.5; // 더 틀어진 만큼 타이밍이 어긋난 것으로 친다

/** 구종의 화살표와 다르게 그은 각도 (도). 직구는 아래로 긋는다. dx, dy는 화면에서 오른쪽과 아래 */
export function flickOff(type: PitchType, dx: number, dy: number): number {
  const [x, y] = type === "fastball" ? [0, 1] : bend(type);
  const d = Math.abs(Math.atan2(dy, dx) - Math.atan2(y, x)) * 180 / Math.PI;
  return Math.min(d, 360 - d);
}
/** 타이밍과 방향, 힘들어서 생기는 흔들림(1이면 없음)을 합친 제구 오차. PitchInput.e */
export function release(ms: number, offDeg: number, shake = 1): number {
  const all = (Math.abs(ms) + Math.max(0, offDeg - FREE_DEG) * MS_PER_DEG) * shake;
  return Math.round(Math.min(CONFIG.duel.worstMs, all) * 10) * (ms < 0 ? -1 : 1) || 0;
}

/** 투수 모드의 체력 (0~100) */
export const cost = (power: boolean) => (power ? 10 : 4);
/** 체력이 60 아래면 손이 흔들리고, 전력투구는 더 흔들린다 */
export const shakeOf = (energy: number, power: boolean) => (1 + Math.max(0, 60 - energy) / 60) * (power ? 1.35 : 1);
