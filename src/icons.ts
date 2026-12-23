const line = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
export const ICON = {
  rank: line("M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5a3.5 3.5 0 0 0 3.8 4M17 6h3.5a3.5 3.5 0 0 1-3.8 4M12 14v4M8 20h8"),
  duel: line("M4.6 8a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0M2 20c0-4 2.6-6 6-6s6 2 6 6M15 4.8a3.4 3.4 0 0 1 0 6.4M17 14.4c3 .6 5 2.5 5 5.6"),
  bat: line("M4.2 17.2l2.6 2.6M5.5 18.5L15.5 5.8c1.3-1.6 3-1.9 4-.9s.6 2.7-1 4L5.5 18.5"),
  settings: line("M8.8 12a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"),
  /** 홈플레이트 */
  home: line("M5 4h14v8.5l-7 7.5-7-7.5z"),
  back: line("M15 5l-7 7 7 7"),
  lock: line("M8 11V8a4 4 0 0 1 8 0v3M6 11h12v9H6z"),
  close: line("M6 6l12 12M18 6L6 18"),
  check: line("M5 13l5 5 9-11"),
  /** 방망이로 공을 치는 그림 */
  derby: `<svg class="art" viewBox="0 0 64 64" aria-hidden="true"><g transform="translate(5 59) rotate(-45)"><path d="M3-2.3C15-2.3 20-6 29-6H40a6 6 0 0 1 0 12H29C20 6 15 2.3 3 2.3Z" fill="oklch(0.72 0.1 68)" /><path d="M3-2.3C9-2.3 13-3 16-3.6V3.6C13 3 9 2.3 3 2.3Z" fill="oklch(0.42 0.05 50)" /><rect x="-1" y="-4.5" width="5" height="9" rx="2.2" fill="oklch(0.42 0.05 50)" /></g>
    <path d="M22 27L14 21M29 21L25 10M43 35L53 40" stroke="oklch(0.68 0.19 42)" stroke-width="3.6" />
    <circle cx="47" cy="17" r="14" fill="oklch(0.985 0.004 90)" stroke="oklch(0.3 0.03 262)" stroke-width="2.2" /><g stroke="oklch(0.56 0.21 27)" stroke-width="2.2"><path d="M39 7.5C45 12 46 21 41 28M55 6.5C49 12 49 22 54 27" /><path d="M41.5 14.5l4-1.5M42.5 20.5l4 .5M52.5 13l-4-1M52 20.5l-4 1" stroke-width="1.7" /></g></svg>`,
  /** 모자를 눌러쓴 상대 투수 */
  boss: `<svg class="art" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="37" r="20" fill="oklch(0.82 0.07 62)" stroke="oklch(0.3 0.03 262)" stroke-width="2.2" /><path d="M9 30C9 1 55 1 55 30Z" fill="oklch(0.52 0.18 27)" stroke="oklch(0.3 0.03 262)" stroke-width="2.2" /><path d="M5 31C20 24 44 24 59 31C44 34 20 34 5 31Z" fill="oklch(0.4 0.14 27)" stroke="oklch(0.3 0.03 262)" stroke-width="2.2" />
    <path d="M32 11l2.4 4.8 5.2.7-3.8 3.6.9 5.2-4.7-2.5-4.7 2.5.9-5.2-3.8-3.6 5.2-.7z" fill="oklch(0.99 0.003 90)" /><path d="M20 38l8 3M44 38l-8 3M26 50q6-4 12 0" stroke="oklch(0.3 0.03 262)" stroke-width="3" /></svg>`,
  /** 위에서 본 야구장. 1루에 주자가 있다 */
  real: `<svg class="art" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 63L1.5 30.5C13-3 51-3 62.5 30.5Z" fill="oklch(0.6 0.15 145)" stroke="oklch(0.44 0.11 148)" stroke-width="2.2" /><path d="M32 60L51 40 32 20 13 40Z" fill="oklch(0.62 0.1 48)" /><path d="M32 50L41.5 40 32 30 22.5 40Z" fill="oklch(0.6 0.15 145)" />
    <path d="M32 14.5l6 6-6 6-6-6zM13 34l6 6-6 6-6-6zM27.5 47h9v4.5l-4.5 4.5-4.5-4.5z" fill="oklch(0.99 0.003 90)" /><path d="M51 34l6 6-6 6-6-6z" fill="oklch(0.68 0.19 42)" stroke="oklch(0.99 0.003 90)" stroke-width="2" /></svg>`,
};
