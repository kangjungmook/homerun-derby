import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config";
import { launch } from "../src/sim/contact";
import { flyHit } from "../src/sim/flight";
import { settle } from "../src/view/settle";
import { edge, standHeight } from "../src/view/stadium";

const run = (kmh: number, deg: number, spray: number) => {
  const f = flyHit(launch(kmh, deg, spray, 2200, (-spray / 45) * 800, [0, 0.8, 0]), C);
  return { f, s: settle(f.path, f.landStep, f.homeRun, C) };
};
const point = (p: number[], i: number) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
const over = ([x, , z]: number[]) => Math.hypot(x, z) - edge((Math.atan2(x, -z) * 180) / Math.PI, C.park);

describe("경기장 밖으로 나간 공", () => {
  it("홈런은 관중석에 떨어진 뒤 튀다가 관중석 위에서 멈춘다", () => {
    for (const spray of [-40, -20, 0, 15, 40]) for (const kmh of [172, 180, 190]) {
      const { f, s } = run(kmh, 28, spray);
      if (!f.homeRun) continue;
      const n = s.path.length / 3, end = point(s.path, n - 1);
      expect(n - s.touch).toBeGreaterThan(60); // 닿자마자 멈추지 않는다
      expect(n - s.touch).toBeLessThan(730);
      if (over(point(s.path, s.touch)) > 2.1) expect(end[1]).toBeGreaterThan(standHeight(over(end)) - 0.1);
      expect(Math.hypot(end[0] - s.path[s.touch * 3], end[2] - s.path[s.touch * 3 + 2])).toBeLessThan(12);
    }
  });

  it("파울공은 관중석과 벽을 뚫지 않는다", () => {
    for (let spray = 47; spray <= 120; spray += 6) for (const deg of [-5, 12, 30, 50]) for (const side of [-1, 1]) {
      const { s } = run(150, deg, spray * side);
      for (let i = 0; i < s.path.length / 3; i += 3) {
        const p = point(s.path, i), d = over(p);
        if (Math.abs(p[0]) <= -p[2]) continue;
        if (d > 2.1) expect(p[1], `${spray * side}도 ${deg}도 ${i}`).toBeGreaterThan(standHeight(d) - 0.2);
        else if (d > 0.2) expect(p[1], `${spray * side}도 ${deg}도 ${i} 벽`).toBeGreaterThan(2.5);
      }
    }
  });

  it("그라운드 안의 타구는 그대로 둔다", () => {
    const { f, s } = run(150, 14, 10);
    expect(s.path).toBe(f.path);
    expect(s.touch).toBe(f.landStep);
  });
});
