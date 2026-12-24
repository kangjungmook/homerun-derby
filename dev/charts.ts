import { h } from "./dom";

const tip = h("div", { class: "tip", role: "status", hidden: true });
export const tipBox = () => tip;
function point(el: Element, title: string, lines: [cls: string, name: string, value: string][]) {
  const show = () => {
    tip.replaceChildren(h("span", {}, title), ...lines.map(([cls, name, value]) => h("p", {}, h("i", { class: cls }), h("b", {}, value), name)));
    tip.hidden = false;
    const [r, w] = [el.getBoundingClientRect(), tip.offsetWidth];
    tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight + 12)}px`;
  };
  el.addEventListener("pointerenter", show);
  el.addEventListener("focus", show);
  for (const e of ["pointerleave", "blur"]) el.addEventListener(e, () => (tip.hidden = true));
}

const nice = (max: number) => {
  if (max <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10, 12].map((k) => Math.round(k * p)).find((v) => v >= max && v % 4 === 0)!; // 네 칸으로 나눠도 정수가 되게
};
export interface Bar { label: string; title: string; value: number | null; ghost?: number | null; now?: boolean; none?: string; said?: string }
type Series = [name: string, unit: string];
/**
 * 세로 막대. 칸 크기에 맞춰 그리므로 글자 크기가 늘 같다. ghost를 주면 회색 막대를 옆에 함께 세운다.
 * null은 아직 기록하지 않던 때라 비워 둔다
 */
export function bars(data: Bar[], main: Series, side?: Series) {
  const box = h("div", { class: "fill", role: "group", "aria-label": main[0] });
  const paint = () => {
    const [W, H] = [box.clientWidth, box.clientHeight];
    if (W < 60 || H < 60) return;
    const [L, B, T] = [36, 28, 10];
    const top = nice(Math.max(0, ...data.flatMap((d) => [d.value ?? 0, d.ghost ?? 0])));
    const step = (W - L) / data.length, every = Math.ceil(44 / step);
    const y = (v: number) => T + (H - B - T) * (1 - v / top);
    const svg = h("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
    for (const v of [0, 1, 2, 3, 4].map((q) => (top * q) / 4)) svg.append(h("line", { x1: L, x2: W, y1: y(v), y2: y(v), class: "grid" }), h("text", { x: L - 10, y: y(v) + 4, "text-anchor": "end" }, v.toLocaleString("ko")));
    data.forEach((d, i) => {
      const gap = side ? Math.min(6, step * 0.08) : 0, w = Math.min(side ? 24 : 34, (step * 0.72 - gap) / (side ? 2 : 1)), mid = L + step * (i + 0.5);
      const pill = (v: number | null | undefined, x: number, cls: string) => { if (v) { const tall = Math.max(3, y(0) - y(v)); svg.append(h("rect", { x, y: y(0) - tall, width: w, height: tall, rx: Math.min(w, tall) / 2, class: cls })); } };
      if (side) pill(d.ghost, mid - w - gap / 2, "bar ghost");
      pill(d.value, side ? mid + gap / 2 : mid - w / 2, d.now ? "bar now" : "bar");
      if ((data.length - 1 - i) % every === 0) svg.append(h("text", { x: mid, y: H - 6, "text-anchor": "middle", class: d.now ? "on" : undefined }, d.label));
      const say = (v: number | null | undefined, unit: string) => (v === null || v === undefined ? d.none ?? "기록하기 전" : `${v.toLocaleString("ko")}${unit}`);
      const lines: [string, string, string][] = [["", main[0], d.said ?? say(d.value, main[1])]];
      if (side) lines.unshift(["ghost", side[0], say(d.ghost, side[1])]);
      const hit = h("rect", { x: L + step * i, y: T, width: step, height: H - B - T, rx: 12, class: "hit", tabindex: 0, role: "img", "aria-label": `${d.title} ${lines.map((l) => `${l[1]} ${l[2]}`).join(", ")}` });
      point(hit, d.title, lines);
      svg.prepend(hit);
    });
    box.replaceChildren(svg);
  };
  new ResizeObserver(paint).observe(box);
  return box;
}

/** 카드 안의 작은 막대. 숫자는 옆에 크게 있으므로 모양만 보인다 */
export function spark(values: number[]) {
  const top = Math.max(1, ...values), svg = h("svg", { viewBox: `0 0 ${values.length * 11 - 4} 44`, class: "spark", "aria-hidden": "true" });
  values.forEach((v, i) => { const tall = Math.max(7, (44 * v) / top); svg.append(h("rect", { x: i * 11, y: 44 - tall, width: 7, height: tall, rx: 3.5, class: i === values.length - 1 ? "now" : undefined })); });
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

/** 한쪽이 열린 겹친 고리. 열린 자리에 전체 수를 쓴다. 바깥부터 한 줄씩이고 모두 of에 대한 비율이다 */
export function rings(data: [string, number, Node][], of: number, unit: string, what: string) {
  const svg = h("svg", { viewBox: "0 0 200 200", "aria-hidden": "true", class: "rings" });
  data.forEach(([, v], i) => {
    const r = 93 - i * 21, full = 1.5 * Math.PI * r, part = of ? Math.min(1, v / of) : 0;
    const ring = (len: number, cls: string) => svg.append(h("circle", { r, class: cls, transform: "translate(100 100) rotate(-90) scale(1 -1)", "stroke-dasharray": `${len} 999` }));
    ring(full, "track");
    if (part) ring(full * part, `ring r${i}`);
  });
  return h("div", { class: "ringbox" }, h("div", { class: "dial" }, svg, h("p", {}, h("strong", {}, of.toLocaleString("ko"), h("small", {}, unit)), h("span", { class: "note" }, what))),
    h("ul", {}, ...data.map(([name, v, mark], i) => h("li", {}, h("span", { class: `mark r${i}` }, mark), h("span", {}, name), h("b", {}, `${v.toLocaleString("ko")}${unit}`), h("small", { class: "pill" }, of ? `${Math.round((100 * v) / of)}%` : "-")))));
}

/** 나눠 가진 고리. 가운데에 가장 큰 것의 몫을 쓴다 */
export function donut(data: { name: string; value: number }[], unit: string) {
  const sum = data.reduce((t, d) => t + d.value, 0), svg = h("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }), round = 2 * Math.PI * 41;
  let at = 0;
  data.forEach((d, i) => {
    const part = d.value / Math.max(1, sum), gap = data.length > 1 ? 2.5 : 0;
    svg.append(h("circle", { cx: 50, cy: 50, r: 41, class: `s${i}`, transform: `rotate(${at * 360 - 90} 50 50)`, "stroke-dasharray": `${Math.max(0.5, round * part - gap)} 999` }));
    at += part;
  });
  const share = (v: number) => `${Math.round((100 * v) / Math.max(1, sum))}%`;
  return h("div", { class: "donut" }, h("div", {}, svg, h("b", {}, data.length ? share(data[0].value) : "-")),
    h("ul", {}, ...data.map((d, i) => h("li", {}, h("i", { class: `b${i}` }), h("span", {}, d.name), h("b", {}, `${d.value.toLocaleString("ko")}${unit}`), h("small", { class: "note" }, share(d.value))))));
}

/** 크기로 견주는 동그라미. 큰 것부터 서로 닿게 가운데로 모은다. 넓이가 값에 비례한다 */
export function bubbles(data: { name: string; value: number }[], unit: string) {
  const put: { x: number; y: number; r: number }[] = [];
  for (const { value } of data) {
    const r = Math.sqrt(value), free = (x: number, y: number) => put.every((p) => Math.hypot(p.x - x, p.y - y) > p.r + r - 0.001);
    let best = { x: 0, y: 0, r }, near = put.length ? Infinity : 0;
    for (const p of put) for (let a = 0; a < 72 && put.length; a++) {
      const x = p.x + (p.r + r) * Math.cos((a * Math.PI) / 36), y = p.y + (p.r + r) * Math.sin((a * Math.PI) / 36);
      const far = Math.max(...put.map((q) => Math.hypot(q.x - x, q.y - y) + q.r));
      if (far < near && free(x, y)) [best, near] = [{ x, y, r }, far];
    }
    put.push(best);
  }
  const edge = (f: (p: (typeof put)[0]) => number) => Math.max(0, ...put.map(f));
  const [l, t] = [edge((p) => p.r - p.x), edge((p) => p.r - p.y)], [w, d] = [l + edge((p) => p.x + p.r), t + edge((p) => p.y + p.r)];
  const k = 200 / Math.max(w, d, 0.001);
  const svg = h("svg", { viewBox: `0 0 ${w * k} ${d * k}`, class: "bubbles", role: "group", "aria-label": "모드마다 한 게임" });
  put.forEach((p, i) => {
    const r = p.r * k, [x, y] = [(p.x + l) * k, (p.y + t) * k], said = `${data[i].value.toLocaleString("ko")}${unit}`;
    const c = h("circle", { cx: x, cy: y, r: Math.max(1, r - 1.5), class: `b${i}`, tabindex: 0, role: "img", "aria-label": `${data[i].name} ${said}` });
    point(c, data[i].name, [[`b${i}`, "게임", said]]);
    svg.append(c);
    if (r < 16) return;
    const size = Math.min(34, r * 0.62), text = h("text", { x, y: y + size * 0.35, "text-anchor": "middle", class: `t${i}` }, data[i].value.toLocaleString("ko"));
    text.style.fontSize = `${size}px`;
    svg.append(text);
  });
  return svg;
}
