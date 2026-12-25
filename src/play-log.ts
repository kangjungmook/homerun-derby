import { countDay } from "./daily";
import { KEY, PROJECT } from "./api";
import type { Level } from "./config";
import { isId, newId, type PlayEvent, type PlayMode } from "./play-event";
import { count } from "./feats";
import { grow, type Grown } from "./profile";
import { load, save, settings } from "./store";
import type { Use } from "./use-event";

/** 로그인하지 않아도 한 명으로 세기 위한 무작위 번호. 탈퇴하면 새로 만든다 */
export function visitor(): string {
  const old = load<unknown>("visitor", null);
  if (isId(old)) return old;
  const id = newId();
  save("visitor", id);
  return id;
}

let now: { id: string; mode: PlayMode; level: Level; way: "up" | "aim" | null } | null = null;

function send(e: Partial<PlayEvent>) {
  if (import.meta.env.DEV || !now) return; // 만드는 중에 한 판은 세지 않는다
  void fetch(`https://${PROJECT}.supabase.co/functions/v1/derby`, {
    method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, keepalive: true,
    body: JSON.stringify({ do: "play", token: load("token", ""), visitor: visitor(), play: { ...now, done: false, homers: null, best: null, won: null, ...e } }),
  }).catch(() => {}); // 통계를 못 보내도 경기는 그대로 간다
}

/** 경기가 시작됐다 */
export function playStart(mode: PlayMode, level: Level) {
  now = { id: newId(), mode, level, way: mode === "save" || mode === "swing" ? null : settings.way || null };
  send({});
}
/** 경기를 끝까지 했다. 오른 경험치를 준다. 도중에 나가면 부르지 않으므로 끝나지 않은 판으로 남는다 */
export function playEnd(e: Partial<Pick<PlayEvent, "homers" | "best" | "won" | "ab" | "hits">> = {}): Grown | null {
  if (!now) return null;
  send({ ...e, done: true });
  now = null;
  count(e);
  countDay(e);
  return grow(e);
}
/** 던진 구종, 산 것, 받은 보상의 개수를 센다. 누구인지는 보내지 않는다 */
export function used(uses: Use[]) {
  if (import.meta.env.DEV || !uses.length) return;
  void fetch(`https://${PROJECT}.supabase.co/functions/v1/derby-use`, {
    method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, keepalive: true, body: JSON.stringify(uses),
  }).catch(() => {});
}
