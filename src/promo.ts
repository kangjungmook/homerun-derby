import { badge } from "./icons";
import { TIERS } from "./rank";

/** 장면의 박자 (ms). 옛 배지가 놓이고, 타구가 박혀 금이 간 채 잠깐 멈췄다가 깨지고, 그 안에서 새 배지가 나온다 */
const T = { ball: 420, hit: 640, burst: 730, wing: 960, leaf: 1080, top: 1220, land: 1480, name: 1120, leave: 3300, fly: 460 };
const OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const BACK = "cubic-bezier(0.3, 1.7, 0.5, 1)";
/** 공이 박힌 자리에서 갈라진 조각. 배지 상자의 % */
const CORE = [47, 52];
const RIM = [[0, 0], [30, 0], [58, 0], [100, 0], [100, 38], [100, 78], [72, 100], [44, 100], [16, 100], [0, 70], [0, 32]];

const el = (cls: string, html = "") => Object.assign(document.createElement("div"), { className: cls, innerHTML: html });
/** 고른 부품을 한 묶음으로 싸서 함께 움직이게 한다 */
function wrap(parts: Element[]): SVGGElement | null {
  if (!parts.length) return null;
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  parts[0].before(g);
  g.append(...parts);
  g.style.transformBox = "fill-box";
  return g;
}

/**
 * 단계가 오른 순간. 화면을 덮고 한 번 보여준 뒤 배지가 결과 화면의 제자리(home)로 들어간다. 누르면 바로 넘어간다.
 * 돌려받은 함수를 부르면 중간에 치운다
 */
export function promote(host: HTMLElement, from: number, to: number, pay: number, home: () => HTMLElement | null, on: { hit(): void; land(): void }): () => void {
  const box = el(`promo t${to}`);
  const [lights, stage, words] = [el("beams", "<i></i><i></i>"), el("stage"), el("words")];
  box.setAttribute("role", "status");
  const old = RIM.map(([x, y], i) => {
    const [u, v] = RIM[(i + 1) % RIM.length];
    const s = el(`shard t${from}`, badge(from));
    s.style.clipPath = `polygon(${CORE[0]}% ${CORE[1]}%, ${x}% ${y}%, ${u}% ${v}%)`;
    return { s, x: (x + u) / 2 - CORE[0], y: (y + v) / 2 - CORE[1], turn: i % 2 ? 1 : -1 };
  });
  const [fresh, ball, flash, ring] = [el("fresh", badge(to)), el("ball", "<i></i>"), el("flash"), el("ring")];
  const sparks = Array.from({ length: 10 + to * 4 }, (_, i) => ({ s: el("spark"), a: i * 2.399, r: 0.62 + ((i * 7) % 10) / 11 }));
  stage.append(ring, fresh, ...old.map((o) => o.s), ...sparks.map((p) => p.s), ball, flash);
  words.append(el("name", `<b></b>`), el("got", `<i class="coin"></i><span></span>`));
  words.querySelector("b")!.textContent = TIERS[to].name;
  words.querySelector("span")!.textContent = `+${pay.toLocaleString("ko")}코인`;
  if (!pay) words.lastElementChild!.remove();
  box.append(lights, stage, words);
  host.append(box);

  const go = (e: Element | null, frames: Keyframe[], delay: number, duration: number, easing = OUT) => e?.animate(frames, { delay, duration, easing, fill: "both" });
  const W = stage.clientWidth;
  go(box, [{ opacity: 0 }, { opacity: 1 }], 0, 220, "ease-out");
  go(ball, [{ opacity: 1, transform: `translate(${W * 0.55}px, ${W * 1.9}px) scale(5)` }, { opacity: 1, transform: "none" }], T.ball, T.hit - T.ball, "cubic-bezier(0.3, 0.55, 0.75, 1)");
  go(ball, [{ opacity: 1 }, { opacity: 0 }], T.burst, 60);
  go(flash, [{ opacity: 0, transform: "scale(0.3)" }, { opacity: 1, transform: "scale(1)", offset: 0.25 }, { opacity: 0, transform: "scale(1.5)" }], T.hit, 420);
  for (const { s, x, y, turn } of old) {
    // 금이 간 채 버티다가 날아간다
    go(s, [{ transform: "none" }, { transform: `translate(${x * 0.05}%, ${y * 0.05}%) rotate(${turn}deg)` }], T.hit, 50);
    s.animate([
      { opacity: 1, transform: `translate(${x * 0.05}%, ${y * 0.05}%) rotate(${turn}deg)`, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" },
      { opacity: 1, transform: `translate(${x * 2.1}%, ${y * 1.8 - 14}%) rotate3d(${y}, ${-x}, 30, ${turn * 150}deg)`, offset: 0.45, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      { opacity: 0, transform: `translate(${x * 2.7}%, ${y * 1.9 + 130}%) rotate3d(${y}, ${-x}, 40, ${turn * 330}deg)` },
    ], { delay: T.burst, duration: 900, fill: "forwards" });
  }
  go(fresh, [{ opacity: 0, filter: "brightness(4)", transform: "scale(0.55)" }, { opacity: 1, filter: "brightness(2.4)", transform: "scale(1.1)", offset: 0.35 }, { opacity: 1, filter: "brightness(1)", transform: "none" }], T.burst, 520, "ease-out");
  // 단계가 높을수록 부품이 많다. 날개, 월계수, 왕관이 차례로 붙는다
  const svg = fresh.firstElementChild!;
  svg.querySelectorAll<SVGElement>(".wing").forEach((w) => {
    const k = w.classList.contains("w2") ? 1 : w.classList.contains("w3") ? 2 : 0;
    w.style.transformBox = "fill-box";
    w.style.transformOrigin = "0% 85%";
    go(w, [{ opacity: 0, transform: "rotate(58deg) scale(0.2)" }, { opacity: 1, transform: "none" }], T.wing + (2 - k) * 70, 420, BACK);
  });
  svg.querySelectorAll<SVGElement>(".leaf").forEach((l, i) => {
    const g = wrap([l])!;
    g.style.transformOrigin = "50% 50%";
    go(g, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "none" }], T.leaf + (5 - (i % 6)) * 55, 260, BACK);
  });
  const top = wrap([...svg.querySelectorAll(".gloss ~ .gold, .gloss ~ circle.gem")]);
  go(top, [{ opacity: 0, transform: "translateY(-46px)" }, { opacity: 1, transform: "none", offset: 0.62, easing: "ease-out" }, { transform: "translateY(-3px)", offset: 0.8, easing: "ease-in" }, { opacity: 1, transform: "none" }], T.top, 420, "cubic-bezier(0.6, 0, 0.9, 0.5)");
  go(svg.querySelector(".rays"), [{ opacity: 0 }, { opacity: 1 }], T.land, 500);
  // 마지막 부품이 붙는 순간 조명탑이 켜지고 빛이 배지를 훑는다
  const land = to >= 4 ? T.land : T.wing;
  fresh.style.setProperty("--shape", to < 3 ? "polygon(16% 12%, 84% 12%, 84% 55%, 50% 96%, 16% 55%)" : "polygon(20% 21%, 80% 21%, 80% 61%, 50% 97%, 20% 61%)");
  const sweep = el("sweep", "<i></i>");
  fresh.append(sweep);
  go(sweep.firstElementChild, [{ transform: "translateX(-160%) skewX(-18deg)" }, { transform: "translateX(320%) skewX(-18deg)" }], land + 60, 620, "cubic-bezier(0.4, 0, 0.3, 1)");
  [...lights.children].forEach((b, i) => go(b, [{ opacity: 0 }, { opacity: 0.9, offset: 0.12 }, { opacity: 0.25, offset: 0.22 }, { opacity: 1 }], land + i * 90, 420, "linear"));
  go(ring, [{ opacity: 0.9, transform: "scale(0.35)" }, { opacity: 0, transform: "scale(1.5)" }], T.burst, 620);
  ring.style.opacity = "0";
  for (const { s, a, r } of sparks) {
    const [x, y] = [Math.cos(a) * r * W, Math.sin(a) * r * W * 0.85];
    s.animate([
      { opacity: 1, transform: `rotate(${a}rad) translateX(${W * 0.1}px) scaleX(1)`, easing: OUT },
      { opacity: 0, transform: `translateY(${W * 0.12}px) rotate(${Math.atan2(y, x)}rad) translateX(${Math.hypot(x, y)}px) scaleX(0.3)` },
    ], { delay: T.burst, duration: 640 + r * 260, fill: "forwards" });
  }
  go(words.querySelector("b"), [{ transform: "translateY(115%)" }, { transform: "none" }], T.name, 560);
  go(words.querySelector(".got"), [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], T.name + 260, 420);

  const timers = [setTimeout(on.hit, T.hit), setTimeout(on.land, land)];
  let done = false;
  const clear = () => { done = true; timers.forEach(clearTimeout); box.remove(); home()?.style.removeProperty("visibility"); };
  /** 배지가 결과 화면의 자리로 날아가고 나머지는 사라진다 */
  function leave() {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    const goal = home()?.getBoundingClientRect(), at = fresh.getBoundingClientRect();
    if (!goal?.width || !at.width) return clear();
    for (const o of [...old.map((x) => x.s), ...sparks.map((x) => x.s), ball, flash, ring]) o.remove();
    for (const a of fresh.getAnimations({ subtree: true })) a.finish();
    box.classList.add("bye");
    const [dx, dy] = [goal.left + goal.width / 2 - at.left - at.width / 2, goal.top + goal.height / 2 - at.top - at.height / 2];
    for (const e of [lights, words]) e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 180, fill: "forwards" });
    box.animate([{ backgroundColor: getComputedStyle(box).backgroundColor }, { backgroundColor: "transparent" }], { duration: T.fly, fill: "forwards", easing: "ease-in" });
    fresh.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${goal.width / at.width})` }], { duration: T.fly, fill: "forwards", easing: "cubic-bezier(0.6, 0, 0.2, 1)" });
    timers.push(setTimeout(clear, T.fly));
  }
  const spot = home();
  if (spot) spot.style.visibility = "hidden";
  timers.push(setTimeout(leave, T.leave));
  // 마지막 공을 치던 손가락에 곧바로 넘어가지 않게 처음 잠깐은 받지 않는다
  const since = performance.now();
  // 버튼이 아닌 곳의 click은 input.ts가 막으므로(두 번 눌러 커지는 것) 손을 떼는 순간을 받는다
  box.addEventListener("pointerup", () => { if (performance.now() - since > 500) leave(); });
  return clear;
}
