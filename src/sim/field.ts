import type { Config } from "../config";
import type { SwingResult } from "./contact";
import { fenceAt } from "./flight";
import { len } from "./math";

/** 1루수, 2루수, 유격수, 3루수, 좌익수, 중견수, 우익수, 투수, 포수가 서는 자리와 다 달렸을 때의 빠르기(m/s) */
export const SPOTS = [
  [20, -27, 6], [9.5, -41, 6], [-10, -41, 6], [-20, -27, 6], [-31, -76, 7], [8, -91, 7], [31, -76, 7], [0.4, -18.7, 4.6], [0, 1.6, 4.2],
] as const;
/** 1루, 2루, 3루, 홈 */
export const BASES = [[19.4, -19.4], [0, -38.8], [-19.4, -19.4], [0, 0]] as const;
export const REACT = 0.42; // s, 타구를 보고 뛰기 시작할 때까지
const GAIN = 0.4; // s, 속도가 붙는 더딘 정도. 이만큼 뛰면 최고 빠르기의 4분의 3이 된다
/** 최고 빠르기가 v인 사람이 뛰기 시작한 지 t초 동안 간 거리와, d를 가는 데 걸리는 시간. 멈춘 데서 점점 빨라진다 */
export const ran = (v: number, t: number) => (t > 0 ? (v * t * t) / (t + GAIN) : 0);
const takes = (v: number, d: number) => (d + Math.sqrt(d * d + 4 * v * d * GAIN)) / (2 * v);
const REACH = 0.9; // m, 몸을 던지지 않고 글러브가 닿는 거리
const STEP = 240;

export interface Grab { who: number; sec: number; x: number; y: number; z: number }

/** 누가 언제 어디서 공을 잡는가. men: 수비에 나서는 사람 수, from: 이 스텝부터 잡을 수 있다 */
export function chase(path: number[], men: number, from = 0): Grab | null {
  const last = path.length / 3 - 1;
  for (let i = Math.max(from, Math.round(REACT * STEP)); i <= last; i += 4) {
    const [x, y, z] = [path[i * 3], path[i * 3 + 1], path[i * 3 + 2]];
    if (y > 2.1) continue;
    let who = -1;
    let most = 0;
    for (let k = 0; k < men; k++) {
      const spare = ran(SPOTS[k][2], i / STEP - REACT) + REACH - len(SPOTS[k][0] - x, 0, SPOTS[k][1] - z);
      if (spare >= most) [who, most] = [k, spare];
    }
    if (who >= 0) return { who, sec: i / STEP, x, y, z };
  }
  return null;
}

export type Bases = [boolean, boolean, boolean];
/** 주자 한 명의 움직임. 0 타석, 1~3 루, 4 홈 */
export interface Move { from: number; to: number; out: boolean; tag: boolean }
export interface Play {
  grab: Grab | null;
  /** 떨어지기 전에 잡았는가 */
  fly: boolean;
  out: boolean;
  runs: number;
  /** 타자가 간 루. 아웃이면 0, 홈런이면 4 */
  hit: number;
  moves: Move[];
  /** 잡은 뒤 던지는 곳(1~4루)과 공이 손을 떠나고 닿는 시각 (s) */
  toss: { base: number; start: number; end: number } | null;
  bases: Bases;
}

/** 페어 타구 하나의 결과. 주자는 살 수 있을 때만 더 뛴다 */
export function defend(r: SwingResult, on: Bases, outs: number, c: Config): Play {
  const F = c.real;
  const f = r.flight!;
  const runners = [3, 2, 1].filter((b) => on[b - 1]);
  const finish = (grab: Grab | null, fly: boolean, out: boolean, to: number[], hit: number, toss: Play["toss"], tag = false): Play => {
    const moves = runners.map((from, i) => ({ from, to: to[i], out: false, tag }));
    moves.push({ from: 0, to: out ? (fly ? 0 : 1) : hit, out, tag: false });
    const alive = moves.filter((m) => !m.out);
    const over = out && outs === c.real.outs - 1; // 세 번째 아웃이면 득점도 진루도 없다
    return {
      grab, fly, out, hit, moves, toss, runs: over ? 0 : alive.filter((m) => m.to === 4).length,
      bases: [1, 2, 3].map((b) => !over && alive.some((m) => m.to === b)) as Bases,
    };
  };
  if (f.homeRun) return finish(null, false, false, runners.map(() => 4), 4, null);

  // 튀어서 담장을 넘어가면 모두 두 베이스씩
  const last = f.path.length / 3 - 1;
  for (let i = f.landStep; i <= last; i += 4) {
    const [x, z] = [f.path[i * 3], f.path[i * 3 + 2]];
    if (len(x, 0, z) > fenceAt(x, z, c.park) + 0.3) return finish(null, false, false, runners.map((b) => Math.min(4, b + 2)), 2, null);
  }

  let grab = chase(f.path, SPOTS.length);
  if (!grab) { // 멈춘 공을 주우러 간다
    const [x, y, z] = f.path.slice(last * 3);
    const far = SPOTS.map(([sx, sz, v]) => REACT + takes(v, Math.max(0, len(sx - x, 0, sz - z) - REACH)));
    const sec = Math.min(...far);
    grab = { who: far.indexOf(sec), sec: Math.max(sec, last / STEP), x, y, z };
  }
  const g = grab;
  const deep = g.who >= 4 && g.who <= 6;
  const start = g.sec + (deep ? F.outTransfer : F.inTransfer);
  /** 잡은 공이 그 루에 닿는 시각 */
  const arrive = (base: number) => start + len(BASES[base - 1][0] - g.x, 0, BASES[base - 1][1] - g.z) / F.throwSpeed;
  const toss = (base: number) => ({ base, start, end: arrive(base) });

  if (g.sec * STEP < f.landStep) {
    // 뜬공. 3루 주자는 넉넉할 때만 잡은 뒤 홈으로 뛴다
    const home = on[2] && outs < F.outs - 1 && g.sec + F.tagSec < arrive(4);
    return finish(g, true, true, runners.map((b) => (b === 3 && home ? 4 : b)), 0, home ? toss(4) : null, true);
  }
  // ponytail: 내야 땅볼은 언제나 1루로 던진다. 병살과 앞 주자 잡기는 넣을 때 여기서 고른다
  if (arrive(1) <= F.firstSec) return finish(g, false, true, runners.map((b) => b + 1), 0, toss(1));

  // 안타. 앞 주자부터 갈 수 있는 데까지 간다
  const quick = outs === F.outs - 1 ? F.twoOutSec : 0; // 2아웃이면 맞는 순간 뛴다
  let ahead = 5;
  const to = runners.map((b) => {
    let t = b + 1; // 모두 적어도 한 베이스는 가므로 타자가 설 자리는 언제나 남는다
    while (t < 4 && t + 1 < ahead && F.leadSec + (t - b) * F.baseSec - quick < arrive(t + 1)) t++;
    ahead = t === 4 ? 5 : t;
    return t;
  });
  let hit = 1;
  while (hit < 3 && hit + 1 < ahead && F.firstSec + hit * F.baseSec < arrive(hit + 1)) hit++;
  return finish(g, false, false, to, hit, toss(to.includes(4) ? 4 : hit + 1)); // 홈으로 뛰는 주자가 있으면 홈에 던져 본다
}
