import { expect, test } from "vitest";
import { clean, clubKey, clubProblem, textProblem } from "../src/club";

test("평범한 말은 막지 않는다", () => {
  for (const t of ["아 오늘 공이 안 보여요", "나이스 배팅", "가보지 뭐", "해보지 마세요", "다시 발사", "다시발생", "택시 발견", "출시 발표", "지금 자지 말고 쳐요", "시발점이네", "11:12 역전!", "홈런 152.4m", "10개 중 7개", "2026.12.27 1차전",
    "병신고식", "개새로 샀다", "공식 기록", "0:3 1:2 2차전", "010점", "오 진짜 멋있다 ㅋㅋㅋㅋㅋㅋㅋㅋ", "졸라맨 춤", "새끼손가락 다침", "sheet 보기", "이기고 싶은 사람만", "강아지", "class", "지랄라", "좋아요 😀", "감독님.이번엔 제가", "공일은 쉬어요"]) expect([t, textProblem(t, 100)]).toEqual([t, null]);
});
test("욕설, 링크, 전화번호를 막는다", () => {
  for (const t of ["씨발", "시발 진짜", "씨1발", "씨.발", "시이발", "병신아", "병1신", "지랄하네", "개새끼", "존나 못하네", "ㅅㅂ", "ㅆㅂ", "ㅄ", "느금마", "니애미", "미친놈", "fuck you", "좆같네", "씨\u200b발", "ㅈㄹ"]) expect([t, textProblem(t, 100)]).toEqual([t, "쓸 수 없는 말이 들어 있습니다"]);
  for (const t of ["https://a.b", "naver.com 들어와", "open.kakao 방", "abc . com", "www.x", "ｎａｖｅｒ.com"]) expect([t, textProblem(t, 100)]).toEqual([t, "링크는 쓸 수 없습니다"]);
  for (const t of ["01012345678", "010-1234-5678", "010 1234 5678", "010.1234.5678", "0 1 0 1 2 3 4 5 6 7 8", "공일공 1234", "０１０１２３４５６７８", "02-123-4567 9"]) expect([t, textProblem(t, 100)]).toEqual([t, "전화번호는 쓸 수 없습니다"]);
});
test("보이지 않는 글자와 줄바꿈은 지운다", () => {
  expect(clean("ㅋㅋㅋ")).toBe("ㅋㅋㅋ");
  expect(clean(" a\u202eb\n\nc\u200b ")).toBe("ab c");
  expect(textProblem("가".repeat(101), 100)).toContain("100자");
});
test("구단 이름", () => {
  for (const n of ["번개 타선", "보라매 군단", "KIM 야구단", "산동네 슬러거"]) expect([n, clubProblem(n)]).toEqual([n, null]);
  for (const n of ["", "가", "가나다라마바사아자차카", "1234", "<b>x</b>", "연습 구단", "씨발 구단", "운영자", "섹 스"]) expect([n, !!clubProblem(n)]).toEqual([n, true]);
  expect(clubKey("KIM 야구단")).toBe(clubKey("kim야구단"));
});
