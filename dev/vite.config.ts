import { defineConfig } from "vite";
// 게임과 따로 묶는다. 게임은 개발자 계정에 이 페이지로 가는 링크만 보인다
export default defineConfig({ root: "dev", base: "/dev/", publicDir: false, build: { outDir: "../dist/dev", emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false } } });
