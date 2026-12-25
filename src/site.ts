// 개발자 페이지에서 정하는 운영 값. 게임, 개발자 페이지, 서버가 같은 규칙으로 읽는다
import { NEWS } from "./notes";

/** 열고 닫을 수 있는 경기. 홈런 더비는 늘 열려 있다 */
export const DOORS = { rush: "30초 더비", real: "실전 야구", save: "투수 등판", boss: "도장깨기", swing: "진짜 스윙", ranked: "랭킹전", ability: "능력전", duel: "대결방" } as const;
export type Door = keyof typeof DOORS;
export const GOES = { "": "아무 데도 안 감", rooms: "대결방", rank: "랭킹전", bat: "상점", notes: "패치노트", install: "앱 설치 방법", insta: "인스타그램" } as const;
export type Go = keyof typeof GOES;
export const ARTS = { icon: "앱 아이콘", derby: "홈런 더비", rush: "30초 더비", real: "실전 야구", boss: "도장깨기" } as const;
export interface Notice { id: string; art: keyof typeof ARTS; title: string; text: string; go: Go; on: boolean }
export interface Site {
  /** 서버 점검. until은 다시 여는 때이고 알리기만 한다 */
  closed: { on: boolean; text: string; until: string | null };
  /** 쉬는 경기 */
  off: Door[];
  /** 경기로 버는 코인을 몇 배로 주는가. until이 지나면 저절로 끝난다 */
  coin: { times: 1 | 2 | 3; until: string | null };
  news: Notice[];
}
export const MAX = { news: 10, title: 24, text: 60, closed: 80 };
/** 서버에 정해 둔 것이 없거나 닿지 못할 때 */
export const PLAIN: Site = { closed: { on: false, text: "", until: null }, off: [], coin: { times: 1, until: null }, news: NEWS.map((n) => ({ ...n, on: true })) };

const has = (o: object, k: unknown): k is never => typeof k === "string" && Object.hasOwn(o, k);
/** 줄바꿈, 보이지 않는 글자, 글 방향을 뒤집는 글자는 지운다 */
const clean = (v: unknown, max: number) => {
  if (typeof v !== "string") return null;
  const s = v.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/ {2,}/g, " ").trim();
  return [...s].length <= max ? s : null;
};
const time = (v: unknown) => (v === null ? null : typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);

/** 아는 값만 골라 담는다. 하나라도 모양이 다르면 null */
export function parseSite(value: unknown): Site | null {
  const v = value as Site | null;
  if (!v || typeof v !== "object" || !v.closed || !v.coin || !Array.isArray(v.off) || !Array.isArray(v.news) || v.news.length > MAX.news) return null;
  const text = clean(v.closed.text, MAX.closed), [shut, end] = [time(v.closed.until), time(v.coin.until)];
  if (typeof v.closed.on !== "boolean" || text === null || shut === undefined || end === undefined || ![1, 2, 3].includes(v.coin.times) || !v.off.every((d) => has(DOORS, d))) return null;
  const news: Notice[] = [];
  for (const n of v.news) {
    if (!n || typeof n !== "object") return null;
    const [title, more] = [clean(n.title, MAX.title), clean(n.text, MAX.text)];
    if (typeof n.id !== "string" || !/^[a-z0-9-]{1,20}$/.test(n.id) || news.some((o) => o.id === n.id) || !title || more === null || !has(GOES, n.go) || !has(ARTS, n.art) || typeof n.on !== "boolean") return null;
    news.push({ id: n.id, art: n.art, title, text: more, go: n.go, on: n.on });
  }
  return { closed: { on: v.closed.on, text, until: shut }, off: (Object.keys(DOORS) as Door[]).filter((d) => v.off.includes(d)), coin: { times: v.coin.times, until: end }, news };
}

/** 지금 코인을 몇 배로 주는가 */
export const coinTimes = (s: Site, now = Date.now()) => (s.coin.until && Date.parse(s.coin.until) <= now ? 1 : s.coin.times);

/** 무엇이 바뀌었는지 사람이 읽을 말로 적는다 */
export function changes(a: Site, b: Site): string[] {
  const out: string[] = [], same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  if (a.closed.on !== b.closed.on) out.push(b.closed.on ? "게임을 닫고 점검 시작" : "점검을 끝내고 게임 열기");
  else if (!same(a.closed, b.closed)) out.push("점검 안내 바꿈");
  for (const d of Object.keys(DOORS) as Door[]) if (a.off.includes(d) !== b.off.includes(d)) out.push(`${DOORS[d]} ${b.off.includes(d) ? "쉬기" : "다시 열기"}`);
  if (!same(a.coin, b.coin)) out.push(b.coin.times === 1 ? "코인 이벤트 끝내기" : `코인 ${b.coin.times}배`);
  for (const n of b.news) {
    const old = a.news.find((o) => o.id === n.id);
    if (!old) out.push(`공지 추가: ${n.title}`);
    else if (!same({ ...old, on: 0 }, { ...n, on: 0 })) out.push(`공지 고침: ${n.title}`);
    else if (old.on !== n.on) out.push(`공지 ${n.on ? "보이기" : "숨기기"}: ${n.title}`);
  }
  for (const n of a.news) if (!b.news.some((o) => o.id === n.id)) out.push(`공지 지움: ${n.title}`);
  const order = (s: Site, o: Site) => s.news.map((n) => n.id).filter((id) => o.news.some((n) => n.id === id)).join();
  if (order(a, b) !== order(b, a)) out.push("공지 순서 바꿈");
  return out;
}
