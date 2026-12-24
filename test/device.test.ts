import { expect, test } from "vitest";
import { askOf, half, halfOf, newKey, sign, signed, type Ask } from "../supabase/functions/derby-admin/device";

const now = 1_800_000_000_000;
const ask: Ask = { device: "11111111-2222-3333-4444-555555555555", at: now, act: "see", days: 1 };

test("자동 로그인 열쇠는 꺼낼 수 없다", async () => {
  const k = await newKey();
  expect(k.privateKey.extractable).toBe(false);
  await expect(crypto.subtle.exportKey("jwk", k.privateKey)).rejects.toThrow();
  expect(Object.keys(await half(k))).toEqual(["x", "y"]);
});

test("이 기기의 열쇠로 서명한 그대로의 요청만 받는다", async () => {
  const [mine, other] = await Promise.all([newKey(), newKey()]);
  const pub = halfOf(await half(mine))!, sig = await sign(mine.privateKey, ask);
  expect(await signed(ask, pub, sig)).toBe(true);
  for (const bad of [{ ...ask, at: now + 1 }, { ...ask, days: 90 }, { ...ask, act: "out" as const }, { ...ask, device: ask.device.replace("1", "2") }]) expect(await signed(bad, pub, sig)).toBe(false);
  const set: Ask = { ...ask, act: "set", text: '{"rev":1}' }, sent = await sign(mine.privateKey, set);
  expect(await signed(set, pub, sent)).toBe(true);
  for (const bad of [{ ...set, text: '{"rev":2}' }, { ...set, act: "hide" as const }, { ...set, text: undefined }, { ...ask, text: "" }]) expect(await signed(bad, pub, sent)).toBe(false);
  expect(await signed({ ...ask, text: "x" }, pub, sig)).toBe(false);
  expect(await signed(ask, halfOf(await half(other))!, sig)).toBe(false);
  for (const bad of ["", null, undefined, 1, sig.slice(1), "A".repeat(86), "!".repeat(86)]) expect(await signed(ask, pub, bad)).toBe(false);
});

test("오래됐거나 모양이 다른 요청은 보지도 않는다", () => {
  expect(askOf({ ...ask, sig: "x" }, now)).toEqual(ask);
  for (const at of [now - 130_000, now + 130_000, NaN, "1", null]) expect(askOf({ ...ask, at }, now)).toBeNull();
  for (const device of ["", "x", `${ask.device}'`, 1, null]) expect(askOf({ ...ask, device }, now)).toBeNull();
  expect(askOf({ ...ask, act: "judge", text: "{}" }, now)).toEqual({ ...ask, act: "judge", text: "{}" });
  expect(askOf({ ...ask, act: "judge" }, now)).toBeNull();
  expect(askOf({ ...ask, act: "live", text: "x" }, now)).toEqual({ ...ask, act: "live" });
  expect(askOf({ ...ask, act: "drop" }, now)).toBeNull();
  for (const text of [undefined, 1, {}, null]) expect(askOf({ ...ask, act: "set", text }, now)).toBeNull();
  expect(askOf({ ...ask, text: "x" }, now)).toEqual(ask); // 보기만 하는 요청에 붙은 내용은 버린다
  for (const key of [null, {}, { x: "a", y: "b" }, { x: "A".repeat(43), y: 1 }, { x: "A".repeat(44), y: "A".repeat(43) }]) expect(halfOf(key)).toBeNull();
});
