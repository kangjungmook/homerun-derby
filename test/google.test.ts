import { beforeAll, expect, test, vi } from "vitest";
import { googleSub } from "../supabase/functions/derby/google";

const b64 = (v: string | ArrayBuffer) =>
  btoa(String.fromCharCode(...(typeof v === "string" ? new TextEncoder().encode(v) : new Uint8Array(v)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const rsa = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const good = { iss: "https://accounts.google.com", aud: "me", sub: "42", exp: Date.now() / 1000 + 60 };
let ours: CryptoKeyPair, theirs: CryptoKeyPair;
async function sign(claims: object, k = ours, head: object = { alg: "RS256", kid: "a" }) {
  const body = `${b64(JSON.stringify(head))}.${b64(JSON.stringify(claims))}`;
  return `${body}.${b64(await crypto.subtle.sign(rsa.name, k.privateKey, new TextEncoder().encode(body)))}`;
}
beforeAll(async () => {
  [ours, theirs] = await Promise.all([1, 2].map(() => crypto.subtle.generateKey(rsa, true, ["sign", "verify"]) as Promise<CryptoKeyPair>));
  const jwk = { ...(await crypto.subtle.exportKey("jwk", ours.publicKey)), kid: "a" };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ keys: [jwk] })));
});

test("구글이 서명한 증표만 받는다", async () => {
  expect(await googleSub(await sign(good), "me")).toBe("42");
  for (const bad of [
    await sign({ ...good, aud: "other" }), await sign({ ...good, iss: "https://evil.example" }), await sign({ ...good, exp: 1 }), await sign({ ...good, sub: undefined }),
    await sign(good, theirs), await sign(good, ours, { alg: "none", kid: "a" }), await sign(good, ours, { alg: "RS256", kid: "b" }),
    (await sign(good)).replace(/\.[^.]*\./, `.${b64(JSON.stringify({ ...good, sub: "43" }))}.`), "", "a.b.c", "x",
  ]) expect(await googleSub(bad, "me")).toBeNull();
  expect(await googleSub(await sign({ ...good, aud: "" }), "")).toBeNull(); // 클라이언트 ID를 아직 넣지 않았다
});
