import { expect, it } from "vitest";
import { BAT_IDS, kindOf, type BatId } from "../src/coins";
import { CONFIG as C, swingWith } from "../src/config";
import { boosted, boostFor, effect, POWERS } from "../src/power";
import { resolveSwing, type Outcome } from "../src/sim/contact";
import { rng } from "../src/sim/math";
import { makePitches } from "../src/sim/pitch";

const H: Outcome = "homerun", X: Outcome = "whiff";
const at = (id: BatId, done: Outcome[], x = 0) => boostFor(id, done, x);
 const name = (id: BatId, done: Outcome[], x = 0) => { const b = at(id, done, x); return b && b.name + (b.step ? ` ${b.step}/${b.steps}` : ""); };

it("배트마다 적힌 때에만 능력이 걸린다", () => {
  expect([name("standard", [X]), name("standard", [X, X])]).toEqual([null, "집중력"]);
  expect([name("torpedo", [], 0.1), name("torpedo", [], -0.1)]).toEqual([null, "몸쪽 사냥"]);
  expect([name("bolt", [H]), name("bolt", [H, H]), name("bolt", [H, H, X]), name("bolt", [H, H, X, H])]).toEqual([null, "낙뢰", "낙뢰", null]);
  expect([name("flame", [H]), name("flame", [H, H, H, H]), name("flame", [H, X])]).toEqual(["달아오름 1/3", "달아오름 3/3", null]);
  expect([name("blossom", [H, X, H]), name("blossom", [X])]).toEqual(["만개 2/4", null]);
  expect([0, 1, 2, 3, 4, 5, 6].map((n) => !!name("melon", Array(n).fill(X)))).toEqual([false, false, true, false, false, true, false]);
  expect([0, 1, 2, 3, 4, 5, 6, 7].map((n) => !!name("snow", Array(n).fill(X)))).toEqual([true, true, false, false, false, true, true, false]);
  expect([name("nacre", [], 0.1), name("nacre", [], -0.1)]).toEqual(["밀어치기", null]);
});

it("새 배트의 능력도 적힌 때에만 걸린다", () => {
  expect([0, 4, 5, 9, 10].map((n) => !!name("maple", Array(n).fill(X)))).toEqual([false, false, true, true, false]);
  expect([name("honey", [H]), name("honey", [H, X]), name("honey", [X, X, X, X])]).toEqual([null, "벌떼 1/3", "벌떼 3/3"]);
  expect([-0.1, 0, 0.1].map((x) => [name("celadon", [], x), name("neon", [], x)])).toEqual([["학의 날개", null], [null, "정조준"], ["학의 날개", null]]);
  expect([0, 1, 4, 5].map((n) => name("moon", Array(n).fill(X)))).toEqual([null, "차오르는 달 1/4", "차오르는 달 4/4", null]);
  expect([name("dragon", [H, H]), name("dragon", [H, H, H]), name("dragon", [H, H, H, X, X])]).toEqual([null, "승천", "승천"]);
});

it("능력이 걸리면 똑같이 휘둘러도 공이 더 멀리 가고, 늦은 스윙도 더 잘 맞는다", () => {
  const p = makePitches(3, C)[0], dones: Outcome[][] = [[], [X], [H], [X, X], [H, H], [X, X, X], [H, H, H], [X, X, X, X, X]];
  for (const id of BAT_IDS) {
    if (id === "gold") continue;
    const b = dones.flatMap((d) => [-0.1, 0, 0.1, 0.002, 0.102].map((x) => boostFor(id, d, x))).find(Boolean)!;
    const plain = swingWith(C.swing, kindOf(id));
    const hit = (late: number, on: boolean) => resolveSwing(p, { t: Math.round((p.plateSec * 1000 + late) * 10), x: Math.round(p.plateX * 1000), y: Math.round(p.plateY * 1000) - 15, a: 0, s: 9000 }, { ...C, swing: on ? boosted(plain, b) : plain });
    expect(hit(0, true).exitKmh, id).toBeGreaterThan(hit(0, false).exitKmh);
    const limit = (on: boolean) => { let ms = 0; while (ms < 300 && hit(ms, on).outcome !== "whiff") ms++; return ms; };
    if (b.ease > 1) expect(limit(true), id).toBeGreaterThan(limit(false));
    expect(effect(b), id).toMatch(/^힘 \+\d+%/);
  }
});

it("도깨비불은 열에 세 공쯤 붙고, 같은 공이면 어디서 셈해도 같다", () => {
  const xs = Array.from({ length: 200 }, (_, seed) => makePitches(seed, C).map((p) => p.plateX)).flat();
  const lit = xs.filter((x) => at("dokkaebi", [], x)).length / xs.length;
  expect(lit).toBeGreaterThan(0.24);
  expect(lit).toBeLessThan(0.36);
  expect(xs.map((x) => at("dokkaebi", [], x))).toEqual(xs.map((x) => at("dokkaebi", [], JSON.parse(JSON.stringify(x)))));
});

it("능력은 재미를 더할 뿐, 어느 배트도 판을 뒤집지 않는다", () => {
  /** 타이밍이 35ms쯤 흔들리는 사람이 보통 난이도 10구에서 치는 홈런 수 */
  const play = (id: BatId, on: boolean) => {
    const plain = swingWith(C.swing, kindOf(id));
    let hr = 0;
    for (let seed = 0; seed < 60; seed++) {
      const r = rng(seed + 1), g = () => (r() + r() + r() + r() - 2) * 1.73;
      const done: Outcome[] = [];
      for (const p of makePitches(seed, C)) {
        const b = on ? boostFor(id, done, p.plateX) : null;
        const s = { t: Math.round((p.plateSec * 1000 + g() * 35) * 10), x: Math.round((p.plateX + g() * 0.05) * 1000), y: Math.round((p.plateY + g() * 0.025) * 1000), a: 0, s: 9000 };
        done.push(resolveSwing(p, s, b ? { ...C, swing: boosted(plain, b) } : { ...C, swing: plain }).outcome);
      }
      hr += done.filter((o) => o === H).length;
    }
    return hr / 60;
  };
  const all = BAT_IDS.map((id) => [id, play(id, false), play(id, true)] as const);
  console.log(all.map(([id, a, b]) => `${id} ${a.toFixed(2)} → ${b.toFixed(2)}`).join("\n"));
  for (const [id, a, b] of all) {
    expect(b, id).toBeGreaterThanOrEqual(a);
    expect(b - a, id).toBeLessThan(2);
    if (id !== "gold") expect(b, `${POWERS[id].name}이 느껴진다`).toBeGreaterThan(a);
  }
}, 40_000);
