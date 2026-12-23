import type { Config } from "./config";
import type { SwingInput } from "./sim/contact";

/** 손가락이 지나간 자리. t는 ms, x와 y는 홈플레이트 면 위의 위치 (m) */
export interface Touch { t: number; x: number; y: number }

const KEEP = 1200; // ms
const LATEST = 50; // ms, 빠르기와 방향은 공에 닿기 직전 이만큼만 본다

export function track(path: Touch[], p: Touch): void {
  const last = path.at(-1);
  // 멈춰 있는 동안에는 이벤트가 오지 않는다. 움직이기 직전까지 그 자리에 있었다고 적는다
  if (last && p.t - last.t > 25) path.push({ ...last, t: p.t - 16 });
  path.push(p);
  while (path[0].t < p.t - KEEP) path.shift();
}

/** 밀기 시작한 높이(m)에서 나올 배트와 공의 상하 차이. 아래에서 시작할수록 공 밑을 올려친다 */
export function undercut(low: number, plateY: number, c: Config): number {
  const I = c.input;
  const drop = I.midY - low + I.heightShare * (plateY - I.midY);
  const most = c.swing.whiffHeight * 0.95;
  return Math.max(-most, Math.min(most, (drop - I.levelDrop) * I.liftGain));
}

/**
 * 아래로 모았다가 위로 밀어, 손가락이 공 높이를 지나는 순간을 스윙으로 읽는다.
 * path의 t는 공이 투수 손을 떠난 때가 0이다. lifted: 손을 막 뗐다. 공 바로 앞에서 튕기듯 뗀 것도 친 것으로 본다
 */
export function readSwing(path: Touch[], plateY: number, c: Config, lifted = false): SwingInput | null {
  const I = c.input;
  const b = path.at(-1);
  const a = path.at(-2);
  if (!a || !b) return null;
  // 공보다 위에서(또는 바로 밑에서) 밀기 시작했으면 공 위를 휘두른 것이다
  const base = Math.min(...path.filter((p) => p.t >= b.t - 250).map((p) => p.y));
  const over = base > plateY - I.minPush;
  let hit: Touch;
  if (over) {
    if (!(a.y < base + I.overPush && b.y >= base + I.overPush)) return null;
    hit = b;
  } else if (a.y < plateY && b.y >= plateY) {
    const f = (plateY - a.y) / (b.y - a.y);
    hit = { t: a.t + (b.t - a.t) * f, x: a.x + (b.x - a.x) * f, y: plateY };
  } else if (lifted && b.y < plateY) {
    const from = path.find((p) => p.t >= b.t - LATEST)!;
    const wait = ((plateY - b.y) * (b.t - from.t)) / (b.y - from.y);
    if (!(wait > 0 && wait <= I.flickMs)) return null;
    hit = { t: b.t + wait, x: b.x + ((b.x - from.x) * wait) / (b.t - from.t), y: plateY };
  } else return null;

  // 미는 동작이 시작된 곳까지 거슬러 간다
  let low = hit;
  let start = hit;
  for (let i = path.length - 1; i >= 0; i--) {
    const p = path[i];
    if (p.t >= hit.t || p === hit) continue;
    if (p.y > low.y + 0.015) break;
    if (p.y < low.y) low = p;
    if (p.t >= hit.t - LATEST && p.y <= start.y) start = p;
  }
  if (start === hit) start = low;
  const sec = (hit.t - start.t) / 1000;
  const [dx, dy] = [hit.x - start.x, hit.y - start.y];
  const speed = sec > 0 ? Math.hypot(dx, dy) / sec : 0;
  if (speed < I.minSpeed || hit.t < 0) return null;

  const mm = (v: number, [lo, hi]: number[]) => Math.round(Math.min(hi, Math.max(lo, v)) * 1000);
  const most = c.swing.maxAimDeg;
  const angle = Math.max(-most, Math.min(most, (Math.atan2(dx, dy) * 180) / Math.PI));
  return {
    t: Math.round(hit.t * 10),
    x: mm(hit.x, I.aimX),
    y: mm(over ? plateY + c.swing.whiffHeight * 1.2 : plateY - undercut(low.y, plateY, c), I.aimY),
    a: Math.round(angle * 10),
    s: Math.round(Math.min(speed, 20) * 1000),
  };
}
