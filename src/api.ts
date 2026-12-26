import { CONFIG } from "./config";
import type { BatId } from "./bats";
import type { BatKind } from "./config";
import { powerRules } from "./power";
import type { SwingInput } from "./sim/contact";
import type { Profile } from "./profile";
import { rulesOf } from "./sim/game";
import { load, save } from "./store";

export const PROJECT = "taglvsjsbbxydyguidbs";
const ENDPOINT = `https://${PROJECT}.supabase.co/functions/v1/derby`;
export const KEY = "sb_publishable_0e33I6iouoQRvWZ_07RKBw_0bAVhPvg"; // 공개용 키. 표에는 닿지 못한다

/** 이번 주에 점수가 가장 높은 한 판. rp는 티어 포인트이고 능력 랭킹전에는 없다 */
export interface Rank { rank: number; name: string; pts: number; hr: number; best: number; rp?: number; skin?: BatId }
export interface Board { week: string; name: string | null; top: Rank[]; me: Rank | null; champion: Rank | null; kings?: King[];
  /** 능력 랭킹전에는 없다. season은 이번 시즌의 첫날, rp는 내 티어 포인트, gain은 마지막 판에 오르내린 포인트, runs는 이번 시즌에 친 판 */
  season?: string; rp?: number; runs?: number | null; gain?: number | null;
  /** 랭킹전의 순위. 이번 시즌의 티어 포인트 순서와 그 안의 내 자리다. top은 이번 주에 가장 잘 친 한 판의 순서라서 최고 기록에만 쓴다 */
  tiers?: Seat[]; seat?: number | null;
  /** 이번 주 랭킹전에서 가장 멀리 보낸 공의 순위와 그 안의 내 자리. 능력 랭킹전에는 없다 */
  fars?: Far[]; far?: Far | null }
/** hr: 그 공을 친 판의 홈런 */
export interface Far { rank: number; name: string; far: number; hr: number }
export interface Seat { rank: number; name: string; rp: number }
/** 능력 랭킹전에서 이 배트로 이번 주 가장 높은 점수를 낸 사람 */
export interface King { skin: BatId; name: string; pts: number }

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

/** 능력 랭킹전이면 능력의 규칙이 서버와 같은지도 견준다 */
const able = (power: boolean) => (power ? { power: powerRules() } : {});
export const board = (power: boolean) => call<Board>({ do: "board", ...able(power) });
export const start = (power: boolean) => call<{ run: string; seed: number }>({ do: "start", ...able(power) });
/** skin: 능력 랭킹전이면 쓴 배트 */
export const finish = (run: string, inputs: (SwingInput | null)[], bat: BatKind, skin?: BatId) => call<Board>({ do: "finish", run, inputs, bat, ...able(!!skin), ...(skin && { skin }) });
/** 내 지금까지 기록. 서버에 없는 계정이면 null */
export const profile = () => call<Profile | null>({ do: "profile" });
/** 남의 프로필. 비공개면 private만 온다. 없는 사람이면 null */
export const peek = (name: string) => call<Profile | { private: true } | null>({ do: "peek", name });
/** 내 프로필을 남에게 보일지 정한다 */
export const hideProfile = (on: boolean) => call<{ private: boolean | null }>({ do: "private", on });
/** 내 프로필 그림을 정한다 */
export const pickFace = (face: number) => call<{ face: number | null }>({ do: "face", face });
/** 구글 계정으로 로그인한다. 이 계정에 닉네임이 아직 없으면 null */
export async function google(credential: string) {
  const r = await call<{ token: string; name: string; merged: boolean } | { name: null }>({ do: "google", credential });
  if (r.name === null) logout(); // 다른 계정에 이어진 닉네임이 이 폰에 남아 있었을 수 있다
  else {
    save("token", r.token);
    save("name", r.name);
    save("google", true);
  }
  return r.name === null ? null : r;
}
/** 계정 탈퇴. 서버의 닉네임과 기록을 지운다 */
export async function leave() {
  await call({ do: "leave" });
  save("visitor", null); // 다음부터는 다른 사람으로 센다
  logout();
}
export function logout() {
  for (const k of ["token", "name"]) save(k, "");
  save("google", false);
}
export async function rename(name: string) {
  const r = await call<{ token: string; name: string }>({ do: "name", name });
  save("token", r.token);
  save("name", r.name);
  return r.name;
}
