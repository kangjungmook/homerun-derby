import type { BatId } from "../bats";
import { boosted, boostFor } from "../power";
import { swingWith, type BatKind, type Config } from "../config";
import type { SwingInput, SwingResult } from "./contact";
import { checkSeed, checkSwing, tally, type GameResult } from "./game";
import { makePitches } from "./pitch";
import { resolveSwing } from "./contact";

/** 랭킹전의 점수. 홈런은 날아간 거리(m)가 점수이고, 넘어가지 않아도 far보다 멀리 간 페어 타구는 거리의 절반이다. 홈런을 이어 치면 한 개마다 step점씩 cap점까지 더 붙는다.
 *  마지막 공부터는 홈런을 치는 동안 한 공씩 더 친다. 한 판은 max구를 넘지 않는다 */
export const RANKED = { step: 20, cap: 100, max: 30, far: 80 };

/** 공마다 얻은 점수. chain: 이어지고 있는 홈런 수 */
export function gains(results: Pick<SwingResult, "outcome" | "distance">[]): { far: number; bonus: number; chain: number }[] {
  let chain = 0;
  return results.map((r) => {
    chain = r.outcome === "homerun" ? chain + 1 : 0;
    if (chain) return { far: Math.round(r.distance), bonus: Math.min(RANKED.cap, (chain - 1) * RANKED.step), chain };
    return { far: r.outcome !== "foul" && r.distance >= RANKED.far ? Math.round(r.distance / 2) : 0, bonus: 0, chain };
  });
}
export const points = (results: Pick<SwingResult, "outcome" | "distance">[]) => gains(results).reduce((s, g) => s + g.far + g.bonus, 0);

/** 칠 공이 남았는가 */
export const goesOn = (results: Pick<SwingResult, "outcome">[], count: number) =>
  results.length < count || (results.length < RANKED.max && results[results.length - 1].outcome === "homerun");

/** 랭킹전 한 판을 시드와 입력만으로 다시 계산한다. 서버도 이 함수를 부른다.
 *  더 칠 수 있는데 보낸 판은 거기까지만 센다. 칠 수 없는 공을 더 보낸 판은 받지 않는다.
 *  skin: 능력 랭킹전이면 쓴 배트. 공마다 앞의 결과로 정해지는 능력을 건다 */
export function playRanked(seed: number, inputs: (SwingInput | null)[], base: Config, bat: BatKind = "standard", skin?: BatId): GameResult & { points: number } {
  const c = { ...base, swing: swingWith(base.swing, bat) };
  const n = c.pitch.count;
  checkSeed(seed);
  if (inputs.length < n || inputs.length > RANKED.max) throw new Error("입력 개수가 맞지 않음");
  for (const i of inputs) checkSwing(i, c);
  const results: SwingResult[] = [];
  makePitches(seed, c, inputs.length).forEach((p, i) => {
    const boost = skin && boostFor(skin, results.map((r) => r.outcome), p.plateX);
    results.push(resolveSwing(p, inputs[i], boost ? { ...c, swing: boosted(c.swing, boost) } : c));
  });
  for (let i = n; i < results.length; i++) if (results[i - 1].outcome !== "homerun") throw new Error("끝난 판에 공이 더 있음");
  return { ...tally(results), points: points(results) };
}

/** 구단 3연전의 한 타석. 두 구단이 같은 공을 정해진 개수만 친다. 보너스 공과 배트의 능력은 없다 */
export function playClub(seed: number, inputs: (SwingInput | null)[], base: Config, bat: BatKind = "standard"): GameResult {
  const c = { ...base, swing: swingWith(base.swing, bat) };
  checkSeed(seed);
  if (inputs.length !== c.pitch.count) throw new Error("입력 개수가 맞지 않음");
  for (const i of inputs) checkSwing(i, c);
  return tally(makePitches(seed, c, inputs.length).map((p, i) => resolveSwing(p, inputs[i], c)));
}
