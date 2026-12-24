import type { Cheer } from "../closet";
import { breathe, mixPose, place, smooth, STAND, type Pose } from "./people";
import type { P3 } from "./rig";

/** 세리머니 하나의 길이 (s) */
export const CHEER_SEC = 2.6;
const FEET: Partial<Pose> = { footR: [-0.21, 0.085, 0], footL: [0.21, 0.085, 0.06], kneeR: [-0.22, 0.5, 0.3], kneeL: [0.23, 0.5, 0.34] };
const REST: Pose = { ...STAND, ...FEET, handR: [-0.34, 0.92, 0.2], elbowR: [-0.42, 1.12, -0.1] };
/** 배트를 어깨에 걸쳤다가, 앞으로 크게 던져 올린다 */
const COCK: Pose = { ...REST, yaw: [-8, -26, 6, -14, 14], handR: [-0.5, 1.16, 0.12], elbowR: [-0.56, 1.14, -0.2], handL: [0.24, 1.0, 0.24] };
const TOSS: Pose = { ...REST, yaw: [6, 24, 4, -14, 14], neck: [0.03, 1.46, -0.02], handR: [-0.38, 1.82, 0.3], elbowR: [-0.52, 1.56, 0.1], handL: [0.38, 0.98, 0.1], elbowL: [0.48, 1.14, -0.14] };
const PROUD: Pose = { ...REST, neck: [0, 1.46, -0.03], handR: [-0.5, 1.02, 0.22], elbowR: [-0.52, 1.18, -0.06], handL: [0.5, 1.02, 0.22], elbowL: [0.52, 1.18, -0.06] };
const SKY: Pose = { ...REST, neck: [0, 1.455, -0.04], handR: [-0.3, 1.96, 0.16], elbowR: [-0.36, 1.68, 0.08], handL: [0.3, 1.96, 0.16], elbowL: [0.36, 1.68, 0.08] };
const RAISE: Pose = { ...REST, yaw: [0, 8, -10, -14, 14], neck: [0.01, 1.46, -0.03], handR: [-0.34, 1.9, 0.12], elbowR: [-0.42, 1.64, 0.04], handL: [0.42, 1.12, 0.22], elbowL: [0.5, 1.2, -0.06] };
const WIDE: Pose = { ...REST, neck: [0, 1.46, -0.04], handR: [-0.66, 1.62, 0.1], elbowR: [-0.45, 1.42, -0.02], handL: [0.66, 1.62, 0.1], elbowL: [0.45, 1.42, -0.02] };

export interface Show { pose: Pose; at: P3; dir: P3; bat: boolean }
const RELEASE = 0.78;
/** 세리머니의 s초. t는 숨쉬기에 쓰는 시각, still이면 옷을 보이며 가만히 선다 */
export function cheerPose(id: Cheer | "", s: number, t: number): Show {
  const turn = id === "show" ? 180 - 18 : 10;
  const live = (p: Pose) => place(breathe(p, t, 1, [1, 0], 0), 0, 0, turn);
  const k = (from: number, to: number) => smooth((s - from) / (to - from));
  const hold = (pose: Pose, dir: P3): Show => ({ pose, dir, at: pose.handR.map((v, i) => v - dir[i] * 0.13) as P3, bat: true });
  if (id === "flip") {
    const pose = live(mixPose(mixPose(mixPose(REST, COCK, k(0, 0.42)), TOSS, k(0.48, RELEASE)), PROUD, k(1.05, 1.5)));
    const swing = -0.5 + 1.9 * k(0.42, RELEASE);
    if (s < RELEASE) return hold(pose, [-Math.cos(swing) * 0.8, Math.sin(swing) * 0.95 + 0.1, -0.2]);
    // 손을 떠난 배트는 돌면서 솟았다가 뒤에 떨어진다
    const u = s - RELEASE;
    const a = swing + u * 13;
    return { pose, at: [-0.45 - 0.55 * u, 1.75 + 3.7 * u - 4.9 * u * u, 0.25 - 0.7 * u], dir: [-Math.cos(a), Math.sin(a), 0.15], bat: 1.75 + 3.7 * u - 4.9 * u * u > 0.05 };
  }
  if (id === "sky") {
    const pose = live(mixPose(REST, SKY, k(0.15, 0.7) * (1 - 0.9 * k(2.15, 2.6))));
    return { pose, at: [-1.15, 0.05, -0.35], dir: [0.96, 0, 0.28], bat: true }; // 배트는 발 옆에 내려놓았다
  }
  if (id === "flash") {
    const up = k(0.1, 0.6);
    return hold(live(mixPose(REST, RAISE, up)), [-0.5 + 0.42 * up + Math.sin(s * 3) * 0.05 * up, -0.6 + 1.58 * up, 0.45 - 0.4 * up]);
  }
  if (id === "show") return { pose: live(mixPose(REST, WIDE, k(0.35, 1.1))), at: [1.0, 0.05, 0.5], dir: [-0.96, 0, 0.28], bat: true };
  const pose = live({ ...REST, handR: [-0.3, 1.24, 0.24], elbowR: [-0.42, 1.0, 0.02] });
  return hold(pose, [-0.24, 0.72, -0.65]);
}
