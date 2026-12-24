import { bus, duck } from "./audio";
import type { Call } from "./cast";
import at from "./assets/voice.json";
import url from "./assets/voice.bin?url";
import { settings } from "./store";

// 중계석 목소리. 모든 말을 한 파일로 받아 두고, 말할 때마다 그 부분만 풀어서 튼다 (풀어 둔 소리는 폰에 크다)
const SPOTS = at as unknown as Record<Call, [number, number]>;
let pack: Promise<ArrayBuffer | null> | null = null;
/** 첫 터치 때 미리 받는다 */
export const ready = () => settings.voice ? (pack ??= fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null).then((b) => {
  if (!b) pack = null; // 다음에 다시 받아 본다
  return b;
})) : null;

let turn = 0, now: { src: AudioBufferSourceNode; gain: GainNode } | null = null, waiting: Call | null = null;

/** 하던 말을 멈춘다 */
export function hush() {
  turn++;
  waiting = null;
  if (!now) return;
  const { src, gain } = now, t = gain.context.currentTime;
  now = null;
  gain.gain.setTargetAtTime(0, t, 0.03);
  src.stop(t + 0.15);
  duck(false);
}

/** 한마디 한다. 하던 말은 끊는다. then: 이어서 할 말, soft: 말하는 중이면 하지 않는다, queue: 하던 말이 끝나면 한다 */
export async function speak(call: Call, { then = null, soft = false, queue = false }: { then?: Call | null; soft?: boolean; queue?: boolean } = {}) {
  if (!settings.voice || !settings.volume) return;
  if (now && soft) return;
  if (now && queue) return void (waiting = call);
  hush();
  const mine = turn, asked = performance.now(), data = await ready(), io = bus();
  if (!data || !io || mine !== turn || performance.now() - asked > 1500) return; // 늦게 온 말은 장면에 맞지 않는다
  const [from, size] = SPOTS[call];
  const sound = await io.ctx.decodeAudioData(data.slice(from, from + size)).catch(() => null);
  if (!sound || mine !== turn) return;
  const src = io.ctx.createBufferSource(), gain = io.ctx.createGain();
  src.buffer = sound;
  gain.gain.value = 1.5;
  src.connect(gain).connect(io.out);
  waiting = then;
  now = { src, gain };
  duck(true);
  src.onended = () => {
    if (now?.src !== src) return;
    now = null;
    duck(false);
    const next = waiting;
    waiting = null;
    if (next) setTimeout(() => mine === turn && void speak(next), 180);
  };
  src.start();
}
