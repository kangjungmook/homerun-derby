import { expect, it } from "vitest";
import { changes, coinTimes, parseSite, PLAIN, type Site } from "../src/site";
import { stopwatch } from "../src/stay";

const news = PLAIN.news[0];
it("공지의 id는 겹치지 않고, 처음 값은 그대로 통과한다", () => expect(parseSite(structuredClone(PLAIN))).toEqual(PLAIN));

it("모양이 다른 운영 값은 통째로 받지 않는다", () => {
  const bad = (f: (s: Site & Record<string, any>) => void) => { const s = structuredClone(PLAIN) as Site & Record<string, any>; f(s); return parseSite(s); };
  for (const v of [null, 1, "x", {}, []]) expect(parseSite(v)).toBeNull();
  expect(bad((s) => (s.coin.times = 50 as never))).toBeNull();
  expect(bad((s) => (s.closed.on = "true" as never))).toBeNull();
  expect(bad((s) => (s.closed.until = "내일"))).toBeNull();
  expect(bad((s) => s.off.push("__proto__" as never))).toBeNull();
  expect(bad((s) => s.off.push("derby" as never))).toBeNull();
  expect(bad((s) => (s.news[0].go = "javascript:alert(1)" as never))).toBeNull();
  expect(bad((s) => (s.news[0].go = "constructor" as never))).toBeNull();
  expect(bad((s) => (s.news[0].id = '"><img'))).toBeNull();
  expect(bad((s) => (s.news[0].title = "가".repeat(25)))).toBeNull();
  expect(bad((s) => (s.news[0].title = " \u200b "))).toBeNull();
  expect(bad((s) => s.news.push({ ...news }))).toBeNull();
  expect(bad((s) => (s.news = Array.from({ length: 11 }, (_, i) => ({ ...news, id: `n${i}` }))))).toBeNull();
});

it("모르는 값과 보이지 않는 글자는 버린다", () => {
  const s = parseSite({ ...PLAIN, extra: 1, off: ["duel", "rush", "rush"], news: [{ ...news, title: "가\n나\u202e다", evil: "<b>" }] })!;
  expect(Object.keys(s)).toEqual(["closed", "off", "coin", "news"]);
  expect(s.off).toEqual(["rush", "duel"]);
  expect(s.news).toEqual([{ ...news, title: "가 나 다" }]);
});

it("코인 이벤트는 끝나는 때가 지나면 저절로 끝난다", () => {
  const s: Site = { ...PLAIN, coin: { times: 2, until: "2027-01-01T00:00:00.000Z" } }, end = Date.parse(s.coin.until!);
  expect([coinTimes(s, end - 1), coinTimes(s, end), coinTimes({ ...s, coin: { times: 3, until: null } }, end)]).toEqual([2, 1, 3]);
});

it("무엇을 바꿨는지 적는다", () => {
  const b: Site = { closed: { on: true, text: "잠시", until: null }, off: ["ranked"], coin: { times: 2, until: null }, news: [{ ...news, on: false }, { ...news, id: "new", title: "새 소식" }] };
  expect(changes(PLAIN, PLAIN)).toEqual([]);
  expect(changes(PLAIN, b)).toEqual(["게임을 닫고 점검 시작", "랭킹전 쉬기", "코인 2배", `공지 숨기기: ${news.title}`, "공지 추가: 새 소식", ...PLAIN.news.slice(1).map((n) => `공지 지움: ${n.title}`)]);
  expect(changes(PLAIN, { ...PLAIN, news: [...PLAIN.news].reverse() })).toEqual(["공지 순서 바꿈"]);
});

it("보면서 손댄 시간만 센다", () => {
  const w = stopwatch(), run = (from: number, to: number, seen = true) => { for (let t = from; t <= to; t += 1000) w.tick(t, seen); };
  w.touch(0);
  run(0, 60_000);
  expect(w.take()).toBe(60);
  run(61_000, 100_000, false); // 가려짐
  expect(w.take()).toBe(0);
  run(101_000, 300_000); // 2분 넘게 손대지 않음
  expect(w.take()).toBe(19);
  w.touch(900_000);
  w.tick(900_000, true); // 폰이 잠들었다 깨어난 사이는 버린다
  w.tick(901_000, true);
  expect(w.take()).toBe(1);
});
