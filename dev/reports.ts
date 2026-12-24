import { REASONS } from "../src/club";
import { h } from "./dom";
import type { Account, Report, Stats } from "./types";
import { button, card } from "./ui";

const at = new Intl.DateTimeFormat("ko", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
type Did = "ok" | "drop" | "mute" | "rename";
/** 구단에서 들어온 신고. 채팅은 신고된 글만 보인다. 처리하면 줄이 사라진다 */
export function reports(s: Stats, post: (act: "judge", value: object) => Promise<string>, see: (a: Account) => () => void) {
  const list = s.more.reports ?? [];
  if (!list.length) return [card("", "신고", "구단 이름, 소개, 채팅에서 들어온 신고", h("p", { class: "note" }, "처리할 신고가 없습니다"))];
  return list.map((r) => one(r, post, s.accounts.find((a) => a.id === r.player), see));
}
function one(r: Report, post: (act: "judge", value: object) => Promise<string>, who: Account | undefined, see: (a: Account) => () => void) {
  const box = h("div", { class: "judge" }), say = (t: string) => h("p", { class: "note", role: "status" }, t);
  const send = async (did: Did) => { box.replaceChildren(say("처리하는 중")); const bad = await post("judge", { id: r.id, did }); if (bad) box.replaceChildren(say(bad), button("soft", first, "다시")); };
  const sure = (ask: string, yes: string, did: Did) => () => box.replaceChildren(say(ask), button("solid", () => void send(did), yes), button("soft", first, "그만두기"));
  const first = () => box.replaceChildren(
    ...(r.chat ? [button("solid", () => void send("drop"), "글 지우기")] : []),
    ...(r.name ? [button("soft", sure(`${r.name} 님을 7일 동안 채팅하지 못하게 할까요?${r.chat ? " 이 글도 지웁니다" : ""}`, "7일 막기", "mute"), "7일 채팅 막기")] : []),
    ...(!r.chat && r.club ? [button("soft", sure(`${r.club} 구단의 이름과 소개를 지울까요? 이름은 번호로 바뀝니다`, "지우기", "rename"), "구단 이름과 소개 지우기")] : []),
    button("soft", () => void send("ok"), "문제없음"));
  first();
  return h("section", { class: "card report" },
    h("header", {}, h("div", {}, h("h2", {}, REASONS[r.reason] ?? "신고"), h("p", { class: "note" }, `${at.format(new Date(r.at))}, ${r.chat ? "채팅" : r.name ? "선수" : "구단"}${r.club ? `, ${r.club}` : ""}`))),
    h("blockquote", {}, r.text || "적힌 글 없음"),
    ...(r.name ? [h("p", { class: "who2" }, ...(who ? [button("soft", see(who), r.name)] : [h("b", {}, r.name)]), h("span", { class: "note" }, r.muted ? "지금 채팅이 막혀 있습니다" : r.before ? `전에 ${r.before}번 처리됨` : "처음 신고된 사람"))] : []),
    box);
}
