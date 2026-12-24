import { INSTA } from "./notes";

const NAME = INSTA.split("/")[3];
/** 인스타그램이 프로필 페이지에 스스로 적어 둔 앱 주소(al:ios:url, al:android:url)와 같다 */
const IOS = `instagram://user?username=${NAME}`;
const ANDROID = `intent://instagram.com/_u/${NAME}/#Intent;scheme=https;package=com.instagram.android;S.browser_fallback_url=${encodeURIComponent(INSTA)};end`;

/**
 * 인스타 프로필로 가는 주소. 폰에서는 웹이 아니라 인스타 앱을 부른다.
 * blank는 새 창으로 열지, app은 앱이 없으면 아무 일도 안 일어나는 주소인지
 */
export function instaLink(ua: string, touch: number, installed: boolean): { href: string; blank?: boolean; app?: boolean } {
  if (/Android/i.test(ua)) return { href: ANDROID };
  if (!/iPhone|iPad|iPod/.test(ua) && !(/Mac/.test(ua) && touch > 1)) return { href: INSTA, blank: true };
  // 아이폰 브라우저는 같은 창에서 누른 웹 주소를 앱으로 넘긴다. 홈 화면에 설치한 게임과 다른 앱 안의 화면은 넘기지 않는다
  const browser = !installed && /Safari\//.test(ua) && !/KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER|DaumApps/i.test(ua);
  return browser ? { href: INSTA } : { href: IOS, app: true };
}

/**
 * 앱을 부르는 링크를 눌렀을 때. 앱으로 넘어가지 않으면 다음에 누를 때 웹으로 연다.
 * 저절로 웹으로 보내지는 않는다. 앱을 열지 묻는 창이 떠 있는 동안에도 시간이 흘러, 답하기 전에 화면이 웹으로 바뀔 수 있다
 */
export function orWeb(a: HTMLAnchorElement) {
  if (a.href === INSTA) return;
  const text = a.querySelector("small")!, [href, was] = [a.href, text.textContent];
  const t = setTimeout(() => {
    a.href = INSTA;
    text.textContent = "앱이 안 열리면 한 번 더 눌러 주세요";
  }, 1500);
  document.addEventListener("visibilitychange", () => {
    clearTimeout(t);
    a.href = href;
    text.textContent = was;
  }, { once: true });
}
