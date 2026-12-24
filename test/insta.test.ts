import { expect, it } from "vitest";
import { instaLink } from "../src/insta";
import { INSTA } from "../src/notes";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)", SAFARI = `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`;
const APP = { href: "instagram://user?username=jungmook.dev", app: true };
it("아이폰 홈 화면에 설치한 게임과 다른 앱 안에서는 인스타 앱을 직접 부른다", () => {
  expect(instaLink(`${IOS} Mobile/15E148`, 5, true)).toEqual(APP);
  expect(instaLink(`${IOS} Mobile/15E148`, 5, false)).toEqual(APP);
  expect(instaLink(SAFARI, 5, true)).toEqual(APP);
  for (const app of ["KAKAOTALK 25.1.0", "Instagram 380.0.0.28.85", "NAVER(inapp)"]) expect(instaLink(`${IOS} Mobile/15E148 ${app}`, 5, false)).toEqual(APP);
  expect(instaLink("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)", 5, true)).toEqual(APP);
});
it("아이폰 사파리는 같은 창에서 웹 주소를 연다", () => expect(instaLink(SAFARI, 5, false)).toEqual({ href: INSTA }));
it("안드로이드는 어디서든 인스타 앱을 부르고, 없으면 웹으로 간다", () => {
  for (const installed of [true, false])
    expect(instaLink("Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36", 5, installed)).toEqual({ href: `intent://instagram.com/_u/jungmook.dev/#Intent;scheme=https;package=com.instagram.android;S.browser_fallback_url=${encodeURIComponent(INSTA)};end` });
});
it("컴퓨터에서는 새 창으로 웹을 연다", () => {
  expect(instaLink("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0 Safari/537.36", 0, false)).toEqual({ href: INSTA, blank: true });
  expect(instaLink("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.5 Safari/605.1.15", 0, false)).toEqual({ href: INSTA, blank: true });
});
