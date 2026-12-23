import { expect, it } from "vitest";
import { nameKey, nameProblem } from "../src/name";

it("평범한 닉네임은 통과한다", () => {
  for (const n of ["홈런왕", "강타자7", "Slugger", "class99", "야구보는곰", "grape", "신발장수", "가나"]) expect(nameProblem(n), n).toBeNull();
});
it("욕설, 숫자를 끼운 욕설, 사칭, 이상한 글자를 막는다", () => {
  for (const n of ["시발", "시1발", "씨이발", "개새끼", "병신2", "FUCK", "fuuuck", "sh1t", "운영자", "Admin1", "ㅅㅂ", "홈 런", "<b>hi", "a", "아홉글자는안됩니다", "12345", "😀😀", ""])
    expect(nameProblem(n), n).not.toBeNull();
});
it("대소문자만 다르면 같은 이름이다", () => expect(nameKey("Slugger")).toBe(nameKey("sLUGGER")));
