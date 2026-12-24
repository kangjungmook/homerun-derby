import { load } from "./store";

/** 프로필 그림. src/assets/faces.webp에 이 차례로 놓여 있고, 서버에는 번호만 적힌다 */
export const FACES = ["홈런 더비", "빨간 타자", "파란 투수", "청록 포수", "강속구 투수", "언더핸드 투수", "금색 타자", "초록 투수", "사이드암 투수", "남색 포수", "야구공", "배트", "풀스윙", "와인드업", "불타는 공", "불꽃놀이"];
/** 여기부터는 움직이는 그림이고 도전과제로 얻는다. src/assets/faces-move.webp에 한 줄에 하나씩 놓여 있다 */
export const FREE_FACES = 12;
export const isFace = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < FACES.length;
export const myFace = (): number => {
  const n = load<unknown>("face", 0);
  return isFace(n) ? n : 0;
};
export const face = (n: number) => `<i class="face"${worn(n)}></i>`;
const worn = (n: number) => (n >= FREE_FACES ? ` style="--f:${n - FREE_FACES}" data-move` : ` style="--f:${n}"`);
/** 이미 있는 자리의 그림을 바꾼다 */
export function wearFace(el: HTMLElement, n: number) {
  const f = isFace(n) ? n : 0;
  el.style.setProperty("--f", String(f >= FREE_FACES ? f - FREE_FACES : f));
  el.toggleAttribute("data-move", f >= FREE_FACES);
}

const SEAM = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${Array.from({ length: 36 }, (_, i) => {
  const at = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return `${(50 + Math.sin(a) * r).toFixed(1)} ${(50 - Math.cos(a) * r).toFixed(1)}`; };
  return `M${at(i * 10 + 1.5, 49)}L${at(i * 10 + 6.500, 46)}L${at(i * 10 + 1.5, 43)}`;
}).join("")}" /></svg>`;
/** 프로필 그림을 실밥이 두른 레벨 표시. 모은 경험치(--x, 0~1)만큼 실밥이 꿰매진다 */
export const seal = (n: number) => `${SEAM}${SEAM}${face(n)}<em></em>`;
