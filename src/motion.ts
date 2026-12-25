// 폰을 배트처럼 쥐고 휘두른 것을 센서로 읽는다
/** 스윙으로 보는 기준. 도/초 */
export const SENSE = {
  start: 480, // 이보다 빨리 돌기 시작하면 스윙이 시작된 것
  least: 620, // 가장 빠른 순간이 이보다 느리면 손을 옮긴 것
  drop: 0.86, // 가장 빠른 순간에서 이만큼 줄면 공을 지나간 것
  maxMs: 130, // 계속 빨라지는 중이어도 이만큼만 기다린다
  rest: 200, // 이만큼 느려져야 다음 스윙을 읽는다
  still: 140, // 가만히 들고 있다고 보는 한계
  full: 1300, // 온 힘으로 휘두른 것
};
/** 연달아 때릴 때의 기준. 손목만 써도 읽고, 기다리지 않고 바로 알린다 */
export const LIGHT: typeof SENSE = { ...SENSE, start: 260, least: 330, rest: 190, maxMs: 75 };
/** 센서가 한 번 알려 준 값. t는 ms, dps는 도는 빠르기 */
export interface Turn { t: number; dps: number }
/** at은 배트가 가장 빨랐던 때 */
export interface Cut { at: number; dps: number }

/** 도는 빠르기를 이어서 넣으면, 스윙이 가장 빨라진 순간이 지나자마자 한 번 알려 준다 */
export function createReader(sense = SENSE) {
  let from = 0, best: Turn | null = null, armed = true, moved = -Infinity;
  return {
    feed(s: Turn): Cut | null {
      if (s.dps > SENSE.still) moved = s.t;
      if (!armed) {
        armed = s.dps < sense.rest;
        return null;
      }
      if (!best) {
        if (s.dps >= sense.start) [from, best] = [s.t, s];
        return null;
      }
      if (s.dps > best.dps) best = s;
      if (s.dps > best.dps * sense.drop && s.t - from < sense.maxMs) return null;
      const done = best;
      best = null;
      armed = s.dps < sense.rest;
      return done.dps >= sense.least ? { at: done.t, dps: done.dps } : null;
    },
    /** 가만히 들고 있은 지 얼마나 됐는가 (ms) */
    stillFor: (now: number) => now - moved,
  };
}

/** 배트 끝의 빠르기 (km/h). 폰이 돈 빠르기에 팔과 배트 길이를 곱한 어림값 */
export const tipKmh = (dps: number) => Math.round(((dps * Math.PI) / 180) * 1.5 * 3.6);

type Motion = Pick<DeviceMotionEvent, "rotationRate" | "acceleration">;
/** 자이로가 없는 폰은 바깥으로 쏠리는 힘에서 도는 빠르기를 거꾸로 구한다. 값이 없으면 null */
export function dpsOf(e: Motion): number | null {
  const r = e.rotationRate;
  if (r && r.alpha !== null && r.beta !== null && r.gamma !== null) return Math.hypot(r.alpha, r.beta, r.gamma);
  const a = e.acceleration;
  if (!a || a.x === null || a.y === null || a.z === null) return null;
  return (Math.sqrt(Math.hypot(a.x, a.y, a.z) / 0.6) * 180) / Math.PI;
}

let reader = createReader();
let onCut: ((c: Cut) => void) | null = null;
let seen = false;
let lock: { release(): Promise<void> } | null = null;

function hear(e: DeviceMotionEvent) {
  const dps = dpsOf(e);
  if (dps === null) return;
  seen = true;
  const now = performance.now();
  const cut = reader.feed({ t: Math.abs(e.timeStamp - now) < 200 ? e.timeStamp : now, dps });
  if (cut) onCut?.(cut);
}

/** 만지지 않는 동안에도 화면이 꺼지지 않게 한다 */
const awake = async () => {
  if (!onCut || document.hidden) return;
  try { lock = await (navigator as { wakeLock?: { request(t: "screen"): Promise<typeof lock> } }).wakeLock?.request("screen") ?? null; } catch { /* 막힌 브라우저 */ }
  if (!onCut) sleep();
};
const sleep = () => { void lock?.release().catch(() => {}); lock = null; };
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => void awake());

/** 센서를 켠다. 아이폰은 버튼을 누른 그 자리에서 불러야 허용할지 묻는 창이 뜬다 */
export async function startMotion(cut: (c: Cut) => void): Promise<"ok" | "denied" | "none"> {
  stopMotion();
  const E = (window as { DeviceMotionEvent?: { requestPermission?(): Promise<string> } }).DeviceMotionEvent;
  if (!E) return "none";
  try {
    if (E.requestPermission && (await E.requestPermission()) !== "granted") return "denied";
  } catch { return "denied"; }
  reader = createReader();
  seen = false;
  addEventListener("devicemotion", hear);
  // 센서가 없는 컴퓨터도 이벤트 이름은 있다. 진짜 값이 오는지 본다
  for (let i = 0; i < 15 && !seen; i++) await new Promise((ok) => setTimeout(ok, 100));
  if (!seen) {
    stopMotion();
    return "none";
  }
  onCut = cut;
  void awake();
  return "ok";
}
export function stopMotion() {
  removeEventListener("devicemotion", hear);
  onCut = null;
  sleep();
}
/** 연달아 때리는 동안에는 작은 움직임도 읽는다 */
export const lightly = (on: boolean) => void (reader = createReader(on ? LIGHT : SENSE));
export const stillFor = () => reader.stillFor(performance.now());
