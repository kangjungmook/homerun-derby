import { describe, expect, it } from "vitest";
import { parseEntry } from "../src/entry-event";

const entry = { method: "guest", device: "mobile", browser: "safari", platform: "ios", version: "0.1.0", language: "KO" };

describe("게임 입장 통계", () => {
  it("허용된 값을 정규화하고 추가 필드는 제외한다", () => {
    expect(parseEntry({ ...entry, token: "ignored" })).toEqual({ ...entry, language: "ko" });
    expect(parseEntry({ ...entry, method: "google" })?.method).toBe("google");
  });
  it("알 수 없는 방식과 잘못된 형식은 저장하지 않는다", () => {
    for (const value of [null, {}, { ...entry, method: "unknown" }, { ...entry, version: "x" },
      { ...entry, language: "too-long" }, { ...entry, device: "unknown" }]) {
      expect(parseEntry(value)).toBeNull();
    }
  });
});
