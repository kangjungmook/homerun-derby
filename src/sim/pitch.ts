import type { Config } from "../config";
import { step, type Ball } from "./flight";
import { RPM, rng, type Vec } from "./math";

export type PitchType = keyof Config["pitch"]["types"];

/** 투구 폼. from: 공이 손을 떠나는 자리(x, y m), speed: 오버핸드보다 얼마나 느린지. 랭킹과 홈런 더비는 늘 오버핸드다 */
export const ARMS = {
  over: { name: "오버핸드", from: null, speed: 1 },
  side: { name: "사이드암", from: [-0.3, 1.12], speed: 0.97 },
  under: { name: "언더핸드", from: [-0.16, 0.44], speed: 0.93 },
} as const;
export type Arm = keyof typeof ARMS;
export const isArm = (a: unknown): a is Arm => typeof a === "string" && Object.hasOwn(ARMS, a);

export interface Pitch {
  /** 없으면 오버핸드 */
  arm?: Arm;
  type: PitchType;
  kmh: number;
  /** 매 스텝의 위치 (x, y, z 연속) */
  path: number[];
  /** 공이 홈플레이트 면(z = 0)을 지나는 시각과 위치 */
  plateSec: number;
  plateX: number;
  plateY: number;
  plateSpeed: number; // m/s
}

function fly(from: Vec, v: Vec, w: Vec, c: Config, extraSteps: number) {
  const b: Ball = { p: [...from], v: [...v], w };
  const path: number[] = [...b.p];
  const dt = c.physics.dt;
  let plate: Omit<Pitch, "type" | "kmh" | "path" | "arm"> | null = null;
  let after = 0;
  for (let i = 0; i < 1200 && after <= extraSteps; i++) {
    const [x0, y0, z0] = b.p;
    step(b, c.physics);
    path.push(...b.p);
    if (plate) after++;
    else if (b.p[2] >= 0) {
      const f = -z0 / (b.p[2] - z0);
      plate = {
        plateSec: (i + f) * dt,
        plateX: x0 + (b.p[0] - x0) * f,
        plateY: y0 + (b.p[1] - y0) * f,
        plateSpeed: Math.sqrt(b.v[0] * b.v[0] + b.v[1] * b.v[1] + b.v[2] * b.v[2]),
      };
    }
  }
  if (!plate) throw new Error("투구가 홈플레이트에 도달하지 못함: config.pitch 확인");
  return { path, ...plate };
}

export function throwPitch(type: PitchType, kmh: number, tx: number, ty: number, c: Config, arm: Arm = "over"): Pitch {
  const [x0, y0] = ARMS[arm].from ?? [0, c.pitch.releaseHeight];
  const from: Vec = [x0, y0, -c.pitch.distance];
  const t = c.pitch.types[type];
  const w = t.axis.map((a) => a * t.rpm * RPM) as Vec;
  const speed = kmh / 3.6;
  // 휘는 양까지 감안해 목표점에 꽂히도록 조준을 반복 보정한다.
  let ax = tx;
  let ay = ty;
  let v: Vec = [0, 0, speed];
  for (let i = 0; i < 8; i++) {
    const dx = ax - x0;
    const dy = ay - y0;
    const d = Math.sqrt(dx * dx + dy * dy + c.pitch.distance * c.pitch.distance);
    v = [(speed * dx) / d, (speed * dy) / d, (speed * c.pitch.distance) / d];
    const r = fly(from, v, w, c, 0);
    ax += tx - r.plateX;
    ay += ty - r.plateY;
  }
  return { type, kmh, ...(arm !== "over" && { arm }), ...fly(from, v, w, c, 60) };
}

/** n이 정해진 공보다 많으면 앞의 공은 그대로 두고 이어서 던진다. 더 던지는 공은 갈수록 빨라지다 멈춘다 */
export function makePitches(seed: number, c: Config, n = c.pitch.count): Pitch[] {
  const rand = rng(seed);
  const P = c.pitch;
  const warm = P.warmupKmh.length;
  return Array.from({ length: n }, (_, i) => {
    const warmup = i < warm;
    const ramp = Math.min(2, (i - warm) / Math.max(1, P.count - warm - 1));
    const base = warmup ? P.warmupKmh[i] : P.startKmh + (P.endKmh - P.startKmh) * ramp;
    const kmh = base + (rand() - 0.5) * 3;
    const spread = warmup ? 0.5 : 1;
    const mid = (P.targetLow + P.targetHigh) / 2;
    const tx = (rand() * 2 - 1) * P.targetHalfWidth * spread;
    const ty = mid + (rand() - 0.5) * (P.targetHigh - P.targetLow) * spread;
    return throwPitch(P.derbyType as PitchType, kmh, tx, ty, c);
  });
}
