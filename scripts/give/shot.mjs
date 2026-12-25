// 컵 그림을 투명 배경으로 찍는다: node scripts/give/shot.mjs 저장할.png
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const c = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=9351", `--user-data-dir=${join(tmpdir(), "homerun-give")}`, "--no-first-run", "--use-angle=d3d11", "http://localhost:5174/scripts/give/index.html"], { stdio: "ignore" });
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page;
  for (let i = 0; i < 100 && !page; i++) { await rest(150); page = (await fetch("http://127.0.0.1:9351/json").then((r) => r.json()).catch(() => [])).find((p) => p.type === "page" && p.title === "done"); }
  if (!page) throw new Error("그림이 그려지지 않는다");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const got = new Promise((r) => (ws.onmessage = (e) => r(JSON.parse(e.data))));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `document.querySelector("canvas").toDataURL("image/png")` } }));
  writeFileSync(process.argv[2], Buffer.from((await got).result.result.value.split(",")[1], "base64"));
} finally { c.kill(); }
