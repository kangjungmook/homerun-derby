import type { Outcome } from "./sim/contact";
import { load } from "./store";

interface Target { name: string; homer: string; hit: string; miss: string }

/** 풀스윙에서 공 대신 날아오는 것들. 순서는 assets/stress.webp의 칸과 같다 */
export const TARGETS: Target[] = [
  { name: "부장님", homer: "부장님이 장외로 퇴근했습니다", hit: "부장님이 잠깐 자리를 비웁니다", miss: "부장님 잔소리가 길어집니다" },
  { name: "야근", homer: "야근이 사라졌습니다", hit: "야근이 한 시간 줄었습니다", miss: "오늘도 야근입니다" },
  { name: "월요일", homer: "월요일이 없어졌습니다", hit: "월요일이 조금 늦게 옵니다", miss: "월요일이 왔습니다" },
  { name: "카드값", homer: "카드값이 날아갔습니다", hit: "카드값이 조금 줄었습니다", miss: "카드값이 그대로입니다" },
];
/** 5구에 나오는 순서. 처음과 마지막은 부장님이다 */
const ORDER = [0, 1, 2, 3, 0];

export type Ball = "stress" | "plain";
export const ballKind = (): Ball => (load<Ball>("swingBall", "stress") === "plain" ? "plain" : "stress");
/** n번째 공(0부터)에 나올 것 */
export const targetAt = (n: number) => ORDER[n % ORDER.length];
export const said = (i: number, o: Outcome) => TARGETS[i][o === "homerun" ? "homer" : o === "whiff" || o === "take" || o === "foul" ? "miss" : "hit"];
/** 홈런으로 날려 버린 것들의 이름. 같은 것은 한 번만 적는다 */
export const gone = (all: Outcome[]) => [...new Set(all.flatMap((o, n) => (o === "homerun" ? [TARGETS[targetAt(n)].name] : [])))];
