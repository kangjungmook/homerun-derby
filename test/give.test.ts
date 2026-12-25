import { expect, test } from "vitest";
import { GIVE, QR } from "../src/give-link";
import { onPhone } from "../src/give";

test("후원 링크는 비어 있거나 카카오페이 송금 주소다", () => {
  expect(GIVE === "" || /^https:\/\/qr\.kakaopay\.com\/[A-Za-z0-9]{6,60}$/.test(GIVE)).toBe(true);
  expect(QR.path !== "").toBe(GIVE !== "");
});
test("폰에는 단추를, 컴퓨터와 태블릿에는 QR을 보인다", () => {
  expect(onPhone(true, 390, 844)).toBe(true);
  expect(onPhone(true, 844, 390)).toBe(true);
  expect(onPhone(true, 820, 1180)).toBe(false);
  expect(onPhone(false, 1920, 1080)).toBe(false);
});
