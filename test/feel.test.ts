import { expect, test } from "vitest";
import { createShake, feelOf, gradeOf, LONGEST } from "../src/feel";

test("세게 맞을수록 크게, 멈춤은 0.15초를 넘지 않는다", () => {
  const [s, m, l] = [gradeOf(false, false), gradeOf(true, false), gradeOf(true, true)].map((g) => feelOf(g));
  for (const k of ["stop", "hit", "leave", "punch", "spark", "buzz"] as const) expect(s[k] < m[k] && m[k] < l[k], k).toBe(true);
  expect(feelOf("large", true).stop).toBe(LONGEST);
  expect(feelOf("small", true)).toEqual(feelOf("small"));
});
test("흔들림은 겹쳐도 한도를 지키고, 0.4초 안에 제자리로 돌아온다", () => {
  const s = createShake();
  expect(s.tick(0.016)).toBeNull();
  s.add(0.95); s.tick(0.03); s.add(0.95);
  let far = 0, n = 0;
  for (let a = s.tick(1 / 60); a; a = s.tick(1 / 60)) { far = Math.max(far, ...a.map(Math.abs)); n++; }
  expect(far).toBeGreaterThan(0.008);
  expect(far).toBeLessThan(0.023);
  expect(n / 60).toBeLessThan(0.4);
  expect(s.tick(0.016)).toBeNull();
});
