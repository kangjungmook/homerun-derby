import type { Config } from "../config";
import { len, type Vec } from "./math";

export interface Ball {
  p: Vec; // m
  v: Vec; // m/s
  w: Vec; // rad/s
}

/** 공을 dt만큼 전진시킨다 (중력 + 항력 + 마그누스). 투구와 타구가 함께 쓴다. */
export function step(b: Ball, c: Config["physics"]): void {
  const { p, v, w } = b;
  const dt = c.dt;
  const speed = len(...v);
  const spin = len(...w);
  let ax = 0;
  let ay = -c.gravity;
  let az = 0;
  if (speed > 0) {
    const r = c.ballRadius;
    const k = (0.5 * c.airDensity * 3.141592653589793 * r * r) / c.ballMass;
    const s = (r * spin) / speed;
    const drag = k * (c.dragCd + c.dragSpin * s) * speed;
    ax -= drag * v[0];
    ay -= drag * v[1];
    az -= drag * v[2];
    if (spin > 0) {
      const lift = (k * (s / (c.liftA + c.liftB * s)) * speed) / spin;
      ax += lift * (w[1] * v[2] - w[2] * v[1]);
      ay += lift * (w[2] * v[0] - w[0] * v[2]);
      az += lift * (w[0] * v[1] - w[1] * v[0]);
    }
  }
  p[0] += v[0] * dt + 0.5 * ax * dt * dt;
  p[1] += v[1] * dt + 0.5 * ay * dt * dt;
  p[2] += v[2] * dt + 0.5 * az * dt * dt;
  v[0] += ax * dt;
  v[1] += ay * dt;
  v[2] += az * dt;
}

/** 홈에서 (x, z) 방향의 담장까지 거리. 좌우 폴에서 가운데로 갈수록 깊어진다. */
export function fenceAt(x: number, z: number, park: Config["park"]): number {
  const d = Math.sqrt(x * x + z * z);
  if (d === 0) return park.fenceCenter;
  const t = (-z / d - Math.SQRT1_2) / (1 - Math.SQRT1_2);
  return park.fenceLine + (park.fenceCenter - park.fenceLine) * Math.min(1, Math.max(0, t));
}

export interface HitFlight {
  /** 매 스텝의 위치 (x, y, z 연속). 화면 재생용 */
  path: number[];
  /** 첫 낙하(또는 담장 충돌) 스텝 */
  landStep: number;
  distance: number; // m
  fair: boolean;
  homeRun: boolean;
  apex: number; // m
}

export function flyHit(start: Ball, c: Config): HitFlight {
  const b: Ball = { p: [...start.p], v: [...start.v], w: [...start.w] };
  const ph = c.physics;
  const R = ph.ballRadius;
  const path: number[] = [...b.p];
  const maxSteps = Math.round(ph.maxFlightSec / ph.dt);
  let landStep = -1;
  let distance = 0;
  let fair = false;
  let homeRun = false;
  let past = false; // 담장을 지났는가
  let apex = b.p[1];

  for (let i = 1; i <= maxSteps; i++) {
    const [px, , pz] = b.p;
    const rolling = landStep >= 0 && b.p[1] <= R && b.v[1] === 0;
    if (rolling) {
      const s = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]);
      const air = (0.5 * ph.airDensity * 3.141592653589793 * R * R * ph.dragCd * s * s) / ph.ballMass;
      const next = s - (ph.rollDecel + air) * ph.dt;
      if (next <= 0) break;
      b.v[0] *= next / s;
      b.v[2] *= next / s;
      b.p[0] += b.v[0] * ph.dt;
      b.p[2] += b.v[2] * ph.dt;
    } else {
      step(b, ph);
    }
    if (b.p[1] > apex) apex = b.p[1];

    const d = Math.sqrt(b.p[0] * b.p[0] + b.p[2] * b.p[2]);
    const inFair = Math.abs(b.p[0]) <= -b.p[2];
    if (!past && inFair && d >= fenceAt(b.p[0], b.p[2], c.park)) {
      if (b.p[1] > c.park.fenceHeight) {
        past = true;
        if (landStep < 0) homeRun = true;
      } else {
        // 담장에 맞고 튕김
        if (landStep < 0) {
          landStep = i;
          distance = d;
          fair = true;
        }
        const nx = b.p[0] / d;
        const nz = b.p[2] / d;
        const out = b.v[0] * nx + b.v[2] * nz;
        if (out > 0) {
          b.v[0] -= (1 + ph.bounce) * out * nx;
          b.v[2] -= (1 + ph.bounce) * out * nz;
        }
        b.p[0] = px;
        b.p[2] = pz;
      }
    }

    if (b.p[1] <= R && b.v[1] < 0) {
      b.p[1] = R;
      if (landStep < 0) {
        landStep = i;
        distance = d;
        fair = homeRun || inFair;
      }
      if (homeRun) {
        path.push(...b.p);
        break;
      }
      // 미끄러지며 잃는 속도는 땅을 누른 세기에 비례하고, 구르기 시작하면(2/7을 잃으면) 더 잃지 않는다
      const s = Math.sqrt(b.v[0] * b.v[0] + b.v[2] * b.v[2]);
      const keep = s > 0 ? 1 - Math.min(2 / 7, (ph.turfGrip * (1 + ph.bounce) * -b.v[1]) / s) : 0;
      b.v[1] = -b.v[1] * ph.bounce;
      b.v[0] *= keep;
      b.v[2] *= keep;
      b.w = [0, 0, 0];
      if (b.v[1] < 0.6) b.v[1] = 0;
    }
    path.push(...b.p);
  }
  if (landStep < 0) landStep = path.length / 3 - 1;
  return { path, landStep, distance, fair, homeRun, apex };
}
