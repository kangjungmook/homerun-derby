import { expect, it } from "vitest";
import { CONFIG as C, type Level } from "../src/config";
import { throwDuel, type PitchInput } from "../src/sim/duel";
import { checkSwing } from "../src/sim/game";
import { rng } from "../src/sim/math";
import type { PitchType } from "../src/sim/pitch";
import { lineup } from "../src/sim/inning";
import { botSwing, hotCells, saveStart, stepSave } from "../src/sim/save";
import { cost, release, shakeOf } from "../src/throwing";

type Style = "smart" | "mix" | "middle" | "wild";
const TYPES = Object.keys({ ...C.pitch.types, ...C.extra }) as PitchType[];
/** 손이 사람처럼 흔들리는 투수가 세이브하는 비율 */
function saves(level: Level, style: Style, games: number) {
  const r = rng(5);
  const g = () => (r() + r() + r() + r() - 2) * 1.73;
  let won = 0;
  const calls: Record<string, number> = {};
  for (let seed = 1; seed <= games; seed++) {
    let s = saveStart(level);
    let energy = 100;
    while (s.pitcher !== null) {
      const behind = s.balls === 3;
      const edge = behind ? 0.5 : 0.95;
      const p: PitchInput = style === "middle" ? { type: "fastball", x: Math.round(g() * 20), y: Math.round(745 + g() * 20), e: Math.round(g() * 300) }
        : style === "wild" ? { type: "fastball", x: 450, y: 1250, e: 0 }
        : { type: TYPES[Math.floor(r() * TYPES.length)], x: Math.round((r() < 0.5 ? -1 : 1) * edge * 236 + g() * 30), y: Math.round(745 + (r() < 0.6 ? -1 : 1) * edge * 200 + g() * 30), e: Math.round(g() * 450) };
      if (style === "smart") { // 약한 칸을 노리고, 2스트라이크에서만 온 힘으로 던진다
        const cold = hotCells(seed, lineup(s, 0).batter).flatMap((v, i) => (v < 0 ? [i] : []));
        const i = cold[Math.floor(r() * cold.length)];
        p.x = Math.round((i % 3 - 1) * 175 + g() * 20);
        p.y = Math.round(745 + (1 - Math.floor(i / 3)) * 190 + g() * 20);
        if (s.strikes === 2) p.p = 1;
      }
      if (style !== "wild") p.e = release(g() * 45, shakeOf(energy, !!p.p));
      energy = Math.max(0, energy - cost(!!p.p));
      const swing = botSwing(seed, s, throwDuel(p, C), level, C);
      checkSwing(swing, C);
      s = stepSave(s, { pitch: p, swing }, C);
      const t = s.turns.at(-1)!;
      calls[t.call === "hit" ? `hit${t.play!.hit}` : t.call] = (calls[t.call === "hit" ? `hit${t.play!.hit}` : t.call] ?? 0) + 1;
    }
    won += Number(s.winner === 0);
  }
  return won / games;
}

it("구종과 코스를 섞으면 막고, 한가운데 직구만 던지면 맞는다", () => {
  const mix = (["easy", "normal", "hard"] as const).map((l) => saves(l, "mix", 60));
  const smart = (["easy", "normal", "hard"] as const).map((l) => saves(l, "smart", 60));
  const middle = (["easy", "normal", "hard"] as const).map((l) => saves(l, "middle", 60));
  expect(mix[0]).toBeGreaterThan(mix[2]);
  expect(mix[0], mix.join()).toBeGreaterThan(0.7);
  expect(mix[2], mix.join()).toBeGreaterThan(0.25);
  smart.forEach((m, i) => expect(m, `${smart} / ${mix}`).toBeGreaterThan(mix[i]));
  middle.forEach((m, i) => expect(m, middle.join()).toBeLessThan(mix[i]));
}, 60000);

it("빠지는 공만 던지면 볼넷으로 진다", () => expect(saves("normal", "wild", 15)).toBe(0), 30000);

it("금색 칸에서 누르면 노린 곳으로 가고, 지치면 그 칸이 좁아진다", () => {
  expect(release(10)).toBe(100);
  expect(release(-10, 2)).toBe(-200);
  expect(release(900, 3)).toBe(C.duel.worstMs * 10);
  expect(shakeOf(100, false)).toBe(1);
  expect(shakeOf(10, false)).toBeGreaterThan(shakeOf(40, false));
});
