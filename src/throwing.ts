import { CONFIG } from "./config";
import { kindOf, throwPitch, type PitchType } from "./sim/pitch";

/** 같은 곳으로 출발시켰을 때 홈에서 직구와 얼마나 벌어지는지. 투수가 보는 쪽 기준 [오른쪽, 아래] m */
export function bend(type: PitchType): [number, number] {
  const off = (t: PitchType) => {
    const { path, plateSec } = throwPitch(t, CONFIG.duel.fastballKmh * kindOf(t, CONFIG).speed, 0, 0.75, CONFIG);
    const i = Math.round(plateSec / CONFIG.physics.dt);
    return [0, 1].map((a) => path[i * 3 + a] - path[a] - (path[3 + a] - path[a]) * i);
  };
  const [a, b] = [off(type), off("fastball")];
  return [b[0] - a[0], b[1] - a[1]];
}

/** 누른 때의 어긋남과 힘들어서 생기는 흔들림(1이면 없음)을 합친 제구 오차. PitchInput.e */
export const release = (ms: number, shake = 1): number =>
  Math.round(Math.min(CONFIG.duel.worstMs, Math.abs(ms) * shake) * 10) * (ms < 0 ? -1 : 1) || 0;

/** 투수 모드의 체력 (0~100) */
export const cost = (power: boolean) => (power ? 10 : 4);
/** 체력이 50 아래면 손이 흔들리고, 전력투구는 더 흔들린다 */
export const shakeOf = (energy: number, power: boolean) => (1 + Math.max(0, 50 - energy) / 50) * (power ? 1.25 : 1);
