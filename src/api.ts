import { CONFIG } from "./config";
import type { BatKind } from "./config";
import type { SwingInput } from "./sim/contact";
import { rulesOf } from "./sim/game";
import { load, save } from "./store";

export const PROJECT = "taglvsjsbbxydyguidbs";
const ENDPOINT = `https://${PROJECT}.supabase.co/functions/v1/derby`;
export const KEY = "sb_publishable_0e33I6iouoQRvWZ_07RKBw_0bAVhPvg"; // 공개용 키. 표에는 닿지 못한다

export interface Rank { rank: number; name: string; hr: number; best: number }
export interface Board { week: string; name: string | null; top: Rank[]; me: Rank | null; champion: Rank | null }

async function call<T>(body: object): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const r = await fetch(ENDPOINT, {
      method: "POST", headers: { apikey: KEY }, signal: stop.signal,
      body: JSON.stringify({ ...body, token: load("token", ""), rules: rulesOf(CONFIG) }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error ?? "서버에 문제가 생겼습니다");
    return data;
  } catch (e) {
    // 서버가 준 문구가 아니면 연결 문제다
    if (e instanceof TypeError || e instanceof SyntaxError || stop.signal.aborted) throw new Error("서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const board = () => call<Board>({ do: "board" });
export const start = () => call<{ run: string; seed: number }>({ do: "start" });
export const finish = (run: string, inputs: (SwingInput | null)[], bat: BatKind) => call<Board>({ do: "finish", run, inputs, bat });
export async function rename(name: string) {
  const r = await call<{ token: string; name: string }>({ do: "name", name });
  save("token", r.token);
  save("name", r.name);
  return r.name;
}
