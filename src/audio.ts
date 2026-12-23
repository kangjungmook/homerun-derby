// 모든 소리는 Web Audio로 합성한다. 첫 터치 전에는 AudioContext를 만들지 않는다.
let ctx: BaseAudioContext | null = null;
let out: AudioNode;
let sfx: GainNode; // 타격음은 관중보다 앞에 나오게 키운다
let noise: AudioBuffer;
let crowdGain: GainNode;
let crowdTone: BiquadFilterNode;
const MURMUR = 0.035;

/** 소리 경로를 만든다. 테스트에서는 OfflineAudioContext를 넣는다. */
export function setup(c: BaseAudioContext) {
  ctx = c;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.connect(c.destination);
  out = limiter;
  sfx = c.createGain();
  sfx.gain.value = 3;
  sfx.connect(limiter);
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

function burst(type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack: number, decay: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  src.connect(f).connect(g).connect(sfx);
  src.start(t, Math.random() * 3);
  src.stop(t + attack + decay + 0.02);
}

function ring(freq: number, peak: number, decay: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(freq * 1.06, t);
  o.frequency.exponentialRampToValueAtTime(freq, t + 0.012);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(sfx);
  o.start(t);
  o.stop(t + decay + 0.02);
}

/** 정타: 짧고 단단한 나무 소리 */
export function crack() {
  burst("highpass", 1800, 1200, 0.7, 0.9, 0.001, 0.035);
  burst("bandpass", 1500, 900, 1.2, 1.1, 0.001, 0.09);
  ring(1180, 0.5, 0.07);
  ring(520, 0.7, 0.11);
  ring(190, 0.6, 0.09);
}

/** 빗맞음: 둔하고 낮은 소리 */
export function thud() {
  burst("bandpass", 520, 300, 1.5, 0.7, 0.002, 0.07);
  ring(265, 0.45, 0.09);
  ring(130, 0.4, 0.08);
}

/** 헛스윙: 바람 가르는 소리 */
export function whoosh() {
  burst("bandpass", 420, 1500, 1.6, 0.42, 0.09, 0.17);
}

/** 피칭머신이 공을 뱉는 소리. 타이밍의 기준이 된다. */
export function thump() {
  burst("lowpass", 700, 240, 0.7, 0.28, 0.002, 0.09);
}

/** 0 = 웅성거림, 1 = 홈런 함성 */
export function crowd(level: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const tau = level > 0 ? 0.35 : 0.9;
  crowdGain.gain.setTargetAtTime(MURMUR + level * 0.32, t, tau);
  crowdTone.frequency.setTargetAtTime(900 + level * 2600, t, tau);
}
