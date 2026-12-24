import rack from "./assets/bats.webp";
import sheet from "./assets/powers.webp";
import { BAT_IDS, type BatId } from "./coins";
import { TINT } from "./view/impact";

// 배트마다 한 칸씩, BAT_IDS의 차례로 이어 붙인 그림에서 한 칸을 보인다
const cell = (cls: string, url: string, id: BatId) =>
  `<span class="${cls}" style="background-image:url(${url});background-size:${BAT_IDS.length * 100}% 100%;background-position:${(BAT_IDS.indexOf(id) / (BAT_IDS.length - 1)) * 100}% 50%"></span>`;
/** 타격 효과를 그대로 찍은 그림 */
export const emblem = (id: BatId) => cell("emblem", sheet, id);
/** 배트의 몸통 */
export const thumb = (id: BatId) => cell("thumb", rack, id);
/** 능력을 알릴 때 쓰는 배트의 색 */
export const tintOf = (id: BatId) => TINT[id][0].getStyle();
