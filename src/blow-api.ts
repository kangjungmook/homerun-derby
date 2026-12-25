import { KEY, PROJECT } from "./api";
import { BLOW, type Blow } from "./blow";
import { load } from "./store";

/** "모았다가 한 방"의 이번 주 순위. 한 사람의 가장 먼 한 번만 센다. next는 바로 위 사람 */
export interface FarRank { rank: number; name: string; far: number }
export interface FarBoard { top: FarRank[]; me: FarRank | null; next: FarRank | null; people: number }

async function call<T>(body: object): Promise<T> {
  let r: Response, data: { error?: string };
  try {
    r = await fetch(`https://${PROJECT}.supabase.co/functions/v1/derby-blow`, {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ ...body, v: BLOW.v, token: load("token", "") }),
    });
    data = await r.json();
  } catch { throw new Error("서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요"); }
  if (!r.ok) throw new Error(data.error ?? "서버에 문제가 생겼습니다");
  return data as T;
}
export const farBoard = () => call<FarBoard>({ do: "board" });
export const startBlow = () => call<{ run: string }>({ do: "start" }).then((r) => r.run);
export const finishBlow = (run: string, blows: Blow[]) => call<FarBoard>({ do: "finish", run, blows });
