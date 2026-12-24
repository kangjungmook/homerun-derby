// 선수 몸과 글러브 메시를 만들어 src/assets/*.bin에 저장한다. 실행: node scripts/bake-body.ts
// 부드럽게 이어 붙인 거리 함수를 surface nets로 메시화한다.
import { writeFileSync } from "node:fs";
import { BONES, HEAD, L, NECK, R, REST, SLOTS, type Bone, type P3, type Slot } from "../src/view/rig.ts";

const { min, max, hypot, sin, abs } = Math;
type Part = { d: (p: P3) => number; bone: Bone; slot: Slot; k: number };

const lerp = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const onSeg = (p: P3, a: P3, b: P3) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return min(1, max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l));
};
const segDist = (p: P3, a: P3, b: P3) => {
  const q = lerp(a, b, onSeg(p, a, b));
  return hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
/** 반지름이 구간마다 변하는 캡슐 */
const limb = (a: P3, b: P3, rs: number[]) => (p: P3) => {
  const t = onSeg(p, a, b) * (rs.length - 1);
  const i = min(rs.length - 2, t | 0);
  const f = t - i;
  return segDist(p, a, b) - (rs[i] + (rs[i + 1] - rs[i]) * f * f * (3 - 2 * f));
};
const egg = (c: P3, r: P3) => (p: P3) => {
  const q = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]];
  const k0 = hypot(q[0], q[1], q[2]);
  const k1 = hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  return k1 < 1e-9 ? -min(...r) : (k0 * (k0 - 1)) / k1;
};
/** 천의 주름 */
const cloth = (f: (p: P3) => number, amp: number) => (p: P3) =>
  f(p) + amp * sin(p[1] * 52 + 2.2 * sin(p[0] * 27 + 1) + 2 * sin(p[2] * 31)) * (0.5 + 0.5 * sin(p[0] * 13 + p[1] * 11));

// 어깨가 가장 넓고 골반으로 갈수록 좁아진다. 웃옷은 허리띠 위에서 살짝 부푼다
const parts: Part[] = [
  { d: cloth(egg([0, 0.975, -0.012], [0.134, 0.105, 0.108]), 0.001), bone: "pelvis", slot: "pants", k: 0.035 },
  { d: cloth(egg([0, 1.115, 0.002], [0.142, 0.08, 0.106]), 0.0018), bone: "chest", slot: "shirt", k: 0.05 },
  { d: cloth(egg([0, 1.2, 0], [0.143, 0.16, 0.105]), 0.0015), bone: "chest", slot: "shirt", k: 0.06 },
  { d: cloth(egg([0, 1.325, 0.004], [0.176, 0.145, 0.12]), 0.0012), bone: "chest", slot: "shirt", k: 0.06 },
  { d: limb([-0.125, 1.405, -0.008], [0.125, 1.405, -0.008], [0.068, 0.082, 0.068]), bone: "chest", slot: "shirt", k: 0.06 },
  { d: limb(NECK, [0, 1.59, 0.012], [0.053, 0.046]), bone: "head", slot: "skin", k: 0.02 },
  { d: egg(HEAD, [0.076, 0.104, 0.092]), bone: "head", slot: "skin", k: 0.02 },
  { d: egg([0, 1.572, 0.05], [0.046, 0.04, 0.05]), bone: "head", slot: "skin", k: 0.03 },
  { d: egg([0, 1.62, 0.112], [0.012, 0.022, 0.016]), bone: "head", slot: "skin", k: 0.012 },
];
for (const [J, s] of [[R, "R"], [L, "L"]] as const) {
  const up = `upper${s}` as Bone;
  const fo = `fore${s}` as Bone;
  const th = `thigh${s}` as Bone;
  const sh = `shin${s}` as Bone;
  const ft = `foot${s}` as Bone;
  parts.push(
    { d: cloth(limb(J.shoulder, lerp(J.shoulder, J.elbow, 0.68), [0.077, 0.072, 0.07]), 0.0012), bone: up, slot: "shirt", k: 0.06 },
    { d: limb(J.shoulder, J.elbow, [0.058, 0.056, 0.047]), bone: up, slot: "under", k: 0.006 },
    { d: limb(J.elbow, lerp(J.elbow, J.hand, 0.86), [0.047, 0.052, 0.034]), bone: fo, slot: "under", k: 0.02 },
    { d: egg(J.hand, [0.043, 0.058, 0.049]), bone: fo, slot: "hand", k: 0.012 },
    { d: cloth(limb(J.hip, J.knee, [0.086, 0.083, 0.067]), 0.0015), bone: th, slot: "pants", k: 0.035 },
    { d: cloth(limb(J.knee, lerp(J.knee, J.ankle, 0.4), [0.067, 0.069, 0.062]), 0.0015), bone: sh, slot: "pants", k: 0.03 },
    { d: limb(J.knee, J.ankle, [0.05, 0.056, 0.039]), bone: sh, slot: "sock", k: 0.006 },
    { d: egg([J.ankle[0], 0.054, 0.0], [0.05, 0.054, 0.082]), bone: ft, slot: "shoe", k: 0.02 },
    { d: egg([J.toe[0], 0.042, 0.1], [0.055, 0.041, 0.09]), bone: ft, slot: "shoe", k: 0.03 },
  );
}

const smin = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const sdf = (list: Part[]) => (p: P3) => {
  let d = 1e9;
  for (const q of list) d = smin(d, q.d(p), q.k);
  return d;
};

function surfaceNets(f: (p: P3) => number, lo: P3, hi: P3, h: number) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
  const id = (x: number, y: number, z: number) => x + n[0] * (y + n[1] * z);
  const at = (x: number, y: number, z: number): P3 => [lo[0] + x * h, lo[1] + y * h, lo[2] + z * h];
  const g = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) g[id(x, y, z)] = f(at(x, y, z));
  const vid = new Int32Array(g.length).fill(-1);
  const verts: P3[] = [];
  const tris: number[] = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let c = 0;
    const s = [0, 0, 0];
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2;
      const u = e & 1;
      const w = (e >> 1) & 1;
      const o = [0, 0, 0];
      o[(ax + 1) % 3] = u;
      o[(ax + 2) % 3] = w;
      const q = [...o];
      q[ax] = 1;
      const a = g[id(x + o[0], y + o[1], z + o[2])];
      const b = g[id(x + q[0], y + q[1], z + q[2])];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      for (let i = 0; i < 3; i++) s[i] += o[i] + (q[i] - o[i]) * t;
      c++;
    }
    if (!c) continue;
    vid[id(x, y, z)] = verts.length;
    verts.push(at(x + s[0] / c, y + s[1] / c, z + s[2] / c));
  }
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const a = g[id(x, y, z)] < 0;
    const quad = (inside: boolean, p: number, q: number, r: number, s: number) =>
      inside ? tris.push(p, q, r, p, r, s) : tris.push(p, r, q, p, s, r);
    if (a !== g[id(x + 1, y, z)] < 0) quad(a, vid[id(x, y - 1, z - 1)], vid[id(x, y, z - 1)], vid[id(x, y, z)], vid[id(x, y - 1, z)]);
    if (a !== g[id(x, y + 1, z)] < 0) quad(a, vid[id(x - 1, y, z - 1)], vid[id(x - 1, y, z)], vid[id(x, y, z)], vid[id(x, y, z - 1)]);
    if (a !== g[id(x, y, z + 1)] < 0) quad(a, vid[id(x - 1, y - 1, z)], vid[id(x, y - 1, z)], vid[id(x, y, z)], vid[id(x - 1, y, z)]);
  }
  const normals = verts.map((p) => {
    const e = 0.004;
    const v = [0, 1, 2].map((i) => {
      const a: P3 = [...p];
      const b: P3 = [...p];
      a[i] += e;
      b[i] -= e;
      return f(a) - f(b);
    });
    const l = hypot(...v) || 1;
    return v.map((c) => c / l) as P3;
  });
  return { verts, tris, normals };
}

const NEAR: Record<Bone, Bone[]> = {
  pelvis: ["chest", "thighR", "thighL"], chest: ["pelvis", "head", "upperR", "upperL"], head: ["chest"],
  upperR: ["chest", "foreR"], foreR: ["upperR"], upperL: ["chest", "foreL"], foreL: ["upperL"],
  thighR: ["pelvis", "shinR"], shinR: ["thighR", "footR"], thighL: ["pelvis", "shinL"], shinL: ["thighL", "footL"],
  footR: ["shinR"], footL: ["shinL"],
};

/** 머리말(정점 수, 인덱스 수) + 위치 i16x3 + 법선 i8x3 + 뼈 u8x4 + 가중치 u8x4 + 부위 u8 + 인덱스 u16 */
function save(file: string, m: ReturnType<typeof surfaceNets>, list: Part[], skinned: boolean) {
  const nv = m.verts.length;
  if (nv > 65535) throw new Error("정점이 너무 많음");
  const buf = Buffer.alloc(8 + nv * 18 + m.tris.length * 2);
  buf.writeUInt32LE(nv, 0);
  buf.writeUInt32LE(m.tris.length, 4);
  let o = 8;
  for (const p of m.verts) for (const c of p) o = buf.writeInt16LE(Math.round(c * 16000), o);
  for (const p of m.normals) for (const c of p) o = buf.writeInt8(Math.round(c * 127), o);
  const own = m.verts.map((p) => list.reduce((a, b) => (b.d(p) < a.d(p) ? b : a)));
  const skin = m.verts.map((p, i) => {
    if (!skinned) return [[0, 1]];
    // 어깨는 팔을 따라 서서히 넘겨준다. 거리로만 나누면 팔을 들 때 어깨가 공처럼 따로 논다
    const side = p[0] < 0 ? "R" : "L";
    const [a, b] = REST[`upper${side}`];
    const len2 = a.reduce((n, v, k) => n + (b[k] - v) ** 2, 0);
    const along = a.reduce((n, v, k) => n + (p[k] - v) * (b[k] - v), 0) / Math.sqrt(len2);
    const up: Bone = `upper${side}`;
    if ((own[i].bone === "chest" && p[1] > 1.12) || (own[i].bone === up && along < 0.13)) {
      const ease = (x: number) => { const t = Math.min(1, max(0, x)); return t * t * (3 - 2 * t); };
      const near = (bone: Bone) => Math.min(...list.filter((q) => q.bone === bone).map((q) => q.d(p)));
      // 바깥쪽일수록 팔, 안쪽일수록 몸통. 소매 위의 점은 팔 길이 방향으로도 넘겨서 겨드랑이가 늘어나지 않게 한다
      const out = ease((abs(p[0]) + 0.35 * (p[1] - 1.36) - 0.13) / 0.12);
      const w = out + (max(out, ease(along / 0.12)) - out) * ease((near("chest") - near(up)) / 0.05);
      return [[BONES.indexOf("chest"), 1 - w], [BONES.indexOf(up), w]].sort((x, y) => y[1] - x[1]);
    }
    const cand = [own[i].bone, ...NEAR[own[i].bone]].map((b) => {
      const d = max(0.012, segDist(p, ...REST[b]));
      return [BONES.indexOf(b), d ** -7];
    });
    cand.sort((a, b) => b[1] - a[1]);
    const top = cand.slice(0, 4);
    const sum = top.reduce((a, b) => a + b[1], 0);
    return top.map(([b, w]) => [b, w / sum]);
  });
  for (const s of skin) for (let i = 0; i < 4; i++) o = buf.writeUInt8(s[i]?.[0] ?? 0, o);
  for (const s of skin) {
    const w = [0, 1, 2, 3].map((i) => Math.round((s[i]?.[1] ?? 0) * 255));
    w[0] += 255 - w[0] - w[1] - w[2] - w[3];
    for (const x of w) o = buf.writeUInt8(x, o);
  }
  // 웃옷과 바지는 허리띠(y 1.04)에서 딱 갈라진다
  own.forEach((p, i) => {
    const trunk = skinned && (p.slot === "pants" || p.slot === "shirt") && m.verts[i][1] > 0.95 && m.verts[i][1] < 1.15;
    o = buf.writeUInt8(SLOTS.indexOf(trunk ? (m.verts[i][1] > 1.04 ? "shirt" : "pants") : p.slot), o);
  });
  for (const t of m.tris) o = buf.writeUInt16LE(t, o);
  writeFileSync(new URL(`../src/assets/${file}`, import.meta.url), buf);
  console.log(file, nv, "정점", m.tris.length / 3, "삼각형", (buf.length / 1024).toFixed(0) + "KB");
}

save("body.bin", surfaceNets(sdf(parts), [-0.62, -0.03, -0.2], [0.62, 1.82, 0.24], 0.0145), parts, true);

// 글러브: 손목이 원점, 손가락은 +y, 손바닥은 +z
const g = (d: Part["d"], k = 0.018): Part => ({ d, bone: "pelvis", slot: "skin", k });
const pocket = egg([0, 0.1, 0.075], [0.075, 0.085, 0.055]);
const mitt = [
  g(egg([0, 0.085, 0], [0.098, 0.098, 0.045])), g(limb([0, -0.03, -0.01], [0, 0.03, 0], [0.043, 0.05])),
  ...[-0.062, -0.022, 0.02, 0.06].map((x) => g(limb([x, 0.1, 0], [x * 1.35, 0.225 - abs(x) * 0.45, 0.035], [0.027, 0.023]))),
  g(limb([0.07, 0.05, 0.01], [0.135, 0.14, 0.05], [0.03, 0.025])),
  g(limb([0.075, 0.17, 0.035], [0.12, 0.135, 0.045], [0.014, 0.014])),
];
const body = sdf(mitt);
save("glove.bin", surfaceNets((p) => max(body(p), -pocket(p)), [-0.15, -0.09, -0.07], [0.18, 0.27, 0.11], 0.0085), mitt, false);
