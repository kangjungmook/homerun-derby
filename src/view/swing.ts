import { CubicInterpolant, Vector3 } from "three";

/**
 * 1인칭 스윙의 자세. u: -2 끝까지 모음, -1 준비, 0 공에 닿음, 그 뒤는 돌아 나간다.
 * 손과 어깨는 m, 배트 방향은 도 (yaw 0 오른쪽, 90 투수 쪽, 180 왼쪽 / lift 위)
 */
//  u     손             yaw  lift   왼 어깨            오른 어깨
const KEYS = [
  [-2, 0.17, 0.98, 1.8, -62, 60, -0.16, 0.78, 2.4, 0.4, 0.72, 2.5],
  [-1, 0.16, 1, 1.72, -40, 74, -0.17, 0.78, 2.3, 0.36, 0.72, 2.35],
  [-0.6, 0.08, 0.96, 1.42, -46, 40, -0.26, 0.74, 2.0, 0.24, 0.66, 2.05],
  [-0.3, -0.2, 0.91, 0.94, -18, 8, -0.45, 0.74, 1.55, 0.06, 0.6, 1.6],
  [0, -0.48, 0.85, 0.46, 44, -4, -0.55, 0.72, 1.15, -0.2, 0.58, 1.2],
  [0.4, -0.36, 0.92, 0.55, 108, 8, -0.58, 0.7, 1.25, -0.12, 0.56, 1.25],
  [0.9, -0.2, 1.03, 0.85, 162, 28, -0.48, 0.7, 1.55, 0.04, 0.6, 1.55],
  [1.6, -0.08, 1.12, 1.1, 200, 44, -0.36, 0.72, 1.8, 0.16, 0.64, 1.8],
];
const track = new CubicInterpolant(new Float32Array(KEYS.map((k) => k[0])), new Float32Array(KEYS.flatMap((k) => k.slice(1))), 11);

export interface Swing { hands: Vector3; dir: Vector3; left: Vector3; right: Vector3 }
export const newSwing = (): Swing => ({ hands: new Vector3(), dir: new Vector3(), left: new Vector3(), right: new Vector3() });

const off = new Vector3();
/** 맞는 순간 배트 중심(노브에서 sweet)이 정확히 (x, h, z)에 온다 */
export function swingAt(u: number, x: number, h: number, z: number, sweet: number, out: Swing): Swing {
  const aim = (yaw: number, lift: number) => {
    const [a, b] = [(yaw * Math.PI) / 180, (lift * Math.PI) / 180];
    return out.dir.set(Math.cos(a) * Math.cos(b), Math.sin(b), -Math.sin(a) * Math.cos(b));
  };
  const hit = KEYS[4];
  off.set(x, h, z).addScaledVector(aim(hit[4], hit[5]), -sweet).sub(out.hands.set(hit[1], hit[2], hit[3]));
  off.multiplyScalar(Math.exp(-((u / 0.45) ** 2)));
  // 치고 난 배트는 점점 느려지며 어깨 뒤로 넘어간다
  const v = track.evaluate(u > 0 ? 1.6 * (1 - Math.exp(-u / 1.6)) : Math.max(-2, u)) as Float32Array;
  out.hands.set(v[0], v[1], v[2]).add(off);
  out.left.set(v[5], v[6], v[7]).add(off);
  out.right.set(v[8], v[9], v[10]).add(off);
  aim(v[3], v[4]);
  return out;
}
export function mixSwing(a: Swing, b: Swing, k: number): Swing {
  for (const key of ["hands", "dir", "left", "right"] as const) a[key].lerp(b[key], k);
  a.dir.normalize();
  return a;
}
