// 개발자 페이지 서버. 구글 증표나 기기의 서명을 요청마다 확인하고, 관리자 표에 있는 사람에게만 통계를 준다.
// 배포 파일 만들기: npm run server:admin (dist-server/admin.js)
import { ADMIN_NONCE, GOOGLE_CLIENT } from "../../../src/config";
import { changes, parseSite, PLAIN } from "../../../src/site";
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
async function stats(email: string, google: string, days: unknown) {
  const p_days = [1, 7, 30, 90].includes(days as number) ? days : 30;
  const data = await rpc("derby_admin", { p_email: email, p_google: google, p_days });
  return data && { ...data, more: await rpc("derby_admin_more", { p_days }), live: await rpc("derby_online", {}), ways: await rpc("derby_ways", { p_days }) };
}
/** 지금 접속한 사람만. 페이지가 열려 있는 동안 자주 부르므로 통계는 다시 세지 않는다 */
const live = async (email: string, google: string) => (await rpc("derby_is_admin", { p_email: email, p_google: google })) ? rpc("derby_online", {}) : null;
/** 화면에 그대로 보여 줄 수 있는 거절. 들어온 사람에게만 준다 */
class Refuse extends Error {}
/** 바꾸는 요청. 관리자인지는 바꾸는 함수가 표를 보고 다시 확인하므로, 아니면 아무것도 바뀌지 않고 null이 온다 */
async function change(email: string, google: string, act: unknown, text: string) {
  if (!(await rpc("derby_is_admin", { p_email: email, p_google: google }))) return null;
  let v;
  try { v = JSON.parse(text) ?? {}; } catch { throw new Refuse("잘못된 요청입니다"); }
  if (act === "hide") {
    if (!Number.isSafeInteger(v.id) || typeof v.on !== "boolean") throw new Refuse("잘못된 요청입니다");
    return rpc("derby_hide", { p_email: email, p_google: google, p_player: v.id, p_on: v.on });
  }
  if (act === "judge") {
    if (!Number.isSafeInteger(v.id) || !["ok", "drop", "mute", "rename"].includes(v.did)) throw new Refuse("잘못된 요청입니다");
    return rpc("club_judge", { p_email: email, p_google: google, p_id: v.id, p_did: v.did });
  }
  const next = parseSite(v.site);
  if (!next || !Number.isInteger(v.rev)) throw new Refuse("적은 내용을 다시 확인해 주세요");
  const now = await rpc("derby_site", {}), what = changes((now.doc && parseSite(now.doc)) ?? PLAIN, next);
  if (now.rev !== v.rev) throw new Refuse("다른 창에서 먼저 바꿨습니다. 새로고침한 뒤 다시 해 주세요");
  if (!what.length) return { rev: now.rev };
  const r = await rpc("derby_site_save", { p_email: email, p_google: google, p_rev: v.rev, p_doc: next, p_what: what });
  if (r?.stale) throw new Refuse("다른 창에서 먼저 바꿨습니다. 새로고침한 뒤 다시 해 주세요");
  return r;
}

/** 구글 증표로 들어온다. 자동 로그인을 골랐으면 이 기기의 공개 열쇠를 적어 둔다 */
async function byGoogle(q: Record<string, unknown>) {
  const c = await googleClaims(String(q.credential ?? ""), GOOGLE_CLIENT);
  // 게임에서 로그인할 때 받은 증표로는 들어올 수 없다
  if (!c || c.nonce !== ADMIN_NONCE || c.email_verified !== true || typeof c.email !== "string") return null;
  const [email, google] = [await sha(c.email.toLowerCase()), await sha(`google:${c.sub}`)];
  if (q.act === "live") return live(email, google);
  if (q.act !== undefined) return (q.act === "set" || q.act === "hide" || q.act === "judge") && typeof q.text === "string" ? change(email, google, q.act, q.text) : null;
  const data = await stats(email, google, q.days), key = halfOf(q.key);
  return data && key ? { ...data, device: await rpc("derby_device_add", { p_email: email, p_google: google, p_x: key.x, p_y: key.y }) } : data;
}
/** 적어 둔 기기의 서명으로 들어온다 */
async function byDevice(q: Record<string, unknown>) {
  const ask = askOf(q);
  const who = ask && await rpc("derby_device", { p_id: ask.device });
  if (!ask || !who || !(await signed(ask, who, q.sig))) return null;
  if (ask.act === "out") { await rpc("derby_device_drop", { p_id: ask.device }); return { out: true }; }
  if (ask.act === "live") return live(who.email, who.google);
  if (ask.text !== undefined) return change(who.email, who.google, ask.act, ask.text);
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
    if (req.method !== "POST" || text.length > 9000) return reply({ error: "잘못된 요청입니다" }, 400);
    const q = JSON.parse(text);
    // 들어올 수 없으면 까닭을 알려 주지 않는다
    const data = await (q.device ? byDevice(q) : byGoogle(q));
    return data ? reply(data, 200) : reply({ error: "들어올 수 없습니다" }, 403);
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "서버에 문제가 생겼습니다" }, 500);
  }
});
