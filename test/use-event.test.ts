import { expect, test } from "vitest";
import { SHOP } from "../src/bats";
import { CHEERS, FITS } from "../src/closet";
import { CONFIG } from "../src/config";
import { QUESTS } from "../src/quest";
import { parseUses, USES } from "../src/use-event";

test("서버가 아는 이름이 게임에 있는 것과 같다. 새로 더하면 derby-use 서버도 다시 배포한다", () => {
  const same = (a: string[], b: string[]) => expect([...a].sort()).toEqual([...b].sort());
  same(USES.pitch, Object.keys({ ...CONFIG.pitch.types, ...CONFIG.extra }));
  same(USES.bat, Object.keys(SHOP));
  same(USES.fit, FITS.map((_, i) => String(i)));
  same(USES.cheer, Object.keys(CHEERS));
  same(USES.quest, QUESTS.map((q) => q.id));
});

test("쓴 개수는 아는 것만 받는다", () => {
  const ok = { kind: "pitch", item: "knuckle", n: 3 };
  expect(parseUses([{ ...ok, who: "x" }])).toEqual([ok]);
  for (const bad of [{ kind: "x" }, { kind: "toString" }, { kind: ["pitch"] }, { item: "<b>" }, { item: "__proto__" }, { item: 1 }, { n: 0 }, { n: 101 }, { n: 1.5 }, { n: "3" }, { kind: "quest" }]) expect(parseUses([{ ...ok, ...bad }])).toBeNull();
  for (const bad of [null, {}, [], [null], [ok, ok], Array(21).fill(ok)]) expect(parseUses(bad)).toBeNull();
});
