// 중계석 목소리를 만든다: node scripts/voice.mjs [다시 만들 이름들]
// src/cast.ts의 CALLS를 읽어 없는 것만 만들고 .vite/voice에 모아 둔 뒤, 한 파일(src/assets/voice.bin)로 묶는다.
// .env.local의 GOOGLE_GEMINI_API_KEY와 ffmpeg가 있어야 한다. 무료 한도에 걸리면 조금 뒤에 다시 돌리면 이어서 만든다.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { CALLS } from "../src/cast.ts";

const KEY = readFileSync(".env.local", "utf8").match(/GOOGLE_GEMINI_API_KEY=["']?([^"'\r\n]+)/)[1];
const DIR = ".vite/voice", MODEL = "gemini-3.1-flash-tts-preview";
const WHO = [["Fenrir", "[excited, shouting]"], ["Charon", "[calm, warm]"]];
mkdirSync(DIR, { recursive: true });
for (const id of process.argv.slice(2)) rmSync(`${DIR}/${id}.pcm`, { force: true });

async function make(id, tries = 8) {
  const [who, text] = CALLS[id], [voiceName, mood] = WHO[who];
  const shout = who === 0 && /!/.test(text) ? mood : who ? mood : "[energetic]";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST", headers: { "x-goog-api-key": KEY, "content-type": "application/json" }, signal: AbortSignal.timeout(50_000),
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: `${shout} ${text}` }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } } }),
  }).then((r) => r.json()).catch((e) => ({ error: { message: String(e) } }));
  const data = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData.data;
  if (data) return writeFileSync(`${DIR}/${id}.pcm`, Buffer.from(data, "base64"));
  const why = r.error?.message ?? JSON.stringify(r).slice(0, 200), wait = Number(why.match(/retry in ([\d.]+)s/)?.[1] ?? 5);
  if (tries <= 1 || wait > 70) return console.log("못 만듦", id, why.slice(0, 200));
  await new Promise((ok) => setTimeout(ok, wait * 1000 + 500));
  return make(id, tries - 1);
}
const todo = Object.keys(CALLS).filter((id) => !existsSync(`${DIR}/${id}.pcm`));
await Promise.all(Array.from({ length: 2 }, async () => { while (todo.length) await make(todo.shift()); }));

const have = Object.keys(CALLS).filter((id) => existsSync(`${DIR}/${id}.pcm`));
if (have.length < Object.keys(CALLS).length) { console.log(`${have.length}/${Object.keys(CALLS).length}개. 다시 돌리면 이어서 만든다`); process.exit(1); }
// 앞뒤의 빈 소리를 자르고, 중계 마이크처럼 다듬고, 크기를 맞춘다
const cut = "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.03";
const parts = [], at = {};
let n = 0;
for (const id of have) {
  const mp3 = execFileSync("ffmpeg", ["-v", "error", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", `${DIR}/${id}.pcm`, "-af",
    `${cut},areverse,${cut},areverse,atempo=1.08,highpass=f=130,equalizer=f=2800:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=4:attack=4:release=90:makeup=2,loudnorm=I=-15:TP=-1.5:LRA=7,aresample=24000`,
    "-ac", "1", "-c:a", "libmp3lame", "-b:a", "40k", "-write_xing", "0", "-id3v2_version", "0", "-f", "mp3", "-"]);
  at[id] = [n, mp3.length];
  parts.push(mp3);
  n += mp3.length;
}
writeFileSync("src/assets/voice.bin", Buffer.concat(parts));
writeFileSync("src/assets/voice.json", JSON.stringify(at) + "\n");
console.log(`${have.length}개, ${Math.round(n / 1024)}KB`);
