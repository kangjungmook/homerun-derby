import { expect, it } from "vitest";
import { nextLevel } from "../src/config";

it("잘 치면 한 단계 위를, 거의 못 치면 한 단계 아래를 권한다", () => {
  expect([0, 4, 5].map((n) => nextLevel("easy", n))).toEqual([null, null, "normal"]);
  expect([1, 2, 4, 5].map((n) => nextLevel("normal", n))).toEqual(["easy", null, null, "hard"]);
  expect([1, 2, 10].map((n) => nextLevel("hard", n))).toEqual(["normal", null, null]);
});
