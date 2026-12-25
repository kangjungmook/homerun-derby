// 풀스윙의 "모았다가 한 방". 가만히 들고 있으면 힘이 차고, 가득 찬 순간에 휘두른다. 네 번의 힘이 모여 비거리가 된다.
// 서버(supabase/functions/derby-blow)도 이 파일로 비거리를 다시 계산한다. 수를 바꾸면 v를 올리고 서버도 배포한다
export const BLOW = {
  v: 1,
  swings: 4,
  fillMs: [1400, 2800], // 가득 차는 데 걸리는 시간. 외워서 치지 못하게 번마다 다르다
  restMs: 1100, // 맞고 나서 다시 모으기까지
  stillMs: 120, // 이만큼 가만히 있어야 차기 시작한다
  least: 0.15, // 이만큼 차기 전의 움직임은 자세를 잡는 것으로 본다
  sharpMs: 200, // 가득 찬 뒤 이 안에 치면 가장 세다
  fadeMs: 1400, // 이때까지 힘이 빠진다
  waitMs: 9000, // 이만큼 치지 않으면 그 번은 지나간다
  stages: [0.6, 1.7], // 쌓인 힘이 이만큼 되면 얼굴이 더 망가진다
  gone: 165, // 이보다 멀리 가면 구장 밖으로 사라진다 (m)
  homer: 119,
  dps: [450, 1000], // 살살 친 것과 온 힘으로 친 것. 힘은 조금만 보태어, 세게 휘둘러 팔이 아플 일이 없게 한다
};
/** 한 번 친 것. charge는 차오른 정도(0~1), late는 가득 찬 뒤 지난 시간(ms), dps는 폰이 돈 빠르기. 치지 않았으면 null */
export type Blow = { charge: number; late: number; dps: number } | null;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** 얼마나 잘 맞춰 쳤는가 (0~1) */
export const timing = (charge: number, late: number) =>
  charge < 1 ? 0.2 + 0.6 * clamp(charge) : 1 - 0.6 * clamp((late - BLOW.sharpMs) / (BLOW.fadeMs - BLOW.sharpMs));
/** 한 번의 힘 (0~1) */
export const powerOf = (b: Blow) => (b ? timing(b.charge, b.late) * (0.85 + 0.15 * clamp((b.dps - BLOW.dps[0]) / (BLOW.dps[1] - BLOW.dps[0]))) : 0);
/** 얼굴이 망가진 정도 (0~2) */
export const stageOf = (sum: number) => BLOW.stages.filter((s) => sum >= s).length;
/** 마지막에 날아간 거리 (m, 소수 한 자리). 마지막을 치지 않으면 날아가지 않는다 */
export function blowFar(all: Blow[]): number {
  const last = powerOf(all[BLOW.swings - 1] ?? null);
  if (!last) return 0;
  const e = all.slice(0, BLOW.swings - 1).reduce((s, b) => s + powerOf(b), 0) / (BLOW.swings - 1);
  return Math.round((40 + 130 * e + 40 * e ** 4) * (0.45 + 0.55 * last) * 10) / 10;
}
/** 친 순간에 띄우는 말 */
export const wordOf = (b: NonNullable<Blow>) => {
  const t = timing(b.charge, b.late);
  return b.charge < 1 ? "너무 일렀습니다" : t > 0.9 ? "완벽합니다" : t > 0.75 ? "잘 맞았습니다" : "힘이 빠졌습니다";
};

/** 받은 것이 정말 네 번 친 기록인가 */
export function parseBlows(x: unknown): Blow[] | null {
  if (!Array.isArray(x) || x.length !== BLOW.swings) return null;
  const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  const ok = x.every((b) => b === null || (typeof b === "object" && num(b.charge, BLOW.least, 1) && num(b.late, 0, BLOW.waitMs) && (b.charge === 1 || b.late === 0) && num(b.dps, 200, 6000)));
  return ok ? x.map((b) => b && { charge: b.charge, late: b.late, dps: b.dps }) : null;
}
/** 이보다 빨리 끝낼 수는 없다 (ms). 다 모으지 않고 친 것은 그만큼 짧다 */
export const shortest = (all: Blow[]) => all.reduce((s, b) => s + (b ? b.charge * BLOW.fillMs[0] + b.late : BLOW.waitMs), (BLOW.swings - 1) * BLOW.restMs);

/** 날아가는 동안의 자리. k는 0~1, side는 옆으로 벗어나는 정도(rad), end는 떨어지는 높이 */
export function flyPath(far: number, k: number, side: number, from: [number, number, number], end: number): [number, number, number] {
  const d = far * (1 - (1 - k) ** 1.35), top = Math.min(46, 8 + far * 0.2);
  return [from[0] + Math.sin(side) * d, from[1] + (end - from[1]) * k + 4 * top * k * (1 - k), from[2] - Math.cos(side) * d];
}
/** 날아가는 시간 (ms) */
export const flyAir = (far: number) => 1500 + far * 11;
