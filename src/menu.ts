import { buzz } from "./buzz";
import { instaLink, orWeb } from "./insta";
import { canGive, GIVE_TEXT, openGive } from "./give";
import { NOTES, unseen, VERSION, type Art, type Kind } from "./notes";
import * as api from "./api";
import { coinTimes, DOORS, type Door } from "./site";
import { closed, freshSite, site } from "./site-live";
import { trackEntry } from "./entry-analytics";
import { cheerThumb, emblem, fitThumb, tintOf, thumb } from "./emblem";
import { POWERS } from "./power";
import { CONFIG, FIRST_BALLS, GOOGLE_CLIENT, swingWith, type BatKind, type Level } from "./config";
import { closePrompt, googleButton, inApp, outside } from "./google";
import { used } from "./play-log";
import { claim, feats, hasFace, readyCount } from "./feats";
import { ALL_PAY, BOARD, FULL, STAMPS, TASK_PAY, dailyDue, dayOf, gift, stamp as stampDay, stamps, streak, takeTask, tasks } from "./daily";
import { face, FACES, FREE_FACES, isFace, myFace, seal, wearFace } from "./face";
import { earnedFace, QUESTS, type Quest } from "./quest";
import { buyCheer, buyFit, cheer, CHEER_IDS, cheerName, CHEERS, fit, FIT_IDS, fitName, FITS, ownsCheer, ownsFit, PLAIN, wonFit, type Cheer } from "./closet";
import { badge, CUTS, ICON, TAB } from "./icons";
import derbyArt from "./assets/mode-derby.webp";
import realArt from "./assets/mode-real.webp";
import bossArt from "./assets/mode-boss.webp";
import rushArt from "./assets/mode-rush.webp";
import swingArt from "./assets/mode-swing.webp";
import { BLOW } from "./blow";
import { farBoard, type FarBoard, type FarRank } from "./blow-api";
import filmCombo from "./assets/how-combo.webp";
import filmFive from "./assets/how-five.webp";
import stressArt from "./assets/stress.webp";
import facesArt from "./assets/faces.webp";
import { clampCrop, drawBall, dropPhoto, keepPhoto, openFile, photo, type Crop } from "./photo";
import { ballKind, PHOTO, playKind, TARGETS, victim } from "./stress";
import loadArt from "./assets/boot-hero.webp";
import saveArt from "./assets/mode-save.webp";
import type { Mode } from "./match";
import { isKey, watchRooms, type Listed } from "./net";
import { BOSSES } from "./sim/boss";
import { nameProblem } from "./name";
import { gains, points, RANKED } from "./sim/ranked";
import type { AtBat } from "./club-api";
import { createClub } from "./club-ui";
import { nextSeason, place, PLACING, pt, TIERS, tierOf, timeLeft } from "./rank";
import { BAT_IDS, FRESH, PAY, SHOP, STREAKS, arm, arms, bat, buy, coins, everything, inShop, kindOf, lent, openAll, owns, skin, woodSkin, type BatId, type ShopId } from "./coins";
import { average, keepProfile, levelOf, profile, XP, xpOf } from "./profile";
import { load, save, settings, type Way } from "./store";
import type { Backdrop } from "./view/scene";

const LEVEL: Record<Level, string> = { easy: "쉬움", normal: "보통", hard: "어려움" };
const BAT: Record<BatKind, [string, string]> = {
  standard: ["기본형", "힘과 다루기가 고르다"],
  light: ["가벼운 배트", "타이밍이 조금 어긋나도 맞힌다. 비거리는 짧다"],
  heavy: ["무거운 배트", "맞으면 가장 멀리 간다. 타이밍이 까다롭다"],
  torpedo: ["어뢰 배트", "몸쪽 공에 강하다. 배트 끝은 약하다"],
  metal: ["금속 배트", "나무보다 훨씬 멀리 간다. 랭킹전과 대결에서는 못 쓴다"],
};
export const batName = (id: BatId) => (inShop(id) ? SHOP[id].name : BAT[id][0]);

/** 난이도별 최고 기록: 홈런 수가 먼저, 같으면 비거리 */
/** 홈런 더비를 한 번도 끝내 보지 않았는가. 그 사람의 첫 판은 FIRST_BALLS구다 */
export const newcomer = () => !load("derbied", false) && !Object.keys(load("best", {})).length;

export function keepBest(level: Level, hr: number, best: number): boolean {
  const all = load<Partial<Record<Level, { hr: number; best: number }>>>("best", {});
  const old = all[level];
  if (!best) return false; // 페어 타구가 없으면 기록이 아니다
  if (old && (old.hr > hr || (old.hr === hr && old.best >= best))) return false;
  save("best", { ...all, [level]: { hr, best } });
  return true;
}

/** 점수 보는 법에 보이는 예시. 점수는 진짜 규칙으로 센다 */
const SAMPLE = ([123, 118, 104, 52] as const).map((distance) => ({ outcome: distance > 110 ? "homerun" as const : "fly" as const, distance }));

type Ninth = { streak: number; best: number };
/** 혼자 하는 실전(ninth)과 투수 모드(saves)의 난이도별 연승 */
export const ninth = (level: Level, key: "ninth" | "saves" = "ninth"): Ninth => load<Partial<Record<Level, Ninth>>>(key, {})[level] ?? { streak: 0, best: 0 };
export function keepNinth(level: Level, won: boolean, key: "ninth" | "saves" = "ninth"): Ninth {
  const old = ninth(level, key);
  const streak = won ? old.streak + 1 : 0;
  const now = { streak, best: Math.max(old.best, streak) };
  save(key, { ...load(key, {}), [level]: now });
  return now;
}

/** 난이도별 30초 더비 최고 기록: 점수가 먼저, 같으면 홈런 수 */
type Rush = { points: number; hr: number };
const rushes = () => load<Partial<Record<Level, Rush>>>("rush", {});
export function keepRush(level: Level, points: number, hr: number): boolean {
  const old = rushes()[level];
  if (!points || (old && (old.points > points || (old.points === points && old.hr >= hr)))) return false;
  save("rush", { ...rushes(), [level]: { points, hr } });
  return true;
}

/** 3D 화면이 꺼져 저절로 다시 연 뒤 이 시간(ms) 안에는 또 열지 않고, 로그인 화면도 건너뛴다 */
export const REVIVE_MS = 15000;

/** 기기마다 앱으로 설치하는 방법 */
const INSTALL = {
  iphone: ["아이폰", "Safari로 이 사이트를 엽니다", "주소창 옆 점 세 개를 누르고 공유를 고릅니다. 공유 버튼이 바로 보이면 그것을 누릅니다", "아래로 내려 '홈 화면에 추가'를 누릅니다", "'웹 앱으로 열기'가 보이면 켜고 추가를 누릅니다"],
  android: ["안드로이드", "Chrome으로 이 사이트를 엽니다", "주소창 오른쪽 점 세 개를 누릅니다", "'홈 화면에 추가'를 누르고 설치를 고릅니다"],
  desktop: ["컴퓨터", "Chrome이나 Edge로 이 사이트를 엽니다", "주소창 오른쪽 끝의 설치 아이콘을 누릅니다", "설치를 누르면 바탕화면이나 앱 목록에서 열 수 있습니다"],
};
type Device = keyof typeof INSTALL;
const DEVICE: Device = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iphone" : /Android/.test(navigator.userAgent) ? "android" : "desktop";
const installed = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** 첫 화면에서 고르는 경기 */
type Pick = Mode | "rush" | "save" | "boss" | "swing";
const MODE: Record<Pick, [string, string]> = {
  derby: ["홈런 더비", "공 10개를 담장 너머로 날립니다"],
  rush: ["30초 더비", "홈런을 칠 때마다 시간 추가"],
  real: ["실전 야구", "9회말 공격에서 역전합니다"],
  save: ["투수 등판", "앞선 9회말, 3아웃까지 막습니다"],
  boss: ["도장깨기", ""],
  swing: ["풀스윙", "폰을 배트처럼 진짜로 휘둘러 5구를 칩니다"],
};

/** 비슷한 경기끼리 묶는다 */
const GROUPS: [string, Pick[]][] = [["홈런 치기", ["derby", "rush", "swing"]], ["9회말 승부", ["real", "save", "boss"]]];

/** 경기에 붙이는 스티커. 추천은 실제로 가장 많이 한 경기(2026-12-25: 실전 야구 1,918판, 홈런 더비 861판), 신규는 갓 나온 경기 */
const STICKER: { [k in Pick]?: "추천" | "신규" } = { real: "추천", swing: "신규" };
const sticker = (k: Pick) => STICKER[k] ? `<em class="hot${STICKER[k] === "신규" ? " fresh" : ""}">${STICKER[k]}</em>` : "";

/** 치는 법: 이름, 설명, 움직이는 그림 */
const WAY: Record<Exclude<Way, "">, { name: string; note: string; steps: [string, string, string]; art: string[] }> = {
  up: { name: "위로 휘두르기", note: "당겼다가 공이 오면 위로 긋습니다", steps: ["아래로 당기고", "공이 오면", "위로 긋기"], art: CUTS.up },
  aim: { name: "조준하고 떼기", note: "배트를 공에 맞추고, 원이 겹칠 때 손을 떼면 칩니다", steps: ["배트를 맞추고", "원이 작아지면", "겹칠 때 떼기"], art: CUTS.aim },
};

/** 업데이트 내용의 버전마다 붙는 그림 */
const COVER: Record<Exclude<Art, "rank">, string> = { load: loadArt, derby: derbyArt, rush: rushArt, bat: derbyArt, boss: bossArt, real: realArt, swing: swingArt, icon: "/icon-192.png" };
const PICS = import.meta.glob<string>("./assets/notes/*.webp", { eager: true, query: "?url", import: "default" });
const KIND: Record<Kind, string> = { 추가: "new", 개선: "up", 수정: "fix" };

interface Actions {
  solo(level: Level, mode: Mode): void;
  /** 시간이 다 될 때까지 친다 */
  rush(level: Level): void;
  /** 도장깨기의 n번째 투수 */
  boss(n: number): void;
  /** 센서를 켜고 폰을 휘둘러 친다. 켜지 못하면 까닭을 준다 */
  swing(): Promise<"ok" | "denied" | "none">;
  /** 컴퓨터 타자를 상대로 던진다 */
  save(level: Level): void;
  ranked(run: string, seed: number, power: boolean): void;
  /** 대결 방을 만든다. key는 비밀번호이고, 없으면 누구나 들어온다 */
  host(mode: Mode, key: string, power: boolean): void;
  join(room: Listed, key: string): void;
  /** 설정이 바뀔 때마다 */
  changed(): void;
  /** 도전과제 보상을 받았다 */
  prize(): void;
  /** 사기 전의 배트를 꽂이에서 살펴볼 때 */
  peek(id: BatId): void;
  /** 유니폼을 입어 보고 세리머니를 미리 볼 때 */
  tryOn(fit: number, cheer: Cheer | ""): void;
  /** 구단 화면 뒤의 선수에게 구단 색을 입힌다. foe가 있으면 상대와 마주 세운다 */
  dye(mine: number, foe?: number | null): void;
  /** 구단 3연전의 타석에 선다 */
  club(b: AtBat, mine: number, foe: number | null): void;
  /** 순위표를 새로 받을 때마다 */
  board(b: api.Board): void;
  /** 화면 뒤로 보일 장면이 바뀔 때마다 */
  look(v: Backdrop, foe: number): void;
}

type Screen = "login" | "home" | "daily" | "far" | "profile" | "quests" | "bat" | "earn" | "rank" | "kings" | "tiers" | "score" | "club" | "install" | "name" | "settings" | "leave" | "way" | "body" | "pick" | "notes" | "news" | "rooms" | "make" | "key" | "closed";

export function createMenu(root: HTMLElement, on: Actions) {
  const box = document.createElement("main");
  box.className = "menu";
  box.hidden = true;
  // 하던 사람에게만 못 본 패치노트를 센다. 처음 온 사람에게는 모든 버전이 새것이다
  const old = load("seen", "") !== "" || load("noticed", false) || load("drilled", false) || load("google", false);
  if (!old) {
    save("seen", VERSION);
    save("merged", true);
    save("level", "easy"); // 처음 온 사람은 홈런 맛부터 본다. 바꾸면 그 뒤로는 고른 대로 간다
  }
  const patches = unseen(load("seen", "")).length;
  const news = () => site().news.filter((n) => n.on && (n.go !== "install" || !installed));
  const readIds = () => load<string[]>("read", load("noticed", false) ? ["install"] : []);
  const read = new Set(readIds()); // 이번에 목록을 열어도, 무엇이 새것인지는 누를 때까지 줄마다 보인다
  const head = (title: string, back = "") => `<header>${back && `<button type="button" class="back" ${back} aria-label="뒤로">${ICON.back}</button>`}<h2>${title}</h2></header>`;
  const ig = instaLink(navigator.userAgent, navigator.maxTouchPoints, installed);
  const insta = (inside: string, more = "") => `<a class="insta" href="${ig.href}"${ig.blank ? ` target="_blank"` : ""} rel="noopener"${more}><i>${ICON.insta}</i><span>${inside}</span></a>`;
  const tile = (k: Pick, art: string) =>
    `<label><input type="radio" name="mode" value="${k}" /><span><img src="${art}" alt="" width="360" height="400" /><b>${MODE[k][0]}</b></span>${sticker(k)}</label>`;
  box.innerHTML = `
    <section data-s="login" hidden><div class="sheet hello">
      <img src="/icon-192.png" alt="" width="72" height="72" />
      <h2>홈런 더비</h2>
      <div class="google"></div>
      <button class="link" data-id="guest">로그인 없이 하기</button>
    </div></section>
    <section data-s="closed" hidden><div class="sheet hello">
      <img src="/icon-192.png" alt="" width="72" height="72" />
      <h2>점검 중</h2>
      <p class="note" data-id="closedText" role="status"></p>
      <button type="button" class="go" data-id="reopen">다시 확인하기</button>
      <button type="button" class="link" data-id="staffIn">개발자 로그인</button>
    </div></section>
    <section data-s="home">
      <h1 class="sr">홈런 더비</h1>
      <div class="hud">
        <button type="button" class="me" data-go="profile" aria-label="내 프로필"><i class="seal" data-id="lv">${seal(0)}</i><em class="due" data-id="due" hidden></em><span><b data-id="whoami"></b><small data-id="mine"></small></span></button>
        <button type="button" class="purse" data-go="bat" data-side="shop" aria-label="내 코인과 상점"><i class="coin"></i><b class="mycoins"></b><em class="event" hidden></em></button>
        <button type="button" class="bell" data-go="news" aria-label="공지">${ICON.bell}<em data-id="unread" hidden></em></button>
        <button type="button" data-go="settings" aria-label="설정">${ICON.settings}</button>
      </div>
      <div class="vers">
      <button type="button" class="ver" data-go="notes"><span>패치노트 <b>${VERSION}</b><em data-id="patches"${patches ? "" : " hidden"}>${patches}</em></span></button>
      <button type="button" class="ver" data-go="daily" data-id="toDaily"><span>출석<em hidden></em></span></button>
      <a class="ver dev" href="/dev/" data-staff hidden><span>개발자 페이지</span></a>
      </div>
      <div class="sheet">
        <div class="lead">
          <h2 data-id="title"></h2><p data-id="about"></p>
          <p class="top" data-id="top"><b></b><small></small></p>
          <button type="button" class="toFar" data-id="toFar" data-go="far" hidden><b></b><small>이번 주 순위</small></button>
          <button type="button" class="link" data-id="wear"></button>
        </div>
        <div class="levels groups" role="radiogroup" aria-label="경기 종류">
          ${GROUPS.map(([name, all], i) => `<label><input type="radio" name="group" value="${i}" /><span>${name}${all.map(sticker).join("")}</span></label>`).join("")}
        </div>
        <div class="modes" role="radiogroup" aria-label="경기 방식">
          ${tile("derby", derbyArt)}${tile("rush", rushArt)}${tile("swing", swingArt)}${tile("real", realArt)}${tile("save", saveArt)}${tile("boss", bossArt)}
        </div>
        <div class="levels" data-id="levels" role="radiogroup" aria-label="난이도">
          ${Object.entries(LEVEL).map(([k, name]) => `<label><input type="radio" name="level" value="${k}" /><span>${name}</span></label>`).join("")}
        </div>
        <div class="levels foes" data-id="foes" role="radiogroup" aria-label="투수">
          ${BOSSES.map((b, i) => `<label><input type="radio" name="foe" value="${i}" aria-label="${b.name}" /><span></span></label>`).join("")}
        </div>
        <div class="levels plays" data-id="plays" role="radiogroup" aria-label="치는 방식">
          <label><input type="radio" name="play" value="five" /><span>5구 치기</span></label>
          <label><input type="radio" name="play" value="combo" /><span>모았다가 한 방</span></label>
        </div>
        <button type="button" class="how" data-id="how"><i data-id="howArt"></i><span><b data-id="howName"></b><small data-id="howNote"></small></span><em data-id="howGo"></em></button>
        <button class="go" data-id="start"></button>
      </div>
    </section>
    <section data-s="body" hidden><div class="sheet">
      ${head(`<span data-id="bodyName"></span>`, `data-go="home"`)}
      <img class="film" data-id="film" width="720" height="256" alt="" />
      <ol class="steps" data-id="bodySteps"></ol>
      <p class="safe">폰을 놓치지 않게 꽉 쥐고, 주변을 먼저 살피세요</p>
      <p class="note" data-id="bodyWhy" role="status"></p>
      <button type="button" class="link" data-id="bodyOut" hidden>브라우저로 열기</button>
      <button type="button" class="go" data-id="bodyGo">센서 켜고 시작하기</button>
    </div></section>
    <section data-s="pick" hidden><div class="sheet">
      ${head(`<span data-id="bodyPick"></span>`, `data-go="home"`)}
      <div class="balls whos" data-id="whos" role="radiogroup" aria-label="때릴 것">
        ${TARGETS.slice(0, PHOTO).map((t, i) => `<label><input type="radio" name="who" value="${i}" /><span><i style="background-image:url(${stressArt});background-position:${(i * 100) / 3}% 0"></i><b>${t.name}</b></span></label>`).join("")}
        <label><input type="radio" name="who" value="${PHOTO}" /><span><i class="mypic">${ICON.camera}</i><b>내 사진</b></span></label>
      </div>
      <div class="balls" data-id="balls" role="radiogroup" aria-label="칠 공">
        <label><input type="radio" name="ball" value="stress" /><span><i class="faces" style="background-image:url(${stressArt})"></i><b>스트레스 공</b><small>부장님, 야근, 월요일, 카드값</small></span></label>
        <label><input type="radio" name="ball" value="plain" /><span><i class="faces" style="background-image:url(${facesArt})"></i><b>야구공</b><small>평소처럼 칩니다</small></span></label>
        <label><input type="radio" name="ball" value="photo" /><span><i class="mypic">${ICON.camera}</i><b>내 사진</b><small>공에 넣습니다</small></span></label>
      </div>
      <p class="picRow" data-id="picRow" hidden><button type="button" class="link" data-id="picNew">사진 바꾸기</button><button type="button" class="link" data-id="picDrop">사진 지우기</button></p>
      <input type="file" accept="image/*" data-id="picFile" hidden />
      <p class="note" data-id="pickWhy" role="status"></p>
      <button type="button" class="go" data-go="home">이걸로 하기</button>
      <button type="button" class="link" data-go="body">치는 방법 보기</button>
    </div></section>
    <section data-s="bat" hidden>
      <div class="hud"><div class="sides" role="group" aria-label="상점과 장비"><button type="button" data-side="shop">상점</button><button type="button" data-side="gear">장비</button></div><button type="button" class="purse" data-go="earn" aria-label="코인 모으기"><i class="coin"></i><b class="mycoins"></b><span class="gain">모으기</span></button></div>
      <div class="sheet">
      <div class="kinds" role="group" aria-label="종류"><button type="button" data-kind="bat">배트</button><button type="button" data-kind="fit">유니폼</button><button type="button" data-kind="cheer">세리머니</button></div>
      <div class="batTop" data-id="batTop">${head(`<span data-id="batName"></span>`)}<p data-id="batNote"></p></div>
      <div class="power" data-id="batPower"></div>
      <dl class="gauges" data-id="gauges"></dl>
      <div class="sift" role="group" aria-label="배트 추려 보기">${[["", "전체"], ["far", "멀리 치기"], ["hit", "잘 맞히기"]].map(([k, t], i) => `<button type="button" data-sift="${k}" aria-pressed="${!i}">${t}</button>`).join("")}</div>
      <div class="bats" data-of="bat" role="radiogroup" aria-label="배트"></div>
      <div class="bats wears" data-of="fit" role="radiogroup" aria-label="유니폼"></div>
      <div class="bats wears" data-of="cheer" role="radiogroup" aria-label="세리머니"></div>
      <p class="soldout" data-id="soldout" hidden></p>
      <p class="using" data-id="using" role="status">${ICON.check}<span>쓰는 중</span></p>
      <button type="button" class="go" data-id="buy"></button>
    </div></section>
    <section data-s="earn" hidden><div class="sheet">
      ${head("코인 모으기", `data-go="bat"`)}
      <ul class="plan pay">
        ${[
          ["하루 첫 경기", PAY.daily], ["한 판 끝까지 치기", PAY.play],
          ["홈런 더비와 30초 더비 홈런 하나", `${PAY.homer.easy}~${PAY.homer.hard}`], ["랭킹전 한 판", PAY.ranked],
          ["실전 야구 승리나 세이브", `${PAY.win.easy}~${PAY.win.hard}`], ["도장깨기 투수 첫 승", PAY.boss], ["대결 승리", PAY.duel], ["능력전 배트별 1등", PAY.king],
        ].map(([t, n]) => `<li>${t}<b><i class="coin"></i>${n}</b></li>`).join("")}
      </ul>
      <p class="note" data-id="eventNote" hidden></p>
      <button type="button" class="link" data-go="quests">도전과제 보상 받기</button>
      <p class="note">어려울수록 더 많이 받습니다. 30초 더비는 한 판에 홈런 10개까지입니다. 코인과 산 물건은 이 폰에만 저장됩니다</p>
      <button type="button" class="go" data-go="home">경기하러 가기</button>
    </div></section>
    <section data-s="rank" hidden><div class="sheet">
      <header>
        <h2 class="boards" role="group" aria-label="랭킹전 종류"><button type="button" data-board="">랭킹전</button><button type="button" data-board="1">능력전</button><button type="button" data-board="far">비거리</button></h2>
        <button type="button" class="link" data-id="toKings" data-go="kings">배트별 1등</button>
        <button type="button" class="link" data-id="toTiers" data-go="tiers">티어 안내</button>
      </header>
      <p class="order" data-id="order"></p>
      <ol class="ranks best" data-id="podium" aria-label="1위부터 3위"></ol>
      <ol class="ranks rest" data-id="ranks" tabindex="0" aria-label="4위부터"></ol>
      <div class="arms" data-id="arms" role="radiogroup" aria-label="들고 나갈 배트"></div>
      <button type="button" class="card" data-id="me" data-go="tiers"></button>
      <p class="note" data-id="msg" role="status"></p>
      <button class="go" data-id="try">랭킹전 시작</button>
      <div class="google" hidden></div>
    </div></section>
    <section data-s="far" hidden><div class="sheet">
      ${head("이번 주 멀리 날리기", `data-go="home"`)}
      <p class="note farNote">가장 멀리 날린 한 번만 셉니다. 월요일마다 새로 시작합니다</p>
      <p class="farMe" data-id="farMe" hidden><span></span><b></b></p>
      <ol class="ranks best" data-id="farBest" aria-label="1위부터 3위"></ol>
      <ol class="ranks rest" data-id="farRest" tabindex="0" aria-label="4위부터"></ol>
      <button type="button" class="go" data-id="farGo">나도 날리기</button>
    </div></section>
    <section data-s="kings" hidden><div class="sheet">
      ${head("배트별 1등", `data-go="rank"`)}
      <p class="note" data-id="kingsNote"></p>
      <ol class="kings" data-id="kings" tabindex="0"></ol>
    </div></section>
    <section data-s="score" hidden><div class="sheet">
      ${head("점수 보는 법", `data-go="tiers"`)}
      <p class="say">홈런은 날아간 거리만큼, 넘어가지 않아도 ${RANKED.far}m를 넘기면 거리의 절반을 받습니다</p>
      <ol class="sample" aria-label="점수 예시">
        ${gains(SAMPLE).map((g, i) => `<li${g.far ? "" : ` class="miss"`}><span>${i + 1}구</span><b>${g.chain ? "홈런" : "뜬공"} ${SAMPLE[i].distance}m</b><em>${g.bonus ? `${g.chain}개 연속 +${g.bonus}` : g.far && !g.chain ? "거리의 절반" : ""}</em><strong>${pt(g.far + g.bonus)}</strong></li>`).join("")}
        <li class="sum"><b>합계</b><strong>${pt(points(SAMPLE))}</strong></li>
      </ol>
      <ul class="facts">
        <li><b>이어 치면 더 받습니다</b>홈런을 연속으로 칠 때마다 ${RANKED.step}점씩 더 붙습니다. 공 하나에 ${RANKED.cap}점까지입니다</li>
        <li><b>점수와 포인트는 다릅니다</b>점수는 한 판의 결과입니다. 포인트는 판마다 오르내리고 순위와 티어를 정합니다</li>
        <li><b>10구째가 홈런이면 계속합니다</b>홈런이 끊길 때까지 공을 더 칩니다</li>
      </ul>
      <p class="record" data-id="record" hidden></p>
      <button type="button" class="go" data-go="rank">순위 보기</button>
    </div></section>
    <section data-s="tiers" hidden><div class="sheet">
      ${head("티어", `data-go="rank"`).replace("</header>", `<button type="button" class="link" data-go="score">점수 보는 법</button></header>`)}
      <div class="mytier" data-id="mytier"></div>
      <p class="say small">한 판에 목표 점수를 넘기면 포인트가 오르고, 못 넘기면 내려갑니다. 300포인트마다 다음 티어로 올라갑니다</p>
      <ol class="tiers" data-id="tiers">
        ${TIERS.map((t, i) => `<li class="t${i}">${badge(i)}<b>${t.name}</b><span>목표 ${t.goal.length > 1 ? `${t.goal[0].toLocaleString("ko")}~${pt(t.goal.at(-1)!)}` : pt(t.goal[0])}</span><em>${t.pay ? `<i class="coin"></i>${t.pay.toLocaleString("ko")}` : ""}</em></li>`).reverse().join("")}
      </ol>
      <p class="note" data-id="season"></p>
    </div></section>
    <section data-s="club" hidden></section>
    <section data-s="rooms" hidden><div class="sheet">
      <header><h2>대결방 <small data-id="roomCount"></small></h2></header>
      <ul class="rooms" data-id="rooms" tabindex="0" aria-label="지금 열린 방"></ul>
      <button type="button" class="go" data-go="make" data-id="makeGo">방 만들기</button>
    </div></section>
    <section data-s="make" hidden><div class="sheet">
      ${head("방 만들기", `data-go="rooms"`)}
      <form data-id="makeForm">
        <div class="modes pair" role="radiogroup" aria-label="대결 방식">
          ${([["derby", derbyArt], ["real", realArt]] as const).map(([k, a], i) => `<label><input type="radio" name="duel" value="${k}"${i ? "" : " checked"} /><span><img src="${a}" alt="" /><b>${MODE[k][0]}</b></span></label>`).join("")}
        </div>
        <p class="note" data-id="duelRule"></p>
        <label class="row" data-id="powerRow"><span>배트 능력 쓰기<small></small></span><input type="checkbox" data-id="powers" checked /></label>
        <label class="row">비밀번호 걸기<input type="checkbox" data-id="locked" /></label>
        <input class="key" data-id="newKey" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="숫자 4자리" aria-label="비밀번호 숫자 4자리" hidden />
        <p class="note bad" data-id="makeMsg" role="alert"></p>
        <button class="go">방 열기</button>
      </form>
    </div></section>
    <section data-s="key" hidden><div class="sheet">
      ${head(`<span data-id="keyRoom"></span>`, `data-go="rooms"`)}
      <form data-id="keyForm">
        <label class="note" for="roomKey">비밀번호를 건 방입니다. 방장에게 숫자 4자리를 물어보세요</label>
        <input class="key" id="roomKey" data-id="roomKey" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="숫자 4자리" />
        <p class="note bad" data-id="keyMsg" role="alert"></p>
        <button class="go">들어가기</button>
      </form>
    </div></section>
    <section data-s="name" hidden><div class="sheet">
      ${head("닉네임", `data-id="nameBack"`)}
      <form>
        <label class="note" for="nick">한글, 영문, 숫자 2~8자. 순위표와 전광판에 보이고, 한 번 정하면 바꿀 수 없습니다</label>
        <input id="nick" maxlength="8" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" />
        <p class="note bad" data-id="nameMsg" role="alert"></p>
        <button class="go">이 닉네임 쓰기</button>
      </form>
      <div class="google" hidden></div>
    </div></section>
    <section data-s="settings" hidden><div class="sheet">
      ${head("설정", `data-go="home"`)}
      <label class="row">소리 크기<input type="range" min="0" max="1" step="0.05" data-k="volume" /></label>
      <label class="row">조준 감도<input type="range" min="0.5" max="2" step="0.05" data-k="aim" /></label>
      <label class="row">해설 자막<input type="checkbox" data-k="cast" /></label>
      <label class="row">진동<input type="checkbox" data-k="vibrate" /></label>
      <label class="row">화면 흔들림 세기<input type="range" min="0" max="1" step="0.05" data-k="shake" /></label>
      <label class="row">흔들림과 번쩍임 끄기<input type="checkbox" data-k="calm" /></label>
      <label class="row" data-id="openRow"><span>프로필 공개<small data-id="openMsg" role="status">순위표에서 내 이름을 누르면 보입니다</small></span><input type="checkbox" data-id="open" /></label>
      <div class="row">닉네임<button class="link" data-go="name" data-id="who"></button></div>
      <div class="row"${installed ? " hidden" : ""}>주소창 없이 앱으로 열기<button type="button" class="link" data-go="install">방법 보기</button></div>
      <div class="row" data-staff hidden>개발자 페이지<a class="link" href="/dev/" aria-label="개발자 페이지 열기">열기</a></div>
      <div class="row">버전 ${VERSION}<button type="button" class="link" data-go="notes">패치노트</button></div>
      <div class="google" hidden></div>
      <button class="link quit" data-go="leave" data-id="quit">계정 탈퇴</button>
    </div></section>
    <section data-s="profile" hidden><div class="sheet">
      ${head("프로필", `data-go="home" data-id="profileBack"`)}
      <div class="idcard"><i class="seal big" data-id="pSeal">${seal(0)}</i><h3 data-id="pName"></h3><p class="note" data-id="pXp"></p><button type="button" class="link" data-id="reface" aria-expanded="false">그림 바꾸기</button><button type="button" class="link" data-id="toQuests" data-go="quests">도전과제<em hidden></em></button></div>
      <div class="faces" role="radiogroup" aria-label="프로필 그림" data-id="faces" hidden>${FACES.map((name, i) => `<label><input type="radio" name="face" value="${i}" aria-label="${name}" />${face(i)}${i < FREE_FACES ? "" : ICON.lock}</label>`).join("")}</div>
      <p class="note" data-id="faceMsg" role="status"></p>
      <dl class="stats" data-id="stats"></dl>
      <button type="button" class="card" data-id="pTier" data-go="tiers"></button>
      <p class="note" data-id="pNote" role="status"></p>
      <div class="google" hidden></div>
    </div></section>
    <section data-s="daily" hidden><div class="attend">
      <img class="cheerer" src="${loadArt}" alt="" width="1000" height="1000" />
      <h2>출석 선물</h2>
      <button type="button" class="shut" data-go="home" aria-label="닫기">${ICON.close}</button>
      <div class="panel">
        <div class="pages" role="group" aria-label="보상 종류"><button type="button" data-page="stamp">출석</button><button type="button" data-page="task">오늘의 도전<em hidden></em></button></div>
        <div class="page" data-id="pageStamp">
          <p data-id="dNote" role="status"></p>
          <ol class="stamps" data-id="stamps"></ol>
          <div class="runs" data-id="runs"></div>
          <button type="button" class="go" data-id="stampGo"></button>
        </div>
        <div class="page" data-id="pageTask" hidden>
          <p>셋 다 하면 ${ALL_PAY}코인을 더 받습니다</p>
          <ul class="tasks" data-id="tasks"></ul>
        </div>
      </div>
      <p class="small">도장과 코인은 이 폰에만 저장됩니다</p>
    </div>
    <div class="reward" data-id="reward" role="alertdialog" aria-labelledby="rewardName" hidden><div>
      <h3 data-id="rewardHead"></h3>
      <div class="loot" data-id="loot"></div>
      <b id="rewardName" data-id="rewardName"></b>
      <button type="button" class="go" data-id="rewardOk">확인</button>
    </div></div></section>
    <section data-s="quests" hidden><div class="sheet">
      ${head("도전과제", `data-go="profile"`)}
      <div class="qtop"><b data-id="qSum"></b><p class="note" data-id="qNote" role="status"></p><i class="meter" data-id="qBar"></i></div>
      <div class="quests" data-id="quests" tabindex="0" role="region" aria-label="도전과제 목록"></div>
    </div></section>
    <section data-s="news" hidden><div class="sheet">
      ${head("공지", `data-go="home"`)}
      <ul class="rooms news" data-id="news" tabindex="0" aria-label="공지 목록">
      </ul>
    </div></section>
    <section data-s="notes" hidden><div class="sheet">
      ${head("패치노트", `data-go="settings" data-id="notesBack"`)}
      <ol class="notes" tabindex="0" aria-label="지금까지의 패치노트">
        ${NOTES.map((n, i) => `<li>
          <div class="cover ${n.art}">${n.art === "rank" ? `<i class="t${TIERS.length - 1}">${badge(TIERS.length - 1)}</i>` : `<img src="${COVER[n.art]}" alt="" loading="lazy" />`}
            <p><b>${n.v}</b>${i ? "" : "<em>지금 버전</em>"}</p><h3>${n.title}</h3><time>${n.date}</time></div>
          <ul>${n.items.map(([k, t, pic]) => `<li><b class="${KIND[k]}">${k}</b><span>${t}</span>${pic ? `<img src="${PICS[`./assets/notes/${pic}.webp`]}" alt="" width="720" height="405" loading="lazy" decoding="async" />` : ""}</li>`).join("")}</ul>${i ? "" : insta("<b>업데이트 소식은 인스타에서</b><small></small>")}</li>`).join("")}
      </ol>
    </div></section>
    <section data-s="way" hidden><div class="sheet">
      ${head("치는 법을 고르세요", `data-go="home"`)}
      <div class="ways">${Object.entries(WAY).map(([k, w]) => `<button type="button" class="way" data-way="${k}"><b>${w.name}</b>${w.steps.map((t, i) => `<span>${w.art[i]}<em>${i + 1}</em><small>${t}</small></span>`).join("")}</button>`).join("")}</div>
      <p class="note later">첫 화면에서 다시 바꿀 수 있습니다</p>
    </div></section>
    <section data-s="install" hidden><div class="sheet">
      ${head("앱으로 설치하기", `data-go="home" data-id="installBack"`)}
      ${inApp ? `<p class="soon">카카오톡이나 인스타그램 안에서는 설치할 수 없습니다. 먼저 Safari나 Chrome으로 여세요</p>` : ""}
      <div class="levels" role="radiogroup" aria-label="기기">
        ${Object.entries(INSTALL).map(([k, [name]]) => `<label><input type="radio" name="device" value="${k}"${k === DEVICE ? " checked" : ""} /><span>${name}</span></label>`).join("")}
      </div>
      <ol class="steps" data-id="steps"></ol>
      <p class="note" data-id="stepsNote">앱에서는 로그인을 한 번 더 해야 하고, 혼자 하기 기록은 새로 시작합니다</p>
      <button type="button" class="go" data-id="installNow" hidden>지금 설치하기</button>
    </div></section>
    <section data-s="leave" hidden><div class="sheet">
      ${head("계정 탈퇴", `data-go="settings"`)}
      <p class="soon"><span data-id="leaver"></span> 닉네임과 랭킹전 기록을 모두 지웁니다</p>
      <p class="note">지우면 되돌릴 수 없습니다. 이 닉네임은 다른 사람이 쓸 수 있게 됩니다. 혼자 하기 기록은 이 폰에 그대로 남습니다</p>
      <p class="note bad" data-id="leaveMsg" role="alert"></p>
      <button class="go" data-id="leave">탈퇴하고 모두 지우기</button>
    </div></section>
    <nav class="tabs" aria-label="메뉴">
      <button type="button" data-go="home">${TAB.home}<span>홈</span></button>
      <button type="button" data-go="rank">${TAB.rank}<span>랭킹전</span></button>
      <button type="button" data-go="club">${TAB.club}<span>구단</span><em class="many" data-id="clubMany" hidden></em></button>
      <button type="button" data-go="bat">${TAB.bat}<span>상점</span></button>
      <button type="button" data-go="rooms">${TAB.duel}<span>대결</span></button>
    </nav>
    <dialog class="notice" data-id="notice" aria-labelledby="noticeName"><div>
      <b class="tag">공지</b>
      <h3 id="noticeName">이제 순위는 티어 순서입니다</h3>
      <p>티어 포인트가 높은 사람이 위에 섭니다. 내 티어와 포인트는 그대로입니다</p>
      <div class="card" data-id="mergedMe"></div>
      <button type="button" class="go" data-id="noticeGo">순위 보기</button>
      <button type="button" class="link quit" data-id="noticeShut">닫기</button>
    </div></dialog>
    <dialog class="notice" data-id="picBox" aria-labelledby="picName"><div>
      <h3 id="picName">공에 넣을 자리</h3>
      <p>사진을 밀어서 맞추세요. 사진은 이 폰에만 저장됩니다</p>
      <canvas class="picBall" data-id="picBall" width="560" height="560"></canvas>
      <label class="picZoom"><span>크기</span><input type="range" min="1" max="5" step="0.01" data-id="picZoom" /></label>
      <button type="button" class="go" data-id="picOk">이 사진 쓰기</button>
      <button type="button" class="link quit" data-id="picShut">취소</button>
    </div></dialog>`;
  root.append(box);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => box.querySelector<T>(`[data-id="${id}"]`)!;
  const nick = box.querySelector<HTMLInputElement>("#nick")!;
  let latest: api.Board | null = null;
  let abled: api.Board | null = null; // 능력 랭킹전의 순위표
  // 보고 있는 순위표. 랭킹전은 이번 시즌의 티어 순서, 능력전(1)은 이번 주에 가장 잘 친 한 판, 비거리(far)는 이번 주 랭킹전에서 가장 멀리 보낸 공의 순서다
  let view = ["1", "far"].find((v) => v === load<string>("board", "")) ?? "";
  let power = view === "1";
  const shown = () => (power ? abled : latest);
  const saved = load<Pick>("mode", "derby");
  let mode: Pick = new URLSearchParams(location.search).get("play") === "swing" ? "swing" : saved && Object.hasOwn(MODE, saved) ? saved : "derby";
  let foe = 0; // 고른 투수
  let beaten = -1; // 지금까지 이긴 수
  let level: Level = load<string>("level", "normal") in LEVEL ? load<Level>("level", "normal") : "normal";
  let back: Screen = "home"; // 닉네임 화면에서 돌아갈 곳
  let guest = Date.now() - load("revived", 0) < REVIVE_MS; // 이번에는 로그인 없이 하기로 했는가
  let pending = ""; // 닉네임을 정하면 이을 구글 증표

  /** 로그인 칸: 이어져 있으면 로그아웃, 앱 안의 브라우저면 나가는 법, 아니면 구글 버튼 */
  function account(s: Screen, msg = "") {
    const el = box.querySelector<HTMLElement>(`[data-s="${s}"] .google`);
    if (!el) return;
    el.hidden = !GOOGLE_CLIENT || (s === "name" && (!!pending || load("google", false)));
    if (el.hidden) return;
    const on = load("google", false);
    if (((s === "rank" || s === "profile") && on) || (s === "profile" && peeked)) return void (el.hidden = true); // 로그인했으면 도전 버튼이나 기록이 대신 보인다
    const note = (text: string) => Object.assign(document.createElement("p"), { className: "note", textContent: text });
    const link = (text: string, act: (b: HTMLButtonElement) => void) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: text });
      b.addEventListener("click", () => act(b));
      return b;
    };
    const say = note(msg);
    say.setAttribute("role", "status");
    if (on) {
      const row = Object.assign(document.createElement("div"), { className: "row", textContent: "구글 계정에 연결됨" });
      row.append(link("로그아웃", () => {
        api.logout();
        show("settings");
        void refresh();
      }));
      return el.replaceChildren(row, say);
    }
    if (inApp) {
      return el.replaceChildren(
        ...(outside() ? [Object.assign(document.createElement("button"), { type: "button", className: "go", textContent: "브라우저로 열기", onclick: () => void (location.href = outside()) })] : []),
        note(`구글이 이 앱 안에서는 로그인을 막습니다. ${/Instagram/i.test(navigator.userAgent) ? "버튼이 안 되면 오른쪽 위 점 세 개를 눌러 외부 브라우저로 여세요" : "Safari나 Chrome에서 열면 로그인할 수 있습니다"}`),
        link("주소 복사", (b) => void navigator.clipboard.writeText(location.origin).then(() => (b.textContent = "복사했습니다"), () => (b.textContent = location.host))),
      );
    }
    const slot = document.createElement("div");
    el.replaceChildren(slot, ...(s === "rank" ? [] : [note("다른 폰에서도 내 닉네임과 랭킹 기록을 이어 씁니다. 이메일과 이름은 저장하지 않습니다")]), say);
    googleButton(slot, (c) => void login(c, s, say), () => s === "login" && slot.isConnected && slot.offsetParent !== null).catch(() => (say.textContent = "구글 로그인을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요"));
  }
  /** 점검 중에 로그인했으면 개발자 계정인지 서버에 묻는다. 아니면 점검 화면으로 돌아간다 */
  async function recheck() {
    if (!site().closed.on) return;
    entry = false;
    await sync(true);
  }
  async function login(credential: string, s: Screen, say: HTMLElement) {
    say.textContent = "로그인하는 중";
    try {
      const r = await api.google(credential);
      void refresh();
      void study();
      if (!r) {
        pending = credential;
        if (s !== "name") back = s === "login" ? "home" : s;
        show("name");
        $("nameMsg").classList.remove("bad");
        return void ($("nameMsg").textContent = "이 구글 계정으로 쓸 닉네임을 정해 주세요");
      }
      guest = false;
      club.reset();
      await recheck();
      const to = s === "name" ? back : s === "login" ? "home" : s;
      show(to);
      const text = r.merged ? `${r.name} 닉네임으로 이 폰의 기록을 합쳤습니다` : `${r.name} 닉네임으로 로그인했습니다`;
      account(to, text);
      if (to === "rank") $("msg").textContent = text;
    } catch (e) {
      say.textContent = (e as Error).message;
    }
  }

  // 방 목록은 보는 동안에만 서버와 이어 둔다
  let unwatch: (() => void) | null = null;
  const watch = (on: boolean) => {
    if (on === !!unwatch) return;
    unwatch?.();
    unwatch = null;
    if (!on) return;
    listRooms();
    unwatch = watchRooms(listRooms);
  };
  let wanted: Listed | null = null; // 비밀번호를 물어보는 방
  /** 열린 방을 늘어놓는다. 아직 받지 못했으면 undefined, 연결하지 못했으면 null */
  function listRooms(rooms?: Listed[] | null) {
    if (off("duel")) {
      $("roomCount").textContent = "";
      return $("rooms").replaceChildren(none("대결방은 지금 쉬고 있습니다"));
    }
    $("roomCount").textContent = rooms?.length ? `${rooms.length}개` : "";
    const line = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
    if (!rooms?.length) {
      const li = none(rooms ? "지금 열린 방이 없습니다" : rooms !== null ? "방을 찾는 중입니다" : navigator.onLine ? "방을 찾는 데 오래 걸리고 있습니다" : "인터넷이 끊겨 있습니다");
      if (rooms) li.append(line("small", "방을 만들어 두면 다른 사람에게 보입니다"));
      if (rooms === null) {
        li.append(line("small", "이어지면 방이 저절로 나타납니다"));
        // 예전 버전을 켜 둔 창이면 새로 열어야만 이어진다
        const again = Object.assign(line("button", "새로고침"), { type: "button", className: "link" });
        again.addEventListener("click", () => location.reload());
        if (navigator.onLine) li.append(again);
      }
      return $("rooms").replaceChildren(li);
    }
    $("rooms").replaceChildren(...rooms.map((r) => {
      const li = document.createElement("li");
      const b = Object.assign(document.createElement("button"), { type: "button", disabled: r.busy });
      const text = document.createElement("span");
      text.append(line("b", `${r.name}님의 방`), line("small", MODE[r.mode][0]));
      if (r.power) text.lastElementChild!.append(Object.assign(line("i", "능력전"), { className: "able" }));
      const state = line("em", r.busy ? "경기 중" : "들어가기");
      state.append(line("small", r.busy ? "2/2" : "1/2"));
      b.append(Object.assign(document.createElement("img"), { src: r.mode === "real" ? realArt : derbyArt, alt: "" }), text, ...(r.lock ? [art(ICON.lock, "lock")] : []), state);
      if (r.lock) b.setAttribute("aria-label", `${r.name}님의 방, ${r.power ? "능력전" : MODE[r.mode][0]}, 비밀번호 있음`);
      b.addEventListener("click", () => {
        if (!r.lock) return play(() => on.join(r, ""));
        wanted = r;
        show("key");
      });
      li.append(b);
      return li;
    }));
  }
  /** 메뉴를 닫고 대결로 간다. 치는 법을 아직 안 골랐으면 먼저 묻는다 */
  const play = (go: () => void) => off("duel") ? show("rooms") : choosing(() => {
    watch(false);
    box.hidden = true;
    go();
  });

  /** 개발자 페이지에서 쉬게 한 경기인가 */
  const off = (d: Door) => site().off.includes(d);
  const door = (m: Pick) => m !== "derby" && Object.hasOwn(DOORS, m) && off(m as Door);
  const day = new Intl.DateTimeFormat("ko", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  const bell = () => {
    const saved = readIds(), n = news().filter((n) => !saved.includes(n.id)).length;
    $("unread").hidden = !n;
    $("unread").textContent = String(n);
    $("unread").parentElement!.ariaLabel = n ? `공지, 새 공지 ${n}개` : "공지";
  };
  /** 순위가 바뀐 것을 첫 화면 위에 작은 창으로 한 번 알린다. 전의 순위에 있던 사람에게만 뜻이 있어, 순위가 없던 사람에게는 띄우지 않는다 */
  function tell() {
    const pop = $("notice") as HTMLDialogElement;
    if (!latest || load("merged", false) || !load("google", false)) return;
    if (!latest.seat) return save("merged", true);
    if (box.hidden || box.querySelector<HTMLElement>('[data-s="home"]')!.hidden || !pop.showModal) return;
    save("merged", true);
    pop.showModal();
  }
  // 창 바깥을 눌러도 닫힌다. 단추가 아닌 곳은 폰에서 click이 오지 않아 손을 뗀 때를 본다
  $("notice").addEventListener("pointerup", (e) => { if (e.target === $("notice")) ($("notice") as HTMLDialogElement).close(); });
  $("notice").addEventListener("click", (e) => {
    const to = (e.target as HTMLElement).closest("button")?.dataset.id;
    if (!to) return;
    ($("notice") as HTMLDialogElement).close();
    if (to !== "noticeGo") return;
    view = "";
    power = false;
    save("board", view);
    show("rank");
  });
  /** 공지는 개발자 페이지에서 적은 글이라 글자로만 넣는다 */
  function drawNews() {
    const list = news();
    $("news").replaceChildren(...(list.length ? list.map((n) => {
      const li = document.createElement("li");
      li.innerHTML = n.go === "insta" ? insta("<b></b><small></small>") : `<${n.go ? `button type="button"` : "div"}><img src="${COVER[n.art]}" alt="" /><span><b></b><small></small></span></${n.go ? "button" : "div"}>`;
      li.querySelector("b")!.textContent = n.title;
      li.querySelector("small")!.textContent = n.text;
      const b = li.firstElementChild as HTMLElement;
      b.classList.toggle("new", !read.has(n.id));
      if (n.go && n.go !== "insta") b.dataset.go = n.go;
      b.addEventListener("click", () => {
        read.add(n.id);
        b.classList.remove("new");
        if (n.go === "insta" && ig.app) orWeb(b as HTMLAnchorElement);
        else if (n.go && n.go !== "insta") follow(b);
      });
      return li;
    }) : [none("지금은 공지가 없습니다")]));
    if (!canGive) return;
    const li = document.createElement("li");
    li.innerHTML = `<button type="button" class="tip">${ICON.cup}${GIVE_TEXT}</button>`;
    li.firstElementChild!.addEventListener("click", openGive);
    $("news").append(li);
  }
  /** 운영 값을 다시 받아 화면에 맞춘다. 점검이 시작되거나 끝나면 그 화면으로 바꾼다 */
  async function sync(force = false) {
    if (!(await freshSite(force))) return;
    $("guest").textContent = closed() ? "돌아가기" : "로그인 없이 하기";
    drawNews();
    bell();
    draw();
    home();
    purse();
    if (box.hidden) return;
    const shown = box.querySelector<HTMLElement>("[data-s]:not([hidden])")?.dataset.s as Screen;
    if (closed() ? shown !== "closed" && !(entry && (shown === "login" || shown === "name")) : shown === "closed" || shown === "rooms") show(shown === "closed" ? "home" : shown);
  }
  setInterval(() => { if (site().closed.on && !box.hidden && !document.hidden) void sync(true); }, 30_000);
  $("reopen").addEventListener("click", async () => {
    $<HTMLButtonElement>("reopen").disabled = true;
    await sync(true);
    $<HTMLButtonElement>("reopen").disabled = false;
  });

  /** 개발자로 로그인하려 한다. 점검 중에도 로그인 화면까지는 열어 준다 */
  let entry = new URLSearchParams(location.search).has("login");
  function show(s: Screen) {
    if (closed() && entry) {
      if (s !== "name") s = "login";
    } else if (closed()) {
      const { text, until } = site().closed;
      $("closedText").textContent = `${text || "더 좋은 경기를 준비하고 있습니다"}${until ? `. ${day.format(new Date(until))}쯤 다시 엽니다` : ""}`;
      s = "closed";
    } else if (s === "closed") s = "home";
    if (s === "home") void sync();
    // 구단 초대 링크로 들어왔으면 로그인 화면을 지난 뒤 그 구단부터 보인다
    if (s === "home" && load("clubInvite", "") && (guest || !GOOGLE_CLIENT || load("google", false))) s = "club";
    if ((s === "make" || s === "key") && off("duel")) s = "rooms";
    // 로그인하지 않았으면 들어올 때마다 로그인 화면부터 보인다
    if (s === "home" && GOOGLE_CLIENT && !load("google", false) && !guest) s = "login";
    if (s === "home" && (guest || load("google", false))) trackEntry(load("google", false) && !guest ? "google" : "guest");
    if (s === "home" && greet()) s = "daily";
    for (const el of box.querySelectorAll<HTMLElement>("[data-s]")) el.hidden = el.dataset.s !== s;
    box.hidden = false;
    // 탭은 오가는 화면에서만 보인다. 설정처럼 들어갔다 나오는 화면은 뒤로 버튼을 쓴다
    const tab = s === "tiers" || s === "score" ? "rank" : s;
    box.querySelector<HTMLElement>(".tabs")!.hidden = !["home", "rank", "club", "bat", "rooms"].includes(tab);
    for (const b of box.querySelectorAll<HTMLElement>(".tabs [data-go]")) b.ariaCurrent = b.dataset.go === tab ? "page" : null;
    if (s === "home" || s === "settings") home();
    if (s === "settings") drawOpen();
    if (s === "body") drawBody();
    if (s === "pick") drawPick();
    if (s === "far") void drawFar();
    if (s === "profile") {
      if (peeked) $("profileBack").dataset.go = visitedFrom;
      else $("profileBack").dataset.go = "home";
      drawProfile();
      if (!peeked) void study();
    }
    if (s === "quests") drawQuests();
    if (s === "daily") {
      page = !stamps().open && tasks().some((t) => t.ready) ? "task" : "stamp";
      $("reward").hidden = true;
      drawDaily();
    }
    if (s === "news") {
      // 목록을 열면 종의 숫자는 지우고, 무엇이 새것인지는 누를 때까지 줄마다 보인다
      drawNews();
      save("read", [...new Set([...news().map((n) => n.id), ...readIds()])].slice(0, 60));
    }
    bell();
    tell();
    if (s === "rooms") {
      $<HTMLButtonElement>("makeGo").disabled = off("duel");
      if (off("duel")) listRooms();
    }
    watch((s === "rooms" || s === "make" || s === "key") && !off("duel"));
    if (s === "make") $("makeMsg").textContent = "";
    if (s === "key") {
      $("keyRoom").textContent = `${wanted!.name}님의 방`;
      $("keyMsg").textContent = $<HTMLInputElement>("roomKey").value = "";
      $("roomKey").focus({ preventScroll: true });
    }
    if (s === "way") for (const b of box.querySelectorAll<HTMLElement>("[data-way]")) b.ariaCurrent = String(b.dataset.way === settings.way);
    if (s === "rank") on.look(s, -1);
    else if (s === "bat") { /* 고른 종류에 맞는 장면을 stock이 띄운다 */ }
    else if (s === "tiers" || s === "score" || s === "kings") on.look("rank", -1);
    else if (s !== "club") look();
    club.show(s === "club");
    if (s === "home") club.peek();
    purse();
    if (s === "bat") {
      fresh.clear();
      stock();
    }
    if (s !== "login") closePrompt();
    if (s !== "name") pending = "";
    account(s);
    if (s === "rank") {
      $("msg").textContent = "";
      draw();
      void refresh(power);
    }
    if (s === "leave") {
      $("leaver").textContent = load("name", "");
      $("leaveMsg").textContent = "";
    }
    if (s === "name") {
      nick.value = load("name", "");
      $("nameMsg").textContent = "";
      $("nameMsg").classList.add("bad");
      nick.focus({ preventScroll: true });
    }
  }

  const purse = () => {
    box.querySelectorAll(".mycoins").forEach((b) => (b.textContent = coins().toLocaleString("ko")));
    const times = coinTimes(site()), { until } = site().coin;
    const tag = box.querySelector<HTMLElement>(".event")!;
    tag.hidden = $("eventNote").hidden = times === 1;
    tag.textContent = `${times}배`;
    $("eventNote").textContent = `지금은 경기 코인을 ${times}배로 받습니다${until ? `. ${day.format(new Date(until))}까지` : ""}`;
  };

  const spec = (k: BatKind) => {
    const s = swingWith(CONFIG.swing, k);
    return { exit: s.restitution * 119 + (1 + s.restitution) * s.batKmh, speed: s.batKmh, ease: s.whiffMs }; // 130km/h 직구를 한가운데 맞혔을 때의 타구 속도
  };
  const GOAL = { far: "멀리 치기", hit: "잘 맞히기", coin: "코인 벌기" };
  /** 고른 배트의 이름과 성능. 막대는 다섯 종류 가운데 어디쯤인지를 보인다 */
  function batCard(id: BatId) {
    const k = kindOf(id);
    $("batName").textContent = batName(id);
    $("batNote").textContent = GOAL[POWERS[id].goal];
    $("batPower").style.setProperty("--tint", tintOf(id));
    $("batPower").innerHTML = `${emblem(id)}<div><b>${POWERS[id].name}<small>더비, 능력전, 능력 대결방</small></b><p>${POWERS[id].about}</p></div>`;
    on.peek(id);
    const all = (Object.keys(BAT) as BatKind[]).map(spec);
    const bar = (name: string, key: keyof ReturnType<typeof spec>, text: string) => {
      const v = all.map((s) => s[key]);
      const [lo, hi] = [Math.min(...v), Math.max(...v)];
      return `<div><dt>${name}</dt><dd><i style="--v:${(0.25 + (0.75 * (spec(k)[key] - lo)) / (hi - lo)).toFixed(2)}"></i></dd><dd>${text}</dd></div>`;
    };
    const s = spec(k);
    $("gauges").innerHTML = bar("타구 힘", "exit", `${s.exit.toFixed(0)}km/h`) + bar("스윙 속도", "speed", `${s.speed.toFixed(0)}km/h`)
      + bar("맞히기", "ease", s.ease > 80 ? "쉬움" : s.ease < 70 ? "어려움" : "보통");
  }
  // ---- 상점과 장비. 상점에는 아직 없는 것만, 장비에는 가진 것만 놓인다 ----
  type Aisle = "bat" | "fit" | "cheer";
  /** 종류마다 다른 것. 값은 모두 글자다 (유니폼은 번호) */
  const goods: Record<Aisle, { ids: string[]; name(v: string): string; img(v: string): string; owns(v: string): boolean; now(): string; use(v: string): void; price(v: string): number; buy(v: string): boolean; gift(v: string): [string, string]; card(v: string): void }> = {
    bat: {
      ids: BAT_IDS, name: (v) => batName(v as BatId).replace(/ 배트| 방망이/, ""), img: (v) => thumb(v as BatId), owns: (v) => owns(v as BatId), now: skin, use: (v) => save("bat", v),
      price: (v) => (inShop(v) ? SHOP[v].price : 0), buy: (v) => inShop(v) && buy(v), gift(v) {
        const s = STREAKS.find((s) => s.bat === v);
        return s ? ["연속 출석으로 받기", `${s.days}일 이어서 출석, 지금 ${streak()}일`] : ["도전과제로 받기", QUESTS.find((q) => q.bat === v)?.text ?? ""];
      },
      card: (v) => batCard(v as BatId),
    },
    fit: {
      ids: [PLAIN, ...FIT_IDS.filter((n) => n >= 0 && !wonFit(n)), ...FIT_IDS.filter(wonFit)].map(String), name: (v) => fitName(+v).replace(" 유니폼", ""), img: (v) => fitThumb(+v), owns: (v) => ownsFit(+v), now: () => String(fit()), use: (v) => save("uniform", +v),
      price: (v) => FITS[+v]?.price ?? 0, buy: (v) => buyFit(+v), gift: (v) => ["도장깨기에서 받기", `${fitName(+v)}를 이기면 얻습니다`],
      card(v) {
        $("batName").textContent = fitName(+v);
        $("batNote").textContent = +v === PLAIN ? "처음부터 있는 옷" : wonFit(+v) ? "도장깨기 유니폼" : "헬멧과 장갑까지 한 벌";
        on.tryOn(+v, "");
      },
    },
    cheer: {
      ids: CHEER_IDS, name: (v) => (v ? cheerName(v as Cheer).replace(" 가리키기", "") : "없음"), img: (v) => cheerThumb(v as Cheer), owns: (v) => ownsCheer(v as Cheer), now: cheer, use: (v) => save("cheer", v),
      price: (v) => (v ? CHEERS[v as Cheer].price : 0), buy: (v) => buyCheer(v as Cheer), gift: () => ["", ""],
      card(v) {
        $("batName").textContent = cheerName(v as Cheer);
        $("batNote").textContent = v ? CHEERS[v as Cheer].about : "홈런 뒤에 바로 다음 공으로 넘어갑니다";
        on.tryOn(fit(), v as Cheer);
      },
    },
  };
  let side: "shop" | "gear" = "shop";
  let aisle: Aisle = "bat";
  let want = ""; // 배트를 고르는 까닭
  const fresh = new Set<string>(); // 방금 산 것. 화면을 나갈 때까지는 상점에 남아 산 것을 보인다
  const stalls = (k: Aisle) => [...box.querySelectorAll<HTMLInputElement>(`[data-of=${k}] input`)];
  const chosen = () => stalls(aisle).find((i) => i.checked && !i.parentElement!.hidden);

  /** 고른 것의 이름과 그림, 그리고 아래 단추 */
  function pick(i: HTMLInputElement | undefined) {
    const g = goods[aisle], v = i?.value ?? "";
    if (i) {
      i.checked = true;
      g.card(v);
    }
    const mine = !i || g.owns(v), price = g.price(v), short = price - coins();
    for (const id of ["batTop", ...(aisle === "bat" ? ["batPower", "gauges"] : [])]) $(id).hidden = !i;
    $("using").hidden = !i || !mine;
    $("buy").hidden = mine;
    $<HTMLButtonElement>("buy").disabled = !mine && price > 0 && short > 0;
    $("buy").style.setProperty("--have", price ? `${Math.min(1, coins() / price) * 100}%` : "100%");
    if (!mine) {
      const [t, sub] = g.gift(v);
      $("buy").innerHTML = !price ? `<span>${t}</span><small>${sub}</small>`
        : short > 0 ? `<span><i class="coin"></i>${short.toLocaleString("ko")} 부족</span><small>보통 난이도 홈런 ${Math.ceil(short / PAY.homer.normal)}개</small>`
        : `<i class="coin"></i>${price.toLocaleString("ko")}코인으로 사기`;
    }
    for (const c of stalls(aisle)) {
      const s = c.nextElementSibling!.querySelector("small")!, p = g.price(c.value), own = g.owns(c.value);
      s.className = own ? (c.value === g.now() ? "now" : "") : p && coins() >= p ? "can" : "far";
      s.innerHTML = own ? (c.value === g.now() ? "쓰는 중" : "보유") : p ? `<i class="coin"></i>${p.toLocaleString("ko")}` : aisle !== "bat" ? "도장깨기" : STREAKS.some((s) => s.bat === c.value) ? "연속 출석" : "도전과제";
    }
  }
  /** 고른 칸(상점, 장비)과 종류에 맞는 것만 늘어놓는다 */
  function stock() {
    const g = goods[aisle], sec = box.querySelector<HTMLElement>("[data-s=bat]")!;
    sec.dataset.aisle = aisle;
    sec.dataset.at = side;
    for (const b of sec.querySelectorAll<HTMLElement>("[data-side]")) b.ariaPressed = String(b.dataset.side === side);
    for (const b of sec.querySelectorAll<HTMLElement>("[data-kind]")) b.ariaPressed = String(b.dataset.kind === aisle);
    for (const b of sec.querySelectorAll<HTMLElement>("[data-sift]")) b.ariaPressed = String(b.dataset.sift === want);
    for (const el of sec.querySelectorAll<HTMLElement>("[data-of]")) el.hidden = el.dataset.of !== aisle;
    for (const id of ["batPower", "gauges"]) $(id).hidden = aisle !== "bat";
    box.querySelector<HTMLElement>(".sift")!.hidden = aisle !== "bat" || side !== "shop";
    for (const i of stalls(aisle)) {
      const own = g.owns(i.value);
      i.parentElement!.hidden = side === "gear" ? !own : (own && !fresh.has(aisle + i.value)) || (aisle === "bat" && !!want && POWERS[i.value as BatId].goal !== want);
    }
    const here = stalls(aisle).filter((i) => !i.parentElement!.hidden);
    $("soldout").hidden = here.length > 0;
    $("soldout").textContent = want && aisle === "bat" ? "이 배트는 다 모았습니다" : "다 모았습니다. 장비에서 골라 쓰세요";
    const first = side === "gear" ? here.find((i) => i.value === g.now()) : here[0];
    pick(first); // 판의 높이가 정해져야 장면이 그 위에 맞게 선다
    on.look(aisle === "bat" ? "bat" : "fit", -1);
    if (first) g.card(first.value);
    first?.parentElement!.scrollIntoView({ block: "nearest" });
  }
  for (const k of Object.keys(goods) as Aisle[]) for (const v of goods[k].ids) {
    const g = goods[k];
    const label = document.createElement("label");
    const i = Object.assign(document.createElement("input"), { type: "radio", name: k, value: v });
    i.addEventListener("change", () => {
      if (side === "gear" || fresh.has(k + v)) g.use(v); // 상점에서는 눌러도 살펴보기만 한다
      on.changed();
      pick(i);
      label.scrollIntoView({ block: "nearest" });
    });
    label.append(i);
    label.insertAdjacentHTML("beforeend", `<span>${g.img(v)}<b>${g.name(v)}</b><small></small>${k === "bat" && FRESH.includes(v) && !g.owns(v) ? "<em>NEW</em>" : ""}</span>`);
    box.querySelector(`[data-of=${k}]`)!.append(label);
  }
  for (const b of box.querySelectorAll<HTMLElement>("[data-s=bat] [data-side], [data-kind], [data-sift]")) b.addEventListener("click", () => {
    if (b.dataset.side) side = b.dataset.side as typeof side;
    else if (b.dataset.kind) aisle = b.dataset.kind as Aisle;
    else want = b.dataset.sift!;
    stock();
  });
  box.querySelector(".purse[data-side]")!.addEventListener("click", () => void (side = "shop"));
  $("buy").addEventListener("click", () => {
    const i = chosen(), g = goods[aisle];
    if (!i || g.owns(i.value)) return;
    if (!g.price(i.value)) {
      if (aisle === "bat") return show(STREAKS.some((s) => s.bat === i.value) ? "daily" : "quests");
      foe = +i.value;
      choose("boss");
      return show("home");
    }
    if (!g.buy(i.value)) return;
    used([{ kind: aisle, item: i.value, n: 1 }]);
    fresh.add(aisle + i.value);
    g.use(i.value); // 사면 바로 쓴다
    purse();
    on.changed();
    on.prize();
    pick(i);
  });

  const club = createClub(box.querySelector('[data-s="club"]')!, {
    stage: on.dye,
    plain: () => on.look("rank", -1),
    tabs: (v) => void (box.querySelector<HTMLElement>(".tabs")!.hidden = !v),
    badge(n) { $("clubMany").hidden = !n; $("clubMany").textContent = String(n); },
    login: () => show("login"),
    visit: (name) => void visit(name, "club"),
    choose: (go) => (settings.way ? go() : choosing(() => { show("club"); go(); })),
    play(b, mine, foe) { box.hidden = true; club.show(false); on.club(b, mine, foe); },
    prize: on.prize,
    purse,
  });
  /** 도장깨기면 고른 투수가 그 옷을 입고 나온다 */
  const look = () => on.look(mode === "boss" ? "real" : mode === "rush" || mode === "swing" ? "derby" : mode, mode === "boss" ? foe : mode === "save" ? load("uniform", -1) : -1);
  const choose = (m: Pick) => {
    mode = m;
    save("mode", m);
    home();
  };
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=mode]"))
    i.addEventListener("change", () => {
      choose(i.value as Pick);
      look();
    });
  // 묶음을 바꾸면 그 묶음에서 마지막에 고른 경기로 간다
  const groupOf = (m: Pick) => GROUPS.findIndex(([, all]) => all.includes(m));
  const lastOf = GROUPS.map(([, all]) => all[0]);
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=group]"))
    i.addEventListener("change", () => {
      choose(lastOf[Number(i.value)]);
      look();
    });
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=play]"))
    i.addEventListener("change", () => {
      save("swingPlay", i.value);
      home();
    });
  for (const i of box.querySelectorAll<HTMLInputElement>(`[name=who]:not([value="${PHOTO}"]), [name=ball]:not([value=photo])`))
    i.addEventListener("change", () => {
      save(i.name === "who" ? "swingWho" : "swingBall", i.name === "who" ? Number(i.value) : i.value);
      drawPick();
    });
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=foe]"))
    i.addEventListener("change", () => {
      foe = Number(i.value);
      home();
      look();
    });
  $("wear").addEventListener("click", () => {
    save("uniform", load("uniform", -1) === foe ? -1 : foe);
    home();
    look();
  });
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=level]"))
    i.addEventListener("change", () => {
      level = i.value as Level;
      save("level", level);
      home();
    });

  const setWay = (w: Way) => {
    settings.way = w;
    save("settings", settings);
    on.changed();
  };
  /** 처음 칠 때 한 번만 치는 법을 묻고, 고르면 하려던 경기로 바로 간다 */
  let then = () => {};
  const choosing = (go: () => void) => {
    if (settings.way) return go();
    then = go;
    show("way");
  };
  /** 풀스윙의 두 가지를 치는 방법을 한 번이라도 봤는가 */
  const watched = () => load<string[]>("filmSeen", []);
  function drawBody() {
    const combo = playKind() === "combo";
    $("bodyName").textContent = combo ? "모았다가 한 방" : "5구 치기";
    $("film").setAttribute("src", combo ? filmCombo : filmFive); // 이 화면을 열기 전에는 받지 않는다
    $("bodySteps").replaceChildren(...(combo
      ? ["폰을 뒤로 당겨 가만히 들면 힘이 찹니다", "소리가 높아지다 띵 하면 바로 휘두릅니다", "네 번째에 날아갑니다. 세게보다 제때가 중요합니다"]
      : ["소리를 크게 켭니다. 소리를 듣고 칩니다", "폰을 두 손으로 꽉 쥐고 기다립니다", "딱, 딱 다음 박자에 온 힘으로 휘두릅니다"]
    ).map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    $("bodyWhy").textContent = DEVICE === "desktop" ? `폰을 휘두르는 경기입니다. 폰에서 ${location.host}를 열어 주세요` : "";
    $("bodyGo").hidden = DEVICE === "desktop";
    $("bodyOut").hidden = true;
    save("filmSeen", [...new Set([...watched(), playKind()])]);
  }
  /** 무엇을 칠지 고르는 화면. 경기는 첫 화면의 시작 버튼으로만 시작한다 */
  function drawPick() {
    const combo = playKind() === "combo", pic = photo();
    $("bodyPick").textContent = combo ? "때릴 것 고르기" : "칠 공 고르기";
    $("whos").hidden = !combo;
    $("balls").hidden = combo;
    $("pickWhy").textContent = "";
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=who]")) i.checked = Number(i.value) === victim();
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=ball]")) i.checked = i.value === ballKind();
    for (const el of box.querySelectorAll<HTMLElement>(".mypic")) {
      el.classList.toggle("on", !!pic);
      el.style.backgroundImage = pic ? `url(${pic})` : "";
    }
    $("picRow").hidden = !pic || (combo ? victim() !== PHOTO : ballKind() !== "photo");
  }
  // 내 사진: 고르고, 자리를 맞추고, 공에 넣는다
  let picImg: HTMLImageElement | null = null, crop: Crop = { x: 0.5, y: 0.5, zoom: 1 };
  const [picFile, picBall, picZoom, picBox] = [$<HTMLInputElement>("picFile"), $<HTMLCanvasElement>("picBall"), $<HTMLInputElement>("picZoom"), $<HTMLDialogElement>("picBox")];
  const usePhoto = () => {
    save(playKind() === "combo" ? "swingWho" : "swingBall", playKind() === "combo" ? PHOTO : "photo");
    drawPick();
  };
  const drawPic = () => {
    crop = clampCrop(crop, picImg!.width, picImg!.height);
    const g = picBall.getContext("2d")!;
    g.clearRect(0, 0, 560, 560);
    drawBall(g, picImg!, 0, 0, 560, 0, crop);
  };
  for (const i of box.querySelectorAll<HTMLInputElement>(`[name=who][value="${PHOTO}"], [name=ball][value=photo]`))
    i.addEventListener("change", () => {
      if (photo()) return usePhoto();
      drawPick(); // 사진을 고를 때까지는 하던 것이 골라져 있다
      picFile.click();
    });
  $("picNew").addEventListener("click", () => picFile.click());
  $("picDrop").addEventListener("click", () => {
    dropPhoto();
    drawPick();
  });
  picFile.addEventListener("change", async () => {
    const f = picFile.files?.[0];
    picFile.value = ""; // 같은 사진을 다시 골라도 열리게 한다
    if (!f) return;
    try {
      picImg = await openFile(f);
      crop = { x: 0.5, y: 0.5, zoom: 1 };
      picZoom.value = "1";
      picBox.showModal();
      drawPic();
    } catch (e) { $("pickWhy").textContent = (e as Error).message; }
  });
  picZoom.addEventListener("input", () => {
    crop.zoom = Number(picZoom.value);
    drawPic();
  });
  picBall.addEventListener("pointerdown", (e) => picBall.setPointerCapture(e.pointerId));
  picBall.addEventListener("pointermove", (e) => {
    if (!picImg || !picBall.hasPointerCapture(e.pointerId)) return;
    const per = Math.min(picImg.width, picImg.height) / crop.zoom / (picBall.clientWidth * 0.62); // 화면 1px이 사진의 몇 px인가
    crop.x -= (e.movementX * per) / picImg.width;
    crop.y -= (e.movementY * per) / picImg.height;
    drawPic();
  });
  $("picOk").addEventListener("click", () => {
    keepPhoto(picImg!, crop);
    picBox.close();
    usePhoto();
  });
  $("picShut").addEventListener("click", () => picBox.close());
  $("bodyGo").addEventListener("click", () => void swinging());
  $("how").addEventListener("click", () => {
    if (mode === "swing") return show("pick");
    then = () => show("home");
    show("way");
  });
  for (const b of box.querySelectorAll<HTMLElement>("[data-way]"))
    b.addEventListener("click", () => {
      setWay(b.dataset.way as Way);
      then();
    });

  let drawn = "";
  function home() {
    // 어느 경기를 골라도 줄 수가 같다. 그래야 고를 때마다 화면이 오르내리지 않는다
    const way = WAY[settings.way || "up"], combo = playKind() === "combo";
    const five = { stress: "스트레스 공", plain: "야구공", photo: "내 사진 공" }[ballKind()];
    const face = (n: number) => n === PHOTO ? `<img class="mug pic" src="${photo()}" alt="" />` : `<b class="mug" style="background-image:url(${stressArt});background-position:${(n * 100) / 3}% 0"></b>`;
    const [name, note, art, go] = mode === "save" ? ["공 던지기", "공을 고르고, 누른 채 코스를 잡고 뗍니다", `<b class="mug plain" style="background-image:url(${facesArt})"></b>`, ""]
      : mode === "swing" ? (combo ? [`${victim() === PHOTO ? "내 사진" : TARGETS[victim()].name} 때리기`, "힘을 모았다가 띵 소리에 휘두릅니다", face(victim()), "변경"]
        : [five, "딱, 딱 다음 박자에 폰을 휘두릅니다", ballKind() !== "plain" ? face(ballKind() === "photo" ? PHOTO : 0) : `<b class="mug plain" style="background-image:url(${facesArt})"></b>`, "변경"])
      : [way.name, way.note, way.art[2], "변경"];
    $("howName").textContent = name;
    $("howNote").textContent = note;
    $("howGo").textContent = go;
    $<HTMLButtonElement>("how").disabled = !go;
    if (drawn !== art) $("howArt").innerHTML = drawn = art;
    const real = mode === "real";
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=mode], [name=level]")) i.checked = i.value === mode || i.value === level;
    const group = groupOf(mode);
    lastOf[group] = mode;
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=group]")) i.checked = Number(i.value) === group;
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=mode]")) i.parentElement!.hidden = groupOf(i.value as Pick) !== group;
    const now = Math.min(BOSSES.length, load("beaten", 0));
    if (now !== beaten) foe = Math.min(beaten = now, BOSSES.length - 1); // 한 명을 이기면 다음 투수를 고른 채로 둔다
    const boss = mode === "boss";
    $("plays").hidden = mode !== "swing";
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=play]")) i.checked = i.value === playKind();
    $("levels").hidden = boss || mode === "swing";
    $("foes").hidden = !boss;
    box.querySelectorAll<HTMLInputElement>("[name=foe]").forEach((i, n) => {
      i.checked = n === foe;
      i.disabled = n > beaten;
      i.nextElementSibling!.innerHTML = n > beaten ? ICON.lock : n < beaten ? ICON.check : String(n + 1);
    });
    const b = BOSSES[foe];
    $("title").textContent = boss ? b.name : MODE[mode][0];
    $("about").textContent = boss ? b.note : mode === "swing" && combo ? "네 번 모아 쳐서 멀리 날립니다" : mode === "derby" && newcomer() ? `첫 판은 공 ${FIRST_BALLS}개로 가볍게 칩니다` : MODE[mode][1];
    $("wear").hidden = !boss || foe >= beaten;
    $("wear").textContent = load("uniform", -1) === foe ? "내 옷 입기" : "이 유니폼 입기";
    $("start").textContent = boss ? "도전하기" : mode === "swing" && DEVICE === "desktop" ? "치는 방법 보기" : mode === "swing" && !watched().includes(playKind()) ? "치는 방법 보고 시작" : "경기 시작";
    const shut = door(mode);
    $<HTMLButtonElement>("start").disabled = shut;
    if (shut) $("start").textContent = "지금은 쉬는 경기입니다";
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=mode]")) i.parentElement!.classList.toggle("off", door(i.value as Pick));
    if (boss && !shut) $("start").append(Object.assign(document.createElement("small"), { textContent: `3아웃 안에 ${b.task}` }));
    $("who").textContent = load("name", "") || "정하기";
    $<HTMLButtonElement>("who").disabled = !!load("name", "");
    $("quit").hidden = !load("token", "");
    for (const el of box.querySelectorAll<HTMLElement>("[data-staff]")) el.hidden = !everything(); // 서버가 개발자 계정이라고 한 동안에만 보인다. 들어가는 자격은 개발자 페이지가 따로 확인한다
    const n = ninth(level, mode === "save" ? "saves" : "ninth");
    const won = mode === "save" ? "연속 세이브" : "연승";
    const top = load<Partial<Record<Level, { hr: number; best: number }>>>("best", {})[level];
    $("whoami").textContent = load("name", "") || "게스트";
    const p = profile();
    const lv = p && levelOf(xpOf(p));
    stamp($("lv"), myFace(), lv ? lv.level : null, lv ? lv.have / lv.need : 0);
    const daily = dailyDue(), day = $("toDaily").querySelector("em")!;
    day.hidden = !daily;
    day.textContent = String(daily);
    $("toDaily").ariaLabel = daily ? `출석과 오늘의 도전, 받을 보상 ${daily}개` : "출석과 오늘의 도전";
    const due = readyCount();
    $("due").hidden = !due;
    $("due").textContent = String(due);
    $("mine").textContent = site().closed.on ? "점검 중, 개발자만 입장" : latest?.seat ? `${latest.seat}위, ${place(latest.rp ?? 0).name}` : load("google", false) ? "이번 시즌 기록 없음" : "로그인 안 함";
    const fast = rushes()[level], mySwing = load("swing", { hr: 0, kmh: 0 }), myFar = load<number>("blow", 0);
    const [big, small] = mode === "rush" ? (fast ? [`${fast.points}점`, `홈런 ${fast.hr}개`] : ["", ""]) : mode === "swing" ? (mySwing.kmh ? [`${mySwing.kmh}km/h`, `홈런 ${mySwing.hr}개`] : ["", ""]) : boss ? [`${beaten}/${BOSSES.length}`, "이긴 투수"] : real || mode === "save"
      ? n.streak ? [`${n.streak}${won}`, "이어 가는 중"] : n.best ? [`${n.best}${won}`, "내 최고"] : ["", ""]
      : top ? [`${top.best.toFixed(1)}m`, `홈런 ${top.hr}개`] : ["", ""];
    const far = mode === "swing" && combo;
    $("top").hidden = far || !big || !$("wear").hidden;
    $("toFar").hidden = !far;
    $("toFar").firstElementChild!.textContent = myFar ? `${myFar.toFixed(1)}m` : "";
    $("top").firstElementChild!.textContent = big;
    $("top").lastElementChild!.textContent = small;
  }

  /** 프로필을 서버에서 새로 받는다 */
  let puzzled = ""; // 받지 못한 까닭
  async function study() {
    if (!load("google", false)) return;
    const token = load("token", "");
    try {
      const p = await api.profile();
      if (token !== load("token", "")) return; // 그사이 다른 계정으로 바꿨다
      if (p) keepProfile(p);
      const was = everything();
      openAll(p?.staff === true);
      if (was !== everything()) { // 개발자 계정으로 확인되면 코인과 배트가 모두 열린다
        purse();
        if (box.querySelector<HTMLElement>("[data-s=bat]")!.hidden === false) stock();
        on.changed();
      }
      if (isFace(p?.face)) save("face", p.face);
      else if (p?.face === null && myFace() && earnedFace(myFace(), p)) void api.pickFace(myFace()).catch(() => {}); // 로그인하기 전에 고른 그림
      puzzled = "";
    } catch (e) { puzzled = (e as Error).message; }
    home();
    drawProfile();
    drawOpen();
  }
  /** 순위표에서 누른 사람. p는 아직 받는 중이면 undefined, 없는 사람이면 null */
  let peeked: { name: string; p?: Awaited<ReturnType<typeof api.peek>>; why?: string } | null = null;
  let visitedFrom: Screen = "rank";
  async function visit(name: string, from: Screen = "rank") {
    visitedFrom = from;
    if (name === load("name", "") && load("google", false)) {
      peeked = null;
      show("profile");
      return void ($("profileBack").dataset.go = from);
    }
    const v = (peeked = { name } as NonNullable<typeof peeked>);
    show("profile");
    try { v.p = await api.peek(name); } catch (e) { v.why = (e as Error).message; }
    if (peeked === v) drawProfile();
  }
  /** 설정의 프로필 공개. 로그인한 사람에게만 보인다 */
  function drawOpen() {
    const p = load("google", false) ? profile() : null;
    $("openRow").hidden = !p;
    if (p) $<HTMLInputElement>("open").checked = !p.private;
  }
  $("open").addEventListener("input", async () => {
    const box = $<HTMLInputElement>("open"), on = box.checked;
    box.disabled = true;
    try {
      const r = await api.hideProfile(!on), p = profile();
      if (r.private === null) throw new Error("바꾸지 못했습니다. 다시 로그인해 주세요");
      if (p) keepProfile({ ...p, private: r.private });
      $("openMsg").textContent = on ? "순위표에서 내 이름을 누르면 보입니다" : "이제 나만 봅니다";
    } catch (e) {
      $("openMsg").textContent = (e as Error).message;
    }
    box.disabled = false;
    drawOpen();
  });
  /** 레벨 표시에 그림과 레벨, 모은 경험치를 적는다. 레벨이 없으면 그림만 보인다 */
  function stamp(el: HTMLElement, pic: number, level: number | null, k: number) {
    wearFace(el.querySelector(".face")!, pic);
    el.querySelector("em")!.textContent = level === null ? "" : String(level);
    el.style.setProperty("--x", k.toFixed(3));
  }
  function openFaces(on: boolean) {
    $("faces").hidden = !on;
    $("faceMsg").textContent = "";
    $("reface").setAttribute("aria-expanded", String(on));
    $("reface").textContent = on ? "닫기" : "그림 바꾸기";
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=face]")) i.checked = Number(i.value) === myFace();
  }
  $("reface").addEventListener("click", () => openFaces(!!$("faces").hidden));
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=face]"))
    i.addEventListener("change", async () => {
      const n = Number(i.value), q = QUESTS.find((q) => q.face === n);
      if (!everything() && !hasFace(n)) {
        openFaces(true);
        $("faceMsg").textContent = `도전과제 '${q?.text}'의 보상입니다`;
        return;
      }
      save("face", n);
      home();
      drawProfile();
      $("faceMsg").textContent = "";
      if (!load("google", false)) return;
      // 이 폰에는 이미 적었다. 서버에 적지 못하면 남에게만 예전 그림이 보인다
      try { await api.pickFace(n); } catch { $("faceMsg").textContent = "다른 사람에게는 아직 예전 그림이 보입니다. 잠시 뒤 다시 골라 주세요"; }
    });
  /** 코인 더미. 많이 받는 날일수록 높이 쌓인다 */
  const PILE = [[50, 62], [32, 66], [68, 66], [41, 46], [59, 46], [50, 29]];
  const pile = (k: number) => `<svg class="pile" viewBox="8 6 84 78" aria-hidden="true">${PILE.slice(0, k).sort((a, b) => a[1] - b[1]).map(([x, y]) =>
    `<g transform="translate(${x} ${y})"><circle cy="3.5" r="17" fill="#a85f0c"/><circle r="17" fill="#f2a41f"/><circle r="12.5" fill="#ffd451" stroke="#d98410" stroke-width="1.6"/><path d="M0-8.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L0 4.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z" fill="#e8930f"/><path d="M-13.5-6a15 15 0 0 1 8-7.6" fill="none" stroke="#fff6cf" stroke-width="2.6" stroke-linecap="round"/></g>`).join("")}</svg>`;
  const loot = (bat: ShopId | null, coin: number, k: number) => `${bat ? thumb(bat) : pile(k)}<b>${bat ? batName(bat) : coin}</b>`;
  let page = "stamp";
  /** 출석과 오늘의 도전. 받은 칸에는 도장이 찍히고 오늘 칸이 빛난다. hit는 방금 찍은 도장 */
  function drawDaily(hit = 0) {
    const { n, open } = stamps(), full = n === BOARD, run = streak(), ready = tasks().filter((t) => t.ready).length;
    for (const b of box.querySelectorAll<HTMLElement>("[data-page]")) b.ariaPressed = String(b.dataset.page === page);
    const em = box.querySelector<HTMLElement>("[data-page=task] em")!;
    em.hidden = !ready;
    em.textContent = String(ready);
    $("pageStamp").hidden = page !== "stamp";
    $("pageTask").hidden = page === "stamp";
    $("dNote").textContent = open ? "오늘 선물이 도착했습니다" : full ? "다 모았습니다. 내일 새 출석판이 열립니다" : "내일 또 오면 다음 선물을 받습니다";
    $("stamps").innerHTML = Array.from({ length: BOARD }, (_, i) => {
      const got = i < n, now = open && i === n, big = i === BOARD - 1;
      const what = big && got ? `${pile(6)}<b>완주</b>` : big ? loot(gift(), FULL, 6) : loot(null, STAMPS[i], i + 1);
      return `<li class="${got ? "got" : now ? "now" : ""}${big ? " big" : ""}${hit === i + 1 ? " hit" : ""}"><small>${now ? "오늘" : !open && i === n ? "내일" : `${i + 1}일째`}${got ? '<span class="sr"> 받음</span>' : ""}</small><span>${what}</span>${got ? `<i class="ok">${ICON.check}</i>` : ""}</li>`;
    }).join("");
    const go = $<HTMLButtonElement>("stampGo");
    go.disabled = !open;
    go.textContent = open ? "선물 받기" : "오늘은 받았습니다";
    // 7일과 30일 사이는 길어서, 막대는 배트마다 한 토막씩 나눠 그린다
    let from = 0;
    $("runs").innerHTML = `<p><b>연속 ${run}일</b><small>하루 빠지면 처음부터</small></p><div>${STREAKS.map(({ days, bat }) => {
      const mine = owns(bat), v = mine ? 1 : Math.max(0, Math.min(1, (run - from) / (days - from)));
      from = days;
      return `<i class="meter" style="--v:${v.toFixed(3)}"></i><span class="${mine ? "got" : ""}">${thumb(bat)}<b>${days}일</b><small>${batName(bat)}</small>${mine ? `<i class="ok">${ICON.check}</i>` : ""}</span>`;
    }).join("")}</div>`;
    $("tasks").replaceChildren(...tasks().map((t) => {
      const li = document.createElement("li"), unit = t.stat === "best" ? "m" : "";
      li.className = t.got ? "got" : t.ready ? "ready" : "";
      li.innerHTML = `<span class="sum">${pile(3)}${TASK_PAY}</span><b>${t.text}</b>${t.got ? `<span class="done">${ICON.check}받음</span>` : t.ready ? '<button type="button" class="take">받기</button>' : `<em>${Math.floor(t.done)}/${t.goal}${unit}</em>`}<i class="meter" style="--v:${(t.done / t.goal).toFixed(3)}"></i>`;
      li.querySelector("button")?.addEventListener("click", () => {
        const coin = takeTask(t.i);
        if (coin) prize(coin > TASK_PAY ? "오늘의 도전 모두 달성" : "도전 달성", [], coin, coin > TASK_PAY ? 6 : 3);
        drawDaily();
      });
      return li;
    }));
  }
  /** 받은 것을 크게 보인다 */
  function prize(title: string, bats: ShopId[], coin: number, k: number) {
    on.prize();
    purse();
    home();
    $("rewardHead").textContent = title;
    $("loot").innerHTML = bats.length ? bats.map(thumb).join("") : pile(k);
    $("rewardName").innerHTML = bats.length ? bats.map((id) => `<span>${batName(id)}</span>`).join(" ") : `${coin}코인`;
    $("reward").hidden = false;
    $("rewardOk").focus({ preventScroll: true });
  }
  $("rewardOk").addEventListener("click", () => {
    $("reward").hidden = true;
    (page === "stamp" ? box.querySelector<HTMLElement>(".attend .shut")! : box.querySelector<HTMLElement>("[data-page=task]")!).focus({ preventScroll: true });
  });
  for (const b of box.querySelectorAll<HTMLElement>("[data-page]")) b.addEventListener("click", () => {
    page = b.dataset.page!;
    drawDaily();
  });
  const takeStamp = () => {
    const got = stampDay();
    if (got) prize(got.won.length ? `연속 출석 ${got.run}일` : `${got.n}일째 출석`, [...got.won, ...(got.bat ? [got.bat] : [])], got.coin, Math.min(6, got.n));
    drawDaily(got?.n);
  };
  $("stampGo").addEventListener("click", takeStamp);
  $("stamps").addEventListener("click", (e) => { if ((e.target as HTMLElement).closest(".now")) takeStamp(); });
  /** 하루에 한 번, 첫 화면에 처음 들어올 때 출석 창이 먼저 뜬다. 아직 한 번도 쳐 보지 않은 사람에게는 띄우지 않는다 */
  function greet() {
    const today = dayOf();
    if (!stamps().open || load("greeted", 0) >= today || !(load("drilled", false) || load("drilledAim", false))) return false;
    save("greeted", today);
    return true;
  }
  /** 보상을 받고 무엇을 받았는지 한 줄로 알린다 */
  function takePrizes(list: Quest[]) {
    const got = list.filter(claim);
    if (!got.length) return;
    used(got.map((q) => ({ kind: "quest", item: q.id, n: 1 })));
    on.prize();
    purse();
    home();
    if (box.querySelector<HTMLElement>("[data-s=bat]")!.hidden === false) stock();
    const sum = got.reduce((n, q) => n + (q.coin ?? 0), 0), bats = got.flatMap((q) => (q.bat ? [batName(q.bat)] : [])), pics = got.filter((q) => q.face !== undefined).length;
    drawQuests("받은 보상: " + [sum && `${sum.toLocaleString("ko")}코인`, ...bats, pics && `움직이는 그림 ${pics}개`].filter(Boolean).join(", ") + (bats.length ? ". 배트는 장비에 있습니다" : pics ? ". 그림은 프로필에서 바꿉니다" : ""));
    $("quests").scrollTop = 0;
  }
  /** 특별 보상과 코인 보상을 나눠, 받을 것, 거의 다 한 것, 받은 것 순서로 놓는다 */
  function drawQuests(said = "") {
    const all = feats(), rank = (f: (typeof all)[number]) => (f.ready ? 2 : f.got ? -1 : f.now / f.q.goal);
    const won = all.filter((f) => f.got || f.ready).length, due = all.filter((f) => f.ready);
    $("qSum").innerHTML = `${won}<small>/${all.length}</small>`;
    $("qBar").style.setProperty("--v", String(won / all.length));
    $("qNote").textContent = said || (due.length ? `받을 보상이 ${due.length}개 있습니다` : won === all.length ? "모두 이뤘습니다" : "이룰 때마다 보상을 받습니다");
    const card = ({ q, now, got, ready }: (typeof all)[number]) => {
      const li = document.createElement("li"), num = (n: number) => (q.stat === "best" ? `${Math.floor(n)}` : n.toLocaleString("ko")), unit = q.stat === "best" ? "m" : "";
      li.className = `${q.coin ? "" : `gem ${q.bat ? "bat" : "pic"} `}${got ? "got" : ready ? "ready" : ""}`;
      const foot = ready ? `<button type="button" class="take">받기</button>` : got ? `<span class="done">${ICON.check}받음</span>` : `<i class="meter" style="--v:${(now / q.goal).toFixed(3)}"></i><em>${num(now)}/${num(q.goal)}${unit}</em>`;
      li.innerHTML = q.coin ? `<span class="sum"><i class="coin"></i>${q.coin}</span><b>${q.text}</b>${foot}`
        : `<i class="prize">${q.bat ? thumb(q.bat) : face(q.face!)}</i><b>${q.bat ? batName(q.bat) : FACES[q.face!]}</b><small>${q.text}</small>${foot}`;
      li.querySelector("button")?.addEventListener("click", () => takePrizes([q]));
      return li;
    };
    const part = (name: string, cls: string, list: typeof all) => {
      const h = document.createElement("h3"), ul = document.createElement("ul");
      h.textContent = name;
      ul.className = cls;
      ul.append(...list.sort((a, b) => rank(b) - rank(a)).map(card));
      return [h, ul];
    };
    const every: HTMLElement[] = [];
    if (due.length > 1) {
      const b = document.createElement("button");
      Object.assign(b, { type: "button", className: "go all", textContent: `${due.length}개 모두 받기` });
      b.addEventListener("click", () => takePrizes(due.map((f) => f.q)));
      every.push(b);
    }
    $("quests").replaceChildren(...every, ...part("코인으로 못 사는 보상", "", all.filter((f) => !f.q.coin)), ...part("코인 보상", "pay2", all.filter((f) => f.q.coin)));
  }
  function drawProfile() {
    const v = peeked, secret = !!v?.p?.private;
    const on = !!v || load("google", false), p = v ? (v.p && "games" in v.p ? v.p : null) : profile(), num = (n: number) => n.toLocaleString("ko");
    const { level, have, need } = levelOf(p ? xpOf(p) : 0);
    stamp($("pSeal"), v ? p?.face ?? 0 : myFace(), on && !p ? null : level, have / need);
    $("reface").hidden = $("toQuests").hidden = !!v;
    const due = readyCount(), tag = $("toQuests").querySelector("em")!;
    tag.hidden = !due;
    tag.textContent = String(due);
    for (const i of box.querySelectorAll<HTMLInputElement>("[name=face]")) i.parentElement!.classList.toggle("shut", !(everything() || hasFace(Number(i.value))));
    if (v) openFaces(false);
    $("pName").textContent = v?.name ?? (load("name", "") || "게스트");
    $("pXp").textContent = secret ? "비공개 프로필입니다" : v?.why ?? (v?.p === null ? "프로필을 찾지 못했습니다" : "");
    if (!$("pXp").textContent) $("pXp").textContent = !on ? "로그인하면 레벨이 오르고 기록이 쌓입니다" : p ? `경험치 ${have}/${need}, 레벨 ${level + 1}까지 ${need - have}` : puzzled && !v ? "" : "기록을 불러오는 중입니다";
    $("stats").hidden = !p;
    const cell = (name: string, value: string, unit = "", note = "") => {
      const div = document.createElement("div"), put = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
      const dd = put("dd", value);
      if (unit && value !== "-") dd.append(put("small", unit));
      div.append(put("dt", name), dd, ...(note ? [put("dd", note)] : []));
      return div;
    };
    if (p) $("stats").replaceChildren(
      cell("타율", average(p), "", p.ab ? `${num(p.ab)}타수 ${num(p.hits)}안타` : "실전 야구에서 셉니다"),
      cell("홈런", num(p.homers), "개", `한 판 최다 ${num(p.most)}개`),
      cell("최장 비거리", p.best ? p.best.toFixed(1) : "-", "m"), cell("경기", num(p.games), "판"),
      cell("승률", p.won + p.lost ? `${Math.round((100 * p.won) / (p.won + p.lost))}` : "-", "%", ""), cell("승리", num(p.won), "번"));
    const theirs = v && latest?.tiers?.find((t) => t.name === v.name);
    const seat = v ? theirs && { seat: theirs.rank, rp: theirs.rp } : on ? latest : null, rp = seat?.rp ?? 0, card = $("pTier");
    card.hidden = !seat?.seat;
    if (seat?.seat) {
      const line = (cls: string, text: string) => Object.assign(document.createElement("span"), { className: cls, textContent: text });
      card.className = `card t${tierOf(rp)}`;
      card.replaceChildren(art(badge(tierOf(rp))), line("who", place(rp).name), line("big", `${seat.seat}위`), line("sub", `랭킹전 ${num(rp)}포인트`));
    }
    $("pNote").textContent = v ? "" : puzzled && on ? puzzled : `한 판에 ${XP.play}, 홈런 하나에 ${XP.homer}, 이기면 ${XP.win} 경험치를 받습니다. 레벨이 오르면 ${XP.coins}코인을 받습니다`;
  }

  const cells = (el: HTMLElement, texts: string[]) => {
    el.replaceChildren(...texts.map((t) => Object.assign(document.createElement("span"), { textContent: t })));
    return el;
  };
  const art = (html: string, cls = "") => Object.assign(document.createElement("i"), { innerHTML: html, className: cls });
  /** 순위표의 한 줄: 순위, 그림, 이름과 그 밑의 설명, 오른쪽 숫자. 아직 없는 자리면 비었다고 적는다 */
  const row = (rank: number, name = "", pic = "", more = "", value = "", unit = "", tier = "") => {
    const li = document.createElement("li"), put = (cls: string, text: string) => Object.assign(document.createElement("span"), { className: cls, textContent: text });
    li.className = `p${rank} ${tier}${name && name === shown()?.name ? " me" : ""}`;
    li.append(put("n", String(rank)), art(pic), name ? who(name) : put("w", "비어 있습니다"), put("s", more), put("v", value), put("u", unit));
    return li;
  };
  function who(name: string) {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "w", textContent: name });
    b.setAttribute("aria-label", `${name} 프로필 보기`);
    b.addEventListener("click", () => void visit(name));
    return b;
  }
  const seatRow = (r: api.Seat) => row(r.rank, r.name, badge(tierOf(r.rp)), place(r.rp).name, r.rp.toLocaleString("ko"), "포인트", `t${tierOf(r.rp)}`);
  const longRow = (r: api.Far) => row(r.rank, r.name, "", `그 판 홈런 ${r.hr}개`, `${r.far.toFixed(1)}m`);
  const hitRow = (r: api.Rank) => row(r.rank, r.name, r.skin ? emblem(r.skin) : "", `홈런 ${r.hr}개`, r.pts.toLocaleString("ko"), "점");
  /** 모았다가 한 방의 이번 주 순위. 코인이나 티어는 걸려 있지 않다 */
  const farRow = (r: FarRank) => row(r.rank, r.name, "", r.far >= BLOW.gone ? "구장 밖으로" : r.far >= BLOW.homer ? "담장 밖으로" : "담장 안", `${r.far.toFixed(1)}m`);
  function putFar(b: FarBoard) {
    const list = b.top.map(farRow);
    $("farBest").replaceChildren(...(list.length ? [0, 1, 2].map((i) => list[i] ?? row(i + 1)) : []));
    $("farRest").replaceChildren(...(list.length > 3 ? list.slice(3) : [none(list.length ? "4위 자리가 비어 있습니다" : "아직 날린 사람이 없습니다. 첫 기록을 남겨 보세요")]));
    $("farMe").hidden = !b.me && load("google", false);
    $("farMe").firstElementChild!.textContent = !b.me ? "구글로 로그인하면 순위에 올라갑니다" : b.next ? `${b.next.rank}위까지 ${(b.next.far - b.me.far + 0.1).toFixed(1)}m` : "지금 1위입니다";
    $("farMe").lastElementChild!.textContent = b.me ? `${b.me.rank}위` : "";
  }
  async function drawFar() {
    if (!$("farBest").children.length) $("farRest").replaceChildren(none("순위를 불러오는 중입니다"));
    try { putFar(await farBoard()); } catch (e) {
      $("farBest").replaceChildren();
      $("farRest").replaceChildren(none((e as Error).message));
    }
  }
  $("farGo").addEventListener("click", () => {
    mode = "swing";
    save("swingPlay", "combo");
    show("home");
    $("start").click();
  });
  const none = (text: string) => Object.assign(document.createElement("li"), { className: "none", textContent: text });

  /** 능력전에 들고 나갈 배트를 늘어놓는다. 고를 때마다 다시 만들면 밀어 둔 자리가 풀리므로 배트가 달라졌을 때만 만든다 */
  function rack() {
    const ids = arms(BAT_IDS), el = $("arms");
    if (el.dataset.ids !== ids.join()) {
      el.dataset.ids = ids.join();
      el.replaceChildren(...ids.map((id) => {
        const label = document.createElement("label");
        const i = Object.assign(document.createElement("input"), { type: "radio", name: "arm", value: id });
        i.addEventListener("change", () => {
          save("arm", id);
          draw();
          label.scrollIntoView({ block: "nearest", inline: "nearest" });
        });
        label.append(i);
        label.insertAdjacentHTML("beforeend", `<span>${emblem(id)}<b>${batName(id).replace(/ 배트| 방망이/, "")}</b>${id === lent() ? "<em>오늘의 배트</em>" : ""}</span>`);
        return label;
      }), more);
    }
    for (const i of el.querySelectorAll<HTMLInputElement>("input")) i.checked = i.value === arm();
  }
  const more = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: "배트 더 보기" });
  more.addEventListener("click", () => show("bat"));

  function draw() {
    const on = load("google", false);
    $("try").hidden = !on;
    $("try").textContent = power ? `${batName(arm())}${arm() === "standard" ? "으로" : "로"} 도전` : bat() === "metal" ? "나무 배트로 시작" : "랭킹전 시작";
    const shut = off(power ? "ability" : "ranked");
    $<HTMLButtonElement>("try").disabled = shut || starting;
    if (shut) $("try").textContent = power ? "능력전은 지금 쉬고 있습니다" : "랭킹전은 지금 쉬고 있습니다";
    for (const b of box.querySelectorAll<HTMLElement>("[data-board]")) b.setAttribute("aria-pressed", String(b.dataset.board === view));
    const long = view === "far";
    box.querySelector('[data-s="rank"] .sheet')!.classList.toggle("long", long);
    $("toTiers").hidden = power || long;
    $("arms").hidden = !power;
    if (power) rack();
    $("toKings").hidden = !power;
    const now = shown();
    $("me").hidden = !now;
    $("order").hidden = !now;
    if (!now) $("podium").replaceChildren();
    if (!now) return $("ranks").replaceChildren(none("순위를 불러오는 중입니다"));
    const { top, me } = now;
    const seats = now.tiers ?? [];
    const left = timeLeft(now.week, Date.now());
    cells($("order"), long ? ["이번 주 랭킹전에서 가장 멀리 친 공", left] : power ? ["이번 주 한 판 최고 점수 순서", left] : ["티어 포인트가 높은 순서", now.season ? `${nextSeason(now.season)}에 새 시즌` : ""]);
    const list = long ? (now.fars ?? []).map(longRow) : power ? top.map(hitRow) : seats.map(seatRow), rest = list.slice(3);
    $("podium").replaceChildren(...(list.length ? [0, 1, 2].map((i) => list[i] ?? row(i + 1)) : []));
    $("ranks").replaceChildren(...(rest.length ? rest : [none(list.length ? "4위 자리가 비어 있습니다" : "아직 기록이 없습니다. 첫 기록을 남겨 보세요")]));
    const mine = $("ranks").querySelector<HTMLElement>(".me");
    if (mine) $("ranks").scrollTop = (($("ranks").clientHeight > 107 ? (mine.previousElementSibling as HTMLElement | null) : null) ?? mine).offsetTop - $("ranks").offsetTop; // 바로 위 사람부터 보인다
    const card = $("me");
    const line = (cls: string, text: string) => Object.assign(document.createElement("span"), { className: cls, textContent: text });
    if (power) {
      const used = arm(), king = now.kings?.find((k) => k.skin === used);
      card.className = "card able";
      card.dataset.go = "kings";
      card.replaceChildren(art(emblem(used)), line("who", POWERS[used].name), line("big", me ? `${me.rank}위` : ""), line("sub", POWERS[used].about),
        line("sub king", king ? `${batName(used)} 1등 ${king.name === now.name ? "나" : king.name} ${pt(king.pts)}` : `${batName(used)} 1등 자리가 비어 있습니다`));
      $("kingsNote").textContent = `배트마다 이번 주 1등을 뽑습니다. 처음 오르면 ${PAY.king}코인을 받습니다. ${left}`;
      $("kings").replaceChildren(...BAT_IDS.filter((id) => woodSkin(id) === id).map((id) => {
        const k = now.kings?.find((k) => k.skin === id);
        const li = cells(document.createElement("li"), [batName(id), k ? k.name : "아직 비어 있습니다", k ? pt(k.pts) : ""]);
        li.prepend(art(emblem(id)));
        li.classList.toggle("me", !!k && k.name === me?.name);
        li.classList.toggle("open", !k);
        return li;
      }));
      return;
    }
    $("record").hidden = !top[0];
    if (top[0]) $("record").replaceChildren(line("t", "이번 주 한 판 최고"), line("n", top[0].name), line("p", pt(top[0].pts)));
    const rp = now.rp ?? 0, { tier, name, k, goal, note } = place(rp);
    const meter = art("", "meter");
    meter.style.setProperty("--v", String(k));
    card.dataset.go = "tiers";
    card.className = `card t${tier}`;
    if (!on) card.replaceChildren(art(badge(tier)), line("who", "로그인하면 도전할 수 있습니다"), line("sub", "한 판을 치면 티어와 순위가 생깁니다"));
    else card.replaceChildren(art(badge(tier)), line("who", name), ...(now.seat ? [line("big", `${now.seat}위`)] : []), meter, line("sub", note), line("sub aim", `${pt(goal)}을 넘기면 포인트가 오릅니다`));
    $("mergedMe").hidden = !on || !now.seat;
    $("mergedMe").className = `card t${tier}`;
    $("mergedMe").replaceChildren(art(badge(tier)), line("who", name), line("big", `${now.seat}위`), line("sub", "지금 내 순위"));
    $("mytier").className = `mytier t${tier}`;
    $("mytier").replaceChildren(art(badge(tier)), line("who", name), meter.cloneNode(), line("sub", note), line("goal", `다음 판 목표 ${pt(goal)}`));
    $("season").textContent = `시즌의 처음 ${PLACING}판은 배치라서 포인트가 크게 움직입니다. ${now.season ? `${nextSeason(now.season)}에 한 티어 내려가 새 시즌을 시작합니다. ` : ""}코인은 시즌마다 처음 오를 때 받습니다`;
    [...$("tiers").children].forEach((li, n, all) => {
      const i = all.length - 1 - n;
      li.classList.toggle("on", on && i === tier);
    });
    if (!long) return;
    const mineFar = now.far, ahead = mineFar && now.fars?.find((r) => r.rank === Math.min(mineFar.rank - 1, 50));
    card.className = "card long";
    card.dataset.go = "profile";
    card.replaceChildren(...(!on ? [line("who", "로그인하면 순위에 올라갑니다"), line("sub", "랭킹전 한 판을 치면 가장 멀리 간 공이 기록됩니다")]
      : !mineFar ? [line("who", "이번 주 기록이 없습니다"), line("sub", "랭킹전 한 판을 치면 가장 멀리 간 공이 기록됩니다")]
      : [line("who", `내 최고 ${mineFar.far.toFixed(1)}m`), line("big", `${mineFar.rank}위`), line("sub", ahead ? `${ahead.rank}위까지 ${Math.max(0.1, ahead.far - mineFar.far).toFixed(1)}m` : "지금 1위입니다")]));
  }

  function take(b: api.Board, able = false) {
    if (able) {
      abled = b;
      return draw();
    }
    latest = b;
    if (b.name) {
      const p = profile(); // 닉네임이 바뀌어도 기록은 그대로 내 것이다
      save("name", b.name);
      if (p) keepProfile(p);
    }
    draw();
    home();
    tell();
    on.board(b);
  }

  async function refresh(able = false) {
    const token = load("token", "");
    try {
      const b = await api.board(able);
      take(b, able);
      // 서버에 없는 계정이면 이 폰의 로그인도 푼다. 그사이 로그인했다면 그대로 둔다
      if (!b.name && token && token === load("token", "")) {
        api.logout();
        if (!box.hidden && !box.querySelector<HTMLElement>('[data-s="rank"]')!.hidden) show("rank");
      }
    } catch (e) {
      $("msg").textContent = (e as Error).message;
      if (able ? abled : latest) return;
      const retry = Object.assign(document.createElement("button"), { className: "link", textContent: "다시 불러오기" });
      retry.addEventListener("click", () => show("rank"));
      const li = none("순위를 불러오지 못했습니다 ");
      li.append(retry);
      $("ranks").replaceChildren(li);
    }
  }

  /** 랭킹전 한 판을 시작한다. 실패하면 순위 화면에 이유를 보인다. quit: 치던 판을 접고 순위 화면으로 가는 법 */
  let starting = false;
  async function challenge(quit = () => show("rank")) {
    if (!load("google", false)) return quit();
    if (off(power ? "ability" : "ranked")) return quit();
    starting = true;
    draw();
    $("msg").textContent = "";
    try {
      const able = power;
      const { run, seed } = await api.start(able);
      box.hidden = true;
      on.ranked(run, seed, able);
    } catch (e) {
      if (box.hidden) quit();
      $("msg").textContent = (e as Error).message;
      void sync(true); // 그사이 점검이 시작됐거나 쉬는 경기가 됐을 수 있다
    } finally {
      starting = false;
      draw();
    }
  }

  for (const b of box.querySelectorAll<HTMLElement>("[data-board]"))
    b.addEventListener("click", () => {
      view = b.dataset.board!;
      power = view === "1";
      save("board", view);
      $("msg").textContent = "";
      draw();
      void refresh(power);
    });
  /** data-go에 적힌 화면으로 간다 */
  function follow(b: HTMLElement) {
    if (b.dataset.go === "install") $("installBack").dataset.go = b.closest<HTMLElement>("[data-s]")!.dataset.s;
    if (b.dataset.go === "notes") {
      $("notesBack").dataset.go = b.closest<HTMLElement>("[data-s]")!.dataset.s;
      box.querySelector(".notes")!.scrollTop = 0;
      $("patches").hidden = true;
      save("seen", VERSION);
    }
    if (b.dataset.go === "name") back = b.closest<HTMLElement>("[data-s]")!.dataset.s as Screen;
    if (b.dataset.go === "profile") peeked = null;
    show(b.dataset.go as Screen);
    if (b === $("me") && b.dataset.go === "profile") $("profileBack").dataset.go = "rank"; // 비거리 순위에서 온 길로 돌아간다
  }
  for (const b of box.querySelectorAll<HTMLElement>("[data-go]")) b.addEventListener("click", () => follow(b));
  if (ig.app) for (const a of box.querySelectorAll<HTMLAnchorElement>(".insta")) a.addEventListener("click", () => orWeb(a));
  $("staffIn").addEventListener("click", () => {
    entry = true;
    show("login");
  });
  $("guest").addEventListener("click", () => {
    if (closed()) {
      entry = false;
      return show("home");
    }
    guest = true;
    show("home");
  });
  $("leave").addEventListener("click", async () => {
    const b = $<HTMLButtonElement>("leave");
    b.disabled = true;
    try {
      await api.leave();
      club.reset();
      guest = false;
      show("home"); // 로그인하지 않았으니 로그인 화면이 나온다
      void refresh();
    } catch (e) {
      $("leaveMsg").textContent = (e as Error).message;
    } finally {
      b.disabled = false;
    }
  });
  // 브라우저의 주소창과 띠는 페이지가 없앨 수 없다. 홈 화면에 추가하면 앱처럼 전체 화면으로 열린다
  let install: (Event & { prompt(): void }) | null = null;
  const guide = (d: Device) => {
    $("steps").replaceChildren(...INSTALL[d].slice(1).map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    $("stepsNote").hidden = d !== "iphone"; // 아이폰만 앱과 Safari의 저장 공간이 다르다
    $("installNow").hidden = !install || d !== DEVICE;
  };
  guide(DEVICE);
  for (const i of box.querySelectorAll<HTMLInputElement>("[name=device]")) i.addEventListener("change", () => guide(i.value as Device));
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    install = e as typeof install;
    guide(box.querySelector<HTMLInputElement>("[name=device]:checked")!.value as Device);
  });
  $("installNow").addEventListener("click", () => {
    install?.prompt(); // 한 번만 쓸 수 있다
    install = null;
    $("installNow").hidden = true;
  });
  $("nameBack").addEventListener("click", () => show(back));
  $("try").addEventListener("click", () => choosing(() => void challenge()));
  const start = () => {
    box.hidden = true;
    if (mode === "boss") on.boss(foe);
    else if (mode === "save") on.save(level);
    else if (mode === "rush") on.rush(level);
    else if (mode !== "swing") on.solo(level, mode); // 풀스윙은 센서를 켜는 버튼에서 시작한다
  };
  /** 센서를 켜고 바로 시작한다. 아이폰은 버튼을 누른 이 자리에서 허용할지 묻는다 */
  const swinging = async () => {
    if (DEVICE === "desktop" || !watched().includes(playKind())) return show("body");
    const [go, why] = [$<HTMLButtonElement>("bodyGo"), $("bodyWhy")];
    const say = (t: string) => {
      if (box.querySelector<HTMLElement>('[data-s="body"]')!.hidden) show("body"); // 까닭은 치는 방법 화면에 적는다
      why.textContent = t;
    };
    go.disabled = true;
    why.textContent = "";
    const got = await on.swing().catch(() => "none" as const);
    go.disabled = false;
    if (got === "ok") return void (box.hidden = true);
    say(inApp ? "이 앱 안에서는 센서를 쓸 수 없습니다. Safari나 Chrome으로 열어 주세요"
      : got === "denied" ? "센서를 허용해야 칠 수 있습니다. 게임을 완전히 닫았다가 다시 열고 허용을 눌러 주세요"
      : "움직임 센서를 찾지 못했습니다. 다른 폰에서 열어 주세요");
    $("bodyOut").hidden = !inApp || !outside();
  };
  $("bodyOut").addEventListener("click", () => void (location.href = outside()));
  $("start").addEventListener("click", () => (mode === "swing" ? void swinging() : mode === "save" ? start() : choosing(start)));
  const picked = () => box.querySelector<HTMLInputElement>("[name=duel]:checked")!.value as Mode;
  const powers = $<HTMLInputElement>("powers");
  const able = () => {
    $("powerRow").hidden = picked() === "real";
    $("powerRow").querySelector("small")!.textContent = powers.checked ? "배트마다 다른 능력이 걸립니다" : "능력 없이 실력만 겨룹니다";
  };
  powers.addEventListener("change", able);
  const rule = () => void (able(), $("duelRule").textContent = picked() === "real" ? "한 이닝씩 공격해 점수가 많은 쪽이 이깁니다" : "5구씩 번갈아 던지고 칩니다");
  for (const i of box.querySelectorAll("[name=duel]")) i.addEventListener("change", rule);
  rule();
  const [locked, newKey, roomKey] = [$<HTMLInputElement>("locked"), $<HTMLInputElement>("newKey"), $<HTMLInputElement>("roomKey")];
  locked.addEventListener("change", () => {
    newKey.hidden = !locked.checked;
    if (locked.checked) newKey.focus({ preventScroll: true });
  });
  const wrong = "숫자 4자리를 넣어 주세요";
  $("makeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (locked.checked && !isKey(newKey.value)) return void ($("makeMsg").textContent = wrong);
    newKey.blur();
    play(() => on.host(picked(), locked.checked ? newKey.value : "", picked() === "derby" && powers.checked));
  });
  $("keyForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!isKey(roomKey.value)) return void ($("keyMsg").textContent = wrong);
    roomKey.blur();
    const r = wanted!;
    play(() => on.join(r, roomKey.value));
  });
  box.querySelector('[data-s="name"] form')!.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = nick.value.trim().normalize("NFC");
    const problem = nameProblem(name);
    $("nameMsg").classList.add("bad");
    $("nameMsg").textContent = problem ?? "";
    if (problem) return;
    const b = box.querySelector<HTMLButtonElement>('[data-s="name"] form button')!;
    b.disabled = true;
    try {
      // 닉네임은 정했는데 로그인만 실패했으면 로그인부터 잇는다
      if (!load("token", "")) await api.rename(name);
      if (pending && await api.google(pending)) guest = false;
      await recheck();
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
      if (k === "vibrate") buzz(60); // 켜자마자 울려 봐서 이 폰에서 되는지 알 수 있다
    });
  }

  void study();
  return { club, entered: () => box.querySelector<HTMLElement>('[data-s="login"]')!.hidden, show, take, refresh, challenge, sync, latest: (able = false) => (able ? abled : latest), pick: (l: Level) => {
    level = l;
    save("level", l);
    home();
  }, hide: () => {
    watch(false);
    box.hidden = true;
  } };
}
