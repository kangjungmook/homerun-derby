// 닉네임 규칙. 화면과 서버가 같은 파일을 쓴다. 최종 판정과 중복 확인은 서버가 한다.
// ponytail: 목록 방식이라 새로 생긴 은어는 못 막는다. 문제가 생기면 여기에 더하고 서버를 다시 배포한다.
const BAD = [
  /[씨시쉬쓰]이*[발빨벌팔펄]/, /[병븅빙]이*신/, /지이*랄/, /[새쌔쉐]끼|개[새세쉐]$/, /존나|졸라|[좆좇]|조까|존만/,
  /자지|보지|잠지|[섹쎅]스|야동|강간|창[녀년]|걸레|따먹|몰카|노출|자위|성기|변태/,
  /느금|[니너][애에]미|엠창|애[미비]|[썅쌍][년놈]|미친[년놈]|[씹십][새년놈할]|개년|닥쳐|꺼져/,
  /자살|살인|한남충|한녀|김치녀|맘충|틀딱|홍어|짱깨|쪽발이|깜둥이|일베|메갈|히틀러|나치/,
  /fuc?k|shit|bitch|cunt|dick|pus+y|penis|vagina|porn|sex|nig+[ae]|fag|slut|whore|bastard|hitler|nazi/,
  /^(ass|rape|cock|gay|tits)$/, /^(ssibal|sibal|gaesaekki|byungsin)/,
  /운영자|운영진|관리자|시스템|공식|admin|system|staff|official/, /^(gm|null|undefined)$/,
];
const LEET: Record<string, string> = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };

/** 대소문자만 다른 이름은 같은 이름으로 본다 */
export const nameKey = (name: string) => name.normalize("NFC").toLowerCase();

/** 이름에 쓸 수 없는 말이 들어 있는가. n은 소문자이고 띄어쓰기가 없다.
 *  숫자를 끼우거나(시1발) 숫자로 바꾸거나(sh1t) 글자를 늘인(fuuck) 것도 함께 본다 */
export function rude(n: string): boolean {
  const forms = [n, n.replace(/\d/g, ""), n.replace(/[013457]/g, (d) => LEET[d])];
  return forms.flatMap((f) => [f, f.replace(/(.)\1+/g, "$1")]).some((f) => BAD.some((r) => r.test(f)));
}

/** 쓸 수 없으면 이유를, 쓸 수 있으면 null을 준다 */
export function nameProblem(name: string): string | null {
  const n = nameKey(name);
  if (!/^[가-힣a-z0-9]*$/.test(n)) return "한글, 영문, 숫자만 쓸 수 있습니다. 띄어쓰기와 자음만 쓰기는 안 됩니다";
  if (n.length < 2 || n.length > 8) return "2자에서 8자까지 쓸 수 있습니다";
  if (!/[가-힣a-z]/.test(n)) return "숫자만으로는 만들 수 없습니다";
  return rude(n) ? "쓸 수 없는 말이 들어 있습니다" : null;
}
