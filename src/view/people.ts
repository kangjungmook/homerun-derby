import * as THREE from "three";
import { oklch } from "./color";

type P3 = [number, number, number];
/** 관절 위치. L/R은 그 사람 기준 왼쪽/오른쪽 */
export interface Pose {
  hip: P3; neck: P3; head: P3;
  handR: P3; handL: P3; elbowR: P3; elbowL: P3;
  kneeR: P3; kneeL: P3; footR: P3; footL: P3;
}

const UP = new THREE.Vector3(0, 1, 0);
const v = (p: P3) => new THREE.Vector3(...p);

/** 원기둥과 공 묶음으로 그리는 선수. 사람당 그리기 호출은 2번이다. */
export function createPerson(facing: P3, glove: "L" | "none", helmet = false) {
  const tubes = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.8, 1, 16), new THREE.MeshLambertMaterial(), 14);
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshLambertMaterial(), 24);
  const group = new THREE.Group();
  group.add(tubes, balls);
  tubes.frustumCulled = balls.frustumCulled = false;
  const front = v(facing).normalize();
  const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), front);
  const skin = oklch(0.62, 0.06, 55);
  const leather = oklch(0.44, 0.07, 50);
  const hair = oklch(0.28, 0.02, 50);
  const shoe = oklch(0.27, 0.012, 255);
  let shirt = oklch(0.85, 0.01, 90);
  let pants = shirt;
  let cap = oklch(0.32, 0.03, 255);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();

  return {
    group,
    dress(top: THREE.Color, bottom: THREE.Color, hat: THREE.Color) {
      shirt = top;
      pants = bottom;
      cap = hat;
    },
    pose(p: Pose) {
      let t = 0;
      let b = 0;
      const tube = (a: THREE.Vector3, z: THREE.Vector3, r: number, color: THREE.Color, wide = 1) => {
        const d = z.clone().sub(a);
        const len = d.length();
        q.setFromUnitVectors(UP, d.normalize());
        // 몸통은 정면에서 볼 때 넓고 옆에서 볼 때 얇다
        const side = Math.abs(front.x) > 0.5;
        s.set(side ? r : r * wide, len, side ? r * wide : r);
        tubes.setMatrixAt(t, m.compose(a.clone().add(z).multiplyScalar(0.5), q, s));
        tubes.setColorAt(t++, color);
      };
      const ball = (at: THREE.Vector3, r: P3, color: THREE.Color, rot = face) => {
        balls.setMatrixAt(b, m.compose(at, rot, s.set(...r)));
        balls.setColorAt(b++, color);
      };
      const toward = (a: THREE.Vector3, z: THREE.Vector3, d: number) => a.clone().add(z.clone().sub(a).setLength(d));
      const hip = v(p.hip);
      const neck = v(p.neck);
      const head = v(p.head);
      const chest = toward(neck, hip, 0.15);
      const waist = toward(hip, neck, 0.06);

      tube(chest, waist, 0.128, shirt, 1.32);
      ball(chest, [0.178, 0.135, 0.13], shirt);
      ball(waist, [0.146, 0.035, 0.112], cap);
      ball(toward(hip, neck, 0.01), [0.152, 0.1, 0.125], pants);
      tube(head, toward(neck, hip, 0.06), 0.056, skin);
      for (const [hand, elbow] of [[v(p.handR), v(p.elbowR)], [v(p.handL), v(p.elbowL)]]) {
        // 반팔 유니폼 아래로 짙은 언더셔츠가 보인다
        const shoulder = toward(toward(neck, hip, 0.08), elbow, 0.165);
        const cuff = toward(shoulder, elbow, 0.17);
        ball(shoulder, [0.074, 0.074, 0.074], shirt);
        tube(shoulder, cuff, 0.072, shirt);
        tube(cuff, elbow, 0.05, cap);
        ball(elbow, [0.042, 0.042, 0.042], cap);
        tube(elbow, hand, 0.043, cap);
        ball(hand, [0.05, 0.05, 0.05], skin);
      }
      for (const [foot, knee] of [[v(p.footR), v(p.kneeR)], [v(p.footL), v(p.kneeL)]]) {
        const top = toward(hip, knee, 0.09);
        const calf = toward(knee, foot, 0.17);
        ball(top, [0.094, 0.094, 0.094], pants);
        tube(top, knee, 0.096, pants);
        ball(knee, [0.077, 0.077, 0.077], pants);
        tube(knee, calf, 0.077, pants);
        tube(calf, foot, 0.056, cap);
        ball(foot.clone().addScaledVector(front, 0.05).setY(foot.y - 0.01), [0.055, 0.05, 0.14], shoe);
      }
      ball(head, [0.09, 0.12, 0.102], skin);
      ball(head.clone().addScaledVector(front, -0.022), [0.093, 0.105, 0.09], hair);
      ball(head.clone().setY(head.y + 0.045), [0.108, helmet ? 0.105 : 0.085, 0.118], cap);
      ball(head.clone().addScaledVector(front, 0.13).setY(head.y + 0.045), [0.075, 0.012, 0.075], cap);
      if (glove === "L") ball(v(p.handL), [0.13, 0.14, 0.075], leather);
      tubes.count = t;
      balls.count = b;
      for (const i of [tubes, balls]) {
        i.instanceMatrix.needsUpdate = true;
        if (i.instanceColor) i.instanceColor.needsUpdate = true;
      }
    },
  };
}

// 우투수 투구 동작. +z가 홈 방향, 원점은 투수판. 시각 1에 공을 놓는다.
const WINDUP: [number, Pose][] = [
  [0, {
    hip: [0, 0.95, 0], neck: [0, 1.5, 0], head: [0, 1.7, 0.02],
    handR: [-0.05, 1.2, 0.24], handL: [0.06, 1.2, 0.26], elbowR: [-0.3, 1.16, 0.06], elbowL: [0.3, 1.16, 0.06],
    kneeR: [-0.12, 0.5, 0.03], kneeL: [0.14, 0.5, 0.05], footR: [-0.13, 0.06, 0], footL: [0.15, 0.06, 0.04],
  }],
  [0.42, {
    hip: [0, 0.96, -0.04], neck: [0, 1.5, -0.1], head: [0, 1.7, -0.07],
    handR: [-0.04, 1.2, 0.12], handL: [0.08, 1.2, 0.16], elbowR: [-0.3, 1.16, -0.04], elbowL: [0.32, 1.16, 0.04],
    kneeR: [-0.1, 0.5, 0.04], kneeL: [0.1, 1.06, 0.36], footR: [-0.1, 0.06, 0], footL: [0.13, 0.62, 0.28],
  }],
  [0.76, {
    hip: [0, 0.82, 0.62], neck: [0, 1.36, 0.52], head: [0, 1.56, 0.58],
    handR: [-0.5, 1.56, 0], handL: [0.24, 1.32, 1.08], elbowR: [-0.44, 1.34, 0.22], elbowL: [0.32, 1.26, 0.8],
    kneeR: [-0.1, 0.45, 0.32], kneeL: [0.1, 0.52, 1.08], footR: [-0.1, 0.08, 0.02], footL: [0.1, 0.06, 1.24],
  }],
  [1, {
    hip: [0, 0.86, 0.92], neck: [-0.05, 1.33, 1.16], head: [0, 1.5, 1.28],
    handR: [-0.45, 1.7, 1.56], handL: [0.24, 1.08, 1.16], elbowR: [-0.42, 1.48, 1.3], elbowL: [0.36, 1.08, 0.96],
    kneeR: [-0.15, 0.5, 0.5], kneeL: [0.1, 0.5, 1.22], footR: [-0.15, 0.2, 0.12], footL: [0.1, 0.06, 1.3],
  }],
  [1.3, {
    hip: [0, 0.86, 1.02], neck: [0.04, 1.17, 1.42], head: [0.07, 1.3, 1.6],
    handR: [0.26, 0.68, 1.66], handL: [0.34, 0.95, 1.12], elbowR: [0.02, 0.9, 1.62], elbowL: [0.4, 1.0, 1.3],
    kneeR: [-0.2, 0.55, 0.86], kneeL: [0.1, 0.5, 1.26], footR: [-0.26, 0.34, 0.5], footL: [0.1, 0.06, 1.3],
  }],
];

export function windupPose(t: number, x: number, z: number): Pose {
  const last = WINDUP[WINDUP.length - 1][0];
  const c = Math.min(Math.max(t, 0), last);
  let i = 0;
  while (i < WINDUP.length - 2 && c > WINDUP[i + 1][0]) i++;
  const [t0, a] = WINDUP[i];
  const [t1, b] = WINDUP[i + 1];
  let k = (c - t0) / (t1 - t0);
  if (i < 2) k = k * k * (3 - 2 * k); // 다리를 들고 내딛을 때는 부드럽게, 팔은 채찍처럼
  const out = {} as Pose;
  for (const j of Object.keys(a) as (keyof Pose)[])
    out[j] = [0, 1, 2].map((n) => a[j][n] + (b[j][n] - a[j][n]) * k + [x, 0, z][n]) as P3;
  return out;
}

export const BATTER: Pose = {
  hip: [-0.98, 0.9, 0.04], neck: [-0.88, 1.42, 0.02], head: [-0.82, 1.62, -0.02],
  handR: [-0.72, 1.42, 0.3], handL: [-0.7, 1.36, 0.27], elbowR: [-0.92, 1.18, 0.42], elbowL: [-0.62, 1.22, 0],
  kneeR: [-0.86, 0.48, 0.32], kneeL: [-0.86, 0.48, -0.26], footR: [-0.96, 0.06, 0.42], footL: [-0.96, 0.06, -0.4],
};
export const BATTER_HANDS = { at: [-0.71, 1.34, 0.28] as P3, dir: [-0.28, 0.86, 0.42] as P3 };

/** 미트를 (x, y)에 대고 앉은 포수 */
export const catcherPose = (x: number, y: number): Pose => ({
  hip: [0.03, 0.42, 1.6], neck: [0.03, 0.94, 1.4], head: [0.03, 1.14, 1.34],
  handL: [x, y, 0.95], elbowL: [x * 0.5 - 0.12, y * 0.4 + 0.42, 1.2],
  handR: [0.26, 0.5, 1.3], elbowR: [0.32, 0.66, 1.42],
  kneeR: [0.32, 0.5, 1.2], kneeL: [-0.28, 0.5, 1.2], footR: [0.28, 0.08, 1.45], footL: [-0.26, 0.08, 1.45],
});
