import { expect, test } from "vitest";
import { climb, gap, standing, tierOf, tierPay, timeLeft } from "../src/rank";

const r = (rank: number, pts: number) => ({ rank, name: `n${rank}`, pts, hr: 3, top: 3, best: 120 });
const top = [r(1, 1400), r(2, 380), r(3, 250)];

test("바로 위 사람과의 차이를 알린다", () => {
  expect(gap(top[0], top)).toBe("지금 1등입니다");
  expect(gap(top[1], top)).toBe("1위와 1,020점 차이");
  expect(gap(r(4, 250), top)).toBe("3위와 같은 점수");
  expect(gap(r(80, 0), top)).toBe("3위와 250점 차이");
});

test("한국 시간 월요일 0시까지 남은 시간", () => {
  const at = (s: string) => timeLeft("2026-12-21", Date.parse(s));
  expect(at("2026-12-23T16:00:00+09:00")).toBe("5일 남음");
  expect(at("2026-12-27T21:30:00+09:00")).toBe("3시간 남음");
  expect(at("2026-12-28T00:00:01+09:00")).toBe("곧 새로 시작");
});

test("홈런 수로 등급과 다음 등급까지 남은 홈런을 정한다", () => {
  expect([0, 1, 2, 5, 6, 9, 10, 12, 13, 19, 20, 30].map(tierOf)).toEqual([0, 0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7]);
  expect(climb(5)).toEqual({ tier: 2, k: 0.5, left: 1 });
  expect(climb(10)).toEqual({ tier: 5, k: 0, left: 3 });
  expect(climb(24)).toEqual({ tier: 7, k: 1, left: 0 });
});

test("등급 코인은 그 주에 아직 받지 않은 등급만 준다", () => {
  expect(tierPay(3, 0)).toBe(140);
  expect(tierPay(3, 2)).toBe(80);
  expect(tierPay(1, 3)).toBe(0);
  expect(tierPay(7, 5)).toBe(1500);
});

test("치는 도중의 순위는 내 지난 기록을 빼고 센다", () => {
  expect(standing(0, top, null)).toEqual({ rank: 4, up: top[2] });
  expect(standing(300, top, null)).toEqual({ rank: 3, up: top[1] });
  expect(standing(500, top, "n1")).toEqual({ rank: 1, up: null });
  const full = Array.from({ length: 50 }, (_, i) => r(i + 1, 900 - i));
  expect(standing(100, full, null).rank).toBeNull();
});
