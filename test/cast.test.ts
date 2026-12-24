import { expect, it } from "vitest";
import { after, before, flying } from "../src/cast";

const S = { n: 4, homers: 2, streak: 0, dry: 1, left: 5 };
it("공이 오기 전에는 할 말이 있을 때만 말한다", () => {
  expect(before(S)).toBeNull();
  expect(before({ ...S, left: 1 })).toContain("마지막");
  expect(before({ ...S, streak: 3, dry: 0 })).not.toBeNull();
});
it("날아가는 동안에는 결과를 미리 말하지 않는다", () => {
  for (let n = 0; n < 8; n++) expect(flying(n)).not.toMatch(/홈런|넘|잡|아깝/);
});
it("결과에 맞는 말을 한다", () => {
  const hr = { outcome: "homerun" as const, distance: 120 };
  expect(after(hr, { ...S, streak: 4 })).toContain("4개");
  expect(after(hr, { ...S, streak: 1, homers: 1 })).toContain("첫 홈런");
  expect(after(hr, S, true)).not.toContain("첫");
  expect(after({ outcome: "fly", distance: 112 }, S)).not.toBeNull();
  expect(after({ outcome: "fly", distance: 60 }, S)).toBeNull();
  expect(after({ outcome: "foul", distance: 120 }, S)).toBeNull();
});
