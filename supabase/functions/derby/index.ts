// 랭킹전 서버. 기록은 받지 않고, 준 시드와 받은 스윙 입력으로 처음부터 다시 계산한다.
// 배포 파일 만들기: npm run server (dist-server/index.js)
import { CONFIG, GOOGLE_CLIENT, isBat } from "../../../src/config";
import { BAT_IDS, kindOf } from "../../../src/bats";
import { powerRules } from "../../../src/power";
import { nameKey, nameProblem } from "../../../src/name";
import { rulesOf } from "../../../src/sim/game";
import { playRanked } from "../../../src/sim/ranked";
import type { SwingInput } from "../../../src/sim/contact";
import { googleSub } from "./google";
import { isFace } from "../../../src/face";
import { earnedFace } from "../../../src/quest";
import { parseEntry } from "../../../src/entry-event";
import { isId, parsePlay } from "../../../src/play-event";
import { parseSite } from "../../../src/site";

declare const Deno: { env: { get(k: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default as string;
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Content-Type": "application/json",
};
/** 화면에 그대로 보여 줄 수 있는 거절 */
class Refuse extends Error {}
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

async function db(path: string, method: string, body?: unknown) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    method, headers: { apikey: KEY, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = r.status === 204 ? null : await r.json();
  if (!r.ok) throw Object.assign(new Error(data.message), { code: data.code });
  return data;
}
const board = (hash: string, power: boolean) => db(power ? "rpc/derby_power_board" : "rpc/derby_board", "POST", { p_token: hash });

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 이 계정으로 로그인한 폰이 함께 쓰는 토큰. 서버 열쇠를 모르면 만들 수 없다 */
// ponytail: 계정마다 토큰이 하나라 폰 하나만 골라 로그아웃시키지는 못한다. 필요해지면 폰별 토큰 표를 둔다
async function accountToken(account: string) {
  const utf = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", utf.encode(KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, utf.encode(account)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-");
}

/** 점검 중에도 들어가는 개발자 계정인가 */
const staff = async (hash: string): Promise<boolean> => !!hash && (await db("rpc/derby_staff", "POST", { p_token: hash })) === true;

async function handle(q: Record<string, unknown>) {
  const token = typeof q.token === "string" && /^[0-9a-f-]{36}$/.test(q.token) ? q.token : null;
  const hash = token ? await sha(token) : "";
  const visitor = isId(q.visitor) ? q.visitor : null;
  if (q.do === "entry") {
    const event = parseEntry(q.event);
    if (!event) throw new Refuse("잘못된 입장 통계입니다");
    await db("rpc/derby_entry", "POST", { p_token: hash, p_visitor: visitor, p_event: event });
    return { recorded: true };
  }
  if (q.do === "play") {
    const play = parsePlay(q.play);
    if (!play) throw new Refuse("잘못된 경기 통계입니다");
    await db("rpc/derby_play", "POST", { p_token: hash, p_visitor: visitor, p_play: play });
    return { recorded: true };
  }
  if (q.do === "stay") {
    if (!visitor || !Number.isInteger(q.secs) || (q.secs as number) < 0 || (q.secs as number) > 300) throw new Refuse("잘못된 시간 통계입니다");
    await db("rpc/derby_stay", "POST", { p_token: hash, p_visitor: visitor, p_secs: q.secs, p_left: q.left === true });
    return { recorded: true };
  }
  if (q.do === "profile") return token ? db("rpc/derby_profile", "POST", { p_token: hash }) : null;
  if (q.do === "peek") {
    const name = String(q.name ?? "").normalize("NFC");
    return name.length >= 2 && name.length <= 8 ? db("rpc/derby_peek", "POST", { p_name: name }) : null;
  }
  if (q.do === "private") {
    if (!token || typeof q.on !== "boolean") throw new Refuse("로그인한 뒤에 바꿀 수 있습니다");
    return { private: await db("rpc/derby_private", "POST", { p_token: hash, p_on: q.on }) };
  }
  if (q.do === "face") {
    if (!token || !isFace(q.face)) throw new Refuse("로그인한 뒤에 바꿀 수 있습니다");
    const p = await db("rpc/derby_profile", "POST", { p_token: hash });
    if (!p || (!p.staff && !earnedFace(q.face, p))) throw new Refuse("도전과제를 이루면 쓸 수 있는 그림입니다");
    return { face: await db("rpc/derby_face", "POST", { p_token: hash, p_face: q.face }) };
  }
  if (q.do === "site") {
    const s = await db("rpc/derby_site", "POST", {});
    return s.doc?.closed?.on ? { ...s, staff: await staff(hash) } : s;
  }
  const power = q.power !== undefined; // 능력 랭킹전
  if (q.do === "board") return board(hash, power);

  // ponytail: 닉네임을 대량으로 만드는 것은 막지 않는다. 악용이 보이면 로그인을 붙이거나 횟수를 제한한다
  if (q.do === "name") {
    const name = String(q.name ?? "").normalize("NFC");
    const problem = nameProblem(name);
    if (problem) throw new Refuse(problem);
    const [old] = token ? await db(`players?token_hash=eq.${hash}&select=name`, "GET") : [];
    if (old && old.name !== name) throw new Refuse("닉네임은 한 번 정하면 바꿀 수 없습니다");
    if (old) return { token, name };
    try {
      const fresh = crypto.randomUUID();
      await db("players", "POST", { name, name_key: nameKey(name), token_hash: await sha(fresh) });
      return { token: fresh, name };
    } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new Refuse("이미 다른 사람이 쓰는 닉네임입니다");
      throw e;
    }
  }

  // 구글 계정에 닉네임과 기록을 잇는다. name이 null이면 닉네임부터 정해야 한다
  if (q.do === "google") {
    const sub = await googleSub(String(q.credential ?? ""), GOOGLE_CLIENT);
    if (!sub) throw new Refuse("구글 로그인을 확인하지 못했습니다. 다시 해 주세요");
    const fresh = await accountToken(`google:${sub}`);
    const r = await db("rpc/derby_google", "POST", { p_google: await sha(`google:${sub}`), p_token: hash, p_new: await sha(fresh) });
    return r ? { ...r, token: fresh } : { name: null };
  }

  // 이미 없는 계정이어도 결과는 같다
  if (q.do === "leave") {
    if (token) await db("rpc/derby_leave", "POST", { p_token: hash });
    return { left: true };
  }

  if (q.rules !== rulesOf(CONFIG)) throw new Refuse("새 버전이 나왔습니다. 화면을 새로고침해 주세요");
  if (power && q.power !== powerRules()) throw new Refuse("새 버전이 나왔습니다. 화면을 새로고침해 주세요");
  if (q.do === "start") {
    // 하던 판은 끝까지 기록되도록 시작할 때만 막는다
    const { doc } = await db("rpc/derby_site", "POST", {}), site = doc && parseSite(doc);
    if (site?.closed.on && !(await staff(hash))) throw new Refuse("지금은 서버 점검 중입니다");
    if (site?.off.includes(power ? "ability" : "ranked")) throw new Refuse(`${power ? "능력전" : "랭킹전"}은 지금 쉬고 있습니다`);
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const run = await db("rpc/derby_start", "POST", { p_token: hash, p_seed: seed });
    if (!run) throw new Refuse("랭킹전은 구글로 로그인해야 할 수 있습니다");
    return { run, seed };
  }
  if (q.do === "finish") {
    if (typeof q.run !== "string" || !/^[0-9a-f-]{36}$/.test(q.run) || !Array.isArray(q.inputs)) throw new Refuse("잘못된 기록입니다");
    const [run] = await db(`runs?id=eq.${q.run}&select=seed,started_at,finished_at,players!inner(token_hash)&players.token_hash=eq.${hash}`, "GET");
    if (!run) throw new Refuse("시작한 기록이 없는 판입니다");
    if (!run.finished_at) {
      const took = Date.now() - Date.parse(run.started_at);
      if (took < 15_000 || took > 3_600_000) throw new Refuse("한 판에 걸린 시간이 맞지 않아 기록하지 않았습니다");
      const inputs = (q.inputs as (SwingInput | null)[]).map((i) => i && { t: i.t, x: i.x, y: i.y, a: i.a, s: i.s });
      if (!isBat(q.bat) || q.bat === "metal") throw new Refuse("랭킹전에서는 나무 배트만 쓸 수 있습니다");
      const skin = power ? BAT_IDS.find((id) => id === q.skin && kindOf(id) === q.bat) : undefined;
      if (power && !skin) throw new Refuse("잘못된 기록입니다");
      let g;
      try { g = playRanked(run.seed, inputs, CONFIG, q.bat, skin); } catch { throw new Refuse("잘못된 기록입니다"); }
      const now = new Date().toISOString();
      const week = await db("rpc/derby_week", "POST", { at: now });
      await db(`runs?id=eq.${q.run}&finished_at=is.null`, "PATCH", { finished_at: now, week, inputs, bat: q.bat, home_runs: g.homeRuns, best: g.best, points: g.points, skin: skin ?? null });
    }
    return board(hash, power);
  }
  throw new Refuse("알 수 없는 요청입니다");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: HEADERS });
  try {
    const text = await req.text();
    if (req.method !== "POST" || text.length > 5000) return reply({ error: "잘못된 요청입니다" }, 400);
    return reply(await handle(JSON.parse(text)));
  } catch (e) {
    if (e instanceof Refuse) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: "서버에 문제가 생겼습니다. 잠시 뒤 다시 해 주세요" }, 500);
  }
});
