import type { Config } from "../config";
import { resolveSwing, type SwingInput, type SwingResult } from "./contact";
import { makePitches } from "./pitch";

export interface GameResult {
  results: SwingResult[];
  best: number; // m, 파울 제외
  homeRuns: number;
}

export function tally(results: SwingResult[]): GameResult {
  let best = 0;
  let homeRuns = 0;
  for (const r of results) {
    if (r.outcome !== "foul" && r.distance > best) best = r.distance;
    if (r.outcome === "homerun") homeRuns++;
  }
  return { results, best, homeRuns };
}

/** 시드와 입력만으로 한 판을 다시 계산한다. 2단계에서 서버가 이 함수를 부른다. */
export function playGame(seed: number, inputs: (SwingInput | null)[], c: Config): GameResult {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("잘못된 시드");
  if (inputs.length !== c.pitch.count) throw new Error("입력 개수가 맞지 않음");
  const [x0, x1] = c.input.aimX;
  const [y0, y1] = c.input.aimY;
  for (const i of inputs) {
    if (!i) continue;
    const ok = [i.t, i.x, i.y].every(Number.isInteger) && i.t >= 0 &&
      i.x >= x0 * 1000 && i.x <= x1 * 1000 && i.y >= y0 * 1000 && i.y <= y1 * 1000;
    if (!ok) throw new Error("잘못된 스윙 입력");
  }
  return tally(makePitches(seed, c).map((p, i) => resolveSwing(p, inputs[i], c)));
}
