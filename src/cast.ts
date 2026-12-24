import type { SwingResult } from "./sim/contact";

/** 해설이 아는 것. n: 지금까지 친 공, homers: 그중 홈런, streak: 이어진 홈런, dry: 마지막 홈런 뒤로 친 공, left: 남은 공 */
export interface Scene { n: number; homers: number; streak: number; dry: number; left: number }
const pick = (lines: string[], n: number) => lines[n % lines.length];

/** 공이 오기 전. 할 말이 있을 때만 한다 */
export function before(s: Scene): string | null {
  if (s.left === 1) return s.homers ? "마지막 공입니다" : "마지막 공입니다. 하나 나와야 합니다";
  if (s.streak >= 3) return "투수가 던질 곳이 없습니다";
  if (s.dry === 3) return s.homers ? "잠시 식었습니다. 다시 노려 봅니다" : "이제 하나 나올 때가 됐습니다";
  return null;
}

/** 큰 타구가 날아가는 동안. 넘어갈지는 말하지 않는다 */
export const flying = (n: number) => pick(["큽니다. 쭉쭉 뻗습니다", "담장 쪽으로 갑니다", "외야 깊숙이 날아갑니다", "소리가 좋았습니다. 멀리 갑니다"], n);

/** 결과가 나온 뒤. s에는 이번 공까지 들어 있다. theirs: 상대가 친 공 */
export function after(r: Pick<SwingResult, "outcome" | "distance">, s: Scene, theirs = false): string | null {
  if (r.outcome === "homerun") {
    if (theirs) return "크게 맞았습니다. 다음 공이 중요합니다";
    if (s.streak >= 3) return `${s.streak}개를 내리 넘깁니다. 막을 수가 없습니다`;
    if (s.streak === 2) return "또 넘깁니다. 두 개 연속입니다";
    if (r.distance >= 130) return pick(["맞는 순간 모두가 알았습니다", "까마득히 날아갔습니다"], s.n);
    if (s.homers === 1) return "첫 홈런이 나왔습니다";
    return pick(["관중석에 꽂힙니다", "담장을 훌쩍 넘깁니다", "완벽한 스윙이었습니다"], s.n);
  }
  if ((r.outcome === "fly" || r.outcome === "liner") && r.distance >= 100) return pick(["담장 앞에서 떨어집니다. 아깝습니다", "조금만 더 갔으면 넘었습니다"], s.n);
  return null;
}
