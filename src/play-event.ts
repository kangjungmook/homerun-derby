import type { Level } from "./config";

export const PLAY_MODES = ["derby", "rush", "real", "save", "boss", "swing", "ranked", "duel", "duel-real"] as const;
export type PlayMode = (typeof PLAY_MODES)[number];
export interface PlayEvent { id: string; mode: PlayMode; level: Level; done: boolean; homers: number | null; best: number | null; won: boolean | null;
  /** 실전의 타수와 안타. 이 값을 모르던 때의 폰은 보내지 않는다 */
  ab?: number | null; hits?: number | null;
  /** 치는 법. 투수로 던지는 경기와 옛 버전에는 없다 */
  way?: "up" | "aim" | null }

/** 무작위 번호. 하이픈 없는 32자리 */
export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** 폰이 보낸 경기 통계에서 아는 값만 골라 담는다. 형식이 다르면 null */
export function parsePlay(value: unknown): PlayEvent | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const within = (x: unknown, max: number) => x === null || (typeof x === "number" && x >= 0 && x <= max);
  if (!isId(v.id) || !PLAY_MODES.includes(v.mode as PlayMode) || !["easy", "normal", "hard"].includes(v.level as string) || typeof v.done !== "boolean" ||
      !within(v.homers, 999) || !(v.homers === null || Number.isInteger(v.homers)) || !within(v.best, 300) || !(v.won === null || typeof v.won === "boolean")) return null;
  const { ab = null, hits = null } = v as { ab?: unknown; hits?: unknown };
  if ((ab === null) !== (hits === null) || (ab !== null && !(Number.isInteger(ab) && Number.isInteger(hits) && within(ab, 500) && within(hits, ab as number)))) return null;
  const { way = null } = v as { way?: unknown };
  if (way !== null && way !== "up" && way !== "aim") return null;
  return { id: v.id, mode: v.mode as PlayMode, level: v.level as Level, done: v.done, homers: v.homers as number | null, best: v.best as number | null, won: v.won as boolean | null, ab: ab as number | null, hits: hits as number | null, way };
}
