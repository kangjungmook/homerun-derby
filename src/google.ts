import { GOOGLE_CLIENT } from "./config";

interface Gsi {
  prompt(): void;
  cancel(): void;
  initialize(o: { client_id: string; itp_support: boolean; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: Record<string, string | number>): void;
}
const gsi = () => (window as unknown as { google?: { accounts: { id: Gsi } } }).google?.accounts.id;

/** 앱 안에서 열린 브라우저. 구글은 여기서 로그인을 막는다 */
export const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER|DaumApps|; wv\)/i.test(navigator.userAgent);

/** 앱 안에서 폰의 진짜 브라우저로 여는 주소. 방법이 없는 앱이면 빈 글자. 인스타 것은 공식 문서에 없는 주소라 언제든 막힐 수 있다 */
export function outside(): string {
  const [ua, to] = [navigator.userAgent, encodeURIComponent(location.href)];
  if (/KAKAOTALK/i.test(ua)) return `kakaotalk://web/openExternal?url=${to}`;
  if (/Android/i.test(ua)) return `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  if (/Instagram/i.test(ua)) return `instagram://extbrowser/?url=${to}`;
  return /FBAN|FBAV/.test(ua) ? `x-safari-${location.href}` : "";
}

let loading: Promise<void> | null = null;
/** 저절로 뜬 로그인 창을 닫는다 */
export const closePrompt = () => gsi()?.cancel();

/** 구글의 로그인 버튼을 el에 그린다. 버튼과 창은 구글이 만들고, 로그인하면 증표만 넘어온다. tap이 참이면 누르지 않아도 로그인 창을 띄운다 */
export async function googleButton(el: HTMLElement, done: (credential: string) => void, tap: () => boolean = () => false) {
  // 로그인 버튼이 보일 때만 받는다. 첫 화면을 느리게 하지 않는다
  await (loading ??= new Promise<void>((ok, no) => {
    const s = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", onload: () => ok(), onerror: no });
    document.head.append(s);
  }).catch((e) => { loading = null; throw e; }));
  gsi()!.initialize({ client_id: GOOGLE_CLIENT, itp_support: true, callback: (r) => done(r.credential) });
  el.replaceChildren();
  gsi()!.renderButton(el, { type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with", logo_alignment: "center", locale: "ko", width: Math.min(400, Math.floor(el.clientWidth)) });
  if (tap()) gsi()!.prompt();
}
