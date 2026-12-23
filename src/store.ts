import { isBat } from "./config";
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
export const bat = () => {
  const b = load<unknown>("bat", "standard");
  return isBat(b) ? b : "standard";
};
export const settings = { volume: 1, aim: 1, vibrate: true, calm: false, ...load("settings", {}) };
