const line = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
export const ICON = {
  rank: line("M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5a3.5 3.5 0 0 0 3.8 4M17 6h3.5a3.5 3.5 0 0 1-3.8 4M12 14v4M8 20h8"),
  duel: line("M4.6 8a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0M2 20c0-4 2.6-6 6-6s6 2 6 6M15 4.8a3.4 3.4 0 0 1 0 6.4M17 14.4c3 .6 5 2.5 5 5.6"),
  bat: line("M4.2 17.2l2.6 2.6M5.5 18.5L15.5 5.8c1.3-1.6 3-1.9 4-.9s.6 2.7-1 4L5.5 18.5"),
  /** 구단 깃발 */
  club: line("M6 3v18M6 4.5l13 4.5-13 4.5"),
  settings: line("M8.8 12a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"),
  /** 홈플레이트 */
  home: line("M5 4h14v8.5l-7 7.5-7-7.5z"),
  back: line("M15 5l-7 7 7 7"),
  lock: line("M8 11V8a4 4 0 0 1 8 0v3M6 11h12v9H6z"),
  close: line("M6 6l12 12M18 6L6 18"),
  check: line("M5 13l5 5 9-11"),
};

/** 치는 법을 손가락까지 보여 주는 움직이는 그림. 움직임은 style.css의 demo-* */
const demo = (kind: string, inner: string) =>
  `<svg class="demo ${kind}" viewBox="0 0 120 96" aria-hidden="true"><rect class="box" x="38" y="14" width="44" height="50" rx="2" />${inner}<g class="finger"><circle r="9" /><circle class="tap" r="14" /></g></svg>`;
export const DEMO = {
  up: demo("up", `<path class="arrow" d="M60 84V34M50 44L60 34L70 44" /><circle class="ball" cx="60" cy="38" r="5" />`),
  aim: demo("aim", `<circle class="ring" cx="70" cy="32" r="12" /><circle class="ball" cx="70" cy="32" r="5" /><circle class="mine" cx="70" cy="32" r="12" />`),
};
