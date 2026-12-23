type Child = Node | string | number | null | undefined | false;
type Props = Record<string, string | number | boolean | ((e: never) => void) | undefined>;
const SVG = "http://www.w3.org/2000/svg";
const SHAPES = new Set(["svg", "rect", "line", "text", "path", "circle"]);

/**
 * 화면은 모두 이 함수로 만든다. 글자는 글자로만 들어가고 HTML로 읽히지 않는다.
 * 속성은 여기 적힌 것만 받는다. on으로 시작하는 속성은 함수일 때만 이벤트로 잇는다
 */
export function h(tag: string, props: Props = {}, ...kids: Child[]): HTMLElement {
  const el = SHAPES.has(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (typeof v === "function") el.addEventListener(k.replace(/^on/, ""), v as EventListener);
    else if (/^(on|src|href|style|formaction)/i.test(k)) throw new Error(`막아 둔 속성: ${k}`);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...kids.filter((c) => c !== null && c !== undefined && c !== false).map((c) => (c instanceof Node ? c : String(c))));
  return el as HTMLElement;
}
