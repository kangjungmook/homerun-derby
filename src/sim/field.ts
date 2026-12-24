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
const RELAY = 48; // m, 외야수가 중계하는 사람에게 던지는 가장 먼 거리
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
/** 공이 by에게서 who에게로 간다. by와 who가 같으면 들고 뛰어가 루를 밟는다. base: 받는 루, 중계면 0. 시각은 s */
export interface Toss { by: number; who: number; x: number; z: number; base: number; start: number; end: number }
export interface Play {
  grab: Grab | null;
  /** 떨어지기 전에 잡았는가 */
  fly: boolean;
  /** 아웃이 하나라도 나왔는가와 그 수. 둘이면 병살이다 */
  out: boolean;
  outs: number;
  runs: number;
  /** 안타로 타자가 간 루. 안타가 아니면 0, 홈런이면 4 */
  hit: number;
  moves: Move[];
  /** 잡은 뒤 공이 거쳐 가는 길 */
  throws: Toss[];
  /** 공을 잡지 않는 사람이 갈 자리. 송구를 받거나, 루를 지키거나, 뒤를 받친다 */
  posts: ([number, number] | null)[];
  /** 판정이 나는 시각 (s). 뜬공과 홈런은 0이고, 공이 떨어질 때 정해진다 */
  at: number;
  bases: Bases;
}

const [FIRST, SECOND, SHORT, THIRD, , CENTER, , PITCHER, CATCHER] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const gap = (a: readonly number[], b: readonly number[]) => len(a[0] - b[0], 0, a[1] - b[1]);
/** a에서 b 쪽으로 (b를 지나서도) d만큼 더 간 b 너머의 자리 */
const beyond = (a: readonly number[], b: readonly number[], d: number): [number, number] => {
  const L = gap(a, b) || 1;
  return [b[0] + ((b[0] - a[0]) / L) * d, b[1] + ((b[1] - a[1]) / L) * d];
};
/** 그 사람이 타구를 보고 뛰어 그 자리에 닿는 시각 */
const there = (who: number, at: readonly number[]) => REACT + takes(SPOTS[who][2], gap(SPOTS[who], at));

/** 외야에서 base로 던질 때 가운데서 받아 넘기는 사람. 홈으로는 왼쪽 타구면 3루수, 아니면 1루수가 나선다 */
const cutoff = (base: number, x: number) => (base === 4 ? (x < -8 ? THIRD : FIRST) : base === 2 && x > 8 ? SECOND : SHORT);
/** 1루, 2루, 3루, 홈을 지킬 사람. 공을 잡거나 중계하러 간 사람의 루는 옆 사람이 채운다 */
function guards(g: Grab, cut: number): number[] {
  const away = cut >= 0 ? cut : g.who;
  if (cut < 0) return [away === FIRST ? PITCHER : FIRST, away === SHORT || (away !== SECOND && g.x <= 0) ? SECOND : SHORT, away === THIRD ? SHORT : THIRD, away === CATCHER ? PITCHER : CATCHER];
  return [away === FIRST ? SECOND : FIRST, away === SHORT || away === THIRD ? SECOND : SHORT, away === THIRD ? SHORT : THIRD, CATCHER];
}

/** 잡은 공을 base까지 보내는 가장 빠른 길. 먼 외야에서는 중계를 거친다 */
function route(g: Grab, base: number, F: Config["real"]): Toss[] {
  const to = BASES[base - 1];
  const from = [g.x, g.z];
  const deep = g.who >= 4 && g.who <= 6;
  const cut = deep ? cutoff(base, g.x) : -1;
  const who = guards(g, cut)[base - 1];
  const send = (by: number, a: readonly number[], w: number, b: readonly number[], at: number, ready: number): Toss => {
    const sec = gap(a, b) / F.throwSpeed;
    const start = Math.max(ready, there(w, b) - sec); // 받을 사람이 올 때까지 기다린다
    return { by, who: w, x: b[0], z: b[1], base: at, start, end: start + sec };
  };
  const ready = g.sec + (deep ? F.outTransfer : F.inTransfer);
  if (deep) {
    if (gap(from, to) <= F.relayOver) return [send(g.who, from, who, to, base, ready)];
    const one = send(g.who, from, cut, line(g, base, cut), 0, ready);
    return [one, send(cut, [one.x, one.z], who, to, base, one.end + F.relayTransfer)];
  }
  const start = g.sec + F.stepTransfer;
  const own: Toss = { by: g.who, who: g.who, x: to[0], z: to[1], base, start, end: start + takes(SPOTS[g.who][2], gap(from, to)) };
  const pass = send(g.who, from, who, to, base, ready);
  return [own.end < pass.end ? own : pass];
}
/** 중계하는 사람이 설 자리. 공과 루를 잇는 선에서 자기 자리와 가장 가까운 곳 */
function line(g: Grab, base: number, cut: number): [number, number] {
  const [bx, bz] = BASES[base - 1];
  const [dx, dz] = [bx - g.x, bz - g.z];
  const k = ((SPOTS[cut][0] - g.x) * dx + (SPOTS[cut][1] - g.z) * dz) / (dx * dx + dz * dz || 1);
  const at = Math.min(0.8, Math.max(0.35, k), RELAY / (len(dx, 0, dz) || 1)); // 깊은 타구면 외야로 마중 나간다
  return [g.x + dx * at, g.z + dz * at];
}

/** 아홉 명이 저마다 갈 자리. 공을 만지지 않는 사람도 루를 지키거나 뒤를 받친다 */
function posts(g: Grab, base: number, empty: boolean): Play["posts"] {
  const deep = g.who >= 4 && g.who <= 6;
  const cut = deep ? cutoff(base, g.x) : -1;
  const all: Play["posts"] = SPOTS.map(() => null);
  const from = [g.x, g.z];
  // 외야수: 옆 사람은 잡는 사람의 뒤로, 나머지는 송구가 빠질 만한 곳으로
  all[4] = [-27, -37];
  all[CENTER] = [2, -62];
  all[6] = [28, -37];
  if (deep) {
    const back = beyond([0, 0], from, 7);
    const near = g.who === CENTER ? [4, 6] : [CENTER];
    for (const i of near) all[i] = [SPOTS[i][0] + (back[0] - SPOTS[i][0]) * 0.75, SPOTS[i][1] + (back[1] - SPOTS[i][1]) * 0.75];
  }
  all[PITCHER] = deep ? beyond(from, BASES[base - 1], 9) : g.x > 0 ? [13, -20] : [-2, -21];
  all[CATCHER] = empty && base < 4 ? [16, -10] : [0, 0]; // 주자가 없으면 타자를 따라가 1루 뒤를 받친다
  guards(g, cut).forEach((who, i) => { if (who < 7 || i === 0 || i + 1 === base) all[who] = [...BASES[i]]; });
  if (cut >= 0) all[cut] = line(g, base, cut);
  all[g.who] = null;
  return all;
}

/** 페어 타구 하나의 결과. 주자는 살 수 있을 때만 더 뛴다 */
export function defend(r: SwingResult, on: Bases, outs: number, c: Config): Play {
  const F = c.real;
  const f = r.flight!;
  const runners = [3, 2, 1].filter((b) => on[b - 1]);
  const finish = (p: { grab: Grab | null; to: number[]; hit?: number; fly?: boolean; tag?: boolean; throws?: Toss[]; at?: number; dead?: number[]; aim?: number }): Play => {
    const { grab, to, hit = 0, fly = false, tag = false, throws = [], at = 0, dead = [] } = p;
    const moves = runners.map((from, i) => ({ from, to: to[i], out: dead.includes(from), tag }));
    moves.push({ from: 0, to: fly ? 0 : hit || 1, out: dead.includes(0), tag: false });
    const alive = moves.filter((m) => !m.out);
    const over = outs + dead.length >= F.outs; // 세 번째 아웃이면 득점도 진루도 없다
    return {
      grab, fly, out: dead.length > 0, outs: dead.length, hit, moves, throws, at, runs: over ? 0 : alive.filter((m) => m.to === 4).length,
      posts: grab ? posts(grab, p.aim ?? throws.at(-1)?.base ?? 2, !runners.length) : SPOTS.map(() => null),
      bases: [1, 2, 3].map((b) => !over && alive.some((m) => m.to === b)) as Bases,
    };
  };
  if (f.homeRun) return finish({ grab: null, to: runners.map(() => 4), hit: 4 });

  // 튀어서 담장을 넘어가면 모두 두 베이스씩
  const last = f.path.length / 3 - 1;
  for (let i = f.landStep; i <= last; i += 4) {
    const [x, z] = [f.path[i * 3], f.path[i * 3 + 2]];
    if (len(x, 0, z) > fenceAt(x, z, c.park) + 0.3) return finish({ grab: null, to: runners.map((b) => Math.min(4, b + 2)), hit: 2, at: F.firstSec + F.baseSec });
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
  const arrive = (base: number) => route(g, base, F).at(-1)!.end;

  if (g.sec * STEP < f.landStep) {
    // 뜬공. 3루 주자는 넉넉할 때만 잡은 뒤 홈으로 뛴다. 외야수는 공을 내야로 돌려준다
    const home = on[2] && outs < F.outs - 1 && g.sec + F.tagSec < arrive(4);
    return finish({ grab: g, fly: true, to: runners.map((b) => (b === 3 && home ? 4 : b)), dead: [0], tag: true, throws: home || deep ? route(g, home ? 4 : 2, F) : [] });
  }

  const quick = outs === F.outs - 1 ? F.twoOutSec : 0; // 2아웃이면 맞는 순간 뛴다
  if (!deep) {
    const step = runners.map((b) => b + 1);
    // 밀려서 꼭 뛰어야 하는 주자는 다음 루만 밟아도 아웃이다
    const forced = [1, 2, 3].filter((b) => on.slice(0, b).every(Boolean)).filter((b) => arrive(b + 1) <= F.leadSec - quick);
    const sure = arrive(1) <= F.firstSec;
    if (outs < F.outs - 1) {
      // 병살: 앞 주자를 잡고 곧바로 1루로 던진다
      for (const b of [...forced].sort((a, z) => arrive(a + 1) - arrive(z + 1))) {
        const one = route(g, b + 1, F)[0];
        const who = guards(g, -1)[0];
        if (who === one.who) continue;
        const sec = gap([one.x, one.z], BASES[0]) / F.throwSpeed;
        const start = Math.max(one.end + F.relayTransfer, there(who, BASES[0]) - sec);
        const two: Toss = { by: one.who, who, x: BASES[0][0], z: BASES[0][1], base: 1, start, end: start + sec };
        if (two.end <= F.firstSec) return finish({ grab: g, to: step, dead: [b, 0], throws: [one, two], at: two.end, aim: b + 1 });
        // 1루는 늦었지만 던져는 본다
        if (b === 1) return finish({ grab: g, to: step, dead: [b], throws: [one, two], at: one.end, aim: 2 });
      }
    }
    const b = outs < F.outs - 1 ? forced.at(-1) : sure ? undefined : forced[0]; // 점수를 막을 수 있으면 앞 주자부터
    if (b) return finish({ grab: g, to: step, dead: [b], throws: route(g, b + 1, F), at: arrive(b + 1) });
    if (sure) return finish({ grab: g, to: step, dead: [0], throws: route(g, 1, F), at: arrive(1) });
  }

  // 안타. 앞 주자부터 갈 수 있는 데까지 간다
  let ahead = 5;
  const to = runners.map((b) => {
    let t = b + 1; // 모두 적어도 한 베이스는 가므로 타자가 설 자리는 언제나 남는다
    while (t < 4 && t + 1 < ahead && F.leadSec + (t - b) * F.baseSec - quick < arrive(t + 1)) t++;
    ahead = t === 4 ? 5 : t;
    return t;
  });
  let hit = 1;
  while (hit < 3 && hit + 1 < ahead && F.firstSec + hit * F.baseSec < arrive(hit + 1)) hit++;
  // 홈에서 겨뤄 볼 만하면 홈으로, 아니면 앞 주자가 더 못 가게 그 앞 루로 던진다
  const homes = runners.filter((_, i) => to[i] === 4).map((b) => F.leadSec + (3 - b) * F.baseSec - quick);
  const front = Math.max(hit, ...to.filter((t) => t < 4));
  const aim = homes.length && arrive(4) - Math.max(...homes) < F.contestSec ? 4 : deep ? Math.min(4, front + 1) : 1;
  const throws = route(g, aim, F);
  const safe = homes.length ? Math.max(...homes) + quick + 0.2 : F.firstSec + (hit - 1) * F.baseSec;
  return finish({ grab: g, to, hit, throws, at: Math.min(safe, throws.at(-1)!.end) });
}
