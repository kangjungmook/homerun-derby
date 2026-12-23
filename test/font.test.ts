/// <reference types="vite/client" />
import { expect, test } from "vitest";
import glyphs from "../src/assets/call-glyphs.txt?raw";

test("화면에 나오는 모든 한글이 제목 글꼴에 들어 있다", () => {
  const has = new Set(glyphs);
  const files = import.meta.glob<string>("../src/**/*.ts", { query: "?raw", import: "default", eager: true });
  const code = Object.values(files).join("\n").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  const used = [...new Set(code.match(/[가-힣]/g))];
  expect(used.length).toBeGreaterThan(200);
  expect(used.filter((c) => !has.has(c)).join("")).toBe("");
});
