import { coins, everything, give } from "./coins";
import { load, save } from "./store";

type Lch = [number, number, number];
/** 유니폼. 앞의 다섯 벌은 도장깨기 투수의 옷이고(price 0) 이기면 얻는다. 저장하는 번호가 이 차례이므로 새 옷은 뒤에만 더한다. 겉모습뿐이라 성능은 같다 */
export interface Fit { name: string; price: number; shirt: Lch; cap: Lch; trim: Lch; pants: Lch; number: string; stripe?: Lch; glove?: Lch; under?: Lch }
export const FITS: Fit[] = [
  { name: "신인 투수", price: 0, shirt: [0.93, 0.02, 120], cap: [0.42, 0.1, 150], trim: [0.42, 0.1, 150], pants: [0.92, 0.01, 110], number: "61" },
  { name: "강속구 투수", price: 0, shirt: [0.3, 0.012, 262], cap: [0.25, 0.012, 262], trim: [0.7, 0.18, 45], pants: [0.86, 0.006, 90], number: "34" },
  { name: "마구 투수", price: 0, shirt: [0.4, 0.12, 305], cap: [0.3, 0.1, 305], trim: [0.82, 0.13, 88], pants: [0.9, 0.012, 305], number: "18" },
  { name: "칼제구 투수", price: 0, shirt: [0.55, 0.09, 205], cap: [0.36, 0.07, 215], trim: [0.95, 0.01, 200], pants: [0.93, 0.006, 200], number: "27" },
  { name: "에이스", price: 0, shirt: [0.8, 0.13, 86], cap: [0.26, 0.02, 262], trim: [0.26, 0.02, 262], pants: [0.9, 0.02, 90], number: "1" },
  { name: "하늘색 원정", price: 300, shirt: [0.76, 0.075, 235], cap: [0.42, 0.17, 27], trim: [0.42, 0.17, 27], pants: [0.76, 0.075, 235], number: "24", glove: [0.46, 0.17, 27] },
  { name: "줄무늬 홈", price: 500, shirt: [0.93, 0.006, 90], cap: [0.27, 0.06, 262], trim: [0.27, 0.06, 262], pants: [0.93, 0.006, 90], number: "3", stripe: [0.34, 0.07, 262], glove: [0.3, 0.06, 262] },
  { name: "올 레드", price: 700, shirt: [0.45, 0.17, 26], cap: [0.4, 0.16, 26], trim: [0.94, 0.01, 90], pants: [0.45, 0.17, 26], number: "44", glove: [0.93, 0.006, 90] },
  { name: "블랙 골드", price: 1200, shirt: [0.24, 0.008, 262], cap: [0.76, 0.13, 84], trim: [0.8, 0.14, 86], pants: [0.24, 0.008, 262], number: "99", under: [0.2, 0.008, 262], glove: [0.78, 0.13, 85] },
];
const BOSS_FITS = 5;
/** 원래 옷 */
export const PLAIN = -1;
export const FIT_IDS = [PLAIN, ...FITS.map((_, i) => i)];
export const fitName = (n: number) => FITS[n]?.name ?? "기본 유니폼";
export const ownsFit = (n: number) => n === PLAIN || everything() || (n < BOSS_FITS ? n < load("beaten", 0) : load<number[]>("fits", []).includes(n));
/** 도장깨기에서 이겨야 얻는 옷인가 */
export const wonFit = (n: number) => n >= 0 && n < BOSS_FITS;
export const fit = (): number => {
  const n = load<unknown>("uniform", PLAIN);
  return typeof n === "number" && FIT_IDS.includes(n) && ownsFit(n) ? n : PLAIN;
};

/** 홈런을 치고 하는 세리머니. 타석에 선 사람의 화면에만 보인다 */
export const CHEERS = {
  sky: { name: "하늘 가리키기", price: 200, about: "두 팔을 들어 하늘을 가리킵니다" },
  flip: { name: "배트 던지기", price: 400, about: "배트를 높이 던져 돌립니다" },
  flash: { name: "플래시 세례", price: 800, about: "배트를 치켜들면 관중석에서 카메라가 터집니다" },
  show: { name: "불꽃 축제", price: 1500, about: "돌아서서 담장 위로 쏟아지는 불꽃을 봅니다" },
} satisfies Record<string, { name: string; price: number; about: string }>;
export type Cheer = keyof typeof CHEERS;
export const CHEER_IDS: (Cheer | "")[] = ["", ...(Object.keys(CHEERS) as Cheer[])];
const isCheer = (v: unknown): v is Cheer => typeof v === "string" && Object.hasOwn(CHEERS, v);
export const cheerName = (id: Cheer | "") => (id ? CHEERS[id].name : "세리머니 없음");
export const ownsCheer = (id: Cheer | "") => id === "" || everything() || load<string[]>("cheers", []).includes(id);
export const cheer = (): Cheer | "" => {
  const id = load<unknown>("cheer", "");
  return isCheer(id) && ownsCheer(id) ? id : "";
};

function pay(price: number, key: string, id: number | string): boolean {
  if (coins() < price) return false;
  give(-price);
  save(key, [...new Set([...load<(number | string)[]>(key, []), id])]);
  return true;
}
export const buyFit = (n: number) => !!FITS[n] && !wonFit(n) && !ownsFit(n) && pay(FITS[n].price, "fits", n);
export const buyCheer = (id: Cheer) => !ownsCheer(id) && pay(CHEERS[id].price, "cheers", id);
