import { h } from "./dom";

export type Kids = Parameters<typeof h>[2][];
/** 그림 주소는 이 코드에 묶인 파일만 쓴다. 서버 응답으로는 정할 수 없다 */
export const picture = (src: string, cls: string) => { const i = h("img", { class: cls, alt: "" }) as HTMLImageElement; i.src = src; return i; };
export const ICON = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  people: "M16 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M22 20v-1.5a4 4 0 0 0-3-3.9M16 3.7a3.5 3.5 0 0 1 0 6.7",
  play: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M10 8.5l5.5 3.5-5.5 3.5z",
  chart: "M5 20v-9M12 20V4M19 20v-6",
  enter: "M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l4-4-4-4M14 12H3",
  plus: "M15 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20M8.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M22 11h-6",
  refresh: "M20 11.5a8 8 0 1 0-2 5.8M20 5v6.5h-6.5",
  out: "M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M16 16l4-4-4-4M20 12H9",
  open: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5", flag: "M5 21V4M5 4h13l-3 4.5L18 13H5", ball: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M6 5.500a9 9 0 0 1 0 13M18 5.500a9 9 0 0 0 0 13",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5.2l3.400 2",
  tune: "M4 7h9M19 7h1M4 17h1M11 17h9M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5",
  up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", bin: "M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13", add: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18", left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7", find: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
};
export const icon = (k: keyof typeof ICON) => h("svg", { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true" }, h("path", { d: ICON[k] }));
export const button = (cls: string, act: () => void, ...kids: Kids) => h("button", { type: "button", class: cls, onclick: act }, ...kids);
export const card = (cls: string, title: string, note: string, ...body: Kids) => h("section", { class: `card ${cls}` }, h("header", {}, h("h2", {}, title), note ? h("p", { class: "note" }, note) : null), ...body);
export const table = (label: string, head: string[], body: (string | number)[][]) => h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": label },
  h("table", {}, h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col" }, t)))), h("tbody", {}, ...body.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, c)))))));
/** 초까지 적는다. 1시간 5분 9초 */
export const hms = (s: number) => {
  const [hh, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), Math.floor(s % 60)];
  return [hh ? `${hh.toLocaleString("ko")}시간` : "", hh || m ? `${m}분` : "", `${sec}초`].filter(Boolean).join(" ");
};

/** 새 창으로 게임을 여는 링크. 점검 중이어도 로그인해서 들어간다. 갈 곳이 늘 같아 주소는 밖에서 받지 않는다 */
export function toGame(cls: string, ...kids: Kids) {
  const a = h("a", { class: cls, target: "_blank", rel: "noopener", title: "게임 열기" }, ...kids) as HTMLAnchorElement;
  a.href = "/?login";
  return a;
}
