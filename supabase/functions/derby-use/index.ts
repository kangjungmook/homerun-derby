// 새로 넣은 것을 얼마나 쓰는지 개수만 더하는 서버. 랭킹 서버와 따로 두어 이것을 고쳐도 랭킹에는 닿지 않는다
// 배포 파일 만들기: npm run server:use (dist-server/use.js)
import { parseUses } from "../../../src/use-event";

declare const Deno: { env: { get(k: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default as string;
const SITES = ["https://gohomrun.pages.dev", "https://homerun-derby-3r3.pages.dev"];

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  if (!SITES.includes(origin)) return new Response(null, { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "apikey, content-type", Vary: "Origin" };
  const say = (status: number) => new Response(null, { status, headers });
  if (req.method === "OPTIONS") return say(204);
  try {
    const text = await req.text();
    const uses = req.method === "POST" && text.length <= 2000 ? parseUses(JSON.parse(text)) : null;
    if (!uses) return say(400);
    const r = await fetch(`${URL_}/rest/v1/rpc/derby_use`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_uses: uses }) });
    return say(r.ok ? 204 : 500);
  } catch {
    return say(400);
  }
});
