import { afterEach, expect, it, vi } from "vitest";
import { PLAIN } from "../src/site";
import { closed, freshSite, site } from "../src/site-live";
import { load, save } from "../src/store";

afterEach(() => vi.unstubAllGlobals());
const say = (body: unknown) => {
  const f = vi.fn(async (_url: string, _o: { body: string }) => new Response(JSON.stringify(body)));
  vi.stubGlobal("fetch", f);
  return f;
};
it("점검 중에는 서버가 개발자 계정이라고 한 폰만 들어간다", async () => {
  const doc = { ...PLAIN, closed: { on: true, text: "", until: null } };
  save("token", "t");
  const f = say({ rev: 1, doc });
  expect(await freshSite(true)).toBe(true);
  expect(closed()).toBe(true);
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ do: "site", token: "t" });
  say({ rev: 1, doc, staff: "yes" });
  await freshSite(true);
  expect(closed()).toBe(true); // true가 아니면 믿지 않는다
  say({ rev: 1, doc, staff: true });
  expect(await freshSite(true)).toBe(true); // 점검은 그대로여도 들어갈 수 있게 된 것을 알린다
  expect([site().closed.on, closed()]).toEqual([true, false]);
  expect(JSON.stringify(load("site", null))).not.toContain("staff");
  say({ rev: 1, doc, staff: false });
  await freshSite(true);
  expect(closed()).toBe(true);
  say({ rev: 2, doc: PLAIN });
  await freshSite(true);
  expect(closed()).toBe(false);
});
