import { expect, test } from "vitest";
import { climb, gap, standing, tierOf, tierPay, timeLeft } from "../src/rank";

const r = (rank: number, hr: number, best: number) => ({ rank, name: `n${rank}`, hr, best });
const top = [r(1, 3, 130), r(2, 1, 121.5), r(3, 1, 110)];

test("바로 위 사람과의 차이를 알린다", () => {
  expect(gap(top[0], top)).toBe("지금 1등입니다");
  expect(gap(top[1], top)).toBe("1위와 홈런 2개 차이");
  expect(gap(top[2], top)).toBe("2위와 비거리 11.5m 차이");
  expect(gap(r(4, 1, 110), top)).toBe("3위와 같은 기록");
  expect(gap(r(80, 0, 90), top)).toBe("3위와 홈런 1개 차이");
});

test("한국 시간 월요일 0시까지 남은 시간", () => {
  const at = (s: string) => timeLeft("2026-12-21", Date.parse(s));
  expect(at("2026-12-23T16:00:00+09:00")).toBe("5일 남음");
  expect(at("2026-12-27T21:30:00+09:00")).toBe("3시간 남음");
  expect(at("2026-12-28T00:00:01+09:00")).toBe("곧 새로 시작");
});

test("홈런 수로 등급과 다음 등급까지 남은 홈런을 정한다", () => {
  expect([0, 1, 2, 5, 6, 9, 10].map(tierOf)).toEqual([0, 0, 1, 2, 3, 4, 5]);
  expect(climb(5)).toEqual({ tier: 2, k: 0.5, left: 1 });
  expect(climb(10)).toEqual({ tier: 5, k: 1, left: 0 });
});

test("등급 코인은 그 주에 아직 받지 않은 등급만 준다", () => {
  expect(tierPay(3, 0)).toBe(140);
  expect(tierPay(3, 2)).toBe(80);
  expect(tierPay(1, 3)).toBe(0);
});

test("치는 도중의 순위는 내 지난 기록을 빼고 센다", () => {
  expect(standing(0, 0, top, null)).toEqual({ rank: 4, up: top[2] });
  expect(standing(1, 115, top, null)).toEqual({ rank: 3, up: top[1] });
  expect(standing(2, 100, top, "n1")).toEqual({ rank: 1, up: null });
  const full = Array.from({ length: 50 }, (_, i) => r(i + 1, 5, 130 - i));
  expect(standing(1, 100, full, null).rank).toBeNull();
});
