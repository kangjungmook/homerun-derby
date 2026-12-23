import { defineConfig } from "vite";
// 게임과 따로 묶는다. 게임 파일은 이 페이지가 있는지도 모른다
export default defineConfig({ root: "dev", base: "/dev/", publicDir: false, build: { outDir: "../dist/dev", emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false } } });
