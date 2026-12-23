import { expect, it } from "vitest";
import { CONFIG as C, type Level } from "../src/config";
import { throwDuel, type PitchInput } from "../src/sim/duel";
import { checkSwing } from "../src/sim/game";
import { rng } from "../src/sim/math";
import type { PitchType } from "../src/sim/pitch";
import { botSwing, saveStart, stepSave } from "../src/sim/save";

type Style = "mix" | "middle" | "wild";
const TYPES = Object.keys(C.pitch.types) as PitchType[];
/** 손이 사람처럼 흔들리는 투수가 세이브하는 비율 */
function saves(level: Level, style: Style, games: number) {
  const r = rng(5);
  const g = () => (r() + r() + r() + r() - 2) * 1.73;
  let won = 0;
  const calls: Record<string, number> = {};
  for (let seed = 1; seed <= games; seed++) {
    let s = saveStart(level);
    while (s.pitcher !== null) {
      const behind = s.balls === 3;
      const edge = behind ? 0.5 : 0.95;
      const p: PitchInput = style === "middle" ? { type: "fastball", x: Math.round(g() * 20), y: Math.round(745 + g() * 20), e: Math.round(g() * 300) }
        : style === "wild" ? { type: "fastball", x: 450, y: 1250, e: 0 }
        : { type: TYPES[Math.floor(r() * 6)], x: Math.round((r() < 0.5 ? -1 : 1) * edge * 236 + g() * 30), y: Math.round(745 + (r() < 0.6 ? -1 : 1) * edge * 200 + g() * 30), e: Math.round(g() * 450) };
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
  const middle = (["easy", "normal", "hard"] as const).map((l) => saves(l, "middle", 60));
  expect(mix[0]).toBeGreaterThan(mix[2]);
  expect(mix[0], mix.join()).toBeGreaterThan(0.7);
  expect(mix[2], mix.join()).toBeGreaterThan(0.25);
  middle.forEach((m, i) => expect(m, middle.join()).toBeLessThan(mix[i]));
}, 60000);

it("빠지는 공만 던지면 볼넷으로 진다", () => expect(saves("normal", "wild", 15)).toBe(0), 30000);
