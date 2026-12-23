// 선수 몸의 기준 자세. scripts/bake-body.ts(메시 생성)와 people.ts(동작)가 함께 쓴다.
// +z가 정면, 사람 기준 오른쪽이 -x. 단위 m
export type P3 = [number, number, number];

export const BONES = [
  "pelvis", "chest", "head", "upperR", "foreR", "upperL", "foreL", "thighR", "shinR", "thighL", "shinL", "footR", "footL",
] as const;
export type Bone = (typeof BONES)[number];

const side = (s: number) => ({
  shoulder: [0.172 * s, 1.415, -0.005] as P3,
  elbow: [0.352 * s, 1.205, -0.015] as P3,
  hand: [0.535 * s, 1.0, 0.01] as P3,
  hip: [0.092 * s, 0.93, 0] as P3,
  knee: [0.118 * s, 0.5, 0.015] as P3,
  ankle: [0.128 * s, 0.085, -0.015] as P3,
  toe: [0.14 * s, 0.045, 0.15] as P3,
});
export const R = side(-1);
export const L = side(1);
export const HIP: P3 = [0, 0.95, 0];
export const WAIST: P3 = [0, 1.11, 0];
export const NECK: P3 = [0, 1.49, -0.005];
export const HEAD: P3 = [0, 1.635, 0.02];

export const REST: Record<Bone, [P3, P3]> = {
  pelvis: [HIP, WAIST], chest: [WAIST, NECK], head: [NECK, HEAD],
  upperR: [R.shoulder, R.elbow], foreR: [R.elbow, R.hand], upperL: [L.shoulder, L.elbow], foreL: [L.elbow, L.hand],
  thighR: [R.hip, R.knee], shinR: [R.knee, R.ankle], thighL: [L.hip, L.knee], shinL: [L.knee, L.ankle],
  footR: [R.ankle, R.toe], footL: [L.ankle, L.toe],
};

/** 색을 나눠 입히는 부위 */
export const SLOTS = ["skin", "shirt", "under", "pants", "sock", "shoe", "hand"] as const;
export type Slot = (typeof SLOTS)[number];
