import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Config } from "../config";
import logoUrl from "../assets/jungmook.webp";
import { fenceAt } from "../sim/flight";
import { oklch } from "./color";
import { dust, halo, lit, rays } from "./glow";

const rad = (deg: number) => (deg * Math.PI) / 180;
const BLOCKS = 16; // 관중석을 나눠 그리는 구역 수
const EDGE = 112; // 관중석이 둘러싼 각도 (0 = 중견수 방향)
const HAZE = oklch(0.31, 0.035, 258);
export const LOWER = { near: 2, far: 25, y0: 3.4, y1: 15 };
export const UPPER = { near: 23, far: 41, y0: 19.5, y1: 32 };

/** 구장 가장자리까지의 거리. 파울 지역은 본부석 쪽으로 좁아진다. */
export function edge(theta: number, park: Config["park"]): number {
  const a = Math.abs(theta);
  if (a <= 45) return fenceAt(Math.sin(rad(theta)), -Math.cos(rad(theta)), park);
  const t = Math.min(1, (a - 45) / 55);
  return park.fenceLine + (26 - park.fenceLine) * t * t * (3 - 2 * t);
}

/** 담장 너머 d(m)에서 관중석 높이. 홈런 공이 멈출 자리를 정할 때 쓴다. */
export function standHeight(d: number): number {
  if (d < LOWER.near) return 0;
  const u = d >= UPPER.near ? UPPER : LOWER;
  return u.y0 + ((u.y1 - u.y0) * (d - u.near)) / (u.far - u.near);
}

/** 구장 가장자리를 따라가는 띠. (안쪽 거리, 높이) → (바깥 거리, 높이) */
function ribbon(park: Config["park"], d0: number, y0: number, d1: number, y1: number, span = EDGE) {
  const n = Math.max(8, span);
  const pos: number[] = [];
  const idx: number[] = [];
  const uv: number[] = [];
  let run = 0;
  for (let i = 0; i <= n; i++) {
    const t = -span + (2 * span * i) / n;
    const r = edge(t, park);
    const s = Math.sin(rad(t));
    const c = -Math.cos(rad(t));
    pos.push(s * (r + d0), y0, c * (r + d0), s * (r + d1), y1, c * (r + d1));
    // u는 실제 길이(m), v는 띠를 가로지르는 비율
    if (i) run += Math.hypot(pos[i * 6] - pos[i * 6 - 6], pos[i * 6 + 2] - pos[i * 6 - 4]);
    uv.push(run, 0, run, 1);
    if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** 64칸 난수를 부드럽게 이은 무늬. 셰이더 난수와 달리 기기마다 정밀도가 달라도 끊기지 않는다 */
function noiseTexture() {
  const N = 256;
  let seed = 7;
  const cells = Float32Array.from({ length: 4096 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = (x: number, y: number) => cells[(x & 63) + (y & 63) * 64];
  const data = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [i, j] = [x >> 2, y >> 2];
    const [f, h] = [(x & 3) / 4, (y & 3) / 4].map((v) => v * v * (3 - 2 * v));
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * f;
    const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * f;
    data[x + y * N] = 255 * (top + (low - top) * h);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function groundMaterial(park: Config["park"]) {
  return new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: noiseTexture() },
      uPark: { value: new THREE.Vector2(park.fenceLine, park.fenceCenter) },
      uGrass: { value: oklch(0.5, 0.1, 136) },
      uGrass2: { value: oklch(0.41, 0.09, 141) },
      uDirt: { value: oklch(0.47, 0.07, 45) },
      uChalk: { value: oklch(0.93, 0.008, 90) },
      uHaze: { value: HAZE },
    },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      varying float vD;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vP = w.xz;
        vec4 mv = viewMatrix * w;
        vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vP;
      varying float vD;
      uniform vec2 uPark;
      uniform vec3 uGrass, uGrass2, uDirt, uChalk, uHaze;
      uniform sampler2D uNoise;
      // 필요한 데서만 읽도록 건너뛰는 자리가 있어, 얼마나 흐린 무늬를 쓸지는 k(무늬의 배율)로 직접 정한다
      vec2 gx, gy;
      float noise(vec2 p, vec2 k) { return textureGrad(uNoise, p / 64.0, gx * k, gy * k).r; }
      float noise(vec2 p, float k) { return noise(p, vec2(k)); }
      float inside(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
      float box(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return max(q.x, q.y); }
      void main() {
        gx = dFdx(vP) / 64.0;
        gy = dFdy(vP) / 64.0;
        float w = clamp(fwidth(vP.x) + fwidth(vP.y), 0.004, 3.0) * 0.6;
        float d = length(vP);
        // 파울 라인 좌표계: u는 1루 라인, v는 3루 라인 방향
        vec2 q = vec2(vP.x - vP.y, -vP.x - vP.y) * 0.70710678;
        vec2 fw = fwidth(vP);
        float px = max(fw.x, fw.y);
        float patchy = noise(vP * 0.22, 0.22) - 0.5;

        // 흙이 깔린 곳. 가장자리만 들쭉날쭉하다
        vec2 mound = vP - vec2(0.0, -18.44);
        float arc = length(mound) - 28.96;
        if (abs(arc) < 0.1 + w) arc += (noise(vP * 1.7, 1.7) - 0.5) * 0.12;
        float skin = max(arc, -min(q.x, q.y) - 0.9);
        float infield = box(q, vec2(13.7), vec2(12.6));
        float dirtMask = inside(max(skin, -infield), w);
        float home = d - 3.96;
        dirtMask = max(dirtMask, inside(abs(home) < 0.1 + w ? home + (noise(vP * 2.3, 2.3) - 0.5) * 0.14 : home, w));
        dirtMask = max(dirtMask, inside(length(mound) - 2.74, w));
        float t = clamp((-vP.y / max(d, 0.01) - 0.70710678) / 0.29289322, 0.0, 1.0);
        float fence = mix(uPark.x, uPark.y, t);
        float fairSide = step(0.0, min(q.x, q.y));
        dirtMask = max(dirtMask, fairSide * smoothstep(fence - 4.8 - w, fence - 4.8 + w, d));

        // 화면에서 너무 잘아지는 무늬는 스스로 사라지게 해 지글거림을 막고, 사라진 무늬는 읽지도 않는다
        vec3 grass = vec3(0.0), dirt = vec3(0.0);
        float grain = 0.0;
        if (dirtMask < 1.0) {
          float stripe = smoothstep(-0.12, 0.12, sin(q.x * 0.52)) * 0.5 + smoothstep(-0.12, 0.12, sin(q.y * 0.52)) * 0.5;
          float f1 = 1.0 - smoothstep(0.25, 0.9, max(fw.x * 34.0, fw.y * 6.0));
          float f2 = 1.0 - smoothstep(0.25, 0.9, max(fw.x * 7.0, fw.y * 2.2));
          float blade = f1 > 0.0 ? (noise(vec2(vP.x * 34.0, vP.y * 6.0), vec2(34.0, 6.0)) - 0.5) * f1 : 0.0;
          float tuft = f2 > 0.0 ? (noise(vec2(vP.x * 7.0, vP.y * 2.2), vec2(7.0, 2.2)) - 0.5) * f2 : 0.0;
          grass = mix(uGrass2, uGrass, stripe) * (1.0 + 0.34 * blade + 0.24 * tuft + 0.16 * patchy);
        }
        if (dirtMask > 0.0) {
          // 흙: 고른 자국, 알갱이, 드문드문한 잔돌, 스파이크에 패인 타석과 투수판 앞
          float near = 1.0 - smoothstep(0.3, 1.0, px * 43.0);
          float rake = px < 0.0728 ? (noise(vP * vec2(3.0, 11.0), vec2(3.0, 11.0)) - 0.5) * (1.0 - smoothstep(0.2, 0.8, px * 11.0)) : 0.0;
          grain = near > 0.0 ? (noise(vP * 43.0, 43.0) - 0.5) * near : 0.0;
          float grit = px < 0.00855 ? (noise(vP * 117.0 + 9.0, 117.0) - 0.5) * (1.0 - smoothstep(0.3, 1.0, px * 117.0)) : 0.0;
          float pebble = px < 0.0164 ? smoothstep(0.86, 0.95, noise(vP * 61.0 + 31.0, 61.0)) * (1.0 - smoothstep(0.3, 1.0, px * 61.0)) : 0.0;
          float scuff = px < 0.2 ? (noise(vP * 5.0 + 3.0, 5.0) - 0.5) * (1.0 - smoothstep(0.3, 1.0, px * 5.0)) : 0.0;
          vec2 box1 = (abs(vP) - vec2(0.95, 0.1)) * vec2(2.4, 1.7), rub = (vP - vec2(0.4, -18.9)) * 1.6;
          float worn = exp(-dot(box1, box1)) + exp(-dot(rub, rub));
          dirt = uDirt * (1.0 + 0.09 * rake + 0.26 * grain + 0.24 * grit + 0.2 * patchy + 0.16 * scuff + 0.5 * pebble - worn * (0.13 - 0.5 * scuff));
          // 투수 마운드는 솟아 있어 조명 쪽 비탈이 밝다
          dirt *= 1.0 + 0.16 * smoothstep(2.74, 1.2, length(mound)) * smoothstep(0.2, 1.4, length(mound)) * dot(normalize(mound + 0.001), vec2(-0.5, 0.86));
        }
        vec3 col = mix(grass, dirt, dirtMask);
        col *= 1.0 - 0.3 * (1.0 - dirtMask) * (1.0 - smoothstep(0.0, 0.16 + w, min(abs(max(skin, -infield)), abs(d - 3.96))));

        float line = 0.0;
        float lw = 0.055;
        float far = step(1.7, d);
        line = max(line, far * inside(abs(q.y) - lw, max(fwidth(q.y), 0.004) * 0.6) * step(0.0, q.x));
        line = max(line, far * inside(abs(q.x) - lw, max(fwidth(q.x), 0.004) * 0.6) * step(0.0, q.y));
        for (int i = 0; i < 2; i++) {
          float b = box(vP, vec2(i == 0 ? -0.98 : 0.98, -0.22), vec2(0.61, 0.91));
          line = max(line, inside(abs(b) - 0.04, max(fwidth(b), 0.004) * 0.6));
        }
        // 홈플레이트와 투수판
        float hp = max(box(vP, vec2(0.0, -0.215), vec2(0.215)), abs(vP.x) + vP.y - 0.02);
        line = max(line, inside(hp, max(fwidth(hp), 0.004) * 0.6));
        float rb = box(vP, vec2(0.45, -20.0), vec2(0.305, 0.076));
        line = max(line, inside(rb, max(fwidth(rb), 0.004) * 0.6));
        // 분필 선은 고르지 않게 번지고 지워진다
        if (line > 0.0) {
          float dust = 0.93 - 0.32 * smoothstep(0.35, 0.8, noise(vP * 9.0 + 5.0, 9.0)) * step(0.02, hp) - 0.2 * max(0.0, grain);
          col = mix(col, uChalk, line * dust);
        }
        // 1, 2, 3루가 땅에 드리운 그늘
        float bag = min(min(box(q, vec2(27.2, 0.2), vec2(0.19)), box(q, vec2(0.2, 27.2), vec2(0.19))), box(q, vec2(27.2), vec2(0.19)));
        col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.14, bag));

        // 조명탑 빛이 겹치는 내야가 가장 밝다
        col *= mix(1.22, 0.66, smoothstep(6.0, 125.0, length(vP - vec2(0.0, -14.0))));
        col = mix(col, uHaze, smoothstep(50.0, 230.0, vD) * 0.5);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** 사람 실루엣 8칸: 앉은 모습 4, 팔 든 모습 4. R = 옷, G = 피부, B = 머리카락의 밝기 */
function crowdAtlas() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const x = i * 64 + 32;
    const lean = [0, -2, 2, 1][i % 4];
    const wide = [19, 17, 21, 18][i % 4];
    const cloth = g.createLinearGradient(0, 50, 0, 128);
    cloth.addColorStop(0, "#f00");
    cloth.addColorStop(1, "#600");
    g.fillStyle = cloth;
    g.beginPath();
    g.moveTo(x - wide, 128);
    g.lineTo(x - wide, 76);
    g.quadraticCurveTo(x - wide, 60, x - 6, 57);
    g.lineTo(x + 6, 57);
    g.quadraticCurveTo(x + wide, 60, x + wide, 76);
    g.lineTo(x + wide, 128);
    g.fill();
    if (i > 3) {
      for (const s of [-1, 1]) {
        g.strokeStyle = "#c00";
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(x + s * (wide - 4), 70);
        g.lineTo(x + s * (wide + 3), 40);
        g.stroke();
        g.strokeStyle = "#0d0";
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(x + s * (wide + 3), 34);
        g.lineTo(x + s * (wide - 1 + (i % 2) * 4), 12);
        g.stroke();
      }
    }
    g.fillStyle = "#0b0";
    g.fillRect(x - 5 + lean, 46, 10, 14);
    g.fillStyle = "#0f0";
    g.beginPath();
    g.ellipse(x + lean, 38, 10.5, 13, 0, 0, 7);
    g.fill();
    g.fillStyle = i % 3 === 1 ? "#d00" : "#00f"; // 셋 중 하나는 옷 색 모자
    g.beginPath();
    g.ellipse(x + lean, 32, 11.5, 11, 0, Math.PI, 0);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 2;
  return t;
}

const EYE = 5; // 중견수 뒤 어두운 벽의 각도. 타자가 흰 공을 볼 수 있게 관중을 비운다

function crowd(park: Config["park"]) {
  const g = new THREE.PlaneGeometry(0.78, 1.56).translate(0, 0.6, 0);
  const places: [number, number, number, number, number][] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [deck, rows] of [[LOWER, 18], [UPPER, 13]] as const) {
    for (let r = 0; r < rows; r++) {
      const f = (r + 0.5) / rows;
      const d = deck.near + (deck.far - deck.near) * f;
      const y = deck.y0 + (deck.y1 - deck.y0) * f;
      // 아래층 뒷줄은 위층 그늘에 들어간다
      const shade = deck === LOWER ? 1.2 - 0.75 * f * f : 1.05 - 0.4 * f;
      for (let t = -EDGE; t < EDGE; ) {
        const R = edge(t, park) + d;
        const deg = 180 / Math.PI / R;
        t += (0.84 + rnd() * 0.3) * deg;
        const aisle = Math.abs(((t + 360) % 9) - 4.5) < 0.8 * deg;
        const dark = deck === LOWER && Math.abs(t) < EYE;
        if (!aisle && !dark && rnd() < 0.88) places.push([Math.sin(rad(t)) * R, y, -Math.cos(rad(t)) * R, t, shade]);
      }
    }
  }
  const who = places.map((p) => [Math.floor(rnd() * 4), p[4], rnd()]); // 실루엣 번호, 밝기, 개인차
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uCheer: { value: 0 }, uFlash: { value: 0 }, uMove: { value: 1 }, uBall: { value: new THREE.Vector3(0, -999, 0) }, uMap: { value: crowdAtlas() },
      uSkin: { value: oklch(0.66, 0.06, 58) }, uHaze: { value: HAZE },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aWho;
      uniform float uTime, uCheer, uMove, uFlash;
      uniform vec3 uBall;
      varying vec3 vShirt;
      varying vec2 vU;
      varying float vD, vLit, vFlash;
      void main() {
        float ph = aWho.z;
        vec3 p = position;
        float wild = step(ph * 0.9 + 0.08, uCheer);
        // 환호: 펄쩍 뛰는 사람, 서서 박수 치는 사람, 팔을 들었다 내리는 사람이 섞인다
        float kind = fract(ph * 7.3);
        p.y += wild * (0.12 + abs(sin(uTime * (5.0 + 3.0 * ph) + ph * 6.28)) * 0.4 * step(kind, 0.45));
        // 공이 날아오면 가까운 사람은 손을 뻗고, 바로 앞 사람은 몸을 숙인다
        vec3 toBall = uBall - instanceMatrix[3].xyz;
        float away = length(toBall);
        float grab = 1.0 - smoothstep(3.0, 9.0, away);
        float duck = 1.0 - smoothstep(1.0, 2.2, away);
        // 평소: 구역(9도)마다 돌아가며 박자에 맞춰 응원하고, 파도타기가 돌고, 혼자서도 손을 든다
        float deg = degrees(atan(instanceMatrix[3].x, -instanceMatrix[3].z));
        float sec = floor((deg + 360.0) / 9.0);
        float turn = floor(uTime / 8.0 + fract(sin(sec * 12.99) * 437.5));
        float club = step(0.42, fract(sin(sec * 78.2 + turn * 37.7) * 4375.5)) * step(ph, 0.8);
        float beat = sin(uTime * 6.6 + ph * 0.9); // 사람마다 조금씩 늦다
        float wave = smoothstep(7.0, 0.0, abs(deg - mod(uTime * 32.0, 380.0) + 120.0));
        float solo = step(0.93, fract(sin(floor(uTime * 0.7 + ph * 57.0) * 3.7 + ph * 913.0) * 4375.5));
        float hands = wild * step(kind < 0.45 ? -0.2 : 0.25, sin(uTime * (1.6 + 2.2 * ph) + ph * 50.0)) * step(kind, 0.8);
        float up = (1.0 - duck) * max(max(hands, step(0.35, grab)), uMove * max(max(club * step(0.1, beat), step(0.35, wave)), solo));
        p.y += uMove * (club * max(beat, 0.0) * 0.2 + wave * 0.35 + sin(uTime * (1.4 + ph) + ph * 40.0) * 0.015);
        p.y -= duck * 0.55;
        // 모두 공이 떨어지는 쪽으로 몸을 기울인다. instanceMatrix[0]은 그 사람의 오른쪽
        float side = dot(toBall, instanceMatrix[0].xyz);
        p.x += uv.y * (grab * clamp(side, -1.0, 1.0) * 0.45 + (1.0 - smoothstep(25.0, 90.0, away)) * sign(side) * 0.13);
        // 발은 두고 윗몸만 기운다
        p.x += uv.y * (club * sin(uTime * 3.3) * 0.16 + sin(uTime * (0.7 + 1.3 * ph) + ph * 30.0) * 0.09) * mix(0.3, 1.0, uMove);
        vec4 mv = viewMatrix * instanceMatrix * vec4(p, 1.0);
        vD = -mv.z;
        vU = vec2((aWho.x + up * 4.0 + uv.x) / 8.0, uv.y);
        vShirt = instanceColor;
        vLit = aWho.y * (0.85 + 0.3 * ph);
        // 가끔 터지는 카메라 플래시
        float slot = floor(uTime * 7.0 + ph * 91.0);
        vFlash = step(0.9997 - uCheer * 0.003 - uFlash * 0.05, fract(sin(slot * 91.7 + ph * 4375.5) * 43758.5));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uSkin, uHaze;
      varying vec3 vShirt;
      varying vec2 vU;
      varying float vD, vLit, vFlash;
      void main() {
        vec4 t = texture2D(uMap, vU);
        if (t.a < 0.45) discard;
        t.rgb /= t.a;
        vec3 c = (t.r * vShirt + t.g * uSkin * 0.8 + t.b * vec3(0.02, 0.016, 0.014)) * vLit;
        c = mix(c, vec3(1.0), vFlash * step(0.5, vU.y));
        gl_FragColor = vec4(mix(c, uHaze, smoothstep(40.0, 240.0, vD) * 0.46), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const tones = [
    oklch(0.82, 0.01, 90), oklch(0.42, 0.03, 255), oklch(0.55, 0.05, 250), oklch(0.72, 0.012, 90), oklch(0.5, 0.13, 27),
    oklch(0.44, 0.11, 25), oklch(0.36, 0.06, 258), oklch(0.34, 0.012, 260), oklch(0.62, 0.05, 80),
  ];
  const shirts = places.map(() => tones[Math.floor(rnd() * tones.length)]);
  // 부채꼴로 나눠 담아, 화면 밖의 구역은 통째로 그리지 않는다
  const mesh = new THREE.Group();
  const m = new THREE.Matrix4();
  for (let k = 0; k < BLOCKS; k++) {
    const ids = places.flatMap((p, i) => (Math.min(BLOCKS - 1, Math.floor(((p[3] + EDGE) / (2 * EDGE)) * BLOCKS)) === k ? [i] : []));
    const own = g.clone();
    own.setAttribute("aWho", new THREE.InstancedBufferAttribute(Float32Array.from(ids.flatMap((i) => who[i])), 3));
    const block = new THREE.InstancedMesh(own, mat, ids.length);
    ids.forEach((i, n) => {
      const [x, y, z, t] = places[i];
      block.setMatrixAt(n, m.makeRotationY(rad(-t)).setPosition(x, y, z));
      block.setColorAt(n, shirts[i]);
    });
    block.computeBoundingSphere();
    block.boundingSphere!.radius += 1.5; // 펄쩍 뛰고 몸을 기울이는 만큼
    mesh.add(block);
  }
  return { mesh, mat };
}

/** 좌석 줄과 통로가 보이는 관중석 바닥 */
function deckTexture(rows: number) {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 256;
  const g = c.getContext("2d")!;
  for (let r = 0; r < rows; r++) {
    const h = 256 / rows;
    g.fillStyle = "#2b3444";
    g.fillRect(0, r * h, 4, h);
    g.fillStyle = "#161b24";
    g.fillRect(0, r * h + h * 0.62, 4, h * 0.38);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 벽 한 칸을 그려 가로로 이어 붙인다. width: 한 칸의 실제 길이 (m) */
function wall(width: number, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  [c.width, c.height] = [w, h];
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = 1 / width;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
}
const shaded = (g: CanvasRenderingContext2D, h: number, w: number, top: string, low: string) => {
  const v = g.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, top);
  v.addColorStop(1, low);
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
};
/** 담장: 세로 이음매가 있는 푹신한 패드 */
const padding = () => wall(2.4, 128, 128, (g) => {
  shaded(g, 128, 128, "#2c5440", "#18352a");
  g.fillStyle = "rgb(12 26 21 / 0.75)";
  g.fillRect(0, 0, 3, 128);
  g.fillStyle = "rgb(150 190 165 / 0.16)";
  g.fillRect(3, 0, 4, 128);
  g.fillStyle = "rgb(12 26 21 / 0.35)";
  g.fillRect(118, 0, 10, 128);
});
/** 중견수 뒤: 어두운 골판 벽과 그 앞의 나무. 흰 공이 묻히지 않게 끝까지 어둡게 둔다 */
const backdrop = () => wall(9, 512, 256, (g) => {
  shaded(g, 256, 512, "#1d3a2d", "#13271f");
  for (let x = 0; x < 512; x += 16) {
    g.fillStyle = "rgb(8 18 14 / 0.5)";
    g.fillRect(x, 0, 3, 256);
    g.fillStyle = "rgb(120 160 135 / 0.07)";
    g.fillRect(x + 3, 0, 5, 256);
  }
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // 잎 뭉치를 아래에서 위로 겹쳐 그린다. 위쪽 잎이 빛을 받는다
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * 512;
    const top = 96 + 26 * Math.sin((x / 512) * Math.PI * 8) + 12 * Math.sin((x / 512) * Math.PI * 22);
    const y = 256 - (256 - top) * Math.sqrt(rnd());
    const lit = Math.max(0, 1 - (y - top) / 70) * (0.5 + rnd() * 0.5);
    g.fillStyle = `rgb(${18 + 30 * lit} ${38 + 46 * lit} ${27 + 24 * lit})`;
    for (const dx of [-512, 0, 512]) {
      g.beginPath();
      g.ellipse(x + dx, y, 5 + rnd() * 6, 4 + rnd() * 4, rnd() * 3, 0, 7);
      g.fill();
    }
  }
});
/** 아래층 뒤 복도: 기둥 사이로 불 켜진 통로가 보인다 */
const concourse = () => wall(9, 256, 64, (g) => {
  shaded(g, 64, 256, "#6d5c43", "#97815c");
  for (const [x, w, lit] of [[18, 92, 1], [146, 92, 0.75]]) {
    const v = g.createLinearGradient(0, 8, 0, 64);
    v.addColorStop(0, `rgb(${228 * lit} ${196 * lit} ${140 * lit})`);
    v.addColorStop(0.35, `rgb(${120 * lit} ${98 * lit} ${70 * lit})`);
    v.addColorStop(1, "#2c2822");
    g.fillStyle = v;
    g.fillRect(x, 8, w, 56);
    g.fillStyle = "#26262a";
    for (let i = 0; i < 4; i++) g.fillRect(x + 8 + i * 22 + (i % 2) * 6, 38 + (i % 3) * 3, 8, 26); // 지나가는 사람
  }
  g.fillStyle = "#3a332a";
  g.fillRect(0, 0, 256, 4);
});

const DISPLAY = "'Barlow Condensed', 'Arial Narrow', sans-serif";

/** 위층 난간을 따라 흐르는 전광 띠 */
function ledTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 64;
  const g = c.getContext("2d")!;
  const t = new THREE.CanvasTexture(c);
  let night = "NIGHT GAME";
  const draw = () => {
    g.fillStyle = "#191d25";
    g.fillRect(0, 0, 1024, 64);
    g.font = `700 50px ${DISPLAY}`;
    g.textBaseline = "middle";
    g.fillStyle = "#e9b655";
    g.fillText("HOME RUN DERBY", 40, 35);
    g.fillStyle = "#cfd5de";
    g.fillText(night, 560, 35, 300);
    g.fillStyle = "#e9b655";
    for (const x of [470, 880]) for (let i = 0; i < 3; i++) g.fillRect(x + i * 20, 22, 8, 22);
    g.fillStyle = "rgb(20 24 31 / 0.35)";
    for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 1024, 1);
    t.needsUpdate = true;
  };
  draw();
  void document.fonts?.load(`700 50px ${DISPLAY}`).then(draw);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(1 / 42, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { map: t, say: (text: string) => { night = text; draw(); } };
}

/** 외야 담장의 광고판. [시작 각도, 끝 각도, 몇 번째 광고]. 폰을 세우면 가운데 두 개만 보인다. 흰 공이 묻히지 않게 가운데에는 밝은 판을 두지 않는다 */
const ADS: [number, number, number][] = [[-7.7, -1.1, 0], [1.1, 7.7, 1], [-20.4, -11, 2], [11, 20.4, 3], [-32, -23.6, 1], [23.6, 32, 0], [-41.5, -33, 3], [33, 41.5, 2], [-59, -48, 0], [48, 59, 1]];
function billboards(park: Config["park"], scene: THREE.Scene) {
  const [W, H, INK, CREAM, HOT] = [800, 136, "#14110f", "#e6dfcd", "#e2521f"], rows = 4;
  const c = document.createElement("canvas");
  [c.width, c.height] = [W, H * rows];
  const g = c.getContext("2d")!, t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const logo = Object.assign(new Image(), { src: logoUrl });
  const draw = () => {
    const row = (n: number, bg: string, ink: string, text: string, size: number, family: string, mark: boolean) => {
      g.save();
      g.translate(0, H * n);
      g.beginPath();
      g.rect(0, 0, W, H);
      g.clip();
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      let x = 28;
      if (mark && logo.naturalWidth) { // 로고의 동그라미만 오려 붙인다
        g.save();
        g.beginPath();
        g.arc(x + 58, H / 2, 58, 0, Math.PI * 2);
        g.clip();
        g.drawImage(logo, x - 4, H / 2 - 62, 124, 124);
        g.restore();
        x += 140;
      }
      g.fillStyle = ink;
      g.font = `${family === DISPLAY ? "700 " : ""}${size}px ${family}`;
      g.textBaseline = "middle";
      const wide = W - x - 28, w = g.measureText(text).width;
      g.fillText(text, x + Math.max(0, (wide - w) / 2), H / 2 + size * 0.05, wide);
      const v = g.createLinearGradient(0, 0, 0, H); // 담장처럼 아래가 어둡다
      v.addColorStop(0, "rgb(8 12 20 / 0.06)");
      v.addColorStop(1, "rgb(8 12 20 / 0.42)");
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
      g.restore();
    };
    const hangul = "Call, sans-serif";
    row(0, HOT, INK, "@jungmook.dev", 128, DISPLAY, true);
    row(1, INK, CREAM, "다음 타자 들어오세요", 84, hangul, true);
    row(2, CREAM, INK, "이 위로 넘기면 홈런", 90, hangul, false);
    row(3, "#1d2f55", CREAM, "새 소식은 @jungmook.dev", 78, hangul, false);
    t.needsUpdate = true;
  };
  draw();
  const fonts = [`700 138px ${DISPLAY}`, "84px Call"].map((f) => document.fonts?.load(f, "@다음"));
  void Promise.allSettled([...fonts, logo.decode()]).then(draw);
  const parts = ADS.map(([from, to, n]) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], k = 10;
    for (let i = 0; i <= k; i++) {
      const a = from + ((to - from) * i) / k, d = edge(a, park) - 0.07, [x, z] = [Math.sin(rad(a)) * d, -Math.cos(rad(a)) * d];
      pos.push(x, 0.28, z, x, 2.68, z);
      uv.push(i / k, 1 - (n + 1) / rows, i / k, 1 - n / rows);
      if (i < k) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    }
    const p = new THREE.BufferGeometry();
    p.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    p.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    p.setIndex(idx);
    return p;
  });
  scene.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })));
}

/** 담장의 거리 숫자 */
function distanceSigns(park: Config["park"], scene: THREE.Scene) {
  for (const deg of [-43.5, -22, -9, 9, 22, 43.5]) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const g = c.getContext("2d")!;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const draw = () => {
      g.clearRect(0, 0, 128, 64);
      g.font = `700 62px ${DISPLAY}`;
      g.textAlign = "center";
      g.fillStyle = "#e8e4d8";
      g.fillText(edge(deg, park).toFixed(0), 64, 54);
      t.needsUpdate = true;
    };
    draw();
    void document.fonts?.load(`700 62px ${DISPLAY}`).then(draw);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.9), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    const d = edge(deg, park) - 0.12;
    m.position.set(Math.sin(rad(deg)) * d, 1.45, -Math.cos(rad(deg)) * d);
    // 담장은 홈에서 본 방향과 비스듬하다. 담장 면에 맞춰 돌려야 글자가 묻히지 않는다
    const [a, b] = [edge(deg - 1, park), edge(deg + 1, park)];
    m.rotation.y = Math.atan2(
      Math.cos(rad(deg + 1)) * b - Math.cos(rad(deg - 1)) * a, Math.sin(rad(deg + 1)) * b - Math.sin(rad(deg - 1)) * a,
    );
    scene.add(m);
  }
}

function floodlights(park: Config["park"], scene: THREE.Scene) {
  const angles = [-98, -68, -40, -11.5, 11.5, 40, 68, 98];
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.5, 0.9, 1, 8), new THREE.MeshBasicMaterial({ color: oklch(0.33, 0.012, 255) }), angles.length,
  );
  const cols = 6;
  const rows = 4;
  const lamps = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.62, 12), new THREE.MeshBasicMaterial({ color: oklch(0.98, 0.018, 95) }), angles.length * cols * rows,
  );
  const frames = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(10.4, 7), new THREE.MeshBasicMaterial({ color: oklch(0.3, 0.012, 255) }), angles.length,
  );
  const glow = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(58, 50),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vU; void main() { float g = max(0.0, 1.0 - length(vU)); gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * (g * g * g * ${lit("bloom") ? "0.8 + g * 0.07" : "0.5"} + 0.22 * max(0.0, 1.0 - abs(vU.x)) * exp(-abs(vU.y) * 38.0)), 1.0); }`,
    }), angles.length,
  );
  const o = new THREE.Object3D();
  let k = 0;
  angles.forEach((t, i) => {
    const R = edge(t, park) + 46;
    const h = Math.abs(t) > 80 ? 44 : 52;
    const base = new THREE.Vector3(Math.sin(rad(t)) * R, 0, -Math.cos(rad(t)) * R);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, h - 3, 1);
    o.position.copy(base).setY((h - 3) / 2);
    o.updateMatrix();
    poles.setMatrixAt(i, o.matrix);
    o.scale.set(1, 1, 1);
    o.position.copy(base).setY(h);
    o.lookAt(0, 0, -30);
    o.updateMatrix();
    frames.setMatrixAt(i, o.matrix);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion);
    const center = o.position.clone();
    o.position.copy(center).addScaledVector(fwd, 1);
    o.updateMatrix();
    glow.setMatrixAt(i, o.matrix);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      o.position.copy(center).addScaledVector(fwd, 0.3)
        .addScaledVector(right, (c - (cols - 1) / 2) * 1.65)
        .addScaledVector(up, (r - (rows - 1) / 2) * 1.6);
      o.updateMatrix();
      lamps.setMatrixAt(k++, o.matrix);
    }
  });
  for (const m of [poles, frames, lamps, glow]) {
    m.frustumCulled = false;
    scene.add(m);
  }
  const beams = rays(angles.map((t) => new THREE.Vector3(Math.sin(rad(t)), 0, -Math.cos(rad(t))).multiplyScalar(edge(t, park) + 45).setY(Math.abs(t) > 80 ? 44 : 52)));
  if (lit("rays")) scene.add(beams.mesh);
  return beams;
}

export interface Hero { title: string; name: string; detail: string }
const HANGUL = '"Barlow Condensed", system-ui, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

function scoreboard(park: Config["park"], scene: THREE.Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 448;
  const g = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const z = -(park.fenceCenter + 42);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(36, 15.75), new THREE.MeshBasicMaterial({ map: tex }));
  board.position.set(0, 42.5, z);
  const steel = new THREE.MeshBasicMaterial({ color: oklch(0.29, 0.014, 255) });
  const back = new THREE.Mesh(new THREE.BoxGeometry(37.6, 17.4, 1), steel);
  back.position.set(0, 42.5, z - 0.7);
  scene.add(board, back);
  const shine = halo(78, 48, oklch(0.6, 0.08, 235), 0.55);
  shine.position.set(0, 42.5, z - 1.5);
  if (lit("bloom")) scene.add(shine);
  for (const x of [-12, 0, 12]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 14, 1), steel);
    leg.position.set(x, 28, z - 1);
    scene.add(leg);
  }
  let shown: [string[], string[]] = [["", "", ""], ["", "", ""]];
  let hero: Hero | null = null; // 있으면 점수 대신 한 사람을 크게 띄운다
  const draw = () => {
    const [labels, values] = shown;
    g.fillStyle = "#1c2129";
    g.fillRect(0, 0, 1024, 448);
    g.fillStyle = "#303846";
    g.fillRect(0, 0, 1024, 96);
    if (!hero) for (const x of [340, 680]) g.fillRect(x, 120, 4, 300);
    g.textAlign = "center";
    g.fillStyle = "#dfe3e8";
    g.font = `700 72px ${DISPLAY}`;
    g.fillText("HOME RUN DERBY", 512, 73);
    if (hero) {
      g.fillStyle = "#c3cad4";
      g.font = `700 52px ${HANGUL}`;
      g.fillText(hero.title, 512, 164, 960);
      g.fillStyle = "#f2bf5e";
      g.font = `800 150px ${HANGUL}`;
      g.fillText(hero.name, 512, 316, 960);
      g.fillStyle = "#dfe3e8";
      g.font = `700 60px ${HANGUL}`;
      g.fillText(hero.detail, 512, 408, 960);
    } else labels.forEach((s, i) => {
      g.fillStyle = "#a9b2bf";
      g.font = `600 56px ${DISPLAY}`;
      g.fillText(s, 170 + i * 342, 172);
      g.fillStyle = "#f2bf5e";
      g.font = `700 230px ${DISPLAY}`;
      g.fillText(values[i], 170 + i * 342, 384, 300);
    });
    // 전광판 소자 격자
    g.fillStyle = "rgb(24 29 36 / 0.3)";
    for (let y = 0; y < 448; y += 5) g.fillRect(0, y, 1024, 1.5);
    for (let x = 0; x < 1024; x += 5) g.fillRect(x, 0, 1.5, 448);
    tex.needsUpdate = true;
  };
  void document.fonts?.load(`700 72px ${DISPLAY}`).then(draw);
  return {
    board(labels: string[], values: string[]) {
      hero = null;
      shown = [labels, values];
      draw();
    },
    hero(h: Hero) {
      hero = h;
      draw();
    },
  };
}

export function buildStadium(scene: THREE.Scene, park: Config["park"]) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uLow: { value: oklch(0.34, 0.03, 262) }, uHigh: { value: oklch(0.18, 0.022, 265) } },
      vertexShader: `varying float vY; void main() { vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float vY; uniform vec3 uLow, uHigh; void main() { gl_FragColor = vec4(mix(uLow, uHigh, smoothstep(0.02, 0.45, vY)), 1.0);
        #include <colorspace_fragment>
      }`,
    }),
  );
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), groundMaterial(park));
  ground.position.z = -60;
  scene.add(sky, ground);

  const flat = (L: number, C: number, h: number) =>
    new THREE.MeshBasicMaterial({ color: oklch(L, C, h), side: THREE.DoubleSide });
  const fh = park.fenceHeight;
  const deck = (rows: number) => new THREE.MeshBasicMaterial({ map: deckTexture(rows), side: THREE.DoubleSide });
  const led = ledTexture();
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => scene.add(new THREE.Mesh(g, m));
  // 색이 같은 면은 합쳐서 한 번에 그린다
  add(ribbon(park, 0, 0, 0, fh), padding());
  add(ribbon(park, -0.02, fh - 0.14, -0.02, fh), flat(0.82, 0.13, 90));
  add(ribbon(park, LOWER.near, LOWER.y0, LOWER.far, LOWER.y1), deck(18));
  add(ribbon(park, UPPER.near, UPPER.y0, UPPER.far, UPPER.y1), deck(13));
  add(ribbon(park, 1.4, fh, LOWER.far - 6, LOWER.y1 - 1.6, EYE), backdrop());
  add(ribbon(park, LOWER.far, LOWER.y1, LOWER.far, UPPER.y0 - 2.4), concourse());
  add(mergeGeometries([
    ribbon(park, 0, fh, LOWER.near, LOWER.y0),
    ribbon(park, UPPER.near, UPPER.y0 - 2.4, UPPER.far, UPPER.y0 - 2.4),
    ribbon(park, UPPER.far, 0, UPPER.far, UPPER.y1 + 1.4),
  ]), flat(0.25, 0.014, 255));
  add(mergeGeometries([
    ribbon(park, UPPER.near - 0.02, UPPER.y0 - 2.4, UPPER.near - 0.02, UPPER.y0 - 2),
    ribbon(park, UPPER.near - 0.02, UPPER.y0 - 0.2, UPPER.near - 0.02, UPPER.y0 + 0.9),
  ]), flat(0.42, 0.012, 255));
  add(ribbon(park, UPPER.near, UPPER.y0 - 2, UPPER.near, UPPER.y0 - 0.2), new THREE.MeshBasicMaterial({ map: led.map, side: THREE.DoubleSide }));
  distanceSigns(park, scene);
  billboards(park, scene);
  // 1, 2, 3루
  const bags = new THREE.InstancedMesh(new RoundedBoxGeometry(0.38, 0.1, 0.38, 2, 0.03), new THREE.MeshLambertMaterial({ color: oklch(0.93, 0.008, 90) }), 3);
  const turn = new THREE.Matrix4().makeRotationY(Math.PI / 4);
  [[19.37, -19.09], [0, -38.47], [-19.37, -19.09]].forEach(([x, z], i) => bags.setMatrixAt(i, turn.setPosition(x, 0.04, z)));
  bags.frustumCulled = false;
  scene.add(bags);
  // 파울 폴
  const pole = new THREE.CylinderGeometry(0.12, 0.12, 16, 8);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(pole, flat(0.8, 0.13, 90));
    m.position.set(s * park.fenceLine * Math.SQRT1_2, 8, -park.fenceLine * Math.SQRT1_2);
    scene.add(m);
  }
  const people = crowd(park);
  scene.add(people.mesh);
  const beams = floodlights(park, scene), motes = dust();
  if (lit("dust")) scene.add(motes.mesh);
  const screen = scoreboard(park, scene);
  return {
    crowd: people.mat.uniforms,
    board: screen.board,
    /** 전광판에 한 사람을 크게 띄운다 */
    hero: screen.hero,
    /** 관중석 띠 전광판의 문구 */
    ribbon: led.say,
    /** 화면에 안 잡히는 시점에서는 관중을 그리지 않는다 */
    showCrowd: (on: boolean) => void (people.mesh.visible = on),
    tick(time: number, px: number) {
      beams.tick(time);
      motes.tick(time, px);
      people.mat.uniforms.uTime.value = time;
      led.map.offset.x = (time * 0.02) % 1;
    },
  };
}
