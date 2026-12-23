// 이 폰에만 남는 값. 저장이 막힌 브라우저에서는 창을 닫을 때까지만 기억한다.
const kept = new Map<string, string>();
export function load<T>(key: string, fallback: T): T {
  try {
    const v = kept.get(key) ?? localStorage.getItem(`derby.${key}`);
    return v === null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
export function save(key: string, value: unknown) {
  kept.set(key, JSON.stringify(value));
  try { localStorage.setItem(`derby.${key}`, JSON.stringify(value)); } catch { /* 저장이 막힌 브라우저 */ }
}
/** 치는 법: up 아래로 당겼다 위로 휘두르기, off 누르고 있다가 손 떼기. 빈 값은 아직 고르지 않았다 */
export type Way = "up" | "off" | "";
export const settings = { volume: 1, aim: 1, vibrate: true, calm: false, way: "" as Way, ...load("settings", {}) };
