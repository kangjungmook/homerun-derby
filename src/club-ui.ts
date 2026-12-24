import * as api from "./club-api";
import type { Club, Home, Line, News, Series } from "./club-api";
import { CLUB_PRICE, CLUB_MAX, clean, clubProblem, COUNTED, ENTRY, REASONS, textProblem } from "./club";
import { crest, hue, markArt, shapeArt, type Look } from "./crest";
import { COLORS, MARKS, SHAPES } from "./crest-list";
import { coins, earn, everything, give, PAY } from "./coins";
import { face } from "./face";
import { badge, ICON } from "./icons";
import { hearPing } from "./net";
import { TIERS, tierOf } from "./rank";
import { load, save, settings } from "./store";

interface Hooks {
  /** 화면 뒤의 선수에게 구단 색 유니폼을 입힌다. foe를 주면 상대와 마주 세운다. null이면 연습 구단 */
  stage(mine: number, foe?: number | null): void;
  /** 선수가 없는 뒤 배경 */
  plain(): void;
  tabs(on: boolean): void;
  badge(n: number): void;
  login(): void;
  visit(name: string): void;
  play(b: api.AtBat, mine: number, foe: number | null): void;
  /** 치는 법을 아직 고르지 않았으면 고르고 나서 한다 */
  choose(go: () => void): void;
  prize(): void;
  purse(): void;
}
type Page = "" | "look" | "make" | "foes" | "call" | "result";

// 남이 적은 글은 모두 이 틀을 거친다. 끼운 값은 글자로만 들어가고, raw로 감싼 우리 그림만 그대로 들어간다
class Raw { constructor(readonly s: string) {} }
const raw = (s: string) => new Raw(s);
const esc = (s: string) => s.replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`);
type Part = Raw | string | number | false | null | undefined | Part[];
const flat = (p: Part): string => (Array.isArray(p) ? p.map(flat).join("") : p instanceof Raw ? p.s : p === false || p === null || p === undefined ? "" : esc(String(p)));
const html = (t: TemplateStringsArray, ...v: Part[]) => raw(t.reduce((s, x, i) => s + flat(v[i - 1]) + x));

const pic = (l: Look) => raw(crest(l)), head = (n: number | null) => raw(face(n ?? 0));
const SEEK = raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L20 20" /></svg>`);
const DOTS = raw(`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>`);
const PRACTICE: Look & { name: string } = { name: "연습 구단", shape: 0, mark: 6, color: 6 };
const QUICK = ["나이스 배팅", "한 방 부탁해요", "오늘 제가 칩니다", "오늘 경기 이깁시다"];
const ago = (s: number) => (s <= 0 ? "접속 중" : s < 60 ? "방금" : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : `${Math.floor(s / 86400)}일 전`);
const since = (at: string) => ago(Math.max(1, (Date.now() - Date.parse(at)) / 1000));
const clock = new Intl.DateTimeFormat("ko", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat("ko", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });
const dayOf = (day: string, add: number) => date.format(new Date(Date.parse(`${day}T12:00:00+09:00`) + add * 86400_000));
const winner = (s: [number, number][]) => [s.filter(([a, b]) => a > b).length, s.filter(([a, b]) => b > a).length] as [number, number];
const record = (c: Club) => (c.won + c.lost + c.drew ? `${c.won}승 ${c.lost}패${c.drew ? ` ${c.drew}무` : ""}` : "3연전 전적 없음");
const still = () => settings.calm || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 이 타석이 끝나기 전의 우리 점수에 내 홈런을 더하면 몇 점인가. 많이 친 세 명만 센다 */
export const withMine = (b: Pick<api.AtBat, "us" | "low">, hr: number) => b.us + Math.max(0, hr - b.low);
/** 앞서거나 비기려면 내 홈런이 몇 개여야 하는가 */
export const needed = (b: Pick<api.AtBat, "us" | "them" | "low">) => (b.us > b.them ? 0 : b.them - b.us + b.low + 1);

export function createClub(el: HTMLElement, on: Hooks) {
  el.innerHTML = `<div class="clubpage"></div><dialog class="notice say2" aria-labelledby="clubAsk"></dialog>`;
  const root = el.querySelector<HTMLElement>(".clubpage")!, pop = el.querySelector("dialog")!;
  const logged = () => load("google", false);
  let home: Home | null = null, gotAt = 0, trouble = "";
  let tab: "mine" | "feed" | "rank" = "mine", sub: "game" | "chat" | "men" = "game", page: Page = "";
  let found: api.Listed[] | null = null, foes: api.Foe[] | null = null, league: api.League | null = null;
  let query = "", note = "", looked: api.Looked | null = null, lookKey = "", from: Page | "feed" | "rank" = "", target: api.Foe | Club | null = null;
  let draft = { name: "", say: "", shape: 0, mark: 0, color: 0, entry: "open", tier: 0 }, editing = false;
  let lines: Line[] = [], openMan = "", busy = false, shown = false, result: Series | null = null;
  const seenFeed = new Set<string>();
  const mine = () => home?.club ?? null;
  const $ = <T extends HTMLElement>(q: string) => root.querySelector<T>(q);

  // ---- 받기 ----
  function got(h: Home) {
    const was = mine()?.code;
    home = h;
    gotAt = Date.now();
    trouble = "";
    save("inClub", !!h.club);
    if (h.club?.code !== was) { lines = []; openMan = ""; sub = "game"; }
    count();
    listen();
  }
  function count() {
    const c = mine();
    on.badge(c ? c.asks.length + (c.boss ? c.calls.length : 0) + (c.chat > load("clubRead", 0) ? 1 : 0) : 0);
  }
  /** 서버에 시키고 받은 모습으로 다시 그린다. 안 되면 까닭을 보인다 */
  async function act(f: () => Promise<Home>, then?: () => void) {
    if (busy) return;
    busy = true;
    root.classList.add("busy");
    note = "";
    try { got(await f()); then?.(); } catch (e) { note = (e as Error).message; }
    busy = false;
    root.classList.remove("busy");
    draw();
  }
  let asking = 0;
  async function pull(quiet = false) {
    const n = ++asking;
    try {
      if (logged()) { const h = await api.home(); if (n === asking && !busy) got(h); } else home = null;
      if (shown && !page && tab === "mine" && !mine() && !found) found = await api.list(query);
    } catch (e) { trouble = (e as Error).message; if (quiet) return; }
    if (n === asking && shown && !typing()) draw();
  }
  async function pullLeague(quiet = false) {
    try { league = await api.league(); } catch (e) { if (!quiet) trouble = (e as Error).message; }
    if (shown && !page && tab !== "mine") draw(quiet);
  }
  const typing = () => root.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement!.tagName);

  // ---- 채팅은 새 글이 있다는 신호만 주고받고, 글은 서버에서 받는다 ----
  let line: { ping(): void; close(): void } | null = null, lineTo = "", hearing = 0;
  function listen() {
    const to = shown && mine() ? mine()!.ping : "";
    if (to === lineTo) return;
    line?.close();
    line = null;
    lineTo = to;
    if (to) void hearPing(to, () => {
      clearTimeout(hearing);
      hearing = window.setTimeout(() => void (sub === "chat" && tab === "mine" && !page ? hear() : pull(true)), 250);
    }).then((l) => (lineTo === to ? (line = l) : l.close()), () => {});
  }
  async function hear() {
    try { add(await api.chat(lines.at(-1)?.id ?? 0)); } catch (e) { if (!lines.length) { note = (e as Error).message; draw(); } }
  }
  function add(more: Line[]) {
    const last = lines.at(-1)?.id ?? 0, fresh = more.filter((l) => l.id > last);
    lines = [...lines, ...fresh].slice(-200);
    if (lines.length) save("clubRead", lines.at(-1)!.id);
    if (mine() && lines.length) mine()!.chat = Math.max(mine()!.chat, lines.at(-1)!.id);
    count();
    const box = $(".talk");
    if (!box) return;
    const end = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    if (!last) box.innerHTML = talk(lines).s;
    else {
      box.querySelector(".quiet")?.remove();
      box.insertAdjacentHTML("beforeend", talk(fresh, true).s);
    }
    if (end || !last || fresh.some((l) => l.me)) box.scrollTop = box.scrollHeight;
  }
  async function send(text: string) {
    const input = $<HTMLInputElement>("#clubSay"), t = clean(text), bad = t ? textProblem(t, 100) : "할 말을 적어 주세요";
    const tell = (s: string) => { const p = $(".wrote"); if (p) p.textContent = s; };
    if (bad) return tell(bad);
    if (busy) return;
    busy = true;
    try {
      add(await api.say(t, lines.at(-1)?.id ?? 0));
      if (input && input.value === text) input.value = "";
      tell("");
      line?.ping();
    } catch (e) { tell((e as Error).message); }
    busy = false;
  }

  // ---- 조각 ----
  const nav = (right: Part = "") => html`<header class="ctop"><h2 class="boards" role="group" aria-label="구단">${([["mine", "구단"], ["feed", "소식"], ["rank", "순위"]] as const).map(([k, t]) => html`<button type="button" data-do="tab:${k}" aria-pressed="${String(tab === k)}">${t}</button>`)}</h2>${right}</header>`;
  const top = (title: string) => html`<header class="ctop"><button type="button" class="back" data-do="back" aria-label="뒤로">${raw(ICON.back)}</button><h2>${title}</h2></header>`;
  const said = () => html`<p class="note bad" role="alert">${note}</p>`;
  const finder = (what: string) => html`<form class="find" data-form="find"><label class="sr" for="clubFind">${what}</label>${SEEK}<input id="clubFind" type="search" maxlength="20" autocomplete="off" enterkeyhint="search" placeholder="이름이나 번호로 찾기" value="${query}" /></form>`;
  const again = html`<button type="button" class="fresh" data-do="fresh">${raw(ICON.again)}새로고침</button>`;
  const line2 = (title: string, right: Part = "") => html`<div class="line"><h3>${title}</h3>${right}</div>`;
  const wait = (text: string) => html`<p class="quiet">${text}</p>`;
  const tint = (c: Look) => raw(`--k:${hue(c.color)[0]};--e:${hue(c.color)[1]}`);
  const board = (s: Series, us: Club) => {
    const w = winner(s.state === "done" || s.over ? s.scores : s.scores.slice(0, Math.max(0, s.game - 1)));
    const row = (name: string, k: 0 | 1) => html`<tr><th scope="row">${name}</th>${[0, 1, 2].map((i) => { const g = s.scores[i]; return html`<td class="${i + 1 === s.game && s.state === "on" ? "now " : ""}${g && g[k] > g[1 - k] ? "w" : ""}">${g ? g[k] : "-"}</td>`; })}<td class="t">${w[k]}</td></tr>`;
    return html`<table class="board"><thead><tr><td></td>${[1, 2, 3].map((i) => html`<th scope="col" class="${i === s.game && s.state === "on" ? "now" : ""}">${i}차전</th>`)}<th scope="col" class="t">승</th></tr></thead><tbody>${row(us.name, 0)}${row(s.them?.name ?? PRACTICE.name, 1)}</tbody></table>`;
  };
  const clubRow = (c: api.Listed) => {
    const asked = home?.asked.includes(c.code), full = c.n >= CLUB_MAX;
    return html`<li style="${tint(c)}"><button type="button" class="body" data-do="look:${c.code}">${pic(c)}<span><b>${c.name}</b><em>${c.say || record(c)}</em><small><i>${c.n}/${CLUB_MAX}</i>명, ${c.today ? `오늘 ${c.today}명 경기` : c.ago < 3600 ? "방금까지 있었음" : `${ago(c.ago)} 접속`}</small></span></button>${mine() ? "" : html`<button type="button" class="join${asked || c.entry === "ask" ? " ask" : ""}" data-do="${asked ? "unask" : "join"}:${c.code}"${raw(full && !asked || c.entry === "invite" ? " disabled" : "")}>${asked ? "취소" : full ? "꽉 참" : c.entry === "ask" ? "신청" : c.entry === "invite" ? "초대만" : "가입"}</button>`}</li>`;
  };

  // ---- 화면 ----
  const findPage = () => html`<div class="sheet full">${nav(html`<button type="button" class="link" data-do="make">구단 만들기</button>`)}${finder("구단 찾기")}
    ${line2(query ? "찾은 구단" : "선수를 모집하는 구단", again)}${said()}
    <ul class="clubs" tabindex="0">${found ? found.map(clubRow) : ""}</ul>${found ? (found.length ? "" : html`<div class="quiet"><b>${query ? "그런 구단이 없습니다" : "아직 모집하는 구단이 없습니다"}</b><span>${query ? "이름이나 번호를 다시 확인해 주세요" : "첫 구단을 만들고 친구를 초대해 보세요"}</span></div>`) : wait(trouble || "구단을 찾는 중입니다")}</div>`;
  const lookPage = () => {
    const c = looked;
    if (!c) return html`<div class="sheet full">${top("구단")}${wait(trouble || "구단을 불러오는 중입니다")}</div>`;
    const asked = home?.asked.includes(c.code), full = c.n >= CLUB_MAX, own = mine()?.code === c.code, low = !!home && tierOf(home.rp) < c.tier && !c.key;
    const label = asked ? "가입 신청 취소" : !logged() ? "로그인하고 가입하기" : c.entry === "ask" && !c.key ? "가입 신청하기" : "가입하기";
    const why = own || mine() ? "" : full ? "자리가 다 찼습니다" : c.entry === "invite" && !c.key ? "초대 링크로만 들어갈 수 있습니다" : low ? `${TIERS[c.tier].name}부터 들어갈 수 있습니다` : "";
    return html`<button type="button" class="back over" data-do="back" aria-label="뒤로">${raw(ICON.back)}</button><div class="stage"></div><div class="sheet"><div class="title">${pic(c)}<div><h2>${c.name}</h2><p>번호 ${c.code}, ${ENTRY[c.entry]}</p></div>${own ? "" : html`<button type="button" class="dots" data-do="report:club" aria-label="구단 신고">${DOTS}</button>`}</div>${c.say ? html`<p class="quote">${c.say}</p>` : ""}
      <dl class="nums"><div><dt>선수</dt><dd>${c.n}/${CLUB_MAX}</dd></div><div><dt>3연전</dt><dd>${c.won}<em>승</em> ${c.lost}<em>패</em></dd></div><div><dt>최소 티어</dt><dd class="w">${c.tier ? TIERS[c.tier].name : "없음"}</dd></div></dl>
      <ul class="men">${c.men.map((m) => html`<li>${head(m.face)}<b>${m.name}${m.boss ? html`<small>감독</small>` : ""}</b>${raw(badge(tierOf(m.rp), true))}</li>`)}</ul>${said()}
      ${why ? html`<p class="note mid">${why}</p>` : ""}${own || mine() ? "" : html`<button type="button" class="go" data-do="${asked ? "unask" : logged() ? "join" : "login"}:${c.code}"${raw(why && !asked && logged() ? " disabled" : "")}>${label}</button>`}${own ? html`<button type="button" class="link wide" data-do="quit">구단 탈퇴</button>` : ""}</div>`;
  };
  const makeButton = () => {
    const short = CLUB_PRICE - coins();
    return short > 0
      ? html`<button class="go fit" disabled><span><i class="coin"></i>${short.toLocaleString("ko")} 부족</span><small>${CLUB_PRICE}코인이 듭니다. 보통 난이도 홈런 ${Math.ceil(short / PAY.homer.normal)}개면 됩니다</small></button>`
      : html`<button class="go"><i class="coin"></i>${CLUB_PRICE}코인으로 만들기</button>`;
  };
  const makePage = () => {
    const radio = (name: string, n: number, now: number, art: (i: number) => Part, cls = "") => html`<div class="picks ${cls}" role="radiogroup" aria-label="${name}">${Array.from({ length: n }, (_, i) => html`<label><input type="radio" name="c-${cls}" data-pick="${cls}" value="${i}"${raw(i === now ? " checked" : "")} aria-label="${name} ${i + 1}" /><span>${art(i)}</span></label>`)}</div>`;
    return html`<button type="button" class="back over" data-do="back" aria-label="뒤로">${raw(ICON.back)}</button><div class="stage"><div class="bigcrest">${pic(draft)}</div></div><div class="sheet"><h2 class="mk">${editing ? "구단 꾸미기" : "구단 만들기"}</h2><form class="mkf" data-form="make">
      ${editing ? "" : html`<div class="field"><label for="clubName">이름</label><input id="clubName" class="input" maxlength="10" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="10자까지, 못 바꿉니다" value="${draft.name}" /></div>`}
      <div class="field"><span>모양</span>${radio("모양", SHAPES.length, draft.shape, (i) => raw(shapeArt(i)), "shape")}</div>
      <div class="field"><span>문양</span>${radio("문양", MARKS.length, draft.mark, (i) => raw(markArt(i)), "mark")}</div>
      <div class="field"><span>색</span>${radio("색", COLORS.length, draft.color, (i) => raw(`<i style="background:linear-gradient(115deg, ${hue(i)[0]} 50%, ${hue(i)[1]} 50%)"></i>`), "color")}</div>
      <div class="field"><label for="clubIntro">소개</label><input id="clubIntro" class="input" maxlength="30" autocomplete="off" enterkeyhint="done" placeholder="어떤 구단인가요" value="${draft.say}" /></div>
      <div class="field"><span>가입</span><div class="seg" role="radiogroup" aria-label="가입 방식">${Object.entries(ENTRY).map(([k, t]) => html`<label><input type="radio" name="c-entry" data-pick="entry" value="${k}"${raw(k === draft.entry ? " checked" : "")} /><span>${t}</span></label>`)}</div></div>
      <div class="field"><label for="clubTier">티어</label><select id="clubTier" class="input">${TIERS.map((t, i) => html`<option value="${i}"${raw(i === draft.tier ? " selected" : "")}>${i ? `${t.name}부터` : "누구나"}</option>`)}</select></div>
      ${said()}${editing ? html`<button class="go">저장하기</button>` : makeButton()}</form></div>`;
  };
  const mineTop = (c: api.Mine) => {
    const here = c.men.filter((m) => m.ago <= 0).length, unread = c.chat > load("clubRead", 0) && sub !== "chat";
    return html`<div class="mine"><button type="button" class="who" data-do="look:${c.code}">${pic(c)}<span><b>${c.name}</b><small>선수 ${c.n}명${here > 1 ? `, 지금 ${here}명 접속` : ""}</small></span></button>${c.n < CLUB_MAX ? html`<button type="button" class="link" data-do="invite">초대하기</button>` : ""}</div>
    <div class="trio" role="group" aria-label="우리 구단">${([["game", "경기", c.boss ? c.calls.length : 0], ["chat", "채팅", unread ? "N" : 0], ["men", "선수", c.asks.length]] as const).map(([k, t, n]) => html`<button type="button" data-do="sub:${k}" aria-pressed="${String(sub === k)}">${t}${n ? html`<em>${n}</em>` : ""}</button>`)}</div>`;
  };
  const callCard = (c: api.Mine) => c.calls.map((x) => html`<div class="got2" style="${tint(x.club)}">${pic(x.club)}<div><b>${x.club.name}</b><p>${x.say ? `“${x.say}”` : "도전장이 왔습니다"}</p><small>${x.say ? "도전장이 왔습니다. " : ""}${record(x.club)}</small></div>${c.boss ? html`<div class="yn"><button type="button" class="join no" data-do="reply:${x.id}:0">거절</button><button type="button" class="join" data-do="reply:${x.id}:1">받아들이기</button></div>` : ""}</div>`);
  const lastLink = (c: api.Mine) => (c.last ? html`<button type="button" class="link wide" data-do="result">지난 3연전 결과 보기</button>` : "");
  const gamePage = (c: api.Mine) => {
    const s = c.series;
    if (!s) return html`<div class="stage"></div><div class="sheet">${callCard(c)}<h2>${c.sent.length ? "답을 기다립니다" : "다음 상대를 찾습니다"}</h2>
      <p class="rule">${c.sent.length ? `${c.sent.map((x) => x.club.name).join(", ")}에 도전장을 보냈습니다. 상대 감독이 받아들이면 다음 날 시작합니다` : `하루 한 번, 두 구단이 같은 공 10개를 사흘 동안 칩니다. 많이 친 ${COUNTED}명의 홈런을 더해 그날 승부를 냅니다`}</p>${said()}
      ${c.boss ? html`<button type="button" class="go" data-do="foes">상대 고르기</button>` : html`<p class="note mid">도전장은 감독이 보냅니다</p>`}<div class="two"><button type="button" class="link" data-do="practice">연습 구단과 붙기</button>${lastLink(c)}</div></div>`;
    const them = s.them ?? PRACTICE, now = s.scores[s.game - 1] ?? [0, 0], left = Math.max(0, (s.left ?? 0) - Math.floor((Date.now() - gotAt) / 1000)), gap = `${Math.floor(left / 3600)}시간 ${Math.floor((left % 3600) / 60)}분`;
    const did = s.bats.filter((b) => b.hr !== null), yet = s.bats.filter((b) => b.hr === null), low = did.length >= COUNTED ? did[COUNTED - 1].hr! : 0, need = needed({ us: now[0], them: now[1], low });
    const done = !!s.mine?.done, out = !done && (s.mine?.tries ?? 0) >= 2;
    return html`<div class="stage vs"></div><div class="sheet">${callCard(c)}<div class="names"><div>${pic(c)}<b>${c.name}</b></div><p>${s.game ? html`<span>${now[0]}</span><i>:</i><span>${now[1]}</span>` : html`<i>VS</i>`}</p><div>${pic(them)}<b>${them.name}</b></div></div>
      <p class="tag2">${s.over ? "마지막 경기를 집계하고 있습니다" : s.game ? html`오늘 <em>${s.game}차전</em>, 마감까지 ${gap}` : html`<em>1차전</em>은 내일 시작합니다. ${gap} 남음`}</p>
      ${s.game ? board(s, c) : html`<ol class="days">${[0, 1, 2].map((i) => html`<li><small>${i + 1}차전</small><b>${dayOf(s.day, i)}</b></li>`)}</ol>`}
      ${s.game && !s.over ? html`<div class="sub"><b>오늘 우리 타석</b><small>많이 친 ${COUNTED}명의 홈런을 더합니다</small></div><ul class="men tight">${did.map((b, i) => html`<li class="${i < COUNTED ? "in" : ""}">${head(b.face)}<b>${b.name}</b><span class="r">${b.hr}<em>개</em></span></li>`)}${yet.length ? html`<li class="off">${head(yet[0].face)}<b>${yet.map((b) => b.name).join(", ")}</b><span class="r">아직 안 쳤습니다</span></li>` : ""}</ul>${said()}
      <button type="button" class="go fit" data-do="bat"${raw(done || out ? " disabled" : "")}>${done ? `오늘 홈런 ${s.mine!.hr}개` : out ? "오늘 타석은 끝났습니다" : "내 타석 치기"}<small>${done ? (s.game < 3 ? "내일 다음 경기가 열립니다" : "오늘 밤에 결과가 나옵니다") : out ? "도중에 나간 타석은 기록되지 않습니다" : s.mine ? "이번에 나가면 다시 못 칩니다" : need <= 0 ? "이기고 있습니다. 점수를 더 벌리세요" : need > 10 ? "한 명씩 따라붙으면 됩니다" : `홈런 ${need}개면 앞섭니다`}</small></button>` : said()}
      ${c.boss ? html`<div class="two">${s.practice ? html`<button type="button" class="link" data-do="foes">다른 구단에 도전하기</button>` : ""}${s.over ? "" : html`<button type="button" class="link" data-do="giveup">${s.practice ? "연습 그만하기" : s.game ? "기권하기" : "3연전 취소하기"}</button>`}</div>` : ""}</div>`;
  };
  const newsLine = (n: NonNullable<Line["news"]>): [string, string] => {
    if (n.k === "bat") return [`${n.name}님 홈런 ${n.hr}개`, `${n.us} : ${n.them}`];
    if (n.k === "end" && n.quit) return [n.w![0] > n.w![1] ? `${n.them}의 기권으로 이겼습니다` : `${n.them} 상대로 기권했습니다`, ""];
    if (n.k === "off") return [`${n.them} 상대 3연전이 취소됐습니다`, ""];
    if (n.k === "end") return [`${n.them}과의 3연전 ${n.w![0] > n.w![1] ? "승리" : n.w![0] < n.w![1] ? "패배" : "무승부"}`, `${n.w![0]} : ${n.w![1]}`];
    return [n.k === "new" ? `${n.name}님이 구단을 만들었습니다` : n.k === "in" ? `${n.name}님이 들어왔습니다` : n.k === "out" ? `${n.name}님이 구단을 떠났습니다` : n.k === "boss" ? `${n.name}님이 새 감독입니다` : n.k === "call" ? `${n.them}에서 도전장이 왔습니다` : `상대는 ${n.them}입니다. 3연전이 잡혔습니다`, ""];
  };
  const talk = (list: Line[], fresh = false) => (list.length ? html`${list.map((l) => {
    const t = clock.format(new Date(l.at)), cls = fresh ? " fresh" : "";
    if (l.news) { const [a, b] = newsLine(l.news); return html`<p class="news2${b ? " big" : ""}${cls}">${a}${b ? html`<b>${b}</b>` : ""}</p>`; }
    if (l.me) return html`<div class="self${cls}"><time>${t}</time><p>${l.text}</p></div>`;
    return html`<div class="msg${cls}">${head(l.face)}<small>${l.name}${l.boss ? ", 감독" : ""}</small><p>${l.text}</p><time>${t}</time><button type="button" class="dots" data-do="report:chat:${l.id}" aria-label="${l.name ?? ""}님의 글 신고">${DOTS}</button></div>`;
  })}` : html`<p class="quiet">아직 나눈 이야기가 없습니다. 먼저 인사해 보세요</p>`);
  const chatPage = () => html`<div class="talk" tabindex="0" role="log" aria-label="구단 채팅">${lines.length ? talk(lines) : wait(note || "채팅을 불러오는 중입니다")}</div>
    <div class="quick">${QUICK.map((q) => html`<button type="button" data-do="quick:${q}">${q}</button>`)}</div><p class="wrote" role="alert"></p>
    <form class="write" data-form="say"><label class="sr" for="clubSay">구단에 할 말</label><input id="clubSay" maxlength="100" autocomplete="off" enterkeyhint="send" placeholder="구단에 할 말" /><button class="join">보내기</button></form>`;
  const menPage = (c: api.Mine) => html`<div class="crewbox" tabindex="0">${said()}${c.asks.length ? html`${line2(`가입 신청 ${c.asks.length}`)}<ul class="asks">${c.asks.map((a) => html`<li>${head(a.face)}<button type="button" class="nm" data-do="visit:${a.name}"><b>${a.name}</b><small>${TIERS[tierOf(a.rp)].name}</small></button><button type="button" class="join no" data-do="answer:${a.name}:0">거절</button><button type="button" class="join" data-do="answer:${a.name}:1">받기</button></li>`)}</ul>` : ""}
    ${line2(`선수 ${c.n}/${CLUB_MAX}`, html`<small>${c.series ? "이번 3연전 홈런" : "지난 3연전 홈런"}</small>`)}
    <ul class="men crew">${c.men.map((m) => html`<li>${head(m.face)}<span class="nm"><b>${m.name}${m.boss ? html`<small>감독</small>` : ""}</b><small class="${m.ago <= 0 ? "on" : ""}">${m.me ? "나" : ago(m.ago)}${m.off ? ", 글 안 보는 중" : ""}</small></span>${raw(badge(tierOf(m.rp), true))}<span class="r">${m.hr}<em>개</em></span>${m.me ? html`<span></span>` : html`<button type="button" class="dots" data-do="man:${m.name}" aria-expanded="${String(openMan === m.name)}" aria-label="${m.name} 더 보기">${DOTS}</button>`}</li>
      ${openMan === m.name && !m.me ? html`<li class="acts"><button type="button" data-do="visit:${m.name}">프로필</button><button type="button" data-do="hide:${m.name}:${m.off ? 0 : 1}">${m.off ? "글 보기" : "글 안 보기"}</button>${c.boss ? html`<button type="button" data-do="boss:${m.name}">감독 넘기기</button>` : ""}<button type="button" class="bad" data-do="report:man:${m.name}">신고</button>${c.boss ? html`<button type="button" class="bad" data-do="kick:${m.name}">내보내기</button>` : ""}</li>` : ""}`)}</ul>
    <div class="two">${c.boss ? html`<button type="button" class="link" data-do="edit">구단 꾸미기</button>` : ""}<button type="button" class="link" data-do="quit">구단 탈퇴</button></div></div>`;
  const foesPage = () => html`<div class="sheet full">${top("3연전 상대")}${finder("상대 찾기")}${line2(query ? "찾은 구단" : "도전할 구단", again)}${said()}
    <ul class="clubs" tabindex="0">${(foes ?? []).map((f) => { const sent = mine()?.sent.some((x) => x.club.code === f.code); return html`<li style="${tint(f)}"><button type="button" class="body" data-do="look:${f.code}">${pic(f)}<span><b>${f.name}</b><em>${f.past[0] + f.past[1] ? `통산 ${f.past[0]}승 ${f.past[1]}패` : "처음 만나는 구단"}</em><small><i>${f.n}</i>명, ${record(f)}</small></span></button><button type="button" class="join" data-do="call:${f.code}"${raw(sent || f.busy ? " disabled" : "")}>${sent ? "보냄" : f.busy ? "경기 중" : "도전"}</button></li>`; })}
    ${query || !foes ? "" : html`<li style="${tint(PRACTICE)}"><span class="body">${pic(PRACTICE)}<span><b>연습 구단</b><em>컴퓨터가 치는 구단. 오늘 바로 시작합니다</em><small>이겨도 전적에 남지 않습니다</small></span></span><button type="button" class="join" data-do="practice"${raw(mine()?.series ? " disabled" : "")}>시작</button></li>`}</ul>${foes ? (query && !foes.length ? wait("그런 구단이 없습니다") : "") : wait("상대를 찾는 중입니다")}</div>`;
  const callPage = (c: api.Mine) => {
    const t = target!, past = "past" in t ? t.past : [0, 0], today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    return html`<button type="button" class="back over" data-do="back" aria-label="뒤로">${raw(ICON.back)}</button><div class="stage vs"></div><div class="sheet"><div class="names"><div>${pic(c)}<b>${c.name}</b></div><p class="past"><span>${past[0]}</span><i>:</i><span>${past[1]}</span></p><div>${pic(t)}<b>${t.name}</b></div></div><p class="tag2">통산 3연전</p>
      <ol class="days">${[1, 2, 3].map((i) => html`<li><small>${i}차전</small><b>${dayOf(today, i)}</b></li>`)}</ol><p class="rule">오늘 받아들이면 내일 시작합니다. 두 구단이 하루 한 번 같은 공 10개를 치고, 많이 친 ${COUNTED}명의 홈런을 더합니다</p>
      <form data-form="call"><div class="field"><label for="clubCall">한마디</label><input id="clubCall" class="input" maxlength="20" autocomplete="off" enterkeyhint="done" placeholder="상대에게 보일 말 (안 적어도 됩니다)" /></div>${said()}<button class="go fit">도전장 보내기<small>상대 감독이 받아들이면 시작합니다</small></button></form></div>`;
  };
  const verdict = (s: Series) => { if (s.quit) return s.quit === "them" ? { a: 3, b: 0, title: "기권승" } : { a: 0, b: 3, title: "기권패" }; const [a, b] = winner(s.scores); return { a, b, title: a > b ? (b === 0 && a === 3 ? "스윕 승리" : "위닝 시리즈") : a < b ? (a === 0 && b === 3 ? "스윕 패배" : "시리즈 패배") : "무승부" }; };
  const resultPage = (c: api.Mine) => {
    const s = result!, { a, b, title } = verdict(s), them = s.them ?? PRACTICE;
    return html`<button type="button" class="back over right" data-do="back" aria-label="닫기">${raw(ICON.close)}</button><div class="stage"></div><div class="sheet done ${a > b ? "won" : ""}"><h2>${title}</h2><p class="tag2">${s.quit ? (s.quit === "them" ? `${them.name}의 기권으로 이겼습니다` : `${them.name} 상대로 기권했습니다`) : `${them.name}, ${a}승 ${b}패${3 - a - b ? ` ${3 - a - b}무` : ""}`}</p>${s.quit ? "" : board(s, c)}
      ${s.mvp ? html`<div class="mvp">${head(s.mvp.face)}<div><small>우리 구단 MVP</small><b>${s.mvp.name}</b></div><span>${s.mvp.hr}<em>홈런</em></span></div>` : ""}${paid ? html`<p class="paid"><i class="coin"></i>${paid}코인을 받았습니다</p>` : ""}
      ${s.past ? html`<p class="rival">${pic(c)}통산 <b>${s.past[0]} : ${s.past[1]}</b>${pic(them)}</p>` : ""}<div class="go2">${s.them && !s.them.gone && c.boss && !c.series ? html`<button type="button" class="go" data-do="again">다시 도전하기</button>` : html`<button type="button" class="go" data-do="back">확인</button>`}${s.quit === "us" ? "" : html`<button type="button" class="link" data-do="boast">자랑하기</button>`}</div></div>`;
  };
  let paid = 0;
  /** 끝난 3연전을 처음 볼 때 결과를 펴고, 한 번이라도 친 사람에게 코인을 준다 */
  function celebrate(s: Series) {
    const { a, b } = verdict(s), done = load<number[]>("clubPaid", []);
    paid = 0;
    if (s.did && s.quit !== "us" && !done.includes(s.id)) {
      const p = s.practice ? PAY.practice : PAY.series;
      paid = a > b ? p.win : p.play;
      earn([["3연전", paid]]);
      save("clubPaid", [...done, s.id].slice(-50));
      on.purse();
      if (a > b) on.prize();
    }
    result = s;
    page = "result";
  }

  // ---- 전체 소식과 순위 ----
  const story = (n: News): { art: Part; name: string; text: string; big: Part; go: string } => {
    if (n.k === "end") {
      const [w, l] = n.w!, up = w >= l, x = (up ? n.a : n.b)!, y = (up ? n.b : n.a)!, [p, q] = up ? [w, l] : [l, w];
      return { art: pic(x), name: x.name, text: n.v ? `${y.name}의 기권으로 승리` : p === q ? `${y.name}과 3연전 무승부` : `${y.name} 상대로 3연전 ${p === 3 ? "스윕" : "승리"}`, big: n.v ? "" : html`${p}<u>:</u>${q}`, go: x.gone ? "" : `look:${x.code}` };
    }
    if (n.k === "new") { const c = n.a!, room = CLUB_MAX - c.n; return { art: pic(c), name: c.name, text: c.entry !== "invite" && room > 0 ? `선수를 찾습니다. ${room}자리 남음` : "새 구단이 생겼습니다", big: "", go: `look:${c.code}` }; }
    if (n.k === "bat") return { art: head(n.face), name: n.who!, text: `${n.a?.name ?? "구단"} 경기에서 홈런`, big: html`${n.v}<u>개</u>`, go: `visit:${n.who}` };
    return { art: head(n.face), name: n.who!, text: "랭킹전에서 넘긴 홈런", big: html`${Math.round(n.v!)}<u>m</u>`, go: `visit:${n.who}` };
  };
  const clapper = (n: News) => html`<button type="button" class="clap" data-do="clap:${n.key}" aria-pressed="${String(n.mine)}" aria-label="박수 ${n.claps}"><i aria-hidden="true">👏</i><b>${n.claps || ""}</b></button>`;
  const feedRow = (n: News, i: number, fresh: boolean) => { const s = story(n); return html`<li class="k-${n.k}${fresh ? " fresh" : ""}" data-key="${n.key}" style="--i:${Math.min(i, 9)}"><div><button type="button" class="body" data-do="${s.go || "none"}">${s.art}<span><b>${s.name}</b><em>${s.text}</em><time>${since(n.at)}</time></span>${s.big ? html`<strong>${s.big}</strong>` : ""}</button>${clapper(n)}</div></li>`; };
  const hero = (f: News[]) => {
    const far = f.filter((n) => n.k === "far").sort((a, b) => b.v! - a.v!)[0];
    return far ? { far, art: html`<button type="button" class="shot" data-do="visit:${far.who}"><svg viewBox="0 0 360 120" preserveAspectRatio="none" aria-hidden="true"><path class="wall" d="M300 120V84H360" /><path class="arc" pathLength="1" d="M14 112C90 -14 236 -26 338 70" /></svg><i class="flying" aria-hidden="true"></i><span><small>요즘 가장 멀리 간 홈런</small><b>${far.who}</b></span><strong><span data-far="${Math.round(far.v!)}">${Math.round(far.v!)}</span><u>m</u></strong></button>` } : null;
  };
  const feedPage = () => {
    if (!league) return html`<div class="sheet full">${nav()}${wait(trouble || "소식을 불러오는 중입니다")}</div>`;
    const f = league.feed, h = hero(f);
    return html`<div class="sheet full">${nav()}${said()}${h?.art}<ul class="feed" tabindex="0">${f.filter((n) => n !== h?.far).map((n, i) => feedRow(n, i, false))}</ul>${f.length ? "" : html`<div class="quiet"><b>아직 소식이 없습니다</b><span>멀리 날린 홈런과 구단의 3연전 결과가 여기에 올라옵니다</span></div>`}</div>`;
  };
  const rankPage = () => html`<div class="sheet full">${nav()}<p class="order">3연전에서 이기면 점수가 오릅니다</p><ol class="league" tabindex="0">${(league?.top ?? []).map((c) => html`<li class="${c.rank <= 3 ? `p${c.rank} ` : ""}${c.mine ? "me" : ""}" style="${tint(c)}"><button type="button" class="body" data-do="look:${c.code}"><strong>${c.rank}</strong>${pic(c)}<span><b>${c.name}</b><em>${record(c)}</em></span><u>${c.rating.toLocaleString("ko")}<small>점</small></u></button></li>`)}</ol>${league ? (league.top.length ? "" : html`<div class="quiet"><b>1위 자리가 비어 있습니다</b><span>다른 구단과 첫 3연전을 마치면 순위에 오릅니다</span></div>`) : wait(trouble || "순위를 불러오는 중입니다")}</div>`;

  let played = false; // 가장 먼 홈런의 숫자를 이번에 센 적이 있는가
  function draw(keep = false) {
    if (!shown) return;
    const c = mine(), scroller = root.querySelector<HTMLElement>(".clubs, .feed, .league, .crewbox, .sheet.long"), y = scroller?.scrollTop ?? 0, cls = scroller?.className, was = root.dataset.v;
    if (page === "result" && !result) page = "";
    if ((page === "call" || page === "result" || page === "foes") && !c) page = "";
    if (keep && tab === "feed" && !page && was === "feed" && league) return freshen();
    const v = page || (tab !== "mine" ? tab : c ? sub : "find");
    const body = page === "look" ? lookPage() : page === "make" ? makePage() : page === "foes" ? foesPage() : page === "call" ? callPage(c!) : page === "result" ? resultPage(c!) : tab === "feed" ? feedPage() : tab === "rank" ? rankPage()
      : !home && logged() ? html`<div class="sheet full">${nav()}${wait(trouble || "구단을 불러오는 중입니다")}${trouble ? again : ""}</div>` : !c ? findPage() : html`<div class="own">${nav()}${mineTop(c)}</div>${sub === "game" ? gamePage(c) : sub === "chat" ? chatPage() : menPage(c)}`;
    root.dataset.v = v;
    root.classList.toggle("enter", was !== v);
    root.innerHTML = body.s;
    const now = root.querySelector<HTMLElement>(".clubs, .feed, .league, .crewbox, .sheet.long");
    if (now && now.className === cls && was === v) now.scrollTop = y;
    on.tabs(!page || page === "foes" || page === "look");
    const s = c?.series;
    if (page === "look" && looked) on.stage(looked.color);
    else if (page === "make") on.stage(draft.color);
    else if (page === "result") on.stage(c!.color);
    else if (page === "call") on.stage(c!.color, target!.color);
    else if (!page && tab === "mine" && c && sub === "game") on.stage(c.color, s ? s.them?.color ?? null : undefined);
    else on.plain();
    if (v === "chat") { const t = $(".talk")!; t.scrollTop = t.scrollHeight; }
    if (v === "feed" && league) {
      for (const n of league.feed) seenFeed.add(n.key);
      if (!played) { played = true; countUp(); }
    } else if (v !== "feed") played = false;
  }
  function countUp() {
    const el = root.querySelector<HTMLElement>("[data-far]");
    if (!el || still()) return;
    const to = Number(el.dataset.far), t0 = performance.now();
    const tick = (t: number) => {
      if (!el.isConnected) return;
      const k = Math.min(1, Math.max(0, (t - t0) / 1100));
      el.textContent = String(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  /** 보던 자리를 그대로 두고 새 소식만 위에서 밀어 넣는다 */
  function freshen() {
    const ul = $(".feed");
    if (!ul || !league) return;
    const more = league.feed.filter((n) => !seenFeed.has(n.key));
    for (const n of league.feed) {
      seenFeed.add(n.key);
      const li = [...ul.children].find((x) => (x as HTMLElement).dataset.key === n.key);
      if (li) { li.querySelector("time")!.textContent = since(n.at); li.querySelector(".clap b")!.textContent = String(n.claps || ""); }
    }
    $(".sheet > .quiet")?.toggleAttribute("hidden", !!league.feed.length);
    if (more.length) ul.insertAdjacentHTML("afterbegin", more.map((n, i) => feedRow(n, i, true).s).join(""));
  }
  async function clap(key: string, b: HTMLElement) {
    if (!logged()) return ask("박수를 치려면 로그인해 주세요", "", "로그인하기", () => on.login());
    const n = league?.feed.find((x) => x.key === key);
    if (!n || n.mine) return void b.animate([{ scale: 1 }, { scale: 0.94 }, { scale: 1 }], 160);
    n.mine = true;
    n.claps++;
    b.ariaPressed = "true";
    b.querySelector("b")!.textContent = String(n.claps);
    b.classList.add("clapped");
    try { n.claps = await api.clap(key); } catch { n.mine = false; n.claps--; b.ariaPressed = "false"; b.classList.remove("clapped"); }
    b.querySelector("b")!.textContent = String(n.claps || "");
  }

  // ---- 창 ----
  let yes: (() => void) | null = null;
  function ask(title: string, text: string, ok: string, go: () => void) {
    yes = go;
    pop.innerHTML = html`<div><h3 id="clubAsk">${title}</h3>${text ? html`<p>${text}</p>` : ""}<button type="button" class="go" data-pop="yes">${ok}</button><button type="button" class="link quit" data-pop="no">닫기</button></div>`.s;
    pop.className = "notice say2";
    if (!pop.open) pop.showModal();
  }
  /** 신고. what은 서버에 보낼 대상, who는 글을 안 볼 수 있는 사람 */
  function accuse(what: { chat?: number; name?: string; code?: number }, name: string, text: string, pic: number | null, who: string | null) {
    pop.innerHTML = html`<div><h3 id="clubAsk">신고하기</h3><div class="what">${who ? head(pic) : ""}<p><small>${name}</small>${text}</p></div><form><ul class="why">${REASONS.map((r, i) => html`<li><label>${r}<input type="radio" name="why" value="${i}"${raw(i ? "" : " checked")} /></label></li>`)}</ul>${who ? html`<label class="row hideit"><span>이 사람 글 안 보기<small>나에게만 안 보입니다</small></span><input type="checkbox" checked /></label>` : ""}<p class="note bad" role="alert"></p><button class="go">신고하기</button></form><p class="tail">누가 신고했는지는 알리지 않습니다</p><button type="button" class="link quit" data-pop="no">닫기</button></div>`.s;
    pop.className = "notice say2 report";
    if (!pop.open) pop.showModal();
    pop.querySelector("form")!.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target as HTMLFormElement, b = f.querySelector<HTMLButtonElement>(".go")!, mute = f.querySelector<HTMLInputElement>("[type=checkbox]")?.checked;
      b.disabled = true;
      try {
        await api.report(what, Number(new FormData(f).get("why")));
        if (who && mute) {
          got(await api.hide(who, true));
          lines = lines.filter((l) => l.name !== who);
          draw();
        }
        ask("신고했습니다", "운영자가 확인하고 조치합니다", "확인", () => {});
      } catch (err) { f.querySelector(".bad")!.textContent = (err as Error).message; b.disabled = false; }
    });
  }
  pop.addEventListener("pointerup", (e) => { if (e.target === pop) pop.close(); });
  pop.addEventListener("click", (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>("[data-pop]")?.dataset.pop;
    if (!k) return;
    const go = yes;
    yes = null;
    pop.close();
    if (k === "yes") go?.();
  });
  async function share(text: string, url: string) {
    try {
      if (navigator.share) return await navigator.share({ title: "홈런 더비", text, url });
      await navigator.clipboard.writeText(`${text} ${url}`);
      ask("주소를 복사했습니다", "친구에게 붙여 넣어 보내세요", "확인", () => {});
    } catch (e) { if ((e as Error).name !== "AbortError") ask("보내지 못했습니다", url, "확인", () => {}); }
  }

  // ---- 누른 것 ----
  async function openLook(code: number, key = "", back: typeof from = page || (tab === "mine" ? "" : tab)) {
    [looked, lookKey, from, page, note, trouble] = [null, key, back, "look", "", ""];
    draw();
    try {
      looked = await api.look(code, key);
      if (!looked) trouble = "없어진 구단입니다";
    } catch (e) { trouble = (e as Error).message; }
    if (page === "look") draw();
  }
  async function openFoes() {
    [page, foes, note, query] = ["foes", null, "", query];
    draw();
    try { foes = await api.foes(query); } catch (e) { note = (e as Error).message; foes = []; }
    if (page === "foes") draw();
  }
  const entered = () => { page = ""; tab = "mine"; sub = "game"; query = ""; save("clubInvite", ""); };
  const DO: Record<string, (a: string, b: string, el: HTMLElement) => unknown> = {
    none() {},
    tab(k) { tab = k as typeof tab; note = trouble = ""; page = ""; draw(); void (tab === "mine" ? pull() : pullLeague()); },
    sub(k) { sub = k as typeof sub; note = ""; openMan = ""; draw(); void (sub === "chat" ? hear() : pull(true)); },
    back() {
      note = trouble = "";
      if (page === "look" && from === "foes") page = "foes";
      else if (page === "call") page = "foes";
      else page = "";
      if (page === "") query = "";
      draw();
    },
    fresh() { if (page === "foes") void openFoes(); else { found = null; home ??= null; draw(); void pull(); } },
    look: (c) => openLook(Number(c)),
    login() { if (looked) save("clubInvite", `${looked.code}.${looked.key ? lookKey : ""}`); on.login(); },
    make() {
      if (!logged()) return ask("로그인하면 구단을 만들 수 있습니다", "", "로그인하기", () => on.login());
      editing = false;
      draft = { name: "", say: "", shape: Math.floor(Math.random() * SHAPES.length), mark: Math.floor(Math.random() * MARKS.length), color: Math.floor(Math.random() * COLORS.length), entry: "open", tier: 0 };
      [page, note] = ["make", ""];
      draw();
    },
    edit() { const c = mine()!; editing = true; draft = { name: c.name, say: c.say, shape: c.shape, mark: c.mark, color: c.color, entry: c.entry, tier: c.tier }; [page, note] = ["make", ""]; draw(); },
    join(c) {
      if (!logged()) return ask("로그인하면 가입할 수 있습니다", "", "로그인하기", () => { save("clubInvite", `${c}.`); on.login(); });
      void act(() => api.join(Number(c), page === "look" ? lookKey : ""), () => { if (mine()) entered(); });
    },
    unask: (c) => act(() => api.unask(Number(c))),
    answer: (n, ok) => act(() => api.answer(n, ok === "1")),
    reply: (id, ok) => act(() => api.reply(Number(id), ok === "1"), () => line?.ping()),
    practice: () => act(() => api.practice(), () => { page = ""; sub = "game"; line?.ping(); }),
    foes: () => { query = ""; return openFoes(); },
    call(c) { target = foes?.find((f) => f.code === Number(c)) ?? null; if (target) { page = "call"; note = ""; draw(); } },
    again() { target = result?.them ? { ...result.them, past: result.past ?? [0, 0], busy: false } : null; if (target) { page = "call"; note = ""; draw(); } },
    result() { if (mine()?.last) { paid = 0; result = mine()!.last; page = "result"; draw(); } },
    man(n) { openMan = openMan === n ? "" : n; draw(); },
    visit: (n) => on.visit(n),
    hide: (n, v) => act(() => api.hide(n, v === "1"), () => { lines = []; }),
    boss: (n) => ask(`${n}님에게 감독을 넘깁니다`, "감독만 도전장을 보내고 선수를 받을 수 있습니다", "넘기기", () => void act(() => api.boss(n), () => { openMan = ""; line?.ping(); })),
    kick: (n) => ask(`${n}님을 내보냅니다`, "7일 동안 다시 들어올 수 없습니다", "내보내기", () => void act(() => api.kick(n), () => { openMan = ""; })),
    giveup() {
      const s = mine()!.series!, lose = !s.practice && s.game > 0, them = s.them?.name ?? PRACTICE.name;
      const [title, text, ok] = s.practice ? ["연습을 그만합니다", "지금까지 친 홈런은 남지 않습니다", "그만하기"] : lose ? ["3연전을 기권합니다", `지금 점수와 상관없이 ${them}에 집니다. 전적과 순위 점수가 깎이고 코인도 받지 못합니다`, "기권하기"] : ["3연전을 취소합니다", "아직 시작하지 않아 전적에 남지 않습니다", "취소하기"];
      ask(title, text, ok, () => void act(() => api.quit(s.id, lose), () => {
        line?.ping();
        const last = mine()?.last;
        if (last?.id === s.id) { save("clubSaw", last.id); celebrate(last); }
      }));
    },
    quit() { const c = mine()!, on3 = c.series && !c.series.practice && c.series.game > 0 && !c.series.over; ask("구단에서 탈퇴합니다", c.n === 1 ? `마지막 선수가 나가면 구단이 없어집니다${on3 ? ". 하던 3연전은 기권패가 됩니다" : ""}` : c.boss ? "감독은 가장 오래된 선수가 이어받습니다" : "다시 들어오려면 가입해야 합니다", "탈퇴하기", () => void act(async () => { const h = await api.leave(); line?.ping(); return h; }, () => { page = ""; found = null; void pull(true); })); },
    report(k, id) {
      if (k === "club" && looked) return logged() ? accuse({ code: looked.code }, looked.name, looked.say, null, null) : ask("로그인하면 신고할 수 있습니다", "", "로그인하기", () => on.login());
      if (k === "man") { const m = mine()!.men.find((m) => m.name === id); if (m) accuse({ name: m.name }, m.name, "", m.face, m.name); return; }
      const l = lines.find((l) => l.id === Number(id));
      if (l) accuse({ chat: l.id }, `${l.name}, ${clock.format(new Date(l.at))}`, l.text, l.face, l.name);
    },
    quick: (q) => send(q),
    clap: (_a, _b, b) => clap(b.dataset.do!.slice(5), b),
    invite() { const c = mine()!; void share(`${c.name} 구단에 들어오세요. 홈런 더비 3연전을 같이 합니다`, `${location.origin}/?club=${c.code}.${c.invite}`); },
    boast() { const c = mine()!, { a, b } = verdict(result!); void share(`${c.name}, ${result!.them?.name ?? PRACTICE.name} 상대로 3연전 ${result!.quit ? "기권승" : `${a}승 ${b}패`}!`, `${location.origin}/?club=${c.code}`); },
    bat: () => on.choose(() => void hit()),
  };
  async function hit() {
    const c = mine()!;
    if (busy) return;
    busy = true;
    root.classList.add("busy");
    note = "";
    let b: api.AtBat | null = null;
    try { b = await api.bat(); } catch (e) { note = (e as Error).message; }
    busy = false;
    root.classList.remove("busy");
    if (b && shown) on.play(b, c.color, c.series?.them?.color ?? null);
    else draw();
  }
  root.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-do]");
    if (!b || (b as HTMLButtonElement).disabled) return;
    const [k, a = "", c = ""] = b.dataset.do!.split(":");
    if (Object.hasOwn(DO, k)) void DO[k](a, c, b);
  });
  const keepDraft = () => { draft.name = $<HTMLInputElement>("#clubName")?.value ?? draft.name; draft.say = $<HTMLInputElement>("#clubIntro")?.value ?? draft.say; draft.tier = Number($<HTMLSelectElement>("#clubTier")?.value ?? draft.tier); };
  root.addEventListener("change", (e) => {
    const i = e.target as HTMLInputElement, k = i.dataset.pick;
    if (page !== "make") return;
    keepDraft();
    if (k === "entry") draft.entry = i.value;
    else if (k === "shape" || k === "mark" || k === "color") {
      draft[k] = Number(i.value);
      const big = $(".bigcrest")!;
      big.innerHTML = crest(draft);
      if (!still()) big.firstElementChild!.animate([{ scale: 0.86 }, { scale: 1.06 }, { scale: 1 }], { duration: 240, easing: "ease-out" });
      if (k === "color") on.stage(draft.color);
    }
  });
  root.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = (e.target as HTMLElement).dataset.form;
    if (f === "say") return void send($<HTMLInputElement>("#clubSay")!.value);
    (document.activeElement as HTMLElement | null)?.blur();
    if (f === "find") {
      query = clean($<HTMLInputElement>("#clubFind")!.value);
      if (page === "foes") return void openFoes();
      found = null;
      draw();
      void api.list(query).then((l) => (found = l), (err) => { found = []; note = (err as Error).message; }).then(() => { if (shown && !page && tab === "mine") draw(); });
    } else if (f === "make") {
      keepDraft();
      const bad = (!editing && clubProblem(draft.name)) || textProblem(draft.say, 30), { name, ...s } = { ...draft, say: clean(draft.say) };
      if (bad) { const p = $(".mkf .bad")!; p.textContent = bad; return; }
      if (!editing && coins() < CLUB_PRICE) return;
      void act(() => (editing ? api.edit(s) : api.make(clean(name), s)), () => { if (editing) { page = ""; line?.ping(); } else { if (!everything()) give(-CLUB_PRICE); on.purse(); entered(); } });
    } else if (f === "call") {
      const say = clean($<HTMLInputElement>("#clubCall")!.value), bad = textProblem(say, 20);
      if (bad) { $(".sheet .bad")!.textContent = bad; return; }
      void act(() => api.challenge(target!.code, say), () => { page = ""; tab = "mine"; sub = "game"; line?.ping(); });
    }
  });
  // 채팅을 칠 때 자판이 입력 칸을 가리지 않게 한다. 자판은 화면 크기를 바꾸지 않고 위에 덮인다
  const lift = () => {
    const v = window.visualViewport, open = document.activeElement?.id === "clubSay";
    const kb = open && v ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0;
    root.style.setProperty("--kb", `${kb}px`);
    if (sub === "chat" && !page && tab === "mine" && shown) on.tabs(!open);
    if (open) { scrollTo(0, 0); const t = $(".talk"); if (t) t.scrollTop = t.scrollHeight; }
  };
  visualViewport?.addEventListener("resize", lift);
  root.addEventListener("focusin", lift);
  root.addEventListener("focusout", () => setTimeout(lift, 60));
  setInterval(() => {
    if (!shown || document.hidden || busy || pop.open) return;
    if (!page && tab === "feed") void pullLeague(true);
    else if (!page && tab === "mine" && mine()) void (sub === "chat" ? hear() : typing() ? undefined : pull(true));
  }, 20_000);

  return {
    /** 화면이 열리고 닫힐 때 */
    show(is: boolean) {
      if (!is) { shown = false; return listen(); }
      const first = !shown;
      shown = true;
      const inv = /^(\d{4,6})\.?([0-9a-f]{12})?$/.exec(load("clubInvite", ""));
      if (inv && !mine()) { save("clubInvite", ""); void pull(true); return void openLook(Number(inv[1]), inv[2] ?? "", ""); }
      const fresh = mine()?.last;
      if (first && !page && fresh && fresh.id !== load("clubSaw", 0)) { save("clubSaw", fresh.id); celebrate(fresh); }
      draw();
      listen();
      if (tab !== "mine") return void pullLeague(true);
      if (sub === "chat" && mine()) void hear();
      void pull().then(() => {
        const last = mine()?.last;
        if (shown && !page && last && last.id !== load("clubSaw", 0)) { save("clubSaw", last.id); celebrate(last); draw(); }
      });
    },
    /** 타석을 마쳤거나 구단에 돌아올 때 경기 칸을 편다 */
    toGame() { page = ""; tab = "mine"; sub = "game"; },
    async finish(id: string, inputs: Parameters<typeof api.swung>[1], bat: Parameters<typeof api.swung>[2]) {
      got(await api.swung(id, inputs, bat));
      line?.ping();
      return mine()?.series ?? null;
    },
    /** 구단에 든 사람에게만 새 소식이 있는지 미리 묻는다 */
    peek() { if (logged() && load("inClub", false) && !shown) void api.home().then(got, () => {}); },
    /** 다른 계정으로 바뀌었다 */
    reset() { home = null; found = null; lines = []; result = null; if (page === "result" || page === "call" || page === "foes") page = ""; on.badge(0); listen(); },
  };
}
export type ClubUi = ReturnType<typeof createClub>;
