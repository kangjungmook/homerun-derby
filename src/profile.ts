import { load, save } from "./store";
import type { PlayEvent } from "./play-event";
import type { RealTurn } from "./sim/inning";
import type { Player } from "./sim/duel";

/** 로그인한 사람의 지금까지 기록. 서버가 계정의 끝난 판을 모두 더해 준다.
 *  paid: 경험치로 치는 홈런 (한 판에 XP.cap개까지), most: 한 판에 가장 많이 친 홈런, ab: 실전의 타수 */
export interface Profile { games: number; homers: number; paid: number; best: number; most: number; won: number; lost: number; ab: number; hits: number;
  /** 남에게 보이지 않기로 했다 */
  private?: boolean;
  /** 프로필 그림의 번호. 고른 적이 없으면 null */
  face?: number | null;
  /** 개발자 계정. 서버가 확인해서 알려 주고, 이 폰에는 적어 두지 않는다 */
  staff?: boolean }
export const XP = { play: 10, homer: 5, win: 20, cap: 40, coins: 50 }; // cap은 서버의 derby_profile과 같아야 한다

export const xpOf = (p: Profile) => p.games * XP.play + p.paid * XP.homer + p.won * XP.win;
/** 레벨과 그 레벨에서 모은 경험치. 처음에는 30, 한 레벨 오를 때마다 20씩 더 든다 */
export function levelOf(xp: number): { level: number; have: number; need: number } {
  let level = 1, need = 30;
  for (; xp >= need; need += 20) [xp, level] = [xp - need, level + 1];
  return { level, have: xp, need };
}
export type End = Partial<Pick<PlayEvent, "homers" | "best" | "won" | "ab" | "hits">>;
/** 한 판을 더한 기록. 서버가 더하는 것과 같다 */
export function plus(p: Profile, e: End): Profile {
  const hr = e.homers ?? 0;
  return {
    ...p, games: p.games + 1, homers: p.homers + hr, paid: p.paid + Math.min(XP.cap, hr), best: Math.max(p.best, e.best ?? 0), most: Math.max(p.most, hr),
    won: p.won + +(e.won === true), lost: p.lost + +(e.won === false), ab: p.ab + (e.ab ?? 0), hits: p.hits + (e.hits ?? 0),
  };
}
/** 타율: 안타 ÷ 타수. 야구 기록처럼 앞의 0을 뺀다 */
export const average = (p: Profile) => (p.ab ? (p.hits / p.ab).toFixed(3).replace(/^0/, "") : "-");
/** 실전에서 한 사람의 타수와 안타. 볼넷과 희생플라이는 타수에 넣지 않는다 */
export function atBats(turns: RealTurn[], me: Player): { ab: number; hits: number } {
  const own = turns.filter((t) => t.pitcher !== me), hits = own.filter((t) => t.call === "hit").length;
  return { hits, ab: hits + own.filter((t) => t.call === "strikeout" || (t.call === "out" && !(t.play?.fly && t.points))).length };
}

/** 이 폰에 받아 둔 기록. 다른 계정의 것이면 없는 것으로 본다 */
export function profile(): Profile | null {
  const v = load<{ of: string; p: Profile } | null>("profile", null);
  return v && load("google", false) && v.of === load("name", "") ? v.p : null;
}
export const keepProfile = ({ staff: _, ...p }: Profile) => save("profile", { of: load("name", ""), p });

/** 방금 끝난 판이 올린 경험치. 로그인하지 않았으면 null */
export interface Grown { gain: number; from: ReturnType<typeof levelOf>; to: ReturnType<typeof levelOf> }
export function grow(e: End): Grown | null {
  const old = profile();
  if (!old) return null;
  const now = plus(old, e);
  keepProfile(now);
  return { gain: xpOf(now) - xpOf(old), from: levelOf(xpOf(old)), to: levelOf(xpOf(now)) };
}
