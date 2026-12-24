import { bars, rows } from "./charts";
import { h } from "./dom";
import type { Account, Stats } from "./types";
import { button, card, hms, icon } from "./ui";

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`, long = (d: string) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
/** 그래프의 높이는 분으로 그리고, 가리키면 초까지 적는다 */
const bar = (d: string, secs: number, now: boolean) => ({ label: md(d), title: long(d), value: Math.round(secs / 6) / 10, said: secs ? hms(secs) : "없음", now });
const SPREAD = ["1분 안 됨", "1~5분", "5~15분", "15~30분", "30분~1시간", "1시간 넘음"];

/** 시간 화면. 고른 기간에 사람들이 얼마나 오래 했는지 */
export function clock(s: Stats, see: (a: Account) => () => void) {
  const t = s.more.time, daily = t.daily.slice(-Math.max(7, s.days)), span = s.days === 1 ? "오늘" : `최근 ${s.days}일`;
  const mine = (a: Account) => (s.days === 1 ? a.time.today : s.days === 7 ? a.time.week : a.time.secs);
  const first = daily.findIndex((d) => d.secs), seen = daily.slice(Math.max(0, Math.min(daily.length - 7, first)));
  const top = s.accounts.filter(mine).sort((a, b) => mine(b) - mine(a)).slice(0, 10), most = top.length ? mine(top[0]) : 1;
  const big = (i: Parameters<typeof icon>[0], k: string, v: string) => h("div", {}, h("span", { class: "chip" }, icon(i)), h("p", {}, h("span", {}, k), h("strong", {}, v)));
  return [
    h("section", { class: "card strip hms" }, big("clock", `${span} 한 사람이 보통`, t.usual === null ? "-" : hms(t.usual)), big("people", `${span} 한 사람 평균`, t.people ? hms(t.secs / t.people) : "-"),
      big("play", `${s.days > 7 ? "지금까지" : span} 가장 오래 한 사람`, top.length ? hms(most) : "-"), big("chart", `${span} 모두 더하면`, hms(t.secs))),
    card("each", "날마다 한 사람이 쓴 시간", "그날 게임을 켠 사람의 평균입니다. 막대를 가리키면 초까지 보입니다", bars(seen.map((d, i) => bar(d.d, d.people ? d.secs / d.people : 0, i === seen.length - 1)), ["한 사람 평균", "분"])),
    card("spread", "얼마나 오래 했나", `${span} 게임을 켠 ${t.people.toLocaleString("ko")}명`, rows(t.spread.map((v, i) => ({ name: SPREAD[i], value: v, note: t.people ? `${Math.round((100 * v) / t.people)}%` : "" })), "명")),
    card("long", "오래 한 사람", s.days > 7 ? "지금까지 쓴 시간. 누르면 자세히 봅니다" : `${span} 쓴 시간. 누르면 자세히 봅니다`, top.length ? h("ol", {}, ...top.map((a, i) => {
      const fill = h("i");
      fill.style.width = `${(100 * mine(a)) / most}%`;
      return h("li", {}, button("", see(a), h("span", { class: "no" }, i + 1), h("b", {}, a.name), h("span", {}, hms(mine(a))), h("em", {}, fill)));
    })) : h("p", { class: "note" }, "아직 기록이 없습니다")),
    h("p", { class: "note foot" }, `게임 화면을 보면서 움직인 시간입니다. 2분 넘게 손대지 않은 시간은 빼고, 한 판은 30분까지만 셉니다. ${t.since ? `${long(t.since)} 전에는` : "아직은"} 끝까지 한 경기의 시간만 들어 있어 실제는 더 깁니다`),
  ];
}

/** 계정 자세히에 붙는 쓴 시간 */
export function spent(a: Account) {
  const t = a.time;
  if (!t.secs) return [h("h3", {}, "쓴 시간"), h("p", { class: "note" }, "아직 잰 시간이 없습니다")];
  const fact = (k: string, v: number | null) => (v ? h("div", {}, h("dt", {}, k), h("dd", {}, hms(v))) : null);
  const now = new Date(), kday = new Intl.DateTimeFormat("sv", { timeZone: "Asia/Seoul" });
  const days = Array.from({ length: 14 }, (_, i) => kday.format(new Date(now.getTime() - (13 - i) * 86_400_000)));
  const often = Object.entries(t.hours).sort((x, y) => y[1] - x[1])[0];
  return [h("h3", {}, "쓴 시간"),
    h("dl", { class: "facts hms" }, fact("모두", t.secs), fact("오늘", t.today), fact("최근 7일", t.week), fact("그중 경기", t.play), fact("온 날 하루 평균", t.days ? t.secs / t.days : null), fact("가장 오래 한 날", t.most), fact("보통 한 판", t.usual), fact("가장 긴 한 판", t.longest),
      often ? h("div", {}, h("dt", {}, "자주 하는 때"), h("dd", {}, `${often[0]}시~${+often[0] + 1}시`)) : null),
    h("h3", {}, "최근 14일"), h("div", { class: "fort" }, bars(days.map((d, i) => bar(d, t.last[d] ?? 0, i === 13)), ["쓴 시간", "분"]))];
}
