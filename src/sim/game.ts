import { BATS, swingWith, type BatKind, type Config } from "../config";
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

/** 정수이고, m 단위 범위 안에 있는 mm 값인가 */
export const inMm = (v: number, [lo, hi]: number[]) =>
  Number.isInteger(v) && v >= Math.round(lo * 1000) && v <= Math.round(hi * 1000);

export function checkSwing(i: SwingInput | null, c: Config): void {
  if (!i) return;
  const whole = [i.t, i.a, i.s].every(Number.isInteger);
  if (!whole || i.t < 0 || i.s < 0 || Math.abs(i.a) > c.swing.maxAimDeg * 10 || !inMm(i.x, c.input.aimX) || !inMm(i.y, c.input.aimY))
    throw new Error("잘못된 스윙 입력");
}

export function checkSeed(seed: number): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("잘못된 시드");
}

/** 시드와 입력만으로 한 판을 다시 계산한다. 2단계에서 서버가 이 함수를 부른다. */
export function playGame(seed: number, inputs: (SwingInput | null)[], base: Config, bat: BatKind = "standard"): GameResult {
  const c = { ...base, swing: swingWith(base.swing, bat) };
  checkSeed(seed);
  if (inputs.length !== c.pitch.count) throw new Error("입력 개수가 맞지 않음");
  for (const i of inputs) checkSwing(i, c);
  return tally(makePitches(seed, c).map((p, i) => resolveSwing(p, inputs[i], c)));
}

/** 판정에 쓰는 수치의 지문. 화면과 서버의 수치가 다르면 기록을 받지 않는다. */
export function rulesOf(c: Config): number {
  let h = 0;
  for (const ch of JSON.stringify([c.physics, c.pitch, c.swing, BATS, c.park, c.input.aimX, c.input.aimY]))
    h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return h;
}
