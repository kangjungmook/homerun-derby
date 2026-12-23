// 구글이 준 로그인 증표(ID 토큰)가 진짜인지 확인한다
// https://developers.google.com/identity/openid-connect/openid-connect#validatinganidtoken
const CERTS = "https://www.googleapis.com/oauth2/v3/certs";
let keys: (JsonWebKey & { kid: string })[] = [];

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s)));

export interface Claims { sub: string; email?: string; email_verified?: boolean; nonce?: string }
/** 확인되면 증표에 담긴 내용을, 아니면 null을 준다 */
export async function googleClaims(jwt: string, client: string, now = Date.now()): Promise<Claims | null> {
  try {
    const [h, p, s, extra] = jwt.split(".");
    const { alg, kid } = json(h);
    if (!client || extra !== undefined || alg !== "RS256") return null;
    // 구글은 열쇠를 가끔 바꾼다. 모르는 번호일 때만 새로 받는다
    const find = () => keys.find((k) => k.kid === kid);
    if (!find()) keys = (await (await fetch(CERTS)).json()).keys;
    const jwk = find();
    if (!jwk) return null;
    const rsa = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", jwk, rsa, false, ["verify"]);
    if (!(await crypto.subtle.verify(rsa, key, bytes(s), new TextEncoder().encode(`${h}.${p}`)))) return null;
    const c = json(p);
    const ok = ["https://accounts.google.com", "accounts.google.com"].includes(c.iss) && c.aud === client && c.exp * 1000 > now;
    return ok && typeof c.sub === "string" && c.sub ? c : null;
  } catch { return null; }
}
/** 확인되면 구글 계정의 고유 번호를, 아니면 null을 준다 */
export const googleSub = async (jwt: string, client: string, now = Date.now()) => (await googleClaims(jwt, client, now))?.sub ?? null;
