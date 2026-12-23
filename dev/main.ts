import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./style.css";
import bossArt from "../src/assets/mode-boss.webp";
import derbyArt from "../src/assets/mode-derby.webp";
import realArt from "../src/assets/mode-real.webp";
import rushArt from "../src/assets/mode-rush.webp";
import saveArt from "../src/assets/mode-save.webp";
import { ADMIN_NONCE, GOOGLE_CLIENT } from "../src/config";
import { bars, rows, tipBox, type Bar } from "./charts";
import { h } from "./dom";
import stadium from "./stadium.webp";
import type { Account, Stats } from "./types";

const ENDPOINT = "https://taglvsjsbbxydyguidbs.supabase.co/functions/v1/derby-admin";
const KEY = "sb_publishable_0e33I6iouoQRvWZ_07RKBw_0bAVhPvg"; // 공개용 키. 이것만으로는 아무것도 볼 수 없다
const IDLE_MS = 30 * 60_000;
const app = document.querySelector<HTMLElement>("#app")!;

// 로그인 증표는 이 변수에만 둔다. 저장소나 쿠키에 남기지 않아 창을 닫거나 새로고침하면 사라진다
let credential = "";
let days = 30;
let idle = 0;

interface Gsi {
  initialize(o: object): void;
  renderButton(el: HTMLElement, o: object): void;
  disableAutoSelect(): void;
}
const gsi = () => (window as unknown as { google?: { accounts: { id: Gsi } } }).google?.accounts.id;

const MODE: Record<string, string> = { derby: "홈런 더비", rush: "30초 더비", real: "실전 야구", save: "투수 등판", boss: "도장깨기", ranked: "랭킹전", duel: "친구 홈런 대결", "duel-real": "친구 실전 야구" };
const WORD: Record<string, string> = { guest: "로그인 없이", google: "구글 로그인", mobile: "폰", tablet: "태블릿", desktop: "컴퓨터", android: "안드로이드", ios: "아이폰, 아이패드", windows: "윈도우", macos: "맥", linux: "리눅스",
  chrome: "크롬", safari: "사파리", firefox: "파이어폭스", edge: "엣지", other: "그 밖", ko: "한국어", en: "영어", ja: "일본어", zh: "중국어", und: "알 수 없음" };
const word = (k: string) => (Object.hasOwn(WORD, k) ? WORD[k] : k);
const modeName = (k: string) => (Object.hasOwn(MODE, k) ? MODE[k] : k);
const n = (v: number) => v.toLocaleString("ko");
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "-");
const seoul = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("ko", { timeZone: "Asia/Seoul", ...o }); return (s: string) => f.format(new Date(s)); };
const when = seoul({ month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const date = seoul({ year: "numeric", month: "numeric", day: "numeric" });
const kday = new Intl.DateTimeFormat("sv", { timeZone: "Asia/Seoul" });

function lock(say = "") {
  credential = "";
  last = null;
  clearTimeout(idle);
  tipBox().hidden = true;
  const slot = h("div", { class: "slot" });
  app.className = "login";
  app.replaceChildren(picture(stadium, "sky"), h("div", { class: "gate" }, picture("/icon-192.png", "logo"), h("h1", {}, "홈런 더비"), h("p", {}, "개발자 전용. 등록된 구글 계정만 들어올 수 있습니다"), slot, h("p", { class: "bad", role: "alert" }, say)));
  const draw = () => {
    gsi()!.initialize({ client_id: GOOGLE_CLIENT, nonce: ADMIN_NONCE, auto_select: false, itp_support: true, callback: (r: { credential: string }) => { credential = r.credential; void open(); } });
    gsi()!.renderButton(slot, { type: "standard", theme: "outline", size: "large", shape: "pill", text: "signin_with", locale: "ko", width: 280 });
  };
  if (gsi()) draw();
  else {
    const tag = document.querySelector("#gsi")!;
    tag.addEventListener("load", draw, { once: true });
    tag.addEventListener("error", () => slot.replaceChildren("구글 로그인을 불러오지 못했습니다. 새로고침해 주세요"), { once: true });
  }
}
function awake() {
  clearTimeout(idle);
  if (credential) idle = window.setTimeout(() => lock("30분 동안 쓰지 않아 잠갔습니다"), IDLE_MS);
}
for (const e of ["pointerdown", "keydown"]) addEventListener(e, awake, { passive: true });
// 뒤로 가기로 되살아난 화면에 통계가 남아 있지 않게 한다
addEventListener("pagehide", () => lock());

let asked = 0;
async function open() {
  const mine = ++asked;
  app.setAttribute("aria-busy", "true");
  try {
    const r = await fetch(ENDPOINT, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20_000), body: JSON.stringify({ credential, days }) });
    if (mine !== asked || !credential) return;
    if (r.status === 403) return lock(app.className === "login" ? "이 계정으로는 들어올 수 없습니다" : "로그인이 끝났습니다. 다시 로그인해 주세요");
    if (!r.ok) throw new Error();
    draw(await r.json());
    awake();
  } catch {
    if (mine !== asked) return;
    if (app.className === "login") lock("통계를 불러오지 못했습니다. 잠시 뒤 다시 해 주세요");
    else document.querySelector("#say")!.textContent = "새로 불러오지 못했습니다. 아래는 이전에 받은 통계입니다";
  } finally {
    app.removeAttribute("aria-busy");
  }
}

const card = (title: string, note: string, ...body: Node[]) => h("section", { class: "card" }, h("h2", {}, title), note ? h("p", { class: "note" }, note) : null, ...body);
const table = (label: string, head: string[], body: (string | number)[][]) => h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": label },
  h("table", {}, h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col" }, t)))), h("tbody", {}, ...body.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, c)))))));
/** 그림 주소는 이 코드에 묶인 파일만 쓴다. 서버 응답으로는 정할 수 없다 */
const picture = (src: string, cls: string) => { const i = h("img", { class: cls, alt: "" }) as HTMLImageElement; i.src = src; return i; };
const ART: Record<string, string> = { derby: derbyArt, rush: rushArt, real: realArt, save: saveArt, boss: bossArt, ranked: derbyArt, duel: rushArt, "duel-real": realArt };
const took = (s: number) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`);

type Key = "people" | "entries" | "plays" | "signups";
let pick: Key = "people";
let last: Stats | null = null;
const narrow = matchMedia("(max-width: 720px)");
narrow.addEventListener("change", () => { if (credential && last) draw(last); });

/** 전광판. 숫자를 누르면 아래 그래프가 그 숫자로 바뀐다 */
function scoreboard(s: Stats) {
  const from = (v: string | null) => (v ? kday.format(new Date(v)) : "9999");
  const M: Record<Key, { name: string; unit: string; from: string }> = {
    people: { name: "온 사람", unit: "명", from: from(s.since.people) }, entries: { name: "입장", unit: "번", from: from(s.since.entries) },
    plays: { name: "게임", unit: "판", from: from(s.since.plays) }, signups: { name: "새 계정", unit: "명", from: "" },
  };
  const [today, before] = [s.daily.at(-1)!, s.daily.at(-2)!];
  const plot = h("div", { class: "plot" });
  const tabs = (Object.keys(M) as Key[]).map((k) => {
    const m = M[k], diff = today[k] - before[k];
    return h("button", { type: "button", class: "stat", onclick: () => { pick = k; show(); } }, h("span", {}, m.name),
      h("strong", {}, today.d < m.from ? "-" : n(today[k]), h("small", {}, m.unit)),
      h("span", { class: "note" }, before.d < m.from ? "오늘부터 기록" : diff === 0 ? "어제와 같음" : `어제보다 ${n(Math.abs(diff))}${m.unit} ${diff > 0 ? "많음" : "적음"}`));
  });
  function show() {
    const m = M[pick];
    tabs.forEach((t, i) => t.setAttribute("aria-pressed", String(Object.keys(M)[i] === pick)));
    const data: Bar[] = s.daily.map((d) => ({ label: `${+d.d.slice(5, 7)}/${+d.d.slice(8)}`, title: `${+d.d.slice(5, 7)}월 ${+d.d.slice(8)}일`, value: d.d < m.from ? null : d[pick] }));
    const known = data.filter((d) => d.value !== null);
    const sum = known.reduce((a, d) => a + d.value!, 0);
    // 온 사람은 날마다 다시 세므로 더하면 안 된다
    const said = pick === "people" ? `하루 평균 ${n(Math.round(sum / Math.max(1, known.length)))}명` : `모두 ${n(sum)}${m.unit}`;
    plot.replaceChildren(h("p", {}, h("b", {}, `최근 ${s.days}일 ${m.name}`), h("span", { class: "note" }, said)), bars(m.name, data, m.unit, narrow.matches ? [360, 190] : [1080, 230], Math.ceil(s.days / (narrow.matches ? 5 : 10))));
  }
  show();
  const t = s.total;
  const all: [string, number, string, string][] = [["계정", t.accounts, "명", `구글 로그인 ${n(t.google)}명`], ["입장", t.entries, "번", s.since.entries ? `${date(s.since.entries)}부터` : ""],
    ["게임", t.plays, "판", s.since.plays ? `끝까지 ${pct(t.finished, t.plays)}` : "아직 기록 없음"], ["랭킹전", t.ranked, "판", "끝까지 한 판"]];
  return h("section", { class: "hero" }, picture(stadium, "sky"),
    h("header", {}, picture("/icon-192.png", "logo"), h("h1", {}, "홈런 더비"),
      h("div", { class: "tools" },
        h("div", { class: "seg", role: "group", "aria-label": "기간" }, ...[7, 30, 90].map((d) => h("button", { type: "button", "aria-pressed": String(d === s.days), onclick: () => { days = d; void open(); } }, `${d}일`))),
        h("button", { type: "button", onclick: () => void open() }, "새로고침"),
        h("button", { type: "button", onclick: () => { gsi()?.disableAutoSelect(); lock("로그아웃했습니다"); } }, "로그아웃"))),
    h("div", { class: "lead" }, h("h2", {}, "오늘 경기장"), h("p", { class: "note", id: "say", role: "status" }, `${when(s.now)} 기준, 한국 시각`)),
    h("div", { class: "stats", role: "group", "aria-label": "오늘. 누르면 그래프가 바뀝니다" }, ...tabs), plot,
    h("dl", { class: "sofar" }, ...all.map(([name, v, u, note]) => h("div", {}, h("dt", {}, `지금까지 ${name}`), h("dd", {}, n(v), h("small", {}, u)), h("dd", { class: "note" }, note)))));
}

function modes(s: Stats) {
  if (!s.modes.length) return card("모드 인기", "", h("p", { class: "empty" }, "아직 기록이 없습니다. 새 버전에서 한 판이라도 하면 여기에 보입니다"));
  return card("모드 인기", "끝까지 한 비율이 낮으면 어렵거나 지루한 모드일 수 있습니다", h("ul", { class: "modes" }, ...s.modes.map((m) => {
    const fill = h("i"), done = m.plays ? m.finished / m.plays : 0;
    fill.style.width = `${done * 100}%`;
    return h("li", {}, picture(Object.hasOwn(ART, m.mode) ? ART[m.mode] : derbyArt, "art"), h("div", {}, h("h3", {}, modeName(m.mode)), h("strong", {}, n(m.plays), h("small", {}, "판")),
      h("p", {}, `${n(m.people)}명이 했고 ${pct(m.finished, m.plays)}가 끝까지`), h("em", {}, fill),
      h("p", { class: "note" }, [m.secs === null ? "" : `한 판 ${took(m.secs)}`, m.won === null ? "" : `승률 ${m.won}%`, m.homers === null ? "" : `홈런 평균 ${m.homers}개`].filter(Boolean).join(", "))));
  })));
}

function funnel(s: Stats) {
  const f = s.funnel;
  const steps: [string, number][] = [["들어왔다", f.entered], ["게임을 시작했다", f.played], ["끝까지 했다", f.finished]];
  return card("끝까지 했나", "크게 줄어드는 곳이 먼저 고칠 곳입니다", rows(steps.map(([name, v], i) => ({ name, value: v, note: i ? `${n(steps[i - 1][1] - v)}명 떠남` : "" })), "명", f.entered),
    h("p", { class: "note" }, `들어온 사람 중 ${pct(f.account, f.entered)}가 계정을 만들었습니다`));
}

function draw(s: Stats) {
  const mix = (name: string, k: string) => {
    const all = Object.entries(s.mix?.[k] ?? {}).sort((a, b) => b[1] - a[1]), sum = all.reduce((t, x) => t + x[1], 0);
    return h("div", {}, h("h3", {}, name), rows(all.slice(0, 4).map(([v, c]) => ({ name: word(v), value: c, note: pct(c, sum) })), "번", sum));
  };
  // 다 만든 뒤에 바꾼다. 응답이 망가졌으면 보던 화면이 그대로 남는다
  const parts = [
    scoreboard(s), people(s.accounts), modes(s),
    h("div", { class: "grid3" }, funnel(s),
      card("다시 온 사람", "처음 온 날에서 그만큼 지난 날에 또 왔는지 봅니다", rows(s.back.map((b) => ({ name: `${b.after}일 뒤`, value: b.came, note: b.of ? `${n(b.of)}명 중 ${pct(b.came, b.of)}` : "아직 날이 안 됨" })), "명", Math.max(1, ...s.back.map((b) => b.of)))),
      card("몇 시에 많이 오나", "릴스와 게시물을 올릴 시간을 고를 때 보세요", bars("시간별 입장", s.hours.map((v, i) => ({ label: `${i}시`, title: `${i}시부터 ${i + 1}시`, value: v })), "번", [360, 190], 5))),
    card("무엇으로 들어오나", `최근 ${s.days}일 입장`, h("div", { class: "mix" }, mix("로그인", "method"), mix("기기", "device"), mix("운영체제", "platform"), mix("브라우저", "browser"), mix("언어", "language"), mix("게임 버전", "version"))),
    h("details", { class: "card" }, h("summary", {}, "하루하루 숫자를 표로 보기"), table("하루하루 숫자", ["날짜", "온 사람", "입장", "게임", "랭킹전", "새 계정"], [...s.daily].reverse().map((d) => [d.d, n(d.people), n(d.entries), n(d.plays), n(d.ranked), n(d.signups)]))),
    tipBox()];
  last = s;
  app.className = "";
  app.replaceChildren(...parts);
}

const ago = (t: string) => {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(t)) / 60_000));
  return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`;
};
type Col = [string, (a: Account) => string | number, (a: Account) => number | string];
const COLS: Col[] = [
  ["닉네임", (a) => a.name, (a) => a.name], ["입장", (a) => n(a.entries), (a) => a.entries], ["온 날", (a) => n(a.days), (a) => a.days], ["게임", (a) => n(a.plays), (a) => a.plays],
  ["끝까지", (a) => pct(a.finished, a.plays), (a) => (a.plays ? a.finished / a.plays : -1)], ["랭킹전", (a) => n(a.ranked), (a) => a.ranked], ["홈런", (a) => n(a.homers), (a) => a.homers],
  ["최고 비거리", (a) => (a.best ? `${Math.round(a.best)}m` : "-"), (a) => a.best ?? 0], ["이번 주", (a) => (a.rank ? `${n(a.rank)}위` : "-"), (a) => -(a.rank ?? 1e9)], ["마지막", (a) => ago(a.last), (a) => a.last], ["가입", (a) => date(a.created), (a) => a.created],
];
const view = { by: 9, down: true, find: "", more: 20 }; // 새로고침해도 보던 차례를 지킨다

/** 계정별 표. 줄을 누르면 모드별 횟수가 펼쳐진다 */
function people(all: Account[]) {
  const [head, body, foot] = [h("tr"), h("tbody"), h("p", { class: "note" })];
  const more = h("button", { type: "button", onclick: () => { view.more += 100; fill(); } }, "더 보기");
  const find = h("input", { type: "search", placeholder: "닉네임 찾기", "aria-label": "닉네임 찾기", maxlength: 8, autocomplete: "off", value: view.find, oninput: (e: Event) => { view.find = (e.target as HTMLInputElement).value.trim().toLowerCase(); fill(); } });
  const most = { entries: Math.max(1, ...all.map((a) => a.entries)), plays: Math.max(1, ...all.map((a) => a.plays)) };
  const meter = (v: number, max: number) => { const i = h("i"); i.style.width = `${(100 * v) / max}%`; return v ? h("em", {}, i) : null; };
  function fill() {
    head.replaceChildren(...COLS.map(([name], i) => h("th", { scope: "col", "aria-sort": view.by === i ? (view.down ? "descending" : "ascending") : undefined },
      h("button", { type: "button", onclick: () => { if (view.by === i) view.down = !view.down; else [view.by, view.down] = [i, i > 0]; fill(); (head.children[i].firstChild as HTMLElement).focus(); } }, name, view.by === i ? (view.down ? " ▼" : " ▲") : ""))));
    const key = COLS[view.by][2];
    const list = all.filter((a) => a.name.toLowerCase().includes(view.find)).sort((a, b) => {
      const [x, y] = [key(a), key(b)];
      return (typeof x === "string" ? x.localeCompare(y as string, "ko") : x - (y as number)) * (view.down ? -1 : 1);
    });
    body.replaceChildren(...list.slice(0, view.more).flatMap((a) => {
      const played = Object.entries(a.modes).sort((x, y) => y[1] - x[1]).map(([m, c]) => `${modeName(m)} ${n(c)}판`).join(", ");
      const extra = h("tr", { class: "extra", hidden: true }, h("td", { colspan: COLS.length }, [a.google ? "구글 로그인" : "로그인 안 함", a.platform ? `${word(a.platform)} ${word(a.browser ?? "other")}` : "", a.top === null ? "" : `랭킹전 최고 홈런 ${a.top}개`, played || "아직 기록된 게임이 없습니다"].filter(Boolean).join(" / ")));
      const open = h("button", { type: "button", class: "who", "aria-expanded": "false", onclick: () => { extra.hidden = !extra.hidden; open.setAttribute("aria-expanded", String(!extra.hidden)); } }, a.name);
      return [h("tr", {}, h("th", { scope: "row" }, open), ...COLS.slice(1).map((c, i) => h("td", {}, c[1](a), i === 0 || i === 2 ? meter(i ? a.plays : a.entries, i ? most.plays : most.entries) : null))), extra];
    }));
    more.hidden = list.length <= view.more;
    foot.textContent = list.length ? `${n(list.length)}명 중 ${n(Math.min(view.more, list.length))}명` : "찾는 닉네임이 없습니다";
  }
  fill();
  return h("section", { class: "card people" }, h("div", { class: "top" }, h("h2", {}, "계정 기록"), find), h("p", { class: "note" }, "제목을 누르면 순서가 바뀌고, 닉네임을 누르면 어떤 모드를 했는지 보입니다"),
    h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": "계정 기록" }, h("table", {}, h("thead", {}, head), body)), foot, more);
}

lock();
