import { expect, test } from "vitest";
import sql from "../supabase/migrations/20261224030000_rating.sql?raw";
import { gap, nextSeason, place, seatGap, standing, tierOf, tierPay, TIERS, timeLeft } from "../src/rank";

const r = (rank: number, pts: number) => ({ rank, name: `n${rank}`, pts, hr: 3, best: 120 });
const top = [r(1, 1400), r(2, 380), r(3, 250)];

test("바로 위 사람과의 차이를 알린다", () => {
  expect(gap(top[0], top)).toBe("지금 1등입니다");
  expect(gap(top[1], top)).toBe("1위와 1,020점 차이");
  expect(gap(r(4, 250), top)).toBe("3위와 같은 점수");
  expect(gap(r(80, 0), top)).toBe("3위와 250점 차이");
});

test("티어 순위에서 바로 위 사람과의 포인트 차이를 알린다", () => {
  const seats = [{ rank: 1, name: "a", rp: 1394 }, { rank: 2, name: "b", rp: 1190 }];
  expect(seatGap(1, 1394, seats)).toBe("지금 1등입니다");
  expect(seatGap(2, 190, seats)).toBe("1위와 1,204포인트 차이");
  expect(seatGap(2, 1394, seats)).toBe("1위와 같은 포인트");
  expect(seatGap(70, 1000, seats)).toBe("2위와 190포인트 차이");
  expect(seatGap(2, 10, [])).toBe("");
});

test("한국 시간 월요일 0시까지 남은 시간", () => {
  const at = (s: string) => timeLeft("2026-12-21", Date.parse(s));
  expect(at("2026-12-23T16:00:00+09:00")).toBe("5일 남음");
  expect(at("2026-12-27T21:30:00+09:00")).toBe("3시간 남음");
  expect(at("2026-12-28T00:00:01+09:00")).toBe("곧 새로 시작");
});

test("포인트로 티어와 다음 칸까지 남은 포인트를 정한다", () => {
  expect([0, 299, 300, 899, 900, 2099, 2100, 5000].map(tierOf)).toEqual([0, 0, 1, 2, 3, 6, 7, 7]);
  expect(place(0)).toEqual({ tier: 0, name: "신인 3", k: 0, goal: 100, note: "신인 2까지 100포인트" });
  expect(place(446)).toEqual({ tier: 1, name: "대타 2", k: 0.46, goal: 260, note: "대타 1까지 54포인트" });
  expect(place(590).note).toBe("주전 3까지 10포인트");
  expect(place(2090).note).toBe("영구결번까지 10포인트");
  expect(place(2130)).toEqual({ tier: 7, name: "영구결번", k: 1, goal: 1800, note: "가장 높은 티어, 30포인트" });
});

test("목표 점수가 서버와 같다", () => {
  expect(sql.match(/array\[([\d, ]+)\]/)![1].split(",").map(Number)).toEqual(TIERS.flatMap((t) => t.goal));
});

test("다음 시즌은 다음 달 1일이다", () => {
  expect(nextSeason("2027-01-01")).toBe("2월 1일");
  expect(nextSeason("2027-12-01")).toBe("1월 1일");
});

test("티어 코인은 그 시즌에 아직 받지 않은 티어만 준다", () => {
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
