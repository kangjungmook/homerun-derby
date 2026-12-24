import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { oklch } from "./color";

const V = THREE.Vector3;
/** 배트를 축(+y)으로 본 자리. deg: 손목 쪽(+z)에서 손등 쪽(+x)으로 잰 각도, r: 축에서의 거리 */
const around = (deg: number, r: number, y: number) =>
  new V(Math.sin((deg * Math.PI) / 180) * r, y, Math.cos((deg * Math.PI) / 180) * r);

/** 끝으로 갈수록 가늘어지는 손가락 하나. 끝은 둥글게 막는다 */
function finger(points: THREE.Vector3[], r0: number, r1: number) {
  const [rings, sides] = [16, 9];
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, rings, 1, sides);
  const p = g.getAttribute("position");
  for (let i = 0; i <= rings; i++) {
    const c = curve.getPointAt(i / rings);
    // 마디에서는 조금 굵어진다
    const r = (r0 + ((r1 - r0) * i) / rings) * (1 + 0.07 * Math.cos((i / rings) * Math.PI * 6));
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r);
    }
  }
  const cap = (at: THREE.Vector3, r: number) => new THREE.SphereGeometry(r, 9, 7).translate(at.x, at.y, at.z);
  return mergeGeometries([g, cap(points[0], r0 * 1.08), cap(points[points.length - 1], r1)]);
}

function paint(g: THREE.BufferGeometry, color: (p: THREE.Vector3) => THREE.Color) {
  const pos = g.getAttribute("position");
  const out = new Float32Array(pos.count * 3);
  const v = new V();
  for (let i = 0; i < pos.count; i++) color(v.fromBufferAttribute(pos, i)).toArray(out, i * 3);
  return g.setAttribute("color", new THREE.BufferAttribute(out, 3));
}

const WHITE = oklch(0.9, 0.008, 90);
const NAVY = oklch(0.32, 0.055, 258);
/** 장갑의 손목 띠에서 팔이 시작하는 거리 (m) */
const WRIST = 0.088;

/** 배트를 감아쥔 오른손. 원점이 쥔 자리, +y가 배트 끝, +z가 손목. 왼손은 x를 뒤집어 쓴다 */
export function gripGeometry(under = NAVY, glove = WHITE) {
  const parts: THREE.BufferGeometry[] = [0.033, 0.011, -0.011, -0.032].map((y, i) => {
    const s = [0.96, 1.04, 1, 0.86][i];
    return paint(finger([
      around(52, 0.04, y * 0.95), around(84, 0.039 * s, y), around(135, 0.034 * s, y), around(188, 0.029 * s, y - 0.002),
      around(240, 0.023, y - 0.003), around(290, 0.0225, y - 0.003),
    ], 0.0118 * s, 0.0094 * s), (p) => {
      // 손가락 사이와 안쪽은 어둡다
      const seam = Math.abs(p.y - y) / 0.011;
      return (p.x > 0.034 && p.z > -0.004 && p.z < 0.014 ? under : glove).clone().multiplyScalar((1 - 0.5 * Math.min(1, seam) ** 4) * (0.62 + 0.38 * Math.min(1, Math.hypot(p.x, p.z) / 0.04)));
    });
  });
  const shade = (p: THREE.Vector3) => glove.clone().multiplyScalar(0.72 + 0.28 * Math.min(1, Math.max(0, p.x / 0.03)));
  // 손등, 손바닥, 엄지
  parts.push(
    paint(new THREE.SphereGeometry(1, 20, 14).scale(0.0165, 0.045, 0.043).rotateY(-0.42).translate(0.0275, 0, 0.038), shade),
    paint(new THREE.SphereGeometry(1, 16, 12).scale(0.021, 0.04, 0.032).translate(0.004, 0.002, 0.045), shade),
    paint(finger([new V(0.002, 0.016, 0.052), around(-38, 0.038, 0.034), around(-82, 0.033, 0.045), around(-128, 0.027, 0.048)], 0.0145, 0.0102), shade),
  );
  // 손목 띠
  parts.push(paint(new THREE.CylinderGeometry(0.0315, 0.029, 0.036, 18, 3).rotateX(Math.PI / 2).translate(0.01, 0, WRIST - 0.012),
    (p) => (Math.abs(p.z - WRIST + 0.012) < 0.008 ? WHITE : under)));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  return g;
}

const JERSEY = oklch(0.4, 0.06, 255);
const [UPPER, FORE] = [0.33, 0.31]; // m, 어깨에서 팔꿈치, 팔꿈치에서 손목

/** 팔 한 토막. y = 0에서 1까지고 길이는 늘려 쓴다. rings: [반지름, y], 납작한 정도 flat, 옷 주름의 깊이 fold */
function limb(rings: number[][], flat: number, fold: number, color: (y: number) => THREE.Color) {
  const line = new THREE.SplineCurve(rings.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(40);
  const g = new THREE.LatheGeometry(line, 28);
  const p = g.getAttribute("position");
  const shade: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(pz, px);
    // 팔을 비스듬히 감는 주름. 접히는 팔꿈치 쪽일수록 깊다
    const w = Math.sin(py * 34 + Math.sin(a) * 2.2) * 0.6 + Math.sin(py * 21 - Math.cos(a) * 3 + 1) * 0.4;
    const k = 1 + fold * w;
    p.setXYZ(i, px * k, py, pz * k * flat);
    shade.push(1 + fold * 5 * w);
  }
  g.computeVertexNormals();
  let i = 0;
  return paint(g, (v) => color(v.y).clone().multiplyScalar(shade[i++]));
}
/** 팔꿈치(y = 0)에서 손목(y = 1)까지. 팔꿈치 쪽 1/3에서 가장 굵고 손목은 납작하다 */
export const forearmGeometry = (under = NAVY) => limb(
  [[0.044, -0.06], [0.047, 0], [0.052, 0.18], [0.052, 0.32], [0.045, 0.55], [0.036, 0.78], [0.031, 0.93], [0.03, 1.02]], 0.88, 0.018,
  (y) => (y > 0.86 && y < 0.9 ? WHITE : under),
);
/** 어깨(y = 0)에서 팔꿈치(y = 1)까지. 잘린 끝이 보이지 않게 어깨 뒤로 더 길다. 유니폼 소매가 팔꿈치 위에서 끝난다 */
export const upperArmGeometry = (under = NAVY, shirt = JERSEY) => limb(
  [[0.1, -2], [0.09, -0.6], [0.085, 0], [0.083, 0.3], [0.08, 0.6], [0.079, 0.7], [0.076, 0.715], [0.052, 0.72], [0.05, 0.85], [0.047, 1], [0.042, 1.06]], 0.95, 0.022,
  (y) => (y > 0.716 ? under : y > 0.65 ? WHITE : shirt),
);

const [x, y, z, wrist, elbow, mid] = [new V(), new V(), new V(), new V(), new V(), new V()];
const basis = new THREE.Matrix4();
const UP = new V(0, 1, 0);
export interface Arm { hand: THREE.Mesh; fore: THREE.Mesh; upper: THREE.Mesh }
/** 두 점 사이에 팔 토막을 놓는다 */
function span(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  m.position.copy(a);
  mid.copy(b).sub(a);
  m.scale.set(1, mid.length(), 1);
  m.quaternion.setFromUnitVectors(UP, mid.normalize());
}
/** 배트를 쥔 손과 그 팔을 놓는다. at: 쥔 자리, along: 배트 방향, shoulder: 어깨, pole: 팔꿈치가 벌어지는 쪽 */
export function placeArm({ hand, fore, upper }: Arm, at: THREE.Vector3, along: THREE.Vector3, shoulder: THREE.Vector3, pole: THREE.Vector3) {
  // 팔꿈치는 어깨와 손목 사이에서 남는 팔 길이만큼 pole 쪽으로 꺾인다. 모자라면 조금 늘인다
  const bend = (to: THREE.Vector3) => {
    mid.copy(to).sub(shoulder);
    const d = mid.length();
    const s = Math.max(1, d / (UPPER + FORE) / 0.985);
    const [u, f] = [UPPER * s, FORE * s];
    const a = (u * u - f * f + d * d) / (2 * d);
    mid.divideScalar(d);
    x.copy(pole).addScaledVector(mid, -pole.dot(mid)).normalize();
    elbow.copy(shoulder).addScaledVector(mid, a).addScaledVector(x, Math.sqrt(Math.max(0, u * u - a * a)));
  };
  bend(at);
  y.copy(along);
  z.copy(elbow).sub(at);
  z.addScaledVector(y, -z.dot(y)).normalize();
  x.crossVectors(y, z);
  hand.position.copy(at);
  hand.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  wrist.copy(at).addScaledVector(z, WRIST).addScaledVector(x, 0.01 * hand.scale.x);
  bend(wrist);
  span(fore, elbow, wrist);
  span(upper, shoulder, elbow);
}
