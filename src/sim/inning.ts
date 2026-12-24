import { swingWith, type BatKind, type Config } from "../config";
import { resolveSwing, type SwingInput } from "./contact";
import { isStrike, throwDuel, type Player, type Turn, type TurnResult } from "./duel";
import { defend, type Bases, type Play } from "./field";
import { checkSwing } from "./game";
import { rng } from "./math";
import { ARMS, kindOf, throwPitch, type Arm, type Pitch, type PitchType } from "./pitch";

export type Call = "strike" | "ball" | "foul" | "strikeout" | "walk" | "out" | "hit";
export interface RealTurn extends TurnResult {
  call: Call;
  play: Play | null;
  /** 이 공을 던지기 전의 주자 */
  before: Bases;
}
export interface Real {
  turns: RealTurn[];
  score: [number, number];
  /** 다음 공을 던질 사람. 끝났으면 null */
  pitcher: Player | null;
  /** 지금 공격의 번호. 0 1회초, 1 1회말, 2부터 연장 */
  half: number;
  balls: number;
  strikes: number;
  outs: number;
  bases: Bases;
  extra: boolean;
  winner: Player | "draw" | null;
}

export const realStart = (score: [number, number] = [0, 0], pitcher: Player = 0): Real => ({
  turns: [], score, pitcher, half: 0, balls: 0, strikes: 0, outs: 0, bases: [false, false, false], extra: false, winner: null,
});
/** 지금 칠 타자와 루에 있는 주자의 타순(0~8). first는 첫 타자, 빈 루는 -1 */
export function lineup(s: Real, first = 0): { batter: number; on: number[] } {
  let batter = first;
  let on = [-1, -1, -1];
  // 새 공격이면 루를 비우고, 연장의 2루 주자는 규칙대로 바로 앞 타순이다
  const align = (bases: Bases) => (on = on.map((who, i) => (!bases[i] ? -1 : who < 0 ? (batter + 8) % 9 : who)));
  for (const t of s.turns) {
    if (t.pitcher !== s.pitcher) continue;
    align(t.before);
    if (t.call === "strike" || t.call === "ball" || t.call === "foul") continue;
    const was = on;
    if (t.call === "walk") on = was[0] < 0 ? [batter, was[1], was[2]] : was[1] < 0 ? [batter, was[0], was[2]] : [batter, was[0], was[1]];
    if (t.play) {
      on = was.map((who, i) => (t.play!.moves.some((m) => m.from === i + 1) ? -1 : who));
      for (const m of t.play.moves) if (!m.out && m.to > 0 && m.to < 4) on[m.to - 1] = m.from ? was[m.from - 1] : batter;
    }
    batter = (batter + 1) % 9;
  }
  align(s.bases);
  return { batter, on };
}
/** 실전에서의 스윙 수치 */
export const realSwing = (s: Config["swing"], c: Config, bat: BatKind = "standard"): Config["swing"] =>
  ({ ...swingWith(s, bat), baseLaunchDeg: c.real.launchDeg });

/** 공 하나를 더해 다음 상황을 만든다. 공격이 끝나는 것은 부르는 쪽이 정한다 */
export function next(s: Real, pitch: Pitch, input: SwingInput | null, swing: Config["swing"], c: Config): Real {
  const F = c.real;
  const r = resolveSwing(pitch, input, { ...c, swing });
  const strike = isStrike(pitch, c);
  let { balls, strikes, outs, bases } = s;
  let call: Call;
  let play: Play | null = null;
  let runs = 0;
  if (r.outcome === "take" && !strike) call = ++balls === F.balls ? "walk" : "ball";
  else if (r.outcome === "foul") {
    call = "foul";
    strikes = Math.min(strikes + 1, F.strikes - 1);
  } else if (!r.flight) call = ++strikes === F.strikes ? "strikeout" : "strike";
  else {
    play = defend(r, bases, outs, c);
    call = play.out ? "out" : "hit";
    runs = play.runs;
    bases = play.bases;
  }
  if (call === "walk") {
    // 밀리는 주자만 한 베이스씩
    const [a, b, d] = bases;
    runs = a && b && d ? 1 : 0;
    bases = [true, a || b, (a && b) || d];
  }
  outs += call === "strikeout" ? 1 : play?.outs ?? 0;
  if (!["strike", "ball", "foul"].includes(call)) balls = strikes = 0;
  const batter = (1 - s.pitcher!) as Player;
  const score: [number, number] = [...s.score];
  score[batter] += runs;
  return {
    ...s, score, balls, strikes, outs, bases,
    turns: [...s.turns, { pitcher: s.pitcher!, pitch, strike, swing: r, points: runs, call, play, before: s.bases }],
  };
}

/** 끝내기는 홈런이 아니면 이기는 점수까지만 센다 */
function walkOff(s: Real, me: Player): Real {
  const score: [number, number] = [...s.score];
  const extra = s.turns.at(-1)!.play?.hit === 4 ? 0 : score[me] - score[1 - me] - 1;
  score[me] -= extra;
  const last = s.turns.at(-1)!;
  return { ...s, score, pitcher: null, winner: me, turns: [...s.turns.slice(0, -1), { ...last, points: last.points - extra }] };
}

/** 친구와의 경기에서 공 하나. 1번이 초 공격을, 0번이 말 공격을 한다 */
export function stepReal(was: Real, t: Turn, c: Config, bats: [BatKind, BatKind] = ["standard", "standard"]): Real {
  if (was.pitcher === null) throw new Error("이미 끝난 대결");
  checkSwing(t.swing, c);
  const s = next(was, throwDuel(t.pitch, c), t.swing, realSwing(c.swing, c, bats[1 - was.pitcher]), c);
  const last = s.half % 2 === 1; // 말 공격
  const [home, away] = s.score;
  if (last && home > away) return walkOff(s, 0);
  if (s.outs < c.real.outs) return s;
  if (last && away > home) return { ...s, pitcher: null, winner: 1 };
  if (s.half === 1 + 2 * c.real.maxExtra) return { ...s, pitcher: null, winner: "draw" };
  const half = s.half + 1;
  return { ...s, half, pitcher: (half % 2) as Player, balls: 0, strikes: 0, outs: 0, extra: half > 1, bases: [false, half > 1, false] };
}
/** 주고받은 입력만으로 경기를 처음부터 계산한다 */
export const playReal = (turns: Turn[], c: Config, bats?: [BatKind, BatKind]): Real =>
  turns.reduce((s, t) => stepReal(s, t, c, bats), realStart());

/** 혼자 하기의 공 하나: 9회말, 앞서면 끝내기 승리, 3아웃이면 끝. realStart([뒤진 점수, 0])에서 시작한다. swing은 realSwing을 거친 값 */
export function stepNinth(was: Real, seed: number, input: SwingInput | null, swing: Config["swing"], c: Config): Real {
  if (was.pitcher === null) throw new Error("이미 끝난 경기");
  checkSwing(input, c);
  const s = next(was, comPitch(seed, was, c), input, swing, c);
  if (s.score[1] > s.score[0]) return walkOff(s, 1);
  return s.outs === c.real.outs ? { ...s, pitcher: null, winner: 0 } : s;
}

/** 이번 경기에 나온 컴퓨터 투수의 폼. 한 경기 동안 바뀌지 않는다 */
export function armOf(seed: number): Arm {
  const r = rng(seed ^ 0x51de4a2b)();
  return r < 0.4 ? "over" : r < 0.7 ? "side" : "under";
}

/** 컴퓨터 투수의 다음 공. 볼카운트를 보고 존에 넣거나 빼며, 빠르기는 난이도의 직구 범위를 쓴다 */
export function comPitch(seed: number, s: Real, c: Config, own?: { bag: PitchType[]; corner?: boolean; arm?: Arm }): Pitch {
  const r = rng(seed + Math.imul(s.turns.length + 1, 0x9e3779b1));
  const P = c.pitch;
  const Z = c.zone;
  const arm = own ? own.arm : armOf(seed);
  const bag = own?.bag ?? (["fastball", "fastball", "fastball", "sinker", "cutter", "slider", "sweeper", "curve", "changeup", "fork", "knuckle"] as PitchType[]);
  const type = s.balls === c.real.balls - 1 ? bag[0] : bag[Math.floor(r() * bag.length)];
  const kmh = (P.startKmh + (P.endKmh - P.startKmh) * r()) * kindOf(type, c).speed * (own ? 1 : ARMS[arm!].speed); // 도장깨기 투수의 빠르기는 폼까지 따져 정한 값이다
  const F = c.real;
  const share = s.balls === F.balls - 1 ? F.behindShare : s.strikes === F.strikes - 1 ? F.aheadShare : F.zoneShare;
  const midY = (Z.low + Z.high) / 2;
  const side = () => {
    const x = r() * 2 - 1;
    return own?.corner ? (x < 0 ? -1 : 1) : x;
  };
  if (r() < share) return throwPitch(type, kmh, side() * P.targetHalfWidth, midY + (r() - 0.5) * (Z.high - Z.low) * 0.9, c, arm);
  // 존 바깥으로 공 한두 개쯤. 낮은 쪽과 바깥쪽이 많다
  const off = 0.07 + r() * 0.14;
  const where = r();
  const along = r() * 2 - 1;
  if (where < 0.4) return throwPitch(type, kmh, along * Z.halfWidth, Z.low - off, c, arm);
  if (where < 0.55) return throwPitch(type, kmh, along * Z.halfWidth, Z.high + off, c, arm);
  return throwPitch(type, kmh, (where < 0.85 ? 1 : -1) * (Z.halfWidth + off), midY + along * 0.2, c, arm);
}
