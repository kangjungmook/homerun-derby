import type { Config } from "../config";
import { edge, LOWER, standHeight, UPPER } from "./stadium";

// 경기장을 벗어난 공이 관중석과 파울 지역 벽에 부딪힌 뒤의 움직임. 보여 주기만 하고 비거리와 판정은 바꾸지 않는다
const SEAT = 0.5; // m, 계단 바닥에서 공이 부딪히는 의자와 사람까지
const MAX_SEC = 3;

const away = (x: number, z: number, park: Config["park"]) => Math.hypot(x, z) - edge((Math.atan2(x, -z) * 180) / Math.PI, park);

/** path: 매 스텝의 위치. touch는 관중석, 벽, 땅 가운데 처음 닿는 스텝 */
export function settle(path: number[], landStep: number, homeRun: boolean, c: Pick<Config, "park" | "physics">): { path: number[]; touch: number } {
  const n = path.length / 3;
  for (let i = 1; i < n; i++) {
    const [x, y, z] = [path[i * 3], path[i * 3 + 1], path[i * 3 + 2]];
    if (!homeRun && Math.abs(x) <= -z) continue; // 페어 지역의 담장은 타구 계산이 맡는다
    const over = away(x, z, c.park);
    const seat = over > LOWER.near && y < standHeight(over) + SEAT;
    if (seat || (homeRun ? i === n - 1 : over > 0 && over <= LOWER.near && y < c.park.fenceHeight)) {
      const v = [0, 1, 2].map((a) => (path[i * 3 + a] - path[i * 3 - 3 + a]) / c.physics.dt);
      return { path: path.slice(0, i * 3).concat(tumble(path.slice(i * 3 - 3, i * 3), v, seat ? over : 0, c)), touch: Math.min(landStep, i) };
    }
  }
  return { path, touch: Math.min(landStep, n - 1) };
}

/** over: 관중석에 떨어졌으면 담장에서 들어간 거리, 땅이면 0 */
function tumble(p: number[], v: number[], over: number, { park, physics }: Pick<Config, "park" | "physics">): number[] {
  const { dt, gravity, ballRadius, bounce, rollDecel } = physics;
  const deck = over >= UPPER.near ? UPPER : LOWER;
  const slope = over ? (deck.y1 - deck.y0) / (deck.far - deck.near) : 0;
  const tilt = Math.hypot(1, slope);
  const behind = !over && away(p[0], p[2], park) > 0; // 담장과 관중석 사이의 틈에 떨어진 홈런
  const [near, far] = over ? [deck.near, deck === LOWER ? UPPER.near - 0.2 : deck.far] : behind ? [0.2, LOWER.near - 0.2] : [-Infinity, -0.1];
  const [hop, keep] = over ? [0.25, 0.45] : [bounce, 0.7]; // 의자와 사람은 공을 많이 죽인다
  const out: number[] = [];
  let rolling = false;
  for (let i = 0; i < MAX_SEC / dt; i++) {
    if (!rolling) v[1] -= gravity * dt;
    for (let a = 0; a < 3; a++) p[a] += v[a] * dt;
    const r = Math.hypot(p[0], p[2]) || 1, u = [p[0] / r, p[2] / r];
    let d = away(p[0], p[2], park);
    const go = v[0] * u[0] + v[2] * u[1];
    if ((d > far && go > 0) || (d < near && go < 0)) { // 벽에 맞고 돌아 나온다
      const back = Math.min(far, Math.max(near, d)) - d;
      for (const [a, k] of [[0, u[0]], [2, u[1]]]) {
        p[a] += back * k;
        v[a] -= 1.35 * go * k;
      }
      d += back;
    }
    const floor = over ? deck.y0 + slope * (d - deck.near) + SEAT : ballRadius;
    if (rolling) {
      const s = Math.hypot(v[0], v[2]), next = s - rollDecel * dt;
      if (next <= 0) break;
      v[0] *= next / s;
      v[2] *= next / s;
    } else if (p[1] <= floor) {
      p[1] = floor;
      const normal = [(-slope * u[0]) / tilt, 1 / tilt, (-slope * u[1]) / tilt];
      const hit = v[0] * normal[0] + v[1] * normal[1] + v[2] * normal[2];
      if (hit < 0) {
        for (let a = 0; a < 3; a++) v[a] = (v[a] - hit * normal[a]) * keep - hit * hop * normal[a];
        if (-hit * hop < 0.8) {
          if (over) { out.push(...p); break; } // 의자 사이에 멈춘다
          rolling = true;
          v[1] = 0;
        }
      }
    }
    out.push(...p);
  }
  return out;
}
