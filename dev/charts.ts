import { h } from "./dom";

const tip = h("div", { class: "tip", role: "status", hidden: true });
export const tipBox = () => tip;
function point(el: Element, title: string, value: string) {
  const show = () => {
    tip.replaceChildren(h("b", {}, value), h("span", {}, title));
    tip.hidden = false;
    const [r, w] = [el.getBoundingClientRect(), tip.offsetWidth];
    tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 6)}px`;
  };
  el.addEventListener("pointerenter", show);
  el.addEventListener("focus", show);
  for (const e of ["pointerleave", "blur"]) el.addEventListener(e, () => (tip.hidden = true));
}

const nice = (max: number) => {
  if (max <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((v) => v >= max)!;
};
export interface Bar { label: string; title: string; value: number | null }
/** 한 가지 값의 세로 막대. null은 아직 기록하지 않던 때라 비워 둔다 */
export function bars(name: string, data: Bar[], unit: string, [W, H]: [number, number], every: number) {
  const [L, B, T] = [38, 26, 10];
  const top = nice(Math.max(0, ...data.map((d) => d.value ?? 0)));
  const step = (W - L) / data.length;
  const y = (v: number) => T + (H - B - T) * (1 - v / top);
  const svg = h("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": name });
  for (const v of [0, top / 2, top]) svg.append(h("line", { x1: L, x2: W, y1: y(v), y2: y(v), class: v ? "grid" : "axis" }), h("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end" }, v.toLocaleString("ko")));
  data.forEach((d, i) => {
    const w = Math.min(26, step - 2), x = L + step * i + (step - w) / 2;
    if (d.value) {
      const tall = y(0) - y(d.value);
      const r = Math.min(4, w / 2, tall);
      svg.append(h("rect", { x, y: y(d.value), width: w, height: tall, rx: r, class: "bar" }));
      if (tall > r) svg.append(h("rect", { x, y: y(0) - r, width: w, height: r, class: "bar" })); // 바닥 쪽은 각지게
    }
    if (step * every > 30 && (data.length - 1 - i) % every === 0) svg.append(h("text", { x: x + w / 2, y: H - 5, "text-anchor": "middle" }, d.label));
    const said = d.value === null ? "기록하기 전" : `${d.value.toLocaleString("ko")}${unit}`;
    const hit = h("rect", { x: L + step * i, y: T, width: step, height: H - B - T, class: "hit", tabindex: 0, role: "img", "aria-label": `${d.title} ${said}` });
    point(hit, d.title, said);
    svg.append(hit);
  });
  return svg;
}

/** 이름이 붙은 가로 막대. of를 주면 그 수에 대한 비율로 그린다 */
export function rows(data: { name: string; value: number; note?: string }[], unit: string, of?: number) {
  const max = of ?? Math.max(1, ...data.map((d) => d.value));
  return h("ul", { class: "rows" }, ...data.map((d) => {
    const fill = h("i");
    fill.style.width = `${Math.min(100, (100 * d.value) / Math.max(1, max))}%`;
    return h("li", {}, h("span", {}, d.name), h("b", {}, `${d.value.toLocaleString("ko")}${unit}`, d.note ? h("small", {}, d.note) : null), h("em", {}, fill));
  }));
}
