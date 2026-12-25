import type { BatId } from "./coins";
// 모든 소리는 Web Audio로 합성한다. 첫 터치 전에는 AudioContext를 만들지 않는다.
let ctx: BaseAudioContext | null = null;
let out: AudioNode;
let sfx: GainNode; // 타격음은 관중보다 앞에 나오게 키운다
let echo: GainNode; // 텅 빈 하늘과 관중석에서 돌아오는 메아리
let noise: AudioBuffer;
let master: GainNode | null = null;
let loud = 1;
let crowdGain: GainNode;
let crowdTone: BiquadFilterNode;
const MURMUR = 0.12;

/** 소리 경로를 만든다. 테스트에서는 OfflineAudioContext를 넣는다. */
export function setup(c: BaseAudioContext) {
  ctx = c;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  master = c.createGain();
  master.gain.value = loud;
  // 리미터가 놓친 첫 순간(최고 약 3.7)을 부드럽게 눌러, 1을 넘어 찌그러지지 않게 한다
  const into = c.createGain();
  into.gain.value = 0.25;
  const soft = c.createWaveShaper();
  soft.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.95 * Math.tanh((i / 1024 - 1) * 4 * 0.85));
  limiter.connect(into).connect(soft).connect(master).connect(c.destination);
  out = limiter;
  sfx = c.createGain();
  sfx.gain.value = 3;
  sfx.connect(limiter);
  echo = c.createGain();
  const far = c.createBiquadFilter();
  far.type = "lowpass";
  far.frequency.value = 1500;
  for (const [sec, vol] of [[0.17, 0.3], [0.31, 0.17], [0.47, 0.08]]) {
    const d = c.createDelay(1);
    d.delayTime.value = sec;
    const g = c.createGain();
    g.gain.value = vol;
    echo.connect(d).connect(g).connect(far);
  }
  far.connect(limiter);
  noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // 관중: 노이즈를 사람 목소리 대역 두 곳으로 거르고 느리게 흔든다
  crowdGain = c.createGain();
  crowdGain.gain.value = MURMUR;
  crowdTone = c.createBiquadFilter();
  crowdTone.type = "lowpass";
  crowdTone.frequency.value = 900;
  crowdTone.connect(crowdGain).connect(out);
  for (const [f, q, rate, wob] of [[480, 0.9, 1, 0.23], [1050, 1.1, 0.83, 0.37], [2100, 1.2, 1.13, 0.61]]) {
    const src = c.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = rate;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0.8;
    const lfo = c.createOscillator();
    lfo.frequency.value = wob;
    const depth = c.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth).connect(g.gain);
    src.connect(bp).connect(g).connect(crowdTone);
    src.start();
    lfo.start();
  }
}

/** 0 = 무음, 1 = 기본 */
export function volume(v: number) {
  loud = v;
  if (master) master.gain.value = v;
  // 아이폰은 무음 모드에서 웹 소리를 막는다. 미디어로 알리면 들린다. 소리를 0으로 두면 듣던 음악을 끊지 않는다
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = v > 0 ? "playback" : "ambient";
}

/** 사용자 터치 안에서 부른다 */
export function unlock() {
  if (!ctx) {
    try { setup(new AudioContext({ latencyHint: "interactive" })); } catch { return; }
  }
  if (ctx instanceof AudioContext && ctx.state !== "running") void ctx.resume();
}

export function pause(hidden: boolean) {
  if (ctx instanceof AudioContext) void (hidden ? ctx.suspend() : ctx.resume());
}

function burst(type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack: number, decay: number, wait = 0, far = false) {
  if (!ctx) return;
  const t = ctx.currentTime + wait;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
  const g = ctx.createGain();
  g.gain.value = 0; // 예약한 시각 직전에 소리가 새어 딱 튀는 것을 막는다
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  src.connect(f).connect(g).connect(sfx);
  if (far) g.connect(echo);
  src.start(t, Math.random() * 3);
  src.stop(t + attack + decay + 0.02);
}

function ring(freq: number, peak: number, decay: number, wait = 0, far = false) {
  if (!ctx) return;
  const t = ctx.currentTime + wait;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(freq * 1.06, t);
  o.frequency.exponentialRampToValueAtTime(freq, t + 0.012);
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(sfx);
  if (far) g.connect(echo);
  o.start(t);
  o.stop(t + decay + 0.02);
}

/** 음이 뚝 떨어지는 묵직한 한 방. 폰 스피커에서도 들리도록 높은 데서 시작한다 */
function thump(f0: number, f1: number, peak: number, decay: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = "triangle";
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.5);
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(sfx);
  o.start(t);
  o.stop(t + decay + 0.02);
}

/** 정타: 나무는 "빡!" 하고 짧게 끊긴다. 금속은 같은 타격 위에 "깡~" 하는 울림이 남는다 */
export function crack(perfect = false, metal = false) {
  const p = perfect ? 1.35 : 1;
  burst("highpass", 2600, 1800, 0.7, 0.9, 0.001, 0.018, 0, true);
  burst("bandpass", 2700, 1700, 0.8, 1.5 * p, 0.001, 0.04, 0, true);
  burst("bandpass", 1250, 620, 0.9, 1.3 * p, 0.001, 0.055, 0, true);
  ring(540, 0.5, 0.07);
  ring(1010, 0.32, 0.05, 0, true);
  thump(320, 78, 0.95 * p, perfect ? 0.26 : 0.17);
  if (perfect) {
    thump(130, 44, 0.9, 0.4); // 가슴을 치는 낮은 울림
    burst("lowpass", 900, 180, 0.7, 0.5, 0.002, 0.3, 0.03, true); // 관중석에 부딪혀 돌아온다
  }
  if (!metal) return;
  const long = perfect ? 0.95 : 0.7;
  ring(2480, 0.34, long, 0, true);
  ring(2490, 0.15, long); // 살짝 어긋난 두 음이 맥놀이를 만들어 쇠가 우는 느낌을 준다
  ring(4040, 0.13, long * 0.6, 0, true);
}

/** 판정 글자가 화면에 꽂히는 소리. big이면 더 묵직하다 */
export function stamp(big: boolean) {
  thump(big ? 210 : 260, big ? 48 : 90, big ? 0.85 : 0.5, big ? 0.34 : 0.16);
  burst("lowpass", big ? 1500 : 1900, 260, 0.8, big ? 0.6 : 0.35, 0.001, big ? 0.13 : 0.07, 0, big);
  burst("bandpass", 900, 4200, 1.2, big ? 0.16 : 0.09, 0.09, 0.09, 0.07); // 꼬리획이 휙 그어진다
}

/** 배트의 능력이 걸리는 소리 */
export function charge() {
  [330, 495, 660].forEach((f, i) => ring(f, 0.07, 0.16, i * 0.06));
}

/** 잘 맞았을 때 배트마다 덧붙는 소리 */
export function impact(id: BatId) {
  const chime = (notes: number[], peak: number, gap: number) => notes.forEach((f, i) => ring(f, peak, 0.4, 0.03 + i * gap, true));
  if (id === "blossom") chime([1319, 1568, 1976, 2637], 0.08, 0.06);
  else if (id === "galaxy") chime([988, 1480, 2217, 2960], 0.08, 0.09);
  else if (id === "gold") chime([1976, 2637, 2637], 0.12, 0.07);
  else if (id === "melon") { burst("lowpass", 900, 200, 1.2, 0.9, 0.001, 0.12, 0.02, true); burst("bandpass", 1700, 700, 1, 0.4, 0.002, 0.14, 0.05); }
  else if (id === "wave") burst("bandpass", 500, 2600, 0.7, 0.55, 0.05, 0.45, 0.02, true);
  else if (id === "flame") burst("lowpass", 1600, 160, 0.7, 0.8, 0.02, 0.5, 0.01, true);
  else if (id === "bolt") for (let i = 0; i < 5; i++) burst("highpass", 5200, 1800, 1, 0.5 - i * 0.07, 0.001, 0.035, 0.01 + i * 0.045, true);
  else if (id === "snow") { burst("highpass", 6800, 3600, 0.9, 0.42, 0.001, 0.09, 0.01, true); chime([2093, 3136, 2794, 4186], 0.07, 0.045); }
  else if (id === "nacre") { burst("bandpass", 4200, 2600, 1.4, 0.4, 0.001, 0.05, 0.01, true); chime([587, 880, 1175, 1760, 2349], 0.09, 0.05); }
  else if (id === "dokkaebi") { thump(120, 36, 1, 0.55); burst("lowpass", 1100, 140, 0.8, 0.75, 0.03, 0.6, 0.01, true); chime([196, 185], 0.12, 0.14); }
  else if (id === "tiger") { for (let i = 0; i < 3; i++) burst("bandpass", 3200 - i * 500, 700, 1.6, 0.5, 0.004, 0.09, 0.01 + i * 0.05, true); thump(95, 34, 0.9, 0.5); burst("lowpass", 420, 90, 1.4, 0.6, 0.05, 0.55, 0.08, true); }
  else if (id === "firework") for (let i = 0; i < 5; i++) { burst("lowpass", 900 - i * 90, 130, 0.8, 0.7 - i * 0.09, 0.002, 0.16, 0.02 + i * 0.1, true); burst("highpass", 5600, 3000, 0.8, 0.16, 0.02, 0.22, 0.07 + i * 0.1, true); }
  else if (id === "maple") { for (let i = 0; i < 4; i++) burst("highpass", 4200 - i * 500, 2200, 0.8, 0.3 - i * 0.05, 0.004, 0.07, 0.01 + i * 0.06, true); chime([1175, 1397, 1760], 0.08, 0.08); }
  else if (id === "honey") { for (let i = 0; i < 6; i++) burst("bandpass", 240 + (i % 2) * 50, 210, 9, 0.7 - i * 0.08, 0.01, 0.07, 0.02 + i * 0.05, true); chime([784, 988], 0.09, 0.09); }
  else if (id === "celadon") chime([1568, 2349, 3136, 4699], 0.09, 0.03);
  else if (id === "neon") { burst("bandpass", 300, 3400, 5, 0.6, 0.01, 0.22, 0.01, true); chime([880, 1320, 1760, 2640], 0.08, 0.045); }
  else if (id === "moon") { thump(140, 55, 0.6, 0.5); chime([523, 784, 1047, 1568], 0.1, 0.12); }
  else if (id === "dragon") { thump(80, 28, 1, 0.7); burst("lowpass", 260, 900, 1.5, 0.7, 0.12, 0.6, 0.01, true); burst("bandpass", 900, 300, 1.4, 0.5, 0.08, 0.5, 0.12, true); chime([294, 440, 587], 0.1, 0.1); }
  else if (id === "heavy") { thump(150, 42, 1, 0.42); burst("lowpass", 300, 60, 0.7, 0.6, 0.002, 0.35, 0, true); }
}

/** 능력이 걸린 공이 튀어 나가며 조각이 흩어지는 소리 */
export function rattle() {
  for (let i = 0; i < 5; i++) burst("bandpass", 2600 - i * 200, 700, 1.1, 0.24 * 0.8 ** i, 0.001, 0.05, 0.1 + i * 0.085, true);
}

/** 공이 포수 미트에 꽂히는 소리 */
export function mitt() {
  burst("lowpass", 1300, 300, 0.8, 0.9, 0.001, 0.06, 0, true);
  burst("bandpass", 950, 700, 1.4, 0.5, 0.001, 0.045);
  ring(150, 0.5, 0.08);
}

/** 투수가 팔을 휘두르며 공을 채는 소리 */
export function whip() {
  burst("bandpass", 600, 2400, 1.3, 0.3, 0.07, 0.07);
  burst("highpass", 2600, 2000, 0.7, 0.24, 0.001, 0.03, 0.075);
}

/** 풀스윙의 박자. 딱, 딱 다음 세 번째 박자에 공이 온다 */
export function beat(strong: boolean) {
  burst("bandpass", strong ? 1900 : 1300, strong ? 1500 : 1000, 2.2, 1.1, 0.001, 0.05);
  ring(strong ? 1180 : 790, 0.4, 0.09);
}

/** 날아오는 공. sec 뒤에 홈플레이트를 지날 때 가장 크고 높다. 스피커가 늦는 만큼 앞당긴다 */
export function incoming(sec: number) {
  if (!ctx) return;
  const c = ctx, t = c.currentTime, hit = t + Math.max(0.2, sec - ((c as { outputLatency?: number }).outputLatency || 0));
  const g = c.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0.012, t);
  g.gain.exponentialRampToValueAtTime(0.75, hit);
  g.gain.exponentialRampToValueAtTime(0.0001, hit + 0.12);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 1.8;
  f.frequency.setValueAtTime(320, t);
  f.frequency.exponentialRampToValueAtTime(2600, hit);
  f.frequency.exponentialRampToValueAtTime(700, hit + 0.12);
  const src = c.createBufferSource();
  src.buffer = noise;
  src.connect(f).connect(g).connect(sfx);
  src.start(t);
  src.stop(hit + 0.15);
}

/** 손에 쥔 폰이 울리도록 스피커를 낮고 세게 떤다. 진동이 없는 아이폰에서도 손에 전해진다 */
export function slam(best: boolean) {
  thump(210, 95, 1.3, best ? 0.55 : 0.32);
  for (let i = 0; i < (best ? 5 : 3); i++) burst("lowpass", 420, 150, 1.4, 1.1 * 0.75 ** i, 0.002, 0.07, i * 0.055);
}

/** 힘이 차오르는 소리. k는 찬 정도(0~1)이고 찰수록 높다 */
export function fill(k: number) {
  ring(260 + 520 * k * k, 0.1 + 0.16 * k, 0.09);
  burst("bandpass", 700 + 1500 * k, 600 + 1300 * k, 2, 0.12 + 0.2 * k, 0.001, 0.035);
}
/** 가득 찼다 */
export function full() {
  beat(true);
  [1175, 1760].forEach((f) => ring(f, 0.3, 0.28));
}

/** 얼굴을 때리는 소리. k는 세기(0~1.25), n번째마다 조금씩 다르게 들린다 */
export function smack(k: number, n: number) {
  const v = 0.92 + ((n * 7) % 5) * 0.045;
  thump(230 * v, 62, 0.55 + 0.6 * k, 0.1 + 0.08 * k);
  burst("lowpass", 1500 * v, 260, 0.9, 0.5 + 0.7 * k, 0.001, 0.07);
  burst("bandpass", 1900 * v, 900, 1.1, 0.35 + 0.5 * k, 0.001, 0.03);
}
/** 유리가 깨지는 소리 */
export function shatter() {
  burst("highpass", 5200, 3600, 0.8, 0.4, 0.001, 0.09);
  [2350, 3140, 4020, 5230].forEach((f, i) => ring(f, 0.09, 0.14, 0.012 + i * 0.03));
}

/** 버튼이나 투구 게이지를 맞춘 순간의 짧은 확인음. good이면 두 음 */
export function tick(good: boolean) {
  ring(good ? 880 : 420, 0.12, 0.09);
  if (good) ring(1320, 0.12, 0.16, 0.07);
}

/** 홈런 불꽃 */
export function boom(i: number) {
  burst("lowpass", 420, 90, 0.6, 0.5, 0.004, 0.55, 0, true);
  ring(58, 0.35, 0.3);
  for (let n = 0; n < 7; n++) burst("highpass", 3200, 2600, 0.7, 0.05, 0.001, 0.03, 0.22 + n * 0.05 + (i % 3) * 0.013);
}

/** 홈런 확정: 야구장 오르간 네 음 */
export function fanfare() {
  [392, 523, 659, 784].forEach((f, i) => {
    const long = i === 3 ? 0.9 : 0.2;
    ring(f, 0.13, long, i * 0.13, true);
    ring(f * 2, 0.06, long * 0.7, i * 0.13, true);
    ring(f * 3, 0.025, long * 0.5, i * 0.13);
  });
}

/** 빗맞음: 덜 울리는 짧은 "틱" */
export function thud() {
  burst("highpass", 1800, 1300, 0.7, 0.4, 0.001, 0.025);
  ring(420, 0.3, 0.05);
  ring(1480, 0.34, 0.16, 0, true);
  ring(2430, 0.12, 0.1);
}

/** 헛스윙: 바람 가르는 소리 */
export function whoosh() {
  burst("bandpass", 420, 1500, 1.6, 0.42, 0.09, 0.17);
}

/** 슬로모션: 주변 소리가 먹먹해지고 낮은 울림만 남았다가 돌아온다 */
export function slow(sec: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  crowdTone.frequency.setTargetAtTime(180, t, 0.05);
  crowdTone.frequency.setTargetAtTime(900, t + sec, 0.2);
  ring(46, 0.55, sec);
  burst("lowpass", 240, 70, 0.8, 0.4, sec * 0.6, sec * 0.5);
}

/** 0 = 웅성거림, 1 = 홈런 함성 */
export function crowd(level: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const tau = level > 0 ? 0.35 : 0.9;
  crowdGain.gain.setTargetAtTime(MURMUR + level * 0.32, t, tau);
  crowdTone.frequency.setTargetAtTime(900 + level * 2600, t, tau);
}
