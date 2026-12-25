import type { Outcome } from "./sim/contact";
import { photo } from "./photo";
import { load } from "./store";

/** nag는 힘을 모으는 동안 약 올리는 말. 네 번에 하나씩 나온다 */
interface Target { name: string; homer: string; hit: string; miss: string; nag: [string, string, string, string] }

/** 풀스윙에서 공 대신 날아오는 것들. 순서는 assets/stress.webp의 칸과 같다 */
export const TARGETS: Target[] = [
  { name: "부장님", homer: "부장님이 장외로 퇴근했습니다", hit: "부장님이 잠깐 자리를 비웁니다", miss: "부장님 잔소리가 길어집니다", nag: ["이거 오늘까지 되지?", "나 때는 말이야", "주말에 시간 되나?", "회식 다 가는 거지?"] },
  { name: "야근", homer: "야근이 사라졌습니다", hit: "야근이 한 시간 줄었습니다", miss: "오늘도 야근입니다", nag: ["아직 집에 못 가", "이것만 하고 가자", "막차 끊겼어", "저녁은 삼각김밥"] },
  { name: "월요일", homer: "월요일이 없어졌습니다", hit: "월요일이 조금 늦게 옵니다", miss: "월요일이 왔습니다", nag: ["벌써 나야", "알람 다섯 번 울렸어", "주말 끝났어", "금요일은 멀었어"] },
  { name: "카드값", homer: "카드값이 날아갔습니다", hit: "카드값이 조금 줄었습니다", miss: "카드값이 그대로입니다", nag: ["이번 달도 왔어", "할부 석 달 남았어", "커피만 삼만 원", "통장 잠깐 들렀어"] },
  { name: "사진 공", homer: "담장 밖으로 날아갔습니다", hit: "멀리 굴러갑니다", miss: "아직 멀쩡합니다", nag: ["못 칠걸", "아직 멀었어", "그게 다야?", "나 여기 있어"] },
];
/** 고른 사진을 박은 공. 그림은 photo.ts가 그린다 */
export const PHOTO = TARGETS.length - 1;
/** 5구에 나오는 순서. 처음과 마지막은 부장님이다 */
const ORDER = [0, 1, 2, 3, 0];

/** combo는 "모았다가 한 방". 20초 연타이던 때부터 폰에 저장된 이름이라 그대로 쓴다 */
export type Play = "five" | "combo";
export const playKind = (): Play => (load<Play>("swingPlay", "five") === "combo" ? "combo" : "five");
/** 모았다가 한 방에서 때릴 것 */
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
