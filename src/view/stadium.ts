import * as THREE from "three";
import type { Config } from "../config";
import { fenceAt } from "../sim/flight";
import { oklch } from "./color";

const rad = (deg: number) => (deg * Math.PI) / 180;
const EDGE = 112; // 관중석이 둘러싼 각도 (0 = 중견수 방향)
const HAZE = oklch(0.27, 0.022, 255);
const LOWER = { near: 2, far: 25, y0: 3.4, y1: 15 };
const UPPER = { near: 23, far: 41, y0: 19.5, y1: 32 };

/** 구장 가장자리까지의 거리. 파울 지역은 본부석 쪽으로 좁아진다. */
function edge(theta: number, park: Config["park"]): number {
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
function ribbon(park: Config["park"], d0: number, y0: number, d1: number, y1: number) {
  const n = 112;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = -EDGE + (2 * EDGE * i) / n;
    const r = edge(t, park);
    const s = Math.sin(rad(t));
    const c = -Math.cos(rad(t));
    pos.push(s * (r + d0), y0, c * (r + d0), s * (r + d1), y1, c * (r + d1));
    if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function groundMaterial(park: Config["park"]) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPark: { value: new THREE.Vector2(park.fenceLine, park.fenceCenter) },
      uGrass: { value: oklch(0.47, 0.095, 138) },
      uGrass2: { value: oklch(0.42, 0.088, 140) },
      uDirt: { value: oklch(0.5, 0.062, 52) },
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
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float inside(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
      float box(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return max(q.x, q.y); }
      void main() {
        float w = clamp(fwidth(vP.x) + fwidth(vP.y), 0.004, 3.0) * 0.6;
        float d = length(vP);
        // 파울 라인 좌표계: u는 1루 라인, v는 3루 라인 방향
        vec2 q = vec2(vP.x - vP.y, -vP.x - vP.y) * 0.70710678;
        float stripe = smoothstep(-0.12, 0.12, sin(q.x * 0.52)) * 0.5 + smoothstep(-0.12, 0.12, sin(q.y * 0.52)) * 0.5;
        float grain = noise(vP * 9.0) * 0.6 + noise(vP * 31.0) * 0.4;
        vec3 grass = mix(uGrass2, uGrass, stripe) * (0.9 + 0.2 * mix(grain, 0.5, clamp(vD / 30.0, 0.0, 1.0)));
        vec3 dirt = uDirt * (0.86 + 0.28 * mix(grain, 0.5, clamp(vD / 40.0, 0.0, 1.0)));

        float arc = length(vP - vec2(0.0, -18.44)) - 28.96;
        float skin = max(arc, -min(q.x, q.y) - 0.9);
        float infield = box(q, vec2(13.7), vec2(12.6));
        float dirtMask = inside(max(skin, -infield), w);
        dirtMask = max(dirtMask, inside(d - 3.96, w));
        dirtMask = max(dirtMask, inside(length(vP - vec2(0.0, -18.44)) - 2.74, w));
        float t = clamp((-vP.y / max(d, 0.01) - 0.70710678) / 0.29289322, 0.0, 1.0);
        float fence = mix(uPark.x, uPark.y, t);
        float fairSide = step(0.0, min(q.x, q.y));
        dirtMask = max(dirtMask, fairSide * smoothstep(fence - 4.8 - w, fence - 4.8 + w, d));
        vec3 col = mix(grass, dirt, dirtMask);

        float line = 0.0;
        float lw = 0.055;
        float far = step(1.7, d);
        line = max(line, far * inside(abs(q.y) - lw, max(fwidth(q.y), 0.004) * 0.6) * step(0.0, q.x));
        line = max(line, far * inside(abs(q.x) - lw, max(fwidth(q.x), 0.004) * 0.6) * step(0.0, q.y));
        for (int i = 0; i < 2; i++) {
          float b = box(vP, vec2(i == 0 ? -0.98 : 0.98, -0.22), vec2(0.61, 0.91));
          line = max(line, inside(abs(b) - 0.04, max(fwidth(b), 0.004) * 0.6));
        }
        // 홈플레이트
        line = max(line, inside(max(box(vP, vec2(0.0, -0.215), vec2(0.215)), abs(vP.x) + vP.y - 0.02), w));
        // 1, 2, 3루
        line = max(line, inside(box(q, vec2(27.2, 0.2), vec2(0.2)), w));
        line = max(line, inside(box(q, vec2(0.2, 27.2), vec2(0.2)), w));
        line = max(line, inside(box(q, vec2(27.2), vec2(0.2)), w));
        col = mix(col, uChalk, line * 0.92);

        col *= mix(1.12, 0.8, smoothstep(10.0, 120.0, d));
        col = mix(col, uHaze, smoothstep(60.0, 260.0, vD) * 0.4);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function crowd(park: Config["park"]) {
  // 몸통 + 머리 사각형 두 개짜리 사람 실루엣
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.42, 0, 0, 0.42, 0, 0, 0.36, 0.78, 0, -0.36, 0.78, 0,
    -0.19, 0.82, 0, 0.19, 0.82, 0, 0.17, 1.24, 0, -0.17, 1.24, 0,
  ], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);

  const places: [number, number, number, number][] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [deck, rows] of [[LOWER, 14], [UPPER, 10]] as const) {
    for (let r = 0; r < rows; r++) {
      const f = (r + 0.5) / rows;
      const d = deck.near + (deck.far - deck.near) * f;
      const y = deck.y0 + (deck.y1 - deck.y0) * f;
      for (let t = -EDGE; t < EDGE; ) {
        const R = edge(t, park) + d;
        t += ((1.25 + rnd() * 0.5) / R) * (180 / Math.PI);
        if (rnd() < 0.86) places.push([Math.sin(rad(t)) * R, y, -Math.cos(rad(t)) * R, t]);
      }
    }
  }
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCheer: { value: 0 },
      uSkin: { value: oklch(0.55, 0.05, 55) },
      uHaze: { value: HAZE },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uCheer;
      uniform vec3 uSkin;
      varying vec3 vC;
      varying float vD;
      void main() {
        vec2 at = instanceMatrix[3].xz;
        float ph = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 p = position;
        p.y += abs(sin(uTime * (5.0 + 3.0 * ph) + ph * 6.28)) * uCheer * 0.55;
        p.x += sin(uTime * (0.6 + ph) + ph * 30.0) * 0.05;
        vec4 mv = viewMatrix * instanceMatrix * vec4(p, 1.0);
        vD = -mv.z;
        vC = gl_VertexID >= 4 ? uSkin * (0.7 + 0.5 * ph) : instanceColor;
        // 가끔 터지는 카메라 플래시
        float slot = floor(uTime * 7.0 + ph * 91.0);
        float fl = step(0.99965 - uCheer * 0.004, fract(sin(slot * 91.7 + ph * 4375.5) * 43758.5));
        vC = mix(vC, vec3(0.95), fl);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      varying float vD;
      uniform vec3 uHaze;
      void main() {
        gl_FragColor = vec4(mix(vC, uHaze, smoothstep(40.0, 260.0, vD) * 0.45), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, places.length);
  const tones = [
    oklch(0.62, 0.012, 250), oklch(0.36, 0.02, 255), oklch(0.44, 0.03, 250), oklch(0.72, 0.01, 90),
    oklch(0.4, 0.07, 28), oklch(0.38, 0.05, 255), oklch(0.3, 0.012, 260), oklch(0.5, 0.03, 80),
  ];
  const m = new THREE.Matrix4();
  places.forEach(([x, y, z, t], i) => {
    m.makeRotationY(rad(-t)).setPosition(x, y, z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, tones[Math.floor(rnd() * tones.length)]);
  });
  mesh.frustumCulled = false;
  return { mesh, mat };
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
    new THREE.PlaneGeometry(44, 38),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vU; void main() { float g = max(0.0, 1.0 - length(vU)); gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * g * g * g * 0.42, 1.0); }`,
    }), angles.length,
  );
  const o = new THREE.Object3D();
  let k = 0;
  angles.forEach((t, i) => {
    const R = edge(t, park) + 46;
    const h = Math.abs(t) > 80 ? 44 : 52;
    const base = new THREE.Vector3(Math.sin(rad(t)) * R, 0, -Math.cos(rad(t)) * R);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, h, 1);
    o.position.copy(base).setY(h / 2);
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
}

function scoreboard(park: Config["park"], scene: THREE.Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 224;
  const g = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const z = -(park.fenceCenter + 42);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(34, 14.9), new THREE.MeshBasicMaterial({ map: tex }));
  board.position.set(0, 41, z);
  const back = new THREE.Mesh(new THREE.BoxGeometry(36, 17, 1), new THREE.MeshBasicMaterial({ color: oklch(0.24, 0.012, 255) }));
  back.position.set(0, 41, z - 0.7);
  scene.add(board, back);
  return (labels: string[], values: string[]) => {
    g.fillStyle = "#23272e";
    g.fillRect(0, 0, 512, 224);
    g.fillStyle = "#c9cdd3";
    g.textAlign = "center";
    g.font = "600 34px system-ui, sans-serif";
    g.fillText("HOME RUN DERBY", 256, 48);
    g.font = "500 24px system-ui, sans-serif";
    labels.forEach((s, i) => g.fillText(s, 96 + i * 160, 100));
    g.fillStyle = "#f0c26a";
    g.font = "700 64px system-ui, sans-serif";
    values.forEach((s, i) => g.fillText(s, 96 + i * 160, 172));
    tex.needsUpdate = true;
  };
}

export function buildStadium(scene: THREE.Scene, park: Config["park"]) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uLow: { value: HAZE }, uHigh: { value: oklch(0.19, 0.02, 262) } },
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
  scene.add(
    new THREE.Mesh(ribbon(park, 0, 0, 0, fh), flat(0.31, 0.035, 165)),
    new THREE.Mesh(ribbon(park, -0.02, fh - 0.16, -0.02, fh), flat(0.78, 0.12, 88)),
    new THREE.Mesh(ribbon(park, 0, fh, LOWER.near, LOWER.y0), flat(0.3, 0.01, 255)),
    new THREE.Mesh(ribbon(park, LOWER.near, LOWER.y0, LOWER.far, LOWER.y1), flat(0.29, 0.012, 255)),
    new THREE.Mesh(ribbon(park, UPPER.near, UPPER.y0 - 2.6, UPPER.near, UPPER.y0), flat(0.37, 0.012, 255)),
    new THREE.Mesh(ribbon(park, UPPER.near, UPPER.y0, UPPER.far, UPPER.y1), flat(0.27, 0.012, 255)),
    new THREE.Mesh(ribbon(park, UPPER.near, UPPER.y0 - 2.6, UPPER.far, UPPER.y0 - 2.6), flat(0.22, 0.012, 255)),
    new THREE.Mesh(ribbon(park, UPPER.far, 0, UPPER.far, UPPER.y1 + 1.2), flat(0.25, 0.012, 255)),
  );
  // 파울 폴
  const pole = new THREE.CylinderGeometry(0.12, 0.12, 16, 8);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(pole, flat(0.8, 0.13, 90));
    m.position.set(s * park.fenceLine * Math.SQRT1_2, 8, -park.fenceLine * Math.SQRT1_2);
    scene.add(m);
  }
  const people = crowd(park);
  scene.add(people.mesh);
  floodlights(park, scene);
  return { crowd: people.mat.uniforms, board: scoreboard(park, scene) };
}
