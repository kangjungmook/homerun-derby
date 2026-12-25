// 타격감의 세기를 한곳에서 정한다. 등급표는 .claude/skills/game-feel을 따른다. 큰 한 방이 살도록 빗맞은 공은 약하게 둔다
export type Grade = "small" | "medium" | "large";
/** stop: 멈추는 시간 (ms). hit, leave: 맞을 때와 공이 떠날 때 더하는 흔들림(0~1). punch: 화면을 당기는 정도. spark: 불꽃. buzz: 진동 (ms) */
export interface Feel { stop: number; hit: number; leave: number; punch: number; spark: number; buzz: number }
const FEEL: Record<Grade, Feel> = {
  small: { stop: 48, hit: 0.2, leave: 0, punch: 0, spark: 0.12, buzz: 8 }, // 보이는 배트가 공에 닿을 때까지는 공을 잡아 둔다
  medium: { stop: 95, hit: 0.7, leave: 0.35, punch: 0.1, spark: 0.6, buzz: 35 },
  large: { stop: 135, hit: 0.95, leave: 0.5, punch: 0.16, spark: 1, buzz: 60 },
};
/** 이보다 길게 멈추면 손맛이 아니라 렉으로 느껴진다 (ms) */
export const LONGEST = 150;
/** 홈런이 관중석에 떨어질 때의 흔들림 */
export const LANDING = 0.5;

export const gradeOf = (solid: boolean, best: boolean): Grade => (best ? "large" : solid ? "medium" : "small");
/** power: 능력 배트로 잘 맞힌 공 */
export function feelOf(grade: Grade, power = false): Feel {
  const f = FEEL[grade];
  return power && grade !== "small" ? { ...f, stop: Math.min(LONGEST, f.stop * 1.25) } : f;
}

const DECAY = 2.6; // 1초에 가라앉는 양
const REACH = [0.022, 0.017, 0.02]; // 위아래, 좌우, 기울기 (rad)
const RATE = [71, 53, 37];
/** 화면 흔들림. 더한 만큼 세게 울리다 스스로 가라앉는다. 제곱으로 줄여 작은 충격은 거의 티가 나지 않는다 */
export function createShake() {
  let trauma = 0, t = 0;
  return {
    add(amount: number) {
      if (!trauma) t = 0;
      trauma = Math.min(1, trauma + Math.max(0, amount));
    },
    stop: () => void (trauma = 0),
    /** 흐른 시간 (s)을 넣으면 카메라를 돌릴 각도를 준다. 멎었으면 null */
    tick(dt: number): number[] | null {
      if (!trauma) return null;
      trauma = Math.max(0, trauma - DECAY * dt);
      t += dt;
      return trauma ? REACH.map((r, i) => r * trauma * trauma * (0.7 * Math.cos(t * RATE[i]) + 0.3 * Math.sin(t * RATE[i] * 1.73 + i))) : null;
    },
  };
}
