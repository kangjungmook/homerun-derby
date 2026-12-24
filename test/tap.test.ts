import { afterEach, expect, it, vi } from "vitest";
import { blockZoom } from "../src/input";

afterEach(() => vi.unstubAllGlobals());

/** 손가락으로 tag를 한 번 두드렸을 때 터치를 막는지. 막으면 폰에서 클릭이 생기지 않는다 */
function blocked(tag: string) {
  const on: Record<string, (e: unknown) => void> = {};
  const add = (t: string, f: (e: unknown) => void) => { on[t] = f; };
  vi.stubGlobal("document", { addEventListener: add });
  vi.stubGlobal("addEventListener", add);
  blockZoom();
  const at = { clientX: 5, clientY: 5 }, stop = vi.fn();
  const target = { closest: (s: string) => (s.split(", ").includes(tag) ? target : null), matches: () => false, click: vi.fn() };
  on.touchstart({ touches: [at] });
  on.touchend({ target, changedTouches: [at], timeStamp: 1000, cancelable: true, preventDefault: stop });
  return stop.mock.calls.length > 0;
}
it("확대를 막아도 링크와 버튼은 손가락으로 눌린다", () => {
  for (const tag of ["a", "button", "label", ".google"]) expect(blocked(tag), tag).toBe(false);
  expect(blocked("canvas")).toBe(true);
});
