import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import { Vector3 } from "three";
import * as audio from "./audio";
import * as api from "./api";
import { CONFIG, LEVELS, swingWith, type BatKind, type Level } from "./config";
import { createDebug } from "./debug";
import { bindInput, blockZoom } from "./input";
import { barrel, resolveSwing, type SwingInput, type SwingResult } from "./sim/contact";
import { playDuel, throwDuel, type Duel, type PitchInput, type Turn } from "./sim/duel";
import { playGame, tally } from "./sim/game";
import { makePitches, type Pitch } from "./sim/pitch";
import { createMenu, keepBest, record } from "./menu";
import { bat, settings } from "./store";
import { createUi, perfect, PITCH_NAME, PLAYER, type Act, type TurnNote } from "./ui";
import { createScene } from "./view/scene";
import { standHeight } from "./view/stadium";
import { fenceAt } from "./sim/flight";

const params = new URLSearchParams(location.search);
const cfg = structuredClone(CONFIG);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const calm = () => settings.calm || reduced.matches;
const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
const scene = createScene(canvas, cfg);
const root = document.querySelector<HTMLElement>("#ui")!;
const ui = createUi(root, () => toMenu());
let base = JSON.stringify(cfg); // 이번 난이도의 원래 수치
const adjusted = () => JSON.stringify(cfg) !== base;

// 수치를 바꾸면 다음 공부터 적용된다
let dirty = false;
const debug = params.get("debug") === "1"
  ? createDebug(cfg, () => void (dirty = true))
  : null;

// pass: 폰을 넘기는 중, aim: 투수가 코스를 잡는 중 (둘 다 1대1 대결에서만)
type Phase = "menu" | "idle" | "pass" | "aim" | "windup" | "pitch" | "flight" | "miss" | "done";
let phase: Phase = "menu";
let t0 = 0; // 현재 단계가 시작된 시각 (ms)
let seed = 0;
let pitches: Pitch[] = [];
let inputs: (SwingInput | null)[] = [];
let results: SwingResult[] = [];
let swing: SwingInput | null = null;
let result: SwingResult | null = null;
let swung = false; // 배트가 공 위치를 지났는가
let landMs = 0;
let landed = false;
let said = false; // 이 타구에 중계 멘트를 했는가
let mitted = false; // 지나간 공이 미트에 꽂혔는가
let streak = 0; // 이어진 홈런 수
let from: [number, number, number] = [0, 0, 0]; // 실제로 맞은 위치
let cheer = 0;
let cheerTo = 0;
let pressed = false;
let pressedAt = 0;

let isDuel = false;
let level: Level = "normal";
let held: BatKind = "standard"; // 이번 판에 쥔 배트
let fly = 0; // 타구가 날아간 시간 (ms). 슬로모션 때 천천히 흐른다
let pace = 1;
let run: string | null = null; // 랭킹전이면 서버가 준 판 번호
let game = 0; // 늦게 온 서버 응답이 다음 판의 화면을 바꾸지 않게 한다
let turns: Turn[] = [];
let duel: Duel = playDuel([], cfg);
let thrown: PitchInput | null = null;
let current: Pitch | null = null; // 지금 던지는 공
const aim = { x: 0, y: 0 };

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

function showScore(n: number) {
  if (isDuel) {
    const side = cfg.duel.pitchesPerSide;
    const turn = n > 2 * side ? "동점 승부" : `${n > side ? 2 : 1}회 ${((n - 1) % side) + 1}/${side}구`;
    const half = Math.floor((n - 1) / side) * side;
    ui.duel(duel, turn, duel.turns.slice(half).map((t) => t.swing.outcome), side);
    scene.board(["A", "BALL", "B"], [String(duel.score[0]), String(n), String(duel.score[1])]);
    return;
  }
  const g = tally(results);
  ui.score(results.map((r) => r.outcome), cfg.pitch.count, g.homeRuns, g.best);
  scene.board(["BALL", "HR", "BEST"], [String(n), String(g.homeRuns), g.best ? String(Math.round(g.best)) : "-"]);
}

const menu = createMenu(root, {
  solo(l) {
    if (l !== level) setLevel(l);
    newGame("solo");
  },
  ranked(id, s) {
    setLevel("normal");
    newGame("rank", id, s);
  },
  duel() {
    setLevel("normal");
    newGame("duel");
  },
  changed: applySettings,
  board: showChampion,
});

function setLevel(l: Level, b = held) {
  level = l;
  held = b;
  // 디버그 슬라이더가 안쪽 객체를 붙들고 있으므로 묶음째 갈지 않고 값만 되돌린다
  for (const [k, v] of Object.entries(structuredClone(CONFIG))) Object.assign(cfg[k as keyof typeof cfg], v);
  Object.assign(cfg.pitch, LEVELS[l].pitch);
  Object.assign(cfg.swing, LEVELS[l].swing);
  Object.assign(cfg.swing, swingWith(cfg.swing, b));
  base = JSON.stringify(cfg);
}

/** 이번 난이도의 원래 수치. 배트는 재계산하는 쪽에서 입힌다 */
const levelRules = () => ({ pitch: { ...CONFIG.pitch, ...LEVELS[level].pitch }, swing: { ...CONFIG.swing, ...LEVELS[level].swing } });

function applySettings() {
  if (bat() !== held) {
    setLevel(level, bat());
    scene.useBat(held);
  }
  audio.volume(settings.volume);
  document.documentElement.classList.toggle("calm", settings.calm);
  scene.drift(!calm());
}

/** 지난주 1등을 전광판에 올린다. 아직 없으면 이번 주 선두를 올린다 */
let hero = { title: "주간 랭킹전", name: "홈런 더비", detail: "첫 1등의 자리가 비어 있습니다" };
function showChampion(b: api.Board) {
  const r = b.champion ?? b.top[0];
  if (r) {
    hero = { title: b.champion ? "지난주 1등" : "이번 주 선두", name: r.name, detail: record(r) };
    scene.ribbon(`${b.champion ? "지난주 1등" : "이번 주 선두"} ${r.name}`);
  }
  if (phase === "menu") scene.hero(hero);
}

function toMenu(screen: "home" | "rank" = "home") {
  game++;
  phase = "menu";
  swing = result = null;
  setCheer(0);
  ui.mode(null);
  ui.clear();
  scene.fx.clear();
  scene.setAlone("menu");
  scene.follow(false);
  scene.hideBall();
  scene.hero(hero);
  menu.show(screen);
}

/** 랭킹전 기록을 보내고 순위를 알린다 */
async function report(id: string, sent: (SwingInput | null)[]) {
  const mine = game;
  const board: Act = ["순위 보기", () => toMenu("rank")];
  const again: Act = ["다시 도전하기", () => void menu.challenge()];
  ui.after("기록을 보내는 중입니다", again, board, true);
  try {
    const b = await api.finish(id, sent, held);
    menu.take(b);
    if (mine === game) ui.after(b.me ? `이번 주 ${b.me.rank}위. 내 최고 기록은 ${record(b.me)}` : "", again, board);
  } catch (e) {
    if (mine === game) ui.after((e as Error).message, ["다시 보내기", () => void report(id, sent)], board);
  }
}

function newGame(mode: "solo" | "rank" | "duel", id: string | null = null, given?: number) {
  game++;
  isDuel = mode === "duel";
  run = id;
  audio.unlock();
  const fixed = params.get("seed");
  seed = given ?? (fixed && /^\d+$/.test(fixed) ? Number(fixed) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0]);
  pitches = makePitches(seed, cfg);
  debug?.seed(seed);
  inputs = [];
  results = [];
  streak = 0;
  ui.mode(isDuel ? "duel" : "alone");
  if (isDuel) {
    turns = [];
    duel = playDuel([], cfg);
    toPitcher();
  } else {
    scene.setAlone("batter");
    windup(performance.now() + 700); // 타석에 들어설 틈
  }
}

function ready() {
  swing = result = null;
  swung = landed = mitted = said = false;
  scene.heat(false);
  scene.fx.clear();
  setCheer(0);
  if (!pressed) [aim.x, aim.y] = cfg.input.aimStart;
  scene.follow(false);
  scene.hideBall();
  ui.clear();
  showScore(results.length + 1);
}

/** 투수에게 폰을 넘긴다 */
function toPitcher() {
  const p = duel.pitcher!;
  scene.setPlayers(p, "pitcher");
  ready();
  scene.setPitcher(0);
  scene.setMeter(0, aim.y, null);
  phase = "pass";
  ui.hint(false);
  ui.pass(`${PLAYER[p]} 투수`, `${PLAYER[1 - p]}에게 보이지 않게 폰을 들고 구종을 고르세요`, "마운드에 서기", () => {
    audio.unlock();
    phase = "aim";
    ui.picker(true);
  });
}

/** 타자에게 폰을 넘긴다 */
function toBatter(input: PitchInput) {
  const p = duel.pitcher!;
  thrown = input;
  current = throwDuel(input, cfg);
  ui.picker(false);
  scene.setPlayers(p, "batter");
  scene.setMeter(0, 0, null);
  ready();
  scene.setPitcher(0);
  phase = "pass";
  ui.pass(`${PLAYER[1 - p]} 타자`, "누른 채 조준하고, 공이 올 때 손을 떼면 스윙합니다", "타석에 서기", () => {
    audio.unlock();
    windup(performance.now());
  });
}

const turnNote = (): TurnNote | undefined => {
  const t = isDuel ? duel.turns.at(-1) : undefined;
  return t && { pitch: `${PITCH_NAME[t.pitch.type]} ${t.pitch.kmh.toFixed(0)}km/h`, points: t.points, strike: t.strike };
};

function windup(now: number) {
  if (dirty) pitches = makePitches(seed, cfg);
  dirty = false;
  ready();
  if (!isDuel) current = pitches[results.length];
  phase = "windup";
  t0 = now;
}

function next(now: number) {
  if (isDuel && duel.pitcher !== null) return toPitcher();
  if (isDuel) {
    phase = "done";
    scene.follow(false);
    scene.hideBall();
    setCheer(0);
    ui.after("", ["다시 대결", () => newGame("duel")], ["메뉴로", () => toMenu()]);
    return ui.endDuel(duel);
  }
  if (results.length < cfg.pitch.count) return windup(now);
  phase = "done";
  scene.follow(false);
  scene.hideBall();
  setCheer(0);
  // 시드와 입력으로 다시 계산한 값을 최종 결과로 쓴다. 도중에 수치를 바꾼 판은 재계산할 수 없다.
  showScore(results.length); // 마지막 공을 탭으로 넘겨도 점수판은 맞춘다
  const tuned = adjusted();
  const g = tuned ? tally(results) : playGame(seed, inputs, { ...CONFIG, ...levelRules() }, held);
  ui.end(g, tuned);
  if (run) return void report(run, inputs);
  const best = !tuned && keepBest(level, g.homeRuns, g.best);
  ui.after(best ? "이 난이도의 내 최고 기록입니다" : "", ["10구 다시 치기", () => newGame("solo")], ["메뉴로", () => toMenu()]);
}

function finish(r: SwingResult, to: "flight" | "miss", now: number) {
  inputs.push(swing);
  debug?.swing(r);
  results.push(r);
  if (isDuel) {
    turns.push({ pitch: thrown!, swing });
    duel = playDuel(turns, cfg);
  }
  phase = to;
  t0 = now;
  // 대결에서 타자가 바뀌면 연속 홈런도 새로 센다
  const n = results.length - 1;
  const side = cfg.duel.pitchesPerSide;
  if (isDuel && (n % side === 0 || n >= 2 * side)) streak = 0;
  streak = r.outcome === "homerun" ? streak + 1 : 0;
}

/** 진동을 지원하는 폰에서만 (iOS 브라우저는 지원하지 않는다) */
const buzz = (...ms: number[]) => void (settings.vibrate && !calm() && navigator.vibrate?.(ms));

blockZoom();
bindInput(canvas, {
  press(stamp) {
    pressed = true;
    pressedAt = stamp;
    audio.unlock();
    if (phase === "idle") windup(performance.now());
  },
  move(dx, dy) {
    if (phase === "aim") {
      // 투수는 홈을 마주 보므로 화면 오른쪽이 -x다
      const k = scene.metersPerPx() * cfg.duel.aimGain * settings.aim;
      aim.x = clamp(aim.x - dx * k, cfg.duel.aimX);
      aim.y = clamp(aim.y - dy * k, cfg.duel.aimY);
      return;
    }
    if (swing || (phase !== "windup" && phase !== "pitch")) return;
    const k = scene.metersPerPx() * cfg.input.aimGain * settings.aim;
    aim.x = clamp(aim.x + dx * k, cfg.input.aimX);
    aim.y = clamp(aim.y - dy * k, cfg.input.aimY);
  },
  release(stamp, heldMs) {
    pressed = false;
    audio.unlock(); // 터치는 손을 뗄 때만 소리를 허용하는 브라우저가 있다
    if (phase === "aim") {
      if (heldMs < 250) return; // 잘못 스친 탭
      const e = Math.round(((heldMs % cfg.duel.meterMs) - cfg.duel.meterPerfectMs) * 10);
      audio.tick(Math.abs(e) <= cfg.duel.perfectMs * 10);
      buzz(12);
      toBatter({ type: ui.pitchType(), x: Math.round(aim.x * 1000), y: Math.round(aim.y * 1000), e });
    } else if (phase === "pitch" && !swing) {
      const t = Math.round((stamp - t0 - cfg.input.latencyMs) * 10);
      if (t < 0) return;
      swing = { t, x: Math.round(aim.x * 1000), y: Math.round(aim.y * 1000) };
      result = resolveSwing(current!, swing, cfg);
      ui.hint(false);
    } else if ((phase === "flight" || phase === "miss") && heldMs < 300 && performance.now() - t0 > 350) {
      next(performance.now());
    }
  },
});

document.addEventListener("visibilitychange", () => {
  audio.pause(document.hidden);
  // 화면을 벗어났다 오면 던지던 공은 처음부터 다시 던진다
  if (!document.hidden && (phase === "windup" || phase === "pitch")) windup(performance.now());
});

function update(now: number, gap: number) {
  pace = 1;
  const ms = now - t0;
  scene.setAim(aim.x, aim.y, !swing && ["idle", "windup", "pitch", "aim"].includes(phase));
  const windupMs = cfg.flow.windupMs + (isDuel ? cfg.flow.duelReadyMs : 0);
  scene.setLamp(phase === "windup" && ms > windupMs - 450);
  if (isDuel && phase === "windup") scene.setPitcher(1 + (ms - windupMs) / cfg.flow.windupMs);
  if (isDuel && phase === "pitch") scene.setPitcher(1 + ms / cfg.flow.windupMs);

  if (phase === "menu" || phase === "aim" || phase === "pass" || phase === "done") {
    scene.setBat(-1, 0, 0, 0, false);
    if (phase === "aim") {
      const D = cfg.duel;
      const k = 3.4 - (2.4 * ((now - pressedAt) % D.meterMs)) / D.meterPerfectMs;
      scene.setMeter(aim.x, aim.y, pressed ? Math.max(0, k) : null);
      scene.setPitcher(0);
    }
  } else if (phase === "windup" || phase === "idle") {
    scene.setBat(-1, aim.x, aim.y, 0);
    if (phase === "windup" && ms >= windupMs) {
      phase = "pitch";
      t0 = now;
      if (isDuel) audio.whip();
      else audio.thump();
      if (isDuel && !calm()) scene.fx.dust(new Vector3(0.5, 0.05, -cfg.pitch.distance - 0.2), 0.5);
    }
  } else if (phase === "pitch") {
    const pitch = current!;
    const plate = pitch.plateSec * 1000;
    scene.setBall(...at(pitch.path, ms), -ms / 30);
    if (!mitted && ms > plate + 35) {
      mitted = true;
      audio.mitt();
    }
    if (swing && result) {
      const contact = swing.t / 10 + cfg.swing.delayMs;
      const reach = clamp(at(pitch.path, contact)[2], [-0.7, 0.6]);
      scene.setBat((ms - contact) / cfg.swing.delayMs, aim.x, aim.y, result.flight ? reach : 0);
      if (ms >= contact && !swung) {
        swung = true;
        if (result.flight) {
          const best = perfect(result);
          if (result.solid) audio.crack(best, held === "metal");
          else audio.thud();
          from = at(pitch.path, contact);
          const stop = calm() ? 0 : cfg.flow.hitStopMs * (best ? 1.6 : result.solid ? 1 : 0.4);
          landMs = landing(result);
          finish(result, "flight", t0 + contact + stop);
          fly = now - t0;
          if (great(result)) {
            audio.slow(1.3);
            scene.closeUp(new Vector3(...from));
          }
          scene.clearTrail();
          scene.heat(result.solid);
          ui.contact(result);
          ui.flight(result, landMs / 1000, turnNote());
          buzz(result.solid ? 35 : 12);
          if (!calm()) {
            scene.shake(best ? 0.034 : result.solid ? 0.02 : 0.006);
            scene.punch(best ? 0.14 : result.solid ? 0.08 : 0.02);
            scene.fx.hit(new Vector3(...from), best ? 1 : result.solid ? 0.6 : 0.12);
          }
          return;
        }
        audio.whoosh();
      }
      if (ms > Math.max(contact, plate) + 200) {
        finish(result, "miss", now);
        ui.verdict(result, streak, turnNote());
        showScore(results.length);
      }
    } else if (ms > plate + cfg.swing.whiffMs) {
      const r = resolveSwing(pitch, null, cfg);
      finish(r, "miss", now);
      ui.verdict(r, streak, turnNote());
      showScore(results.length);
    }
  } else if (phase === "miss") {
    scene.hideBall();
    scene.setBat(1.6, aim.x, aim.y, 0, swing !== null);
    if (ms > cfg.flow.whiffMs) next(now);
  } else if (phase === "flight" && result?.flight) {
    const r = result;
    const f = r.flight!;
    pace = fly < 0 ? 1 : slowdown(r, fly);
    fly += gap * pace;
    const ms = fly;
    const wide = great(r) ? 60 : 180; // 이때부터 카메라가 공을 따라간다
    if (ms > wide) scene.closeUp(null);
    const p = at(f.path, Math.min(Math.max(ms, 0), r.outcome === "homerun" ? landMs : Infinity));
    // 실제로 맞은 위치에서 계산상의 출발점으로 짧게 이어 붙인다
    const k = Math.exp(-Math.max(ms, 0) / 60);
    const s = at(f.path, 0);
    scene.setBall(p[0] + (from[0] - s[0]) * k, p[1] + (from[1] - s[1]) * k, p[2] + (from[2] - s[2]) * k, ms / 25);
    if (ms < 10) scene.squash(1 - Math.max(0, ms) / 10);
    scene.setBat(Math.max(0, ms) / cfg.swing.delayMs, aim.x, aim.y, clamp(from[2], [-0.7, 0.6]), ms < 260);
    if (ms > wide) scene.follow(true);
    if (!landed) ui.trace(ms / landMs);
    if (!said && !landed && r.distance > 95 && r.outcome !== "foul" && ms > 1500 && ms < landMs - 700) {
      said = true;
      ui.say(["큰 타구, 담장 쪽으로", "뻗어 갑니다", "외야 깊숙이 날아갑니다"][results.length % 3]);
    }
    if (r.outcome === "homerun" && ms > 700) setCheer(1);
    else if (r.solid && ms > 500) setCheer(0.3);
    if (ms >= landMs && !landed) {
      landed = true;
      ui.verdict(r, streak, turnNote());
      showScore(results.length);
      if (r.outcome === "homerun") {
        audio.fanfare();
        buzz(40, 60, 40, 60, 120);
        if (!calm()) scene.lookUp(26);
        if (!calm()) scene.fx.fireworks(scene.ballAt(), audio.boom);
      } else if (!calm()) {
        const b = scene.ballAt();
        scene.fx.dust(b.clone().setY(0.05), 1.6, Math.hypot(b.x, b.z) > 30);
      }
    }
    if (ms > Math.max(landMs, 900) + cfg.flow.resultMs * (r.outcome === "homerun" ? 1.7 : 1)) next(now);
  }
}

/** 슬로모션을 보여 줄 만한 타구인가 */
const great = (r: SwingResult) => !calm() && (r.outcome === "homerun" || barrel(r) || (perfect(r) && r.outcome !== "foul"));

/** 타구 시각 ms에서의 재생 속도. 맞는 순간과, 홈런이면 담장을 넘는 순간에 느려진다 */
function slowdown(r: SwingResult, ms: number): number {
  if (!great(r)) return 1;
  if (ms < 200) return 0.05 + 0.95 * Math.max(0, (ms - 40) / 160) ** 1.5;
  if (r.outcome !== "homerun") return 1;
  const k = Math.abs(ms - (landMs - 350)) / 450; // 관중석에 떨어지기 직전
  return k < 1 ? 0.3 + 0.7 * k * k : 1;
}

/** 타구가 땅이나 관중석에 닿는 시각 (ms) */
function landing(r: SwingResult): number {
  const f = r.flight!;
  if (f.homeRun) {
    for (let i = 0; i < f.landStep; i++) {
      const [x, y, z] = [f.path[i * 3], f.path[i * 3 + 1], f.path[i * 3 + 2]];
      const over = Math.hypot(x, z) - fenceAt(x, z, cfg.park);
      if (over > 2 && y < standHeight(over) + 0.5) return i * DT;
    }
  }
  return Math.min(f.landStep * DT, cfg.flow.maxFollowMs);
}

let last = performance.now();
let frames = 0;
let frameSum = 0;
let tried: { ratio: number; avg: number } | null = null;
let tuning = true;
let slow = 0; // 연달아 느렸던 횟수

/** 두 번 연달아 느리면(로딩 직후의 끊김은 제외) 해상도를 한 단계 낮춘다. 효과가 없으면(기기가 30fps로 제한한 경우 등) 되돌리고 멈춘다. */
function tune(avg: number) {
  if (!tuning || last < 3000) return;
  slow = avg > 19 ? slow + 1 : 0;
  if (tried && avg > tried.avg * 0.93) {
    scene.setPixelRatio(tried.ratio);
    tuning = false;
  } else if (slow > 1 && scene.pixelRatio() > 1) {
    slow = 0;
    tried = { ratio: scene.pixelRatio(), avg };
    scene.setPixelRatio(Math.max(1, tried.ratio * 0.8));
  } else {
    tried = null;
  }
}

requestAnimationFrame(function frame(now) {
  const gap = now - last;
  last = now;
  update(now, Math.min(gap, 100));
  cheer += (cheerTo - cheer) * Math.min(1, gap / 250);
  scene.setCheer(calm() ? 0 : cheer);
  scene.render(Math.min(gap, 50) / 1000, pace);
  if (gap < 200) {
    frameSum += gap;
    if (++frames === 60) {
      debug?.fps((1000 * frames) / frameSum);
      tune(frameSum / frames);
      frames = frameSum = 0;
    }
  }
  requestAnimationFrame(frame);
});

applySettings();
reduced.addEventListener("change", applySettings);
toMenu();
void menu.refresh();

// 개발 서버에서 자동 확인할 때만 쓴다 (빌드에서는 빠진다)
if (import.meta.env.DEV)
  Object.assign(window, { derby: () => ({ phase, t0, n: results.length, pitches, aim, inputs, results, landed, cfg, duel, turns, current, scene, seed, run, level, still: () => (tuning = false) }) });
