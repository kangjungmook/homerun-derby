import { expect, it } from "vitest";
import pkg from "../package.json?raw";
import { NOTES, unseen, VERSION } from "../src/notes";

it("맨 위 업데이트 내용이 지금 버전이고, 새것부터 차례로 적혀 있다", () => {
  expect(VERSION).toBe(JSON.parse(pkg).version);
  const order = NOTES.map((n) => n.v.split(".").reduce((a, x) => a * 1000 + Number(x), 0));
  expect(order).toEqual([...new Set(order)].sort((a, b) => b - a));
  for (const n of NOTES) expect(n.items.length).toBeGreaterThan(0);
});

it("마지막으로 본 뒤에 나온 업데이트만 새 소식으로 센다", () => {
  expect(unseen(VERSION)).toEqual([]);
  expect(unseen(NOTES[2].v)).toEqual([NOTES[0].v, NOTES[1].v]);
  expect(unseen("")).toEqual([VERSION]);
});
