import { expect, it } from "vitest";
import { createTuner } from "../src/tune";

/** 해상도 r에서 한 장에 걸리는 시간이 ms(r)인 폰에서 20번 잰다 */
function run(ms: (r: number) => number, start = 2) {
  const tune = createTuner(start);
  let r = start;
  for (let i = 0; i < 20; i++) r = tune(ms(r)) ?? r;
  return r;
}
const vsync = (work: number) => Math.ceil(work / 16.7) * 16.7;

it("빠른 폰은 그대로 두고, 느린 폰은 60fps가 나올 만큼만 낮춘다", () => {
  expect(run(() => 16.7)).toBe(2);
  const r = run((r) => vsync(3 + r * r * 7)); // 2배에서 31ms라 30fps로 떨어지는 폰
  expect(r).toBeLessThan(1.4);
  expect(vsync(3 + r * r * 7)).toBeLessThan(17);
});

it("한 단계 낮춰서는 효과가 없어 보여도 멈추지 않는다", () => {
  expect(run((r) => (r > 1.2 ? 33.4 : 16.7))).toBeLessThanOrEqual(1.2);
});

it("해상도 탓이 아니면 처음 화질로 되돌리고, 조금이라도 나아졌으면 낮춘 채 둔다", () => {
  expect(run(() => 33.4)).toBe(2);
  expect(run((r) => 20 + r * r * 8)).toBe(1);
  expect(run(() => 33.4, 1)).toBe(1);
});

it("한 번 튄 것으로는 낮추지 않는다", () => {
  const tune = createTuner(2);
  for (const ms of [40, 16, 40, 16, 50, 16]) expect(tune(ms)).toBeNull();
});
