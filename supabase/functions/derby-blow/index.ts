// "모았다가 한 방"의 주간 거리 순위 서버. 랭킹 서버와 따로 두어 이것을 고쳐도 랭킹에는 닿지 않는다
// 폰의 센서 값은 진짜인지 확인할 수 없다. 거리는 여기서 다시 계산하고, 있을 수 없는 값과 너무 빨리 끝난 판만 막는다
// 배포 파일 만들기: npm run server:blow (dist-server/blow.js)
import { BLOW, blowFar, parseBlows, shortest } from "../../../src/blow";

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
  return r.json();
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  if (!SITES.includes(origin)) return new Response(null, { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "apikey, content-type", "Content-Type": "application/json", Vary: "Origin" };
  const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  const no = (error: string, status = 400) => say(status, { error });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  try {
    const text = await req.text();
    if (req.method !== "POST" || text.length > 2000) return no("잘못된 요청입니다");
    let q: Record<string, unknown>;
    try { q = JSON.parse(text); } catch { return no("잘못된 요청입니다"); }
    if (!q || typeof q !== "object") return no("잘못된 요청입니다");
    if (q.v !== BLOW.v) return no("게임이 업데이트되었습니다. 새로고침해 주세요");
    const token = typeof q.token === "string" && q.token.length > 0 && q.token.length <= 200 ? await sha(q.token) : "";
    if (q.do === "board") return say(200, await rpc("blow_board", { p_token: token }));
    if (!token) return no("구글 로그인이 필요합니다", 401);
    if (q.do === "start") {
      const run = await rpc("blow_start", { p_token: token });
      return run ? say(200, { run }) : no("구글 로그인이 필요합니다", 401);
    }
    if (q.do !== "finish" || typeof q.run !== "string" || !/^[0-9a-f-]{36}$/.test(q.run)) return no("잘못된 요청입니다");
    const blows = parseBlows(q.blows), far = blows ? blowFar(blows) : 0;
    if (!blows || !far) return no("잘못된 기록입니다");
    const b = await rpc("blow_finish", { p_token: token, p_run: q.run, p_far: far, p_least: Math.round(shortest(blows)) });
    return b ? say(200, b) : no("이번 기록은 순위에 올리지 못했습니다");
  } catch (e) {
    console.error((e as Error).message);
    return no("서버에 문제가 생겼습니다", 500);
  }
});
