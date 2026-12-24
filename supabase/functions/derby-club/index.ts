// 구단 서버: 구단, 채팅, 3연전, 전체 소식. 랭킹 서버와 따로 두어 이것을 고쳐도 랭킹에는 닿지 않는다
// 배포 파일 만들기: npm run server:club (dist-server/club.js)
import { clean, clubKey, clubProblem, ENTRY, REASONS, textProblem } from "../../../src/club";
import { CONFIG, type BatKind } from "../../../src/config";
import { COLORS, MARKS, SHAPES } from "../../../src/crest-list";
import { TIERS } from "../../../src/rank";
import { rulesOf } from "../../../src/sim/game";
import { playClub } from "../../../src/sim/ranked";

declare const Deno: { env: { get(k: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default as string;
const SITES = ["https://gohomrun.pages.dev", "https://homerun-derby-3r3.pages.dev"];
const RULES = rulesOf(CONFIG);
const BATS: BatKind[] = ["standard", "light", "heavy", "torpedo"]; // 금속 배트는 랭킹전처럼 못 쓴다

/** 화면에 그대로 보여 줄 수 있는 거절 */
class Refuse extends Error {}
const BAD = "잘못된 요청입니다";

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** 데이터베이스가 P0001로 던진 말은 사람에게 보여 주려고 적은 거절이다. 나머지는 알려 주지 않는다 */
async function rpc(name: string, body: object) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.status === 204) return null;
  const data = await r.json();
  if (!r.ok) {
    if (data?.code === "P0001") throw new Refuse(data.message);
    throw new Error(`${name} 실패 ${r.status} ${data?.code}`);
  }
  return data;
}

type Q = Record<string, unknown>;
const text = (v: unknown, max: number, name = "") => {
  if (typeof v !== "string") throw new Refuse(BAD);
  const why = textProblem(v, max);
  if (why) throw new Refuse(name ? `${name}: ${why}` : why);
  return clean(v);
};
const int = (v: unknown, lo: number, hi: number) => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < lo || v > hi) throw new Refuse(BAD);
  return v;
};
const word = (v: unknown, r: RegExp) => {
  if (typeof v !== "string" || !r.test(v)) throw new Refuse(BAD);
  return v;
};
const flag = (v: unknown) => {
  if (typeof v !== "boolean") throw new Refuse(BAD);
  return v;
};
const nick = (v: unknown) => word(v, /^[가-힣A-Za-z0-9]{1,12}$/);
const code = (v: unknown) => int(v, 1000, 999999);
const id = (v: unknown) => int(v, 1, Number.MAX_SAFE_INTEGER);
const find = (v: unknown) => (v === undefined || v === "" ? "" : clubKey(word(v, /^[^\p{Cc}]{1,20}$/u)));
const seeds = () => [...crypto.getRandomValues(new Uint32Array(3))];
/** 이름을 뺀 구단의 모양 */
const shape = (q: Q) => ({
  say: text(q.say, 30, "소개"), shape: int(q.shape, 0, SHAPES.length - 1), mark: int(q.mark, 0, MARKS.length - 1), color: int(q.color, 0, COLORS.length - 1),
  entry: Object.hasOwn(ENTRY, String(q.entry)) ? String(q.entry) : word(null, /./), tier: int(q.tier, 0, TIERS.length - 1),
});

const DO: Record<string, (q: Q, t: string) => Promise<unknown>> = {
  home: (_, t) => rpc("club_home", { p_token: t }),
  list: (q, t) => rpc("club_list", { p_token: t, p_q: find(q.q) }),
  look: (q) => rpc("club_look", { p_code: code(q.code), p_key: q.key ? word(q.key, /^[0-9a-f]{12}$/) : "" }),
  league: (_, t) => rpc("club_league", { p_token: t }),
  clap: (q, t) => rpc("club_clap", { p_token: t, p_key: word(q.key, /^(run|bat|series|club):[0-9a-f-]{1,36}$/) }),
  make(q, t) {
    const why = clubProblem(typeof q.name === "string" ? q.name : "");
    if (why) throw new Refuse(why);
    const name = clean(q.name as string);
    return rpc("club_make", { p_token: t, p: { ...shape(q), name, key: clubKey(name) } });
  },
  edit: (q, t) => rpc("club_edit", { p_token: t, p: shape(q) }),
  join: (q, t) => rpc("club_join", { p_token: t, p_code: code(q.code), p_key: q.key ? word(q.key, /^[0-9a-f]{12}$/) : "" }),
  unask: (q, t) => rpc("club_drop_ask", { p_token: t, p_code: code(q.code) }),
  answer: (q, t) => rpc("club_answer", { p_token: t, p_name: nick(q.name), p_ok: flag(q.ok) }),
  leave: (_, t) => rpc("club_leave", { p_token: t }),
  kick: (q, t) => rpc("club_kick", { p_token: t, p_name: nick(q.name) }),
  boss: (q, t) => rpc("club_boss", { p_token: t, p_name: nick(q.name) }),
  chat: (q, t) => rpc("club_chat", { p_token: t, p_after: int(q.after, 0, Number.MAX_SAFE_INTEGER) }),
  async say(q, t) {
    const s = text(q.text, 100);
    if (!s) throw new Refuse("할 말을 적어 주세요");
    await rpc("club_say", { p_token: t, p_text: s });
    return rpc("club_chat", { p_token: t, p_after: int(q.after, 0, Number.MAX_SAFE_INTEGER) });
  },
  hide: (q, t) => rpc("club_hide", { p_token: t, p_name: nick(q.name), p_on: flag(q.on) }),
  async report(q, t) {
    await rpc("club_report", { p_token: t, p_chat: q.chat === undefined ? null : id(q.chat), p_name: q.name === undefined ? null : nick(q.name), p_code: q.code === undefined ? null : code(q.code), p_reason: int(q.reason, 0, REASONS.length - 1) });
    return { done: true };
  },
  foes: (q, t) => rpc("club_foes", { p_token: t, p_q: find(q.q) }),
  call: (q, t) => rpc("club_call", { p_token: t, p_code: code(q.code), p_say: text(q.say, 20, "한마디") }),
  reply: (q, t) => rpc("club_reply", { p_token: t, p_id: id(q.id), p_ok: flag(q.ok), p_seeds: seeds() }),
  practice: (_, t) => rpc("club_practice", { p_token: t, p_seeds: seeds() }),
  quit: (q, t) => rpc("club_quit", { p_token: t, p_id: id(q.id), p_lose: flag(q.lose) }),
  bat(q, t) {
    if (q.rules !== RULES) throw new Refuse("새 버전이 나왔습니다. 새로고침한 뒤 다시 해 주세요");
    return rpc("club_bat", { p_token: t });
  },
  /** 폰이 보낸 홈런 수는 받지 않는다. 시드와 스윙만으로 다시 계산한다 */
  async swung(q, t) {
    if (q.rules !== RULES) throw new Refuse("새 버전이 나왔습니다. 새로고침한 뒤 다시 해 주세요");
    const run = word(q.id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    if (!Array.isArray(q.inputs) || !BATS.includes(q.bat as BatKind)) throw new Refuse(BAD);
    const open = await rpc("club_open_bat", { p_token: t, p_id: run });
    if (!open) throw new Refuse("시작한 기록이 없는 타석입니다");
    if (!open.done && (open.took < 15 || open.took > 3600)) throw new Refuse("시간이 맞지 않아 기록하지 못했습니다");
    let g;
    try { g = playClub(open.seed, q.inputs, CONFIG, q.bat as BatKind); } catch { throw new Refuse("기록을 확인하지 못했습니다"); }
    return rpc("club_swung", { p_token: t, p_id: run, p_hr: g.homeRuns, p_best: g.best, p_inputs: q.inputs });
  },
};
/** 점검 중에는 읽는 것도 막는다. 개발자 계정은 들어온다 */
async function shut(t: string) {
  const now = await rpc("derby_site", {});
  const c = now?.doc?.closed;
  return !!c?.on && !(await rpc("derby_staff", { p_token: t }));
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
    const body = await req.text();
    if (req.method !== "POST" || body.length > 5000) return reply({ error: BAD }, 400);
    let q: Q;
    try { q = JSON.parse(body); } catch { return reply({ error: BAD }, 400); }
    if (!q || typeof q !== "object" || typeof q.do !== "string" || !Object.hasOwn(DO, q.do)) return reply({ error: BAD }, 400);
    const token = typeof q.token === "string" && q.token && q.token.length <= 200 ? await sha(q.token) : "";
    if (q.do !== "chat" && (await shut(token))) return reply({ error: "지금은 점검 중입니다" }, 400);
    return reply(await DO[q.do](q, token), 200);
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "서버에 문제가 생겼습니다" }, 500);
  }
});
