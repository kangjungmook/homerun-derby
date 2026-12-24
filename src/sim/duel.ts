import type { BatId } from "../bats";
import { swingWith, type BatKind, type Config } from "../config";
import { boosted, boostFor, type Boost } from "../power";
import { resolveSwing, type SwingInput, type SwingResult } from "./contact";
import { checkSwing, inMm } from "./game";
import { ARMS, isArm, throwPitch, type Pitch, type Arm, type PitchType } from "./pitch";

/** 투수의 입력. 스윙 입력처럼 전부 정수로 주고받는다. */
export interface PitchInput {
  type: PitchType;
  x: number; // 노린 곳, mm
  y: number;
  e: number; // 손을 뗀 타이밍 오차, 0.1ms 단위. 음수면 빠름
  p?: 1; // 전력투구. 투수 모드에만 있다
  a?: Exclude<Arm, "over">; // 투구 폼. 없으면 오버핸드
}

export interface Turn {
  pitch: PitchInput;
  swing: SwingInput | null;
}

export type Player = 0 | 1;

export interface TurnResult {
  pitcher: Player;
  pitch: Pitch;
  strike: boolean;
  swing: SwingResult;
  points: number; // 타자가 얻은 점수
}

export interface Duel {
  turns: TurnResult[];
  score: [number, number];
  /** 다음 공을 던질 사람. 끝났으면 null */
  pitcher: Player | null;
  extra: boolean; // 동점 승부 중인가
  winner: Player | "draw" | null;
}

/** 전력투구는 이만큼 빠르다 */
export const POWER = 1.06;

/** 제구: 빨리 떼면 바깥으로 뜨며 빠지고, 늦게 떼면 가운데로 몰린다. */
export function throwDuel(i: PitchInput, c: Config): Pitch {
  const D = c.duel;
  const ok = Object.hasOwn(c.pitch.types, i.type) && Number.isInteger(i.e) &&
    (i.a === undefined || (isArm(i.a) && (i.a as Arm) !== "over")) && inMm(i.x, D.aimX) && inMm(i.y, D.aimY);
  if (!ok) throw new Error("잘못된 투구 입력");
  const off = Math.abs(i.e / 10);
  const miss = Math.min(1, Math.max(0, (off - D.perfectMs) / (D.worstMs - D.perfectMs)));
  const midY = (c.zone.low + c.zone.high) / 2;
  let x = i.x / 1000;
  let y = i.y / 1000;
  const dx = x;
  const dy = y - midY;
  if (i.e > 0) {
    x -= dx * D.latePull * miss;
    y -= dy * D.latePull * miss;
  } else {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 0) {
      x += (dx / d) * D.earlyMiss * miss;
      y += (dy / d) * D.earlyMiss * miss;
    }
    y += D.earlyRise * miss;
  }
  const kmh = D.fastballKmh * c.pitch.types[i.type].speed * (1 - D.speedLoss * miss) * (i.p ? POWER : 1) * ARMS[i.a ?? "over"].speed;
  return throwPitch(i.type, kmh, x, y, c, i.a);
}

/** 공의 일부라도 존에 걸치면 스트라이크 */
export function isStrike(p: Pitch, c: Config): boolean {
  const r = c.physics.ballRadius;
  return Math.abs(p.plateX) <= c.zone.halfWidth + r &&
    p.plateY >= c.zone.low - r && p.plateY <= c.zone.high + r;
}

export function pointsFor(r: SwingResult, strike: boolean, c: Config): number {
  const P = c.duel.points;
  if (r.outcome === "homerun") return P.homeRun;
  if (r.outcome === "take") return strike ? 0 : P.takenBall;
  const long = (r.outcome === "liner" || r.outcome === "fly") && r.distance >= c.duel.longHit;
  return long ? P.longHit : 0;
}

/** n번째 공(0부터)을 던질 사람: 0번이 5구, 1번이 5구, 그 뒤는 1구씩 번갈아 */
function pitcherAt(n: number, c: Config): Player {
  const side = c.duel.pitchesPerSide;
  return (n < 2 * side ? (n < side ? 0 : 1) : (n - 2 * side) % 2) as Player;
}

/** 다음 공에 걸릴 타자의 능력. 그 타자가 이번 대결에서 친 공만 센다 */
export const duelBoost = (duel: Pick<Duel, "turns" | "pitcher">, id: BatId, pitch: Pitch): Boost | null =>
  boostFor(id, duel.turns.filter((t) => t.pitcher === duel.pitcher).map((t) => t.swing.outcome), pitch.plateX);

/** 주고받은 입력만으로 대결을 처음부터 계산한다. 양쪽 폰이 이 함수를 쓴다. bats: 0번과 1번이 쥔 배트. powers: 능력을 쓰는 방이면 그 배트들의 능력 */
export function playDuel(turns: Turn[], c: Config, bats?: [BatKind, BatKind], powers?: [BatId, BatId]): Duel {
  const regular = 2 * c.duel.pitchesPerSide;
  const limit = regular + 2 * c.duel.maxExtraRounds;
  const duel: Duel = { turns: [], score: [0, 0], pitcher: 0, extra: false, winner: null };
  for (const t of turns) {
    if (duel.pitcher === null) throw new Error("이미 끝난 대결");
    checkSwing(t.swing, c);
    const pitcher = duel.pitcher;
    const pitch = throwDuel(t.pitch, c);
    const strike = isStrike(pitch, c);
    const plain = bats ? swingWith(c.swing, bats[1 - pitcher]) : c.swing;
    const boost = powers && duelBoost(duel, powers[1 - pitcher], pitch);
    const swing = resolveSwing(pitch, t.swing, { ...c, swing: boost ? boosted(plain, boost) : plain });
    const points = pointsFor(swing, strike, c);
    duel.turns.push({ pitcher, pitch, strike, swing, points });
    duel.score[1 - pitcher] += points;

    const n = duel.turns.length;
    const [a, b] = duel.score;
    const even = n >= regular && (n - regular) % 2 === 0; // 양쪽이 같은 수를 던진 시점
    if (even && (a !== b || n >= limit)) {
      duel.winner = a === b ? "draw" : a > b ? 0 : 1;
      duel.pitcher = null;
      duel.extra = false;
    } else {
      duel.pitcher = pitcherAt(n, c);
      duel.extra = n >= regular;
    }
  }
  return duel;
}
