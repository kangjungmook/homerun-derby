import { KEY, PROJECT } from "./api";
import { CONFIG, type BatKind } from "./config";
import type { SwingInput } from "./sim/contact";
import { rulesOf } from "./sim/game";
import { load } from "./store";

export interface Club { code: number; name: string; say: string; shape: number; mark: number; color: number; entry: "open" | "ask" | "invite"; tier: number; n: number; won: number; lost: number; drew: number; rating: number; gone: boolean }
export interface Man { name: string; face: number | null; rp: number; boss: boolean; me: boolean; ago: number; off: boolean; hr: number }
/** 한 구단의 눈으로 본 3연전. scores의 앞이 우리 점수, them이 없으면 연습 구단 */
export interface Series { id: number; state: "asked" | "on" | "done" | "off"; practice: boolean; day: string; game: number; left: number | null; over: boolean; quit?: "us" | "them" | null; them: Club | null; scores: [number, number][];
  bats: { name: string; face: number | null; hr: number | null }[]; mine: { tries: number; done: boolean; hr: number | null } | null; did: number; mvp: { name: string; face: number | null; hr: number } | null; past: [number, number] | null }
export interface Mine extends Club { boss: boolean; invite: string; ping: string; rank: number; chat: number; men: Man[]; asks: { name: string; face: number | null; rp: number }[]; calls: { id: number; say: string; club: Club }[]; sent: { id: number; club: Club }[]; series: Series | null; last: Series | null }
export interface Home { me: string; rp: number; club: Mine | null; asked: number[] }
export interface Listed extends Club { today: number; ago: number }
export interface Looked extends Club { key: boolean; men: { name: string; face: number | null; rp: number; boss: boolean }[] }
export interface Foe extends Club { past: [number, number]; busy: boolean }
export interface Line { id: number; text: string; at: string; name: string | null; face: number | null; me: boolean | null; boss: boolean | null; news: { k: string; name?: string; them?: string; hr?: number; us?: number; w?: number[]; quit?: boolean } & { them?: string | number } | null }
export interface News { key: string; k: "far" | "bat" | "end" | "new"; at: string; who: string | null; face: number | null; a: Club | null; b: Club | null; v: number | null; w: [number, number] | null; claps: number; mine: boolean }
export interface League { top: (Club & { rank: number; mine: boolean })[]; feed: News[] }
/** 받은 타석. us와 them은 지금 점수, low는 우리 구단에서 세 번째로 많이 친 홈런 */
export interface AtBat { id: string; seed: number; us: number; them: number; low: number }
export interface Shape { say: string; shape: number; mark: number; color: number; entry: string; tier: number }

async function call<T>(what: string, body: object = {}): Promise<T> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const r = await fetch(`https://${PROJECT}.supabase.co/functions/v1/derby-club`, { method: "POST", headers: { apikey: KEY }, signal: stop.signal, body: JSON.stringify({ do: what, token: load("token", ""), ...body }) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error ?? "서버에 문제가 생겼습니다");
    return data;
  } catch (e) {
    if (e instanceof TypeError || e instanceof SyntaxError || stop.signal.aborted) throw new Error("서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요");
    throw e;
  } finally { clearTimeout(timer); }
}
const rules = () => rulesOf(CONFIG);
export const home = () => call<Home>("home");
export const list = (q = "") => call<Listed[]>("list", { q });
export const look = (code: number, key = "") => call<Looked | null>("look", { code, key });
export const league = () => call<League>("league");
export const clap = (key: string) => call<number>("clap", { key });
export const make = (name: string, s: Shape) => call<Home>("make", { ...s, name });
export const edit = (s: Shape) => call<Home>("edit", s);
export const join = (code: number, key = "") => call<Home>("join", { code, key });
export const unask = (code: number) => call<Home>("unask", { code });
export const answer = (name: string, ok: boolean) => call<Home>("answer", { name, ok });
export const leave = () => call<Home>("leave");
export const kick = (name: string) => call<Home>("kick", { name });
export const boss = (name: string) => call<Home>("boss", { name });
export const chat = (after: number) => call<Line[]>("chat", { after });
export const say = (text: string, after: number) => call<Line[]>("say", { text, after });
export const hide = (name: string, on: boolean) => call<Home>("hide", { name, on });
export const report = (what: { chat?: number; name?: string; code?: number }, reason: number) => call<object>("report", { ...what, reason });
export const foes = (q = "") => call<Foe[]>("foes", { q });
export const challenge = (code: number, say: string) => call<Home>("call", { code, say });
export const reply = (id: number, ok: boolean) => call<Home>("reply", { id, ok });
export const practice = () => call<Home>("practice");
/** 3연전을 그만둔다. lose는 기권패가 되는 것을 확인했는가 */
export const quit = (id: number, lose: boolean) => call<Home>("quit", { id, lose });
export const bat = () => call<AtBat>("bat", { rules: rules() });
export const swung = (id: string, inputs: (SwingInput | null)[], bat: BatKind) => call<Home>("swung", { rules: rules(), id, inputs, bat });
