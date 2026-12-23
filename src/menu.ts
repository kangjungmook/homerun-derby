import * as api from "./api";
import { BATS, CONFIG, swingWith, type BatKind, type Level } from "./config";
import type { Mode } from "./match";
import { nameProblem } from "./name";
import { bat, load, save, settings } from "./store";

const LEVEL: Record<Level, string> = { easy: "쉬움", normal: "보통", hard: "어려움" };
const BAT: Record<BatKind, [string, string]> = {
  standard: ["기본형", "힘과 다루기가 고르다"],
  light: ["가벼운 배트", "타이밍이 조금 어긋나도 맞힌다. 비거리는 짧다"],
  heavy: ["무거운 배트", "맞으면 가장 멀리 간다. 타이밍이 까다롭다"],
  torpedo: ["어뢰 배트", "몸쪽 공에 강하다. 배트 끝은 약하다"],
  metal: ["금속 배트", "나무보다 훨씬 멀리 간다. 랭킹전과 대결에서는 못 쓴다"],
};
export const record = (r: { hr: number; best: number }) => `홈런 ${r.hr}개, ${r.best.toFixed(1)}m`;

/** 난이도별 최고 기록: 홈런 수가 먼저, 같으면 비거리 */
export function keepBest(level: Level, hr: number, best: number): boolean {
  const all = load<Partial<Record<Level, { hr: number; best: number }>>>("best", {});
  const old = all[level];
  if (!best) return false; // 페어 타구가 없으면 기록이 아니다
  if (old && (old.hr > hr || (old.hr === hr && old.best >= best))) return false;
  save("best", { ...all, [level]: { hr, best } });
  return true;
}

type Ninth = { streak: number; best: number };
/** 혼자 하는 실전의 난이도별 연승 */
export const ninth = (level: Level): Ninth => load<Partial<Record<Level, Ninth>>>("ninth", {})[level] ?? { streak: 0, best: 0 };
export function keepNinth(level: Level, won: boolean): Ninth {
  const old = ninth(level);
  const streak = won ? old.streak + 1 : 0;
  const now = { streak, best: Math.max(old.best, streak) };
  save("ninth", { ...load("ninth", {}), [level]: now });
  return now;
}

interface Actions {
  solo(level: Level, mode: Mode): void;
  ranked(run: string, seed: number): void;
  duel(mode: Mode): void;
  /** 설정이 바뀔 때마다 */
  changed(): void;
  /** 순위표를 새로 받을 때마다 */
  board(b: api.Board): void;
}

type Screen = "home" | "bat" | "rank" | "name" | "settings";

export function createMenu(root: HTMLElement, on: Actions) {
  const box = document.createElement("main");
  box.className = "menu";
  box.hidden = true;
  box.innerHTML = `
    <section data-s="home">
      <header><h1 data-id="title">홈런 더비</h1><button class="link" data-go="name" data-id="who"></button></header>
      <div class="modes" role="radiogroup" aria-label="경기 방식">
        <label><input type="radio" name="mode" value="derby" /><span>홈런 더비</span></label>
        <label><input type="radio" name="mode" value="real" /><span>실전 야구</span></label>
      </div>
      <p class="note" data-id="modeNote"></p>
      <h2 class="k" id="soloK">혼자 하기</h2>
      <div class="levels" role="group" aria-labelledby="soloK"></div>
      <button data-go="rank" data-id="rank">랭킹전<small data-id="rankNote">이번 주 기록으로 겨루기</small></button>
      <button class="plain" data-id="duel">친구랑 하기<small data-id="duelNote"></small></button>
      <div class="levels two">
        <button class="plain" data-go="bat">배트<small data-id="batNow"></small></button>
        <button class="plain" data-go="settings">설정<small>소리, 진동</small></button>
      </div>
    </section>
    <section data-s="bat" hidden>
      <header><h1>배트</h1><button class="link" data-go="home">메뉴로</button></header>
      <p class="note">타구 최고는 130km/h 직구를 한가운데 맞혔을 때입니다</p>
      <div class="bats" role="radiogroup" aria-label="배트"></div>
    </section>
    <section data-s="rank" hidden>
      <header><h1>랭킹전</h1><button class="link" data-go="home">메뉴로</button></header>
      <p class="note" data-id="week"></p>
      <ol class="ranks" data-id="ranks" tabindex="0" aria-label="이번 주 순위"></ol>
      <p class="note" data-id="msg" role="status"></p>
      <button data-id="try">10구 도전하기</button>
    </section>
    <section data-s="name" hidden>
      <header><h1>닉네임</h1><button class="link" data-id="nameBack">뒤로</button></header>
      <form>
        <label class="note" for="nick">한글, 영문, 숫자 2~8자. 순위표와 전광판에 보입니다</label>
        <input id="nick" maxlength="8" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" />
        <p class="note bad" data-id="nameMsg" role="alert"></p>
        <button>이 닉네임 쓰기</button>
      </form>
    </section>
    <section data-s="settings" hidden>
      <header><h1>설정</h1><button class="link" data-go="home">메뉴로</button></header>
      <label class="row">소리 크기<input type="range" min="0" max="1" step="0.05" data-k="volume" /></label>
      <label class="row">던질 때 조준 감도<input type="range" min="0.5" max="2" step="0.05" data-k="aim" /></label>
      <label class="row">진동<input type="checkbox" data-k="vibrate" /></label>
      <label class="row">흔들림과 번쩍임 끄기<input type="checkbox" data-k="calm" /></label>
      <button class="plain" data-go="name">닉네임 바꾸기</button>
    </section>`;
  root.append(box);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => box.querySelector<T>(`[data-id="${id}"]`)!;
  const nick = box.querySelector<HTMLInputElement>("#nick")!;
  let latest: api.Board | null = null;
  let mode: Mode = load<Mode>("mode", "derby") === "real" ? "real" : "derby";
  let back: Screen = "home"; // 닉네임 화면에서 돌아갈 곳

  function show(s: Screen) {
    for (const el of box.querySelectorAll<HTMLElement>("[data-s]")) el.hidden = el.dataset.s !== s;
    box.hidden = false;
    if (s === "home") home();
    if (s === "rank") {
      $("msg").textContent = "";
      draw();
      void refresh();
    }
    if (s === "name") {
      nick.value = load("name", "");
      $("nameMsg").textContent = "";
      nick.focus({ preventScroll: true });
    }
  }

  for (const k of Object.keys(BAT) as BatKind[]) {
    const s = swingWith(CONFIG.swing, k);
    const label = document.createElement("label");
    const i = Object.assign(document.createElement("input"), { type: "radio", name: "bat", value: k, checked: k === bat() });
    i.addEventListener("change", () => {
      save("bat", k);
      home();
      on.changed();
    });
    const t = document.createElement("span");
    const line = (tag: string, text: string) => t.append(Object.assign(document.createElement(tag), { textContent: text }));
    line("b", BAT[k][0]);
    line("small", BAT[k][1]);
    line("small", `${BATS[k].grams}g, 스윙 ${s.batKmh.toFixed(0)}km/h, 타구 최고 ${(s.restitution * 119 + (1 + s.restitution) * s.batKmh).toFixed(0)}km/h`);
    label.append(i, t);
    box.querySelector(".bats")!.append(label);
  }

  for (const i of box.querySelectorAll<HTMLInputElement>("[name=mode]")) {
    i.checked = i.value === mode;
    i.addEventListener("change", () => {
      mode = i.value as Mode;
      save("mode", mode);
      home();
    });
  }

  function home() {
    const real = mode === "real";
    $("title").textContent = real ? "실전 야구" : "홈런 더비";
    $("modeNote").textContent = real ? "스트라이크와 아웃, 주자까지. 혼자면 9회말 끝내기 도전" : "10구를 쳐서 누가 더 많이, 더 멀리 넘기나";
    $("duelNote").textContent = real ? "한 이닝씩 던지고 치는 대결" : "5구씩 던지고 치는 대결";
    $("rank").hidden = real;
    $("batNow").textContent = BAT[bat()][0];
    $("who").textContent = load("name", "") || "닉네임 정하기";
    const best = load<Partial<Record<Level, { hr: number; best: number }>>>("best", {});
    box.querySelector(".levels")!.replaceChildren(...(Object.keys(LEVEL) as Level[]).map((l) => {
      const b = document.createElement("button");
      b.className = "plain";
      b.append(LEVEL[l]);
      const s = document.createElement("small");
      const r = best[l];
      const n = ninth(l);
      s.textContent = real ? (n.streak ? `${n.streak}연승 중` : n.best ? `최고 ${n.best}연승` : "기록 없음") : r ? `${r.hr}개, ${Math.round(r.best)}m` : "기록 없음";
      b.append(s);
      b.addEventListener("click", () => {
        box.hidden = true;
        on.solo(l, mode);
      });
      return b;
    }));
    $("rankNote").textContent = latest?.me ? `이번 주 ${latest.me.rank}위, ${record(latest.me)}` : "이번 주 기록으로 겨루기";
  }

  const row = (r: api.Rank) => {
    const li = document.createElement("li");
    if (r.name === latest?.me?.name) li.className = "me";
    for (const t of [String(r.rank), r.name, `${r.hr}개`, `${r.best.toFixed(1)}m`]) {
      const s = document.createElement("span");
      s.textContent = t;
      li.append(s);
    }
    return li;
  };

  function draw() {
    if (!latest) return;
    const [y, m, d] = latest.week.split("-").map(Number);
    const end = new Date(Date.UTC(y, m - 1, d + 6));
    $("week").textContent = `${m}월 ${d}일부터 ${end.getUTCMonth() + 1}월 ${end.getUTCDate()}일까지. 홈런 수, 최고 비거리 순. 한 주의 1등은 다음 주 내내 전광판에 오릅니다`;
    const rows = latest.top.map(row);
    if (latest.me && latest.me.rank > latest.top.length) rows.push(row(latest.me));
    if (!rows.length) {
      const li = document.createElement("li");
      li.className = "none";
      li.textContent = "아직 기록이 없습니다. 첫 기록을 남겨 보세요";
      rows.push(li);
    }
    $("ranks").replaceChildren(...rows);
  }

  function take(b: api.Board) {
    latest = b;
    if (b.name) save("name", b.name);
    draw();
    home();
    on.board(b);
  }

  async function refresh() {
    try {
      take(await api.board());
    } catch (e) {
      $("msg").textContent = (e as Error).message;
    }
  }

  /** 랭킹전 한 판을 시작한다. 실패하면 순위 화면에 이유를 보인다 */
  async function challenge() {
    if (!load("token", "")) {
      back = "rank";
      return show("name");
    }
    if (bat() === "metal") {
      show("rank");
      return void ($("msg").textContent = "금속 배트는 프로 경기처럼 랭킹전에서 쓸 수 없습니다. 메뉴의 배트에서 나무 배트를 골라 주세요");
    }
    const b = $<HTMLButtonElement>("try");
    b.disabled = true;
    $("msg").textContent = "";
    try {
      const { run, seed } = await api.start();
      box.hidden = true;
      on.ranked(run, seed);
    } catch (e) {
      if (box.hidden) show("rank");
      $("msg").textContent = (e as Error).message;
    } finally {
      b.disabled = false;
    }
  }

  for (const b of box.querySelectorAll<HTMLElement>("[data-go]"))
    b.addEventListener("click", () => {
      if (b.dataset.go === "name") back = b.closest<HTMLElement>("[data-s]")!.dataset.s as Screen;
      show(b.dataset.go as Screen);
    });
  $("nameBack").addEventListener("click", () => show(back));
  $("try").addEventListener("click", () => void challenge());
  $("duel").addEventListener("click", () => {
    box.hidden = true;
    on.duel(mode);
  });
  box.querySelector("form")!.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = nick.value.trim().normalize("NFC");
    const problem = nameProblem(name);
    $("nameMsg").textContent = problem ?? "";
    if (problem) return;
    const b = box.querySelector<HTMLButtonElement>("form button")!;
    b.disabled = true;
    try {
      await api.rename(name);
      nick.blur();
      show(back);
      if (back !== "rank") void refresh();
    } catch (err) {
      $("nameMsg").textContent = (err as Error).message;
    } finally {
      b.disabled = false;
    }
  });
  for (const i of box.querySelectorAll<HTMLInputElement>("[data-k]")) {
    const k = i.dataset.k as keyof typeof settings;
    const bool = i.type === "checkbox";
    if (bool) i.checked = settings[k] as boolean;
    else i.value = String(settings[k]);
    i.addEventListener("input", () => {
      Object.assign(settings, { [k]: bool ? i.checked : Number(i.value) });
      save("settings", settings);
      on.changed();
    });
  }

  return { show, take, refresh, challenge, hide: () => void (box.hidden = true) };
}
