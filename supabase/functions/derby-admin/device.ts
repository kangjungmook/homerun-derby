// 자동 로그인의 서명. 페이지와 서버가 같은 글을 만들고 확인한다
const EC = { name: "ECDSA", namedCurve: "P-256" }, SIGN = { name: "ECDSA", hash: "SHA-256" };
/** 서명한 뒤 이만큼 지나면 받지 않는다. 가로챈 요청을 나중에 다시 보내지 못한다 */
const FRESH_MS = 2 * 60_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, HALF = /^[A-Za-z0-9_-]{43}$/;

/** live는 지금 접속한 사람만 받고, set은 운영 값을 바꾸고 hide는 순위에서 숨기고 judge는 신고를 처리한다. 그때의 내용은 text에 적고, 이것까지 서명한다 */
export interface Ask { device: string; at: number; act: "see" | "live" | "out" | "set" | "hide" | "judge"; days: number; text?: string }
const words = (a: Ask) => new TextEncoder().encode(["derby-dev", a.device, a.at, a.act, a.days, ...(a.text === undefined ? [] : [a.text])].join("\n"));
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

/** 개인 열쇠는 꺼낼 수 없게 만든다. 이 브라우저 안에서 서명하는 데에만 쓸 수 있다 */
export const newKey = () => crypto.subtle.generateKey(EC, false, ["sign", "verify"]) as Promise<CryptoKeyPair>;
export async function half(k: CryptoKeyPair) {
  const { x, y } = await crypto.subtle.exportKey("jwk", k.publicKey);
  return { x, y };
}
export const sign = async (key: CryptoKey, a: Ask) => b64(await crypto.subtle.sign(SIGN, key, words(a)));

/** 받은 값이 공개 열쇠의 모양일 때만 돌려준다 */
export function halfOf(v: unknown): { x: string; y: string } | null {
  const { x, y } = (v ?? {}) as Record<string, unknown>;
  return typeof x === "string" && typeof y === "string" && HALF.test(x) && HALF.test(y) ? { x, y } : null;
}
/** 자동 로그인 요청의 모양과 때가 맞으면 서명을 확인할 거리를, 아니면 null을 준다 */
export function askOf(q: Record<string, unknown>, now = Date.now()): Ask | null {
  const { device, at, act, days, text } = q;
  if (typeof device !== "string" || !UUID.test(device) || typeof at !== "number" || !(Math.abs(now - at) < FRESH_MS) || typeof days !== "number") return null;
  if (act === "see" || act === "live" || act === "out") return { device, at, act, days };
  return (act === "set" || act === "hide" || act === "judge") && typeof text === "string" ? { device, at, act, days, text } : null;
}
export async function signed(a: Ask, key: { x: string; y: string }, sig: unknown): Promise<boolean> {
  try {
    if (typeof sig !== "string" || sig.length !== 86) return false;
    const pub = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: key.x, y: key.y }, EC, false, ["verify"]);
    return await crypto.subtle.verify(SIGN, pub, Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), words(a));
  } catch { return false; }
}
