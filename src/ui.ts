import { PITCH_NAME } from "./pitch-name";
import type { Grown } from "./profile";
import { tintOf } from "./emblem";
import { effect, POWERS, type Boost } from "./power";
import type { BatId } from "./coins";
import { barrel, type Outcome, type SwingResult } from "./sim/contact";
import { isStrike, type Duel, type Player } from "./sim/duel";
import type { GameResult } from "./sim/game";
import type { Real, RealTurn } from "./sim/inning";
import { RUSH } from "./sim/rush";
import { POWER } from "./sim/duel";
import { ARMS, isArm, kindOf, type Arm, type Pitch, type PitchType } from "./sim/pitch";
import { bend } from "./throwing";
import { fenceAt } from "./sim/flight";
import { CONFIG } from "./config";
import { myFace, seal, wearFace } from "./face";
import { badge, ICON } from "./icons";
import { promote } from "./promo";
import { pt } from "./rank";
import { XP } from "./profile";
import { load, save, settings } from "./store";

/** 지나간 공이 존의 어디였는지 */
function where(p: Pitch): string {
  if (isStrike(p, CONFIG)) return "스트라이크 존을 지나간 공입니다";
  const Z = CONFIG.zone;
  const up = Math.max(p.plateY - Z.high, Z.low - p.plateY);
  const side = Math.abs(p.plateX) - Z.halfWidth;
  // 우타자가 -x 쪽에 선다
  const to = up > side ? (p.plateY > Z.high ? "높게" : "낮게") : p.plateX < 0 ? "몸쪽으로" : "바깥쪽으로";
  return `존에서 ${(Math.max(up, side) * 100).toFixed(0)}cm ${to} 빠졌습니다`;
}
const NAME: Record<Outcome, string> = {
  take: "지켜봄", whiff: "헛스윙", foul: "파울", grounder: "땅볼",
  liner: "라인드라이브", fly: "뜬공", homerun: "홈런",
};


/** 1대1 대결에서 결과에 덧붙이는 정보 */
export interface TurnNote {
  points: number;
  strike: boolean;
  /** 내가 친 공인가, 던지고 지켜본 공인가 */
  mine: boolean;
}

/** 타이밍 오차 12ms 이내에 잘 뜬 정타 */
export const perfect = (r: SwingResult) =>
  r.solid && Math.abs(r.timingMs ?? 99) <= 12 && r.launchDeg >= 10 && r.launchDeg <= 40;

/** 동그라미가 공과 딱 겹쳐도 공을 띄우려고 배트가 이만큼 밑으로 지난다 (m) */
const AIM_LIFT = (CONFIG.input.liftMax / CONFIG.swing.launchDegPerMiss) * CONFIG.swing.whiffHeight;

function advice(r: SwingResult): string {
  if (r.timingMs === null) return settings.way === "aim" ? "바깥 원이 겹칠 때 손을 떼면 됩니다" : "아래로 당겼다가 위로 휘두르면 됩니다";
  const t = Math.round(r.timingMs);
  if (settings.way === "aim" && Math.abs(t) <= 40 && r.missX !== null && r.missY !== null && !r.solid) {
    const up = r.missY - AIM_LIFT;
    if (Math.abs(up) > 0.02) return up > 0 ? "배트가 공보다 낮았습니다" : "배트가 공보다 높았습니다";
    if (Math.abs(r.missX) > 0.08) return "배트가 공 옆으로 벗어났습니다";
  }
  if (r.outcome === "whiff" && Math.abs(t) <= 40 && r.missY !== null) {
    return "스트라이크존을 벗어난 공입니다";
  }
  if (Math.abs(t) <= 12) return "타이밍이 정확했습니다";
  return `타이밍이 ${Math.abs(t) > 40 ? "많이" : "조금"} ${t < 0 ? "빨랐습니다" : "늦었습니다"}`;
}

/** 게이지의 눈금. 여기를 넘기면 공이 뜨기 시작한다 */
const PULL_MARK = CONFIG.input.levelPull / (CONFIG.input.levelPull + CONFIG.input.liftMax / CONFIG.input.liftPerM);

/** 끝난 화면의 버튼: 글자와 누르면 할 일 */
export type Act = [string, () => void];

const PITCH_WAY: Record<PitchType, string> = {
  fastball: "가장 빠르고 곧게 들어갑니다",
  sinker: "직구처럼 오다 타자 몸쪽으로 가라앉습니다",
  slider: "빠르게 오다 끝에서 살짝 꺾입니다",
  sweeper: "타자 바깥쪽으로 크게 휘어 나갑니다",
  curve: "느리게 떠올랐다 크게 떨어집니다",
  changeup: "직구처럼 보이지만 느리게 가라앉습니다",
  cutter: "직구처럼 오다 바깥쪽으로 짧게 꺾입니다",
  slowcurve: "아주 느리게 높이 떴다 뚝 떨어집니다",
  fork: "직구처럼 오다 타자 앞에서 떨어집니다",
  knuckle: "흔들리며 옵니다. 어디로 휠지 던지는 사람도 모릅니다",
};

let trails = 0; // 그라데이션의 이름이 겹치지 않게 센다
/** 공이 날아온 길을 꼬리로 단 야구공. 휘는 쪽과 양은 실제 궤적에서 온다. 투수가 보는 쪽이다 */
function ballIcon(type: PitchType): string {
  const [bx, by] = type === "knuckle" ? [0, 0.25] : bend(type);
  const [x, y] = [24 + Math.max(-1, Math.min(1, bx / 0.5)) * 14, Math.min(35, 25 + Math.max(0, by) * 11)];
  const id = `trail${trails++}`;
  const way = type === "knuckle" ? `M24 2C34 8 14 13 24 19S28 25 ${x} ${y.toFixed(1)}` : `M24 2Q24 ${(y * 0.62).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  return `<svg viewBox="0 0 48 44" aria-hidden="true"><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="${y.toFixed(1)}"><stop stop-color="currentColor" stop-opacity="0" /><stop offset="1" stop-color="currentColor" /></linearGradient>
    <path class="way" stroke="url(#${id})" d="${way}" /><g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="8" /><path class="seam" d="M-5 -6q4 6 0 12M5 -6q-4 6 0 12" /></g></svg>`;
}

/** 좌익수 쪽부터 우익수 쪽까지 */
const way = (deg: number) =>
  Math.abs(deg) > 45 ? "파울 지역" : ["왼쪽", "좌중간", "가운데", "우중간", "오른쪽"][Math.min(4, Math.floor((deg + 45) / 18))];
const cm = (v: number, plus: string, minus: string) => (Math.abs(v) < 0.01 ? "정확" : `${Math.abs(v * 100).toFixed(0)}cm ${v > 0 ? plus : minus}`);

/** 이 공으로 공격이 끝났는가 */
const duelOver = (t: RealTurn, s: Real) => s.pitcher !== t.pitcher;

/** 낮게 날아가다 땅에 닿기 전에 잡혔는가. 땅볼이라고 부르면 틀린다 */
const snagged = (r: SwingResult) => r.outcome === "grounder" && r.flight!.landStep === r.flight!.path.length / 3 - 1;

export function createUi(root: HTMLElement, onExit: () => void, onNext: () => void, onCancel: () => void, onFold: () => void, onRetry: () => void, onRepick: () => void) {
  root.innerHTML = `
    <p class="sr" data-id="solo" hidden></p>
    <header class="bar" data-id="duel" hidden>
      <p class="team a"><span data-id="aName"></span> <b data-id="a"></b></p>
      <p class="mid"><span class="k" data-id="turn"></span><span class="pips" data-id="pips2"></span><span class="count" data-id="bso" hidden></span></p>
      <p class="team b"><b data-id="b"></b> <span data-id="bName"></span></p>
    </header>
    <header class="bar rush" data-id="rush" hidden>
      <p><b data-id="rushPts">0</b><span>점</span></p>
      <p class="clock" role="timer" aria-label="남은 시간"><b data-id="clock"></b><i><i></i></i></p>
      <p><span data-id="rushRow"></span></p>
    </header>
    <button type="button" class="exit" data-id="exit" aria-label="나가기" hidden>${ICON.back}<span></span></button>
    <button type="button" class="exit retry" data-id="retry" aria-label="처음부터 다시 하기" hidden>${ICON.again}<span></span></button>
    <button type="button" class="exit cancel" data-id="cancel" hidden></button>
    <p class="net" data-id="net" role="status"></p>
    <i class="pull" data-id="pull" hidden><b></b></i>
    <p class="hint" data-id="hint" hidden></p>
    <p class="combo" data-id="combo" hidden><b></b><span></span></p>
    <p class="nag" data-id="nag" hidden></p>
    <div class="gather" data-id="blow" hidden><b></b><p><i></i></p></div>
    <section class="hitter" data-id="hitter" hidden><h2 data-id="hitName"></h2><p data-id="hitNote"></p></section>
    <figure class="pip" hidden><figcaption></figcaption></figure>
    <figure class="pip" hidden><figcaption></figcaption></figure>
    <p class="pitched" data-id="pitched" hidden><b></b><span><b></b>km/h</span></p>
    <div class="pop" data-id="pop" aria-live="polite"></div>
    <p class="force" data-id="force" hidden><b></b><span></span></p>
    <p class="caster" data-id="caster" aria-live="polite"></p>
    <section class="call" data-id="call" hidden>
      <header><h3 data-id="what"></h3><p data-id="note"></p></header>
      <p class="far" data-id="far"><b data-id="dist"></b>m<span data-id="distK"></span><em data-id="gain" hidden></em></p>
      <p class="facts" data-id="stats"><span>타구 <b data-id="ev"></b>km/h</span><span>각도 <b data-id="la"></b>도</span><span>타이밍 <strong data-id="tim"></strong></span></p>
      <div class="more" data-id="more" hidden>
        <div class="timing" data-id="timing"><span>빠름</span><i><b></b></i><span>늦음</span></div>
        <svg data-id="arc" viewBox="0 0 320 84" aria-hidden="true">
          <g data-id="grid"></g><path class="ground" d="M4 80H316" /><path class="fence" data-id="fence" /><text data-id="fenceM"></text>
          <polyline data-id="line" /><circle data-id="dot" r="4" />
        </svg>
        <figure data-id="fieldBox"><svg data-id="field" viewBox="0 0 140 108" aria-hidden="true"></svg><figcaption data-id="way"></figcaption></figure>
        <figure><canvas data-id="shot" aria-hidden="true"></canvas><figcaption data-id="shotNote"></figcaption></figure>
        <dl class="fine" data-id="fine"></dl>
      </div>
      <button type="button" class="go" data-id="next" hidden></button>
      <button type="button" class="link fold" data-id="fold" hidden></button>
    </section>
    <section class="end" data-id="end" hidden>
      <div class="climb" data-id="climb" hidden></div>
      <h2 data-id="endHr"></h2>
      <div class="final" data-id="endVs" hidden><p><b></b><span></span></p><i>:</i><p><b></b><span></span></p></div>
      <p class="far" data-id="endBig"></p>
      <p class="note" data-id="endBest"></p>
      <ol data-id="list"></ol>
      <div class="earn"><p class="coins" data-id="coins" hidden><i class="coin"></i><b></b><span></span></p>
        <div class="xp" data-id="xp" hidden><i class="seal">${seal(0)}</i><p><b></b><span></span></p></div></div>
      <button type="button" class="feat" data-id="feat" hidden></button>
      <p class="note" data-id="endMsg" role="status"></p>
      <button type="button" class="step seat" data-id="seat" hidden><b></b><span></span></button>
      <button type="button" class="step" data-id="step" hidden><b></b><span></span></button>
      <div class="next2"><button type="button" class="go" data-id="again"></button><button type="button" class="link other" data-id="other"></button></div>
    </section>
    <section class="end" data-id="pass" hidden>
      <div class="vs" data-id="passVs"><p><span></span></p><strong></strong><p><span></span></p></div>
      <h2 data-id="passName"></h2>
      <p class="note" data-id="passNote"></p>
      <button type="button" class="go" data-id="passGo"></button>
    </section>
    <section class="picker" data-id="picker" hidden>
      <p class="howto" data-id="howto"></p>
      <h3><span data-id="kindName"></span><b data-id="kindKmh"></b></h3>
      <p class="note" data-id="kind"></p>
      <div class="toss" data-id="toss" hidden><i class="ok"></i><i class="best"></i><b></b></div>
      <button type="button" class="link redo" data-id="redo">다시 고르기</button>
      <div class="types" role="radiogroup" aria-label="구종"></div>
      <div class="forms" role="radiogroup" aria-label="투구 폼">${Object.entries(ARMS).map(([k, a]) => `<label><input type="radio" name="arm" value="${k}" /><span>${a.name}</span></label>`).join("")}</div>
      <div class="arm" data-id="arm" hidden>
        <span>체력</span><div role="meter" aria-label="체력" aria-valuemin="0" aria-valuemax="100" data-id="energy"><i></i></div>
        <button type="button" aria-pressed="false" data-id="power">전력투구</button>
      </div>
    </section>`;
  const $ = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  let acts: [Act, Act] | null = null;
  let step = () => {};
  let rising: (() => void) | null = null; // 승급 장면을 치우는 함수
  $("step").addEventListener("click", () => step());
  $("again").addEventListener("click", () => acts?.[0][1]());
  $("other").addEventListener("click", () => acts?.[1][1]());
  // 잘못 스쳐 판을 잃지 않게 두 번 눌러야 나간다
  let asked = 0, asking = "";
  const calmExit = () => {
    clearTimeout(asked);
    asking = "";
    for (const id of ["exit", "retry"]) $(id).querySelector("span")!.textContent = "";
  };
  for (const [id, text, act] of [["exit", "한 번 더 누르면 나갑니다", onExit], ["retry", "한 번 더 누르면 처음부터 칩니다", onRetry]] as const)
    $(id).addEventListener("click", () => {
      const sure = asking === id;
      calmExit();
      if (sure) return act();
      asking = id;
      $(id).querySelector("span")!.textContent = text;
      asked = window.setTimeout(calmExit, 2500);
    });
  $("next").addEventListener("click", () => onNext());
  $("cancel").addEventListener("click", () => onCancel());
  /** 친 공의 그림과 세부 수치는 펼친 사람에게만 보인다. 한 번 펼치면 다음 공에도 펼친 채다 */
  const fold = (open: boolean) => {
    $("more").hidden = !open;
    $("call").classList.toggle("full", open);
    $("fold").textContent = open ? "간단히 보기" : "자세히 보기";
  };
  $("fold").addEventListener("click", () => {
    const open = !$("call").classList.contains("full");
    save("more", open);
    fold(open);
    onFold();
  });
  let type: PitchType = "fastball";
  let arm: Arm = load("arm", "over");
  if (!isArm(arm)) arm = "over";
  const power = () => $("power").getAttribute("aria-pressed") === "true";
  const pick = (t: PitchType) => {
    type = t;
    $("kindName").textContent = PITCH_NAME[t];
    $("kindKmh").textContent = `${Math.round(CONFIG.duel.fastballKmh * kindOf(t, CONFIG).speed * (power() ? POWER : 1) * ARMS[arm].speed)}km/h`;
    $("kind").textContent = PITCH_WAY[t];
  };
  const force = (on: boolean) => {
    $("power").setAttribute("aria-pressed", String(on));
    pick(type);
  };
  $("power").addEventListener("click", () => force(!power()));
  $("redo").addEventListener("click", () => onRepick());
  for (const i of root.querySelectorAll<HTMLInputElement>("[name=arm]")) {
    i.checked = i.value === arm;
    i.addEventListener("change", () => {
      save("arm", (arm = i.value as Arm));
      pick(type);
    });
  }
  pick(type);
  const types = root.querySelector(".types")!;
  for (const [key, name] of Object.entries(PITCH_NAME) as [PitchType, string][]) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "radio", name: "pitch", value: key, checked: key === type });
    input.addEventListener("change", () => pick(key));
    const text = document.createElement("span");
    text.innerHTML = `${ballIcon(key)}${name}`;
    label.append(input, text);
    types.append(label);
  }
  let onPass = () => {};
  let names = ["", ""];
  $("passGo").addEventListener("click", () => onPass());
  /** 판정 문구를 크게 한 번 띄운다. 같은 자리를 다시 쓰므로 앞 문구는 바로 바뀐다 */
  const hush = () => { for (const k of ["pop", "caster"]) $(k).replaceChildren(); };
  const SWASH = `<svg viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true"><path d="M3 25C52 9 118 3 197 5C160 10 158 12 168 16C112 14 58 19 14 33C20 27 14 25 3 25Z"/></svg>`;
  const pop = (word: string, sub = "", tone = "") => {
    const el = document.createElement("p");
    el.className = `word ${tone}${word.length > 4 ? " long" : ""}`;
    // 유니폼에 덧댄 글자처럼 테두리를 두르고, 좋은 판정에는 구단 로고 같은 꼬리획을 긋는다
    const b = document.createElement("b");
    b.dataset.t = b.textContent = word;
    el.append(b);
    if (tone.includes("gold")) b.insertAdjacentHTML("beforeend", SWASH);
    if (sub) {
      const s = document.createElement("small");
      s.textContent = sub;
      el.append(s);
    }
    $("pop").replaceChildren(el);
  };
  const pips = (id: string, total: number, done: Outcome[]) => {
    $(id).replaceChildren(...Array.from({ length: total }, (_, i) => {
      const e = document.createElement("i");
      const o = done[i];
      e.className = o === "homerun" ? "hr" : !o ? (i === done.length ? "now" : "") : ["take", "whiff", "foul"].includes(o) ? "out" : "hit";
      return e;
    }));
  };
  /** 매 스윙의 타이밍을 눈금 위에 찍는다. 가운데 칸이 퍼펙트 */
  const timing = (r: SwingResult) => {
    const on = r.timingMs !== null;
    $("timing").hidden = !on;
    $("tim").textContent = Math.abs(r.timingMs ?? 0) <= 12 ? "정확" : r.timingMs! < 0 ? "빠름" : "늦음";
    if (on) root.querySelector<HTMLElement>(".timing b")!.style.left = `${50 + (Math.max(-80, Math.min(80, r.timingMs!)) / 80) * 48}%`;
  };
  let ran: (ms: number) => number = () => 0; // 그 시각까지 나아간 거리
  const cell = (k: string, v: string) => {
    const d = document.createElement("div");
    d.append(Object.assign(document.createElement("dt"), { textContent: k }), Object.assign(document.createElement("dd"), { textContent: v }));
    return d;
  };
  /** 위에서 본 경기장과 타구가 간 길 */
  const field = (r: SwingResult, end: number) => {
    const p = r.flight!.path;
    const P = CONFIG.park;
    const k = 92 / Math.max(P.fenceCenter + 14, Math.hypot(p[end * 3], p[end * 3 + 2]) + 4);
    const xy = (x: number, z: number) => `${(70 + x * k).toFixed(1)} ${(102 + z * k).toFixed(1)}`;
    const rim = Array.from({ length: 19 }, (_, i) => {
      const a = ((i * 5 - 45) * Math.PI) / 180;
      const d = fenceAt(Math.sin(a), -Math.cos(a), P);
      return xy(Math.sin(a) * d, -Math.cos(a) * d);
    });
    const go = Array.from({ length: 21 }, (_, i) => Math.round((end * i) / 20) * 3).map((i) => xy(p[i], p[i + 2]));
    const [x, y] = go[20].split(" ");
    const b = 19.4; // 홈에서 1루까지의 가로세로 거리
    $("field").innerHTML = `<path class="grass" d="M${xy(0, 0)}L${rim.join("L")}Z" /><path d="M${xy(0, 0)}L${xy(b, -b)}L${xy(0, -2 * b)}L${xy(-b, -b)}Z" />
      <polyline points="${go.join(" ")}" /><circle cx="${x}" cy="${y}" r="4.5" />`;
  };
  const facts = (r: SwingResult) => r.timingMs === null ? [] : [
    cell("타이밍", Math.abs(r.timingMs) < 1 ? "정확" : `${Math.abs(r.timingMs).toFixed(0)}ms ${r.timingMs < 0 ? "빠름" : "늦음"}`),
    cell("배트 속도", `${r.batKmh.toFixed(0)}km/h`),
    cell("배트 높이", cm(r.missY!, "낮음", "높음")),
    cell("배트 좌우", cm(r.missX!, "왼쪽", "오른쪽")),
  ];
  const named = (pitch: Pitch) => `${PITCH_NAME[pitch.type]} ${pitch.kmh.toFixed(0)}km/h`;
  /** 두 편의 마지막 점수. 진 쪽은 어둡게 둔다 */
  const final = (score: readonly number[], won: boolean) => {
    $("end").classList.toggle("won", won);
    $("endBig").hidden = $("duel").hidden = true;
    $("endBest").textContent = "";
    $("endVs").hidden = false;
    $("endVs").querySelectorAll("p").forEach((p, i) => {
      p.classList.toggle("less", score[i] < score[1 - i]);
      p.firstElementChild!.textContent = String(score[i]);
      p.lastElementChild!.textContent = names[i];
    });
  };
  /** 이번 판의 기록 칸. 숫자를 크게, 이름을 작게 적는다 */
  const cells = (list: [string, string | number][]) => {
    $("list").className = "cells";
    $("list").replaceChildren(...list.map(([k, v]) => {
      const li = document.createElement("li");
      li.append(...[["b", v], ["span", k]].map(([tag, t]) => Object.assign(document.createElement(tag as string), { textContent: String(t) })));
      return li;
    }));
  };
  /** 마주 선 두 사람의 이름표. mid는 사이에 놓을 글자, wait는 아직 오지 않은 자리 */
  const faces = (id: string, mid: string, wait = -1) => {
    $(id).hidden = !mid;
    $(id).querySelector("strong")!.textContent = mid;
    $(id).querySelectorAll("p").forEach((p, i) => {
      p.classList.toggle("wait", i === wait);
      p.firstElementChild!.textContent = i === wait ? "기다리는 중" : names[i];
    });
  };
  /** 대결의 결과: 두 사람의 점수와, 항목마다 양쪽을 견준 줄 */
  const compare = (score: readonly number[], won: boolean, rows: [string, (p: Player) => string | number][]) => {
    final(score, won);
    $("list").className = "cmp";
    $("list").replaceChildren(...rows.map(([k, of]) => {
      const li = document.createElement("li");
      li.append(...[["b", of(0)], ["span", k], ["b", of(1)]].map(([tag, t]) => Object.assign(document.createElement(tag as string), { textContent: String(t) })));
      return li;
    }));
  };
  let airSec = 0;
  let endStep = 0;
  const m = (v: number) => (v > 0 ? `${Math.round(v)}m` : "-");

  return {
    score(done: Outcome[], total: number, homeRuns: number, best: number) {
      // 눈으로는 구장 전광판을 본다
      $("solo").textContent = `${Math.min(done.length + 1, total)}구 / ${total}구, 홈런 ${homeRuns}개, 최고 ${m(best)}`;
    },
    /** 어떤 판인지에 맞는 점수판만 보인다. null이면 메인 화면이라 모두 숨긴다 */
    mode(m: "alone" | "rush" | "blow" | "duel" | "real" | null) {
      $("force").hidden = true;
      $("rush").hidden = m !== "rush";
      $("combo").hidden = $("blow").hidden = $("nag").hidden = $("seat").hidden = true;
      $("solo").hidden = m !== "alone";
      $("duel").hidden = m !== "duel" && m !== "real";
      $("pips2").hidden = m === "real";
      $("bso").hidden = m !== "real";
      $("exit").hidden = m === null;
      $("retry").hidden = true;
      $("hint").hidden = m !== "alone" && m !== "rush";
      $("end").hidden = $("pass").hidden = $("picker").hidden = $("coins").hidden = $("xp").hidden = $("feat").hidden = true;
      $("net").textContent = "";
      this.cancel("");
      calmExit();
    },
    /** 치던 판을 처음부터 다시 하는 단추. 나가기 단추가 있는 동안만 보인다 */
    retry: () => void ($("retry").hidden = false),
    /** 대결 중 한 줄 안내. low면 전광판을 가리지 않게 그 아래에 둔다 */
    net(text: string, low = false) {
      $("net").classList.toggle("low", low);
      if ($("net").textContent !== text) $("net").textContent = text;
    },
    /** 취소 버튼. 글자가 없으면 숨긴다 */
    cancel(text: string) {
      if ($("cancel").textContent === text) return;
      $("cancel").textContent = text;
      $("cancel").hidden = !text;
    },
    /** 누른 채 끌어와 취소 버튼 위에서 뗐는가 */
    onCancel(x: number, y: number) {
      const b = $("cancel").getBoundingClientRect();
      return !$("cancel").hidden && x >= b.left - 8 && x <= b.right + 8 && y >= b.top - 8 && y <= b.bottom + 8;
    },
    /** 다음으로 넘어가는 버튼. small은 친구의 상태 */
    next(text: string, small = "", busy = false) {
      const b = $("next") as HTMLButtonElement;
      $("call").hidden = false; // 볼넷이나 삼진으로 끝나면 결과판이 접혀 있다. 단추가 그 안에 있어 함께 펴야 한다
      if (!b.hidden && b.dataset.now === text + small) return;
      b.dataset.now = text + small;
      b.textContent = text;
      if (small) b.append(Object.assign(document.createElement("small"), { textContent: small }));
      b.disabled = busy;
      b.hidden = false;
    },
    names(a: string, b: string) {
      names = [a, b];
      $("aName").textContent = a;
      $("bName").textContent = b;
    },
    /** 끝난 화면의 안내와 버튼. busy면 첫 버튼을 잠근다 */
    /** offer: 다른 난이도를 권하는 단추. [이름, 설명, 할 일] */
    after(msg: string, again: Act, other: Act, busy = false, offer: [string, string, () => void] | null = null) {
      $("step").hidden = !offer;
      if (offer) [$("step").firstElementChild!.textContent, $("step").lastElementChild!.textContent, step] = offer;
      acts = [again, other];
      $("endMsg").textContent = msg;
      $("again").textContent = again[0];
      $("other").textContent = other[0];
      $("other").hidden = !other[0];
      ($("again") as HTMLButtonElement).disabled = busy;
    },
    /** 이번 판에 받은 코인. 다음 판이 시작되면 치운다 */
    coins(p: { total: number; why: string }) {
      $("coins").hidden = false;
      $("coins").querySelector("b")!.textContent = `+${p.total}`;
      $("coins").querySelector("span")!.textContent = p.why;
    },
    /** 이번 판에 이룬 도전과제. 누르면 보상을 받으러 간다 */
    feat(text: string, go: () => void) {
      $("feat").hidden = false;
      $("feat").textContent = text;
      $("feat").onclick = go;
    },
    /** 이번 판에 오른 경험치. 실밥이 꿰매지고, 레벨이 오르면 한 바퀴를 다 꿰맨 순간 숫자가 바뀐다 */
    xp({ gain, from, to }: Grown) {
      const el = $("xp"), ring = el.querySelector<HTMLElement>(".seal")!, num = el.querySelector("em")!, up = to.level > from.level;
      wearFace(ring.querySelector(".face")!, myFace());
      ring.style.setProperty("--x", (to.have / to.need).toFixed(3));
      num.textContent = String(to.level);
      el.hidden = false;
      el.classList.toggle("up", up);
      el.querySelector("b")!.textContent = up ? `레벨 ${to.level} 달성` : `경험치 +${gain}`;
      el.querySelector("p span")!.textContent = up ? `${(to.level - from.level) * XP.coins}코인을 받았습니다` : `레벨 ${to.level + 1}까지 ${to.need - to.have}`;
      if (settings.calm) return;
      const frames = up ? [{ "--x": from.have / from.need }, { "--x": 1, offset: 0.6 }, { "--x": 0, offset: 0.601 }, { "--x": to.have / to.need }] : [{ "--x": from.have / from.need }, { "--x": to.have / to.need }];
      ring.animate(frames, { duration: up ? 1500 : 800, delay: 250, fill: "backwards", easing: "ease-out" });
      if (!up) return;
      num.textContent = String(from.level);
      const turn = num.animate([{ scale: 1 }, { scale: 0 }], { duration: 120, delay: 830 });
      turn.onfinish = () => {
        num.textContent = String(to.level);
        num.animate([{ scale: 0 }, { scale: 1.7, offset: 0.45 }, { scale: 1 }], { duration: 380, easing: "ease-out" });
        ring.querySelector(".face")!.animate([{ filter: "brightness(2.2)" }, { filter: "none" }], { duration: 500 });
      };
    },
    /** 랭킹전을 마친 뒤 오른 순위와 티어. start는 막대가 움직이기 시작하는 자리. null이면 치운다 */
    climb(c: { rank: number; was: number | null; tier: number; name: string; up: boolean; start: number; k: number; gain: number; note: string; pay: number; from: number; show: { hit(): void; land(): void } | null } | null) {
      const el = $("climb");
      rising?.();
      rising = null;
      el.hidden = !c;
      $("end").classList.toggle("ranked", !!c);
      if (!c) return;
      const rise = c.was === null ? 0 : c.was - c.rank;
      el.classList.toggle("up", c.up);
      el.innerHTML = `${badge(c.tier)}<p><strong></strong><em></em></p><p class="t"><b></b><span></span></p><i class="meter" style="--v:${c.start}"></i><small></small>`;
      const put = (sel: string, text: string) => void (el.querySelector(sel)!.textContent = text);
      put("strong", `${c.rank}위`);
      put("em", c.was === null ? "첫 순위" : rise ? `${rise > 0 ? "▲" : "▼"} ${Math.abs(rise)}계단` : "");
      el.classList.toggle("fell", rise < 0);
      put(".t b", c.name);
      put(".t span", `${c.gain > 0 ? "+" : ""}${c.gain}포인트`);
      el.classList.toggle("down", c.gain < 0);
      put("small", c.pay ? `승급 보상 ${c.pay.toLocaleString("ko")}코인. ${c.note}` : c.note);
      const meter = el.querySelector<HTMLElement>(".meter")!;
      void meter.offsetWidth; // 막대가 앞 판의 자리에서 움직이게 한 번 그려 둔다
      meter.style.setProperty("--v", String(c.k));
      el.classList.toggle("shown", c.up && !!c.show);
      if (c.up && c.show) rising = promote(root, c.from, c.tier, c.pay, () => el.querySelector<HTMLElement>(".badge"), c.show);
    },
    /** 타석에 들어서는 타자의 자막. 이름이 없으면 치운다 */
    hitter(name: string, note = "") {
      $("hitter").hidden = !name;
      $("hitName").textContent = name;
      $("hitNote").textContent = note;
    },
    /** 배트를 당긴 정도(0~1). at은 스트라이크존 오른쪽 옆의 자리 (px). null이면 치운다 */
    pull(v: number | null, at = { x: 0, y: 0, h: 0 }) {
      const el = $("pull");
      el.hidden = v === null;
      if (v === null) return;
      el.style.cssText = `left:${at.x}px;top:${at.y}px;height:${at.h}px;--v:${v.toFixed(3)}`;
      el.classList.toggle("deep", v >= PULL_MARK);
    },
    /** 30초 더비의 점수와 이어지고 있는 홈런 */
    rush(points: number, streak: number) {
      $("rushPts").textContent = String(points);
      $("rushRow").textContent = streak > 1 ? `${streak}연속` : "";
    },
    /** 남은 시간 (ms). more: 방금 늘었다 */
    clock(ms: number, more = false) {
      const el = $("clock").parentElement!;
      const text = String(Math.ceil(ms / 1000));
      if ($("clock").textContent !== text) $("clock").textContent = text;
      el.classList.toggle("low", ms <= 5000);
      el.style.setProperty("--v", Math.min(1, ms / (RUSH.startSec * 1000)).toFixed(3));
      if (more) $("clock").animate([{ scale: 1.35 }, { scale: 1 }], 350);
    },
    /** 쉬지 않고 이어 치도록 결과판을 접고, 판정 문구에 얻은 것만 붙인다 */
    quick(gain: string[], line = "") {
      $("call").hidden = $("call").classList.contains("miss");
      $("more").hidden = $("fold").hidden = true;
      $("call").classList.remove("full");
      const word = $("pop").querySelector(".word");
      if (!gain.length || !word) return;
      word.querySelector("small")?.remove();
      word.append(Object.assign(document.createElement("small"), { textContent: [line, gain.filter(Boolean).join("  ")].filter(Boolean).join("\n") }));
    },
    hint(on: boolean, body = false, combo = false) {
      $("hint").classList.toggle("low", combo);
      $("hint").innerHTML = combo ? "폰을 뒤로 당겨 가만히 드세요 <br />소리가 높아지다 띵 하면 휘두릅니다" : body ? "폰을 배트처럼 들고 기다리세요 <br />딱, 딱 다음 박자에 휘두릅니다" : settings.way === "aim" ? "누른 채 움직여 배트를 공에 맞추고 <br />원이 딱 겹칠 때 손을 떼세요" : "아래로 당겨 게이지를 채우고 <br />공이 올 때 위로 휘두르세요";
      $("hint").hidden = !on;
    },
    duel(d: Duel, turn: string, done: Outcome[], total: number) {
      pips("pips2", total, done);
      $("a").textContent = String(d.score[0]);
      $("b").textContent = String(d.score[1]);
      $("turn").textContent = turn;
    },
    /** 실전의 점수, 이닝, 주자, 볼카운트 */
    real(s: Real, turn: string, goal = "") {
      $("a").textContent = goal ? "" : String(s.score[0]);
      $("b").textContent = goal || String(s.score[1]);
      $("turn").textContent = turn;
      const R = CONFIG.real;
      const dots = (k: string, n: number, of: number) =>
        `<span class="${k}"><b>${k.toUpperCase()}</b>${Array.from({ length: of }, (_, i) => `<i${i < n ? ' class="on"' : ""}></i>`).join("")}</span>`;
      const at = [[24, 12], [14, 4], [4, 12]];
      const on = [1, 2, 3].filter((b) => s.bases[b - 1]);
      $("bso").innerHTML = `<svg viewBox="0 0 28 18" aria-hidden="true">${at.map(([x, y], i) => `<path${s.bases[i] ? ' class="on"' : ""} transform="translate(${x} ${y}) rotate(45)" d="M-3.6 -3.6H3.6V3.6H-3.6Z" />`).join("")}</svg>
        <span class="bso" aria-hidden="true">${dots("b", s.balls, R.balls - 1)}${dots("s", s.strikes, R.strikes - 1)}${dots("o", s.outs, R.outs - 1)}</span>`;
      $("bso").setAttribute("role", "img");
      $("bso").setAttribute("aria-label", `${s.balls}볼 ${s.strikes}스트라이크 ${s.outs}아웃, ${on.length ? `주자 ${on.join(", ")}루` : "주자 없음"}`);
    },
    /** 실전의 판정. verdict가 채운 결과판에 심판의 말을 덮어쓴다 */
    umpire(t: RealTurn, s: Real, who: "me" | "them") {
      const r = t.swing;
      const me = who === "me";
      // 경기 흐름이 끊기지 않게, 친 공만 숫자 몇 개를 남긴다
      $("call").hidden = !t.play;
      $("more").hidden = $("fold").hidden = true;
      $("call").classList.remove("full");
      const runs = t.points ? `${t.points}점` : "";
      const line = (...v: string[]) => v.filter(Boolean).join("  ");
      const outs = duelOver(t, s) ? "이닝 끝" : `${s.outs}아웃`;
      const say = (word: string, sub: string, good: boolean) => {
        $("what").textContent = word;
        pop(word, sub, good ? "gold" : "dim");
      };
      if (t.call === "ball" || t.call === "strike" || t.call === "foul") {
        const word = t.call === "ball" ? "볼" : t.call === "foul" ? "파울" : r.outcome === "whiff" ? "헛스윙" : "스트라이크";
        pop(word, me && r.outcome === "whiff" ? advice(r) : `${s.balls}볼 ${s.strikes}스트라이크`, t.call === "ball" ? "" : "dim");
      } else if (t.call === "strikeout") say("삼진", outs, !me);
      else if (t.call === "walk") say("볼넷", runs ? `밀어내기 ${runs}` : "1루로 걸어 나갑니다", me);
      else if (t.call === "out") {
        if (t.play!.fly && t.points) return say("희생플라이", line(runs, outs), me);
        const p = t.play!;
        const front = p.moves.find((m) => m.from && m.out); // 타자 대신 잡힌 앞 주자
        if (p.outs > 1) return say("병살", line(outs, runs), !me);
        if (front) return say(`${["", "", "2루", "3루", "홈"][front.to]}에서 아웃`, line(outs, runs), !me);
        say(p.fly ? (r.outcome === "fly" ? "뜬공 아웃" : "직선타 아웃") : "땅볼 아웃", line(outs, runs), !me);
      } else if (t.play!.hit === 4) {
        $("what").textContent = "홈런";
        pop(t.points === 4 ? "만루 홈런" : "홈런", t.points > 1 ? runs : "", "gold huge");
      } else say(["안타", "2루타", "3루타"][t.play!.hit - 1], runs || (t.before.some(Boolean) ? "주자가 나아갑니다" : ""), me);
    },
    /** me: 내 자리. solo: 혼자 하는 9회말 */
    endReal(s: Real, me: Player, solo = false) {
      this.climb(null);
      $("call").hidden = true;
      hush();
      const w = s.winner;
      const walkOff = w !== null && w !== "draw" && s.turns.at(-1)!.pitcher !== w && s.turns.at(-1)!.points > 0;
      $("endHr").textContent = w === "draw" ? "무승부" : w === me ? (walkOff ? "끝내기 승리" : "승리") : solo ? "끝내기 실패" : walkOff ? "끝내기 패배" : "패배";
      if (!solo) {
        const n = (p: Player, f: (t: RealTurn) => boolean) => s.turns.filter((t) => t.pitcher !== p && f(t)).length;
        compare(s.score, w === me, [
          ["안타", (p) => n(p, (t) => t.call === "hit")], ["홈런", (p) => n(p, (t) => t.play?.hit === 4)],
          ["볼넷", (p) => n(p, (t) => t.call === "walk")], ["삼진", (p) => n(p, (t) => t.call === "strikeout")],
        ]);
        $("end").hidden = false;
        $("exit").hidden = true;
        return;
      }
      final(s.score, w === me);
      const n = (f: (t: RealTurn) => boolean) => s.turns.filter(f).length;
      cells([["안타", n((t) => t.call === "hit")], ["홈런", n((t) => t.play?.hit === 4)], ["볼넷", n((t) => t.call === "walk")], ["삼진", n((t) => t.call === "strikeout")]]);
      $("end").hidden = false;
      $("exit").hidden = true;
    },
    /** 도장깨기의 결과. goal은 채운 만큼 */
    endBoss(s: Real, title: string, label: string, goal: string) {
      this.climb(null);
      this.endReal(s, 1, true);
      $("endHr").textContent = title;
      $("endVs").hidden = true;
      $("endBig").hidden = false;
      $("endBig").textContent = goal;
      $("endBest").textContent = label;
    },
    /** 투수 모드의 결과. 0번이 던진 사람 */
    endSave(s: Real) {
      this.endReal(s, 0, true);
      const n = (call: RealTurn["call"]) => s.turns.filter((t) => t.call === call).length;
      $("endHr").textContent = s.winner === 0 ? "세이브 성공" : "세이브 실패";
      cells([["던진 공", s.turns.length], ["삼진", n("strikeout")], ["맞은 안타", n("hit")], ["볼넷", n("walk")]]);
    },
    /** 대결 전후의 안내판. title이 없으면 치운다 */
    pass(title: string, note = "", button = "", go = () => {}) {
      $("passName").textContent = title;
      $("passNote").textContent = note;
      $("passGo").textContent = button;
      $("passGo").hidden = !button;
      onPass = go;
      $("pass").hidden = !title;
      if (!title) $("duel").hidden = false; // 마주 선 화면에서 감춘 점수판을 다시 편다
      $("pass").classList.remove("start");
      faces("passVs", "");
    },
    /** 안내판 위에 두 사람의 이름표를 세운다. wait는 아직 오지 않은 자리 */
    versus(wait: number) {
      $("duel").hidden = true;
      faces("passVs", "VS", wait);
      $("pass").classList.toggle("start", wait < 0);
    },
    /** energy: 투수 모드의 체력. 없으면 체력과 전력투구를 숨긴다 */
    picker(on: boolean, energy: number | null = null) {
      $("picker").hidden = !on;
      if (!on) return;
      force(false);
      this.meter(null);
      $("arm").hidden = energy === null;
      $("energy").setAttribute("aria-valuenow", String(energy ?? 100));
      $("energy").classList.toggle("low", (energy ?? 100) < 60);
      ($("energy").firstElementChild as HTMLElement).style.width = `${energy ?? 100}%`;
    },
    power,
    /** 코스를 정한 뒤 누르기를 기다리는 화면. at: 막대에서 흰 선의 자리(0~1), null이면 다시 구종을 고른다. shake: 지친 만큼 금색 칸이 좁아진다 */
    meter(at: number | null, shake = 1) {
      const on = at !== null, D = CONFIG.duel;
      if ($("toss").hidden === on || !$("howto").textContent) {
        $("toss").hidden = !on;
        $("picker").classList.toggle("set", on);
        $("howto").textContent = on ? "흰 선이 금색 칸에 올 때 화면을 누르세요" : "공을 고르고, 화면을 누른 채 코스를 잡고 떼세요";
      }
      if (!on) return;
      $("toss").style.setProperty("--best", `${((2 * D.perfectMs) / shake / D.meterMs) * 100}%`);
      $("toss").style.setProperty("--mid", `${(D.meterPerfectMs / D.meterMs) * 100}%`);
      $("toss").classList.toggle("now", Math.abs(at * D.meterMs - D.meterPerfectMs) * shake <= D.perfectMs);
      ($("toss").lastElementChild as HTMLElement).style.left = `${at * 100}%`;
    },
    pitchType: () => type,
    pitchArm: () => arm,
    shot: $("shot") as HTMLCanvasElement,
    /** 맞는 순간: 결과는 아직 숨기고 얼마나 잘 맞았는지만 알린다 */
    contact(r: SwingResult, power = "") {
      const t = r.timingMs ?? 0;
      if (perfect(r)) pop("퍼펙트", power || "배트 중심에 맞았습니다", "gold low");
      else if (r.solid) pop("정타", power || advice(r), "low");
      else if (Math.abs(t) > 12) pop(`${Math.abs(t) > 40 ? "많이" : "조금"} ${t < 0 ? "빨랐다" : "늦었다"}`, "", "dim");
      else if (r.missX !== null && r.missX < -0.12) pop("먹힌 타구", "손잡이 쪽에 맞았습니다", "dim");
      else if (r.missX !== null && r.missX > 0.12) pop("끝에 맞음", "배트 끝에 걸렸습니다", "dim");
      else pop("빗맞음", "공의 중심을 벗어났습니다", "dim");
    },
    /** 큰 타구가 떨어지기 전의 중계 멘트. 결과는 말하지 않는다 */
    say: (text: string) => pop(text, "", "cast"),
    /** 해설 자막. wait: 판정 글자를 읽을 틈 (ms) */
    cast(text: string | null, wait = 0) {
      if (!text) return;
      const el = document.createElement("span");
      el.textContent = text;
      el.style.animationDelay = `${wait}ms`;
      $("caster").replaceChildren(el);
    },
    /** 들고 있는 배트의 능력을 공마다 보인다. 쉬고 있으면 언제 걸리는지, 걸렸으면 얼마나 세지는지 적는다. 능력이 없는 판이면 id가 null */
    force(id: BatId | null, b: Boost | null) {
      const el = $("force"), on = !!b || id === "gold";
      el.hidden = !id;
      if (!id) return;
      el.style.setProperty("--tint", tintOf(id));
      el.classList.toggle("on", on);
      el.firstElementChild!.textContent = `${POWERS[id].name}${b?.step ? ` ${b.step}단계` : ""}${on ? " 발동" : ""}`;
      el.lastElementChild!.textContent = b ? effect(b) : POWERS[id].about;
    },
    /** 배트의 능력이 걸렸다. 공을 봐야 하므로 이름만 작게 알리고, 진짜 표시는 타구에 맡긴다 */
    charge(id: BatId, b: Boost) {
      pop(b.name, "", "cast able");
      $("pop").firstElementChild!.setAttribute("style", `--tint: ${tintOf(id)}`);
    },
    /** 타구 분석 창. 공을 보는 동안은 얇은 띠로만 두고 open에서 편다. 땅볼은 멈출 때까지, 나머지는 떨어질 때까지가 궤적이다 */
    flight(r: SwingResult, landSec: number, pitch: Pitch) {
      const f = r.flight!;
      const roll = r.outcome === "grounder";
      const end = Math.min(f.path.length / 3 - 1, roll ? Infinity : Math.round(landSec / CONFIG.physics.dt));
      ran = (ms) => {
        const i = Math.min(end, Math.max(0, Math.round(ms / 1000 / CONFIG.physics.dt))) * 3;
        return Math.hypot(f.path[i], f.path[i + 2]);
      };
      $("distK").textContent = snagged(r) ? "날아간 거리" : roll ? "굴러간 거리" : "비거리";
      [airSec, endStep] = [landSec, end];
      const [ex, ez] = [f.path[end * 3], f.path[end * 3 + 2]];
      const fence = fenceAt(ex, ez, CONFIG.park);
      const k = 312 / Math.max(fence + 18, Math.hypot(ex, ez) + 6);
      const track: [number, number][] = [];
      let top = 1;
      for (let i = 0; i <= end; i++) top = Math.max(top, f.path[i * 3 + 1]);
      for (let n = 0; n <= 60; n++) {
        const i = Math.round((end * n) / 60) * 3;
        track.push([4 + Math.max(0, Math.hypot(f.path[i], f.path[i + 2])) * k, 80 - f.path[i + 1] * Math.min(k, 1.9, 72 / top)]);
      }
      $("line").setAttribute("points", track.join(" "));
      $("dot").setAttribute("cx", String(track[60][0]));
      $("dot").setAttribute("cy", String(track[60][1]));
      const fx = 4 + fence * k;
      $("fence").setAttribute("d", `M${fx} 80V${80 - 10}`);
      $("fenceM").setAttribute("x", String(fx - 8));
      $("fenceM").setAttribute("y", "75");
      $("fenceM").textContent = `담장 ${fence.toFixed(0)}m`;
      $("grid").innerHTML = [50, 100].map((d) => `<path d="M${4 + d * k} 80V8" /><text x="${4 + d * k + 4}" y="16">${d}m</text>`).join("");
      $("note").textContent = named(pitch);
      $("more").hidden = $("next").hidden = $("fold").hidden = true;
      $("call").classList.remove("full", "miss");
      timing(r);
      $("ev").textContent = r.exitKmh.toFixed(0);
      $("la").textContent = r.launchDeg.toFixed(0);
      $("dist").textContent = "0";
      $("stats").hidden = $("far").hidden = false;
      $("arc").removeAttribute("hidden");
      $("call").classList.remove("hr");
      $("call").classList.add("live");
      $("call").hidden = false;
    },
    /** 공이 홈에 닿는 순간 구종과 구속을 띄운다. 그 전에 알리면 어떤 공인지 미리 알게 된다. null이면 치운다 */
    /** 모은 힘 (0~1). null이면 말풍선과 함께 치운다. full이면 지금 칠 때다 */
    gather(v: number | null, full = false) {
      const el = $("blow");
      el.hidden = v === null;
      if (v === null) return void ($("nag").hidden = true);
      el.style.setProperty("--v", v.toFixed(3));
      if (el.classList.contains("full") === full && el.firstElementChild!.textContent) return;
      el.classList.toggle("full", full);
      el.firstElementChild!.textContent = full ? "지금" : "모으는 중";
    },
    /** 힘을 모으는 동안 약 올리는 말풍선 */
    nag(text: string) {
      $("nag").textContent = text;
      $("nag").hidden = false;
    },
    /** 결과 화면의 이번 주 순위. 누르면 순위표로 간다 */
    seat(title: string, note: string, go: () => void) {
      $("seat").firstElementChild!.textContent = title;
      $("seat").lastElementChild!.textContent = note;
      $("seat").onclick = go;
      $("seat").hidden = false;
    },
    /** 모았다가 한 방: 친 힘이나 날아간 거리. null이면 치운다. hit이면 톡 튄다 */
    combo(n: number | null, unit = "%", hit = false) {
      const el = $("combo"), [b, s] = [el.firstElementChild!, el.lastElementChild!];
      el.hidden = n === null;
      if (n === null) return;
      b.textContent = String(n);
      el.classList.toggle("long", b.textContent.length > 4);
      s.textContent = unit;
      if (hit) b.animate([{ scale: 1.35 }, { scale: 1 }], 140);
    },
    /** 모았다가 한 방의 끝. far가 0이면 마지막을 치지 않았다. powers는 번마다의 힘(0~1) */
    endBlow(s: { who: string; powers: number[]; far: number; kmh: number }) {
      this.climb(null);
      $("exit").hidden = $("hint").hidden = $("call").hidden = $("combo").hidden = $("blow").hidden = $("nag").hidden = true;
      hush();
      $("endVs").hidden = true;
      $("end").classList.toggle("won", s.far > 0);
      $("endHr").textContent = s.far ? `${s.who} 날아감` : `${s.who} 그대로`;
      $("endBig").hidden = !s.far;
      $("endBig").textContent = `${s.far.toFixed(1)}m`;
      $("endBest").textContent = s.far ? `가장 빠른 스윙 ${s.kmh}km/h` : "마지막 한 방을 치지 않았습니다";
      cells(s.powers.map((p, i) => [i === s.powers.length - 1 ? "마지막" : `${i + 1}번째`, p ? `${Math.round(p * 100)}%` : "-"]));
      $("end").hidden = false;
      $("again").focus({ preventScroll: true });
    },
    pitched(p: Pitch | null, who?: string) {
      const el = $("pitched"), [name, kmh] = el.querySelectorAll("b");
      if (!p) return void (el.hidden = true);
      name.textContent = who ?? PITCH_NAME[p.type];
      kmh.textContent = p.kmh.toFixed(0);
      el.hidden = true;
      void el.offsetWidth; // 앞 공의 움직임을 끊고 처음부터 다시 나타난다
      el.hidden = false;
    },
    /** 결과판을 편다 */
    open() {
      $("pitched").hidden = true; // 결과판에도 적혀 있다
      if ($("call").classList.contains("live")) hush(); // 같은 말을 두 번 하지 않는다
      $("call").classList.remove("live");
    },
    /** 타구 시각 ms까지 나아간 거리를 띠에 올린다 */
    trace: (ms: number) => void ($("dist").textContent = ran(ms).toFixed(0)),
    /** 판정. streak: 이번까지 이어진 홈런 수 */
    verdict(r: SwingResult, streak: number, pitch: Pitch, turn?: TurnNote, first = false) {
      const d = `${r.distance.toFixed(0)}m`;
      $("what").textContent = turn && r.outcome === "take" ? (turn.strike ? "스트라이크" : "볼") : snagged(r) ? "직선타" : NAME[r.outcome];
      $("note").textContent = named(pitch);
      $("call").hidden = false;
      $("fold").hidden = !r.flight;
      fold(!r.flight || load("more", false));
      $("call").classList.toggle("miss", !r.flight);
      $("fieldBox").hidden = !r.flight;
      $("shotNote").textContent = r.flight ? "맞는 순간" : r.outcome === "whiff" ? advice(r) : where(pitch);
      $("fine").hidden = r.timingMs === null;
      if (!r.flight) $("fine").replaceChildren(...facts(r));
      else {
        field(r, endStep);
        const p = r.flight.path;
        let top = 0;
        for (let i = 0; i <= endStep; i++) top = Math.max(top, p[i * 3 + 1]);
        $("way").textContent = way((Math.atan2(p[endStep * 3], -p[endStep * 3 + 2]) * 180) / Math.PI);
        $("fine").replaceChildren(cell("최고 높이", `${top.toFixed(0)}m`), r.outcome === "grounder" && !snagged(r) ? cell("첫 바운드", d) : cell("날아간 시간", `${airSec.toFixed(1)}초`), ...facts(r).slice(0, 1));
      }
      const gain = turn?.points ? `${turn.mine ? "" : "상대 "}+${turn.points}점` : "";
      const watched = turn && !turn.mine;
      const line = (...s: string[]) => s.filter(Boolean).join("  ");
      if (r.flight) {
        if (r.outcome !== "grounder") $("dist").textContent = r.distance.toFixed(0);
        $("call").classList.toggle("hr", r.outcome === "homerun");
      }
      if (r.outcome === "homerun")
        return pop(first ? "생애 첫 홈런" : r.distance >= 130 ? "초대형 홈런" : "홈런", line(barrel(r) ? "배럴" : "", streak > 1 ? `${streak}연속` : "", gain), "gold huge");
      if (r.flight) return pop(snagged(r) ? "직선타" : NAME[r.outcome], line(r.outcome === "foul" || r.outcome === "grounder" ? "" : d, barrel(r) ? "배럴 타구" : "", gain), r.outcome === "foul" ? "dim" : "");
      $("arc").setAttribute("hidden", "");
      $("stats").hidden = $("far").hidden = true;
      timing(r);
      $("next").hidden = true;
      $("call").classList.remove("hr");
      if (r.outcome === "whiff") return watched ? pop("헛스윙", "상대를 속였습니다", "gold") : pop("헛스윙", line(advice(r), gain), "dim");
      if (!turn) return pop("지켜봄", advice(r), "dim");
      pop(turn.strike ? "스트라이크" : "볼", line(turn.strike ? "존에 들어온 공이었습니다" : watched ? "상대가 참았습니다" : "잘 참았습니다", gain), turn.strike ? "dim" : "");
    },
    /** 세리머니를 하는 동안 결과판과 글자를 치워 둔다 */
    curtain(on: boolean) {
      $("call").style.visibility = on ? "hidden" : "";
      if (on) hush();
    },
    clear() {
      this.curtain(false);
      $("hitter").hidden = $("pitched").hidden = true;
      $("next").hidden = true;
      $("call").hidden = true;
      hush();
    },
    /** me: 이 판에서 내 자리 */
    endDuel(d: Duel, me: Player) {
      this.climb(null);
      const w = d.winner;
      $("call").hidden = true;
      hush();
      $("endHr").textContent = w === "draw" || w === null ? "무승부" : w === me ? "승리" : "패배";
      const own = (p: Player) => d.turns.filter((t) => t.pitcher !== p).map((t) => t.swing);
      compare(d.score, w === me, [
        ["홈런", (p) => own(p).filter((r) => r.outcome === "homerun").length],
        ["최고 비거리", (p) => m(Math.max(0, ...own(p).filter((r) => r.outcome !== "foul").map((r) => r.distance)))],
      ]);
      $("end").hidden = false;
      $("exit").hidden = true;
    },
    /** 30초 더비의 결과 */
    endRush(s: { points: number; homeRuns: number; longest: number; best: number; balls: number }) {
      this.climb(null);
      $("rush").hidden = $("exit").hidden = $("hint").hidden = $("call").hidden = true;
      hush();
      $("endVs").hidden = true;
      $("end").classList.toggle("won", s.points > 0);
      $("endHr").textContent = "시간 끝";
      $("endBig").hidden = false;
      $("endBig").textContent = `${s.points}점`;
      $("endBest").textContent = "";
      cells([["홈런", s.homeRuns], ["연속 홈런", s.longest], ["친 공", s.balls], ["최고 비거리", s.best ? `${s.best.toFixed(0)}m` : "-"]]);
      $("end").hidden = false;
      $("again").focus({ preventScroll: true });
    },
    /** 랭킹전에서 이 공으로 얻은 점수. 얻지 못했거나 랭킹전이 아니면 숨긴다 */
    gain(g: { far: number; bonus: number; chain: number } | null) {
      $("gain").hidden = !g?.far;
      if (g?.far) $("gain").textContent = `+${g.far + g.bonus}점${g.bonus ? ` (${g.chain}연속 +${g.bonus})` : ""}`;
    },
    /** won: 랭킹전이면 공마다 얻은 점수 */
    end(g: GameResult, adjusted: boolean, won: { far: number; bonus: number }[] | null = null) {
      this.climb(null);
      this.net("");
      $("end").hidden = false;
      $("exit").hidden = $("hint").hidden = true;
      $("list").className = "balls";
      $("endVs").hidden = true;
      $("call").hidden = true;
      hush();
      $("endHr").textContent = `홈런 ${g.homeRuns}개`;
      $("end").classList.toggle("won", g.homeRuns > 0);
      $("endBig").hidden = !g.best;
      $("endBig").textContent = `${g.best.toFixed(1)}m`;
      $("endBest").textContent = (g.best > 0 ? "최고 비거리" : "페어 타구가 없었습니다") + (adjusted ? " (수치 조정됨)" : "");
      if (won) {
        const [far, bonus] = won.reduce(([a, b], w) => [a + w.far, b + w.bonus], [0, 0]);
        $("endBig").hidden = false;
        $("endBig").textContent = pt(far + bonus);
        $("endBest").textContent = bonus ? `거리 ${pt(far)}에 연속 홈런 ${pt(bonus)}을 더했습니다` : "";
      }
      $("list").replaceChildren(...g.results.map((r) => {
        const li = document.createElement("li");
        const fair = r.flight && r.outcome !== "foul";
        li.classList.toggle("hr", r.outcome === "homerun");
        li.textContent = fair ? m(r.distance) : r.outcome === "foul" ? "파울" : r.outcome === "whiff" ? "헛스윙" : "-";
        li.title = NAME[r.outcome];
        return li;
      }));
      $("again").focus({ preventScroll: true });
    },
  };
}
