import type { RealtimeChannel } from "@supabase/realtime-js";
import { KEY, PROJECT } from "./api";
import type { Mode } from "./match";
import { nameProblem } from "./name";

// 대결할 때만 받는다. 첫 화면을 느리게 하지 않는다
async function dial() {
  const { RealtimeClient } = await import("@supabase/realtime-js");
  return new RealtimeClient(`wss://${PROJECT}.supabase.co/realtime/v1`, { params: { apikey: KEY } });
}

/** 방 목록의 한 줄. 비밀번호를 건 방의 id로는 들어갈 수 없다. 비밀번호를 섞어야 진짜 방 번호가 나온다 */
export interface Listed { id: string; name: string; mode: Mode; lock: boolean; busy: boolean; power: boolean }
const LOBBY = `derby-lobby${import.meta.env?.DEV ? "-dev" : ""}`; // 개발하며 만든 방이 진짜 목록에 뜨지 않게 한다

/** 지금 열린 방. 아무나 적어 넣을 수 있는 값이라 모양이 맞는 것만 받는다. 들어갈 수 있는 방이 먼저다 */
export function roomsIn(state: Record<string, unknown[]>): Listed[] {
  const all = new Map<string, Listed>();
  for (const raw of Object.values(state).flat()) {
    const r = raw as Partial<Listed> | null;
    if (all.size >= 60) break;
    if (!r || typeof r.id !== "string" || !isRoom(r.id) || (r.mode !== "derby" && r.mode !== "real")) continue;
    all.set(r.id, { id: r.id, name: typeof r.name === "string" && !nameProblem(r.name) ? r.name : "손님", mode: r.mode, lock: r.lock === true, busy: r.busy === true, power: r.power === true && r.mode === "derby" });
  }
  return [...all.values()].sort((a, b) => Number(a.busy) - Number(b.busy));
}

/** 이만큼 이어지지 않아야 문제로 본다. 잠깐 끊긴 것은 저절로 다시 이어진다 */
const PATIENCE_MS = 8000;

/** 방 목록을 지켜본다. 방이 생기고 없어질 때마다 부르고, 한참 이어지지 않으면 null을 준다. 그 뒤에도 새로 걸어 보다가 이어지면 다시 부른다 */
export function watchRooms(seen: (rooms: Listed[] | null) => void): () => void {
  let hang = () => {};
  let turn = 0; // 늦게 온 예전 연결의 말을 듣지 않는다
  let late: ReturnType<typeof setTimeout> | undefined;
  const wait = () => void (late ??= setTimeout(() => {
    seen(null);
    start();
  }, PATIENCE_MS));
  const quit = () => {
    turn++;
    clearTimeout(late);
    late = undefined;
    hang();
    hang = () => {};
  };
  function start() {
    quit();
    const mine = turn;
    wait();
    void dial().then((client) => {
      if (mine !== turn) return;
      const channel = client.channel(LOBBY);
      channel.on("presence", { event: "sync" }, () => {
        if (mine !== turn) return;
        clearTimeout(late);
        late = undefined;
        seen(roomsIn(channel.presenceState()));
      });
      channel.subscribe((s) => { if (mine === turn && (s === "CHANNEL_ERROR" || s === "TIMED_OUT")) wait(); });
      const wake = () => { if (!document.hidden && !client.isConnected()) client.connect(); };
      document.addEventListener("visibilitychange", wake);
      hang = () => {
        document.removeEventListener("visibilitychange", wake);
        void client.disconnect();
      };
    }, () => {}); // 파일을 못 받았으면 기다렸다 다시 건다
  }
  start();
  addEventListener("online", start);
  return () => {
    removeEventListener("online", start);
    quit();
  };
}

/** 두 폰을 잇는 줄. 방 번호를 아는 사람만 들어온다. 끊기면 라이브러리가 알아서 다시 잇는다 */
export async function openRoom(room: string, hear: (m: unknown) => void, state: (on: boolean) => void, listing?: () => Listed) {
  const client = await dial();
  let on = false;
  const channel: RealtimeChannel = client.channel(`derby-${room}`);
  channel.on("broadcast", { event: "say" }, (m) => hear(m.payload));
  channel.subscribe((s) => state((on = s === "SUBSCRIBED")));
  // 방을 연 사람은 이어져 있는 동안 목록에 보인다. 끊기면 저절로 빠진다
  const lobby = listing && client.channel(LOBBY);
  let listed = false;
  const list = () => { if (listed) void lobby!.track(listing!()); };
  lobby?.subscribe((s) => {
    listed = s === "SUBSCRIBED";
    list();
  });
  return {
    /** 목록에 적힌 내 방을 고쳐 쓴다 */
    list,
    send: (payload: object) => void (on && channel.send({ type: "broadcast", event: "say", payload })),
    /** 화면을 벗어난 사이 끊겼으면 바로 다시 잇는다 */
    wake: () => { if (!client.isConnected()) client.connect(); },
    // 작별 인사가 나갈 틈을 준다
    close: () => void setTimeout(() => { on = false; client.disconnect(); }, 400),
  };
}
export type Room = Awaited<ReturnType<typeof openRoom>>;

/** 헷갈리는 글자를 뺀 방 번호 */
export const newRoom = () => spell(crypto.getRandomValues(new Uint8Array(10)));
const spell = (bytes: Uint8Array) => Array.from(bytes, (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
/** 비밀번호를 건 방의 진짜 번호. 비밀번호가 다르면 아무도 없는 방이 나온다 */
export const lockRoom = async (id: string, key: string) =>
  spell(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}/${key}`))).slice(0, 10));
export const isKey = (s: string) => /^\d{4}$/.test(s);
export const isRoom = (s: string | null): s is string => !!s && /^[a-z2-9]{10}$/.test(s);

/** 초대 링크를 보낸다. 공유 창이 없으면 복사한다. 돌려주는 말은 화면에 보인다 */
export async function invite(url: string): Promise<string> {
  if (navigator.share) {
    try {
      await navigator.share({ title: "홈런 더비", text: "야구 한 판 하자", url });
      return "친구가 들어오면 바로 시작합니다";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "링크를 복사했습니다. 친구에게 붙여 넣어 보내세요";
  } catch {
    return `이 주소를 친구에게 보내세요: ${url}`; // https가 아니거나 복사가 막힌 브라우저
  }
}

/** 구단 채팅에 새 글이 있다는 신호. 줄 이름은 구단원만 서버에서 받는다. 글은 싣지 않는다 */
export async function hearPing(name: string, hear: () => void): Promise<{ ping(): void; close(): void }> {
  const client = await dial();
  const channel = client.channel(`derby-club-${name}`);
  channel.on("broadcast", { event: "ping" }, hear);
  channel.subscribe();
  const wake = () => { if (!document.hidden && !client.isConnected()) client.connect(); };
  document.addEventListener("visibilitychange", wake);
  return {
    ping: () => void channel.send({ type: "broadcast", event: "ping", payload: {} }),
    close() {
      document.removeEventListener("visibilitychange", wake);
      void client.disconnect();
    },
  };
}
