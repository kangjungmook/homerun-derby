import { expect, test } from "vitest";
import { isKey, isRoom, lockRoom, newRoom, roomsIn } from "../src/net";

const id = "abcdefghjk";
const room = { id, name: "번개타자", mode: "derby", lock: false, busy: false, power: false };

test("방 목록은 모양이 맞는 방만 받는다", () => {
  expect(roomsIn({ a: [{ ...room, presence_ref: "x" }] })).toEqual([room]);
  for (const bad of [null, "x", {}, { ...room, id: "../x" }, { ...room, id: 3 }, { ...room, mode: "<b>" }]) expect(roomsIn({ a: [bad] })).toEqual([]);
  expect([["derby", true], ["real", true], ["derby", 1]].map(([mode, power]) => roomsIn({ a: [{ ...room, mode, power }] })[0].power)).toEqual([true, false, false]);
  // 욕설이나 태그가 든 이름은 보이지 않는다
  for (const name of ["<img src=x>", "씨발", "", 7]) expect(roomsIn({ a: [{ ...room, name }] })[0].name).toBe("손님");
});

test("들어갈 수 있는 방이 먼저 나오고, 아무리 많아도 60개까지만 보인다", () => {
  expect(roomsIn({ a: [{ ...room, busy: true }], b: [{ ...room, id: "kkkkkkkkkk" }] }).map((r) => r.busy)).toEqual([false, true]);
  expect(roomsIn({ a: Array.from({ length: 500 }, () => ({ ...room, id: newRoom() })) })).toHaveLength(60);
});

test("비밀번호가 맞아야 같은 방 번호가 나오고, 목록의 번호로는 알 수 없다", async () => {
  const code = await lockRoom(id, "1234");
  expect(isRoom(code)).toBe(true);
  expect(code).not.toBe(id);
  expect(await lockRoom(id, "1234")).toBe(code);
  expect(await lockRoom(id, "1235")).not.toBe(code);
  expect(["1234", "123", "12a4", "12345"].map(isKey)).toEqual([true, false, false, false]);
});
