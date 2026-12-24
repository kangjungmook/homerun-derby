/// <reference types="vite/client" />
import { expect, test } from "vitest";
import { NOTES } from "../src/notes";
import glyphs from "../src/assets/call-glyphs.txt?raw";

test("화면에 나오는 모든 한글이 제목 글꼴에 들어 있다", () => {
  const has = new Set(glyphs);
  const files = import.meta.glob<string>(["../src/**/*.ts", "!../src/notes.ts"], { query: "?raw", import: "default", eager: true });
  // 업데이트 내용은 제목만 제목 글꼴로 쓴다
  const code = [...Object.values(files), ...NOTES.map((n) => n.title)].join("\n").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  const used = [...new Set(code.match(/[가-힣]/g))];
  expect(used.length).toBeGreaterThan(200);
  expect(used.filter((c) => !has.has(c)).join("")).toBe("");
});
