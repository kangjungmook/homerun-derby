import { settings } from "./store";

/** 이보다 짧으면 모터가 돌기도 전에 끝나 느껴지지 않는다 (ms) */
const LEAST = 20;
const iphone = typeof navigator !== "undefined" && !navigator.vibrate && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/** 진동과 쉼을 번갈아 적은 것을, 아이폰에서 톡 치는 시각들로 바꾼다. 길게 울릴 것은 촘촘히 여러 번 친다 */
export function taps(ms: number[]): number[] {
  const out: number[] = [];
  let t = 0;
  ms.forEach((v, i) => {
    if (i % 2 === 0) for (let k = 0; k < Math.min(5, Math.max(1, Math.round(v / 20))); k++) out.push(t + k * 28);
    t += v;
  });
  return out;
}

/** 아이폰은 웹 진동을 지원하지 않는다. 스위치를 켜고 끌 때 나는 떨림을 빌린다. iOS 버전에 따라 울리지 않을 수 있다 */
let flip: HTMLLabelElement | null = null;
function tap() {
  if (!flip) {
    flip = document.createElement("label");
    flip.hidden = true;
    flip.ariaHidden = "true";
    const box = Object.assign(document.createElement("input"), { type: "checkbox", tabIndex: -1 });
    box.setAttribute("switch", "");
    flip.append(box);
    document.body.append(flip);
  }
  flip.click();
}

/** 진동. 화면 움직임을 줄인 폰에서도 울린다. 끄는 것은 설정의 진동으로만 한다 */
export function buzz(...ms: number[]) {
  if (!settings.vibrate) return;
  if (iphone) for (const t of taps(ms)) t ? setTimeout(tap, t) : tap();
  else navigator.vibrate?.(ms.map((v, i) => (i % 2 ? v : Math.max(LEAST, v))));
}
