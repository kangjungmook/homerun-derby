export interface Day { d: string; entries: number; people: number; plays: number; signups: number; ranked: number }
export interface Account {
  id: number; name: string; google: boolean; created: string; last: string; entries: number; days: number; plays: number; finished: number; homers: number;
  ranked: number; top: number | null; best: number | null; rank: number | null; modes: Record<string, number>; platform: string | null; browser: string | null;
}
export interface Stats {
  now: string; days: number;
  since: { entries: string | null; people: string | null; plays: string | null; log: string | null };
  total: { accounts: number; google: number; entries: number; people: number; plays: number; finished: number; ranked: number };
  daily: Day[]; today: { h: number; entries: number; people: number; plays: number; signups: number }[]; hours: number[];
  modes: { mode: string; plays: number; finished: number; people: number; homers: number | null; won: number | null; secs: number | null }[];
  funnel: { entered: number; played: number; finished: number; account: number };
  back: { after: number; of: number; came: number }[];
  mix: Record<string, Record<string, number>> | null;
  accounts: Account[];
}
