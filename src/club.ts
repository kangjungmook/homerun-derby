// 구단에서 쓰는 규칙과 모양. 화면과 서버(derby-club)가 같은 파일을 쓴다. 최종 판정은 서버가 한다
import { rude } from "./name";

/** 한 구단의 정원과, 하루 경기에서 홈런을 더하는 사람 수 */
/** 구단을 만드는 값. 여섯 판쯤, 처음 온 날에도 모을 수 있다 */
export const CLUB_PRICE = 300;
export const CLUB_MAX = 5, COUNTED = 3;
export const ENTRY = { open: "바로 가입", ask: "승인", invite: "초대만" } as const;
export type Entry = keyof typeof ENTRY;
export const REASONS = ["욕설이나 비하", "도배나 광고", "개인 정보를 적음", "이름이나 소개가 불쾌함"] as const;

/** 보이지 않는 글자, 줄바꿈, 글의 방향을 뒤집는 글자를 없앤다 */
export const clean = (s: string) => s.normalize("NFC").replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g, "").replace(/\p{M}{3,}/gu, "").replace(/ {2,}/g, " ").trim();
export const long = (s: string) => [...s].length;
/** 띄어쓰기와 대소문자만 다른 이름은 같은 이름으로 본다 */
export const clubKey = (name: string) => clean(name).toLowerCase().replace(/ /g, "");

const LINK = /https?:|www\s*\.|open\s*\.?\s*kakao|[a-z0-9-]+\s*\.\s*(com|net|org|kr|io|me|gg|ly|app|dev|site|xyz|shop|store|tv|be|link|info|online|top|vip|club|co)(?![a-z])/i;
/** 숫자 사이의 띄어쓰기와 줄표를 빼고 본다 */
const PHONE = /(?<!\d)0\d{8,10}(?!\d)|\d{11,}|[공영]\s*[일하]나?\s*[공영]\s*[-\d일이삼사오육칠팔구공영]/;
const SWEAR = [
  /씨+이*[^가-힣a-z ]*[발빨벌팔펄]|(?<![다택역출무혹번잠])시+이*[^가-힣a-z ]*[발빨](?![점생표행사])|[쓰쉬][ㅣ이]*[발벌]/, /[병븅빙][^가-힣a-z ]*[신싄](?!고)/, /지[^가-힣a-z ]*랄(?!라)/, /[새쌔쉐][^가-힣a-z ]*끼(?!손)|개[새쉐세]끼?(?![로가 를우])/,
  /존나|졸라(?!맨|서)|[좆좇]|존만|조까(?![지])/, /느금|엠창|[니너][ ]?[애에]미|[썅쌍][년놈]|미친[ ]?[년놈새]|[씹십][새년놈할]|개년(?!월)|씹/,
  /섹스|야동|강간|창[녀년](?!원)|따먹|딸딸이|자위(?!대)/, /한남충|한녀|김치녀|맘충|틀딱|짱깨|쪽발이|깜둥이|나가[ ]?(뒤져|죽어)|자살해|뒤[져질]라|죽여[ ]?버/,
  /[ㅅㅆ][ ]?ㅂ|ㅂ[ ]?ㅅ|ㅄ|ㅈ[ ]?ㄹ|ㅈ[ ]?ㄴ|ㄴ[ ]?ㄱ[ ]?ㅁ/, /f+u+c*k|shit|bitch|cunt|nigg|whore|porn/i,
];
const swears = (t: string) => SWEAR.some((r) => r.test(t) || r.test(t.replace(/(.)\1+/gu, "$1")));

/** 채팅과 소개, 한마디에 쓸 수 없으면 까닭을 준다 */
export function textProblem(text: string, max: number): string | null {
  const t = clean(text);
  if (long(t) > max) return `${max}자까지 쓸 수 있습니다`;
  // 전각 글자(０１０)로 피해 가지 못하게 보통 글자로 바꾼 것도 함께 본다. 화면에는 적은 그대로 보인다
  const forms = [t, t.normalize("NFKC")];
  if (forms.some((f) => LINK.test(f))) return "링크는 쓸 수 없습니다";
  if (forms.some((f) => PHONE.test(f.replace(/(?<=\d)[ .\-_·,]+(?=\d)/g, "")))) return "전화번호는 쓸 수 없습니다";
  return forms.some(swears) ? "쓸 수 없는 말이 들어 있습니다" : null;
}
export function clubProblem(name: string): string | null {
  const n = clean(name);
  if (!/^[가-힣a-z0-9 ]*$/i.test(n)) return "한글, 영문, 숫자와 띄어쓰기만 쓸 수 있습니다";
  if (long(n) < 2 || long(n) > 10) return "2자에서 10자까지 쓸 수 있습니다";
  if (!/[가-힣a-z]/i.test(n)) return "숫자만으로는 만들 수 없습니다";
  if (clubKey(n) === "연습구단") return "연습 구단은 쓸 수 없는 이름입니다";
  return rude(clubKey(n)) || swears(n) ? "쓸 수 없는 말이 들어 있습니다" : null;
}
