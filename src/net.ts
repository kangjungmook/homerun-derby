import type { RealtimeChannel } from "@supabase/realtime-js";
import { KEY, PROJECT } from "./api";

/** 두 폰을 잇는 줄. 방 번호를 아는 사람만 들어온다. 끊기면 라이브러리가 알아서 다시 잇는다 */
export async function openRoom(room: string, hear: (m: unknown) => void, state: (on: boolean) => void) {
  // 대결할 때만 받는다. 첫 화면을 느리게 하지 않는다
  const { RealtimeClient } = await import("@supabase/realtime-js");
  const client = new RealtimeClient(`wss://${PROJECT}.supabase.co/realtime/v1`, { params: { apikey: KEY } });
  let on = false;
  const channel: RealtimeChannel = client.channel(`derby-${room}`);
  channel.on("broadcast", { event: "say" }, (m) => hear(m.payload));
  channel.subscribe((s) => state((on = s === "SUBSCRIBED")));
  return {
    send: (payload: object) => void (on && channel.send({ type: "broadcast", event: "say", payload })),
    /** 화면을 벗어난 사이 끊겼으면 바로 다시 잇는다 */
    wake: () => { if (!client.isConnected()) client.connect(); },
    // 작별 인사가 나갈 틈을 준다
    close: () => void setTimeout(() => { on = false; client.disconnect(); }, 400),
  };
}
export type Room = Awaited<ReturnType<typeof openRoom>>;

/** 헷갈리는 글자를 뺀 방 번호 */
export const newRoom = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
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
