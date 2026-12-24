// 구단 로고: 모양, 문양, 색 두 개. 유니폼에 꿰맨 패치처럼 테두리와 실밥이 있다. 번호만 받아 그리므로 남이 적은 값이 그림에 섞이지 않는다
import { COLORS, MARKS, SHAPES } from "./crest-list";

const SHAPE: Record<(typeof SHAPES)[number], string> = {
  shield: "M12 12Q31 13 50 5Q69 13 88 12V50Q88 80 50 96Q12 80 12 50z", round: "M50 5a45 45 0 1 1 0 90a45 45 0 1 1 0-90z", plate: "M9 9H91V56L50 95L9 56z",
  hex: "M50 3L90.700 26.500V73.500L50 97L9.300 73.500V26.500z", dia: "M50 3L97 50L50 97L3 50z",
};
const star = `M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, d = i % 2 ? 14.3 : 31; return `${(50 + Math.sin(a) * d).toFixed(1)} ${(52 - Math.cos(a) * d).toFixed(1)}`; }).join("L")}z`;
const bat = (d: number) => `<path transform="rotate(${d} 50 50)" d="M47.600 76h4.800q1.200-1.500 0-3l-.6-14 3.500-24c.8-8-1.500-12-5.300-12s-6.100 4-5.300 12l3.500 24-.6 14q-1.200 1.500 0 3z" />`;
const MARK: Record<(typeof MARKS)[number], string> = {
  bolt: `<path d="M58 19L30 54H47L40 82L71 44H53z" />`,
  flame: `<path d="M53 18C56 32 72 39 72 59A22 23 0 0 1 28 59C28 48 35 43 37 33C43 37 45 42 45 47C52 40 54 30 53 18z" /><path class="cut" d="M51 50C52 57 60 60 60 68A10 10.500 0 0 1 40 68C40 60 48 58 51 50z" />`,
  bats: `<g transform="translate(50 52) scale(1.32) translate(-50 -52)">${bat(42) + bat(-42)}</g><circle cx="50" cy="25" r="8" />`,
  claw: [[-17, 6], [0, 0], [17, -6]].map(([x, y]) => `<path transform="translate(${x} ${y})" d="M58 20Q60 52 41 79Q42 48 58 20z" />`).join(""),
  crown: `<path d="M27 63L22 33L38 45L50 25L62 45L78 33L73 63z" /><path d="M27 67H73V74H27z" />`,
  bull: `<path d="M20 26C20 41 29 45 38 43H62C71 45 80 41 80 26C89 44 82 57 67 57L61 73Q50 83 39 73L33 57C18 57 11 44 20 26z" /><path class="cut" d="M40 54l7 4-6 2.500zM60 54l-7 4 6 2.500z" />`,
  star: `<path d="${star}" />`,
  peak: `<path d="M17 73L42 28L54 49L61 39L83 73z" /><path class="cut" d="M42 28L52 45.500L46 51L41 45L34 50L32.500 45z" />`,
  wave: `<path d="M19 66C24 36 50 22 72 36C59 36 55 45 62 51C69 56 78 53 82 47C82 66 68 75 50 75C36 75 25 72 19 66z" />`,
};
export interface Look { shape: number; mark: number; color: number }
export const shapeArt = (i: number) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${SHAPE[SHAPES[i]]}" /></svg>`;
export const markArt = (i: number) => `<svg viewBox="12 12 76 76" aria-hidden="true">${MARK[MARKS[i]]}</svg>`;
export const hue = (i: number) => (COLORS[i] ?? COLORS[0]).map((c) => `oklch(${c})`) as [string, string];
let n = 0;
export function crest(l: Look): string {
  const s = SHAPES[l.shape] ?? SHAPES[0], d = SHAPE[s], m = MARK[MARKS[l.mark] ?? MARKS[0]], [a, b] = hue(l.color), id = `cr${n++}`;
  return `<svg class="crest" viewBox="0 0 100 100" style="--ca:${a};--cb:${b}" aria-hidden="true"><defs><linearGradient id="${id}" x2=".4" y2="1"><stop stop-color="#fff" stop-opacity=".2" /><stop offset=".5" stop-color="#fff" stop-opacity="0" /><stop offset="1" stop-color="#000" stop-opacity=".28" /></linearGradient></defs><path class="rim" d="${d}" /><g transform="translate(50 50) scale(.86) translate(-50 -50)"><path class="base" d="${d}" /><path fill="url(#${id})" d="${d}" /></g><path class="stitch" transform="translate(50 50) scale(.785) translate(-50 -50)" d="${d}" /><g transform="translate(50 50) scale(${s === "dia" ? 0.6 : 0.74}) translate(-50 -50)"><g class="under">${m}</g><g class="mark">${m}</g></g></svg>`;
}
