import { ARTS, changes, coinTimes, DOORS, GOES, MAX, parseSite, PLAIN, type Door, type Notice, type Site } from "../src/site";
import { h } from "./dom";
import type { Stats } from "./types";
import { button, card, icon, toGame, type Kids } from "./ui";

/** 고치는 중인 값. 다른 메뉴에 갔다 와도 저장하기 전까지 남아 있다 */
let draft: Site | null = null;
let base = 0; // 고치기 시작할 때의 번호
let opened = ""; // 펼쳐 둔 공지

// 시각은 이 컴퓨터의 시간대와 상관없이 한국 시각으로 적고 읽는다
const local = new Intl.DateTimeFormat("sv", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
const said = new Intl.DateTimeFormat("ko", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export function manage(s: Stats, post: (act: "set", value: object) => Promise<string>, again: () => void) {
  const { rev, doc } = s.more.site, now = (doc ? parseSite(doc) : null) ?? PLAIN;
  if (!draft || (base !== rev && !changes(now, draft).length)) [draft, base] = [structuredClone(now), rev];
  const d = draft;

  const bar = h("section", { class: "card save", "aria-live": "polite" });
  function check(bad = "") {
    const list = changes(now, d), old = base !== rev, valid = parseSite(d);
    bar.hidden = !list.length;
    const undo = button("soft", () => { draft = null; again(); }, "되돌리기");
    const go = button("solid", async () => {
      go.setAttribute("disabled", "");
      go.textContent = "저장하는 중";
      const site = parseSite(d)!;
      draft = null; // 저장되면 새로 받은 값으로 다시 그린다
      const why = await post("set", { rev: base, site });
      if (why) { draft = d; check(why); }
    }, !now.closed.on && d.closed.on ? "게임 닫고 저장" : now.closed.on && !d.closed.on ? "게임 열고 저장" : "저장");
    if (!valid || old) go.setAttribute("disabled", "");
    bar.replaceChildren(h("div", {}, h("b", {}, `바꾼 것 ${list.length}가지`), h("p", { class: "note" }, list.slice(0, 4).join(", ") + (list.length > 4 ? ` 그리고 ${list.length - 4}가지` : ""))),
      h("p", { class: "wrong", role: "alert" }, bad || (old ? "다른 창에서 먼저 바꿨습니다. 되돌린 뒤 다시 해 주세요" : valid ? "" : "공지 제목을 적어 주세요")), undo, go);
  }
  const page = h("div", { class: "desk" });

  const toggle = (label: string, on: boolean, act: (v: boolean) => void, note = "") => {
    const i = h("input", { type: "checkbox", role: "switch", checked: on, onchange: () => { act(i.checked); check(); } }) as HTMLInputElement;
    return h("label", { class: "switch" }, h("span", {}, label, note ? h("small", {}, note) : null), i);
  };
  const line = (label: string, value: string, max: number, act: (v: string) => void, hint = "") => {
    const left = h("small", {}, `${[...value].length}/${max}`);
    const i = h("input", { type: "text", value, maxlength: max, placeholder: hint, autocomplete: "off", oninput: () => { act(i.value); left.textContent = `${[...i.value].length}/${max}`; check(); } }) as HTMLInputElement;
    return h("label", { class: "field" }, h("span", {}, label, left), i);
  };
  const when = (label: string, value: string | null, act: (v: string | null) => void) => {
    const i = h("input", { type: "datetime-local", value: value ? local.format(new Date(value)).replace(" ", "T") : "", oninput: () => { act(i.value ? new Date(`${i.value}:00+09:00`).toISOString() : null); check(); } }) as HTMLInputElement;
    return h("label", { class: "field" }, h("span", {}, label), i);
  };
  const pick = (label: string, all: Record<string, string>, value: string, act: (v: string) => void) => {
    const i = h("select", { onchange: () => { act(i.value); check(); } }, ...Object.entries(all).map(([k, t]) => h("option", { value: k, selected: k === value }, t))) as HTMLSelectElement;
    return h("label", { class: "field" }, h("span", {}, label), i);
  };

  const list = h("ol", { class: "notices" });
  function notices() {
    const move = (i: number, to: number) => { d.news.splice(to, 0, ...d.news.splice(i, 1)); notices(); check(); };
    const act = (label: string, ic: Parameters<typeof icon>[0], go: () => void, off = false) => h("button", { type: "button", class: "round", "aria-label": label, title: label, disabled: off, onclick: go }, icon(ic));
    list.replaceChildren(...d.news.map((n: Notice, i) => {
      const [title, text] = [h("b", {}, n.title || "제목 없음"), h("small", { class: "note" }, n.text)], open = opened === n.id;
      return h("li", { class: `${n.on ? "" : "off"} ${open ? "open" : ""}` },
        h("div", {}, button("name", () => { opened = open ? "" : n.id; notices(); }, h("span", {}, title, text), h("span", { class: "pill" }, n.on ? "보임" : "숨김")),
          act(`${n.title} 위로`, "up", () => move(i, i - 1), !i), act(`${n.title} 아래로`, "down", () => move(i, i + 1), i === d.news.length - 1)),
        open ? h("div", { class: "form" }, line("제목", n.title, MAX.title, (v) => { n.title = v; title.textContent = v || "제목 없음"; }), line("내용", n.text, MAX.text, (v) => { n.text = v; text.textContent = v; }),
          pick("누르면 가는 곳", GOES, n.go, (v) => { n.go = v as Notice["go"]; }), pick("그림", ARTS, n.art, (v) => { n.art = v as Notice["art"]; }),
          toggle("게임에 보이기", n.on, (v) => { n.on = v; notices(); }), button("soft", () => { d.news.splice(i, 1); notices(); check(); }, icon("bin"), "공지 지우기")) : null);
    }), ...(d.news.length ? [] : [h("li", { class: "note" }, "공지가 없습니다")]));
  }
  notices();
  const add = button("soft", () => {
    if (d.news.length >= MAX.news) return check(`공지는 ${MAX.news}개까지 둘 수 있습니다`);
    opened = `n${Date.now().toString(36)}`;
    d.news.unshift({ id: opened, art: "icon", title: "", text: "", go: "", on: true });
    notices();
    check();
    list.querySelector("input")?.focus();
  }, icon("add"), "새 공지");

  const times = h("div", { class: "seg", role: "group", "aria-label": "코인 배수" });
  const coin = () => times.replaceChildren(...([1, 2, 3] as const).map((n) => h("button", { type: "button", "aria-pressed": String(d.coin.times === n), onclick: () => { d.coin.times = n; if (n === 1) d.coin.until = null; coin(); ends(); check(); } }, n === 1 ? "평소" : `${n}배`)));
  const until = h("div"), ends = () => until.replaceChildren(...(d.coin.times === 1 ? [] : [when("끝나는 때. 비우면 직접 끌 때까지", d.coin.until, (v) => { d.coin.until = v; })]));
  coin();
  ends();
  const live = coinTimes(now);
  const state = (on: boolean, text: string) => h("p", { class: `state ${on ? "alert" : ""}` }, h("i"), text);
  const cols = (...k: Kids) => h("div", { class: "col" }, ...k);
  page.append(
    cols(card("", "공지", "맨 위부터 게임의 공지에 보입니다. 누르면 고칩니다", list, add),
      card("", "바꾼 기록", "최근 20번", s.more.log.length ? h("ul", { class: "log" }, ...s.more.log.map((l) => h("li", {}, h("span", {}, l.what.join(", ")), h("small", { class: "note" }, said.format(new Date(l.at)))))) : h("p", { class: "note" }, "아직 바꾼 적이 없습니다"))),
    cols(card("", "서버 점검", "켜면 게임 대신 점검 안내가 보입니다. 하던 판은 끝까지 하고 기록도 남습니다", state(now.closed.on, now.closed.on ? "지금 게임을 닫아 두었습니다" : "게임이 열려 있습니다"),
      toggle("게임 닫기", d.closed.on, (v) => { d.closed.on = v; }), line("안내 글", d.closed.text, MAX.closed, (v) => { d.closed.text = v; }, "더 좋은 경기를 준비하고 있습니다"), when("다시 여는 때. 알려 주기만 합니다", d.closed.until, (v) => { d.closed.until = v; }),
      toGame("enter", "점검 중에도 게임 들어가기"), h("p", { class: "note" }, "개발자 계정으로 게임에 로그인하면 닫혀 있어도 들어갑니다")),
      card("", "경기 열고 닫기", "끄면 게임에서 고를 수 없습니다. 홈런 더비는 늘 열려 있습니다", ...(Object.keys(DOORS) as Door[]).map((k) => toggle(DOORS[k], !d.off.includes(k), (v) => { d.off = v ? d.off.filter((x) => x !== k) : [...d.off, k]; }))),
      card("", "코인 이벤트", "경기로 버는 코인을 늘립니다. 티어 보상은 그대로입니다", state(live > 1, live > 1 ? `지금 ${live}배로 주고 있습니다${now.coin.until ? `. ${said.format(new Date(now.coin.until))}까지` : ""}` : "평소대로 주고 있습니다"), times, until)),
    bar);
  check();
  return [page];
}
