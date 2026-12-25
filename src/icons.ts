const line = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
export const ICON = {
  settings: line("M10.10 5.16L10.35 2.14L13.65 2.14L13.90 5.16L15.50 5.82L17.81 3.86L20.14 6.19L18.18 8.50L18.84 10.10L21.86 10.35L21.86 13.65L18.84 13.90L18.18 15.50L20.14 17.81L17.81 20.14L15.50 18.18L13.90 18.84L13.65 21.86L10.35 21.86L10.10 18.84L8.50 18.18L6.19 20.14L3.86 17.81L5.82 15.50L5.16 13.90L2.14 13.65L2.14 10.35L5.16 10.10L5.82 8.50L3.86 6.19L6.19 3.86L8.50 5.82ZM12 8.9a3.1 3.1 0 1 0 0 6.2a3.1 3.1 0 1 0 0-6.2Z"),
  bell: line("M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500q2 1.500 4 0M12 3v2"),
  cup: line("M6 8h12l-1.300 12.500H7.300zM5 8l1-3.500h12L19 8zM6.700 13h10.600"),
  insta: line("M8 3.500h8a4.500 4.500 0 0 1 4.500 4.500v8a4.500 4.500 0 0 1-4.500 4.500H8A4.500 4.500 0 0 1 3.500 16V8A4.500 4.500 0 0 1 8 3.500zM8.200 12a3.800 3.800 0 1 0 7.600 0a3.800 3.800 0 1 0-7.600 0M16.900 7.100h.01"),
  camera: line("M4 8h3l2-3h6l2 3h3v11H4zM12 16.500a3.500 3.500 0 1 0 0-7a3.500 3.500 0 0 0 0 7"),
  back: line("M15 5l-7 7 7 7"),
  again: line("M19 12a7 7 0 1 1-2.200-5.100L19.500 9.500M19.500 4.500v5h-5"),
  lock: line("M8 11V8a4 4 0 0 1 8 0v3M6 11h12v9H6z"),
  close: line("M6 6l12 12M18 6L6 18"),
  check: line("M5 13l5 5 9-11"),
};

/** 하단바의 채운 그림. 색은 둘이고 style.css의 .tab이 정한다 (b는 옅은 쪽, c는 파낸 자리) */
const solid = (inner: string) => `<svg class="tab" viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
const man = (x: number, y: number, k: number, cls = "") =>
  `<g class="${cls}" transform="translate(${x} ${y}) scale(${k})"><path d="M-9 14.500C-9 7.500-5.500 4.500 0 4.500S9 7.500 9 14.500q0 1.500-1.500 1.500h-15Q-9 16-9 14.500z" /><path d="M-5.500-3.500a5.500 5.500 0 0 1 11 0h3q1.200 0 1.200 1.200T8.500-1H5.300A5.500 5.500 0 0 1-5.500-2.500z" /></g>`;
export const TAB = {
  /** 홈플레이트 */
  home: solid(`<path d="M7 4h18q3 0 3 3v10.500q0 1.500-1 2.500l-9 8.300q-2 1.700-4 0L5 20q-1-1-1-2.500V7q0-3 3-3z" /><path class="c" d="M9 9h14v8l-7 6.500L9 17z" /><path class="b" d="M12 12h8v4l-4 3.700-4-3.700z" />`),
  rank: solid(`<path class="b" d="M9 6H4.500Q3 6 3 7.500c0 4.500 2.500 7.500 7 8v-3C7.500 12 6.300 10.700 6 9h3zM23 6h4.500Q29 6 29 7.500c0 4.500-2.500 7.500-7 8v-3c2.500-.5 3.700-1.800 4-3.500h-3z" /><path d="M8.500 3h15Q25 3 25 4.500V11c0 4.500-3 7.700-7 8.700V24h3.500Q23 24 23 25.500V29H9v-3.500Q9 24 10.500 24H14v-4.300c-4-1-7-4.200-7-8.700V4.500Q7 3 8.500 3z" /><path class="c" d="M16 5.800l1.700 3.400 3.800.6-2.700 2.700.6 3.700L16 14.500l-3.400 1.700.6-3.700-2.700-2.700 3.800-.6z" />`),
  /** 구단 깃발 */
  club: solid(`<path class="b" d="M5 4.500a2 2 0 0 1 4 0V28a2 2 0 0 1-4 0z" /><path d="M10.500 5l17.300 6.700q2 1.300 0 2.600L10.500 21z" /><path class="c" d="M13.500 9.500l3 1.200v4.600l-3 1.200z" />`),
  bat: solid(`<path d="M4 25.300l1.900-1.900L18.500 8.700C21.500 5 25 3 27.600 4.400 29 7 27 10.500 23.300 13.500L8.600 26.100 6.700 28q-1.300 1-2.500-.2T4 25.300z" /><circle class="b" cx="24" cy="24" r="5.200" /><path class="c thin" d="M21.200 20.700q2.200 3.300 0 6.600M26.800 20.700q-2.200 3.300 0 6.600" />`),
  /** 모자를 쓴 두 사람 */
  duel: solid(man(21.5, 10.500, 0.95, "b") + `<g class="rim">${man(11.5, 12.500, 1.05)}</g>` + man(11.5, 12.500, 1.05)),
};

/** 치는 법을 세 칸으로 나눈 그림. 멈춘 채로도 뜻이 보인다. 색은 style.css의 .cut */
const cut = (inner: string) => `<svg class="cut" viewBox="0 0 96 84" aria-hidden="true"><path class="dirt" d="M0 66Q48 50 96 66V84H0z" />${inner}</svg>`;
/** 손끝이 (x, y)에 닿은 손. up이면 화면에서 뗀 손 */
const hand = (x: number, y: number, up = false) =>
  `${up ? "" : `<circle class="touch" cx="${x}" cy="${y}" r="10" />`}<path class="hand" transform="translate(${x} ${y}) rotate(-14)" d="M-5.5 2a5.5 5.5 0 0 1 11 0V16l10 2.6c4 1 5.5 4 4.8 8L18.5 40H-1L-12.5 26c-2.5-3.2 1.2-7.2 4.5-5l2.5 1.800z" />`;
const ball = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y}) scale(${r / 10})"><circle class="ball" r="10" /><path class="seam" d="M-6 -7.500q5 7.5 0 15M6 -7.500q-5 7.5 0 15" /></g>`;
const arrow = (d: string) => `<path class="edge" d="${d}" /><path class="arrow" d="${d}" />`;
/** 가운데가 (x, y)인 조준 배트. r은 동그라미의 크기 */
const aimBat = (x: number, y: number, r = 13, cls = "mine") =>
  `<path class="club" transform="translate(${x} ${y})" d="M18 5.5q6 0 6-5.5t-6-5.500L-6-5.500Q-20-4.500-34-2V-4h-4V4h4V2Q-20 4.500-6 5.500z" /><circle class="${cls}" cx="${x}" cy="${y}" r="${r}" />`;
export const CUTS = {
  up: [
    cut(arrow("M26 10V50M15 39L26 50L37 39") + hand(56, 38)),
    cut(`<path class="trail" d="M46 0h4l12 30H34z" />` + ball(48, 28, 15) + hand(48, 60)),
    cut(arrow("M26 56V14M14 26L26 14L38 26") + `<path class="trail" d="M50 44L74 10l10 10z" />` + ball(80, 14, 9) + hand(54, 40)),
  ],
  aim: [
    cut(`<circle class="was" cx="26" cy="54" r="11" />` + aimBat(60, 26) + ball(60, 26, 6) + arrow("M34 47L45 39M36 37L45 39L43 48") + hand(66, 52)),
    cut(aimBat(42, 34, 13, "gold") + ball(42, 34, 6) + `<circle class="ring part" cx="42" cy="34" r="29" /><path class="in" d="M42 -2V10M38 6L42 10L46 6M6 34H18M14 30L18 34L14 38M78 34H66M70 30L66 34L70 38" />` + hand(76, 56)),
    cut(`<path class="hit" d="M34 2V9M10 11L15 16M2 34H9M10 57L15 52M58 11L53 16M66 34H59" />` + aimBat(38, 34, 15, "gold") + ball(38, 34, 8) + `<circle class="ring" cx="38" cy="34" r="19" />` + arrow("M82 40V14M74 22L82 14L90 22") + hand(66, 50, true)),
  ],
};

let badges = 0; // 그라데이션의 이름이 배지끼리 겹치지 않게 센다
const star = (x: number, y: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r;
    return `${(x + Math.sin(a) * d).toFixed(1)} ${(y - Math.cos(a) * d).toFixed(1)}`;
  }).join("L")}z`;
const both = (inner: string) => `<g>${inner}</g><g transform="matrix(-1 0 0 1 96 0)">${inner}</g>`;
const bat = (deg: number) => `<path class="bat" transform="rotate(${deg} 48 46)" d="M46.4 63h3.2l-.3-10 2.7-17c.5-5.5-1.5-8-4-8s-4.5 2.5-4 8l2.7 17z" />`;
/** 단계 배지. 깎은 금속 홈플레이트에 단계가 오를수록 방망이, 월계수, 날개, 왕관이 붙는다. small은 목록에 쓰는 판만 있는 배지. 색은 style.css의 .t0~.t7 */
export function badge(tier: number, small = false): string {
  const id = `bdg${badges++}`;
  const wing = both(`<path class="wing" d="M72 24L95 10L91 26L72 37z" /><path class="wing w2" d="M72 36L91 29L86 42L72 48z" /><path class="wing w3" d="M71 48L85 45L78 56L64 60z" />`);
  const laurel = both(Array.from({ length: 6 }, (_, i) => {
    const a = ((100 + i * 17) * Math.PI) / 180;
    return `<ellipse class="leaf" rx="7" ry="3.3" transform="translate(${(48 + Math.sin(a) * 34).toFixed(1)} ${(47 - Math.cos(a) * 36).toFixed(1)}) rotate(${100 + i * 17 - 35})" />`;
  }).join(""));
  const gilt = laurel.replaceAll("leaf", "leaf gold");
  const crown = `<path class="gold" d="M33 19L29 4L40 11L48 0L56 11L67 4L63 19z" /><circle class="gem" cx="48" cy="13" r="2.6" /><circle class="gem" cx="39" cy="14.5" r="1.8" /><circle class="gem" cx="57" cy="14.5" r="1.8" />`;
  const mark = [
    `<circle class="mark" cx="48" cy="44" r="11" /><path class="cutout" d="M41 36q6 8 0 16M55 36q-6 8 0 16" />`,
    bat(42),
    bat(42) + bat(-42),
    `<path class="mark" d="M51 30h5v17h5v5h-5v7h-7v-7H35v-5zM49 38l-6 9h6z" />`,
    `<path class="mark" d="${star(48, 45, 16)}" />`,
    `<path class="mark" d="${star(48, 45, 16)}" /><path class="gem" d="M48 39l5 6-5 7-5-7z" />`,
    // 명예의 전당: 기둥이 선 전당
    `<path class="mark" d="M48 26L64 35V38.500H32V35zM35 40.500h5v9.500h-5zM45.500 40.500h5v9.500h-5zM56 40.500h5v9.500h-5zM33 52H63V56H33z" />`,
    // 영구결번: 걸어 둔 유니폼
    `<path class="mark" d="M42 28L48 33L54 28L65 33L62 43L57.500 41V60H38.500V41L34 43L31 33z" /><path class="trim" d="M42 28L48 34L54 28M33.200 40L38 37.800M62.800 40L58 37.800" /><path class="gem" d="M50.500 39V53H53V56H43V53H46V43.500L43 44.500V41.500L48 39z" />`,
  ][tier];
  const behind = [
    "", "", "", laurel, wing,
    `<path class="rays" d="${Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6, p = (d: number, o: number) => `${(48 + Math.sin(a + o) * d).toFixed(1)} ${(46 - Math.cos(a + o) * d).toFixed(1)}`;
      return `M48 46L${p(46, -0.09)}L${p(46, 0.09)}z`;
    }).join("")}" />${wing}`,
  ];
  const back = [...behind, wing + gilt, behind[5] + gilt][tier];
  const over = small ? "" : ["", "", "", "", `<path class="gold" d="${star(48, 10, 7)}${star(34, 14, 4.5)}${star(62, 14, 4.5)}" />`, crown, crown, crown][tier];
  return `<svg class="badge t${tier}" viewBox="${small ? "20 18 56 62" : tier < 3 ? "10 12 76 69" : "0 0 96 84"}" aria-hidden="true">
    <defs><linearGradient id="${id}" x2=".7" y2="1"><stop class="s0" /><stop class="s1" offset="1" /></linearGradient></defs>
    ${small ? "" : back}<path class="line" d="M22 20H74V50L48 78L22 50z" />
    <path class="f1" d="M22 20H74L67 27H29z" /><path class="f2" d="M22 20L29 27V47L22 50z" /><path class="f4" d="M74 20L67 27V47L74 50z" /><path class="f3" d="M22 50L29 47L48 68V78z" /><path class="f5" d="M74 50L67 47L48 68V78z" />
    <path fill="url(#${id})" d="M29 27H67V47L48 68L29 47z" /><path class="gloss" d="M29 27H56L33 51.500L29 47z" />${mark}${over}</svg>`;
}
