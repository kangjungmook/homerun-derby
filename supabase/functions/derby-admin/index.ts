// 개발자 페이지 서버. 구글 증표나 기기의 서명을 요청마다 확인하고, 관리자 표에 있는 사람에게만 통계를 준다.
// 배포 파일 만들기: npm run server:admin (dist-server/admin.js)
import { ADMIN_NONCE, GOOGLE_CLIENT } from "../../../src/config";
import { googleClaims } from "../derby/google";
import { askOf, halfOf, signed } from "./device";

declare const Deno: { env: { get(k: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default as string;
const SITES = ["https://gohomrun.pages.dev", "https://homerun-derby-3r3.pages.dev"];

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function rpc(name: string, body: object) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${name} 실패 ${r.status}`);
  return r.status === 204 ? null : r.json();
}
/** 관리자 표는 요청마다 다시 본다. 표에서 빼면 자동 로그인도 바로 끝난다 */
const stats = (email: string, google: string, days: unknown) => rpc("derby_admin", { p_email: email, p_google: google, p_days: [1, 7, 30, 90].includes(days as number) ? days : 30 });

/** 구글 증표로 들어온다. 자동 로그인을 골랐으면 이 기기의 공개 열쇠를 적어 둔다 */
async function byGoogle(q: Record<string, unknown>) {
  const c = await googleClaims(String(q.credential ?? ""), GOOGLE_CLIENT);
  // 게임에서 로그인할 때 받은 증표로는 들어올 수 없다
  if (!c || c.nonce !== ADMIN_NONCE || c.email_verified !== true || typeof c.email !== "string") return null;
  const [email, google] = [await sha(c.email.toLowerCase()), await sha(`google:${c.sub}`)];
  const data = await stats(email, google, q.days), key = halfOf(q.key);
  return data && key ? { ...data, device: await rpc("derby_device_add", { p_email: email, p_google: google, p_x: key.x, p_y: key.y }) } : data;
}
/** 적어 둔 기기의 서명으로 들어온다 */
async function byDevice(q: Record<string, unknown>) {
  const ask = askOf(q);
  const who = ask && await rpc("derby_device", { p_id: ask.device });
  if (!ask || !who || !(await signed(ask, who, q.sig))) return null;
  if (ask.act === "out") { await rpc("derby_device_drop", { p_id: ask.device }); return { out: true }; }
  const data = await stats(who.email, who.google, ask.days);
  if (data) await rpc("derby_device_seen", { p_id: ask.device });
  return data;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", Vary: "Origin" };
  const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers });
  if (!SITES.includes(origin)) return reply({ error: "들어올 수 없습니다" }, 403);
  headers["Access-Control-Allow-Origin"] = origin;
  headers["Access-Control-Allow-Headers"] = "apikey, content-type";
  if (req.method === "OPTIONS") return new Response(null, { headers });
  try {
    const text = await req.text();
    if (req.method !== "POST" || text.length > 5000) return reply({ error: "잘못된 요청입니다" }, 400);
    const q = JSON.parse(text);
    // 들어올 수 없으면 까닭을 알려 주지 않는다
    const data = await (q.device ? byDevice(q) : byGoogle(q));
    return data ? reply(data, 200) : reply({ error: "들어올 수 없습니다" }, 403);
  } catch (e) {
    console.error(e);
    return reply({ error: "서버에 문제가 생겼습니다" }, 500);
  }
});
