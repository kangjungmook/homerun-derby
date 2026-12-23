// 개발자 페이지 서버. 구글 증표를 요청마다 확인하고, 관리자 표에 있는 사람에게만 통계를 준다. 읽기만 한다.
// 배포 파일 만들기: npm run server:admin (dist-server/admin.js)
import { ADMIN_NONCE, GOOGLE_CLIENT } from "../../../src/config";
import { googleClaims } from "../derby/google";

declare const Deno: { env: { get(k: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default as string;
const SITES = ["https://gohomrun.pages.dev", "https://homerun-derby-3r3.pages.dev"];

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 관리자가 아니면 이유를 알려 주지 않고 null */
async function stats(q: Record<string, unknown>) {
  const c = await googleClaims(String(q.credential ?? ""), GOOGLE_CLIENT);
  // 게임에서 로그인할 때 받은 증표로는 들어올 수 없다
  if (!c || c.nonce !== ADMIN_NONCE || c.email_verified !== true || typeof c.email !== "string") return null;
  const r = await fetch(`${URL_}/rest/v1/rpc/derby_admin`, {
    method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_email: await sha(c.email.toLowerCase()), p_google: await sha(`google:${c.sub}`), p_days: [1, 7, 30, 90].includes(q.days as number) ? q.days : 30 }),
  });
  if (!r.ok) throw new Error(`통계 조회 실패 ${r.status}`);
  return r.json();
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
    const data = await stats(JSON.parse(text));
    return data ? reply(data, 200) : reply({ error: "들어올 수 없습니다" }, 403);
  } catch (e) {
    console.error(e);
    return reply({ error: "서버에 문제가 생겼습니다" }, 500);
  }
});
