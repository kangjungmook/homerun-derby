import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config";
import { makeSwing } from "../src/gesture";
import { BOSSES, progress, stepBoss, type Boss } from "../src/sim/boss";
import { isStrike } from "../src/sim/duel";
import { comPitch, realStart, realSwing } from "../src/sim/inning";
import { rng } from "../src/sim/math";

const rules = (b: Boss) => {
  const c = { ...C, pitch: { ...C.pitch, ...b.pitch }, real: { ...C.real, ...b.real } };
  return { c, swing: realSwing({ ...C.swing, ...b.swing }, c) };
};
/** 손이 사람처럼 흔들리는 사람이 이기는 비율. sd는 타이밍의 흔들림 (ms) */
function wins(b: Boss, sd: number, games: number) {
  const { c, swing } = rules(b);
  const r = rng(3);
  const g = () => (r() + r() + r() + r() - 2) * 1.73;
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    let s = realStart();
    while (s.pitcher !== null) {
      const p = comPitch(seed, s, c, b);
      const take = !isStrike(p, c) && r() < 0.6;
      const flick = { at: p.plateSec * 1000 + g() * sd, deg: g() * 12, speed: Math.max(1.2, 4.5 + g() * 1.5), pull: Math.max(0.1, 0.65 + g() * 0.2) };
      s = stepBoss(s, seed, take ? null : makeSwing(p, flick, { ...c, swing }), swing, c, b);
    }
    expect(s.winner).toBe(progress(s, b) >= b.need ? 1 : 0);
    won += s.winner as number;
  }
  return won / games;
}

it("지켜보기만 해서는 볼넷을 세는 투수 말고는 못 이긴다", () => {
  for (const b of BOSSES.filter((b) => b.goal !== "base")) {
    const { c, swing } = rules(b);
    let s = realStart();
    while (s.pitcher !== null) s = stepBoss(s, 1, null, swing, c, b);
    expect(s).toMatchObject({ winner: 0, outs: 3 });
  }
}, 30000);

it("뒤로 갈수록 어렵지만 몇 번 하면 이길 수 있다", () => {
  const rate = BOSSES.map((b) => wins(b, 32, 50));
  const [first, second, , , last] = rate;
  expect(first).toBeGreaterThan(0.7);
  expect(first).toBeGreaterThan(second);
  expect(second).toBeGreaterThan(last);
  for (const v of rate) expect(v, rate.join(" ")).toBeGreaterThan(0.08);
}, 30000);
