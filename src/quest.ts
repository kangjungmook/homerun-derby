import type { ShopId } from "./bats";
import { levelOf, xpOf, type Profile } from "./profile";

/** 도전과제. 기록이 goal에 닿으면 보상을 하나 받는다. 코인을 주거나, 코인으로는 못 사는 배트나 움직이는 프로필 그림을 준다.
 *  그림을 거는 도전은 서버가 계정의 기록으로 다시 확인하므로, 서버가 모르는 boss에는 그림을 걸지 않는다 */
export type Stat = "games" | "homers" | "best" | "most" | "won" | "hits" | "level" | "boss";
export interface Quest { id: string; text: string; stat: Stat; goal: number; coin?: number; bat?: ShopId; face?: number }
export const QUESTS: Quest[] = [
  { id: "hr1", text: "첫 홈런 치기", stat: "homers", goal: 1, coin: 50 },
  { id: "hr50", text: "홈런 50개 치기", stat: "homers", goal: 50, coin: 200 },
  { id: "hr200", text: "홈런 200개 치기", stat: "homers", goal: 200, bat: "firework" },
  { id: "hr500", text: "홈런 500개 치기", stat: "homers", goal: 500, face: 14 },
  { id: "far130", text: "130m 넘는 타구 치기", stat: "best", goal: 130, coin: 100 },
  { id: "far145", text: "145m 넘는 타구 치기", stat: "best", goal: 145, face: 12 },
  { id: "most10", text: "한 판에 홈런 10개 치기", stat: "most", goal: 10, coin: 300 },
  { id: "win5", text: "경기에서 5번 이기기", stat: "won", goal: 5, coin: 150 },
  { id: "win20", text: "경기에서 20번 이기기", stat: "won", goal: 20, face: 13 },
  { id: "hit30", text: "실전 야구 안타 30개 치기", stat: "hits", goal: 30, coin: 200 },
  { id: "boss3", text: "도장깨기 투수 3명 이기기", stat: "boss", goal: 3, coin: 200 },
  { id: "bossAll", text: "도장깨기 투수 모두 이기기", stat: "boss", goal: 5, bat: "tiger" },
  { id: "play30", text: "30판 끝까지 치기", stat: "games", goal: 30, coin: 200 },
  { id: "play100", text: "100판 끝까지 치기", stat: "games", goal: 100, coin: 500 },
  { id: "lv5", text: "레벨 5 되기", stat: "level", goal: 5, coin: 100 },
  { id: "lv15", text: "레벨 15 되기", stat: "level", goal: 15, face: 15 },
];
export const statOf = (p: Profile, stat: Stat, boss = 0): number => (stat === "boss" ? boss : stat === "level" ? levelOf(xpOf(p)).level : p[stat]);
/** 이 기록으로 쓸 수 있는 그림인가. 도전과제가 걸리지 않은 그림은 누구나 쓴다 */
export const earnedFace = (n: number, p: Profile): boolean => {
  const q = QUESTS.find((q) => q.face === n);
  return !q || statOf(p, q.stat) >= q.goal;
};
