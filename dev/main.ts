import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./style.css";
import bossArt from "../src/assets/mode-boss.webp";
import derbyArt from "../src/assets/mode-derby.webp";
import realArt from "../src/assets/mode-real.webp";
import rushArt from "../src/assets/mode-rush.webp";
import saveArt from "../src/assets/mode-save.webp";
import swingArt from "../src/assets/mode-swing.webp";
import { ADMIN_NONCE, GOOGLE_CLIENT } from "../src/config";
import { half, newKey, sign, type Ask } from "../supabase/functions/derby-admin/device";
import { SHOP } from "../src/bats";
import { CHEERS, FITS } from "../src/closet";
import { PITCH_NAME } from "../src/pitch-name";
import { QUESTS } from "../src/quest";
import { place } from "../src/rank";
import { bars, bubbles, donut, rings, rows, spark, tipBox, type Bar } from "./charts";
import { forget, keep, saved, type Device } from "./device";
import { h } from "./dom";
import stadium from "./stadium.webp";
import { manage } from "./manage";
import { reports } from "./reports";
import { clock, spent } from "./time";
import type { Account, Live, Stats } from "./types";
import { button, card, hms, icon, ICON, picture, table, type Kids, toGame } from "./ui";

const ENDPOINT = "https://taglvsjsbbxydyguidbs.supabase.co/functions/v1/derby-admin";
const KEY = "sb_publishable_0e33I6iouoQRvWZ_07RKBw_0bAVhPvg"; // 공개용 키. 이것만으로는 아무것도 볼 수 없다
const IDLE_MS = 30 * 60_000;
const app = document.querySelector<HTMLElement>("#app")!;

// 구글 증표는 이 변수에만 둔다. 자동 로그인을 골라도 저장하는 것은 증표가 아니라 꺼낼 수 없는 열쇠다
let credential = "";
let device: Device | null = null;
let auto = true; // 이 기기에서 자동 로그인
const inside = () => !!(credential || device);
let days = 1;
let idle = 0;

interface Gsi {
  initialize(o: object): void;
  renderButton(el: HTMLElement, o: object): void;
  disableAutoSelect(): void;
}
const gsi = () => (window as unknown as { google?: { accounts: { id: Gsi } } }).google?.accounts.id;

const MODE: Record<string, string> = { derby: "홈런 더비", rush: "30초 더비", real: "실전 야구", save: "투수 등판", boss: "도장깨기", swing: "풀스윙", ranked: "랭킹전", duel: "친구 홈런 대결", "duel-real": "친구 실전 야구" };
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
  device = null;
  last = null;
  clearTimeout(idle);
  tipBox().hidden = true;
  const slot = h("div", { class: "slot" });
  const box = h("input", { type: "checkbox", checked: auto, onchange: () => { auto = box.checked; } }) as HTMLInputElement;
  app.className = "login";
  app.replaceChildren(picture(stadium, "sky"), h("div", { class: "gate" }, picture("/icon-192.png", "logo"), h("h1", {}, "홈런 더비"), h("p", {}, "개발자 전용. 등록된 구글 계정만 들어올 수 있습니다"), slot, h("label", { class: "auto" }, box, "이 기기에서 자동 로그인"), h("p", { class: "bad", role: "alert" }, say)));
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
  if (credential && !device) idle = window.setTimeout(() => lock("30분 동안 쓰지 않아 잠갔습니다"), IDLE_MS);
}
for (const e of ["pointerdown", "keydown"]) addEventListener(e, awake, { passive: true });
// 뒤로 가기로 되살아난 화면에 통계가 남아 있지 않게 한다
addEventListener("pagehide", () => lock());
addEventListener("pageshow", (e) => { if (e.persisted) void enter(); });

const send = (body: object, more: RequestInit = {}) => fetch(ENDPOINT, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20_000), body: JSON.stringify(body), ...more });
const asDevice = async (d: Device, act: Ask["act"], text?: string) => { const a: Ask = { device: d.id, at: Date.now(), act, days, ...(text !== undefined && { text }) }; return { ...a, sig: await sign(d.key, a) }; };

/** 자동 로그인을 해 둔 기기면 바로 들어가고, 아니면 로그인 화면을 보인다 */
async function enter() {
  lock();
  const d = await saved();
  if (!d || inside()) return;
  device = d;
  app.classList.add("opening");
  await open();
  app.classList.remove("opening");
}
/** 서버와 이 브라우저에서 모두 지운다. 서버에 닿지 못해도 열쇠가 없어져 다시 쓸 수 없다 */
async function leave() {
  const d = device;
  gsi()?.disableAutoSelect();
  lock("로그아웃했습니다");
  await forget();
  if (d) await send(await asDevice(d, "out"), { keepalive: true }).catch(() => {});
}

/** 바꾸는 요청을 보낸다. 되면 빈 글, 안 되면 까닭을 준다 */
async function post(act: "set" | "hide" | "judge", value: object): Promise<string> {
  const text = JSON.stringify(value), d = device;
  try {
    const r = await send(d ? await asDevice(d, act, text) : { credential, act, text });
    if (r.status === 403) { lock("로그인이 끝났습니다. 다시 로그인해 주세요"); return "로그인이 끝났습니다"; }
    if (r.ok) { await open(); return ""; }
    return r.status === 400 ? String((await r.json()).error) : "서버에 문제가 생겨 바꾸지 못했습니다";
  } catch { return "인터넷이 끊겨 바꾸지 못했습니다. 다시 해 주세요"; }
}

let asked = 0;
async function open() {
  const mine = ++asked;
  app.setAttribute("aria-busy", "true");
  try {
    // 처음 로그인할 때 열쇠를 만들고, 다음부터는 구글 증표 대신 그 열쇠로 서명한다
    const was = device, pair = !was && auto && app.classList.contains("login") ? await newKey().catch(() => null) : null;
    const r = await send(was ? await asDevice(was, "see") : { credential, days, ...(pair && { key: await half(pair) }) });
    if (mine !== asked || !inside()) return;
    if (r.status === 403 && was) {
      await forget();
      return lock("자동 로그인이 끝났습니다. 다시 로그인해 주세요");
    }
    if (r.status === 403) return lock(app.classList.contains("login") ? "이 계정으로는 들어올 수 없습니다" : "로그인이 끝났습니다. 다시 로그인해 주세요");
    if (!r.ok) throw new Error();
    const got = await r.json();
    if (mine !== asked || !inside()) return;
    if (pair && typeof got.device === "string") {
      const d = { id: got.device, key: pair.privateKey };
      if (await keep(d)) device = d;
      if (mine !== asked || !inside()) return;
    }
    for (const a of (got as Stats).accounts) a.time = got.more.who[a.id];
    heard(got.live);
    draw(got);
    awake();
  } catch {
    if (mine !== asked) return;
    if (app.classList.contains("login")) lock(device ? "통계를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요" : "통계를 불러오지 못했습니다. 잠시 뒤 다시 해 주세요");
    else document.querySelector("#say")!.textContent = "새로 불러오지 못했습니다. 아래는 이전에 받은 통계입니다";
  } finally {
    app.removeAttribute("aria-busy");
  }
}

/** 지금 접속한 사람. 페이지를 보는 동안 30초마다 이것만 다시 받는다 */
let live: Live = { guests: 0, ids: [] }, online = new Set<number>(), relist = () => {};
// 표에는 계정만 있어, 손님까지 더한 수만 적으면 표와 달라 보인다
const inNow = () => (live.guests ? `온라인 계정 ${n(live.ids.length)}명, 손님 ${n(live.guests)}명` : `지금 ${n(live.ids.length)}명 온라인`);
const inWho = () => `손님은 로그인하지 않은 사람입니다. 누르면 온라인인 계정을 봅니다`;
function heard(v: Live) {
  live = v;
  online = new Set(v.ids);
  const pill = document.querySelector<HTMLElement>("#live");
  if (pill) [pill.querySelector("span")!.textContent, pill.title] = [inNow(), inWho()];
  for (const el of document.querySelectorAll<HTMLElement>("[data-who]")) el.classList.toggle("live", online.has(+el.dataset.who!));
  relist();
}
setInterval(async () => {
  if (!inside() || !last || document.hidden) return;
  try {
    const d = device, r = await send(d ? await asDevice(d, "live") : { credential, act: "live" });
    if (r.ok && inside() && last) heard(await r.json());
  } catch { /* 다음 번에 다시 받는다 */ }
}, 30_000);

const ART: Record<string, string> = { derby: derbyArt, rush: rushArt, real: realArt, save: saveArt, boss: bossArt, swing: swingArt, ranked: derbyArt, duel: rushArt, "duel-real": realArt };
const art = (mode: string) => picture(Object.hasOwn(ART, mode) ? ART[mode] : derbyArt, "art");
const ago = (t: string) => {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(t)) / 60_000));
  return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`;
};
const seenAt = (a: Account) => (online.has(a.id) ? "온라인" : ago(a.last));
const face = (a: Account) => h("span", { class: `face f${a.id % 5}${online.has(a.id) ? " live" : ""}`, "data-who": a.id, "aria-hidden": "true" }, [...a.name][0]?.toUpperCase());
/** 진한 카드 뒤에 까는 야구공 실밥 무늬 */
const arcs = () => h("svg", { viewBox: "0 0 200 200", class: "arcs", "aria-hidden": "true" }, ...[60, 95, 130].map((r) => h("circle", { cx: 170, cy: 200, r })));
const span = (s: Stats) => (s.days === 1 ? "오늘" : `최근 ${s.days}일`);
const said = (v: number, unit = "") => (v ? `${n(v)}${unit}` : "-");

// 메뉴. 주소 뒤 #에는 메뉴 이름만 들어가고, 여기 없는 이름은 요약으로 본다
const PAGES = { home: ["요약", "home", home], people: ["계정", "people", people], time: ["시간", "clock", (s: Stats) => clock(s, see)], modes: ["모드", "play", modes], visits: ["방문", "chart", visits], reports: ["신고", "flag", (s: Stats) => reports(s, post, see)], manage: ["관리", "tune", (s: Stats) => manage(s, post, () => draw(s))] } as const;
type Page = keyof typeof PAGES;
const here = (): Page => { const k = location.hash.slice(1); return Object.hasOwn(PAGES, k) ? (k as Page) : "home"; };
let last: Stats | null = null;
addEventListener("hashchange", () => { if (inside() && last) { draw(last); scrollTo(0, 0); } });

function draw(s: Stats) {
  const page = here(), [title, , body] = PAGES[page], t = s.total;
  const range = h("div", { class: "seg", role: "group", "aria-label": "기간" }, ...[1, 7, 30, 90].map((d) => h("button", { type: "button", "aria-pressed": String(d === s.days), onclick: () => { days = d; void open(); } }, d === 1 ? "오늘" : `${d}일`)));
  // 다 만든 뒤에 바꾼다. 응답이 망가졌으면 보던 화면이 그대로 남는다
  const quick = h("input", { type: "search", placeholder: "닉네임 찾기", "aria-label": "닉네임 찾기", maxlength: 8, autocomplete: "off" }) as HTMLInputElement;
  const seek = h("form", { class: "find", role: "search", onsubmit: (e: Event) => { e.preventDefault(); [view.find, view.only, view.at, chosen] = [quick.value.trim().toLowerCase(), 0, 0, -1]; location.hash = "people"; } }, icon("find"), quick);
  const parts = [
    h("aside", { class: "side" },
      h("div", { class: "brand" }, picture("/icon-192.png", "logo"), h("b", {}, "홈런 더비")),
      h("nav", { "aria-label": "메뉴" }, h("p", {}, "메뉴"), ...(Object.keys(PAGES) as Page[]).map((k) => button("", () => { chosen = -1; location.hash = k; }, icon(PAGES[k][1]), h("span", {}, PAGES[k][0]), k === "people" ? h("small", {}, n(t.accounts)) : k === "reports" && s.more.reports?.length ? h("small", { class: "hot" }, n(s.more.reports.length)) : null)), h("p", {}, "바로가기"), toGame("", icon("open"), h("span", {}, "게임 열기"))),
      h("dl", { class: "sofar" }, arcs(), h("dt", {}, "지금까지"), ...([["계정", t.accounts, "명"], ["입장", t.entries, "번"], ["게임", t.plays, "판"], ["랭킹전", t.ranked, "판"]] as const).map(([k, v, u]) => h("dd", {}, h("span", {}, k), h("b", {}, `${n(v)}${u}`))))),
    h("div", { class: "main" },
      h("header", { class: "bar" }, h("div", {}, h("h1", {}, title), h("p", { class: "note", id: "say", role: "status" }, `${when(s.now)} 기준`)),
        h("button", { type: "button", class: "livepill", id: "live", title: inWho(), onclick: () => { [view.find, view.only, view.at, chosen] = ["", 1, 0, -1]; if (page === "people") draw(s); else location.hash = "people"; } }, h("i"), h("span", {}, inNow())),
        ...(page === "people" ? [] : page === "manage" || page === "reports" ? [seek] : [seek, range]),
        h("div", { class: "tools" }, toGame("round play", icon("open")), h("button", { type: "button", class: "round", "aria-label": "새로고침", title: "새로고침", onclick: () => void open() }, icon("refresh")),
          h("button", { type: "button", class: "round", "aria-label": "로그아웃", title: "로그아웃", onclick: () => void leave() }, icon("out")))),
      h("div", { class: `page ${page}` }, ...body(s).filter((x) => x !== null))),
    tipBox()];
  const nav = parts[0].querySelectorAll("nav button")[Object.keys(PAGES).indexOf(page)];
  nav.setAttribute("aria-current", "page");
  last = s;
  if (page !== "people") relist = () => {};
  tipBox().hidden = true;
  app.className = "";
  app.replaceChildren(...parts);
}

const see = (a: Account) => () => { [chosen, view.find, view.only] = [a.id, "", 0]; location.hash = "people"; };
type Key = "plays" | "people" | "entries" | "signups";
let pick: Key = "plays";
function home(s: Stats) {
  const from = (v: string | null | undefined) => (v ? kday.format(new Date(v)) : "9999");
  const M: Record<Key, { name: string; unit: string; from: string; icon: keyof typeof ICON; with: Key }> = {
    plays: { name: "게임", unit: "판", from: from(s.since.plays), icon: "play", with: "people" }, people: { name: "온 사람", unit: "명", from: from(s.since.people), icon: "people", with: "signups" },
    entries: { name: "입장", unit: "번", from: from(s.since.entries), icon: "enter", with: "people" }, signups: { name: "새 계정", unit: "명", from: from(s.accounts.map((a) => a.created).sort()[0]), icon: "plus", with: "people" },
  };
  const [today, before] = [s.daily.at(-1)!, s.daily.at(-2)!];
  const plot = h("section", { class: "card plot" });
  // 세기 시작한 때가 보는 기간 안에 있으면 빠진 것이 있다고 알린다
  const short = !!s.since.log && kday.format(new Date(s.since.log)) >= s.daily.at(-s.days)!.d;
  const tabs = (Object.keys(M) as Key[]).map((k) => {
    const m = M[k], diff = today[k] - before[k], fresh = before.d < m.from;
    return button("card stat", () => { pick = k; show(); }, arcs(), h("span", { class: "chip" }, icon(m.icon)), h("span", { class: `pill ${fresh || !diff ? "" : diff > 0 ? "up" : "down"}` }, fresh ? `이번 시간 ${n(s.today.at(-1)![k])}` : diff ? `어제보다 ${diff > 0 ? "+" : "-"}${n(Math.abs(diff))}` : "어제와 같음"),
      h("span", { class: "name" }, `오늘 ${m.name}`), h("strong", {}, today.d < m.from ? "-" : n(today[k]), h("small", {}, m.unit)), s.today.length > 2 ? spark(s.today.slice(-9).map((t) => t[k])) : null);
  });
  function show() {
    const m = M[pick], w = M[m.with];
    tabs.forEach((t, i) => t.setAttribute("aria-pressed", String(Object.keys(M)[i] === pick)));
    let data: Bar[], note: string;
    if (s.days === 1) { // 오늘은 시간마다. 아직 오지 않은 시간은 비워 두고, 게임이 나온 날은 나온 시간부터 그린다
      const open = from(s.since.people) === today.d ? Math.max(0, Math.min(16, s.today.findIndex((t) => t.people))) : 0;
      data = Array.from({ length: 24 - open }, (_, k) => k + open).map((i) => ({ label: `${i}시`, title: `${i}시부터 ${i + 1}시`, value: s.today[i]?.[pick] ?? null, ghost: s.today[i]?.[m.with] ?? null, none: "아직", now: i === s.today.length - 1 }));
      const top = Math.max(0, ...s.today.map((t) => t[pick]));
      note = top ? `${s.today.findIndex((t) => t[pick] === top)}시에 ${n(top)}${m.unit}으로 가장 많았습니다` : "오늘은 아직 없습니다";
    } else {
      // 게임이 나오기 전의 날은 빼되, 적어도 7일은 보인다
      const list = s.daily.slice(Math.max(0, Math.min(s.daily.length - 7, s.daily.findIndex((d) => d.d >= m.from))));
      data = list.map((d, i) => ({ label: `${+d.d.slice(5, 7)}/${+d.d.slice(8)}`, title: `${+d.d.slice(5, 7)}월 ${+d.d.slice(8)}일`, value: d.d < m.from ? null : d[pick], ghost: d.d < w.from ? null : d[m.with], now: i === list.length - 1 }));
      const known = data.filter((d) => d.value !== null), sum = known.reduce((a, d) => a + d.value!, 0);
      // 온 사람은 날마다 다시 세므로 더하면 안 된다
      note = `${span(s)}, ${pick === "people" ? `하루 평균 ${n(Math.round(sum / Math.max(1, known.length)))}명` : `모두 ${n(sum)}${m.unit}`}`;
    }
    plot.replaceChildren(h("header", {}, h("div", {}, h("h2", {}, `${s.days === 1 ? "시간마다" : "날마다"} ${m.name}`), h("p", { class: "note" }, note)),
      h("ul", { class: "key" }, h("li", {}, h("i", { class: "ghost" }), w.name), h("li", {}, h("i"), m.name))), bars(data, [m.name, m.unit], [w.name, w.unit]),
      ...(short ? [h("p", { class: "note miss" }, `${when(s.since.log!)} 전에 로그인 없이 온 사람과 랭킹전이 아닌 게임은 빠져 있어 실제는 더 많습니다`)] : []));
  }
  show();
  const f = s.funnel, five = s.modes.slice(0, 5), most = Math.max(1, ...five.map((m) => m.plays));
  const best = s.accounts.filter((a) => a.rank).sort((a, b) => a.rank! - b.rank!).slice(0, 3);
  return [h("div", { class: "stats", role: "group", "aria-label": "오늘. 누르면 그래프가 바뀝니다" }, ...tabs), plot,
    card("funnel", "들어온 다음", `${short ? `${when(s.since.log!)}부터` : span(s)} 들어온 사람`, rings([["게임을 시작", f.played, icon("play")], ["끝까지 함", f.finished, icon("flag")], ["계정이 있음", f.account, icon("people")]], f.entered, "명", "들어온 사람")),
    card("recent", "방금 온 계정", "누르면 자세히 봅니다", h("ul", {}, ...s.accounts.slice(0, 6).map((a) => h("li", {}, button("", see(a), face(a), h("span", {}, h("b", {}, a.name), h("span", { class: "note" }, a.plays ? `게임 ${n(a.plays)}판` : "아직 게임 전")), h("small", { class: `pill ${online.has(a.id) ? "up" : ""}` }, seenAt(a))))))),
    card("top", "인기 모드", `${span(s)} 한 게임`, five.length ? h("div", { class: "split" }, bubbles(five.map((m) => ({ name: modeName(m.mode), value: m.plays })), "판"),
      h("ul", {}, ...five.map((m, k) => { const i = h("i", { class: `b${k}` }); i.style.width = `${(100 * m.plays) / most}%`; return h("li", {}, art(m.mode), h("b", {}, modeName(m.mode)), h("span", {}, `${n(m.plays)}판`), h("em", {}, i)); }))) : h("p", { class: "note" }, "아직 기록이 없습니다")),
    h("section", { class: "card podium" }, picture(stadium, "sky"), h("header", {}, h("h2", {}, "이번 주 최고 기록"), h("p", { class: "note" }, "랭킹전 한 판 점수 1위부터 3위")),
      best.length ? h("ol", {}, ...best.map((a, i) => h("li", { class: `p${i}` }, button("", see(a), face(a), h("b", {}, a.name), h("span", { class: "note" }, a.top === null ? "" : `홈런 ${a.top}개`), h("span", { class: "step" }, a.rank))))) : h("p", { class: "note" }, "이번 주 기록이 아직 없습니다"))];
}

const PER = 10;
const COLS: [string, (a: Account) => string, (a: Account) => number | string][] = [
  ["닉네임", (a) => a.name, (a) => a.name], ["입장", (a) => said(a.entries), (a) => a.entries], ["온 날", (a) => said(a.days), (a) => a.days], ["쓴 시간", (a) => (a.time.secs ? hms(a.time.secs) : "-"), (a) => a.time.secs], ["게임", (a) => said(a.plays), (a) => a.plays], ["홈런", (a) => said(a.homers), (a) => a.homers],
  ["최고 비거리", (a) => (a.best ? `${Math.round(a.best)}m` : "-"), (a) => a.best ?? 0], ["주간 점수", (a) => (a.rank ? `${n(a.rank)}위` : "-"), (a) => -(a.rank ?? 1e9)], ["마지막", seenAt, (a) => (online.has(a.id) ? "9" : "") + a.last]];
const SORT = COLS.length - 1;
const FILTERS: [string, (a: Account) => boolean][] = [["전체", () => true], ["온라인", (a) => online.has(a.id)], ["오늘 온 사람", (a) => kday.format(new Date(a.last)) === kday.format(new Date())], ["오늘 가입", (a) => kday.format(new Date(a.created)) === kday.format(new Date())], ["랭킹전 한 사람", (a) => a.ranked > 0], ["로그인 안 함", (a) => !a.google], ["숨긴 사람", (a) => a.time.hidden]];
const view = { by: SORT, down: true, find: "", at: 0, only: 0 }; // 새로고침해도 보던 자리를 지킨다
let chosen = -1;

/** 계정 목록은 열 명씩 쪽으로 나누고, 고른 사람은 옆 칸에 자세히 보인다 */
function people(s: Stats) {
  const all = s.accounts;
  const [head, body, foot, chips] = [h("tr"), h("tbody"), h("div", { class: "pager" }), h("div", { class: "chips", role: "group", "aria-label": "골라 보기" })];
  const side = h("section", { class: "card detail", tabindex: -1, "aria-label": "계정 자세히" });
  const shade = h("div", { class: "shade", onclick: () => close() });
  const find = h("input", { type: "search", placeholder: "닉네임 찾기", "aria-label": "닉네임 찾기", maxlength: 8, autocomplete: "off", value: view.find, oninput: (e: Event) => { view.find = (e.target as HTMLInputElement).value.trim().toLowerCase(); view.at = 0; fill(); } });
  const close = () => { const id = chosen; chosen = -1; fill(); body.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus(); };
  function detail(a: Account | undefined) {
    side.classList.toggle("open", !!a && a.id === chosen);
    if (!a) return side.replaceChildren(h("p", { class: "note" }, "보여줄 계정이 없습니다"));
    const list = Object.entries(a.modes).sort((x, y) => y[1] - x[1]);
    // 기록이 없는 칸은 빼고 보여준다
    const fact = (k: string, v: string) => (v === "-" ? null : h("div", {}, h("dt", {}, k), h("dd", {}, v)));
    side.replaceChildren(h("header", {}, arcs(), face(a), h("div", {}, h("h2", {}, a.name), h("p", { class: "note" }, `${a.google ? "구글 로그인" : "로그인 안 함"}, ${date(a.created)} 가입`)), h("button", { type: "button", class: "round shut", "aria-label": "닫기", onclick: close }, icon("close"))),
      ...spent(a), h("h3", {}, "기록"),
      h("dl", { class: "facts" }, fact("입장", said(a.entries, "번")), fact("온 날", said(a.days, "일")), fact("게임", said(a.plays, "판")), fact("끝까지", pct(a.finished, a.plays)), fact("홈런", said(a.homers, "개")), fact("최고 비거리", a.best ? `${Math.round(a.best)}m` : "-"), fact("랭킹전 티어", a.ranked ? place(a.time.rp).name : "-"),
        fact("이번 주 점수 순위", a.rank ? `${n(a.rank)}위` : "-"), fact("랭킹전 최고", a.top === null ? "-" : `홈런 ${a.top}개`), fact("쓰는 기기", a.platform ? `${word(a.platform)}, ${word(a.browser ?? "other")}` : "-")),
      h("h3", {}, "한 모드"), list.length ? rows(list.map(([m, c]) => ({ name: modeName(m), value: c, note: a.time.modes[m] ? hms(a.time.modes[m]) : "" })), "판") : h("p", { class: "note" }, "아직 기록된 게임이 없습니다"),
      hider(a));
  }
  /** 순위표에서 숨긴다. 한 번 더 물어보고 바꾼다 */
  function hider(a: Account) {
    const box = h("div", { class: "hider" }), say = (t: string) => h("p", { class: "note", role: "status" }, t);
    const first = () => box.replaceChildren(button("soft", ask, a.time.hidden ? "순위표에 다시 보이기" : "순위표에서 숨기기"), ...(a.time.hidden ? [say("지금 순위표에 보이지 않습니다")] : []));
    const ask = () => box.replaceChildren(say(a.time.hidden ? `${a.name} 닉네임을 순위표에 다시 보일까요?` : `${a.name} 닉네임을 순위표에서 숨길까요? 기록은 지우지 않습니다`),
      button("solid", async () => { box.replaceChildren(say("바꾸는 중")); const bad = await post("hide", { id: a.id, on: !a.time.hidden }); if (bad) box.replaceChildren(say(bad)); }, a.time.hidden ? "다시 보이기" : "숨기기"), button("soft", first, "그만두기"));
    first();
    return box;
  }
  function fill() {
    chips.replaceChildren(...FILTERS.map(([name, test], i) => h("button", { type: "button", "aria-pressed": String(view.only === i), onclick: () => { [view.only, view.at] = [i, 0]; fill(); (chips.children[i] as HTMLElement).focus(); } }, name, h("small", {}, n(all.filter(test).length)))));
    head.replaceChildren(...COLS.map(([name], i) => h("th", { scope: "col", "aria-sort": view.by === i ? (view.down ? "descending" : "ascending") : undefined },
      h("button", { type: "button", onclick: () => { if (view.by === i) view.down = !view.down; else [view.by, view.down] = [i, i > 0]; view.at = 0; fill(); (head.children[i].firstChild as HTMLElement).focus(); } }, name, view.by === i ? (view.down ? " ▼" : " ▲") : ""))));
    const key = COLS[view.by][2];
    const list = all.filter((a) => FILTERS[view.only][1](a) && a.name.toLowerCase().includes(view.find)).sort((a, b) => {
      const [x, y] = [key(a), key(b)];
      return (typeof x === "string" ? x.localeCompare(y as string, "ko") : x - (y as number)) * (view.down ? -1 : 1);
    });
    const pages = Math.max(1, Math.ceil(list.length / PER));
    const jump = all.findIndex((a) => a.id === chosen) >= 0 ? list.findIndex((a) => a.id === chosen) : -1;
    if (arrive && jump >= 0) view.at = Math.floor(jump / PER);
    arrive = false;
    view.at = Math.min(view.at, pages - 1);
    const seen = list.slice(view.at * PER, (view.at + 1) * PER);
    const now = seen.find((a) => a.id === chosen) ?? seen[0];
    body.replaceChildren(...seen.map((a) => h("tr", { class: a === now ? "on" : undefined, onclick: () => { chosen = a.id; fill(); if (getComputedStyle(side).position === "fixed") side.focus(); else body.querySelector<HTMLElement>(`[data-id="${a.id}"]`)?.focus(); } },
      h("th", { scope: "row" }, h("button", { type: "button", class: "who", "data-id": a.id, "aria-pressed": String(a === now) }, face(a), h("span", {}, a.name))), ...COLS.slice(1).map((c) => h("td", {}, c[1] === seenAt && online.has(a.id) ? h("small", { class: "pill up" }, "온라인") : c[1](a))))));
    const go = (to: number, label: string, ...kids: Kids) => h("button", { type: "button", "aria-label": label, disabled: to < 0 || to >= pages, "aria-current": to === view.at ? "page" : undefined, onclick: () => { view.at = to; chosen = -1; fill(); } }, ...kids);
    const near = [...new Set([0, view.at - 1, view.at, view.at + 1, pages - 1])].filter((i) => i >= 0 && i < pages);
    foot.replaceChildren(h("p", { class: "note", role: "status" }, list.length ? `${n(list.length)}명 중 ${n(view.at * PER + 1)}~${n(view.at * PER + seen.length)}` : "맞는 계정이 없습니다", view.only === 1 && live.guests ? `. 로그인하지 않은 손님 ${n(live.guests)}명은 이름이 없어 목록에 나오지 않습니다` : ""),
      h("div", {}, go(view.at - 1, "앞쪽", icon("left")), ...near.flatMap((i, k) => [k && i - near[k - 1] > 1 ? h("span", {}, "…") : null, go(i, `${i + 1}쪽`, i + 1)]), go(view.at + 1, "뒤쪽", icon("right"))));
    detail(now);
  }
  let arrive = true;
  fill();
  // 누르거나 적는 중이면 다시 그리지 않는다
  let had = live.ids.join();
  relist = () => { if (had === live.ids.join() || side.contains(document.activeElement) || side.classList.contains("open") || side.querySelector(".hider .solid")) return;
    had = live.ids.join();
    const at = document.activeElement, id = (at as HTMLElement | null)?.dataset?.id, chip = [...chips.children].indexOf(at as Element);
    fill();
    if (id) body.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus({ preventScroll: true });
    if (chip >= 0) (chips.children[chip] as HTMLElement).focus({ preventScroll: true });
  };
  side.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  const played = all.filter((a) => a.plays).length, google = all.filter((a) => a.google).length;
  const fact4 = (i: keyof typeof ICON, k: string, v: string, unit: string, more: string) => h("div", {}, h("span", { class: "chip" }, icon(i)), h("p", {}, h("span", {}, k), h("strong", {}, v, h("small", {}, unit))), more ? h("small", { class: "pill" }, more) : null);
  return [h("section", { class: "card strip" }, fact4("people", "모든 계정", n(all.length), "명", ""), fact4("play", "게임을 한 계정", n(played), "명", pct(played, all.length)), fact4("ball", "한 사람이 한 게임", all.length ? (all.reduce((t, a) => t + a.plays, 0) / all.length).toFixed(1) : "-", "판", "평균"), fact4("enter", "구글 로그인", n(google), "명", pct(google, all.length))),
    h("section", { class: "card list" }, h("div", { class: "top" }, chips, h("label", { class: "find" }, icon("find"), find)),
    h("div", { class: "scroll", tabindex: 0, role: "region", "aria-label": "계정 목록" }, h("table", {}, h("thead", {}, head), body)), foot,
    h("p", { class: "note" }, s.since.log ? `입장과 게임은 ${when(s.since.log)}부터 계정마다 셉니다. 그전 게임은 랭킹전만 들어 있습니다` : "입장과 게임은 이제부터 계정마다 셉니다")), side, shade];
}

function modes(s: Stats) {
  if (!s.modes.length) return [card("", "모드", "", h("p", { class: "note" }, "아직 기록이 없습니다"))];
  const all = s.modes.reduce((t, m) => t + m.plays, 0);
  return s.modes.map((m, i) => {
    const fact = (k: string, v: string) => h("div", {}, h("dt", {}, k), h("dd", {}, v)), fill = h("i");
    // 바로 다시 시작한 판은 그만둔 판이 아니므로 끝까지 한 비율에서 뺀다
    const again = (s.more.fresh?.modes ?? []).reduce((t, f) => t + (f.mode === m.mode ? f.again ?? 0 : 0), 0), whole = m.plays - again;
    fill.style.width = `${whole ? (100 * m.finished) / whole : 0}%`;
    return h("section", { class: `card mode c${i % 5}` }, h("header", {}, art(m.mode), h("div", {}, h("h2", {}, modeName(m.mode)), h("strong", {}, n(m.plays), h("small", {}, "판"))), h("small", { class: "pill" }, pct(m.plays, all))),
      h("div", { class: "in" }, h("p", {}, h("span", {}, "끝까지 한 판"), h("b", {}, pct(m.finished, whole))), h("em", {}, fill), h("dl", {}, fact("한 판", m.secs === null ? "-" : hms(m.secs)), fact("평균 홈런", m.homers === null ? "-" : `${m.homers}개`), fact("승률", m.won === null ? "-" : `${m.won}%`))),
      h("footer", {}, h("small", { class: "pill" }, icon("people"), `${n(m.people)}명이 함`), h("small", { class: "pill" }, icon("play"), `한 사람 ${m.people ? (m.plays / m.people).toFixed(1) : "-"}판`), again ? h("small", { class: "pill" }, icon("play"), `다시 시작 ${n(again)}판`) : null));
  }).concat(levels(s), h("div", { class: "trio" }, ...used(s)));
}
/** 난이도마다 끝까지 하는지, 이기는지. 끝까지 한 비율이 낮으면 조작이 어렵고, 이긴 비율이 낮으면 상대가 세다 */
function levels(s: Stats) {
  const at = ["easy", "normal", "hard"], order = Object.keys(MODE);
  const list = [...(s.more.fresh?.modes ?? [])].sort((a, b) => order.indexOf(a.mode) - order.indexOf(b.mode) || at.indexOf(a.level) - at.indexOf(b.level));
  return list.length ? [card("daily", "난이도마다 얼마나 어려운가", "끝까지 한 비율이 낮으면 조작이 어려운 것이고, 이긴 비율이 낮으면 상대가 센 것입니다. 랭킹전에서 바로 다시 시작한 판은 끝까지 한 비율에서 뺍니다",
    table("난이도마다 얼마나 어려운가", ["모드", "난이도", "시작한 판", "끝까지", "이긴 비율"], list.map((m) => [modeName(m.mode), ["쉬움", "보통", "어려움"][at.indexOf(m.level)] ?? m.level, n(m.plays), pct(m.finished, m.plays - (m.again ?? 0)), pct(m.won, m.judged)])))] : [];
}

function used(s: Stats) {
  /** 새로 넣은 것을 얼마나 쓰는지. 많이 쓴 차례로 */
  const uses = (title: string, unit: string, name: (kind: string, item: string) => string | null, note = "") => {
    const list = (s.more.fresh?.uses ?? []).flatMap((u) => { const t = name(u.kind, u.item); return t ? [{ name: t, value: u.n }] : []; }).sort((a, b) => b.value - a.value).slice(0, 10);
    return card("mix uses", title, note, list.length ? rows(list, unit) : h("p", { class: "note" }, "아직 기록이 없습니다. 1.21.0부터 셉니다"));
  };
  const own = <T,>(o: Record<string, T>, k: string) => (Object.hasOwn(o, k) ? o[k] : null);
  return [
    uses("투수가 던진 공", "개", (k, i) => (k === "pitch" ? own(PITCH_NAME as Record<string, string>, i) : null), "투수 등판을 끝까지 한 판만 셉니다"),
    uses("상점에서 산 것", "번", (k, i) => (k === "bat" ? own(SHOP as Record<string, { name: string }>, i)?.name : k === "fit" ? FITS[+i]?.name : k === "cheer" ? own(CHEERS as Record<string, { name: string }>, i)?.name : null) ?? null),
    uses("보상을 받은 도전과제", "번", (k, i) => (k === "quest" ? QUESTS.find((q) => q.id === i)?.text ?? null : null))];
}

function visits(s: Stats) {
  const mix = (name: string, k: string) => {
    const all = Object.entries(s.mix?.[k] ?? {}).sort((a, b) => b[1] - a[1]).map(([v, c]) => ({ name: word(v), value: c }));
    // 다섯 가지가 넘으면 나머지를 하나로 묶는다
    const list = all.length > 5 ? [...all.slice(0, 4), { name: "나머지", value: all.slice(4).reduce((t, x) => t + x.value, 0) }] : all;
    return card("mix", name, "", list.length ? donut(list, "번") : h("p", { class: "note" }, "아직 기록이 없습니다"));
  };
  const top = Math.max(...s.hours), open = s.days === 1 && s.since.entries && kday.format(new Date(s.since.entries)) === s.daily.at(-1)!.d ? Math.max(0, Math.min(16, s.hours.findIndex((v) => v))) : 0;
  const ways = () => {
    const list = ([["up", "위로 휘두르기"], ["aim", "조준하고 떼기"]] as const).map(([k, name]) => ({ name, ...(s.ways?.[k] ?? { plays: 0, people: 0, homers: null }) }));
    const plays = list.reduce((t, w) => t + w.plays, 0), hr = list.filter((w) => w.homers !== null).map((w) => `${w.name} ${w.homers}개`).join(", ");
    return card("mix", "치는 법", hr ? `한 판 평균 홈런: ${hr}` : "", plays ? donut(list.map((w) => ({ name: `${w.name} (${n(w.people)}명)`, value: w.plays })), "판") : h("p", { class: "note" }, "아직 기록이 없습니다"));
  };
  return [card("hours", "몇 시에 많이 오나", top ? `${s.hours.indexOf(top)}시에 가장 많이 옵니다. 릴스와 게시물은 그 조금 전에 올려 보세요` : "", bars(s.hours.map((v, i) => ({ label: `${i}시`, title: `${i}시부터 ${i + 1}시`, value: v, now: !!v && v === top })).slice(open), ["입장", "번"])),
    card("back", "다시 온 사람", "처음 온 날에서 그만큼 지난 날", rows(s.back.map((b) => ({ name: `${b.after}일 뒤`, value: b.came, note: b.of ? `${n(b.of)}명 중 ${pct(b.came, b.of)}` : "아직 날이 안 됨" })), "명", Math.max(1, ...s.back.map((b) => b.of)))),
    ways(), mix("로그인", "method"), mix("기기", "device"), mix("운영체제", "platform"), mix("브라우저", "browser"), mix("언어", "language"), mix("게임 버전", "version"),
    card("daily", "하루하루 숫자", "", table("하루하루 숫자", ["날짜", "온 사람", "입장", "게임", "랭킹전", "새 계정"], s.daily.filter((d) => d.d >= (s.since.people ? kday.format(new Date(s.since.people)) : "")).reverse().map((d) => [`${+d.d.slice(5, 7)}월 ${+d.d.slice(8)}일`, n(d.people), n(d.entries), n(d.plays), n(d.ranked), n(d.signups)])))];
}

void enter();
