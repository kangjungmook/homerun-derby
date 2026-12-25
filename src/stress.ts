import type { Outcome } from "./sim/contact";
import { photo } from "./photo";
import { load } from "./store";

/** down은 연달아 맞아 망가질 때마다 뜨는 말 */
interface Target { name: string; homer: string; hit: string; miss: string; down: [string, string] }

/** 풀스윙에서 공 대신 날아오는 것들. 순서는 assets/stress.webp의 칸과 같다 */
export const TARGETS: Target[] = [
  { name: "부장님", homer: "부장님이 장외로 퇴근했습니다", hit: "부장님이 잠깐 자리를 비웁니다", miss: "부장님 잔소리가 길어집니다", down: ["표정이 굳었습니다", "안경이 깨졌습니다"] },
  { name: "야근", homer: "야근이 사라졌습니다", hit: "야근이 한 시간 줄었습니다", miss: "오늘도 야근입니다", down: ["졸음이 깼습니다", "퇴근이 보입니다"] },
  { name: "월요일", homer: "월요일이 없어졌습니다", hit: "월요일이 조금 늦게 옵니다", miss: "월요일이 왔습니다", down: ["기세가 꺾였습니다", "주말이 보입니다"] },
  { name: "카드값", homer: "카드값이 날아갔습니다", hit: "카드값이 조금 줄었습니다", miss: "카드값이 그대로입니다", down: ["할부로 바뀌었습니다", "반으로 줄었습니다"] },
  { name: "사진 공", homer: "담장 밖으로 날아갔습니다", hit: "멀리 굴러갑니다", miss: "아직 멀쩡합니다", down: ["실밥이 풀립니다", "공이 너덜너덜합니다"] },
];
/** 고른 사진을 박은 공. 그림은 photo.ts가 그린다 */
export const PHOTO = TARGETS.length - 1;
/** 5구에 나오는 순서. 처음과 마지막은 부장님이다 */
const ORDER = [0, 1, 2, 3, 0];

export type Play = "five" | "combo";
export const playKind = (): Play => (load<Play>("swingPlay", "five") === "combo" ? "combo" : "five");
/** 연타에서 때릴 것 */
export const victim = () => {
  const n = Math.min(PHOTO, Math.max(0, Math.floor(Number(load("swingWho", 0)) || 0)));
  return n === PHOTO && !photo() ? 0 : n;
};
export type Ball = "stress" | "plain" | "photo";
export const ballKind = (): Ball => {
  const k = load<Ball>("swingBall", "stress");
  return k === "plain" || (k === "photo" && photo()) ? k : "stress";
};
/** n번째 공(0부터)에 나올 것 */
export const targetAt = (n: number) => (ballKind() === "photo" ? PHOTO : ORDER[n % ORDER.length]);
export const said = (i: number, o: Outcome) => TARGETS[i][o === "homerun" ? "homer" : o === "whiff" || o === "take" || o === "foul" ? "miss" : "hit"];
/** 홈런으로 날려 버린 것들의 이름. 같은 것은 한 번만 적는다 */
export const gone = (all: Outcome[]) => [...new Set(all.flatMap((o, n) => (o === "homerun" ? [TARGETS[targetAt(n)].name] : [])))];
