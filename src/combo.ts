// 풀스윙의 20초 연타. 때린 만큼 쌓였다가 마지막 한 방의 비거리가 된다
export const COMBO = {
  sec: 20,
  lastSec: 4, // 이만큼 남으면 연타를 멈추고 마지막 한 방을 준비한다
  readyMs: 900, // 준비하는 동안 휘두른 것은 세지 않는다
  gapMs: 110, // 한 번 휘두른 것이 두 대로 세이지 않게 한다
  stages: [5, 15], // 쌓인 힘이 이만큼 되면 얼굴이 더 망가진다
  gone: 165, // 이보다 멀리 가면 구장 밖으로 사라진다 (m)
  homer: 119,
};

/** 한 대의 세기. dps는 폰이 돈 빠르기, full은 온 힘 */
export const forceOf = (dps: number, full: number) => Math.min(1.25, Math.max(0.2, dps / full));
/** 얼굴이 망가진 정도 (0~2) */
export const stageOf = (sum: number) => COMBO.stages.filter((s) => sum >= s).length;
/** 마지막 한 방의 비거리 (m). sum은 그동안 때린 힘, last는 마지막 한 방의 세기 */
export const comboFar = (sum: number, last: number) => Math.round((50 + 150 * (1 - Math.exp(-sum / 18))) * (0.55 + 0.45 * Math.min(1.2, last)));

/** 날아가는 동안의 자리. k는 0~1, side는 옆으로 벗어나는 정도(rad), end는 떨어지는 높이 */
export function comboPath(far: number, k: number, side: number, from: [number, number, number], end: number): [number, number, number] {
  const d = far * (1 - (1 - k) ** 1.35), top = Math.min(46, 8 + far * 0.2);
  return [from[0] + Math.sin(side) * d, from[1] + (end - from[1]) * k + 4 * top * k * (1 - k), from[2] - Math.cos(side) * d];
}
/** 날아가는 시간 (ms) */
export const comboAir = (far: number) => 1500 + far * 11;
