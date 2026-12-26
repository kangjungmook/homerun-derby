// 게임을 크롬으로 직접 해 보고, 화면과 빠르기를 한 번에 확인한다. 개발 서버(npm run dev)를 켜 둔 채 쓴다.
//   npm run look            조준하고 떼기로
//   npm run look -- up      위로 휘두르기로
//   npm run look -- swing   풀스윙을 가짜 센서 값으로
//   npm run look -- combo   모았다가 한 방을 가짜 센서 값으로
//   npm run look -- pages   첫 화면의 높이와 뒤로 단추의 자리가 어디서나 같은지
//   npm run look -- ends    실전, 세이브, 도장깨기가 삼진이나 볼넷으로 끝나도 결과 화면으로 넘어가는지. 처음 온 사람의 첫 더비가 5구인지
// 크롬은 하나만 띄우고 화면 크기마다 창을 연다 (탭으로 열면 가려진 탭이 멈춘다). 시간은 진짜로 기다리지 않고 게임의 시계를 돌린다.
// 화면은 .vite/look-<치는 법>.png 한 장에 모은다
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const way = process.argv[2] ?? "aim";
const SITE = process.env.SITE ?? "http://localhost:5174";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = { aim: 9333, up: 9334, swing: 9335, combo: 9336, pages: 9337, ends: 9338 }[way]; // 두 방식을 함께 돌려도 부딪히지 않는다
const SIZES = way === "ends" ? [[390, 844, "real"], [320, 568, "save"], [667, 375, "boss"]] : way === "combo" || way === "pages" ? [[390, 844], [320, 568], [375, 667], [667, 375]] : [[390, 844], [320, 568], [667, 375]];
const LIMIT = { frame: 32, triangles: 250e3 }; // CPU를 4배 느리게 했을 때 한 장(ms)과 그리는 삼각형

const began = Date.now();
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
// 프로필을 그대로 두면 셰이더를 다시 준비하지 않아 다음부터 빨리 뜬다
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(tmpdir(), `homerun-look-${way}`)}`, "--no-first-run", "--mute-audio", "--use-angle=d3d11", "--hide-scrollbars", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
const quit = (code) => { chrome.kill(); process.exit(code); };
setTimeout(() => { console.log("60초가 넘어 멈춘다"); quit(1); }, 60000).unref();

/** 게임이 뜨기 전에 넣는 것: 서버를 흉내 내고, 시계를 손으로 돌리게 한다 */
const INJECT = `(() => {
  const names = ["번개타자", "홈런왕김씨", "야구소년", "덕아웃", "직구만쳐", "삼진왕", "도루도사", "끝내기", "초보타자"];
  const top = names.map((name, i) => ({ rank: i + 1, name, hr: 9 - i, rp: 2150 - i * 260, pts: (9 - i) * 132, best: 138.4 - i * 1.7 }));
  const me = top[7];
  const tiers = [1, 0, 3, 2, 7, 5, 4, 6, ...top.keys()].slice(0, 8).map((n, i) => ({ rank: i + 1, name: top[n].name, rp: [2150, 1394, 1190, 850, 780, 777, 502, 191][i] }));
  const board = (m = me, more = { rp: 780, gain: 25, seat: 5 }) => ({ week: "2026-12-21", season: "2027-01-01", ...more, name: me.name, top, me: m, champion: top[1], tiers, fars: top.map(({ rank, name, best: far, hr }) => ({ rank, name, far, hr })), far: { rank: 8, name: me.name, far: me.best, hr: me.hr } });
  const fetched = window.fetch.bind(window);
  window.fetch = async (url, o) => {
    if (!String(url).includes("supabase")) return fetched(url, o);
    const b = JSON.parse(o?.body || "{}");
    if (String(url).includes("derby-blow")) {
      const far = names.map((name, i) => ({ rank: i + 1, name, far: 196.4 - i * 9.3 })), mine = { ...far[2], name: me.name };
      far[7] = { ...far[7], name: far[2].name }; far[2] = mine;
      return new Response(JSON.stringify(b.do === "start" ? { run: "r2" } : { top: far, me: mine, next: far[1], people: 9 }), { headers: { "content-type": "application/json" } });
    }
    const j = b.do === "start" ? { run: "r1", seed: 74 } : b.do === "peek" ? (b.name === names[1] ? { private: true } : { private: false, games: 88, homers: 143, paid: 143, best: 134.6, most: 12, won: 7, lost: 5, ab: 30, hits: 9 }) : b.do === "face" ? { face: b.face } : b.do === "private" ? { private: b.on } : b.do === "profile" ? { games: 129, homers: 297, paid: 297, best: 140.2, most: 15, won: 12, lost: 9, ab: 41, hits: 13 } : b.do === "finish" ? board({ ...me, rank: 2, hr: 8, pts: 1105 }, { rp: 880, gain: 100, seat: 4 }) : board();
    if (b.power) Object.assign(j, { top: top.map((r, i) => ({ ...r, skin: ["bolt", "flame", "wave", "standard", "heavy"][i % 5] })), kings: [["bolt", 0], ["flame", 1], ["wave", 2], ["standard", 3], ["heavy", 4]].map(([skin, i]) => ({ skin, name: top[i].name, pts: top[i].pts })) });
    return new Response(JSON.stringify(j), { headers: { "content-type": "application/json" } });
  };
  const kept = { ${way === "ends" ? "beaten: 3, " : ""}google: true, token: "x", name: me.name, drilled: true, drilledAim: true, greeted: 1e9, noticed: true, merged: true, seen: "1.5.0", level: "normal", lag: 20, lagAim: 20, mode: "derby", settings: { volume: 0, aim: 1, vibrate: ${way === "swing" || way === "combo"}, calm: false, way: "${way === "swing" || way === "combo" || way === "pages" || way === "ends" ? "aim" : way}" } };
  localStorage.clear();
  for (const [k, v] of Object.entries(kept)) localStorage.setItem("derby." + k, JSON.stringify(v));
  if (${process.argv.includes("photo")}) { // 고른 사진 대신 그린 그림
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = c.height = 320;
    g.fillStyle = "#4aa3d8"; g.fillRect(0, 0, 320, 320); g.fillStyle = "#e8b48a"; g.beginPath(); g.arc(160, 170, 100, 0, 7); g.fill();
    g.fillStyle = "#222"; for (const x of [125, 195]) { g.beginPath(); g.arc(x, 155, 12, 0, 7); g.fill(); } g.fillRect(120, 215, 80, 10); g.fillRect(60, 60, 200, 45);
    localStorage.setItem("derby.photo", JSON.stringify(c.toDataURL("image/jpeg", 0.86)));
    localStorage.setItem("derby.swingWho", "4"); localStorage.setItem("derby.swingBall", '"photo"');
  }
  const real = { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), later: setTimeout.bind(window), clear: clearTimeout.bind(window) };
  let fake = false, now = 0, frames = [], timers = [], id = 1e6;
  performance.now = () => (fake ? now : real.now());
  window.requestAnimationFrame = (f) => (fake ? (frames.push(f), ++id) : real.raf((t) => (fake ? frames.push(f) : f(t))));
  window.setTimeout = (f, ms = 0, ...a) => (!fake || typeof f !== "function" ? real.later(f, ms, ...a) : (timers.push({ id: ++id, at: now + ms, f: () => f(...a) }), id));
  window.clearTimeout = (i) => { timers = timers.filter((t) => t.id !== i); real.clear(i); };
  const born = new WeakMap();
  window.V = {
    log: [], real: real.now, now: () => now,
    start() { now = real.now(); fake = true; },
    touch(type, x, y, at = now) {
      const e = new PointerEvent(type, { pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true });
      Object.defineProperty(e, "timeStamp", { value: at });
      document.querySelector("#stage").dispatchEvent(e);
    },
    /** 공마다 [어긋난 ms, 가장 빠른 도/초]. null이면 가만히 있는다 */
    plan: [[0, 1500], [-260, 1300], null, [0, 760], [40, 1400]], swings: [],
    sense() {
      const d = window.derby();
      if (d.phase === "pitch" && V.ball !== d.n) {
        V.ball = d.n;
        const s = V.plan[d.n];
        if (s) V.swings.push([d.t0 + d.current.plateSec * 1000 + 40 + s[0], s[1]]);
      }
      // 모았다가 한 방: 가득 찬 뒤 [이만큼 있다가, 이 빠르기로]. 두 번째는 덜 찼을 때 친다
      if (d.phase === "combo" && d.combo.open && V.turn !== d.combo.blows.length) {
        const [late, top] = [[260, 900], null, [500, 700], [220, 1300]][d.combo.blows.length] ?? [0, 1100];
        if (d.combo.blows.length === 1 ? d.combo.charge > 0.5 : d.combo.full && now - d.combo.full > late - 150) { V.turn = d.combo.blows.length; V.swings.push([now + 150, top]); }
      }
      const dps = 8 + V.swings.reduce((a, [at, top, wide = 85]) => a + top * Math.exp(-(((now - at) / wide) ** 2)), 0);
      const e = Object.assign(new Event("devicemotion"), { rotationRate: { alpha: dps, beta: 0, gamma: 0 }, acceleration: null });
      Object.defineProperty(e, "timeStamp", { value: now });
      dispatchEvent(e);
    },
    step(ms = 1000 / 60) {
      now += ms;
      if ("${way}" === "swing" || "${way}" === "combo") V.sense();
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      for (const t of due) t.f();
      const run = frames;
      frames = [];
      const info = window.derby().scene.renderer.info;
      info.autoReset = false;
      info.reset();
      const t = real.now();
      for (const f of run) f(now);
      V.log.push({ ms: real.now() - t, tri: info.render.triangles, calls: info.render.calls, programs: info.programs.length, phase: window.derby().phase });
      for (const a of document.getAnimations()) {
        if (!born.has(a)) { born.set(a, now); a.pause(); }
        const past = now - born.get(a), end = a.effect.getComputedTiming().endTime;
        if (past >= end && end !== Infinity) a.finish(); else a.currentTime = past;
      }
    },
    /** 공마다 정확히 맞춰 치면서(마지막 공을 넘기면 끝나지 않으므로 그것만 보낸다), until이 참이 될 때까지 최대 n장 돌린다 */
    play(until, n) {
      for (let i = 0; i < n; i++) {
        const d = window.derby();
        if (until(d)) return true;
        if (d.phase === "pitch" && V.ball !== d.n && d.n < 9) {
          V.ball = d.n;
          const [X, Y] = [innerWidth / 2, innerHeight * 0.65], p = d.current, k = d.scene.metersPerPx() * d.cfg.input.aimGain;
          const plate = d.t0 + p.plateSec * 1000 + 20;
          V.touch("pointerdown", X, Y);
          V.to = "${way}" === "aim"
            ? { at: plate - d.cfg.input.aimMs, x: X + p.plateX / k, y: Y - (p.plateY - d.cfg.input.aimStart[1]) / k }
            : { at: plate - d.cfg.input.swingMs + 10, x: X, y: Y, up: true };
          if (V.to.up) V.touch("pointermove", X, Y + 150);
          else V.touch("pointermove", V.to.x, V.to.y);
        }
        if (V.to && d.phase === "pitch" && now + 17 >= V.to.at) {
          const { at, x, y, up } = V.to;
          V.to = null;
          if (up) for (let t = 0; t <= 96; t += 8) V.touch("pointermove", x, y + 150 - t * 3.4, at + t);
          V.touch("pointerup", x, up ? y - 180 : y, up ? at + 100 : at);
        }
        const next = document.querySelector("[data-id=next]");
        if (next && !next.hidden && !next.disabled && next.offsetParent) next.click();
        V.step();
      }
      return false;
    },
  };
})()`;

let browser;
/** 새 창을 연다 */
const popup = (width, height) => new Promise((ok) => {
  const id = Math.random() * 1e9 | 0;
  browser.addEventListener("message", function got(e) {
    const m = JSON.parse(e.data);
    if (m.id !== id) return;
    browser.removeEventListener("message", got);
    ok(m.result);
  });
  browser.send(JSON.stringify({ id, method: "Target.createTarget", params: { url: "about:blank", newWindow: true, width, height } }));
});

async function open(w, h, url, userAgent) {
  const { targetId } = await popup(w, h);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/devtools/page/${targetId}`);
  await new Promise((r) => (ws.onopen = r));
  const waiting = new Map();
  let id = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const [ok, no] = waiting.get(m.id);
      waiting.delete(m.id);
      return m.error ? no(new Error(m.error.message)) : ok(m.result);
    }
    const said = m.method === "Runtime.exceptionThrown" ? m.params.exceptionDetails.exception?.description
      : m.method === "Runtime.consoleAPICalled" && m.params.type === "error" ? m.params.args.map((a) => a.value ?? a.description).join(" ") : "";
    if (said) problems.push(`${w}x${h} 오류: ${said.slice(0, 400)}`);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Network.enable")]);
  await send("Network.setBlockedURLs", { urls: ["*://*.google.com*", "*://*.gstatic.com*"] });
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1.5, mobile: false });
  if (url) await send("Page.addScriptToEvaluateOnNewDocument", { source: INJECT });
  if (userAgent) await send("Emulation.setUserAgentOverride", { userAgent });
  await send("Page.navigate", { url: url ?? "about:blank" });
  return { send, run, shot: async () => (await send("Page.captureScreenshot", { format: "png" })).data };
}

const shots = [];
/** 공지 맨 아래의 후원 창. 폰은 보내기 단추, 컴퓨터는 QR. 후원 링크가 있을 때만 */
async function checkGive([w, h]) {
  const { run, shot, send } = await open(w, h, `${SITE}/?seed=74`);
  const phone = w < 1000;
  if (phone) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, screenWidth: w, screenHeight: h, deviceScaleFactor: 1.5, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  }
  for (let i = 0; !(await run(`!!window.derby && !!document.querySelector(".bell") && !document.querySelector("#boot:not(.done)")`).catch(() => false)); i++) {
    if (i > 200) throw new Error(`${w}x${h} 화면이 뜨지 않는다`);
    await rest(50);
  }
  await run(`V.start(); document.querySelector(".bell").click()`);
  const settle = async () => { for (let i = 0; i < 4; i++) { await run("for (let i = 0; i < 20; i++) V.step()"); await rest(8); } };
  const keep = async (name) => shots.push({ w, h, name, data: await shot() });
  await settle();
  if (!(await run(`!!document.querySelector(".news .tip")`))) return;
  await run(`document.querySelector(".news .tip").scrollIntoView({ block: "end" })`);
  await keep("공지");
  await run(`document.querySelector(".news .tip").click()`);
  await settle();
  await keep("후원 창");
  const bad = await run(`(() => { const d = document.querySelector(".give"), r = d.getBoundingClientRect(); return !d.querySelector(${phone} ? "a.go" : "svg path[d]") ? "후원 창에 보낼 길이 없다" : r.top < 0 || r.bottom > innerHeight || d.scrollHeight > d.clientHeight + 1 ? "후원 창이 화면을 넘는다" : ""; })()`);
  if (bad) problems.push(`${w}x${h} ${bad}`);
  await run(`document.querySelector(".give .quit").click()`);
  if (await run(`document.querySelector(".give").open`)) problems.push("후원 창이 닫히지 않는다");
}

/** 풀스윙 5구: 정확히, 너무 일찍, 가만히, 살살, 조금 늦게 */
async function checkSwing([w, h], first) {
  const { run, shot } = await open(w, h, `${SITE}/?seed=74&play=swing`, "Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36");
  for (let i = 0; ; i++) {
    if (await run(`!!window.derby && !!document.querySelector("[data-id=start]") && !document.querySelector("#boot:not(.done)")`).catch(() => false)) break;
    if (i > 200) throw new Error(`${w}x${h} 게임이 뜨지 않는다`);
    await rest(50);
  }
  await run(`window.buzzed = []; navigator.vibrate = (m) => (buzzed.push(m.join(" ")), true); if (window.DeviceMotionEvent) DeviceMotionEvent.requestPermission = async () => "granted"; V.start()`);
  await rest(60);
  const settle = async (n = 4) => { for (let i = 0; i < n; i++) { await run("for (let i = 0; i < 20; i++) V.step()"); await rest(8); } };
  const keep = async (name) => shots.push({ w, h, name, data: await shot() });
  await settle();
  await keep("첫 화면");
  await run(`document.querySelector("[name=group][value='1']").click()`);
  await settle();
  await keep("9회말 승부");
  await run(`document.querySelector("[name=group][value='0']").click()`);
  await settle();
  if (way === "combo") {
    await run(`document.querySelector("[name=play][value=combo]").click()`);
    await settle();
    await keep("한 방 고름");
  }
  if (!first) return;
  await run(`document.querySelector("[data-id=start]").click()`); // 처음에는 치는 방법이 먼저 나온다
  await settle();
  await keep("치는 방법");
  await run(`document.querySelector("[data-id=bodyGo]").click()`);
  await settle(3);
  const go = async (until, name) => {
    for (let i = 0; i < 120; i++) {
      if (await run(`(() => { for (let i = 0; i < 30; i++) { const d = window.derby(); if (${until}) return true; V.step(); } return false; })()`)) return await keep(name);
      await rest(2);
    }
    problems.push(`${name}까지 가지 못했다`);
  };
  await keep("기다림");
  if (way === "combo") {
    await go(`d.combo.charge > 0.6`, "모으는 중");
    await go(`d.combo.full && V.now() - d.combo.full > 60`, "가득 참");
    await go(`d.combo.blows.length === 1 && V.now() - d.combo.at > 45`, "첫 번째");
    await go(`d.combo.blows.length === 2 && V.now() - d.combo.at > 45`, "덜 모음");
    await go(`d.combo.blows.length === 3 && V.now() - d.combo.at > 45`, "세 번째");
    await go(`d.combo.blows.length === 3 && d.combo.open && d.combo.charge > 0.8`, "마지막 모으기");
    await go(`d.phase === "launch" && V.now() - d.t0 > 160`, "마지막 한 방");
    await go(`d.phase === "launch" && V.now() - d.t0 > 1100`, "날아가는 중");
    await go(`d.combo?.end`, "떨어짐");
    await go(`d.phase === "done"`, "끝");
    await settle();
    await keep("결과");
    const said = await run(`JSON.stringify({ 진동수: buzzed.length, 기록: localStorage.getItem("derby.blow"), 친것: window.derby().combo.blows, 순위: document.querySelector("[data-id=seat]").textContent, 거리: document.querySelector("[data-id=endBig]").textContent })`);
    await run(`document.querySelector("[data-id=seat]").click()`);
    await settle();
    await keep("순위로");
    if (!(await run(`!document.querySelector("[data-s=far]").hidden && document.querySelectorAll("[data-s=far] li").length === 9`))) problems.push("결과에서 순위로 가지 못했다");
    await run(`document.querySelector("[data-id=farGo]").click()`);
    await settle();
    if (!(await run(`!document.querySelector("[data-s=body]")?.hidden || window.derby().phase === "combo"`))) problems.push("순위에서 다시 치러 가지 못했다");
    await keep("다시 치러");
    return console.log(said);
  }
  await go(`d.phase === "pitch" && V.now() - d.t0 > d.current.plateSec * 1000 - 170`, "날아오는 공");
  await go(`d.phase === "flight" && d.fly > 30`, "맞는 순간");
  await go(`d.phase === "flight" && d.fly > 900`, "날아가는 공");
  for (const [n, what] of ["정확히", "너무 일찍", "가만히", "살살", "조금 늦게"].entries()) {
    await go(`d.results.length === ${n + 1} && (d.phase === "miss" || d.landed) && V.now() - (V.shown === ${n} ? V.shownAt : (V.shown = ${n}, V.shownAt = V.now())) > 260`, what);
  }
  await go(`d.phase === "done"`, "끝");
  await settle();
  await keep("결과");
  console.log(await run(`JSON.stringify({ 결과: window.derby().results.map((r) => [r.outcome, Math.round(r.timingMs ?? 0), Math.round(r.distance)].join(" ")), 진동: buzzed, 기록: localStorage.getItem("derby.swing"), 글: document.querySelector("[data-id=endMsg]").textContent })`));
}

/** 경기를 바꿔도 첫 화면의 칸들이 제자리인지, 들어갔다 나오는 화면마다 뒤로 단추가 같은 자리인지 잰다 */
async function checkPages([w, h]) {
  const { run, shot } = await open(w, h, `${SITE}/?seed=74`);
  for (let i = 0; ; i++) {
    if (await run(`!!window.derby && !!document.querySelector(".tabs [data-go=rank]") && !document.querySelector("#boot:not(.done)")`).catch(() => false)) break;
    if (i > 200) throw new Error(`${w}x${h} 게임이 뜨지 않는다`);
    await rest(50);
  }
  await run("V.start()");
  await rest(60);
  const settle = async () => { for (let i = 0; i < 3; i++) { await run("for (let i = 0; i < 12; i++) V.step()"); await rest(8); } };
  const keep = async (name) => shots.push({ w, h, name, data: await shot() });
  const at = (css) => run(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(css)})].find((e) => e.checkVisibility()); if (!e) return "없음"; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); })()`);
  const same = (what, list) => { if (new Set(list.map((l) => l[1])).size > 1) problems.push(`${w}x${h} ${what}: ${list.map((l) => l.join(" ")).join(" / ")}`); };
  const seen = { groups: [], modes: [], how: [], start: [] };
  for (const [g, m] of [[0, "derby"], [0, "rush"], [0, "swing"], [1, "real"], [1, "save"], [1, "boss"]]) {
    await run(`document.querySelector("[name=group][value='${g}']").click(); document.querySelector("[name=mode][value=${m}]").click()`);
    await settle();
    const hid = await run(`(() => { const b = document.querySelector("[data-id=start]").getBoundingClientRect(), t = document.querySelector(".tabs").getBoundingClientRect(); return b.bottom > t.top ? Math.round(b.bottom - t.top) : 0; })()`);
    if (hid) problems.push(`${w}x${h} ${m} 시작 단추가 아래 메뉴에 ${hid}px 가린다`);
    for (const [k, css] of [["groups", ".groups"], ["modes", ".modes"], ["how", ".how"], ["start", "[data-id=start]"]]) seen[k].push([m, await at(css)]);
    if (["derby", "swing", "save", "boss"].includes(m)) await keep(m);
  }
  for (const k in seen) same(k, seen[k]);
  const backs = [];
  for (const s of ["profile", "quests", "daily", "news", "notes", "settings", "way", "body", "pick", "install", "leave", "make", "name", "earn", "kings", "tiers", "score", "far"]) {
    await run(`window.derby().menu.show("${s}")`);
    await settle();
    if (s !== "daily") backs.push([s, await at(`[data-s=${s}] .back`)]); // 출석은 가운데 뜨는 창이라 뒤로 단추가 없다
    await keep(s);
  }
  for (const b of ["", "1", "far"]) {
    await run(`window.derby().menu.show("rank"); document.querySelector("[data-board='${b}']").click()`);
    await settle();
    await rest(60);
    await settle();
    const wide = await run(`(() => { const e = document.querySelector("[data-s=rank] header"), r = [...e.children].filter((c) => c.checkVisibility()).map((c) => c.getBoundingClientRect()); return e.scrollWidth > e.clientWidth + 1 || r.some((a, i) => i && a.left < r[i - 1].right) ? "순위 단추가 넘친다" : ""; })()`);
    if (wide) problems.push(`${w}x${h} ${b || "랭킹전"} ${wide}`);
    await keep(`순위 ${b}`);
  }
  // 구단은 서버가 있어야 열려서, 같은 뼈대를 끼워 자리만 잰다
  await run(`window.derby().menu.show("home"); document.querySelectorAll(".menu section").forEach((s) => (s.hidden = !s.querySelector(".clubpage")))`);
  for (const [name, body] of [["구단 목록", '<div class="sheet full"><header class="ctop"><button class="back">1</button><h2>구단</h2></header></div>'], ["구단 경기", '<button class="back over">1</button><div class="stage"></div><div class="sheet"><h2>구단</h2></div>']]) {
    await run(`(() => { const c = document.querySelector(".clubpage"); c.dataset.v = "one"; c.innerHTML = ${JSON.stringify(body)}; })()`);
    backs.push([name, await at(".clubpage .back")]);
  }
  // 사진을 고르면 자리를 맞추는 창이 뜨고, 쓰기를 누르면 공에 들어간다
  await run(`(async () => {
    window.derby().menu.show("pick");
    const c = document.createElement("canvas"), g = c.getContext("2d");
    [c.width, c.height] = [900, 600];
    g.fillStyle = "#4aa3d8"; g.fillRect(0, 0, 900, 600); g.fillStyle = "#e8b48a"; g.beginPath(); g.arc(560, 300, 190, 0, 7); g.fill();
    const blob = await new Promise((f) => c.toBlob(f, "image/png")), d = new DataTransfer(), i = document.querySelector("[data-id=picFile]");
    d.items.add(new File([blob], "a.png", { type: "image/png" }));
    i.files = d.files; i.dispatchEvent(new Event("change"));
  })()`);
  await rest(300);
  await run(`(() => { const z = document.querySelector("[data-id=picZoom]"); z.value = 1.4; z.dispatchEvent(new Event("input")); })()`);
  await settle();
  if (await run(`document.querySelector("[data-id=picOk]").getBoundingClientRect().bottom > innerHeight || document.querySelector("[data-id=picBox]").scrollHeight > document.querySelector("[data-id=picBox]").clientHeight + 1`)) problems.push(`${w}x${h} 사진 창이 화면을 넘는다`);
  await keep("사진 자리");
  await run(`document.querySelector("[data-id=picOk]").click()`);
  await settle();
  await keep("사진 고름");
  if (!(await run(`document.querySelector(".mypic.on") && !!document.querySelector("[name=ball][value=photo]").checked`))) problems.push(`${w}x${h} 사진이 저장되지 않는다`);
  await run(`document.querySelector("[data-id=picDrop]").click()`);
  if (await run(`!!document.querySelector(".mypic.on") || document.querySelector("[name=ball][value=photo]").checked`)) problems.push(`${w}x${h} 사진이 지워지지 않는다`);
  await run(`window.derby().menu.show("home"); document.querySelector("[name=group][value='0']").click(); document.querySelector("[name=mode][value=rush]").click(); document.querySelector("[data-id=start]").click()`);
  await settle();
  backs.push(["경기", await at(".exit")]);
  await keep("30초 더비 경기");
  await run(`document.querySelector("[data-id=exit]").click()`);
  await settle();
  await run(`if (!document.querySelector("[data-id=exit]").hidden) document.querySelector("[data-id=exit]").click()`);
  await settle();
  await run(`document.querySelector("[name=group][value='1']").click(); document.querySelector("[name=mode][value=real]").click(); document.querySelector("[data-id=start]").click()`);
  await settle();
  backs.push(["실전", await at(".exit")]);
  await keep("실전 경기");
  if (w > h) backs.splice(-2); // 눕힌 화면에서는 메뉴가 오른쪽 반에 있다
  same("뒤로", backs.map(([n, p]) => [n, p.split(",").slice(0, 2).join()]));
}

/** 처음 온 사람은 연습 공 뒤에 5구만 치고, 다음 판은 10구다 */
async function checkFirst([w, h]) {
  const { run, shot } = await open(w, h, `${SITE}/?seed=74`);
  for (let i = 0; !(await run(`!!window.derby && !!document.querySelector(".tabs [data-go=rank]") && !document.querySelector("#boot:not(.done)")`).catch(() => false)); i++) {
    if (i > 200) throw new Error("첫 판이 뜨지 않는다");
    await rest(50);
  }
  await run(`localStorage.removeItem("derby.drilledAim"); V.start(); document.querySelector("[name=group][value='0']").click(); document.querySelector("[name=mode][value=derby]").click(); document.querySelector("[data-id=start]").click()`);
  for (const want of [5, 10]) {
    let n = 0;
    await run(`for (let i = 0; i < 60; i++) V.step()`);
    for (let i = 0; i < 200 && !n; i++) {
      n = await run(`(() => { for (let i = 0; i < 60; i++) { const d = window.derby(), b = document.querySelector("[data-id=next]"); if (d.phase === "done") return d.n; if (b.checkVisibility()) b.click(); V.step(1000 / 30); } return 0; })()`);
      await rest(2);
    }
    await run(`for (let i = 0; i < 40; i++) V.step()`);
    shots.push({ w, h, name: `첫 더비 ${want}구`, data: await shot() });
    if (n !== want) problems.push(`더비가 ${want}구가 아니라 ${n}구에서 끝났다`);
    else console.log(`더비 ${n}구, 다음 단추 "${await run(`document.querySelector("[data-id=again]").textContent`)}", 코인 ${await run(`!!document.querySelector("[data-id=end]").innerText.match(/\\+\\d+/)`) ? "받음" : "없음"}`);
    await run(`document.querySelector("[data-id=again]").click()`);
  }
}

/** 공을 치지 않고 끝난 경기에도 결과 보기 단추가 보이고, 누르면 끝 화면이 나와야 한다 */
async function checkEnd([w, h, mode]) {
  const { run, shot } = await open(w, h, `${SITE}/?seed=32`); // 이 시드의 칼제구 투수는 볼넷 셋을 준다
  for (let i = 0; !(await run(`!!window.derby && !!document.querySelector(".tabs [data-go=rank]") && !document.querySelector("#boot:not(.done)")`).catch(() => false)); i++) {
    if (i > 200) throw new Error(`${mode} 게임이 뜨지 않는다`);
    await rest(50);
  }
  await run(`V.start(); document.querySelector("[name=group][value='1']").click(); document.querySelector("[name=mode][value=${mode}]").click(); ${mode === "boss" ? `document.querySelector("[name=foe][value='3']").click();` : ""} document.querySelector("[data-id=start]").click()`);
  // 칠 때는 가만히 있고, 던질 때는 존 밖으로만 던져 삼진이나 볼넷이 나오게 한다. 경기가 끝나고 3초가 지나면 멈춘다
  await run(`V.end = 0; V.go = () => {
    for (let i = 0; i < 60; i++) {
      const d = window.derby(), [x, y] = [innerWidth / 2, innerHeight * 0.65], next = document.querySelector("[data-id=next]");
      if (d.phase === "done") { V.end = 0; document.querySelector("[data-id=again]").click(); }
      else if (d.duel?.pitcher === null) { V.end ||= V.now(); const hit = d.duel.turns.at(-1).play; if (V.now() - V.end > (hit ? 40000 : 5000)) return d.duel.turns.at(-1).call; if (hit && next.checkVisibility()) next.click(); }
      else if (next.checkVisibility()) next.click();
      else if (d.phase === "aim") {
        if (!V.lock) { V.touch("pointerdown", x, y); V.touch("pointermove", x + 90, y + 60); V.touch("pointerup", x + 90, y + 60); V.lock = V.now(); }
        else if (V.now() - V.lock >= 885) { V.lock = 0; V.touch("pointerdown", x, y); V.touch("pointerup", x, y); }
      }
      V.step(1000 / 30);
    }
    return "";
  }`);
  const keep = async (name) => shots.push({ w, h, name, data: await shot() });
  await run(`for (let i = 0; i < 30; i++) V.step()`);
  // 점수, 주자, 볼카운트가 서로 가리지 않는다
  const over = await run(`(() => {
    const b = [...document.querySelectorAll("[data-id=duel] .team span, [data-id=duel] .team b, [data-id=duel] .count svg, [data-id=duel] .bso")].filter((e) => e.checkVisibility() && (e.textContent || e.matches("svg"))).map((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = (e.matches("b") ? g : e).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }).sort((p, q) => p[0] - q[0]);
    return b.some((r, i) => i && r[0] < b[i - 1][1]) || b.at(-1)[1] > innerWidth ? JSON.stringify(b) : "";
  })()`);
  if (over) problems.push(`${w}x${h} ${mode} 점수판이 겹친다 ${over}`);
  await keep(`${mode} 점수판`);
  let call = "";
  for (let i = 0; i < 400 && !call; i++) { call = await run("V.go()"); await rest(2); }
  await keep(`${mode} ${call}`);
  if (!["walk", "strikeout"].includes(call)) return problems.push(`${mode}: 삼진이나 볼넷으로 끝내지 못했다 (${call || "끝나지 않음"})`);
  if (!(await run(`document.querySelector("[data-id=next]").checkVisibility()`))) return problems.push(`${mode}: ${call}으로 끝났는데 결과 보기 단추가 없다`);
  await run(`document.querySelector("[data-id=next]").click(); for (let i = 0; i < 40; i++) V.step()`);
  await keep(`${mode} 결과`);
  if (!(await run(`document.querySelector("[data-id=end]").checkVisibility()`))) problems.push(`${mode}: 결과 화면이 나오지 않는다`);
  else console.log(`${mode}: ${call}으로 끝나고 "${await run(`document.querySelector("[data-id=endHr]").textContent`)}"`);
}

async function check([w, h], first) {
  const { send, run, shot } = await open(w, h, `${SITE}/?seed=74`);
  for (let i = 0; ; i++) { // 로딩 화면이 걷힐 때까지
    if (await run(`!!window.derby && !!document.querySelector(".tabs [data-go=rank]") && !document.querySelector("#boot:not(.done)")`).catch(() => false)) break;
    if (i > 200) throw new Error(`${w}x${h} 게임이 뜨지 않는다: ` + await run(`[document.visibilityState, !!window.derby, document.querySelector("#boot")?.className].join()`));
    await rest(50);
  }
  await run("V.start()");
  await rest(60); // 진짜 시계로 부른 마지막 프레임이 넘어오기를 기다린다
  const settle = async () => { for (let i = 0; i < 4; i++) { await run("for (let i = 0; i < 20; i++) V.step()"); await rest(8); } };
  const keep = async (name) => shots.push({ w, h, name, data: await shot() });
  const press = async (css) => { await run(`document.querySelector(${JSON.stringify(css)}).click()`); await rest(20); await settle(); };
  await settle();
  await keep("첫 화면");
  await press("[data-s=home] [data-go=news]");
  await keep("공지");
  await press("[data-s=news] [data-go=home]");
  await press("[data-s=home] [data-go=profile]");
  await keep("프로필");
  await press("[data-s=profile] [data-go=home]");
  await press("[data-id=how]");
  await keep("치는 법");
  await press("[data-s=home] [data-go=settings]");
  await keep("설정");
  await press("[data-s=settings] [data-go=notes]");
  await keep("업데이트");
  await press(".tabs [data-go=rank]");
  await keep("랭킹전");
  await press("[data-id=try]");
  if (first) await send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await run("V.log.length = 0");
  const go = async (until, what) => {
    for (let i = 0; i < 90; i++) {
      if (await run(`V.play((d) => ${until}, 60)`)) return;
      await rest(2);
    }
    problems.push(`${w}x${h} ${what}까지 가지 못했다`);
  };
  await go(`d.phase === "pitch" && V.now() - d.t0 > d.current.plateSec * 1000 - 260`, "첫 공");
  await keep("치기 직전");
  await go(`d.phase === "flight" && d.landed`, "첫 타구");
  await keep("타구");
  if (!first) return;
  await go(`d.phase === "done"`, "경기 끝");
  await settle();
  await keep("결과");
  const s = JSON.parse(await run(`(() => {
    const ms = V.log.map((l) => l.ms).sort((a, b) => a - b), usual = (k) => V.log.map((l) => l[k]).sort((a, b) => a - b)[Math.floor(ms.length * 0.99)]; // 다시보기 사진을 찍는 한 장은 뺀다
    return JSON.stringify({ n: ms.length, mid: ms[ms.length >> 1], p99: ms[Math.floor(ms.length * 0.99)], max: ms.at(-1), tri: usual("tri"), calls: usual("calls"), grown: V.log.at(-1).programs - V.log[0].programs, hr: window.derby().results.filter((r) => r.outcome === "homerun").length });
  })()`));
  console.log(`한 경기 ${s.n}장, 홈런 ${s.hr}개 | CPU 4배 느리게: 보통 ${s.mid.toFixed(1)}ms, 99% ${s.p99.toFixed(1)}ms, 최대 ${s.max.toFixed(1)}ms | 삼각형 ${Math.round(s.tri / 1000)}k, 그리기 ${s.calls}번, 경기 중 새 셰이더 ${s.grown}개`);
  if (s.p99 > LIMIT.frame) problems.push(`한 장이 ${LIMIT.frame}ms를 넘는다 (99% ${s.p99.toFixed(1)}ms)`);
  if (s.tri > LIMIT.triangles) problems.push(`삼각형이 너무 많다 (${Math.round(s.tri / 1000)}k)`);
  if (s.grown) problems.push(`경기 중에 셰이더를 새로 만든다 (${s.grown}개). 처음 보일 때 멈칫한다`);
}

try {
  for (let i = 0; ; i++) {
    if (await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false)) break;
    if (i > 100) throw new Error("크롬이 뜨지 않는다");
    await rest(50);
  }
  browser = new WebSocket((await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl);
  await new Promise((r) => (browser.onopen = r));
  await fetch(SITE).catch(() => { throw new Error(`개발 서버(${SITE})가 꺼져 있다`); });
  await Promise.all(SIZES.map((s, i) => (way === "ends" ? checkEnd : way === "pages" ? checkPages : way === "swing" || way === "combo" ? checkSwing : check)(s, i === 0)).concat(way === "ends" ? [checkFirst([375, 667])] : way === "pages" ? [[390, 844], [320, 568], [667, 375], [1280, 800]].map(checkGive) : []));
  // 찍은 화면을 한 장에 모은다
  if (process.env.LOOK_ONLY) shots.splice(0, shots.length, ...shots.filter((x) => process.env.LOOK_ONLY.split(",").includes(x.name))); // 이 화면만 한 장에 담는다
  const sheet = await open(1500, 2200);
  await sheet.run(`document.body.style.cssText = "margin:0;background:#222;font:14px sans-serif;color:#fff"`);
  for (const [w, h] of [...SIZES, ...(way === "ends" ? [[375, 667]] : []), [1280, 800]]) {
    const row = shots.filter((s) => s.w === w);
    const tall = w > 1000 ? 420 : w > h ? 220 : 366;
    await sheet.run(`document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(`<div style="display:flex;flex-wrap:wrap;gap:6px;padding:3px">${row.map((s) => `<div>${s.w}x${s.h} ${s.name}<br><img height=${tall} src="data:image/png;base64,${s.data}"></div>`).join("")}</div>`)})`);
  }
  await sheet.run(`Promise.all([...document.images].map((i) => i.decode()))`);
  // 넘치는 줄이 잘리지 않게 다 담길 만큼 늘린다
  await sheet.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: Math.max(600, await sheet.run("document.body.scrollHeight")), deviceScaleFactor: 1.5, mobile: false });
  mkdirSync(".vite", { recursive: true });
  const out = `.vite/look-${way}.png`;
  writeFileSync(out, Buffer.from(await sheet.shot(), "base64"));
  console.log(`화면 ${shots.length}장 → ${out} (${((Date.now() - began) / 1000).toFixed(1)}초)`);
} catch (e) {
  problems.push(e.message);
}
for (const p of new Set(problems)) console.log("문제:", p);
if (!problems.length) console.log("문제 없음");
quit(problems.length ? 1 : 0);
