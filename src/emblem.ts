import sheet from "./assets/powers.webp";
import { BAT_IDS, type BatId } from "./coins";
import { TINT } from "./view/impact";

// 타격 효과를 그대로 찍어 이어 붙인 그림에서 한 칸을 보인다
export const emblem = (id: BatId) =>
  `<span class="emblem" style="background-image:url(${sheet});background-position:${(BAT_IDS.indexOf(id) / (BAT_IDS.length - 1)) * 100}% 0"></span>`;
/** 능력을 알릴 때 쓰는 배트의 색 */
export const tintOf = (id: BatId) => TINT[id][0].getStyle();
