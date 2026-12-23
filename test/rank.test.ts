import { expect, test } from "vitest";
import { gap, timeLeft } from "../src/rank";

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
