export interface Day { d: string; entries: number; people: number; plays: number; signups: number; ranked: number }
/** 한 사람이 쓴 시간(초). play는 경기한 시간, most는 하루에 가장 오래, longest와 usual은 한 판, last는 최근 14일 */
export interface Spent { hidden: boolean; rp: number; secs: number; play: number; today: number; week: number; most: number; days: number; last: Record<string, number>; longest: number | null; usual: number | null; modes: Record<string, number>; hours: Record<string, number> }
/** 처리하지 않은 신고 */
export interface Report { id: number; at: string; reason: number; text: string; chat: boolean; name: string | null; player: number | null; muted: boolean | null; club: string | null; before: number }
export interface More {
  reports?: Report[];
  /** 모드와 난이도마다 끝까지 한 판과 이긴 판, 끝내지 않고 바로 다시 시작한 판(again), 그리고 구종과 상점과 도전과제를 쓴 개수 */
  fresh?: { modes: { mode: string; level: string; plays: number; finished: number; judged: number; won: number; again?: number }[]; uses: { kind: string; item: string; n: number }[] };
  site: { rev: number; doc: unknown; at: string }; log: { at: string; what: string[] }[]; who: Record<string, Spent>;
  time: { since: string | null; people: number; secs: number; usual: number | null; daily: { d: string; secs: number; people: number }[]; spread: number[] };
}
export interface Account {
  id: number; name: string; google: boolean; created: string; last: string; entries: number; days: number; plays: number; finished: number; homers: number;
  ranked: number; top: number | null; best: number | null; rank: number | null; modes: Record<string, number>; platform: string | null; browser: string | null;
  /** 받은 뒤에 more.who에서 옮겨 단다 */
  time: Spent;
}
/** 지금 게임을 켜 둔 사람. guests는 계정이 없는 사람의 수 */
export interface Live { guests: number; ids: number[] }
export interface Stats {
  now: string; days: number;
  since: { entries: string | null; people: string | null; plays: string | null; log: string | null };
  total: { accounts: number; google: number; entries: number; people: number; plays: number; finished: number; ranked: number };
  daily: Day[]; today: { h: number; entries: number; people: number; plays: number; signups: number }[]; hours: number[];
  modes: { mode: string; plays: number; finished: number; people: number; homers: number | null; won: number | null; secs: number | null }[];
  funnel: { entered: number; played: number; finished: number; account: number };
  back: { after: number; of: number; came: number }[];
  mix: Record<string, Record<string, number>> | null;
  accounts: Account[]; more: More; live: Live;
  /** 치는 법마다 쓰는 사람과 판 수, 한 판 평균 홈런 */
  ways?: Record<"up" | "aim", { plays: number; people: number; homers: number | null }>;
}
