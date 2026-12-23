import type { Config } from "./config";
import type { SwingInput } from "./sim/contact";
import type { Pitch } from "./sim/pitch";

/** 손가락이 지나간 자리. t는 ms, x와 y는 홈플레이트 면 위의 위치 (m) */
export interface Touch { t: number; x: number; y: number }

const KEEP = 1200; // ms

/** 처음 누른 자리(path[0])는 오래돼도 남긴다. 얼마나 당겼는지는 거기서부터 잰다 */
export function track(path: Touch[], p: Touch): void {
  const last = path.at(-1);
  // 멈춰 있는 동안에는 이벤트가 오지 않는다. 움직이기 직전까지 그 자리에 있었다고 적는다
  if (last && p.t - last.t > 25) path.push({ ...last, t: p.t - 16 });
  path.push(p);
  while (path.length > 2 && path[1].t < p.t - KEEP) path.splice(1, 1);
}

const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 휘두른 손짓. at은 배트가 공 자리를 지나는 때 (ms), deg는 민 방향, pull은 당긴 거리 (m) */
export interface Flick { at: number; deg: number; speed: number; pull: number }

/** 이 스윙은 너무 일러 헛치지만, 배트를 거두고 다시 휘두를 틈이 남았는가. at은 공이 투수 손을 떠난 때가 0 */
export const again = (pitch: Pitch, at: number, c: Config) =>
  at < 0 || (at < pitch.plateSec * 1000 - c.swing.whiffMs && at + c.input.recoverMs <= pitch.plateSec * 1000 + c.swing.whiffMs);

/**
 * 손짓을 이 공에 대한 스윙으로 바꾼다. at은 공이 투수 손을 떠난 때가 0이다.
 * 배트는 공 쪽으로 반쯤 따라가므로 타이밍이 결과를 가르고, 존을 벗어난 공일수록 따라가지 못한다
 */
export function makeSwing(pitch: Pitch, { at, deg, speed, pull }: Flick, c: Config): SwingInput {
  const [I, S, Z] = [c.input, c.swing, c.zone];
  const { plateX: x, plateY: y } = pitch;
  const late = within((at - pitch.plateSec * 1000) / S.whiffMs, -1, 1);
  // 깊이 당기면 띄우고 얕게 당기면 깎는다. 이르면 공 위를 덮어 구르고, 늦으면 밑을 스쳐 뜬다. 높은 공은 뜨기 쉽다
  const lift = within((pull - I.levelPull) * I.liftPerM, -I.liftMax, I.liftMax) + late * I.lateLift + (y - I.midY) * I.heightLift;
  const missY = (lift / S.launchDegPerMiss) * S.whiffHeight + (y - within(y, Z.low, Z.high)) * I.chase;
  const missX = x * (1 - I.follow) + (x - within(x, -Z.halfWidth, Z.halfWidth)) * I.chase;
  const mm = (v: number, [lo, hi]: number[]) => Math.round(within(v, lo, hi) * 1000);
  return {
    t: Math.max(0, Math.round(at * 10)),
    x: mm(x - missX, I.aimX),
    y: mm(y - missY, I.aimY),
    a: Math.round(within(deg, -S.maxAimDeg, S.maxAimDeg) * 10),
    s: Math.round(Math.min(speed * I.power, 20) * 1000),
  };
}

/**
 * 아래로 모았다가 위로 휘두르기 시작한 순간을 스윙으로 읽는다. 화면 어디서 휘두르든 같다.
 * lifted: 손을 막 뗐다. 짧게 튕긴 것도 친 것으로 본다
 */
export function readSwing(path: Touch[], c: Config, lifted = false): Flick | null {
  const I = c.input;
  const b = path.at(-1);
  if (!b) return null;
  // 손을 천천히 옮기던 구간은 빼고, 빠르게 올라가기 시작한 곳을 찾는다
  const recent = path.filter((p) => p.t >= b.t - 250);
  const gain = (p: Touch) => b.y - p.y - (I.minSpeed * (b.t - p.t)) / 1000;
  const low = recent.reduce((a, p) => (gain(p) >= gain(a) ? p : a));
  const rise = b.y - low.y;
  if (gain(low) <= 0 || rise < (lifted ? I.commit / 2 : I.commit)) return null;
  // 빠르기는 마지막 30ms에서 잰다. 손가락은 휘두르는 동안 점점 빨라진다
  const from = recent.find((p) => p.t >= Math.max(low.t, b.t - 30) && p !== b) ?? low;
  const speed = Math.hypot(b.x - from.x, b.y - from.y) / Math.max(0.004, (b.t - from.t) / 1000);
  const deg = (Math.atan2(b.x - low.x, rise) * 180) / Math.PI;
  return { at: low.t + I.swingMs, deg, speed, pull: Math.max(...path.map((p) => p.y)) - low.y };
}

/**
 * 누르고 있다가 손을 떼는 스윙. 떼는 순간 배트가 공에 닿는다. 당긴 만큼 세지고 뜨며, 당기지 않으면 넘기기 어렵다.
 * 힘과 방향이 흔들릴 일이 없는 대신 끝까지 당겨도 힘이 약하다. 사람이 칠 때의 홈런 비율이 위로 휘두르기와 비슷하도록 맞춘 값이다
 */
export function letGo(path: Touch[], at: number, c: Config): Flick {
  const I = c.input;
  const pull = path.length ? Math.max(0, path[0].y - Math.min(...path.map((p) => p.y))) : 0;
  const k = Math.min(1, pull / I.levelPull);
  return { at, deg: 0, speed: c.swing.fullSpeed * (0.68 + 0.1 * k), pull: I.levelPull + (k * I.liftMax) / I.liftPerM };
}
