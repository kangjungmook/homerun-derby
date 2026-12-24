import { expect, test } from "vitest";
import { parsePlay } from "../src/play-event";
import { atBats, average, levelOf, plus, xpOf, type Profile } from "../src/profile";
import type { RealTurn } from "../src/sim/inning";

const zero: Profile = { games: 0, homers: 0, paid: 0, best: 0, most: 0, won: 0, lost: 0, ab: 0, hits: 0 };

test("레벨은 경험치 30부터 오르고 갈수록 더 든다", () => {
  expect([0, 29, 30, 79, 80, 240].map((x) => levelOf(x).level)).toEqual([1, 1, 2, 2, 3, 5]);
  expect(levelOf(95)).toEqual({ level: 3, have: 15, need: 70 });
});

test("한 판을 더하면 기록과 경험치가 오른다", () => {
  const p = plus(plus(zero, { homers: 3, best: 131.2, won: true, ab: 4, hits: 3 }), { homers: 50, best: 120, won: null });
  expect(p).toEqual({ games: 2, homers: 53, paid: 43, best: 131.2, most: 50, won: 1, lost: 0, ab: 4, hits: 3 });
  expect(xpOf(p)).toBe(2 * 10 + 43 * 5 + 20);
  expect([average(p), average(zero), average({ ...zero, ab: 3, hits: 1 }), average({ ...zero, ab: 2, hits: 2 })]).toEqual([".750", "-", ".333", "1.000"]);
});

test("볼넷과 희생플라이, 상대의 타석은 타수가 아니다", () => {
  const t = (call: string, more = {}) => ({ pitcher: 0, call, points: 0, play: null, ...more }) as unknown as RealTurn;
  const turns = [t("hit"), t("strikeout"), t("walk"), t("ball"), t("foul"), t("out", { play: { fly: true }, points: 1 }), t("out", { play: { fly: true } }), t("out", { play: { fly: false }, points: 1 }), t("hit", { pitcher: 1 })];
  expect(atBats(turns, 1)).toEqual({ ab: 4, hits: 1 });
});

test("타수와 안타는 앞뒤가 맞을 때만 받는다", () => {
  const play = { id: "0123456789abcdef0123456789abcdef", mode: "real", level: "normal", done: true, homers: 1, best: 121, won: true };
  expect(parsePlay({ ...play, ab: 4, hits: 2 })).toMatchObject({ ab: 4, hits: 2 });
  expect(parsePlay(play)).toMatchObject({ ab: null, hits: null }); // 옛 버전
  for (const bad of [{ ab: 1, hits: 2 }, { ab: 4 }, { hits: 1 }, { ab: 501, hits: 1 }, { ab: 1.5, hits: 1 }, { ab: "4", hits: "2" }, { ab: 4, hits: -1 }]) expect(parsePlay({ ...play, ...bad })).toBeNull();
});
