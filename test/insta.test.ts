import { expect, it } from "vitest";
import { instaLink } from "../src/insta";
import { INSTA } from "../src/notes";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)", APP = "instagram://user?username=jungmook.dev";
it("폰에서는 인스타 앱을 바로 부른다", () => {
  expect(instaLink(`${IOS} Version/18.5 Mobile/15E148 Safari/604.1`, 5, false)).toEqual({ href: INSTA });
  expect(instaLink(`${IOS} Version/18.5 Mobile/15E148 Safari/604.1`, 5, true)).toEqual({ href: APP, later: INSTA });
  expect(instaLink(`${IOS} Mobile/15E148 Instagram 380.0.0.28.85`, 5, false)).toEqual({ href: APP });
  expect(instaLink(`${IOS} Mobile/15E148 KAKAOTALK 25.1.0`, 5, false)).toEqual({ href: APP, later: INSTA });
  const { href, blank } = instaLink("Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36", 5, false);
  expect(href).toBe(`intent://www.instagram.com/_u/jungmook.dev/#Intent;scheme=https;package=com.instagram.android;S.browser_fallback_url=${encodeURIComponent(INSTA)};end`);
  expect(blank).toBeUndefined();
});
it("컴퓨터에서는 새 창으로 웹을 연다", () => {
  expect(instaLink("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0 Safari/537.36", 0, false)).toEqual({ href: INSTA, blank: true });
  expect(instaLink("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.5 Safari/605.1.15", 0, false)).toEqual({ href: INSTA, blank: true });
});
