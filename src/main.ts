import { buzz } from "./buzz";
import { lightly, SENSE, startMotion, stillFor, stopMotion, tipKmh, type Cut } from "./motion";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./style.css";
import "./club.css";
import type { AtBat } from "./club-api";
import { needed, withMine } from "./club-ui";
import { Vector3 } from "three";
import * as audio from "./audio";
import * as api from "./api";
import { BODY_BAT, CONFIG, FIRST_BALLS, LEVELS, nextLevel, REAL_BAT, BOSS_AIM, swingWith, type BatKind, type Level } from "./config";
import { createDebug } from "./debug";
import { again, aimSwing, steady, guess, makeSwing, readSwing, track, type Touch } from "./gesture";
import { bindInput, blockZoom } from "./input";
import { barrel, resolveSwing, type SwingInput, type SwingResult } from "./sim/contact";
import { isStrike, playDuel, pointsFor, throwDuel, type Duel, type Player, type Turn } from "./sim/duel";
import { tally } from "./sim/game";
import { ARMS, makePitches, type Pitch } from "./sim/pitch";
import { duelBoost } from "./sim/duel";
import { after, before, flying, type Scene as Situation } from "./cast";
import { duelBat, createBot, createMatch, type Match, type Mode } from "./match";
import { REVIVE_MS, createMenu, keepBest, keepNinth, keepRush, ninth, batName } from "./menu";
import { invite, isRoom, lockRoom, newRoom, openRoom, type Listed, type Room } from "./net";
import { fresh } from "./feats";
import { stamps, tasks } from "./daily";
import { load, save, settings } from "./store";
import { createTuner } from "./tune";
import { gains, goesOn, playRanked, points } from "./sim/ranked";
import { place, PLACING, pt, seatGap, standing, tierPay } from "./rank";
import { type BatId, PAY, arm, bat, earn, kindOf, levelPay, skin } from "./coins";
import { createUi, perfect, type Act, type TurnNote } from "./ui";
import { ENTER_MS, peopleReady } from "./view/people";
import { createScene } from "./view/scene";
import { settle } from "./view/settle";
import { standHeight } from "./view/stadium";
import { fenceAt } from "./sim/flight";
import { chase, type Play } from "./sim/field";
import { cheer as party, fit, wonFit, type Cheer } from "./closet";
import { CHEER_SEC } from "./view/cheer";
import { BOSSES, GOAL, progress, stepBoss } from "./sim/boss";
import { armOf, comPitch, lineup, realStart, realSwing, stepNinth, type Real, type RealTurn } from "./sim/inning";
import { RUSH, rushBonus, rushPitch, rushPoints, rushScore } from "./sim/rush";
import { hotCells, slugger } from "./sim/save";
import { playEnd, playStart, used } from "./play-log";
import { atBats, XP, type Grown } from "./profile";
import { coinTimes } from "./site";
import { closed, site } from "./site-live";
import { countStay } from "./stay";
import { boosted, boostFor, coinRate, effect, type Boost } from "./power";
import { feelOf, gradeOf, LANDING } from "./feel";
import { dropPhoto, photo } from "./photo";
import { ballKind, gone, playKind, said as line, targetAt, TARGETS, victim } from "./stress";
import { BLOW, blowFar, flyAir, flyPath, powerOf, stageOf, timing, wordOf, type Blow } from "./blow";
import { finishBlow, startBlow } from "./blow-api";
import { bend, cost, release, shakeOf } from "./throwing";

const params = new URLSearchParams(location.search);
const cfg = structuredClone(CONFIG);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const calm = () => settings.calm || reduced.matches;
const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
const root = document.querySelector<HTMLElement>("#ui")!;
const ui = createUi(root, () => toMenu(), () => goOn(), () => cancel(), () => shoot(), () => void retry(), () => repick());
const scene = createScene(canvas, cfg, () => calm()); // 화면(ui)의 작은 창을 찾아 쓰므로 그다음에 만든다
let base = JSON.stringify(cfg); // 이번 난이도의 원래 수치
const adjusted = () => JSON.stringify(cfg) !== base;

// 수치를 바꾸면 다음 공부터 적용된다
let dirty = false;
const debug = params.get("debug") === "1"
  ? createDebug(cfg, () => void (dirty = true))
  : null;

// 온라인 대결에서만 - pass: 친구를 부르는 중, aim: 코스를 잡는 중, sent: 던지고 상대를 기다리는 중, stand: 타석에서 공을 기다리는 중
// enter: 실전에서 다음 타자가 타석으로 들어서는 중
type Phase = "menu" | "enter" | "idle" | "pass" | "aim" | "sent" | "stand" | "windup" | "pitch" | "flight" | "miss" | "combo" | "launch" | "done";
let phase: Phase = "menu";
let t0 = 0; // 현재 단계가 시작된 시각 (ms)
let seed = 0;
let pitches: Pitch[] = [];
let inputs: (SwingInput | null)[] = [];
/** 처음 하는 사람이 먼저 쳐 보는, 기록에 넣지 않는 느린 공 */
const PRACTICE = makePitches(7, { ...CONFIG, pitch: { ...CONFIG.pitch, ...LEVELS.easy.pitch } }).slice(0, 3);
let drill = 0; // 남은 연습 공
/** 홈런 더비를 한 번도 끝내 보지 않은 사람의 판. 끝까지 쳐 보도록 짧게 준다. 수치(cfg)를 바꾸면 코인이 안 나오므로 따로 센다 */
let brief = false;
const balls = () => (brief && !isDuel ? FIRST_BALLS : cfg.pitch.count);
let boost: Boost | null = null; // 이번 공에 걸린 배트의 능력
let plain: typeof cfg.swing | null = null; // 능력을 걸기 전의 수치
let touched = false; // 연습 공을 하나라도 맞혔는가
let spare = 0; // 못 맞힌 사람에게 더 줄 수 있는 연습 공
let warmed = false; // 연습을 막 끝냈다
let results: SwingResult[] = [];
let swing: SwingInput | null = null;
let result: SwingResult | null = null;
let air = 0; // 공을 맞히지 않는 스윙이 지나간 시각. 0이면 없다
let missed: SwingInput | null = null; // 이 공에 너무 일찍 휘두른 스윙. 다시 휘두르지 않으면 헛스윙이 된다
let swung = false; // 배트가 공 위치를 지났는가
let landMs = 0;
let ballPath: number[] = []; // 화면에 그리는 공의 길. 관중석이나 벽에 부딪힌 뒤까지 이어진다
let turned = 0; // 날아가는 공이 돈 각도
let landed = false;
let judgeMs = 0; // 판정을 알리는 시각
let judged = false;
let passes = 0; // 송구가 글러브에 들어간 횟수
let caught = Infinity; // 수비수가 타구를 잡는 시각 (ms)
let opened = false; // 결과판을 폈는가
let said = false; // 이 타구에 중계 멘트를 했는가
let feted: Cheer | "" = ""; // 이번 홈런에 하는 세리머니
let fetedOn = false;
let mitted = false; // 지나간 공이 미트에 꽂혔는가
let streak = 0; // 이어진 홈런 수
let from: [number, number, number] = [0, 0, 0]; // 실제로 맞은 위치
let cheer = 0;
let cheerTo = 0;
let pressed = false;
let gauge = { x: 0, y: 0, h: 0 }; // 당기기 게이지의 자리 (px)
let full = false; // 이번에 끝까지 당겼는가
const spotAt = { x: 0, y: 0.8 }; // 조준하는 배트 중심의 자리 (m)
let spots: Touch[] = []; // 그 자리가 지나온 길
let locked = false; // 공이 올 자리에 맞췄다
let pose = -1; // 스윙하기 직전의 배트 자세 (cock)
let cutAt = 0; // 손을 떼 배트가 나가기 시작한 때. 공이 투수 손을 떠난 때가 0
const bends: Partial<Record<Pitch["type"], [number, number]>> = {}; // 구종마다 휘는 양
/** 원이 겹친 때에서 이 안에 떼면 잘 맞는다. 그동안 원이 금색이다 (ms) */
const GOOD_MS = 22;
/** 이보다 더 당겨도 달라지지 않는 거리 (m) */
const DEEPEST = CONFIG.input.levelPull + CONFIG.input.liftMax / CONFIG.input.liftPerM;

let isDuel = false;
let foeAt = -1; // 도장깨기의 몇 번째 투수인가. 아니면 -1
const foe = () => BOSSES[foeAt];
let real = false; // 스트라이크, 볼, 아웃과 주자가 있는 실전 야구인가
let rush = false; // 시간이 다 될 때까지 치는 30초 더비인가
let body = false; // 폰을 진짜로 휘둘러 치는가
let target = -1; // 공 대신 날아오는 것. 그냥 야구공이면 -1
/** 모았다가 한 방. at: 마지막으로 친 때, open: 이번 번을 모으기 시작한 때, full: 가득 찬 때, run: 순위에 올릴 판의 번호 */
let combo: { blows: Blow[]; sum: number; stage: number; at: number; open: number; charge: number; full: number; need: number; pulse: number; early: boolean; far: number; side: number; beat: boolean; end: boolean; run: Promise<string | null> } | null = null;
let cuts: number[] = []; // 이번 판에 휘두른 빠르기 (km/h)
let counted = false; // 이번 공의 첫 박자를 울렸는가
let clock = 0; // 30초 더비에 남은 시간 (ms)
let level: Level = "normal";
let held: BatKind = "standard"; // 이번 판에 쥔 배트
let fly = 0; // 타구가 날아간 시간 (ms). 슬로모션 때 천천히 흐른다
let pace = 1;
let loose = false; // 멈췄던 공이 튀어 나갔는가
let told = false; // 얼마나 잘 맞았는지 알렸는가
let run: string | null = null; // 랭킹전이면 서버가 준 판 번호
let bout: AtBat | null = null; // 구단 3연전의 타석이면 서버가 준 공과 지금 점수
let able = false; // 능력 랭킹전인가
let armed: BatId = "standard"; // 능력 랭킹전에 들고 나온 배트. 자정에 오늘의 배트가 바뀌어도 이 판은 그대로 친다
let game = 0; // 늦게 온 서버 응답이 다음 판의 화면을 바꾸지 않게 한다
let turns: Turn[] = [];
let duel: Duel | Real = playDuel([], cfg); // 혼자 하는 실전도 여기에 담는다
let match: Match | null = null;
let saving: Level | null = null; // 컴퓨터 타자를 막는 투수 모드면 그 난이도. match에 친구 대신 컴퓨터가 있다
let room: Room | null = null;
let heard = 0; // 상대의 말을 마지막으로 들은 시각 (ms)
let wired = false;
let playing = -1; // 화면에서 하고 있는 판
/** 내가 던지고 상대가 치는 공인가 */
const watching = () => isDuel && !!match && duel.pitcher === match.side();
let entered = -1; // 몇 번째 공 앞에서 타자를 들여보냈는가
let watched = false; // 이번 공을 투수 쪽에서 보고 있는가. 공이 끝나 교대해도 바뀌지 않는다
let offered = false; // 결과를 다 보여 주고 버튼을 기다리는 중인가
let cancels = 0; // 이번 판에 남은 취소 횟수
let dropped = false; // 누르고 있던 손가락을 취소했다
let lockedAt = 0; // 투수가 코스를 정한 시각. 0이면 아직 고르는 중
let energy = 100; // 투수 모드의 체력
let raised = 0; // 투수가 글러브를 올린 정도
let notice = { text: "", until: 0 };
let route = "";
let current: Pitch | null = null; // 지금 던지는 공
const aim = { x: 0, y: 0 };
let path: Touch[] = []; // 치는 손가락이 지나온 자리. t는 이벤트 시각 (ms)

function setCheer(level: number) {
  if (level === cheerTo) return;
  cheerTo = level;
  audio.crowd(level);
}

const DT = cfg.physics.dt * 1000;
const clamp = (v: number, [lo, hi]: number[]) => Math.min(hi, Math.max(lo, v));

/** 경로에서 ms 시점의 위치 (스텝 사이는 보간) */
function at(path: number[], ms: number): [number, number, number] {
  const last = path.length / 3 - 1;
  const f = Math.min(Math.max(ms / DT, 0), last);
  const i = Math.min(Math.floor(f), last - 1) * 3;
  const k = f - i / 3;
  return [0, 1, 2].map((a) => path[i + a] + (path[i + 3 + a] - path[i + a]) * k) as [number, number, number];
}

const inning = () => duel as Real;
/** 실전에서 방금 끝난 공 */
const lastPlay = () => (real ? (duel.turns.at(-1) as RealTurn | undefined) : undefined);
/** 볼, 스트라이크처럼 타석이 이어지거나 공을 치지 않고 끝난 공. 버튼 없이 넘어간다 */
const minor = () => real && !lastPlay()?.play && duel.pitcher !== null;

/** 1회초, 1회말, 연장. 혼자 하면 9회말 */
const inningName = (s: Real) => (!isDuel || saving ? "9회말" : `${s.extra ? "연장 " : ""}${(s.half >> 1) + 1}회${s.half % 2 ? "말" : "초"}`);

function showScore(n: number) {
  if (real) {
    const s = inning();
    const b = foe();
    if (b) {
      const got = progress(s, b);
      ui.real(s, `${s.outs}아웃`, `${got}/${b.need}`);
      return scene.board(["NOW", "OUT", "GOAL"], [got, s.outs, b.need].map(String));
    }
    ui.real(s, inningName(s));
    const mine = isDuel ? match!.side() : 1;
    scene.board([mine ? "RIVAL" : "ME", "OUT", mine ? "ME" : "RIVAL"], [s.score[0], s.outs, s.score[1]].map(String));
    return;
  }
  if (rush) {
    const s = rushScore(results.map((r) => r.outcome));
    ui.rush(s.points, s.streak);
    scene.board(["SCORE", "HR", "STREAK"], [s.points, s.homeRuns, s.longest].map(String));
    return;
  }
  if (isDuel) {
    const side = cfg.duel.pitchesPerSide;
    const turn = n > 2 * side ? "동점 승부" : `${n > side ? 2 : 1}회 ${((n - 1) % side) + 1}/${side}구`;
    const half = Math.floor((n - 1) / side) * side;
    ui.duel(duel, turn, duel.turns.slice(half).map((t) => t.swing.outcome), side);
    const me = match!.side();
    scene.board([me === 0 ? "ME" : "RIVAL", "BALL", me === 1 ? "ME" : "RIVAL"], [String(duel.score[0]), String(n), String(duel.score[1])]);
    return;
  }
  const g = tally(results);
  ui.score(results.map((r) => r.outcome), balls(), g.homeRuns, g.best);
  // 랭킹전이면 목표까지 얼마나 남았는지, 능력전이면 지금 몇 위인지 알린다
  if (run) {
    const b = menu.latest(able);
    const total = points(results);
    const { rank } = standing(total, b?.top ?? [], b?.me?.name ?? null);
    const king = b?.kings?.find((k) => k.skin === armed);
    const goal = place(b?.rp ?? 0).goal, most = b?.top[0]?.pts ?? 0;
    const more = n > balls();
    if (results.length < n && n >= balls()) ui.net(more ? "보너스 공. 넘기면 계속 칩니다" : "마지막 공. 넘기면 계속 칩니다");
    else if (!able && b) ui.net(total < goal ? (total ? `목표까지 ${pt(goal - total)}` : `이번 판 목표 ${pt(goal)}`) : total > most ? "이번 주 최고 기록입니다" : `목표 달성. 이번 주 최고 기록까지 ${pt(most - total)}`);
    else ui.net(!b ? "" : king && total <= king.pts ? `${batName(armed)} ${king.name === b.name ? "내 1등 기록" : "1등"}까지 ${pt(king.pts - total)}` : !total ? `${batName(armed)} 1등 자리가 비어 있습니다` : `지금 ${batName(armed)} 1등 점수입니다${rank ? `. 전체 ${rank}위` : ""}`);
    return scene.board(["BALL", "HR", "SCORE"], [more ? `+${n - balls()}` : `${n}/${balls()}`, String(g.homeRuns), String(total)]);
  }
  if (bout) {
    const [us, need] = [withMine(bout, g.homeRuns), needed(bout) - g.homeRuns], left = balls() - results.length;
    ui.net(need <= 0 ? (us > bout.them ? `${us} : ${bout.them}, 이기고 있습니다` : `${us} : ${bout.them}`) : need > left ? `지금 ${us} : ${bout.them}` : `지금 ${us} : ${bout.them}, 홈런 ${need}개면 앞섭니다`);
    return scene.board(["US", "BALL", "THEM"], [String(us), `${n}/${balls()}`, String(bout.them)]);
  }
  ui.net("");
  scene.board(["BALL", "HR", "BEST"], [drill ? "연습" : `${n}/${balls()}`, String(g.homeRuns), g.best ? String(Math.round(g.best)) : "-"]);
}

const menu = createMenu(root, {
  solo(l, m) {
    real = m === "real";
    setLevel(l);
    newGame();
  },
  rush(l) {
    rush = true;
    setLevel(l);
    newGame();
  },
  boss: challengeBoss,
  async swing() {
    audio.unlock();
    const got = await startMotion(swingPhone);
    if (got !== "ok") return got;
    if (photo()) await scene.photo().catch(() => dropPhoto()); // 열리지 않는 사진은 버린다
    body = true;
    setLevel("easy");
    readLag();
    newGame();
    return got;
  },
  save: startSave,
  ranked(id, s, power) {
    real = false;
    armed = arm();
    setLevel("normal", power ? kindOf(armed) : duelBat(bat())); // 금속 배트는 랭킹전에서 못 쓴다. 고른 배트는 그대로 둔다
    wield(power ? armed : undefined);
    newGame(id, s, power);
  },
  host: (m, key, power) => void host(m, key, power),
  join: (r, key) => void join(r, key),
  changed: applySettings,
  prize: () => { audio.fanfare(); buzz(30); },
  peek: (id) => scene.peekBat(id),
  tryOn(n, id) {
    scene.wear(-1, n);
    scene.tryCheer(id);
  },
  look(v, foe) {
    scene.wear(foe, fit());
    scene.setAlone(v);
    scene.follow(false);
  },
  board: showChampion,
  dye(mine, foe) {
    scene.dye(mine, foe);
    scene.follow(false);
  },
  club(b, mine, foe) {
    real = false;
    setLevel("normal", duelBat(bat()));
    wield();
    scene.dye(mine, foe, false);
    newGame(null, b.seed, false, b);
  },
});

/** 이번 공에 배트의 능력을 건다. 앞 공에 걸린 것은 먼저 푼다. 수치를 직접 바꾼 판에는 걸지 않는다 */
function charge(b: Boost | null) {
  if (plain) {
    Object.assign(cfg.swing, plain);
    base = JSON.stringify(cfg);
  }
  boost = plain = null;
  if (!b || adjusted()) return;
  plain = { ...cfg.swing };
  boost = b;
  Object.assign(cfg.swing, boosted(plain, b));
  base = JSON.stringify(cfg);
}
/** 혼자 하는 판에서 능력이 걸리는 것은 홈런 더비, 30초 더비, 능력 랭킹전이다 */
const powered = () => !isDuel && !real && (!run || able) && !bout && !body && !drill;

function setLevel(l: Level, b = held) {
  plain = boost = null;
  level = l;
  held = b;
  // 디버그 슬라이더가 안쪽 객체를 붙들고 있으므로 묶음째 갈지 않고 값만 되돌린다
  for (const [k, v] of Object.entries(structuredClone(CONFIG))) Object.assign(cfg[k as keyof typeof cfg], v);
  Object.assign(cfg.pitch, LEVELS[l].pitch);
  Object.assign(cfg.swing, LEVELS[l].swing);
  if (foe()) Object.assign(cfg.input, BOSS_AIM);
  else if (real) {
    Object.assign(cfg.input, REAL_BAT.input);
    Object.assign(cfg.swing, REAL_BAT.swing[l]);
  }
  if (body) for (const k of ["pitch", "swing", "input"] as const) Object.assign(cfg[k], BODY_BAT[k]);
  for (const k of ["pitch", "swing", "real"] as const) Object.assign(cfg[k], foe()?.[k]);
  Object.assign(cfg.swing, real ? realSwing(cfg.swing, cfg, b) : swingWith(cfg.swing, b));
  base = JSON.stringify(cfg);
}

/** 이번 난이도의 원래 수치. 배트는 재계산하는 쪽에서 입힌다 */
const levelRules = () => ({ pitch: { ...CONFIG.pitch, ...LEVELS[level].pitch }, swing: { ...CONFIG.swing, ...LEVELS[level].swing } });

/** 쥔 배트를 화면에 보인다. 내 배트면 고른 겉모습으로 */
let look: BatId = "standard"; // 화면의 타자가 쥔 배트. 타격 효과도 이것을 따른다
const wield = (id: BatId = held === bat() ? skin() : held) => scene.useBat((look = id));

function applySettings() {
  if (bat() !== held) setLevel(level, bat());
  wield();
  audio.volume(settings.volume);
  readLag();
  document.documentElement.classList.toggle("calm", settings.calm);
  scene.drift(!calm());
  scene.steady(settings.shake);
}

/** 랭킹전의 지금 1등을 전광판에 올린다 */
const EMPTY = { title: "랭킹전", name: "홈런 더비", detail: "첫 1등의 자리가 비어 있습니다" };
let hero = EMPTY;
function showChampion(b: api.Board) {
  const r = b.tiers?.[0];
  hero = r ? { title: "지금 1등", name: r.name, detail: `${place(r.rp).name}, ${r.rp.toLocaleString("ko")}포인트` } : EMPTY;
  if (r) scene.ribbon(`지금 1등 ${r.name}`);
  if (phase === "menu") scene.hero(hero);
}

/** 메뉴로 돌아간다. 대결하던 사람은 방 목록으로 간다 */
function toMenu(screen: "home" | "far" | "rank" | "rooms" | "quests" | "daily" | "club" = match && !saving ? "rooms" : "home") {
  leave();
  game++;
  phase = "menu";
  isDuel = real = rush = body = false;
  combo = null;
  scene.setFace(target = -1);
  stopMotion();
  document.documentElement.classList.remove("swinging");
  foeAt = -1;
  setLevel(level, bat());
  wield();
  scene.setRunners([false, false, false]);
  applySettings(); // 대결에서 상대 배트로 바뀌어 있을 수 있다
  swing = result = null;
  setCheer(0);
  ui.mode(null);
  ui.clear();
  scene.fx.clear();
  scene.hideBall();
  scene.hero(hero);
  menu.show(screen);
  if (game > 1 && screen === "home") void freshen();
}

/** 랭킹전 기록을 보내고 순위를 알린다 */
async function report(id: string, sent: (SwingInput | null)[], used?: BatId) {
  const mine = game;
  const kind = held, total = points(results);
  const board: Act = ["순위 보기", () => toMenu("rank")];
  const again: Act = ["다시 도전하기", () => void menu.challenge()];
  ui.after("기록을 보내는 중입니다", again, board, true);
  try {
    const before = menu.latest(!!used), was = before?.me ?? null;
    const b = await api.finish(id, sent, kind, used);
    menu.take(b, !!used);
    const me = b.me;
    if (!me || (!used && !b.seat)) return void (mine === game && ui.after("", again, board));
    if (used) {
      // 능력 랭킹전에는 티어가 없다. 대신 배트마다 1등이 있고, 한 주에 배트마다 한 번 코인을 준다
      const crowns = load("crowns", { week: "", got: [] as BatId[] }), got = crowns.week === b.week ? crowns.got : [];
      const coin = !got.includes(used) && b.kings?.some((k) => k.skin === used && k.name === me.name) ? PAY.king : 0;
      if (coin) {
        earn([["배트 1등", coin]]);
        save("crowns", { week: b.week, got: [...got, used] });
      }
      if (mine !== game) return;
      const top = b.kings?.find((k) => k.skin === used), king = top?.name === me.name;
      if (coin || (was && me.rank < was.rank)) audio.fanfare();
      const first = king ? `이번 주 ${batName(used)} 1등입니다${coin ? `. ${coin}코인을 받았습니다` : ""}` : top ? `${batName(used)} 1등까지 ${pt(Math.max(0, top.pts - total))}` : "";
      return ui.after(`${first ? `${first}. ` : ""}전체 ${me.rank}위`, again, board);
    }
    // 티어 코인은 이번 시즌에 처음 오른 티어까지만 준다
    const rp = b.rp ?? 0, gain = b.gain ?? 0, now = place(rp), old = place(before?.season === b.season ? rp - gain : 0);
    const paid = load("tierGot", { season: "", tier: 0 });
    const got = paid.season === b.season ? paid.tier : 0;
    const coin = tierPay(now.tier, got);
    if (coin) earn([["새 티어", coin]]);
    if (now.tier > got || paid.season !== b.season) save("tierGot", { season: b.season, tier: Math.max(now.tier, got) });
    if (mine !== game) return;
    const up = now.tier > old.tier, moved = now.tier !== old.tier, placing = PLACING - (b.runs ?? PLACING);
    // 내려갔다 다시 오른 티어는 장면 없이 알린다
    const seat = b.seat!, stood = before?.season === b.season ? before?.seat ?? null : null;
    const show = up && now.tier > got && !calm() ? { hit: () => { audio.crack(true); buzz(20, 40, 60); }, land: () => { audio.fanfare(); buzz(30); } } : null;
    ui.climb({
      rank: seat, was: stood, tier: now.tier, name: now.name, up, from: old.tier, show, gain, k: now.k, pay: coin,
      start: moved ? (gain > 0 ? 0 : 1) : old.k,
      note: placing > 0 ? `배치 ${placing}판 남음. 지금은 포인트가 크게 움직입니다` : `${now.tier < old.tier ? "강등. " : ""}${now.note}`,
    });
    if (!show && (up || (stood && seat < stood))) audio.fanfare();
    const best = me.rank === 1 && me.pts > (was?.pts ?? 0);
    ui.after(best ? `이번 주 최고 기록입니다. ${pt(me.pts)}` : `${seatGap(seat, rp, b.tiers ?? [])}. 이번 주 내 최고 ${pt(me.pts)}`, again, board);
  } catch (e) {
    if (mine === game) ui.after((e as Error).message, ["다시 보내기", () => void report(id, sent, used)], board);
  }
}

/** 구단 3연전의 타석을 보내고 구단 화면으로 돌아간다 */
async function hand(b: AtBat, sent: (SwingInput | null)[]) {
  const mine = game, kind = held;
  const back: Act = ["우리 구단 보기", () => { menu.club.toGame(); toMenu("club"); }];
  ui.after("기록을 보내는 중입니다", back, ["", () => {}], true);
  try {
    const s = await menu.club.finish(b.id, sent, kind);
    if (mine !== game) return;
    const now = s?.scores[s.game - 1];
    if (now && now[0] > now[1]) audio.fanfare();
    ui.after(now ? `오늘 경기 ${now[0]} : ${now[1]}${now[0] > now[1] ? ", 이기고 있습니다" : ""}` : "", back, ["", () => {}]);
  } catch (e) {
    if (mine === game) ui.after((e as Error).message, ["다시 보내기", () => void hand(b, sent)], back);
  }
}

/** 투수 모드: 앞선 9회말을 막는다 */
function startSave(l: Level) {
  game++;
  setLevel("normal", "standard");
  saving = l;
  isDuel = real = true;
  watched = false;
  run = null;
  audio.unlock();
  playStart("save", l);
  seed = crypto.getRandomValues(new Uint32Array(1))[0];
  match = createBot(seed, l);
  playing = 0;
  entered = -1;
  cancels = 0;
  energy = 100;
  turns = [];
  results = [];
  inputs = [];
  duel = match.play([]);
  scene.wear(fit(), -1); // 도장깨기에서 얻은 옷을 입고 던진다
  ui.mode("real");
  ui.names("나", "상대");
  nextTurn();
}
function endSave() {
  const l = saving!;
  phase = "done";
  scene.setRunners([false, false, false]);
  scene.follow(false);
  scene.hideBall();
  const won = duel.winner === 0;
  setCheer(won ? 0.6 : 0);
  const { streak, best } = adjusted() ? ninth(l, "saves") : keepNinth(l, won, "saves");
  ui.endSave(inning());
  const thrown = new Map<string, number>();
  for (const { pitch } of turns) thrown.set(pitch.type, (thrown.get(pitch.type) ?? 0) + 1);
  if (!adjusted()) used([...thrown].map(([item, n]) => ({ kind: "pitch" as const, item, n: Math.min(100, n) })));
  if (!adjusted()) pay([won ? ["세이브", PAY.win[l]] : ["끝까지 던지기", PAY.play]]);
  ui.after(
    won ? (streak > 1 ? `${streak}경기 연속 세이브` : "") : best ? `이 난이도 최고 ${best}경기 연속 세이브` : "같은 공만 던지면 맞습니다. 구종과 코스를 섞어 보세요",
    [won ? "다음 경기" : "다시 하기", () => startSave(l)], ["메뉴로", () => toMenu()],
  );
}

/** 도장깨기: n번째 투수와 붙는다 */
function challengeBoss(n: number) {
  foeAt = n;
  real = true;
  setLevel("normal", bat());
  wield();
  scene.wear(n, fit());
  newGame();
}
function endBoss() {
  const [s, b, n] = [inning(), foe(), foeAt];
  const won = s.winner === 1;
  const first = won && !adjusted() && load("beaten", 0) === n;
  if (first) {
    save("beaten", n + 1);
    if (fit() < 0 || wonFit(fit())) save("uniform", n); // 산 옷을 입고 있으면 갈아입히지 않는다
  }
  const got = progress(s, b);
  ui.endBoss(s, won ? `${b.name}를 이겼습니다` : "아쉽게 졌습니다", GOAL[b.goal], `${got}/${b.need}`);
  if (!adjusted()) pay([first ? ["투수 첫 승", PAY.boss] : won ? ["승리", PAY.win.easy] : ["끝까지 치기", PAY.play]]);
  const more = won && n + 1 < BOSSES.length;
  ui.after(
    [first ? "이 투수의 유니폼을 얻어 입었습니다" : won ? "" : `목표는 3아웃 안에 ${b.task}입니다`, more ? `다음은 ${BOSSES[n + 1].name}입니다` : first ? "다섯 투수를 모두 이겼습니다. 새 난이도는 나중에 출시됩니다" : ""].filter(Boolean).join(". "),
    [more ? "다음 투수와 붙기" : "다시 붙기", () => challengeBoss(more ? n + 1 : n)], ["메뉴로", () => toMenu()],
  );
}

/** 치던 랭킹전을 접고 새 판을 받는다. 끝내지 않은 판은 서버가 버린다. 새 판이 올 때까지 공을 던지지 않는다 */
async function retry() {
  if (!run || phase === "done" || phase === "menu") return;
  phase = "pass";
  ready();
  ui.say("새 판을 준비하는 중");
  await menu.challenge(() => toMenu("rank"));
}

function newGame(id: string | null = null, given?: number, power = false, at: AtBat | null = null) {
  game++;
  isDuel = false;
  watched = false;
  run = id;
  bout = at;
  able = power;
  playStart(id ? "ranked" : foe() ? "boss" : real ? "real" : rush ? "rush" : body ? "swing" : "derby", level);
  audio.unlock();
  const fixed = params.get("seed");
  seed = given ?? (fixed && /^\d+$/.test(fixed) ? Number(fixed) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0]);
  pitches = real || rush ? [] : makePitches(seed, cfg);
  clock = RUSH.startSec * 1000;
  entered = -1;
  duel = foe() ? realStart() : realStart([ninth(level).streak, 0]); // 이길 때마다 한 점 더 뒤진 채 시작한다
  debug?.seed(seed);
  inputs = [];
  results = [];
  streak = 0;
  drill = id || at || real || rush || body || load(drillKey(), false) ? 0 : PRACTICE.length;
  brief = !id && !at && !real && !rush && !body && !load("derbied", false) && !Object.keys(load("best", {})).length;
  touched = warmed = false;
  spare = 3;
  ui.mode(real ? "real" : rush ? "rush" : "alone");
  if (id) ui.retry();
  if (rush) ui.clock(clock);
  cuts = [];
  document.documentElement.classList.toggle("swinging", body);
  ui.hint(true, body);
  if (real) ui.names(foe()?.name ?? "상대", foe() ? GOAL[foe().goal] : "나");
  scene.setAlone("batter");
  combo = null;
  if (body) {
    lightly(playKind() === "combo");
    if (playKind() === "combo") return startCombo(performance.now());
  }
  windup(performance.now() + (real ? 0 : body ? 2600 : 700)); // 타석에 들어설 틈
}

function ready() {
  swing = result = missed = null;
  swung = landed = judged = opened = mitted = said = offered = fetedOn = false;
  feted = "";
  caught = Infinity;
  scene.fx.clear();
  scene.setFace(target = body && ballKind() !== "plain" ? targetAt(results.length) : -1);
  setCheer(0);
  if (!pressed) [aim.x, aim.y] = cfg.input.aimStart;
  [spotAt.x, spotAt.y] = cfg.input.aimStart;
  spots = [{ t: 0, ...spotAt }];
  locked = counted = false;
  cutAt = 0;
  scene.follow(false);
  scene.hideBall();
  ui.clear();
  if (real) {
    scene.setRunners(inning().bases, order().on);
    scene.setMeter(0, 0.8, null);
  }
  showScore(results.length + 1);
}

/** 아는 것을 상대에게 알린다 */
const tell = () => { if (match) room?.send(match.say()); };
setInterval(tell, 3000);

/** 목록에 올린 내 방. key는 비밀번호 */
interface Mine { id: string; key: string }
/** 방을 만들어 목록에 올린다 */
async function host(mode: Mode, key: string, power: boolean) {
  const id = newRoom();
  enter(key ? await lockRoom(id, key) : id, 0, mode, power, false, { id, key });
}
/** 목록에서 고른 방에 들어간다. 방장이 답하지 않으면 기다리지 않고 알린다 */
async function join(r: Listed, key: string) {
  enter(r.lock ? await lockRoom(r.id, key) : r.id, 1, r.mode, r.power);
  const mine = match;
  setTimeout(() => {
    if (match === mine && mine && !mine.peer && !mine.trouble) stop(r.lock ? "비밀번호가 다르거나 없어진 방입니다" : "방장이 답하지 않습니다");
  }, 8000);
}

/** 대결 방에 들어간다. role 0이 방을 연 사람. ask는 링크로 들어왔거나 새로고침해서 먼저 물어볼 때 */
function enter(code: string, role: Player, mode: Mode, power: boolean, ask = false, listed: Mine | null = null) {
  menu.hide();
  real = mode === "real";
  scene.wear(-1, -1); // 대결에서는 두 팀의 옷을 헷갈리지 않게 원래대로 입는다
  setLevel("normal", duelBat(bat()));
  wield();
  isDuel = true;
  watched = false;
  turns = [];
  results = [];
  inputs = [];
  current = null;
  playing = -1;
  duel = real ? realStart() : playDuel([], cfg);
  const url = `${location.origin}${location.pathname}?room=${code}${real ? "&mode=real" : power ? "&power=1" : ""}`;
  // 새로고침해도 같은 사람으로 돌아온다
  const id = history.state?.id ?? newRoom();
  history.replaceState({ id, role, listed }, "", url);
  saving = null;
  match = createMatch({ id, role, name: load("name", "") || "손님", bat: bat(), skin: skin(), mode, power });
  phase = "pass";
  ui.mode(real ? "real" : "duel");
  if (role === 0) ui.names("나", "상대");
  else ui.names("상대", "나");
  ready();
  scene.versus(role === 0, role === 1);
  const rule = real ? "한 이닝씩 공격해 점수가 많은 쪽이 이깁니다" : "5구씩 번갈아 던지고 칩니다. 홈런 3점, 80m 넘는 뜬 타구와 참아 낸 볼은 1점" + (power ? ". 배트마다 능력이 걸립니다" : "");
  const go = () => {
    if (closed() || site().off.includes("duel")) return stop(closed() ? "지금은 서버 점검 중입니다" : "대결방은 지금 쉬고 있습니다");
    audio.unlock();
    void connect(code, role === 0 ? listed : null);
    const mine = match;
    const share = (sent = "") => {
      const how = listed?.key ? `비밀번호는 ${listed.key}입니다` : "방 목록에 보입니다. 누가 들어오면 바로 시작합니다";
      ui.pass("상대를 기다리는 중", sent || how, sent ? "링크 다시 보내기" : "친구에게 링크 보내기", () => void invite(url).then((t) => {
        if (t && match === mine && playing < 0 && phase === "pass") share(t);
      }));
      ui.versus(1);
    };
    if (role === 0) share();
    else {
      ui.pass(ask ? "상대를 기다리는 중" : "들어가는 중", ask ? "초대한 친구가 게임을 켜 두면 바로 시작합니다" : rule);
      ui.versus(0);
    }
  };
  if (ask) {
    ui.pass(role === 0 ? "하던 대결이 있습니다" : `${real ? "실전 야구" : power ? "능력 대결" : "홈런 더비"} 도전장`, rule, role === 0 ? "이어 하기" : "도전 받기", go);
    ui.versus(1 - role);
  } else go();
}

async function connect(code: string, listed: Mine | null) {
  const mine = match;
  const row = (): Listed => ({ id: listed!.id, name: load("name", "") || "손님", mode: real ? "real" : "derby", lock: !!listed!.key, busy: !!mine?.peer, power: !!mine?.power });
  const hear = (m: unknown) => {
    if (match !== mine || !mine) return;
    const known = mine.peer;
    const [g, n] = [mine.g, mine.log.length];
    mine.hear(m);
    if (mine.trouble === "full" || mine.trouble === "version")
      return stop(mine.trouble === "full" ? "다른 사람이 먼저 들어간 방입니다" : "두 폰의 게임 버전이 다릅니다. 둘 다 새로고침해 주세요");
    if (mine.trouble === "bye") return stop("상대가 나갔습니다");
    if (!mine.peer) return;
    heard = performance.now();
    if (!known || g !== mine.g || n !== mine.log.length) tell(); // 새로 안 것이 있으면 바로 답한다
    if (playing !== mine.g) startDuel();
    else if (phase === "done" && mine.asked) endDuel();
  };
  try {
    const r = await openRoom(code, hear, (on) => {
      wired = on;
      if (on) tell();
    }, listed ? row : undefined);
    if (match === mine) room = r;
    else r.close();
    tell();
  } catch {
    if (match === mine) stop("서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요");
  }
}

/** 대결을 이어 갈 수 없을 때. 이미 끝난 판이면 결과를 그대로 두고 알리기만 한다 */
function stop(why: string) {
  if (phase === "done") return ui.after(why, ["메뉴로", () => toMenu()], ["", () => {}]);
  phase = "pass";
  ui.clear();
  ui.picker(false);
  scene.follow(false);
  scene.hideBall();
  setCheer(0);
  ui.pass(why, "", "방 목록으로", () => toMenu());
}

function leave() {
  if (match && room) {
    room.send(match.say(true));
    room.close();
  }
  if (match && !saving) history.replaceState(null, "", location.pathname);
  match = room = saving = null;
  scene.setCells(null);
  wired = false;
}

/** 상대가 들어왔거나 둘 다 한 판 더 하기로 했다 */
function startDuel() {
  const m = match!;
  room?.list(); // 목록에 경기 중이라고 보인다
  playing = m.g;
  entered = -1;
  cancels = 3;
  m.pass(m.log.length); // 새로고침하기 전의 결과는 다시 보지 않는다
  turns = [...m.log]; // 새로고침했으면 하던 곳부터
  duel = m.play(turns);
  results = duel.turns.map((t) => t.swing);
  inputs = turns.map((t) => t.swing);
  streak = 0;
  ui.mode(real ? "real" : "duel");
  const them = m.peer!.name;
  if (m.side() === 0) ui.names("나", them);
  else ui.names(them, "나");
  if (duel.pitcher === null) return endDuel();
  if (!m.log.length && !m.thrown) playStart(real ? "duel-real" : "duel", level); // 새로고침해 이어 하는 판은 다시 세지 않는다
  if (m.g || m.log.length || m.thrown) return nextTurn();
  // 처음 만났으면 상대의 얼굴이 드러나는 순간을 잠깐 보여 준다
  phase = "pass";
  wield(m.skins()[1]);
  scene.versus(true, true);
  setCheer(0.6);
  audio.mitt();
  ui.pass("플레이볼", m.side() === 0 ? "먼저 던집니다" : "먼저 칩니다");
  ui.versus(-1);
  setTimeout(() => {
    if (match === m && playing === m.g && phase === "pass" && !m.trouble) nextTurn();
  }, 2400);
}

function nextTurn() {
  const p = duel.pitcher!;
  const m = match!;
  const swap = watched !== watching() && duel.turns.length > 0;
  watched = watching();
  if (real && swap) notice = { text: `공수 교대. ${watched ? "이제 던질 차례입니다" : "이제 칠 차례입니다"}`, until: performance.now() + 3500 };
  const b = m.bats()[1 - p];
  if (b !== held) setLevel("normal", b);
  wield(m.skins()[1 - p]);
  ui.pass("");
  scene.setPlayers(p, watched ? "pitcher" : "batter");
  ready();
  scene.setMeter(0, aim.y, null);
  route = "";
  const walking = stepIn(performance.now());
  if (!watched) {
    if (!walking) {
      phase = "stand";
      guide();
    }
  }
  else if (m.thrown || m.log.length > turns.length) waitSeen();
  else {
    phase = "aim";
    pressed = false;
    lockedAt = 0;
    ui.picker(true, saving ? energy : null);
    if (saving) scene.setCells(hotCells(seed, order().batter));
  }
}

/** 던지기 직전까지는 투수도 타자도 무를 수 있다 */
const canCancel = (now: number) => cancels > 0 && (phase === "sent" || (phase === "windup" && (!watched || now - t0 < 1000)));

function cancel() {
  if (!isDuel) return;
  if (canCancel(performance.now())) {
    cancels--;
    match!.cancel();
    tell();
    notice = { text: watched ? "취소했습니다. 다시 던지세요" : "취소했습니다. 투수가 다시 던집니다", until: performance.now() + 2500 };
    nextTurn();
  } else if (pressed) {
    dropped = true;
    pressed = false;
    lockedAt = 0;
    match!.hold(false);
    tell();
  }
}

/** 코스를 정했지만 구종부터 다시 고른다 */
function repick() {
  if (phase !== "aim" || !lockedAt) return;
  lockedAt = 0;
  match!.hold(false);
  tell();
}

/** 결과를 다 봤다는 버튼 */
function goOn() {
  if (!offered) return;
  if (!isDuel || saving) {
    offered = false; // 같은 판이 두 번 끝나지 않게 한다
    return next(performance.now());
  }
  match!.pass(turns.length);
  tell();
}

/** 손으로 눌러야 다음으로 넘어간다. 대결은 둘 다 눌러야 한다 */
function offer(now: number) {
  if (rush) return next(now);
  if (body) return void (stillFor() > 700 && next(now)); // 폰을 다시 들고 멈추면 다음 공이 온다
  if (minor()) {
    if (!isDuel || saving) return next(now);
    if (!offered) {
      offered = true;
      goOn();
    }
    if (match!.passed(turns.length)[1]) next(now);
    return;
  }
  offered = true;
  ui.hint(false);
  const last = isDuel || real ? duel.pitcher === null : run ? !goesOn(results, balls()) : results.length >= balls();
  const text = last ? "결과 보기" : real ? "다음 타자" : "다음 공";
  if (!isDuel || saving) return ui.next(text);
  const [mine, theirs] = match!.passed(turns.length);
  if (mine && theirs) return next(now);
  ui.next(mine ? "상대를 기다리는 중" : text, mine ? "상대도 눌러야 넘어갑니다" : theirs ? "상대가 기다리고 있습니다" : "", mine);
}

/** 고른 투구 폼. 오버핸드는 적지 않는다 */
const form = () => {
  const a = ui.pitchArm();
  return a === "over" ? {} : { a };
};

/** 코스를 정한 뒤 화면을 눌렀다. 누른 순간이 공을 놓는 순간이다 */
function throwIt(stamp: number) {
  const D = cfg.duel;
  const type = ui.pitchType();
  const power = !!saving && ui.power();
  const ms = ((stamp - lockedAt) % D.meterMs) - D.meterPerfectMs;
  const e = release(ms, saving ? shakeOf(energy, power) : 1);
  if (saving) energy = Math.max(0, energy - cost(power));
  const good = Math.abs(e) <= D.perfectMs * 10;
  audio.tick(good);
  buzz(12);
  notice = { text: good ? "노린 곳으로 던졌습니다" : Math.abs(ms) <= D.perfectMs ? "손이 흔들렸습니다" : ms < 0 ? "빨랐습니다. 공이 빠집니다" : "늦었습니다. 공이 몰립니다", until: performance.now() + 1400 };
  match!.throw({ type, x: Math.round(aim.x * 1000), y: Math.round(aim.y * 1000), e, ...form(), ...(power && { p: 1 as const }) });
  tell();
  waitSeen();
}

function waitSeen() {
  lockedAt = 0;
  scene.setCells(null);
  scene.setRoute(null);
  phase = "sent";
  ui.picker(false);
}

/** 던진 공을 두 폰이 함께 보기 시작한다 */
function meet(now: number): boolean {
  const m = match!;
  const n = turns.length;
  const input = m.log[n]?.pitch ?? m.thrown;
  if (!input || (phase === "sent" && !m.seen(n))) return false;
  current = throwDuel(input, cfg);
  if (phase === "stand" && m.log.length === n) {
    m.watch();
    tell();
  }
  // 던진 쪽은 조금 늦게 따라가며, 상대의 스윙이 도착할 틈을 둔다
  windup(now + (phase === "sent" ? 400 : 0));
  return true;
}

/** 대결 중 한 줄 안내 */
function netLine(now: number) {
  const away = !saving && phase !== "pass" && (!wired || now - heard > 10_000);
  ui.net(
    phase === "done" || phase === "pass" ? "" :
    away ? "연결이 끊겼습니다. 다시 잇는 중입니다" :
    now < notice.until ? notice.text :
    phase === "stand" ? `${match!.peer!.name} 님이 ${match!.theyHold ? "곧 던집니다" : "던질 공을 고르는 중"}` :
    phase === "windup" && !watched ? (boost ? "" : "공이 옵니다. 준비하세요") :
    phase === "sent" ? "상대가 타석을 준비하는 중" : "",
    !watched,
  );
}

function endDuel() {
  phase = "done";
  if (real) scene.setRunners([false, false, false]);
  scene.follow(false);
  scene.hideBall();
  setCheer(0);
  const m = match!;
  scene.versus(true, true);
  const menuAct: Act = ["메뉴로", () => toMenu()];
  if (m.trouble === "bye") ui.after("상대가 나갔습니다", menuAct, ["", () => {}]);
  else if (m.waiting) ui.after("상대의 대답을 기다리는 중입니다", ["한 판 더", () => {}], menuAct, true);
  else ui.after(m.asked ? "상대가 한 판 더 하자고 합니다" : "", ["한 판 더", () => {
    m.again();
    tell();
    endDuel();
  }], menuAct);
  if (real) ui.endReal(inning(), m.side());
  else ui.endDuel(duel as Duel, m.side());
}

const turnNote = (): TurnNote | undefined => {
  const t = isDuel && !real ? duel.turns.at(-1) : undefined;
  return t && { points: t.points, strike: t.strike, mine: !watched };
};

/** 판정을 띄운다. 친 공은 눈으로 다 따라간 뒤에 결과판을 편다 */
/** 해설이 보는 지금 상황 */
function situation(): Situation {
  const last = results.map((r) => r.outcome).lastIndexOf("homerun");
  let row = 0;
  while (results[results.length - 1 - row]?.outcome === "homerun") row++;
  return { n: results.length, homers: results.filter((r) => r.outcome === "homerun").length, streak: row, dry: results.length - 1 - last, left: rush || real || isDuel ? 0 : balls() - results.length };
}
const tellFans = (text: string | null, wait = 0) => { if (settings.cast) ui.cast(text, wait); };

function judge(r: SwingResult, p: Pitch) {
  const first = r.outcome === "homerun" && !isDuel && !load("homered", false) && !Object.values(load<Record<string, { hr: number }>>("best", {})).some((b) => b.hr);
  if (first) save("homered", true);
  ui.verdict(r, streak, p, turnNote(), first);
  if (r.outcome === "homerun") audio.stamp(true);
  if (!real && !rush && !drill) tellFans(after(r, situation(), watched), 1000);
  const t = lastPlay();
  if (t) ui.umpire(t, inning(), isDuel ? (watched ? "them" : "me") : "me");
  if (t && !t.play) scene.setMeter(p.plateX, p.plateY, 0.45); // 공이 지나간 자리
  if (rush) {
    const more = r.outcome === "homerun" ? rushBonus(results.length - 1) : 0;
    clock += more * 1000;
    ui.clock(clock, more > 0);
    return ui.quick(more || streak ? [streak > 1 ? `${streak}연속` : "", `+${rushPoints(streak)}점`, more ? `+${more}초` : ""] : []);
  }
  if (body) {
    const late = Math.round(r.timingMs ?? 0);
    return ui.quick([swing ? `스윙 ${cuts.at(-1)}km/h` : "", r.outcome !== "homerun" && Math.abs(late) > 30 ? `${(Math.abs(late) / 1000).toFixed(2)}초 ${late < 0 ? "빨랐습니다" : "늦었습니다"}` : ""], target < 0 ? "" : line(target, r.outcome));
  }
  if (!r.flight && !minor()) reveal(p);
}

/** 결과판을 펴고 그 순간의 장면을 붙인다 */
function reveal(p: Pitch) {
  ui.open();
  ui.gain(run ? gains(results).at(-1)! : null);
  shoot(p);
}
function shoot(p = current!) {
  scene.snapshot(ui.shot, p.plateX, p.plateY, swing && { x: swing.x / 1000, y: swing.y / 1000 });
}

/** 혼자 하는 9회말은 아무 타순에서나 시작한다 */
const order = () => lineup(inning(), isDuel && !saving ? 0 : seed % 9);

/** 이 사람이 처음 타석에 들어설 때만 조작을 알려 준다 */
const guide = () => ui.hint(duel.turns.every((t) => t.pitcher === (isDuel ? match!.side() : 1)));

/** 실전에서 새 타자가 나올 차례면 걸어 들어오게 한다 */
function stepIn(now: number): boolean {
  const n = duel.turns.length;
  const quiet = (t: RealTurn) => ["ball", "strike", "foul"].includes(t.call);
  if (!real || entered === n || (n && quiet(lastPlay()!))) return false;
  entered = n;
  const s = inning();
  const { batter } = order();
  scene.enter(batter, !watched);
  if (saving) notice = { text: `${batter + 1}번 타자${slugger(batter) ? ". 큰 것을 조심하세요" : ". 파란 칸이 약점입니다"}`, until: now + 3500 };
  if (watched) return false;
  phase = "enter";
  t0 = now;
  ui.hint(false);
  const on = [1, 2, 3].filter((b) => s.bases[b - 1]);
  const arm = ARMS[foe() ? foe().arm ?? "over" : armOf(seed)].name;
  ui.hitter(`${batter + 1}번 타자`, !isDuel && !n ? `상대 투수는 ${arm}입니다` : `${s.outs ? `${s.outs}아웃` : "노아웃"}, ${on.length === 3 ? "만루" : on.length ? `주자 ${on.join(", ")}루` : "주자 없음"}`);
  setCheer(0.3);
  return true;
}
/** 타자가 자리를 잡았다. 누르면 바로 넘어간다 */
function stood(now: number) {
  ui.hitter("");
  guide();
  setCheer(0);
  scene.setView("batter");
  if (isDuel) phase = "stand";
  else windup(now);
}

function windup(now: number) {
  if (dirty && !real && !rush) pitches = makePitches(seed, cfg);
  dirty = false;
  if (run && results.length >= pitches.length) pitches = makePitches(seed, cfg, results.length + 1); // 보너스 공
  ready();
  if (!isDuel && stepIn(now)) return;
  if (!isDuel) current = real ? comPitch(seed, inning(), cfg, foe()) : rush ? rushPitch(seed, results.length, cfg) : drill ? PRACTICE[PRACTICE.length - drill] : pitches[results.length];
  charge(isDuel ? (match!.power ? duelBoost(duel as Duel, look, current!) : null) : powered() ? boostFor(run ? armed : skin(), results.map((r) => r.outcome), current!.plateX) : null);
  ui.force((isDuel ? match!.power : powered()) && !adjusted() ? (isDuel ? look : run ? armed : skin()) : null, boost);
  if (boost) {
    ui.charge(look, boost);
    audio.charge();
  }
  if (!isDuel && drill) {
    ui.hint(true);
    ui.say(spare < 3 ? "맞을 때까지 한 번 더" : `연습 공 ${PRACTICE.length + 1 - drill}/${PRACTICE.length}`);
  } else if (warmed) {
    warmed = false;
    ui.say(`이제 진짜 ${balls()}구`);
  }
  if (!isDuel && !real && !rush && !drill) tellFans(before(situation()), boost ? 900 : 0);
  scene.setArm(current!.arm);
  if (watched) scene.setMeter(current!.plateX, current!.plateY, null); // 포수가 공이 올 곳에 미트를 댄다
  ui.pitched(null);
  phase = "windup";
  t0 = now;
}

function next(now: number) {
  if (isDuel) {
    if (duel.pitcher !== null) return nextTurn();
    const me = saving ? 0 : match!.side(), hr = duel.turns.filter((t) => t.pitcher !== me && t.swing.outcome === "homerun");
    grown = playEnd({ won: duel.winner === me, ...(!saving && { homers: hr.length, best: Math.min(300, Math.max(0, ...hr.map((t) => t.swing.distance))), ...(real && atBats(inning().turns, me)) }) });
    if (saving) return endSave();
    endDuel();
    return pay([duel.winner === match!.side() ? ["승리", Math.round(PAY.duel * (match!.power ? coinRate(skin()) : 1))] : ["끝까지 치기", PAY.play]]);
  }
  if (real ? duel.pitcher !== null : rush ? clock > 0 : run ? goesOn(results, balls()) : results.length < balls()) return windup(now);
  phase = "done";
  charge(null);
  const sum = tally(results);
  grown = playEnd({ homers: sum.homeRuns, best: Math.min(300, sum.best), won: real ? duel.winner === 1 : null, ...(real && atBats(inning().turns, 1)) });
  scene.follow(false);
  scene.hideBall();
  setCheer(0);
  if (real) {
    scene.setRunners([false, false, false]);
    return foe() ? endBoss() : endNinth();
  }
  if (rush) return endRush();
  if (body) return endBody();
  // 랭킹전은 시드와 입력으로 다시 계산한 값을 최종 결과로 쓴다. 혼자 하는 판은 공마다 배트의 능력이 달라 친 대로 센다
  showScore(results.length); // 마지막 공을 탭으로 넘겨도 점수판은 맞춘다
  const tuned = adjusted();
  const g = tuned || !run ? tally(results) : playRanked(seed, inputs, { ...CONFIG, ...levelRules() }, held, able ? armed : undefined);
  ui.end(g, tuned, run ? gains(g.results) : null);
  if (!tuned) pay([["끝까지 치기", PAY.play], homerPay(g.homeRuns), ["랭킹전", run ? PAY.ranked : 0]]);
  if (run) return void report(run, inputs, able ? armed : undefined);
  if (bout) return void hand(bout, inputs);
  save("derbied", true);
  const best = !tuned && keepBest(level, g.homeRuns, g.best);
  // 첫 판은 공이 적으므로 10구로 쳤을 때의 홈런 수로 난이도를 권한다
  ui.after(brief ? "첫 판은 5구였습니다. 다음 판부터 10구입니다" : best ? "이 난이도의 내 최고 기록입니다" : "", [brief ? "10구 치기" : "10구 다시 치기", () => newGame()], ["메뉴로", () => toMenu()], false, tuned ? null : suggest((g.homeRuns * cfg.pitch.count) / balls()));
}

/** 너무 쉽거나 어려웠으면 알맞은 난이도를 권한다 */
function suggest(hr: number): [string, string, () => void] | null {
  const to = nextLevel(level, hr);
  if (!to) return null;
  const name = { easy: "쉬움", normal: "보통", hard: "어려움" }[to];
  const go = () => {
    menu.pick(to);
    setLevel(to);
    newGame();
  };
  return hr > 1 ? [`${name}에 도전하기`, `홈런 하나에 코인 ${PAY.homer[to]}개`, go] : [`${name}으로 쳐 보기`, "공이 느리고 잘 맞습니다", go];
}

/** 홈런으로 받는 코인 */
function homerPay(homers: number): [string, number] {
  const [why, n] = levelPay(level, homers);
  return [why, Math.round(n * (run ? 1 : coinRate(skin())))];
}

/** 방금 끝난 판의 경험치 */
let grown: Grown | null = null;
/** 한 판의 코인과 경험치를 끝 화면에 적는다 */
const pay = (parts: [string, number][]) => {
  const times = coinTimes(site()), ups = grown ? grown.to.level - grown.from.level : 0;
  ui.coins(earn([...parts, [`이벤트 ${times}배`, parts.reduce((s, [, n]) => s + n, 0) * (times - 1)], [`레벨 ${grown?.to.level} 달성`, ups * XP.coins]]));
  if (grown) ui.xp(grown);
  grown = null;
  const made = fresh();
  if (made.length) ui.feat(`${made.length === 1 ? `'${made[0].text}' 달성` : `도전과제 ${made.length}개 달성`}. 보상 받기`, () => toMenu("quests"));
  else if (tasks().some((t) => t.ready)) ui.feat("오늘의 도전 달성. 보상 받기", () => toMenu("daily"));
  else if (stamps().open) ui.feat(`출석 ${stamps().n + 1}일째 도장 찍기`, () => toMenu("daily"));
};

/** 30초 더비의 시간이 다 됐다 */
function endRush() {
  const s = rushScore(results.map((r) => r.outcome));
  const tuned = adjusted();
  ui.endRush({ ...s, best: tally(results).best, balls: results.length });
  if (!tuned) pay([["끝까지 치기", PAY.play], ["홈런 보너스", homerPay(Math.min(s.homeRuns, RUSH.paidHomers))[1]]]);
  const top = !tuned && keepRush(level, s.points, s.homeRuns);
  ui.after(top ? "이 난이도의 내 최고 기록입니다" : "", ["다시 하기", () => newGame()], ["메뉴로", () => toMenu()]);
}

/** 풀스윙 5구가 끝났다 */
function endBody() {
  showScore(results.length);
  const g = tally(results), top = Math.max(0, ...cuts), old = load("swing", { hr: 0, best: 0, kmh: 0 });
  ui.end(g, false);
  pay([["끝까지 치기", PAY.play], homerPay(g.homeRuns)]);
  const best = g.homeRuns > old.hr || (g.homeRuns === old.hr && g.best > old.best);
  const away = ballKind() !== "plain" ? gone(results.map((r) => r.outcome)) : [];
  save("swing", { ...(best ? { hr: g.homeRuns, best: g.best } : old), kmh: Math.max(old.kmh, top) });
  ui.after(
    top ? `${away.length ? `홈런으로 보낸 것: ${away.join(", ")}. ` : ""}가장 빠른 스윙 ${top}km/h${best && g.homeRuns ? ", 내 최고 기록입니다" : ""}` : "휘두른 공이 없습니다",
    ["다시 휘두르기", () => newGame()], ["메뉴로", () => toMenu()], false,
    top ? ["친구한테 도전장 보내기", "내 기록을 이겨 보라고 보냅니다", () => void dare(`나 폰 휘둘러서 ${away.length ? `${away.join(", ")} 날려 버림. ` : ""}홈런 ${g.homeRuns}개, 스윙 ${top}km/h 나왔다. 이겨 봐`)] : null,
  );
}
/** 눈앞의 얼굴을 네 번 때려 날린다. 가만히 있으면 힘이 차고, 가득 찬 순간에 치면 가장 세다 */
function startCombo(now: number) {
  ready();
  scene.setFace(target = victim());
  scene.hang(0);
  combo = { blows: [], sum: 0, stage: 0, at: -1, open: 0, charge: 0, full: 0, need: fillTime(), pulse: 0, early: false, far: 0, side: 0, beat: false, end: false,
    run: load("google", false) && !adjusted() ? startBlow().catch(() => null) : Promise.resolve(null) };
  ui.mode("blow");
  ui.hint(true, true, true);
  blowBoard();
  scene.setPitcher(0);
  phase = "combo";
  t0 = now + 3000; // 폰을 고쳐 쥘 틈
}
const fillTime = () => BLOW.fillMs[0] + Math.random() * (BLOW.fillMs[1] - BLOW.fillMs[0]);
const blowBoard = () => scene.board(["HIT", "POWER", "BEST"], [`${combo!.blows.length}/${BLOW.swings}`, combo!.blows.length ? String(Math.round(powerOf(combo!.blows.at(-1)!) * 100)) : "-", String(Math.round(load<number>("blow", 0)) || "-")]);
/** 폰을 휘둘렀다 */
function bash(c: Cut) {
  const s = combo!, now = performance.now();
  if (phase !== "combo" || !s.open) return;
  if (s.charge < BLOW.least) return; // 자세를 되돌리는 움직임
  const b = { charge: s.charge, late: s.full ? Math.max(0, Math.round(c.at - s.full)) : 0, dps: Math.min(6000, Math.round(c.dps)) }, k = powerOf(b);
  cuts.push(tipKmh(c.dps));
  s.blows.push(b);
  s.at = now;
  s.open = 0;
  s.sum += k;
  ui.gather(null);
  if (s.blows.length === BLOW.swings) return launch(k, now);
  const side = s.blows.length % 2 ? 1 : -1, stage = stageOf(s.sum), at = scene.ballAt().clone();
  scene.bash(k * 1.25, side);
  audio.smack(k * 1.25, s.blows.length);
  if (k > 0.8) audio.slam(true);
  buzz(40 + Math.round(120 * k));
  ui.combo(Math.round(k * 100), "%", true);
  ui.say(wordOf(b));
  blowBoard();
  setCheer(0.5 * k);
  if (!calm()) {
    scene.shake(0.3 + 0.7 * k);
    scene.punch(0.05 + 0.12 * k);
    scene.fx.hit(at.add(new Vector3(side * -0.1, 0, 0.1)), 0.3 + 0.7 * k, look);
  }
  if (stage === s.stage) return;
  s.stage = stage;
  scene.hang(stage);
  if (stage === 2) audio.shatter();
}
/** 마지막 한 방 */
function launch(k: number, now: number) {
  const s = combo!, at = scene.ballAt().clone();
  s.far = blowFar(s.blows);
  s.side = ((7 + (s.far % 5) * 1.6) * (s.far % 2 < 1 ? 1 : -1) * Math.PI) / 180; // 전광판에 가리지 않게 조금 비껴 난다
  from = [at.x, at.y, at.z];
  phase = "launch";
  blowBoard();
  ui.combo(null);
  t0 = now;
  const feel = feelOf("large");
  scene.hurt();
  scene.clearTrail();
  audio.crack(true, bat() === "metal");
  audio.slam(true);
  audio.stamp(true);
  buzz(160, 30, 90, 30, 60);
  if (!calm()) {
    scene.shake(feel.hit * (0.6 + 0.4 * k));
    scene.punch(feel.punch);
    scene.fx.hit(at, feel.spark, look);
  }
}
/** 이번 번을 모으는 동안 */
function fillTick(now: number, gap: number) {
  const s = combo!;
  if (!s.open) {
    if (now < s.at + BLOW.restMs) return;
    Object.assign(s, { open: now, charge: 0, full: 0, need: fillTime(), pulse: 0 });
    ui.combo(null);
    ui.nag(TARGETS[target].nag[s.blows.length]);
  }
  if (!s.full && stillFor() > BLOW.stillMs) {
    s.charge = Math.min(1, s.charge + gap / s.need);
    // 찰수록 촘촘하고 높게 울린다. 화면을 보지 않아도 손과 귀로 안다
    if (s.charge < 1 && s.charge >= s.pulse) {
      audio.fill(s.charge);
      buzz(20 + Math.round(25 * s.charge));
      s.pulse = s.charge + 0.17 - 0.11 * s.charge;
    }
    if (s.charge === 1) {
      s.full = now;
      audio.full();
      buzz(130);
    }
  }
  ui.gather(s.full ? timing(1, now - s.full) : s.charge, !!s.full);
  if (now - s.open < BLOW.waitMs) return;
  s.blows.push(null);
  s.at = now;
  s.open = 0;
  ui.gather(null);
  blowBoard();
  if (s.blows.length === BLOW.swings) return endCombo();
  ui.say(TARGETS[target].miss);
}
function comboTick(now: number, gap: number) {
  const s = combo!, swung = now - s.at;
  if (phase === "combo") {
    const hitting = s.at > 0 && !!s.blows.at(-1) && swung < 420;
    scene.setBat(hitting ? swung / cfg.swing.delayMs : -1, 0.05, 0.9, 0, !hitting || swung < 260);
    if (now < t0) return;
    if (!s.beat) {
      s.beat = true;
      ui.hint(false);
    }
    return fillTick(now, gap);
  }
  const air = flyAir(s.far), gone = s.far >= BLOW.gone, k = Math.min(1, (now - t0 - (calm() ? 0 : 110)) / air);
  scene.setBat(swung / cfg.swing.delayMs, 0.05, 0.9, 0, swung < 260);
  if (k <= 0) return; // 맞는 순간에 잠깐 멈춘다
  if (!s.end) {
    const p = flyPath(s.far, k, s.side, from as [number, number, number], standHeight(Math.max(0, s.far - fenceAt(Math.sin(s.side), -Math.cos(s.side), cfg.park))));
    scene.setBall(p[0], Math.max(0.1, p[1]), p[2]);
    ui.combo(Math.round(Math.hypot(p[0] - from[0], p[2] - from[2])), "m");
    if (now - t0 > 190) scene.follow(true);
    if (k > 0.25) setCheer(1);
    if (!calm() && !gone) scene.fx.wake(scene.ballAt(), look, false);
    if (k >= (gone ? 0.8 : 1)) {
      s.end = true;
      t0 = now - air;
      ui.combo(s.far, "m", true);
      const b = scene.ballAt().clone();
      if (gone) scene.hideBall(); // 구장 밖으로 사라졌다
      const homer = s.far >= BLOW.homer;
      ui.say(gone ? `${TARGETS[target].name}, 구장 밖으로` : homer ? line(target, "homerun") : line(target, "fly"));
      if (homer) {
        audio.fanfare();
        buzz(40, 60, 40, 60, 120);
        if (!calm()) scene.fx.fireworks(b, audio.boom, look);
      }
      if (!calm()) scene.shake(LANDING);
    }
  } else if (now - t0 - air > 2400) endCombo();
}
function endCombo() {
  const s = combo!, top = Math.max(0, ...cuts), who = TARGETS[target].name, old = load<number>("blow", 0), mine = game;
  phase = "done";
  grown = playEnd({}); // 여기서 날린 거리는 경기 기록에 넣지 않는다
  scene.follow(false);
  scene.hideBall();
  setCheer(0);
  ui.endBlow({ who, powers: s.blows.map(powerOf), far: s.far, kmh: top });
  pay([["끝까지 치기", PAY.play], homerPay(s.far >= BLOW.homer ? 1 : 0)]);
  if (!adjusted()) save("blow", Math.max(old, s.far));
  ui.after(
    !s.far ? "" : s.far > old ? "내 최고 기록입니다" : `내 최고 ${old}m`,
    ["다시 치기", () => newGame()], ["메뉴로", () => toMenu()], false,
    s.far ? ["친구한테 도전장 보내기", "내 기록을 이겨 보라고 보냅니다", () => void dare(`나 ${who} ${s.far}m 날렸다. 이겨 봐`)] : null,
  );
  void rankBlow(s, mine);
}
/** 날린 거리를 순위에 올리고 결과 화면에 내 자리를 보인다 */
async function rankBlow(s: NonNullable<typeof combo>, mine: number) {
  const open = () => toMenu("far");
  if (!s.far || adjusted()) return;
  if (!load("google", false)) return ui.seat("구글로 로그인하면 순위에 올라갑니다", "순위 보기", open);
  try {
    const run = await s.run;
    if (!run) throw new Error("이번 기록은 순위에 올리지 못했습니다");
    const { me, next } = await finishBlow(run, s.blows);
    if (mine !== game) return;
    if (me) ui.seat(`이번 주 ${me.rank}위`, next ? `${next.rank}위까지 ${(next.far - me.far + 0.1).toFixed(1)}m` : "지금 1위입니다", open);
  } catch (e) {
    if (mine === game) ui.seat((e as Error).message, "순위 보기", open);
  }
}

/** 풀스윙이 골라진 채로 열리는 주소를 보낸다 */
async function dare(text: string) {
  const url = `${location.origin}/?play=swing`;
  try {
    if (navigator.share) return await navigator.share({ title: "홈런 더비", text, url });
    await navigator.clipboard.writeText(`${text} ${url}`);
    ui.say("복사했습니다");
  } catch { /* 보내지 않고 닫았다 */ }
}

/** 혼자 하는 실전이 끝났다 */
function endNinth() {
  const s = inning();
  const won = s.winner === 1;
  const { streak, best } = adjusted() ? ninth(level) : keepNinth(level, won);
  ui.endReal(s, 1, true);
  if (!adjusted()) pay([won ? ["승리", PAY.win[level]] : ["끝까지 치기", PAY.play]]);
  ui.after(
    won ? `${streak}연승. 다음은 ${streak}점 뒤진 채 시작합니다` : best ? `이 난이도 최고 ${best}연승` : "동점에서 다시 시작합니다",
    [won ? "다음 경기" : "다시 하기", () => newGame()], ["메뉴로", () => toMenu()],
  );
}

function finish(r: SwingResult, to: "flight" | "miss", now: number) {
  debug?.swing(r);
  if (!isDuel && drill) {
    touched ||= !!r.flight;
    // 한 번은 맞혀 보고 시작한다. 끝내 못 맞혀도 붙잡아 두지는 않는다
    if (drill > 1 || touched || !spare) drill--;
    else spare--;
    if (!drill) {
      save(drillKey(), true);
      warmed = true;
    }
    phase = to;
    t0 = now;
    return;
  }
  inputs.push(swing);
  results.push(r);
  if (isDuel) {
    if (!watched && match!.log.length === turns.length) {
      match!.answer(null); // 지켜봤다
      tell();
    }
    turns.push(match!.log[turns.length]);
    duel = match!.play(turns);
  } else if (real) duel = foe() ? stepBoss(inning(), seed, swing, cfg.swing, cfg, foe()) : stepNinth(inning(), seed, swing, cfg.swing, cfg);
  phase = to;
  t0 = now;
  // 대결에서 타자가 바뀌면 연속 홈런도 새로 센다
  const n = results.length - 1;
  const side = cfg.duel.pitchesPerSide;
  if (real) streak = 0;
  else if (isDuel && (n % side === 0 || n >= 2 * side)) streak = 0;
  streak = r.outcome === "homerun" ? streak + 1 : 0;
}

blockZoom();
bindInput(canvas, {
  press(stamp, x, y) {
    if (body) return audio.unlock(); // 폰을 쥔 손이 화면에 닿는다
    if (phase === "enter" && performance.now() - t0 > 250) stood(performance.now());
    if (rush && phase === "flight" && judged) next(performance.now()); // 결과를 봤으면 눌러서 바로 다음 공으로
    if (fetedOn && !opened) fly = Math.max(fly, watchMs(result!)); // 세리머니는 눌러서 넘긴다
    pressed = true;
    dropped = false;
    path = [];
    touch(x, y, stamp);
    // 게이지는 눈이 가 있는 스트라이크존 바로 왼쪽에 세운다
    const [x0, y0] = scene.toPlate(0, 0);
    const k = 100 / (scene.toPlate(100, 0)[0] - x0);
    const Z = cfg.zone;
    gauge = { x: Math.min(innerWidth - 26, (Z.halfWidth - x0) * k + 22), y: (y0 - Z.high) * k, h: (Z.high - Z.low) * k };
    full = false;
    if (phase === "aim") {
      if (lockedAt) {
        dropped = true; // 이 손가락은 던지는 데 썼다. 떼는 것은 따지지 않는다
        return throwIt(stamp);
      }
      match!.hold(true); // 타자 화면의 투수가 글러브를 올린다
      tell();
    }
    audio.unlock();
    if (phase === "idle") windup(performance.now());
  },
  move(dx, dy, x, y, stamp) {
    if (body) return;
    if (phase === "aim") {
      // 투수는 홈을 마주 보므로 화면 오른쪽이 -x다
      const k = scene.metersPerPx() * cfg.duel.aimGain * settings.aim;
      aim.x = clamp(aim.x - dx * k, cfg.duel.aimX);
      aim.y = clamp(aim.y - dy * k, cfg.duel.aimY);
      return;
    }
    if (aiming()) {
      const k = scene.metersPerPx() * cfg.input.aimGain * settings.aim;
      spotAt.x = clamp(spotAt.x + dx * k, cfg.input.aimX);
      spotAt.y = clamp(spotAt.y - dy * k, cfg.input.aimY);
      track(spots, { t: stamp, ...spotAt });
    }
    touch(x, y, stamp);
    hitBall();
  },
  release(stamp, _, x, y) {
    if (body) return;
    audio.unlock(); // 터치는 손을 뗄 때만 소리를 허용하는 브라우저가 있다
    if (!dropped && ui.onCancel(x, y)) cancel();
    pressed = false;
    if (dropped) return;
    if (phase === "aim") lockedAt = stamp;
    else hitBall(stamp);
  },
});

/** 치는 손가락의 자리를 적는다 */
function touch(px: number, py: number, stamp: number) {
  if (phase === "aim") return;
  const [x, y] = scene.toPlate(px, py);
  track(path, { t: stamp, x, y });
  // 헛친 배트를 거두는 동안 손이 더 올라간 것은 다음 스윙이 아니다
  if (air && stamp < air + cfg.input.recoverMs && y >= path[0].y) path = path.slice(-1);
}

/** 이 폰에서 화면과 터치가 늦는 만큼 (ms). 치면서 조금씩 맞춰진다 */
let lag = 0;
/** 휘두를 때와 손을 뗄 때는 늦는 만큼이 달라 따로 기억한다 */
const lagKey = () => (body ? "lagBody" : settings.way === "aim" ? "lagAim" : "lag");
/** 치는 법마다 처음 한 번씩 연습 공을 준다 */
const drillKey = () => (settings.way === "aim" ? "drilledAim" : "drilled");
const readLag = () => void (lag = clamp(Number(load(lagKey(), cfg.input.latencyMs)) || 0, [0, cfg.input.maxLatencyMs]));

/** 지금 배트를 휘두를 수 있는가 */
const batting = () => !watched && (phase === "stand" || phase === "windup" || phase === "pitch");

/** 동그라미를 맞추고 떼는 방식으로 치는 중인가 */
const aiming = () => !body && settings.way === "aim" && batting();

/** 폰을 휘둘렀다. 공이 오기 전에 자세를 잡으며 움직인 것은 스윙이 아니다 */
function swingPhone(c: Cut) {
  if (combo) return bash(c);
  if (!body || phase !== "pitch" || swing) return;
  const at = c.at - t0 - lag;
  if (at < Math.min(250, current!.plateSec * 500)) return;
  cuts.push(tipKmh(c.dps));
  swing = makeSwing(current!, { at, deg: 0, speed: (Math.min(1.25, c.dps / SENSE.full) * cfg.swing.fullSpeed) / cfg.input.power, pull: BODY_BAT.pull }, cfg);
  [aim.x, aim.y] = [swing.x / 1000, swing.y / 1000];
  result = resolveSwing(current!, swing, cfg);
  if (Math.abs(result.timingMs!) < cfg.swing.whiffMs) save(lagKey(), lag = clamp(lag + result.timingMs! * 0.15, [0, cfg.input.maxLatencyMs]));
  ui.hint(false);
}

/** 손가락을 위로 휘둘렀으면 스윙한다. 공이 오기 전에는 몇 번이든 휘두를 수 있다. lifted: 손을 뗀 시각, key: 스페이스바를 누른 시각 */
function hitBall(lifted?: number, key?: number) {
  if (!batting() || swing || body) return;
  const own = settings.way === "aim" && key === undefined; // 스페이스바는 어느 방식이든 공을 따라가 친다
  if (own && (lifted === undefined || phase !== "pitch")) return; // 던지기 전에는 손을 떼도 스윙이 아니다
  const f = key !== undefined ? { at: key, deg: 0, speed: cfg.swing.fullSpeed * 0.75, pull: cfg.input.levelPull }
    : own ? { at: lifted! + cfg.input.aimMs, deg: 0, speed: 0, pull: 0 }
    : readSwing(path, cfg, lifted !== undefined);
  if (!f) return;
  if (air) f.at = Math.max(f.at, air + cfg.input.recoverMs); // 배트를 다 거두기 전에 휘두르면 그만큼 늦다
  const at = f.at - t0 - lag;
  const swingAt = (ms: number) => {
    if (!own) return makeSwing(current!, { ...f, at: ms }, cfg);
    const p = steady(spots, current!, lifted!, cfg);
    [spotAt.x, spotAt.y] = [p.x, p.y];
    return aimSwing(current!, p.x, p.y, ms, cfg);
  };
  if (phase !== "pitch" || again(current!, at, cfg)) {
    if (phase === "pitch" && at >= 0) missed = swingAt(at);
    air = f.at;
    path = path.slice(-1);
    cutAt = performance.now();
    return audio.whoosh();
  }
  swing = swingAt(at);
  if (own) {
    cutAt = performance.now();
    audio.whoosh();
  }
  [aim.x, aim.y] = [swing.x / 1000, swing.y / 1000];
  if (isDuel) {
    match!.answer(swing);
    tell();
  }
  result = resolveSwing(current!, swing, cfg);
  if (Math.abs(result.timingMs!) < 100) save(lagKey(), lag = clamp(lag + result.timingMs! * 0.12, [0, cfg.input.maxLatencyMs]));
  ui.hint(false);
}
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat || !batting()) return;
  e.preventDefault();
  hitBall(undefined, performance.now());
});

/** 배트를 모은 정도를 배트의 자세로 바꾼다 (-2 끝까지 모음, -1 준비, 0 공에 닿음). 헛친 배트는 끝까지 돌았다가 돌아온다 */
function cock(now: number): number {
  const u = now < air && settings.way === "aim" ? drive(now, air) : (now - air) / cfg.swing.delayMs;
  const left = 1 - (now - air) / cfg.input.recoverMs;
  if (air && left > 0) return left > 0.4 ? u : -1;
  const p = path.at(-1);
  if (!pressed || !p || watched) return -1;
  if (settings.way === "aim") return -1 - 0.9 * Math.min(1, (now - path[0].t) / 350); // 누르고 있으면 배트를 당겨 놓는다
  const load = clamp((Math.max(...path.map((q) => q.y)) - p.y) / 0.6, [0, 1]);
  const low = Math.min(...path.filter((q) => q.t > now - 250).map((q) => q.y), p.y);
  const pushed = phase === "pitch" ? clamp((p.y - low) / cfg.input.commit, [0, 1]) : 0;
  return -(1 + load) * (1 - pushed * 0.5);
}

/** 손을 뗀 배트의 자세. 당겨 놓은 데서 고르게 돌아 hit에 공에 닿는다 */
const drive = (now: number, hit: number) => pose * (1 - clamp((now - cutAt) / Math.max(1, hit - cutAt), [0, 1]));

// 버튼을 누를 때와 소리 크기를 바꿀 때 짧게 소리를 낸다. 첫 화면부터 소리가 켜진다
for (const type of ["click", "change"]) document.addEventListener(type, (e) => {
  if (!(e.target as Element).closest(type === "click" ? "button" : "[data-k=volume]")) return;
  audio.unlock();
  audio.tick(type === "change");
});

document.addEventListener("visibilitychange", () => {
  audio.pause(document.hidden);
  // 화면을 벗어났다 오면 던지던 공은 처음부터 다시 던진다
  if (!document.hidden && (phase === "windup" || phase === "pitch")) windup(performance.now());
  if (!document.hidden) {
    room?.wake();
    tell();
  }
});

/** 폰은 뒤로 간 페이지의 3D 화면을 끄기도 한다. 돌아와도 되살아나지 않으면 페이지를 새로 연다 */
const revive = () => void setTimeout(() => {
  if (document.hidden || !scene.renderer.getContext().isContextLost() || Date.now() - load("revived", 0) < REVIVE_MS) return;
  save("revived", Date.now());
  location.reload();
}, 1000);
canvas.addEventListener("webglcontextlost", revive);
document.addEventListener("visibilitychange", revive);
addEventListener("pageshow", revive);

/** 홈 화면에 설치한 앱은 닫아도 예전 페이지를 들고 있다. 새로 배포한 버전이 있으면 첫 화면에서만 페이지를 새로 연다 */
async function freshen() {
  if (!import.meta.env.PROD || document.hidden || phase !== "menu") return;
  try {
    const html = await (await fetch("/", { cache: "no-store" })).text();
    const next = html.match(/\/assets\/index-[\w-]+\.js/)?.[0];
    if (!next || import.meta.url.endsWith(next) || sessionStorage.getItem("next") === next) return;
    if (document.hidden || phase !== "menu" || document.activeElement?.matches("input:not([type])")) return; // 그사이 경기를 시작했거나 닉네임을 쓰는 중이다
    sessionStorage.setItem("next", next); // 새로 열어도 예전 것이 오면 되풀이하지 않는다
    if (menu.entered()) save("revived", Date.now());
    location.reload();
  } catch { /* 인터넷이 끊겼으면 다음에 확인한다 */ }
}
document.addEventListener("visibilitychange", () => void freshen());
addEventListener("pageshow", () => void freshen());

function update(now: number, gap: number) {
  pace = 1;
  const ms = now - t0;
  scene.watchRunners(real && phase === "flight" && !opened);
  scene.setAim(aim.x, aim.y, watched ? ["aim", "sent", "windup", "pitch"].includes(phase) : !swing && ["idle", "stand", "windup", "pitch"].includes(phase) || (phase === "miss" && minor()), phase === "aim");
  const loading = batting() && pressed && !swing && path.length > 0;
  scene.setSwipe(settings.way !== "aim" && batting() && (loading || swing) ? path.filter((p) => p.t > path.at(-1)!.t - 160) : null);
  const own = aiming() && !swing;
  // 배트가 나가는 시간만큼 일찍 떼야 하므로, 원도 그만큼 일찍 겹친다
  const cue = own && phase === "pitch" ? current!.plateSec * 1000 - cfg.input.aimMs : 0;
  const u = cue ? (ms - lag) / cue : 2;
  const goal = u < 1.15 ? guess(current!, Math.max(0, ms), bends[current!.type] ??= bend(current!.type)) : null;
  const on = goal !== null && Math.hypot(goal[0] - spotAt.x, goal[1] - spotAt.y) <= cfg.input.aimLock;
  if (on && !locked && pressed) buzz(12);
  const gone = aiming() && cutAt > 0 && phase === "pitch" && swing !== null && !swung; // 뗀 배트는 공에 닿을 때까지 그 자리에 보인다
  if (!gone) locked = on;
  scene.setSpot(own || gone ? [spotAt.x, spotAt.y] : null, pressed || gone, gone ? locked : on);
  scene.setGoal(goal, Math.max(1, 1 + 1.9 * (1 - u)), Math.abs(ms - lag - cue) < GOOD_MS);
  const drawn = settings.way !== "aim" && loading && !(air && now - air < cfg.input.recoverMs) ? Math.min(1, (Math.max(...path.map((p) => p.y)) - path.at(-1)!.y) / DEEPEST) : 0;
  ui.pull(drawn > 0.04 ? drawn : null, gauge);
  if (drawn === 1 && !full) buzz(10);
  full ||= drawn === 1;
  if (phase === "combo" || phase === "launch") return comboTick(now, gap);
  if (rush && ms > 0 && (phase === "windup" || phase === "pitch" || phase === "miss")) {
    const [was, left] = [clock, Math.max(0, clock - gap)];
    clock = left;
    ui.clock(left);
    if (left < 5000 && Math.ceil(was / 1000) !== Math.ceil(left / 1000)) audio.tick(left > 0);
    if (was > 0 && !left && phase !== "miss") ui.say("마지막 공"); // 이미 던진 공은 끝까지 친다. 홈런이면 시간이 늘어 이어진다
  }
  const windupMs = rush ? RUSH.windupMs : cfg.flow.windupMs + (isDuel ? cfg.flow.duelReadyMs : 0);
  if (!isDuel && phase === "windup") scene.setPitcher(Math.min(ms / windupMs, 0.999));
  if (isDuel) {
    // 상대가 코스를 잡기 시작하면 글러브를 올리고, 다리는 천천히 들었다가 던지는 순간만 제 속도로 움직인다
    const up = phase === "stand" ? match!.theyHold : phase === "aim" ? pressed || lockedAt > 0 : phase === "sent" || phase === "windup";
    raised += ((up ? 0.14 : 0) - raised) * Math.min(1, gap / 130);
    if (phase === "stand" || phase === "aim" || phase === "sent") scene.setPitcher(raised);
    const left = windupMs - ms;
    if (phase === "windup") scene.setPitcher(Math.max(raised, left < 450 ? 1 - left / 1000 : 0.55 * (1 - (left - 450) / 1350)));
    // 상대가 공을 물렀다
    const m = match!;
    if ((phase === "sent" || phase === "windup" || phase === "pitch") && !m.thrown && m.log.length === turns.length) {
      notice = { text: `${m.peer!.name} 님이 취소했습니다`, until: now + 2500 };
      return nextTurn();
    }
    if (phase === "aim" && m.log.length > turns.length) waitSeen(); // 취소보다 상대의 스윙이 먼저였다
    ui.cancel(
      canCancel(now) ? `취소 (${cancels}번 남음)` :
      pressed && phase === "aim" ? "여기서 떼면 취소" : "",
    );
  }
  if (body && phase === "windup" && !counted && ms >= windupMs - current!.plateSec * 1000) {
    counted = true;
    audio.beat(false);
    buzz(25);
  }
  if (phase === "pitch") scene.setPitcher(1 + ms / cfg.flow.windupMs);

  if (isDuel) netLine(now);
  if ((phase === "stand" || phase === "sent") && meet(now)) return; // ms가 지난 단계의 값이라 이번 프레임은 여기까지

  if (phase === "enter" && ms > ENTER_MS) return stood(now);
  if (phase === "menu" || phase === "enter" || phase === "aim" || phase === "sent" || phase === "pass" || phase === "done") {
    scene.setBat(-1, 0, 0, 0, false);
    if (phase === "aim") {
      const D = cfg.duel;
      const k = lockedAt ? Math.max(0, 3.4 - (2.4 * (Math.max(0, now - lockedAt) % D.meterMs)) / D.meterPerfectMs) : null;
      scene.setMeter(aim.x, aim.y, k);
      ui.meter(lockedAt ? (Math.max(0, now - lockedAt) % D.meterMs) / D.meterMs : null, saving ? shakeOf(energy, ui.power()) : 1);
      const key = `${ui.pitchType()} ${ui.pitchArm()} ${aim.x.toFixed(3)} ${aim.y.toFixed(3)}`;
      if (key !== route) {
        route = key;
        const p = throwDuel({ type: ui.pitchType(), x: Math.round(aim.x * 1000), y: Math.round(aim.y * 1000), e: 0, ...form() }, cfg);
        scene.setRoute(p.path, Math.round(p.plateSec * 1000 / DT));
      }
    }
  } else if (phase === "windup" || phase === "idle" || phase === "stand") {
    scene.setBat(cock(now), aim.x, aim.y, 0, !watched);
    if (phase === "windup" && ms >= windupMs) {
      phase = "pitch";
      t0 = now;
      audio.whip();
      if (body) {
        audio.beat(true);
        audio.incoming(current!.plateSec);
        buzz(25);
      }
      if (!calm()) scene.fx.dust(new Vector3(0.5, 0.05, -cfg.pitch.distance - 0.2), 0.5);
    }
  } else if (phase === "pitch") {
    const pitch = current!;
    const plate = pitch.plateSec * 1000;
    // 이미 정해진 스윙이면 그대로 따른다. 던진 쪽은 언제나, 친 쪽은 새로고침한 뒤에 그렇다
    const answer = isDuel ? match!.log[turns.length] : undefined;
    if (answer?.swing && !swing) {
      swing = answer.swing;
      result = resolveSwing(pitch, swing, cfg);
      [aim.x, aim.y] = [swing.x / 1000, swing.y / 1000];
    }
    if (watched && !answer && ms > plate - 160) {
      t0 += gap; // 상대의 답이 늦으면 공을 잡아 두고 기다린다
      return;
    }
    scene.setBall(...at(pitch.path, ms), -ms / 30);
    if (!mitted && ms > plate + 35) {
      mitted = true;
      audio.mitt();
      ui.pitched(pitch, TARGETS[target]?.name);
    }
    if (!swing) {
      const u = cock(now);
      if (now >= air) pose = u;
      scene.setBat(u, aim.x, aim.y, 0, !watched);
    }
    if (swing && result) {
      const contact = swing.t / 10;
      const reach = clamp(at(pitch.path, contact)[2], [-0.7, 0.6]);
      scene.setBat(cutAt && ms < contact ? drive(now, t0 + contact) : (ms - contact) / cfg.swing.delayMs, aim.x, aim.y, result.flight ? reach : 0, !watched);
      if (watched) scene.swingRival((ms - contact) / (ms < contact ? 260 : 160), aim.y);
      if (ms >= contact && !swung) {
        swung = true;
        if (result.flight) {
          const best = perfect(result);
          if (result.solid) {
            audio.crack(best, held === "metal");
            if (best || boost) audio.impact(look);
            if (boost) audio.rattle();
          }
          else audio.thud();
          from = at(pitch.path, contact);
          const feel = feelOf(gradeOf(result.solid, best), !!boost);
          const stop = calm() ? feelOf("small").stop : feel.stop;
          scene.setBall(...from); // 공은 이 프레임에 이미 지나쳐 있다. 맞은 자리로 되돌려 번쩍임과 겹친다
          if (watched) {
            // 중계처럼 홈 쪽 카메라로 바꿔 타구를 쫓는다
            scene.setMeter(0, 0, null);
            scene.setPlayers(duel.pitcher!, "batter");
            scene.follow(false);
          }
          finish(result, "flight", t0 + contact + stop);
          result = field(result, pitch);
          const seen = settle(result.flight!.path, result.flight!.landStep, result.outcome === "homerun", cfg);
          ballPath = seen.path;
          turned = 0;
          landMs = Math.min(seen.touch * DT, cfg.flow.maxFollowMs);
          feted = result.outcome === "homerun" && !rush && !body && !watched ? party() : "";
          judgeMs = calling();
          fly = now - t0;
          loose = false;
          told = watched;
          if (great(result)) audio.slow(0.35);
          scene.clearTrail();
          ui.flight(result, landMs / 1000, pitch);
          ui.pitched(pitch, TARGETS[target]?.name);
          scene.hurt();
          if (body && result.solid) {
            audio.slam(best);
            buzz(...(best ? [120, 30, 70, 30, 40] : [90, 30, 40]));
          } else buzz(feel.buzz);
          if (!calm()) {
            scene.shake(feel.hit);
            scene.punch(feel.punch);
            scene.fx.hit(new Vector3(...from), feel.spark, look, !!boost);
          }
          return;
        }
        if (!cutAt) audio.whoosh(); // 손을 떼 친 스윙은 배트가 나갈 때 이미 냈다
      }
      if (ms > Math.max(contact, plate) + 200) {
        finish(result, "miss", now);
        judge(result, pitch);
        showScore(results.length);
      }
    } else if (ms > plate + cfg.swing.whiffMs + 120) { // 늦은 스윙은 지켜본 공이 아니라 헛스윙이다
      if (missed) {
        // 일찍 헛치고 다시 휘두르지 않았다
        swing = missed;
        swung = true;
        if (isDuel) {
          match!.answer(swing);
          tell();
        }
      }
      const r = result = resolveSwing(pitch, swing, cfg);
      finish(r, "miss", now);
      judge(r, pitch);
      showScore(results.length);
    }
  } else if (phase === "miss") {
    scene.hideBall();
    scene.setBat(swing === missed ? -1 : 9, aim.x, aim.y, 0, swing !== null && !watched);
    if (watched && swing) scene.swingRival(1.6, aim.y);
    if (ms > (minor() ? cfg.flow.callMs : cfg.flow.whiffMs)) offer(now);
  } else if (phase === "flight" && result?.flight) {
    const r = result;
    const f = r.flight!;
    // 맞는 순간에는 배트가 공에 닿자마자 화면 전체를 세운다
    const stuck = fly < 0;
    pace = stuck ? 1 : slowdown(r, fly);
    fly += gap * pace;
    if (stuck && r.solid && !calm() && scene.batThere()) pace = 0.1;
    const ms = fly;
    if (!loose && ms >= 0) {
      loose = true;
      if (r.solid && !calm()) scene.shake(feelOf(gradeOf(true, perfect(r))).leave); // 공이 튀어 나가며 한 번 더 흔들린다
    }
    scene.setPlay(ms);
    if (!mitted && ms >= caught) {
      mitted = true;
      audio.mitt();
    }
    const thrown = mitted ? lastPlay()?.play?.throws.filter((v) => v.by !== v.who && ms >= v.end * 1000).length ?? 0 : 0;
    if (thrown > passes) {
      passes = thrown;
      audio.mitt();
    }
    const wide = 80; // 이때부터 카메라가 공을 따라간다. 더 늦으면 뜬 공이 화면 위로 사라진다
    if (!told && ms > 180) { // 맞는 순간과 튀어 나가는 공을 글자로 가리지 않는다
      told = true;
      ui.contact(r, boost ? `${boost.name}, ${effect(boost)}` : "");
      if (r.solid) audio.stamp(perfect(r));
    }
    const p = at(ballPath, Math.min(Math.max(ms, 0), caught));
    const back = at(ballPath, Math.min(Math.max(ms, 0), caught) - 16);
    const [vx, vz] = [(p[0] - back[0]) / 0.016, (p[2] - back[2]) / 0.016];
    // 날아갈 때는 맞은 대로 돌고, 땅에 닿으면 가는 쪽으로 구르다가 공과 함께 멈춘다. 너무 빠른 회전은 화면에서 거꾸로 보여 막는다
    if (ms > 0) turned += ((gap * pace) / 1000) * (ms < landMs ? clamp(r.backspin * (Math.PI / 30), [-40, 40]) : -Math.min(40, Math.hypot(vx, vz) / 0.08));
    // 실제로 맞은 위치에서 계산상의 출발점으로 짧게 이어 붙인다
    const k = Math.exp(-Math.max(ms, 0) / 60);
    const s = at(f.path, 0);
    scene.setBall(p[0] + (from[0] - s[0]) * k, p[1] + (from[1] - s[1]) * k, p[2] + (from[2] - s[2]) * k, turned, Math.atan2(vx, -vz));
    if (ms < 10) scene.squash(1 - Math.max(0, ms) / 10);
    scene.setBat(Math.max(0, ms) / cfg.swing.delayMs, aim.x, aim.y, clamp(from[2], [-0.7, 0.6]), ms < 260 && !watched);
    if (ms > wide && !fetedOn) scene.follow(true);
    if (feted && !fetedOn && ms > landMs + 1000) {
      fetedOn = true;
      ui.curtain(true);
      scene.cheer(feted, audio.boom);
      setCheer(1);
    }
    if (ms > 0 && !landed && r.solid && !calm() && (boost || perfect(r))) scene.fx.wake(scene.ballAt(), look, !!boost);
    if (!opened && (!landed || r.outcome === "grounder")) ui.trace(ms);
    if (!said && !landed && r.distance > 95 && r.outcome !== "foul" && ms > 1900 && ms < landMs - 700) {
      said = true;
      tellFans(flying(results.length));
    }
    const settled = ms > landMs + 3500; // 결과를 읽는 동안에는 관중이 가라앉는다
    if (r.outcome === "homerun" && ms > 700) setCheer(settled ? 0.2 : 1);
    else if (r.solid && ms > 500) setCheer(settled ? 0 : 0.3);
    if (ms >= judgeMs && !judged) {
      judged = true;
      judge(r, current!);
      showScore(results.length);
      if (lastPlay()?.call === "hit") setCheer(0.7);
    }
    if (ms >= Math.max(landMs, 900) && !landed) {
      landed = true;
      if (r.outcome === "homerun") {
        audio.fanfare();
        buzz(40, 60, 40, 60, 120);
        if (!calm()) scene.lookUp(26);
        if (!calm()) scene.shake(LANDING);
        if (!calm()) scene.fx.fireworks(scene.ballAt(), audio.boom, look);
      } else if (!calm() && landMs >= 900 && landMs < caught && scene.ballAt().y < 0.5) {
        const b = scene.ballAt();
        scene.fx.dust(b.clone().setY(0.05), 1.6, Math.hypot(b.x, b.z) > 30);
      }
    }
    const seen = watchMs(r);
    if (ms > seen && !opened) {
      opened = true;
      ui.curtain(false);
      if (r.outcome === "grounder") ui.trace(Infinity);
      if (!minor() && !rush && !body) reveal(current!);
    }
    if (ms > seen + cfg.flow.resultMs) offer(now);
  }
}

/** 수비수와 주자를 움직이고, 잡힌 타구는 거기서 끊는다. 비거리는 그대로다 */
function field(r: SwingResult, pitch: Pitch): SwingResult {
  const f = r.flight!;
  const play: Play | null | undefined = lastPlay()?.play;
  // 홈런 더비에서는 보여 주기만 한다. 대결에서 점수가 나는 장타는 떨어진 뒤에 잡는다
  const long = isDuel && pointsFor(r, isStrike(pitch, cfg), cfg) > 0;
  const grab = play ? play.grab : real || r.outcome === "homerun" || r.outcome === "foul" ? null : chase(f.path, 7, long ? f.landStep : 0);
  const [x, z] = [f.path[f.landStep * 3], f.path[f.landStep * 3 + 2]];
  const d = Math.hypot(x, z);
  const to = Math.min(d, fenceAt(x, z, cfg.park) - 1.6) / d;
  scene.play(grab, r.outcome === "foul" ? null : [x * to, z * to], play);
  if (play) scene.run(play);
  caught = grab ? grab.sec * 1000 : Infinity;
  mitted = false;
  passes = 0;
  if (!grab) return r;
  const step = Math.round(caught / DT);
  return { ...r, flight: { ...f, path: f.path.slice(0, step * 3 + 3), landStep: Math.min(f.landStep, step) } };
}

/** 판정이 나는 시각 (ms). 실전의 땅볼은 송구가 루에 닿을 때, 안타는 타자가 루에 닿거나 공이 앞질러 갈 때 */
function calling(): number {
  if (rush && result!.outcome !== "homerun") return Math.min(Math.max(landMs, 900), 2000); // 담장을 못 넘는 타구는 다 기다리지 않는다
  const p = lastPlay()?.play;
  if (!p || !p.grab || p.fly) return Math.max(landMs, 900);
  return p.at * 1000;
}

/** 관중이 숨을 멈출 만한 타구인가 */
const great = (r: SwingResult) => !calm() && (r.outcome === "homerun" || barrel(r) || (perfect(r) && r.outcome !== "foul"));

/** 타구 시각 ms에서의 재생 속도. 홈런이면 담장을 넘는 순간에 느려진다 */
function slowdown(r: SwingResult, ms: number): number {
  if (calm() || r.outcome !== "homerun") return 1;
  const k = Math.abs(ms - (landMs - 350)) / 450; // 관중석에 떨어지기 직전
  return k < 1 ? 0.45 + 0.55 * k * k : 1;
}

/** 결과판이 공을 가리지 않고 기다리는 시간 (ms). 땅볼은 구르는 모습을, 나머지는 떨어진 뒤까지 보여 준다 */
function watchMs(r: SwingResult): number {
  if (body) return Math.max(judgeMs, 900) + (r.outcome === "homerun" ? 2200 : 1100);
  if (rush) return judgeMs + (r.outcome === "homerun" ? 900 : 200);
  const p = lastPlay()?.play;
  if (p && r.outcome !== "homerun") return Math.max(judgeMs + 1300, ((p.throws.at(-1)?.end ?? 0) + 0.5) * 1000); // 송구가 글러브에 들어갈 때까지 본다
  if (r.outcome === "grounder") return Math.max(1500, Math.min((r.flight!.path.length / 3 - 1) * DT, 3500));
  return Math.max(1500, landMs + (r.outcome === "homerun" ? (feted ? 1000 + CHEER_SEC * 1000 : 1800) : r.outcome === "foul" ? 600 : 1300));
}

/** 다음 장부터 쓸 화질. 0이면 그대로 */
let sharper = 0;
let last = performance.now();
let shown = false; // 로딩 화면 뒤에서는 그리지 않는다. 그리면 로딩 화면이 끊긴다
let frames = 0;
let frameSum = 0;
// 촘촘한 화면을 1배까지 낮추면 눈에 띄게 흐려진다. 1.5배 밑으로는 내리지 않는다
let tuner = createTuner(scene.pixelRatio(), Math.min(1.5, scene.pixelRatio()), window.boot?.tick());

requestAnimationFrame(function frame(now) {
  requestAnimationFrame(frame); // 한 번 오류가 나도 화면이 멈추지 않게 먼저 부른다
  const gap = now - last;
  last = now;
  update(now, Math.min(gap, 100));
  cheer += (cheerTo - cheer) * Math.min(1, gap / 250);
  scene.setCheer(calm() ? 0 : cheer);
  if (!shown) return;
  if (sharper) scene.setPixelRatio(sharper); // 그린 뒤에 바꾸면 화면이 지워져 한 장이 깜빡인다
  sharper = 0;
  scene.render(Math.min(gap, 50) / 1000, pace);
  if (gap < 200) {
    frameSum += gap;
    if (++frames === 30) {
      debug?.fps((1000 * frames) / frameSum);
      const ratio = last < 3000 ? null : tuner(frameSum / frames); // 로딩 직후의 끊김은 세지 않는다
      if (ratio) sharper = ratio;
      frames = frameSum = 0;
    }
  }
});

applySettings();
reduced.addEventListener("change", applySettings);
toMenu();
void menu.refresh();
void menu.sync(true);
countStay();
// 초대 링크로 들어왔다. 소리를 켜려면 한 번 눌러야 하므로 바로 시작하지 않는다
const summoned = params.get("club");
if (summoned && /^\d{4,6}(\.[0-9a-f]{0,32})?$/.test(summoned)) {
  save("clubInvite", summoned);
  history.replaceState(null, "", location.pathname);
  if (menu.entered()) menu.show("home");
}
const invited = params.get("room");
if (isRoom(invited)) enter(invited, history.state?.role === 0 ? 0 : 1, params.get("mode") === "real" ? "real" : "derby", params.get("power") === "1", true, history.state?.listed ?? null);

// 선수 모델과 글꼴이 오고 첫 장면을 두 번 그린 뒤에 로딩 화면을 걷는다. 처음 그릴 때의 끊김이 그 뒤에 숨는다
void Promise.all([peopleReady(), Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 3000))])]).then(async () => {
  await scene.warm();
  shown = true;
  requestAnimationFrame(() => requestAnimationFrame(() => window.boot?.(1)));
}, () => window.boot?.(-1));

// 개발 서버에서 자동 확인할 때만 쓴다 (빌드에서는 빠진다)
if (import.meta.env.DEV)
  Object.assign(window, { derby: () => ({ phase, menu, combo, t0, n: results.length, pitches, aim, inputs, results, landed, clock, fly, cfg, duel, turns, current, scene, seed, run, level, match, watched, still: () => (tuner = () => null) }) });
