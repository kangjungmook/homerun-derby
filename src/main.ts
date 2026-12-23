import "./style.css";
import * as audio from "./audio";
import { CONFIG } from "./config";
import { createDebug } from "./debug";
import { bindInput } from "./input";
import { resolveSwing, type SwingInput, type SwingResult } from "./sim/contact";
import { playGame, tally } from "./sim/game";
import { makePitches, type Pitch } from "./sim/pitch";
import { createUi } from "./ui";
import { createScene } from "./view/scene";
import { standHeight } from "./view/stadium";
import { fenceAt } from "./sim/flight";

const params = new URLSearchParams(location.search);
const cfg = structuredClone(CONFIG);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
const scene = createScene(canvas, cfg);
const ui = createUi(document.querySelector("#ui")!, () => newGame());
const adjusted = () => JSON.stringify(cfg) !== JSON.stringify(CONFIG);

// 수치를 바꾸면 다음 공부터 적용된다
let dirty = false;
const debug = params.get("debug") === "1"
  ? createDebug(cfg, () => void (dirty = true))
  : null;

type Phase = "idle" | "windup" | "pitch" | "flight" | "miss" | "done";
let phase: Phase = "idle";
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
let from: [number, number, number] = [0, 0, 0]; // 실제로 맞은 위치
let cheer = 0;
let cheerTo = 0;
let pressed = false;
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
  const g = tally(results);
  ui.score(n, cfg.pitch.count, g.homeRuns, g.best);
  scene.board(g.homeRuns, g.best, String(n));
}

function newGame(start = true) {
  const fixed = params.get("seed");
  seed = fixed && /^\d+$/.test(fixed) ? Number(fixed) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0];
  pitches = makePitches(seed, cfg);
  debug?.seed(seed);
  inputs = [];
  results = [];
  ui.end(null, false);
  if (start) windup(performance.now());
  else ready();
}

function ready() {
  swing = result = null;
  swung = landed = false;
  setCheer(0);
  if (!pressed) [aim.x, aim.y] = cfg.input.aimStart;
  scene.follow(false);
  scene.hideBall();
  ui.clear();
  showScore(results.length + 1);
}

function windup(now: number) {
  if (dirty) pitches = makePitches(seed, cfg);
  dirty = false;
  ready();
  phase = "windup";
  t0 = now;
}

function next(now: number) {
  if (results.length < cfg.pitch.count) return windup(now);
  phase = "done";
  scene.follow(false);
  scene.hideBall();
  setCheer(0);
  // 시드와 입력으로 다시 계산한 값을 최종 결과로 쓴다. 도중에 수치를 바꾼 판은 재계산할 수 없다.
  ui.end(adjusted() ? tally(results) : playGame(seed, inputs, cfg), adjusted());
}

function finish(r: SwingResult, to: "flight" | "miss", now: number) {
  inputs.push(swing);
  debug?.swing(r);
  results.push(r);
  phase = to;
  t0 = now;
}

bindInput(canvas, {
  press() {
    pressed = true;
    audio.unlock();
    if (phase === "idle") windup(performance.now());
  },
  move(dx, dy) {
    if (swing || (phase !== "windup" && phase !== "pitch")) return;
    const k = scene.metersPerPx() * cfg.input.aimGain;
    aim.x = clamp(aim.x + dx * k, cfg.input.aimX);
    aim.y = clamp(aim.y - dy * k, cfg.input.aimY);
  },
  release(stamp, heldMs) {
    pressed = false;
    audio.unlock(); // 터치는 손을 뗄 때만 소리를 허용하는 브라우저가 있다
    if (phase === "pitch" && !swing) {
      const t = Math.round((stamp - t0 - cfg.input.latencyMs) * 10);
      if (t < 0) return;
      swing = { t, x: Math.round(aim.x * 1000), y: Math.round(aim.y * 1000) };
      result = resolveSwing(pitches[results.length], swing, cfg);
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

function update(now: number) {
  const ms = now - t0;
  scene.setAim(aim.x, aim.y, !swing && phase !== "flight" && phase !== "miss" && phase !== "done");
  scene.setLamp(phase === "windup" && ms > cfg.flow.windupMs - 450);

  if (phase === "windup" || phase === "idle") {
    scene.setBat(-1, aim.x, aim.y, 0);
    if (phase === "windup" && ms >= cfg.flow.windupMs) {
      phase = "pitch";
      t0 = now;
      audio.thump();
    }
  } else if (phase === "pitch") {
    const pitch = pitches[results.length];
    const plate = pitch.plateSec * 1000;
    scene.setBall(...at(pitch.path, ms), -ms / 30);
    if (swing && result) {
      const contact = swing.t / 10 + cfg.swing.delayMs;
      const reach = clamp(at(pitch.path, contact)[2], [-0.7, 0.6]);
      scene.setBat((ms - contact) / cfg.swing.delayMs, aim.x, aim.y, result.flight ? reach : 0);
      if (ms >= contact && !swung) {
        swung = true;
        if (result.flight) {
          if (result.solid) audio.crack();
          else audio.thud();
          from = at(pitch.path, contact);
          const stop = calm.matches ? 0 : cfg.flow.hitStopMs * (result.solid ? 1 : 0.4);
          landMs = landing(result);
          finish(result, "flight", t0 + contact + stop);
          if (!calm.matches) scene.shake(result.solid ? 0.02 : 0.006);
          scene.clearTrail();
          return;
        }
        audio.whoosh();
      }
      if (ms > Math.max(contact, plate) + 200) {
        finish(result, "miss", now);
        ui.call(result, true);
      }
    } else if (ms > plate + cfg.swing.whiffMs) {
      const r = resolveSwing(pitch, null, cfg);
      finish(r, "miss", now);
      ui.call(r, true);
    }
  } else if (phase === "miss") {
    scene.hideBall();
    scene.setBat(1.6, aim.x, aim.y, 0, swing !== null);
    if (ms > cfg.flow.whiffMs) next(now);
  } else if (phase === "flight" && result?.flight) {
    const r = result;
    const f = r.flight!;
    const p = at(f.path, Math.min(Math.max(ms, 0), r.outcome === "homerun" ? landMs : Infinity));
    // 실제로 맞은 위치에서 계산상의 출발점으로 짧게 이어 붙인다
    const k = Math.exp(-Math.max(ms, 0) / 60);
    const s = at(f.path, 0);
    scene.setBall(p[0] + (from[0] - s[0]) * k, p[1] + (from[1] - s[1]) * k, p[2] + (from[2] - s[2]) * k, ms / 25);
    scene.setBat(Math.max(0, ms) / cfg.swing.delayMs, aim.x, aim.y, clamp(from[2], [-0.7, 0.6]), ms < 260);
    if (ms > 180) scene.follow(true);
    if (ms > 250 && !landed) ui.call(r, false);
    if (r.outcome === "homerun" && ms > 700) setCheer(1);
    else if (r.solid && ms > 500) setCheer(0.3);
    if (ms >= landMs && !landed) {
      landed = true;
      ui.call(r, true);
      showScore(results.length);
    }
    if (ms > Math.max(landMs, 900) + cfg.flow.resultMs) next(now);
  }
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

/** 느리면 해상도를 한 단계 낮춘다. 효과가 없으면(기기가 30fps로 제한한 경우 등) 되돌리고 멈춘다. */
function tune(avg: number) {
  if (!tuning) return;
  if (tried && avg > tried.avg * 0.93) {
    scene.setPixelRatio(tried.ratio);
    tuning = false;
  } else if (avg > 19 && scene.pixelRatio() > 1) {
    tried = { ratio: scene.pixelRatio(), avg };
    scene.setPixelRatio(Math.max(1, tried.ratio * 0.8));
  } else {
    tried = null;
  }
}

requestAnimationFrame(function frame(now) {
  const gap = now - last;
  last = now;
  update(now);
  cheer += (cheerTo - cheer) * Math.min(1, gap / 250);
  scene.setCheer(calm.matches ? 0 : cheer);
  scene.render(Math.min(gap, 50) / 1000);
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

newGame(false);

// 개발 서버에서 자동 확인할 때만 쓴다 (빌드에서는 빠진다)
if (import.meta.env.DEV)
  Object.assign(window, { derby: () => ({ phase, t0, n: results.length, pitches, aim, inputs, results, landed, cfg }) });
