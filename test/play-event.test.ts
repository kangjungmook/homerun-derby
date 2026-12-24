/// <reference types="vite/client" />
import { expect, test } from "vitest";
import headers from "../public/_headers?raw";
import { isId, newId, parsePlay } from "../src/play-event";

const play = { id: "0123456789abcdef0123456789abcdef", mode: "rush", level: "normal", done: true, homers: 3, best: 121.5, won: null };

test("경기 통계는 아는 값만 받는다", () => {
  expect(parsePlay({ ...play, token: "x" })).toEqual({ ...play, ab: null, hits: null, way: null });
  for (const bad of [{ id: "x" }, { mode: "<b>" }, { level: "" }, { done: 1 }, { homers: -1 }, { homers: 1.5 }, { homers: 1000 }, { best: 301 }, { best: NaN }, { won: "yes" }])
    expect(parsePlay({ ...play, ...bad })).toBeNull();
  for (const bad of [null, "x", [], {}]) expect(parsePlay(bad)).toBeNull();
  expect(isId(newId())).toBe(true);
});

test("개발자 페이지의 보안 정책이 느슨해지지 않는다", () => {
  const dev = headers.slice(headers.indexOf("/dev/*"));
  for (const need of ["default-src 'none'", "script-src 'self' https://accounts.google.com/gsi/client;", "require-trusted-types-for 'script'", "frame-ancestors 'none'", "no-store"]) expect(dev).toContain(need);
  expect(dev).not.toMatch(/unsafe-|data:|\*(?!\n|\r)/);
  const files = import.meta.glob<string>("../dev/*.ts", { query: "?raw", import: "default", eager: true });
  expect(Object.values(files).join("\n")).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|localStorage|sessionStorage/);
});

test("치는 법은 두 가지만 받고, 없는 옛 버전도 받는다", () => {
  expect(parsePlay(play)?.way).toBeNull();
  expect(parsePlay({ ...play, way: "aim" })?.way).toBe("aim");
  expect(parsePlay({ ...play, way: "x" })).toBeNull();
});
