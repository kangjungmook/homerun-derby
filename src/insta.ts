import { INSTA } from "./notes";

const NAME = INSTA.split("/")[3];
const APP = `instagram://user?username=${NAME}`;

/**
 * 인스타 프로필로 가는 주소. 폰에서는 웹이 아니라 인스타 앱을 부른다.
 * later는 앱이 없어 아무 일도 없을 때 대신 갈 웹 주소다. blank는 새 창으로 열지
 */
export function instaLink(ua: string, touch: number, standalone: boolean): { href: string; blank?: boolean; later?: string } {
  if (/Android/i.test(ua)) return { href: `intent://www.instagram.com/_u/${NAME}/#Intent;scheme=https;package=com.instagram.android;S.browser_fallback_url=${encodeURIComponent(INSTA)};end` };
  if (!/iPhone|iPad|iPod/.test(ua) && !(/Mac/.test(ua) && touch > 1)) return { href: INSTA, blank: true };
  if (/Instagram/i.test(ua)) return { href: APP }; // 이미 인스타 앱 안이다
  // 사파리는 같은 창에서 누른 웹 주소를 앱으로 넘긴다. 다른 앱 안의 화면과 홈 화면에 설치한 게임은 넘기지 않아 앱을 직접 부른다
  const browser = !standalone && /Safari\//.test(ua) && !/KAKAOTALK|FBAN|FBAV|Line\/|NAVER|DaumApps/i.test(ua);
  return browser ? { href: INSTA } : { href: APP, later: INSTA };
}

/** 앱으로 넘어가지 않고 이 화면에 그대로 있으면 웹으로 연다 */
export function orWeb(later: string) {
  const t = setTimeout(() => { stop(); location.href = later; }, 2000);
  const stop = () => {
    clearTimeout(t);
    document.removeEventListener("visibilitychange", stop);
    for (const e of ["pagehide", "blur"]) removeEventListener(e, stop);
  };
  document.addEventListener("visibilitychange", stop);
  for (const e of ["pagehide", "blur"]) addEventListener(e, stop);
}
