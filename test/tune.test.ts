import { expect, it } from "vitest";
import { createTuner } from "../src/tune";

/** 해상도 r에서 한 장에 걸리는 시간이 ms(r)인 폰에서 30번 잰다. 마지막 해상도와 낮아져 있던 횟수를 돌려준다 */
function run(ms: (r: number) => number, tick?: number) {
  const tune = createTuner(2.5, 1.5, tick);
  let [r, low] = [2.5, 0];
  for (let i = 0; i < 30; i++) {
    r = tune(ms(r)) ?? r;
    if (r < 2.5) low++;
  }
  return [r, low];
}
const vsync = (work: number) => Math.ceil(work / 16.7) * 16.7;

it("빠른 폰의 화질은 건드리지 않는다", () => expect(run(() => 16.7)).toEqual([2.5, 0]));

it("저전력 모드로 30fps에 묶인 폰의 화질은 건드리지 않는다", () => expect(run(() => 33.4, 33.3)).toEqual([2.5, 0]));

it("도중에 저전력 모드가 켜져도 한 번 재 보고 바로 되돌린다", () => expect(run(() => 33.4)).toEqual([2.5, 1]));

it("해상도 때문에 느린 폰만 필요한 만큼 낮춘다", () => {
  expect(run((r) => vsync(3 + r * r * 3))[0]).toBe(2);
  expect(run((r) => vsync(3 + r * r * 5))[0]).toBe(1.5);
});

it("잠깐 튄 것으로는 낮추지 않는다", () => {
  const tune = createTuner(2, 1.5);
  for (const ms of [40, 40, 16, 40, 16, 50, 40, 16]) expect(tune(ms)).toBeNull();
});
