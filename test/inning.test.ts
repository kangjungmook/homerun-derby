import { describe, expect, it } from "vitest";
import { CONFIG as C, LEVELS, REAL_BAT, BOSS_AIM, type Level } from "../src/config";
import { aimSwing } from "../src/gesture";
import { rng } from "../src/sim/math";
import { launch, type Outcome, type SwingResult } from "../src/sim/contact";
import { throwDuel, type PitchInput, type Turn } from "../src/sim/duel";
import { chase, defend, SPOTS, type Bases } from "../src/sim/field";
import { flyHit } from "../src/sim/flight";
import { comPitch, lineup, playReal, realStart, realSwing, stepNinth } from "../src/sim/inning";
import { isStrike } from "../src/sim/duel";

/** 정해진 세기와 방향으로 날아간 타구 */
function hit(kmh: number, deg: number, spray: number, rpm = 1800): SwingResult {
  const flight = flyHit(launch(kmh, deg, spray, rpm, 0, [0, 0.8, 0]), C);
  const outcome: Outcome = flight.homeRun ? "homerun" : deg < 8 ? "grounder" : deg < 21 ? "liner" : "fly";
  return { outcome, flight, distance: flight.distance, timingMs: 0, missX: 0, missY: 0, solid: true, batKmh: 0, exitKmh: kmh, launchDeg: deg, sprayDeg: spray, backspin: rpm };
}
const NONE: Bases = [false, false, false];
const FULL: Bases = [true, true, true];

describe("수비와 주루", () => {
  it("유격수 정면 땅볼은 1루에서 아웃, 앞에 있던 주자는 한 베이스씩 간다", () => {
    const p = defend(hit(130, -4, -14, 0), [false, true, true], 0, C);
    expect(p).toMatchObject({ out: true, outs: 1, fly: false, hit: 0, runs: 1, bases: [false, false, true], throws: [{ base: 1 }] });
    expect(SPOTS[p.grab!.who][0]).toBeLessThan(0);
    expect(defend(hit(130, -4, -14, 0), [true, false, true], 2, C)).toMatchObject({ runs: 0, bases: NONE }); // 세 번째 아웃
  });

  it("뜬공은 잡히면 아웃이고, 깊으면 3루 주자가 들어온다", () => {
    const deep = defend(hit(150, 38, 3), [true, false, true], 1, C);
    expect(deep).toMatchObject({ out: true, fly: true, runs: 1, bases: [true, false, false] });
    expect(defend(hit(150, 38, 3), [true, false, true], 2, C).runs).toBe(0);
    const pop = defend(hit(90, 55, 10), FULL, 0, C);
    expect(pop).toMatchObject({ out: true, fly: true, runs: 0, bases: FULL });
  });

  it("외야로 빠지면 안타, 사이를 가르면 장타, 넘어가면 모두 들어온다", () => {
    expect(defend(hit(140, 12, 8), NONE, 0, C)).toMatchObject({ out: false, hit: 1, bases: [true, false, false] });
    const gap = defend(hit(168, 14, -14), [true, false, false], 0, C);
    expect(gap.hit).toBeGreaterThanOrEqual(2);
    expect(gap.runs + Number(gap.bases[2])).toBe(1);
    expect(defend(hit(175, 28, 0), FULL, 2, C)).toMatchObject({ hit: 4, runs: 4, bases: NONE });
  });

  it("어떤 타구에도 주자가 사라지거나 겹치지 않는다", () => {
    for (let kmh = 40; kmh <= 170; kmh += 13) for (let deg = -30; deg <= 80; deg += 11) for (let spray = -44; spray <= 44; spray += 11) {
      const r = hit(kmh, deg, spray);
      if (!r.flight!.fair) continue;
      for (const on of [NONE, FULL, [true, false, true], [false, true, false]] as Bases[]) for (const outs of [0, 2]) {
        const p = defend(r, on, outs, C);
        const count = (b: Bases) => b.filter(Boolean).length;
        expect(outs + p.outs).toBeLessThanOrEqual(3);
        if (outs + p.outs < 3) expect(count(p.bases) + p.runs + p.outs).toBe(count(on) + 1);
        // 공은 잡은 사람에게서 시작해 받은 사람이 다시 던지며 이어진다. 던지기 전에 받아야 한다
        let [who, sec] = [p.grab?.who, p.grab?.sec ?? 0];
        for (const v of p.throws) {
          expect(v.by).toBe(who);
          expect(v.start).toBeGreaterThan(sec);
          expect(v.end).toBeGreaterThan(v.start);
          [who, sec] = [v.who, v.end];
          if (v.who !== v.by) expect(p.posts[v.who]).toEqual([v.x, v.z]);
        }
      }
    }
  });

  it("1루에 주자가 있는 땅볼은 병살, 만루면 홈으로 들어오는 주자를 막는다", () => {
    const p = defend(hit(140, -4, -10, 0), [true, false, false], 0, C);
    expect(p).toMatchObject({ outs: 2, hit: 0, runs: 0, bases: NONE, throws: [{ base: 2 }, { base: 1 }] });
    expect(p.throws[1].by).toBe(p.throws[0].who); // 2루에서 받은 사람이 1루로 던진다
    expect(defend(hit(140, -4, -10, 0), [true, false, false], 2, C).outs).toBe(1);
    let saved = 0;
    for (let kmh = 70; kmh <= 160; kmh += 10) for (let spray = -40; spray <= 40; spray += 8) {
      const q = defend(hit(kmh, -6, spray, 0), FULL, 0, C);
      if (q.outs && !q.fly && q.moves[0].out) { saved++; expect(q.runs).toBe(0); }
    }
    expect(saved).toBeGreaterThan(0);
  });

  it("먼 외야에서는 중계를 거치고, 중계하러 간 사람의 루는 다른 사람이 지킨다", () => {
    let relays = 0;
    for (let kmh = 110; kmh <= 170; kmh += 10) for (let deg = 8; deg <= 30; deg += 6) for (let spray = -40; spray <= 40; spray += 10) {
      const p = defend(hit(kmh, deg, spray), [false, true, false], 0, C);
      if (!p.grab || p.throws.length < 2 || p.throws[0].base) continue;
      relays++;
      expect(p.throws[0].who).toBeLessThan(4); // 내야수가 받아 넘긴다
      const spots = p.posts.filter((v) => v !== null).map((v) => v.join());
      expect(new Set(spots).size).toBe(8); // 모두 다른 자리로 간다
    }
    expect(relays).toBeGreaterThan(10);
  });

  it("높이 뜬 공은 내려올 때까지 못 잡는다", () => {
    const f = hit(110, 60, 0).flight!;
    expect(chase(f.path, 9)!.y).toBeLessThanOrEqual(2.1);
  });
});

const MID: PitchInput = { type: "fastball", x: 0, y: 810, e: 0 };
const WIDE: PitchInput = { type: "fastball", x: 440, y: 810, e: 0 };
const p = throwDuel(MID, C);
const swing = (ms: number, dy: number, a = 0) => ({ t: Math.round((p.plateSec * 1000 + ms) * 10), x: 0, y: Math.round((p.plateY - dy) * 1000), a, s: 9000 });
const look: Turn = { pitch: MID, swing: null };
const ball: Turn = { pitch: WIDE, swing: null };
const miss: Turn = { pitch: MID, swing: swing(200, 0) };
const foul: Turn = { pitch: MID, swing: swing(0, 0, 580) };
const homer: Turn = { pitch: MID, swing: swing(0, 0.03) };
const rep = (t: Turn, n: number) => Array<Turn>(n).fill(t);

describe("볼카운트와 이닝", () => {
  it("삼진, 볼넷, 파울", () => {
    expect(playReal([look, miss, look], C)).toMatchObject({ outs: 1, strikes: 0, balls: 0 });
    expect(playReal([look, miss, foul, foul, foul], C)).toMatchObject({ outs: 0, strikes: 2 }); // 파울로는 삼진이 되지 않는다
    expect(playReal(rep(ball, 4), C)).toMatchObject({ bases: [true, false, false], balls: 0, score: [0, 0] });
    const walks = playReal(rep(ball, 16), C);
    expect(walks).toMatchObject({ bases: FULL, score: [0, 1] }); // 밀어내기
    expect(walks.turns.at(-1)).toMatchObject({ call: "walk", points: 1 });
  });

  it("3아웃이면 교대하고, 말 공격이 앞서는 순간 끝난다", () => {
    const three = rep(look, 9);
    expect(playReal(three, C)).toMatchObject({ half: 1, pitcher: 1, outs: 0, bases: NONE });
    expect(playReal([...three, homer], C)).toMatchObject({ pitcher: null, winner: 0, score: [1, 0] });
    expect(playReal([homer, ...three, ...three], C)).toMatchObject({ pitcher: null, winner: 1, score: [0, 1] });
    expect(() => playReal([...three, homer, look], C)).toThrow("이미 끝난");
  });

  it("비기면 주자를 2루에 두고 연장, 끝까지 비기면 무승부", () => {
    const two = rep(look, 18);
    expect(playReal(two, C)).toMatchObject({ half: 2, pitcher: 0, extra: true, bases: [false, true, false] });
    expect(playReal(Array(1 + C.real.maxExtra).fill(two).flat(), C)).toMatchObject({ pitcher: null, winner: "draw" });
  });

  it("JSON으로 주고받아도 같고, 조작된 입력은 거부한다", () => {
    const turns = [ball, foul, homer, look, miss, ball];
    expect(JSON.stringify(playReal(JSON.parse(JSON.stringify(turns)), C))).toBe(JSON.stringify(playReal(turns, C)));
    expect(() => playReal([{ pitch: { ...MID, x: 451 }, swing: null }], C)).toThrow("잘못된");
  });
});

describe("혼자 하기: 9회말", () => {
  const S = realSwing(C.swing, C);
  it("지켜보기만 하면 진다. 컴퓨터는 존을 넘나들며 여러 구종을 던진다", () => {
    let strikes = 0;
    let n = 0;
    const types = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      let s = realStart([2, 0]);
      while (s.pitcher !== null) {
        const q = comPitch(seed, s, C);
        types.add(q.type);
        strikes += Number(isStrike(q, C));
        n++;
        s = stepNinth(s, seed, null, S, C);
      }
      expect(s.winner).toBe(s.score[1] > 2 ? 1 : 0);
    }
    expect(types.size).toBe(6);
    expect(strikes / n).toBeGreaterThan(0.45);
    expect(strikes / n).toBeLessThan(0.72);
  });

  it("앞서는 순간 끝난다", () => {
    let s = realStart([0, 0]);
    const q = comPitch(3, s, C);
    s = stepNinth(s, 3, { t: Math.round(q.plateSec * 10000), x: Math.round(q.plateX * 1000), y: Math.round((q.plateY - 0.035) * 1000), a: 0, s: 9000 }, S, C);
    expect(s.turns[0].play).not.toBeNull();
    if (s.turns[0].call === "hit" && s.turns[0].play!.hit === 4) expect(s).toMatchObject({ winner: 1, pitcher: null });
  });
});

it("안타를 친 타자가 그 번호 그대로 루에 선다", () => {
  let hits = 0;
  let walks = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let s = realStart([3, 0]);
    while (s.pitcher !== null) {
      const { batter } = lineup(s, 4);
      const p = comPitch(seed, s, C);
      const take = !isStrike(p, C) || s.turns.length % 5 === 0;
      const t = Math.round(p.plateSec * 10000) + ((seed * 7 + s.turns.length * 13) % 21) - 10;
      s = stepNinth(s, seed, take ? null : { t, x: Math.round(p.plateX * 1000), y: Math.round(p.plateY * 1000) - 20, a: 0, s: 5000 }, realSwing(C.swing, C), C);
      if (s.pitcher === null) break;
      const now = lineup(s, 4);
      const on = now.on.filter((n) => n >= 0);
      expect(now.on.map((n) => n >= 0)).toEqual(s.bases);
      expect(new Set(on).size).toBe(on.length);
      expect(on).not.toContain(now.batter);
      const last = s.turns.at(-1)!;
      if (last.call === "hit" && last.play!.hit < 4) { hits++; expect(now.on[last.play!.hit - 1]).toBe(batter); }
      if (last.call === "walk") { walks++; expect(now.on[0]).toBe(batter); }
    }
  }
  expect(hits).toBeGreaterThan(20);
  expect(walks).toBeGreaterThan(5);
});

/** 손이 사람처럼 흔들리는 사람이 조준하고 떼기로 친 실전 야구. 안타 가운데 홈런의 비율과 이긴 비율 */
function season(level: Level, real: boolean, shake = 1) {
  const c = structuredClone(C);
  Object.assign(c.pitch, LEVELS[level].pitch);
  Object.assign(c.swing, LEVELS[level].swing, real && REAL_BAT.swing[level]);
  Object.assign(c.input, real ? REAL_BAT.input : BOSS_AIM);
  c.swing = realSwing(c.swing, c);
  const r = rng(5), g = () => (r() + r() + r() + r() - 2) * 1.73 * shake;
  let [hits, homers, won] = [0, 0, 0];
  for (let seed = 1; seed <= 70; seed++) {
    let s = realStart();
    while (s.pitcher !== null) {
      const q = comPitch(seed, s, c), look = !isStrike(q, c) && r() < 0.6;
      s = stepNinth(s, seed, look ? null : aimSwing(q, q.plateX + g() * 0.04, q.plateY + g() * 0.04, q.plateSec * 1000 + g() * 30, c), c.swing, c);
      const t = s.turns.at(-1)!;
      if (t.call === "hit") [hits, homers] = [hits + 1, homers + Number(t.play!.hit === 4)];
    }
    won += Number(s.winner === 1);
  }
  return [homers / hits, won / 70];
}
it("실전 야구에서는 안타의 대부분이 홈런이 아니고, 그래도 이길 만하다", () => {
  expect(season("easy", false)[0]).toBeGreaterThan(0.6); // 늘 같은 각으로 뜨고 쉬움의 힘을 그대로 쓰면 거의 다 넘어간다
  for (const l of ["easy", "normal"] as Level[]) {
    const [share, won] = season(l, true);
    expect(share, l).toBeLessThan(0.25);
    expect(share, l).toBeGreaterThan(0.02);
    expect(won, l).toBeGreaterThan(0.55);
    expect(season(l, true, 0)[1], l).toBeGreaterThan(0.5); // 정확히 친 공이 늘 야수 정면으로 가면 안 된다
  }
}, 40000);
