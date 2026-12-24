import { expect, test } from "vitest";
import { CONFIG as C } from "../src/config";
import { createMatch, type Match, type Mode } from "../src/match";
import type { PitchInput } from "../src/sim/duel";
import { playReal, type Real } from "../src/sim/inning";

const MID: PitchInput = { type: "fastball", x: 0, y: 810, e: 0 };
const wire = (m: Match, bye = false) => JSON.parse(JSON.stringify(m.say(bye)));
const pair = (mode: Mode = "derby") => {
  const a = createMatch({ id: "a", role: 0, name: "하나", bat: "heavy", mode });
  const b = createMatch({ id: "b", role: 1, name: "두리", bat: "metal", mode });
  b.hear(wire(a));
  a.hear(wire(b));
  b.hear(wire(a));
  return [a, b] as const;
};
/** 한 공을 주고받는다. 스윙은 살짝 아래를 정확한 때에 */
function turn(a: Match, b: Match, swing = true) {
  const p = a.play([...a.log]).pitcher!;
  const [t, h] = a.side() === p ? [a, b] : [b, a];
  t.throw(MID);
  h.hear(wire(t));
  expect(h.thrown).toEqual(MID);
  h.watch();
  t.hear(wire(h));
  expect(t.seen(t.log.length)).toBe(true);
  h.answer(swing ? { t: 5800, x: 0, y: 800, a: 0, s: 9000 } : null);
  t.hear(wire(h));
}

test("한 판을 끝까지 하면 두 폰의 점수가 같다. 금속 배트는 기본형이 된다", () => {
  const [a, b] = pair();
  expect([a.side(), b.side()]).toEqual([0, 1]);
  expect(a.bats()).toEqual(["heavy", "standard"]);
  expect(b.bats()).toEqual(a.bats());
  let n = 0;
  while (a.play([...a.log]).pitcher !== null) turn(a, b, n++ % 3 !== 0);
  expect(n).toBeGreaterThanOrEqual(2 * C.duel.pitchesPerSide);
  expect(b.log).toEqual(a.log);
  expect(b.play([...b.log]).score).toEqual(a.play([...a.log]).score);
  // 둘 다 원해야 새 판이 열리고, 먼저 던지는 사람이 바뀐다
  a.again();
  b.hear(wire(a));
  expect(b.g).toBe(0);
  b.again();
  a.hear(wire(b));
  b.hear(wire(a));
  expect([a.g, b.g, a.side(), b.side(), a.log.length, b.log.length]).toEqual([1, 1, 1, 0, 0, 0]);
});

test("말을 놓치거나 새로고침해도 이어진다", () => {
  const [a, b] = pair();
  turn(a, b);
  turn(a, b);
  a.throw(MID);
  b.hear(wire(a));
  const again = createMatch({ id: "a", role: 0, name: "하나", bat: "heavy" });
  again.hear(wire(b));
  expect(again.log).toEqual(b.log);
  expect(again.thrown).toEqual(MID);
});

test("낯선 사람, 틀린 말, 고친 기록은 받지 않는다", () => {
  const [a, b] = pair();
  turn(a, b);
  const c = createMatch({ id: "c", role: 1, name: "세찌", bat: "light" });
  c.hear(wire(a));
  expect(c.trouble).toBe("full");
  a.hear({ ...wire(b), id: "c", log: [] });
  const before = JSON.stringify(a.log);
  for (const bad of [null, 3, {}, { ...wire(b), log: [{ pitch: { ...MID, x: 9999 }, swing: null }, 0, 0] },
    { ...wire(b), log: [{ pitch: MID, swing: null }, { pitch: MID, swing: null }] }, { ...wire(b), thrown: { type: "x" } }, { ...wire(b), g: "1" }])
    a.hear(bad);
  expect(JSON.stringify(a.log)).toBe(before);
  expect(a.thrown).toBe(null);
  a.hear({ ...wire(b), v: "old" });
  expect(a.trouble).toBe("version");
  a.hear(wire(b, true));
  expect(a.trouble).toBe("bye");
});

test("던진 공을 무르면 양쪽에서 사라지고, 늦게 온 말이 되살리지 못한다. 다음 공은 둘 다 눌러야 온다", () => {
  const [a, b] = pair();
  a.throw(MID);
  const late = wire(a);
  b.hear(late);
  b.watch();
  b.cancel();
  a.hear(wire(b));
  expect([a.thrown, b.thrown, a.seen(0)]).toEqual([null, null, false]);
  b.hear(late);
  expect(b.thrown).toBe(null);
  turn(a, b);
  a.pass(1);
  b.hear(wire(a));
  expect([a.passed(1), b.passed(1)]).toEqual([[true, false], [false, true]]);
  b.pass(1);
  a.hear(wire(b));
  expect(a.passed(1)).toEqual([true, true]);
});

test("실전 야구도 두 폰이 같고, 던지는 사람은 이닝이 바뀔 때만 바뀐다. 다른 방식의 방과는 섞이지 않는다", () => {
  const [a, b] = pair("real");
  let n = 0;
  while (a.play([...a.log]).pitcher !== null && n < 300) turn(a, b, n++ % 4 === 0);
  const s = a.play([...a.log]) as Real;
  expect(s.winner).not.toBeNull();
  expect(JSON.stringify(b.play([...b.log]))).toBe(JSON.stringify(s));
  expect(JSON.stringify(playReal([...a.log], C, a.bats()))).toBe(JSON.stringify(s));
  expect(s.turns[0].pitcher).toBe(0);
  a.hear(wire(createMatch({ id: "b", role: 1, name: "두리", bat: "metal" })));
  expect(a.trouble).toBe("version");
});

test("능력을 켠 방에서는 배트의 능력까지 두 폰이 똑같이 계산하고, 끈 방과는 이어지지 않는다", () => {
  const make = (power: boolean) => {
    const a = createMatch({ id: "a", role: 0, name: "하나", bat: "standard", skin: "wave", power });
    const b = createMatch({ id: "b", role: 1, name: "두리", bat: "standard", skin: "melon", power });
    b.hear(wire(a));
    a.hear(wire(b));
    b.hear(wire(a));
    return [a, b] as const;
  };
  const far = [true, false].map((power) => {
    const [a, b] = make(power);
    expect([a.skins(), b.skins()]).toEqual([["wave", "melon"], ["wave", "melon"]]);
    for (let i = 0; i < 6; i++) turn(a, b);
    const [x, y] = [a.play([...a.log]), b.play([...b.log])];
    expect(y).toEqual(x);
    return x.turns.map((t) => t.swing.distance);
  });
  // 1번(수박)은 세 번째 공, 0번(파도)은 아직 첫 공이다
  expect(far[0].map((d, i) => d !== far[1][i])).toEqual([false, false, true, false, false, false]);
  const [on] = make(true);
  const off = createMatch({ id: "c", role: 1, name: "세찌", bat: "standard" });
  off.hear({ ...wire(on), to: null });
  expect(off.trouble).toBe("version");
  // 쥔 배트와 종류가 다른 겉모습은 믿지 않는다
  const liar = createMatch({ id: "d", role: 0, name: "네찌", bat: "standard", power: true });
  liar.hear({ ...wire(make(true)[1]), to: null, skin: "flame" });
  expect(liar.peer!.skin).toBe("standard");
});
