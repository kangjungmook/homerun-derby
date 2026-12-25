import * as THREE from "three";
import type { BatId } from "../coins";
import { oklch } from "./color";

const STYLE: Record<BatId, number> = { standard: 0, flame: 1, bolt: 2, wave: 3, galaxy: 4, blossom: 5, melon: 6, gold: 7, light: 8, heavy: 9, torpedo: 10, metal: 11, snow: 12, nacre: 13, dokkaebi: 14, tiger: 15, firework: 16, maple: 17, honey: 18, celadon: 19, neon: 20, moon: 21, dragon: 22 };
/** 배트의 세 가지 색: 바탕, 밝은 곳, 짙은 곳 */
export const TINT: Record<BatId, [THREE.Color, THREE.Color, THREE.Color]> = {
  standard: [oklch(0.8, 0.15, 75), oklch(0.97, 0.05, 90), oklch(0.6, 0.15, 50)],
  light: [oklch(0.82, 0.1, 235), oklch(0.98, 0.02, 230), oklch(0.6, 0.14, 250)],
  heavy: [oklch(0.72, 0.13, 60), oklch(0.95, 0.07, 85), oklch(0.42, 0.06, 50)],
  torpedo: [oklch(0.65, 0.23, 28), oklch(0.96, 0.05, 60), oklch(0.45, 0.18, 25)],
  metal: [oklch(0.83, 0.15, 75), oklch(0.99, 0.02, 95), oklch(0.65, 0.18, 45)],
  blossom: [oklch(0.8, 0.13, 5), oklch(0.96, 0.03, 5), oklch(0.62, 0.2, 5)],
  melon: [oklch(0.63, 0.23, 22), oklch(0.95, 0.05, 130), oklch(0.5, 0.14, 145)],
  wave: [oklch(0.66, 0.15, 240), oklch(0.98, 0.02, 220), oklch(0.42, 0.14, 255)],
  bolt: [oklch(0.88, 0.18, 98), oklch(0.99, 0.04, 100), oklch(0.6, 0.22, 290)],
  flame: [oklch(0.72, 0.2, 48), oklch(0.96, 0.12, 95), oklch(0.5, 0.21, 28)],
  galaxy: [oklch(0.62, 0.23, 305), oklch(0.97, 0.03, 300), oklch(0.6, 0.18, 250)],
  snow: [oklch(0.78, 0.11, 228), oklch(0.98, 0.015, 220), oklch(0.5, 0.15, 250)],
  nacre: [oklch(0.8, 0.13, 185), oklch(0.97, 0.03, 160), oklch(0.62, 0.19, 320)],
  dokkaebi: [oklch(0.66, 0.18, 242), oklch(0.96, 0.06, 200), oklch(0.42, 0.2, 268)],
  tiger: [oklch(0.74, 0.19, 58), oklch(0.97, 0.06, 90), oklch(0.5, 0.19, 32)],
  firework: [oklch(0.72, 0.21, 12), oklch(0.98, 0.04, 90), oklch(0.68, 0.17, 230)],
  maple: [oklch(0.64, 0.22, 34), oklch(0.93, 0.11, 88), oklch(0.46, 0.18, 26)],
  honey: [oklch(0.82, 0.17, 80), oklch(0.98, 0.08, 98), oklch(0.56, 0.14, 58)],
  celadon: [oklch(0.74, 0.08, 168), oklch(0.98, 0.012, 150), oklch(0.46, 0.07, 178)],
  neon: [oklch(0.68, 0.27, 350), oklch(0.98, 0.03, 330), oklch(0.82, 0.16, 195)],
  moon: [oklch(0.88, 0.13, 90), oklch(0.98, 0.05, 98), oklch(0.5, 0.16, 270)],
  dragon: [oklch(0.7, 0.14, 208), oklch(0.93, 0.13, 92), oklch(0.42, 0.14, 242)],
  gold: [oklch(0.84, 0.17, 85), oklch(0.98, 0.08, 95), oklch(0.65, 0.15, 65)],
};

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return 0.55 * noise(p) + 0.28 * noise(p * 2.1 + 7.0) + 0.17 * noise(p * 4.3 + 3.0); }`;

/** 맞는 순간의 대표 장면과 공이 끌고 가는 꼬리. 배트마다 그림이 다르다 */
export function createImpact(scene: THREE.Scene) {
  const mat = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // 알파를 미리 곱해, 빛은 더하고 물체는 덮는다
  });
  const u = {
    uK: { value: 0 }, uT: { value: 0 }, uSeed: { value: 0 }, uStyle: { value: 0 },
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() },
  };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(u,
    `varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    /* glsl */ `
    uniform float uK, uT, uSeed; uniform int uStyle; uniform vec3 uA, uB, uC; varying vec2 vU;
    ${NOISE}
    const float PI = 3.14159265;
    /** 끝이 뾰족한 빛살. n갈래, 길이 len, 굵기 w */
    float rays(vec2 p, float n, float len, float w, float seed) {
      float r = length(p), a = (atan(p.y, p.x) / (2.0 * PI) + 0.5) * n + seed, id = mod(floor(a), n);
      float h = hash(vec2(id, seed + 1.0)), L = len * (0.3 + 0.7 * h);
      float off = (fract(a) - 0.5 - (h - 0.5) * 0.4) * 2.0 * PI / n * r;
      float wide = w * (0.5 + h) * max(0.0, 1.0 - r / L);
      return smoothstep(wide, wide * 0.25, abs(off)) * step(r, L);
    }
    /** 고르지 않게 번지는 충격파 */
    float ringAt(vec2 p, float R, float w) {
      float r = length(p), n = noise(p / max(r, 0.001) * 2.6 + uSeed), m = noise(p / max(r, 0.001) * 9.0 + uSeed);
      float x = (r - R * (0.93 + 0.12 * n)) / w; // 바깥은 날카롭고 안쪽은 흐리다
      return (x > 0.0 ? smoothstep(0.6, 0.0, x) : exp(x * 2.4)) * smoothstep(0.25, 0.7, n * 0.6 + m * 0.5);
    }
    /** 다섯 갈래 단풍잎. x는 잎 안쪽, y는 잎맥 */
    vec2 leaf(vec2 p) {
      float r = length(p), t = atan(p.x, p.y), e = 0.2, v = 9.0;
      for (int i = -2; i <= 2; i++) {
        float o = float(i), L = 1.0 - 0.1 * o * o, d = abs(t - o * 0.92);
        e = max(e, L * (1.0 - pow(min(d / 0.5, 1.0), 0.8)));
        e = max(e, L * 0.74 * (1.0 - min(abs(d - 0.23) / 0.13, 1.0) * 0.6) * step(d, 0.36));
        if (d < 1.2) v = min(v, r * sin(d));
      }
      float stem = smoothstep(0.035, 0.015, abs(p.x)) * step(p.y, 0.0) * step(-0.72, p.y);
      return vec2(max(smoothstep(e, e - 0.03, r), stem), smoothstep(0.03, 0.008, v) * step(r, e * 0.86));
    }
    float seg(vec2 p, vec2 a, vec2 b, float w0, float w1) {
      vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
      return smoothstep(0.008, -0.004, length(p - a - d * t) - mix(w0, w1, t));
    }
    float jag(float x, float s) { return (noise(vec2(x * 7.0, s)) - 0.5) * 0.3 + (noise(vec2(x * 19.0, s + 9.0)) - 0.5) * 0.13; }
    void main() {
      vec2 p = vU; float r = length(p), a = atan(p.y, p.x), k = uK;
      float grow = 1.0 - exp(-k * 7.0), fade = 1.0 - smoothstep(0.35, 1.0, k), pop = 1.0 - smoothstep(0.0, 0.32, k);
      vec3 add = vec3(0.0), c = vec3(0.0); float al = 0.0;
      float core = exp(-r * r * (22.0 + 160.0 * k)) * pop;
      if (uStyle == 0) {
        float s = rays(p, 15.0, 0.95 * grow + 0.05, 0.045, uSeed);
        s *= smoothstep(k * 0.9 - 0.12, k * 0.9 + 0.1, r);
        add = mix(uB, uA, smoothstep(0.1, 0.7, r)) * s * fade * 1.3 + uA * ringAt(p, 0.62 * grow, 0.02 + 0.05 * (1.0 - k)) * fade * 0.7;
      } else if (uStyle == 1 || uStyle == 14) {
        vec2 q = p; q.y -= 0.25 * k; q.y *= 1.0 - 0.22 * smoothstep(-0.2, 0.6, q.y);
        float R = 0.32 + 0.66 * grow;
        vec2 dir = p / max(r, 0.001);
        float lt = k * 0.55, n = fbm(p * 3.2 - dir * lt * 3.0 - vec2(0.0, lt * 3.5) + uSeed);
        float lick = fbm(dir * 3.0 + uSeed + vec2(r * 2.0 - lt * 6.0, r * 1.5));
        float d = (R - length(q)) / R * 1.25 + (n - 0.5) * 1.7 + (lick - 0.5) * 0.8 - smoothstep(0.25, 1.0, k) * 1.5;
        d *= 1.0 - smoothstep(0.75, 1.0, r);
        c = mix(uC * 0.55, uC, smoothstep(0.0, 0.18, d));
        c = mix(c, uA, smoothstep(0.15, 0.6, d));
        c = mix(c, uB * 1.15, smoothstep(0.55, 1.25, d));
        al = smoothstep(0.0, 0.12, d);
        add = c * al; al *= 0.75; c *= 0.0;
        add += uC * exp(-r * r * 5.0) * 0.35 * fade;
        if (uStyle == 14) { // 불길 속에서 뿔과 눈매가 잠깐 드러난다
          vec2 f = vec2(abs(p.x), p.y - 0.02) / (0.6 + 0.4 * grow);
          float horn = smoothstep(0.02, 0.0, abs(f.x - 0.2 - 0.34 * sqrt(max(0.0, f.y - 0.2))) - 0.085 * (1.0 - smoothstep(0.2, 0.78, f.y))) * smoothstep(0.2, 0.42, f.y) * step(f.y, 0.78);
          vec2 e = mat2(0.9, -0.43, 0.43, 0.9) * (f - vec2(0.2, 0.05));
          float eye = smoothstep(0.03, 0.0, length(e * vec2(1.0, 2.1)) - 0.16) * smoothstep(0.05, 0.03, e.y);
          float slit = smoothstep(0.02, 0.0, length(e * vec2(1.0, 4.2) + vec2(0.0, 0.05)) - 0.1) * smoothstep(0.03, 0.02, e.y);
          float face = smoothstep(0.05, 0.22, k) * (1.0 - smoothstep(0.5, 0.85, k));
          add = mix(add, uC * 0.12, eye * face * 0.95); al = max(al, eye * face);
          add += (uB * slit * 1.7 + mix(uA, uB, smoothstep(0.3, 0.8, f.y)) * horn * 1.1) * face;
        }
      } else if (uStyle == 2) {
        float beat = floor(uT * 9.0), g = 0.0, h = 0.0;
        for (int i = 0; i < 7; i++) {
          float s = float(i) * 3.7 + uSeed + beat * 1.3, t = (float(i) + (hash(vec2(float(i), uSeed)) - 0.5) * 0.7) / 7.0 * 2.0 * PI + uSeed;
          vec2 d = vec2(cos(t), sin(t)), q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));
          float L = (0.6 + 0.38 * hash(vec2(s, 2.0))) * min(1.0, 0.45 + grow), on = step(0.0, q.x) * (1.0 - smoothstep(L * 0.8, L, q.x));
          float e = abs(q.y - jag(q.x, s) * smoothstep(0.0, 0.25, q.x));
          float w = 0.02 * (1.0 - q.x / L) + 0.004;
          g += smoothstep(w, w * 0.35, e) * on; h += exp(-e * 24.0) * on * 0.5;
          float x2 = q.x - L * 0.4, bend = (hash(vec2(s, 5.0)) > 0.5 ? 0.75 : -0.75);
          float e2 = abs(q.y - jag(L * 0.4, s) - x2 * bend - jag(q.x, s + 4.0) * 0.6 * smoothstep(0.0, 0.1, x2)), on2 = step(0.0, x2) * (1.0 - smoothstep(L * 0.3, L * 0.42, x2));
          g += smoothstep(0.009, 0.003, e2) * on2 * 0.9; h += exp(-e2 * 34.0) * on2 * 0.35;
        }
        add = (uB * min(g, 1.3) * 1.5 + uA * h * 0.8 * smoothstep(1.0, 0.6, r) + uC * h * h * 0.5 * smoothstep(1.0, 0.3, r) + uC * exp(-r * r * 7.0) * 0.45) * fade; // 밝기는 깜빡이지 않는다. 빛에 민감한 사람에게 해롭다
      } else if (uStyle == 3) {
        float ang = a + uSeed, crown = noise(vec2(cos(ang), sin(ang)) * 4.5 + uSeed) * 0.65 + noise(vec2(cos(ang), sin(ang)) * 13.0) * 0.35;
        float R = 0.2 + (0.35 + 0.42 * crown * crown * 1.6) * grow, in0 = 0.12 + 0.5 * grow * (0.35 + 0.65 * k) * (0.75 + 0.3 * crown);
        float body = smoothstep(R, R - 0.03, r) * smoothstep(in0 - 0.1, in0 + 0.03, r);
        float streak = noise(vec2(ang * 16.0, r * 4.0 - uT * 6.0)), t = clamp((r - in0) / max(R - in0, 0.01), 0.0, 1.0);
        c = mix(uC, uA, smoothstep(0.05, 0.55, t + (streak - 0.5) * 0.5));
        c = mix(c, uB, max(smoothstep(0.72, 0.92, t), smoothstep(0.68, 0.8, streak) * 0.75));
        al = body * fade * 0.95;
        add = uA * exp(-r * r * 6.0) * 0.4 * pop;
      } else if (uStyle == 4) {
        float R = 0.25 + 0.75 * grow; vec2 q = p / R; float s = length(q), t = a + 2.6 * log(s + 0.12) - uT * 2.2;
        float n = fbm(vec2(cos(t), sin(t)) * 1.6 + q * 2.5 + uSeed), arm = pow(0.5 + 0.5 * cos(2.0 * t + (n - 0.5) * 2.5), 2.2);
        float d = arm * (0.45 + n) * smoothstep(1.0, 0.25, s) + exp(-s * s * 26.0) * 1.3;
        add = (mix(uC, uA, smoothstep(0.1, 0.6, n * arm + 0.2 * (1.0 - s))) * d * 1.4 + uB * pow(d, 3.0) * 0.55) * fade;
        vec2 g = q * 11.0, id = floor(g), f = fract(g) - 0.5; float star = hash(id + uSeed);
        vec2 z = abs(f - (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.5);
        add += uB * step(0.8, star) * smoothstep(0.11, 0.0, z.x + z.y + 7.0 * z.x * z.y) * smoothstep(1.0, 0.7, s) * fade * 1.4;
        al = 0.35 * smoothstep(1.0, 0.2, s) * fade;
      } else if (uStyle == 5) {
        for (int i = 0; i < 2; i++) {
          float o = float(i), t = a + uSeed + o * 0.63 + k * (0.7 - o * 1.2), R = (0.2 + (0.72 - 0.3 * o) * grow);
          float q = abs(fract(t / (2.0 * PI) * 5.0) - 0.5) * 2.0; // 꽃잎 가운데가 0
          float edge = R * (0.42 + 0.58 * sqrt(max(0.0, 1.0 - q * q)) - 0.13 * exp(-q * q * 60.0));
          float m = smoothstep(edge, edge - 0.012, r), in1 = r / max(edge, 0.01);
          vec3 pc = mix(uC, uA, smoothstep(0.0, 0.45, in1)); pc = mix(pc, uB, smoothstep(0.35, 1.0, in1) * 0.85);
          pc *= 0.93 + 0.07 * sin(q * 26.0) * smoothstep(0.2, 0.7, in1); pc *= 1.0 - 0.28 * smoothstep(0.75, 1.0, q) * (1.0 - in1 * 0.5);
          float am = m * (0.92 - 0.12 * o) * fade; c = mix(c, pc, am / max(am + al * (1.0 - am), 0.001)); al = am + al * (1.0 - am);
        }
        float st = rays(p, 11.0, 0.2 * grow, 0.012, 2.0) * fade; c = mix(c, vec3(1.0, 0.85, 0.35), st); al = max(al, st);
      } else if (uStyle == 6) {
        float n = 6.0, id = floor((a / (2.0 * PI) + 0.5) * n + 0.0), m = 0.0;
        for (int i = 0; i < 6; i++) {
          float t = (float(i) + 0.5) / n * 2.0 * PI - PI + uSeed, h = hash(vec2(float(i), uSeed));
          vec2 d = vec2(cos(t), sin(t)), q = p - d * (0.05 + (0.38 + 0.22 * h) * grow) - vec2(0.0, -0.5 * k * k);
          float turn = (h - 0.5) * 3.2 * k; d = vec2(cos(t + turn), sin(t + turn));
          vec2 l = vec2(dot(q, d), dot(q, vec2(-d.y, d.x))); float s = length(l), wedge = abs(atan(l.y, l.x + 1e-4));
          float in2 = smoothstep(PI / n, PI / n - 0.05, wedge + (noise(l * 24.0) - 0.5) * 0.09) * smoothstep(0.36, 0.35, s);
          vec3 w = mix(uA * 1.05, uA * 0.8, noise(l * 30.0));
          w = mix(w, uB, smoothstep(0.28, 0.305, s)); w = mix(w, uC, smoothstep(0.31, 0.325, s)); w = mix(w, uC * 0.45, smoothstep(0.335, 0.345, s) * step(0.45, noise(l * 40.0)));
          vec2 sd = vec2(l.x - 0.2, abs(l.y) - 0.045); w = mix(w, vec3(0.012), smoothstep(0.02, 0.013, length(sd * vec2(0.62, 1.2)))); 
          sd = vec2(l.x - 0.13, l.y); w = mix(w, vec3(0.012), smoothstep(0.018, 0.012, length(sd * vec2(0.62, 1.2))));
          c = mix(c, w, in2); m = max(m, in2);
        }
        float spl = rays(p, 19.0, 0.98 * grow, 0.05, uSeed + 4.0) * smoothstep(0.95, 0.3, r) * (1.0 - smoothstep(0.1, 0.6, k));
        c = mix(uA, c, m); al = max(m * fade, spl * 0.85);
        add = uB * core * 0.6;
      } else if (uStyle == 7) {
        float s = pow(noise(vec2((a + uT * 0.8) * 5.0 + uSeed, 1.0)), 2.0) * 1.3 + pow(0.5 + 0.5 * cos(a * 12.0 - uT * 2.0), 6.0) * 0.6;
        add = uA * s * smoothstep(1.0, 0.05, r / (0.3 + 0.7 * grow)) * fade * 0.85;
        add += mix(uB, uA, r) * rays(p, 8.0, 0.9 * grow, 0.05, 3.0) * fade * 1.2;
      } else if (uStyle == 8) {
        for (int i = 0; i < 4; i++) {
          float o = float(i), t = a + uSeed + o * 1.7 - k * (3.0 + o), R = (0.38 + 0.15 * o) * (0.35 + 0.65 * grow);
          float x = fract(t / (2.0 * PI)), w = 0.055 * smoothstep(0.0, 0.4, x) * smoothstep(0.5, 0.42, x);
          float b = smoothstep(w, w * 0.2, abs(r - R - 0.1 * (x - 0.25))) * step(0.001, w);
          add += mix(uA, uB, smoothstep(0.1, 0.45, x)) * b * fade * 1.1;
        }
        add += uB * rays(p, 13.0, 0.6 * grow, 0.018, uSeed) * pop;
      } else if (uStyle == 9) {
        float n = fbm(p * 5.0 + uSeed), R = 0.2 + 0.68 * grow;
        float dust = smoothstep(0.24, 0.0, abs(r - R + 0.08) - (n - 0.5) * 0.3);
        c = mix(uC, uA, n * 0.9) * (0.7 + 0.5 * smoothstep(-0.3, 0.6, p.y)); al = dust * (0.35 + 0.65 * n) * fade * 0.9;
        float cr = rays(p, 9.0, 0.95 * grow, 0.085, uSeed) * smoothstep(k * 0.8 - 0.1, k * 0.8 + 0.12, r);
        add = mix(uB, uA, r) * cr * fade * 1.4;
      } else if (uStyle == 10) {
        float t = a * 3.0 + 9.0 * r - uT * 34.0 + uSeed, tw = pow(0.5 + 0.5 * cos(t), 9.0);
        float R = 0.25 + 0.7 * grow;
        add = mix(uB, uA, smoothstep(0.0, 0.45, r)) * tw * smoothstep(R, R * 0.5, r) * smoothstep(0.03, 0.2, r) * fade * 1.4;
        add += uA * ringAt(p, R, 0.03) * fade + uC * exp(-r * r * 6.0) * 0.5 * fade;
        add += uB * rays(p, 10.0, 0.85 * grow, 0.03, uSeed) * pop;
      } else if (uStyle == 12) {
        float t = a + uSeed + k * 0.35, seg = PI / 3.0, w = abs(mod(t, seg) - seg * 0.5), R = 0.96 * grow; // 여섯 갈래 결정이 자란다
        vec2 q = vec2(cos(w), sin(w)) * r; float thin = 0.017 * (1.0 - 0.6 * r), d = q.y;
        for (int i = 0; i < 4; i++) {
          float x0 = 0.2 + 0.19 * float(i), len = 0.27 - 0.045 * float(i);
          vec2 b = q - vec2(x0, 0.0); float s = clamp(dot(b, vec2(0.5, 0.866)), 0.0, len);
          d = min(d, length(b - vec2(0.5, 0.866) * s) * 0.95);
        }
        d = min(d, abs(r * cos(mod(t + seg * 0.5, seg) - seg * 0.5) - 0.17));
        float ice = smoothstep(thin, thin * 0.25, d) * smoothstep(R, R - 0.08, r), halo = exp(-d * 26.0) * smoothstep(R, R * 0.6, r);
        add = (mix(uB, uA, smoothstep(0.35, 1.0, r)) * ice * 1.5 + uA * halo * 0.55) * fade;
        float n = fbm(p * 3.4 + uSeed - p * k * 1.6);
        add += mix(uC, uA, n) * smoothstep(0.42, 0.85, n + 0.25 * (1.0 - r)) * smoothstep(1.0, 0.3, r) * fade * 0.55;
        add += uB * rays(p, 17.0, 0.95 * grow, 0.03, uSeed) * smoothstep(k * 1.2 - 0.1, k * 1.2 + 0.1, r) * pop * 1.2;
      } else if (uStyle == 13) {
        float R = 0.18 + 0.8 * grow, near = 9.0, next = 9.0; vec2 g = p / (0.45 + 0.55 * grow) * 4.2 + uSeed, id = vec2(0.0);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 o = floor(g) + vec2(float(i), float(j)), z = o + vec2(hash(o), hash(o + 5.0)) * 0.85 + 0.07;
          float e = length(g - z);
          if (e < near) { next = near; near = e; id = o; } else next = min(next, e);
        }
        float h = hash(id + 2.0), gap = 0.03 + 0.5 * smoothstep(0.15, 1.0, k) * (0.4 + h), shard = smoothstep(gap, gap + 0.05, next - near);
        shard *= smoothstep(R, R - 0.14, r + (h - 0.5) * 0.3) * smoothstep(k * 0.8 - 0.25, k * 0.8, r + h * 0.16);
        shard *= smoothstep(0.24, 0.3, hash(id + 11.0) + 0.5 * (1.0 - smoothstep(0.0, 0.3, k))); // 군데군데 비어야 깨진 조각으로 보인다
        float hue = h * 1.7 + r * 1.1 + dot(p, vec2(0.6, 0.35)) + uT * 0.9;
        vec3 pearl = 0.62 + 0.38 * cos(2.0 * PI * (hue + vec3(0.02, 0.3, 0.55)));
        pearl = mix(pearl * pearl, uB, 0.1 + 0.4 * smoothstep(0.6, 0.0, near) * h) * (0.55 + 0.45 * hash(id + 4.0));
        c = pearl; al = shard * fade * 0.95;
        add = uB * pow(hash(id + floor(uT * 14.0)), 9.0) * shard * fade * 1.2;
        add += mix(uB, uA, r) * rays(p, 15.0, 0.95 * grow, 0.03, uSeed) * pop * 1.1 + uC * exp(-r * r * 5.0) * 0.35 * fade;
      } else if (uStyle == 15) { // 발톱 세 줄이 위에서 아래로 그어진다
        vec2 q = mat2(0.86, -0.51, 0.51, 0.86) * p; float cut3 = 0.0, glow = 0.0, deep = 0.0;
        for (int i = 0; i < 3; i++) {
          float o = float(i) - 1.0, L = 0.86 - 0.16 * abs(o), x = q.x - o * 0.31 - 0.16 * q.y * q.y + (noise(vec2(q.y * 9.0, o + uSeed)) - 0.5) * 0.035;
          float along = q.y / L, body = max(0.0, 1.0 - along * along), w = 0.085 * pow(body, 0.8) * (0.55 + 0.45 * smoothstep(-1.0, 0.7, along));
          float drawn = smoothstep(-0.04, 0.1, along - 1.0 + (k - 0.03 * float(i)) * 11.0) * step(abs(along), 1.0);
          cut3 = max(cut3, smoothstep(w, w * 0.45, abs(x)) * drawn); deep = max(deep, smoothstep(w * 1.9, w * 1.1, abs(x)) * drawn);
          glow += exp(-abs(x) * 15.0) * body * drawn;
        }
        c = uC * 0.16; al = deep * (1.0 - cut3) * fade * 0.8;
        add = (mix(uA, uB, smoothstep(0.35, 0.95, cut3)) * cut3 * 1.35 + mix(uC, uA, 0.5) * glow * 0.42) * fade;
        add += mix(uB, uA, r) * rays(p, 21.0, 0.95 * grow, 0.028, uSeed) * smoothstep(k * 1.1 - 0.1, k * 1.1 + 0.1, r) * pop;
      } else if (uStyle == 16) { // 폭죽 다섯 발이 잇달아 터진다
        for (int i = 0; i < 5; i++) {
          float o = float(i), kk = clamp((k - o * 0.085) / 0.6, 0.0, 1.0), on = step(o * 0.085, k + 0.001), t0 = o * 2.4 + uSeed;
          vec2 at = i == 0 ? vec2(0.0) : vec2(cos(t0), sin(t0)) * (0.42 + 0.1 * hash(vec2(o, 4.0))), z = p - at; z.y += 0.16 * kk * kk;
          float R = (i == 0 ? 0.62 : 0.36) * (1.0 - exp(-kk * 6.0)), n = i == 0 ? 34.0 : 24.0, d = length(z), g = (atan(z.y, z.x) / (2.0 * PI) + 0.5) * n + o * 0.4;
          float h = hash(vec2(mod(floor(g), n), o)), far = R * (0.42 + 0.58 * sqrt(h)), side = abs(fract(g) - 0.5) * 2.0 * PI / n * d;
          float trail = smoothstep(0.011, 0.002, side) * smoothstep(far * 0.1, far, d) * step(d, far), head = smoothstep(0.024, 0.004, length(vec2(side, d - far)));
          vec3 hue = i == 0 ? uA : i == 1 ? vec3(1.0, 0.72, 0.12) : i == 2 ? uC : i == 3 ? vec3(0.35, 0.9, 0.42) : vec3(0.72, 0.4, 1.0);
          float live = (1.0 - smoothstep(0.45, 1.0, kk)) * on * (0.7 + 0.3 * hash(vec2(h, floor(uT * 24.0))));
          add += (hue * trail * 1.2 + mix(hue, uB, 0.35) * head * 2.0 + hue * exp(-d * d * 26.0) * 0.35 * (1.0 - kk)) * live;
        }
      } else if (uStyle == 17) { // 큰 단풍잎 하나가 펴지고 작은 잎이 흩날린다
        float t = (uSeed - 3.0) * 0.12 + k * 0.5; vec2 l = leaf(mat2(cos(t), -sin(t), sin(t), cos(t)) * (p + vec2(0.0, 0.08)) / (0.2 + 0.62 * grow));
        c = mix(uC, uA, smoothstep(0.0, 0.5, r)); c = mix(c, uB, 0.35 * smoothstep(0.35, 0.85, r) + 0.6 * l.y); al = l.x * fade * 0.96;
        for (int i = 0; i < 7; i++) {
          float o = float(i), h = hash(vec2(o, uSeed)), g = o / 7.0 * 2.0 * PI + uSeed, u = h * 6.0 + k * (3.0 + 3.0 * h);
          vec2 q = p - vec2(cos(g), sin(g)) * (0.3 + 0.5 * grow + 0.05 * h) - vec2(0.12 * sin(k * 7.0 + o), -0.18 * k * k);
          vec2 m = leaf(mat2(cos(u), -sin(u), sin(u), cos(u)) * q / (0.1 + 0.05 * h));
          c = mix(c, mix(uA, i % 2 == 0 ? uB : uC, 0.5), m.x); al = max(al, m.x * fade * smoothstep(0.0, 0.12, k));
        }
        add = uB * rays(p, 13.0, 0.95 * grow, 0.03, uSeed) * pop * 0.8;
      } else if (uStyle == 18) { // 벌집이 칸칸이 퍼지며 꿀이 빛난다
        vec2 g = p / (0.5 + 0.5 * grow) * 5.2, s = vec2(1.0, 1.7320508);
        vec2 q1 = mod(g, s) - s * 0.5, q2 = mod(g - s * 0.5, s) - s * 0.5, q = dot(q1, q1) < dot(q2, q2) ? q1 : q2, id = g - q;
        float h = hash(floor(id * 2.0 + 0.5) + uSeed), far = length(id) / 5.2, d = 0.5 - max(abs(q.x), dot(abs(q), vec2(0.5, 0.8660254)));
        float on = smoothstep(k * 0.9 - 0.35, k * 0.9 - 0.1, far + h * 0.35) * smoothstep(1.0, 0.85, grow * 0.0 + far + h * 0.28);
        float cell = smoothstep(0.03, 0.08, d) * on;
        c = mix(uC, uA, smoothstep(0.03, 0.3, d) * (0.55 + 0.45 * h)); c = mix(c, uB, smoothstep(0.24, 0.05, length(q - vec2(-0.13, 0.17))) * 0.9);
        al = cell * fade * 0.95;
        add = uB * (smoothstep(0.05, 0.0, abs(d - 0.04)) * on * 0.7 + step(0.8, h) * cell * 0.5) * fade + uA * exp(-r * r * 5.0) * 0.4 * fade;
        add += uB * rays(p, 12.0, 0.95 * grow, 0.035, uSeed) * pop;
      } else if (uStyle == 19) { // 유약에 금이 가고, 흰 학 세 마리가 둘레를 난다
        float R = 0.12 + 0.5 * grow, near = 9.0, next = 9.0; vec2 g = p * 6.5 + uSeed;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 o = floor(g) + vec2(float(i), float(j)); float e = length(g - o - vec2(hash(o), hash(o + 5.0)));
          if (e < near) { next = near; near = e; } else next = min(next, e);
        }
        c = mix(uC, uA, smoothstep(0.0, 0.8, r / R) * 0.8 + 0.25 * noise(p * 4.0 + uSeed)); c = mix(c, uB, smoothstep(0.07, 0.01, next - near) * 0.75);
        float ring = smoothstep(0.022, 0.008, abs(r - R * 0.96)) + smoothstep(0.012, 0.004, abs(r - R * 0.86)); c = mix(c, uB, min(ring, 1.0));
        al = max(smoothstep(R, R - 0.02, r) * 0.88, min(ring, 1.0)) * fade;
        float bird = 0.0, tip = 0.0;
        for (int i = 0; i < 3; i++) {
          float t = float(i) * 2.0 * PI / 3.0 + uSeed + k * 1.5, flap = 0.16 * sin(k * 16.0 + float(i));
          vec2 at = vec2(cos(t), sin(t)) * (0.3 + 0.38 * grow), f = vec2(-sin(t), cos(t)), z = p - at, q = vec2(dot(z, vec2(f.y, -f.x)), dot(z, f)) / 0.3;
          vec2 m = vec2(abs(q.x), q.y);
          bird = max(bird, seg(q, vec2(0.0, -0.22), vec2(0.0, 0.2), 0.05, 0.085)); bird = max(bird, seg(q, vec2(0.0, 0.2), vec2(0.05, 0.62), 0.05, 0.026));
          bird = max(bird, seg(m, vec2(0.04, 0.08), vec2(0.42, 0.22 + flap), 0.13, 0.1)); bird = max(bird, seg(m, vec2(0.42, 0.22 + flap), vec2(0.86, -0.02), 0.1, 0.012));
          tip = max(tip, max(seg(q, vec2(0.05, 0.64), vec2(0.03, 0.8), 0.022, 0.008), max(seg(m, vec2(0.03, -0.24), vec2(0.05, -0.62), 0.018, 0.012), seg(m, vec2(0.5, 0.1), vec2(0.86, -0.04), 0.035, 0.012))));
        }
        c = mix(c, uB, bird); c = mix(c, uC * 0.35, tip); al = max(al, max(bird, tip) * fade * smoothstep(0.0, 0.1, k));
        add = uB * rays(p, 15.0, 0.95 * grow, 0.022, uSeed) * pop;
      } else if (uStyle == 20) { // 네온관 도형이 돌며 커진다
        for (int i = 0; i < 4; i++) {
          float o = float(i), n = i == 0 ? 3.0 : i == 1 ? 6.0 : i == 2 ? 4.0 : 3.0, R = (0.16 + 0.2 * o) * grow + 0.03, t = a + uSeed + (i % 2 == 0 ? 1.0 : -1.0) * k * (2.6 - 0.4 * o), sg = 2.0 * PI / n;
          float d = abs(r * cos(mod(t, sg) - sg * 0.5) - R * (i == 0 || i == 3 ? 0.62 : 0.88)), on = smoothstep(1.0, 0.86, r);
          vec3 hue = i == 0 ? uC : i == 1 ? uA : i == 2 ? vec3(0.45, 1.0, 0.12) : uC;
          add += (hue * (exp(-d * 24.0) * 0.55 + smoothstep(0.026, 0.012, d) * 0.9) + uB * smoothstep(0.011, 0.003, d)) * on * fade;
        }
        add += mix(uA, uC, step(0.5, fract(a * 3.0))) * rays(p, 18.0, 0.98 * grow, 0.02, uSeed) * smoothstep(k * 1.1 - 0.1, k * 1.1 + 0.1, r) * fade;
      } else if (uStyle == 21) { // 초승달에서 보름달로 차오른다
        float R = 0.2 + 0.34 * grow, full = smoothstep(0.02, 0.42, k) * 2.0 - 1.0; vec2 q = p / R; float s = length(q);
        float lit = smoothstep(-0.05, 0.05, q.x + full * sqrt(max(0.0, 1.0 - q.y * q.y))), disc = smoothstep(1.0, 0.965, s);
        float sea = smoothstep(0.5, 0.68, fbm(q * 1.7 + 4.0)); c = mix(uB, uA * 0.82, sea * 0.75 + 0.2 * s * s); c = mix(uC * 0.22, c, lit); al = disc * fade;
        add = mix(uA, uC, smoothstep(0.9, 2.2, s)) * exp(-max(0.0, s - 1.0) * 3.6) * (1.0 - disc) * (0.35 + 0.4 * (full + 1.0) * 0.5) * fade;
        for (int i = 0; i < 12; i++) {
          float o = float(i), h = hash(vec2(o, uSeed)), t = o / 12.0 * 2.0 * PI + h + uSeed; vec2 z = abs(p - vec2(cos(t), sin(t)) * (0.5 + 0.36 * h) * (0.5 + 0.5 * grow)); float w = 0.035 + 0.05 * hash(vec2(o, 3.0));
          add += uB * smoothstep(w, 0.0, z.x + z.y + 60.0 * z.x * z.y) * fade * 1.3;
        }
        add += uB * rays(p, 16.0, 0.95 * grow, 0.02, uSeed) * pop * (1.0 - disc);
      } else if (uStyle == 22) { // 용이 여의주를 감고 돌아 오른다
        float t = a / (2.0 * PI) + 0.5 + uSeed - k * 0.9, turn = r / 0.3 - fract(t), n = floor(turn), x = fract(turn) - 0.5, along = n + fract(t), left = along / 2.75;
        float w = 0.4 * pow(max(0.0, 1.0 - left), 0.55) * smoothstep(0.22, 0.6, along) , on = step(0.0, n) * step(left, grow * 1.05), body = smoothstep(w, w - 0.05, abs(x)) * on;
        vec2 g = vec2(along * (9.0 + 9.0 * along), x * 6.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g) - 0.5;
        float scale = smoothstep(0.5, 0.2, length(f * vec2(1.0, 0.9) + vec2(0.12, 0.0)));
        c = mix(uC, uA, scale * (0.6 + 0.4 * smoothstep(-0.4, 0.4, x))); c = mix(c, uB, smoothstep(w * 0.45, w * 0.75, -x) * (0.6 + 0.4 * step(0.4, fract(g.x))));
        al = body * fade * 0.96;
        float mane = smoothstep(0.16, 0.0, x - w) * step(w, x) * step(0.45, noise(vec2(along * 16.0, x * 3.0))) * on * step(left, 0.95);
        add = (vec3(1.0, 0.32, 0.06) * mane * 0.9 + uA * exp(-abs(abs(x) - w) * 16.0) * on * step(left, 1.0) * 0.4 * (1.0 - body)) * fade;
        add += (uB * smoothstep(0.1, 0.05, r) * 1.2 + uA * exp(-r * r * 60.0) * 0.9) * fade + uB * rays(p, 14.0, 0.95 * grow, 0.03, uSeed) * pop;
      } else {
        float s = rays(p, 46.0, grow, 0.013, uSeed) + rays(p, 31.0, 0.8 * grow, 0.02, uSeed + 5.0);
        s *= smoothstep(k * 1.1 - 0.25, k * 1.1 + 0.05, r);
        add = mix(uB, uA, smoothstep(0.15, 0.8, r)) * s * fade * 1.3;
        add += uB * exp(-abs(p.y) * 60.0) * exp(-abs(p.x) * 2.6) * pop * 1.3 + uB * exp(-abs(p.x) * 80.0) * exp(-abs(p.y) * 5.0) * pop;
      }
      add += uB * core * 1.6;
      float cut = 1.0 - smoothstep(0.93, 1.0, r);
      gl_FragColor = vec4(1.0);
      gl_FragColor.rgb = min(c, vec3(1.0)) * al + add;
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb, clamp(al, 0.0, 1.0)) * cut;
    }`));
  quad.renderOrder = 6;
  quad.visible = false;
  quad.frustumCulled = false;

  // 공이 지나온 길을 따라 카메라를 보는 띠
  const N = 44;
  const rib = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3);
  const uv = new THREE.BufferAttribute(new Float32Array(N * 4), 2);
  for (let i = 0; i < N; i++) for (const j of [0, 1]) uv.setXY(i * 2 + j, i / (N - 1), j * 2 - 1);
  rib.setAttribute("position", pos);
  rib.setAttribute("uv", uv);
  rib.setIndex(Array.from({ length: N - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  const w = { uT: u.uT, uStyle: { value: 0 }, uFade: { value: 1 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() } };
  const ribbon = new THREE.Mesh(rib, mat(w,
    `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    /* glsl */ `
    uniform float uT, uFade; uniform int uStyle; uniform vec3 uA, uB, uC; varying vec2 vU;
    ${NOISE}
    void main() {
      float x = vU.x, y = vU.y, tail = pow(1.0 - x, 1.4), e = abs(y);
      float body = smoothstep(1.0, 0.0, e), g;
      if (uStyle == 1 || uStyle == 9 || uStyle == 14 || uStyle == 22) {
        float n = fbm(vec2(x * 9.0 - uT * 7.0, y * 1.8 + uT));
        g = smoothstep(0.0, 0.5, body * 1.3 + (n - 0.62) * 1.5 - x * 0.45);
      } else if (uStyle == 2) {
        float b = floor(uT * 12.0), o = (noise(vec2(x * 22.0, b)) - 0.5) * 1.3 * smoothstep(0.0, 0.1, x);
        g = smoothstep(0.24, 0.04, abs(y - o)) + 0.35 * smoothstep(0.8, 0.0, abs(y - o));
      } else {
        g = body * body * (0.65 + 0.35 * noise(vec2(x * 6.0 - uT * 4.0, y * 5.0))) + 0.5 * smoothstep(0.18, 0.0, e);
      }
      vec3 c = mix(uB, uA, smoothstep(0.0, 0.25, x + e * 0.35)); c = mix(c, uC, smoothstep(0.35, 1.0, x));
      float a = clamp(g * tail * uFade, 0.0, 1.0);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.35);
    }`));
  ribbon.renderOrder = 5;
  ribbon.visible = false;
  ribbon.frustumCulled = false;
  scene.add(quad, ribbon);

  const tint = (t: typeof u | typeof w, id: BatId) => {
    t.uStyle.value = STYLE[id];
    [t.uA, t.uB, t.uC].forEach((c, i) => c.value.copy(TINT[id][i]));
  };
  const LIFE = 0.55;
  let born = -9, seen = -9;
  let path: THREE.Vector3[] = [];
  const [side, tan, eye] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  return {
    hit(p: THREE.Vector3, id: BatId, size: number) {
      born = u.uT.value;
      u.uSeed.value = Math.random() * 6;
      tint(u, id);
      quad.position.copy(p);
      quad.scale.setScalar(size);
    },
    /** 잘 맞은 공이 지나간다. 부르는 동안 띠가 이어진다 */
    wake(p: THREE.Vector3, id: BatId) {
      if (u.uT.value - seen > 0.4) path = [];
      seen = u.uT.value;
      tint(w, id);
      if (!path.length || path[0].distanceToSquared(p) > 0.04) path.unshift(p.clone());
      path.length = Math.min(path.length, N);
    },
    clear() {
      path = [];
      born = -9;
    },
    tick(time: number, camera: THREE.Camera) {
      u.uT.value = time;
      const k = (time - born) / LIFE;
      quad.visible = k >= 0 && k < 1;
      u.uK.value = k;
      quad.quaternion.copy(camera.quaternion);
      const old = (time - seen) / 0.4;
      ribbon.visible = path.length > 2 && old < 1;
      if (!ribbon.visible) return;
      w.uFade.value = Math.min(1, 1.1 - old);
      for (let i = 0; i < N; i++) {
        const p = path[Math.min(i, path.length - 1)];
        const [a, b] = [path[Math.max(0, Math.min(i, path.length - 1) - 1)], path[Math.min(i + 1, path.length - 1)]];
        eye.subVectors(camera.position, p);
        side.crossVectors(tan.subVectors(a, b), eye).normalize().multiplyScalar(Math.max(0.05, eye.length() * 0.007) * (1 - 0.6 * (i / N)));
        pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
        pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      }
      pos.needsUpdate = true;
    },
  };
}
