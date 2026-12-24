import { expect, it } from "vitest";
import { after, before, CALLS, closing, flying, tip, umpire, type Call } from "../src/cast";
import spots from "../src/assets/voice.json";
import { parsePlay } from "../src/play-event";

const S = { n: 4, homers: 2, streak: 0, dry: 1, left: 5 };
const text = (c: Call | null) => (c ? CALLS[c][1] : "");
it("공이 오기 전에는 할 말이 있을 때만 말한다", () => {
  expect(before(S)).toBeNull();
  expect(text(before({ ...S, left: 1 }))).toContain("마지막");
  expect(before({ ...S, streak: 3, dry: 0 })).not.toBeNull();
});
it("날아가는 동안에는 결과를 미리 말하지 않는다", () => {
  for (let n = 0; n < 8; n++) expect(text(flying(n))).not.toMatch(/홈런|넘|잡|아깝/);
});
it("결과에 맞는 말을 한다", () => {
  const hr = { outcome: "homerun" as const, distance: 120 };
  expect(text(after(hr, { ...S, streak: 4 }))).toContain("네 개");
  expect(text(after(hr, { ...S, streak: 1, homers: 1 }))).toContain("첫 홈런");
  expect(text(after(hr, S, true))).not.toContain("첫");
  expect(after({ outcome: "fly", distance: 112 }, S)).not.toBeNull();
  expect(after({ outcome: "fly", distance: 60 }, S)).toBeNull();
  expect(after({ outcome: "foul", distance: 120 }, S)).toBeNull();
});
it("실전의 판정에 맞는 말을 한다", () => {
  const now = { balls: 0, strikes: 0 }, swing = { outcome: "whiff" as const, distance: 0 };
  expect(text(umpire({ call: "strikeout", points: 0, play: null, swing }, now, 0))).toContain("삼진");
  expect(text(umpire({ call: "walk", points: 1, play: null, swing }, now, 0))).toContain("밀어내기");
  expect(umpire({ call: "ball", points: 0, play: null, swing }, { balls: 3, strikes: 2 }, 0)).toBe("full");
  expect(umpire({ call: "ball", points: 0, play: null, swing }, { balls: 1, strikes: 2 }, 0)).toBeNull();
});
it("해설위원은 화면에 적힌 까닭과 같은 말을 한다", () => {
  const miss = { outcome: "whiff" as const, missY: 0 }, s = { ...S, dry: 2 };
  expect(tip({ ...miss, timingMs: -60 }, s, true)).toBe("tipEarly");
  expect(tip({ ...miss, timingMs: 60 }, s, true)).toBe("tipLate");
  expect(tip({ ...miss, timingMs: 60 }, S, true)).toBeNull(); // 매번 하지 않는다
  expect(closing(9)).toBe("endHot");
});
it("모든 말에 목소리가 있고 서로 겹치지 않는다", () => {
  expect(Object.keys(spots).sort()).toEqual(Object.keys(CALLS).sort());
  let end = 0;
  for (const [from, size] of Object.values(spots as unknown as Record<string, [number, number]>)) {
    expect(from).toBe(end);
    expect(size).toBeGreaterThan(2000);
    end = from + size;
  }
});
it("치는 법은 두 가지만 받고, 없는 옛 버전도 받는다", () => {
  const e = { id: "0b8f7c3e1f7e4a539a370d1f6f0a7b11", mode: "derby", level: "normal", done: false, homers: null, best: null, won: null };
  expect(parsePlay(e)?.way).toBeNull();
  expect(parsePlay({ ...e, way: "aim" })?.way).toBe("aim");
  expect(parsePlay({ ...e, way: "x" })).toBeNull();
});
