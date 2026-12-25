import { describe, expect, it } from "vitest";
import { clampCrop } from "../src/photo";

describe("사진을 공에 맞추기", () => {
  it("아무리 밀거나 키워도 사진 밖을 자르지 않는다", () => {
    for (const [w, h] of [[900, 600], [600, 900], [500, 500]])
      for (const c of [{ x: -9, y: 9, zoom: 0 }, { x: 0.1, y: 0.95, zoom: 2 }, { x: 0.5, y: 0.5, zoom: 99 }]) {
        const k = clampCrop(c, w, h), half = Math.min(w, h) / k.zoom / 2;
        expect(k.x * w - half).toBeGreaterThanOrEqual(-1e-6);
        expect(k.x * w + half).toBeLessThanOrEqual(w + 1e-6);
        expect(k.y * h - half).toBeGreaterThanOrEqual(-1e-6);
        expect(k.y * h + half).toBeLessThanOrEqual(h + 1e-6);
      }
  });
});
