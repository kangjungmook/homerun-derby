import type { SwingResult } from "./sim/contact";
import type { Real, RealTurn } from "./sim/inning";

/**
 * 중계석의 말. 자막과 목소리가 같은 말을 쓴다.
 * 말을 바꾸거나 더하면 목소리도 다시 만든다: node scripts/voice.mjs
 * 0 캐스터(장면을 외친다), 1 해설위원(까닭을 짚는다)
 */
export const CALLS = {
  open: [0, "자, 경기 시작합니다!"],
  last: [0, "이제 마지막 공입니다!"],
  lastZero: [0, "마지막 공! 하나 나와야 합니다!"],
  hot: [1, "지금은 투수가 던질 곳이 없어요."],
  cold: [1, "잠시 식었는데요, 다시 노려 봐야죠."],
  due: [1, "이제 하나 나올 때가 됐습니다."],
  fly1: [0, "쳤습니다! 큽니다!"],
  fly2: [0, "높이 떴습니다! 담장 쪽으로!"],
  fly3: [0, "외야 깊숙이! 쭉쭉 뻗습니다!"],
  fly4: [0, "맞는 소리가 달라요! 멀리 갑니다!"],
  hr1: [0, "넘어갔습니다! 홈런!"],
  hr2: [0, "담장 밖으로! 홈런입니다!"],
  hr3: [0, "관중석에 꽂힙니다! 홈런!"],
  hrFirst: [0, "첫 홈런이 나왔습니다!"],
  hrTwo: [0, "또 넘깁니다! 두 개 연속 홈런!"],
  hrThree: [0, "세 개 연속! 막을 수가 없습니다!"],
  hrFour: [0, "네 개 연속! 믿을 수가 없습니다!"],
  hrMore: [0, "멈추지 않습니다! 또 넘어갔어요!"],
  hrFar1: [0, "맞는 순간 모두가 알았습니다! 초대형 홈런!"],
  hrFar2: [0, "어디까지 가나요! 까마득히 날아갔습니다!"],
  hrTheirs: [0, "크게 맞았습니다! 다음 공이 중요합니다."],
  near1: [0, "담장 앞에서 떨어집니다! 아깝습니다!"],
  near2: [0, "조금만 더 갔으면 넘었어요!"],
  whiff1: [0, "헛스윙!"],
  whiff2: [0, "크게 휘둘렀지만 빗나갑니다!"],
  so1: [0, "스트라이크 아웃! 삼진입니다!"],
  so2: [0, "헛스윙 삼진! 완벽한 공이었습니다!"],
  walk: [0, "볼넷입니다. 걸어서 나갑니다."],
  walkIn: [0, "밀어내기 볼넷! 한 점 들어옵니다!"],
  hit1: [0, "안타! 깨끗한 안타입니다!"],
  hit2: [0, "2루타! 2루까지 들어갑니다!"],
  hit3: [0, "3루타! 3루까지 내달립니다!"],
  hitRun: [0, "안타! 주자 홈으로! 득점입니다!"],
  slam: [0, "만루 홈런! 경기장이 뒤집어집니다!"],
  sac: [0, "희생플라이! 주자가 홈을 밟습니다!"],
  outFly: [0, "높이 떴습니다. 뜬공 아웃."],
  outFar: [0, "담장 앞에서 잡힙니다! 아깝습니다!"],
  outLine: [0, "직선타! 그대로 잡힙니다!"],
  outGround: [0, "땅볼, 1루에서 아웃입니다."],
  full: [0, "풀카운트! 여기서 승부입니다!"],
  loaded: [0, "만루입니다! 큰 거 한 방이면 모릅니다!"],
  win: [0, "경기 끝! 승리입니다!"],
  lose: [0, "경기 끝났습니다. 오늘은 아쉽습니다."],
  endHot: [1, "오늘 이 타자, 정말 대단했습니다."],
  endGood: [1, "좋은 타격이었습니다. 다음이 더 기대되네요."],
  endCold: [1, "오늘은 몸이 덜 풀렸네요. 다음 판은 다를 겁니다."],
  tipEarly: [1, "조금 빨랐어요. 공을 더 보고 쳐야 합니다."],
  tipLate: [1, "조금 늦었죠? 반 박자 먼저 나가야 합니다."],
  tipUnder: [1, "공 밑을 깎아 쳤어요. 조금만 위를 노려야죠."],
  tipOver: [1, "공 윗부분을 때렸네요. 조금 더 아래를 봐야 합니다."],
  tipHr1: [1, "배트 중심에 정확하게 맞혔어요."],
  tipHr2: [1, "저 공을 저렇게 치면 투수는 방법이 없습니다."],
  tipHr3: [1, "힘이 그대로 실렸어요. 교과서 같은 스윙입니다."],
} satisfies Record<string, [0 | 1, string]>;
export type Call = keyof typeof CALLS;

/** 중계석이 아는 것. n: 지금까지 친 공, homers: 그중 홈런, streak: 이어진 홈런, dry: 마지막 홈런 뒤로 친 공, left: 남은 공 */
export interface Scene { n: number; homers: number; streak: number; dry: number; left: number }
const pick = (calls: Call[], n: number) => calls[n % calls.length];

/** 공이 오기 전. 할 말이 있을 때만 한다 */
export function before(s: Scene): Call | null {
  if (s.n === 0) return "open";
  if (s.left === 1) return s.homers ? "last" : "lastZero";
  if (s.streak === 3) return "hot";
  if (s.dry === 3) return s.homers ? "cold" : "due";
  return null;
}

/** 큰 타구가 날아가는 동안. 넘어갈지는 말하지 않는다 */
export const flying = (n: number): Call => pick(["fly1", "fly3", "fly2", "fly4"], n);

/** 결과가 나온 뒤. s에는 이번 공까지 들어 있다. theirs: 상대가 친 공 */
export function after(r: Pick<SwingResult, "outcome" | "distance">, s: Scene, theirs = false): Call | null {
  if (r.outcome === "homerun") {
    if (theirs) return "hrTheirs";
    if (s.streak >= 5) return "hrMore";
    if (s.streak >= 2) return (["hrTwo", "hrThree", "hrFour"] as const)[s.streak - 2];
    if (r.distance >= 130) return pick(["hrFar1", "hrFar2"], s.n);
    if (s.homers === 1) return "hrFirst";
    return pick(["hr1", "hr2", "hr3"], s.n);
  }
  if ((r.outcome === "fly" || r.outcome === "liner") && r.distance >= 100) return pick(["near1", "near2"], s.n);
  if (r.outcome === "whiff" && !theirs) return pick(["whiff1", "whiff2"], s.n);
  return null;
}

/** 실전의 판정. 볼과 스트라이크는 심판에게 맡기고, 승부가 걸린 때만 말한다. s는 판정이 끝난 뒤의 상황 */
export function umpire(t: Pick<RealTurn, "call" | "points" | "play"> & { swing: Pick<SwingResult, "outcome" | "distance"> }, s: Pick<Real, "balls" | "strikes">, n: number): Call | null {
  if (t.call === "strikeout") return t.swing.outcome === "whiff" ? "so2" : "so1";
  if (t.call === "walk") return t.points ? "walkIn" : "walk";
  if (t.call === "out") {
    if (!t.play?.fly) return "outGround";
    if (t.points) return "sac";
    return t.swing.distance >= 90 ? "outFar" : t.swing.outcome === "fly" ? "outFly" : "outLine";
  }
  if (t.call === "hit") {
    if (t.play!.hit === 4) return t.points === 4 ? "slam" : pick(["hr1", "hr2", "hr3"], n);
    return t.play!.hit === 3 ? "hit3" : t.points ? "hitRun" : t.play!.hit === 2 ? "hit2" : "hit1";
  }
  return s.balls === 3 && s.strikes === 2 && t.call !== "foul" ? "full" : null;
}

/** 해설위원이 짚는 까닭. 매번 하면 잔소리라서 홈런은 한 번 걸러, 놓친 공은 이어서 놓쳤을 때만 말한다 */
export function tip(r: Pick<SwingResult, "outcome" | "timingMs" | "missY">, s: Scene, aim: boolean): Call | null {
  if (r.outcome === "homerun") return s.streak < 2 && s.homers % 2 === 0 ? pick(["tipHr1", "tipHr2", "tipHr3"], s.homers / 2) : null;
  if (r.timingMs === null || s.dry % 2) return null;
  if (Math.abs(r.timingMs) > (aim ? 40 : 12)) return r.timingMs < 0 ? "tipEarly" : "tipLate"; // 화면에 적는 까닭(ui.ts advice)과 같은 기준
  if (r.outcome === "whiff" && !aim) return null; // 벗어난 공을 쳤다
  if (r.missY !== null && Math.abs(r.missY) > 0.03) return r.missY > 0 ? "tipUnder" : "tipOver";
  return null;
}

/** 홈런을 세는 판이 끝났을 때 */
export const closing = (homers: number): Call => (homers >= 7 ? "endHot" : homers >= 3 ? "endGood" : "endCold");
