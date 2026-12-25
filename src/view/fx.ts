import * as THREE from "three";
import type { BatId } from "../coins";
import { oklch } from "./color";
import { createImpact } from "./impact";

/** 알갱이 모양. 가루는 둥글고, 불티는 날아가는 쪽으로 길게 빛나고, 꽃잎은 돌면서 떨어지고, 불길은 뭉게뭉게 빛나고, 별은 네 갈래로 반짝인다 */
const [DUST, SPARK, PETAL, GLOW, STAR] = [0, 1, 2, 3, 4];
/** 배트마다 다른 타격 효과. fall이 음수면 떠오른다. ring은 물결처럼 둥글게 퍼진다 */
interface Burst { colors: THREE.Color[]; size: [number, number]; speed: [number, number]; life: [number, number]; fall: number; shape?: "ring"; grain?: number }
const BURSTS: Record<BatId, Burst> = {
  standard: { colors: [oklch(0.88, 0.13, 82), oklch(0.78, 0.13, 65)], size: [0.04, 0.1], speed: [2, 7], life: [0.25, 0.6], fall: 5, grain: SPARK },
  light: { colors: [oklch(0.93, 0.06, 230), oklch(0.8, 0.12, 245)], size: [0.05, 0.13], speed: [4, 11], life: [0.2, 0.5], fall: 1, grain: SPARK },
  heavy: { colors: [oklch(0.7, 0.12, 60), oklch(0.5, 0.06, 50), oklch(0.9, 0.12, 85)], size: [0.02, 0.05], speed: [3, 8], life: [0.4, 0.8], fall: 9, shape: "ring", grain: DUST },
  torpedo: { colors: [oklch(0.68, 0.2, 30), oklch(0.9, 0.05, 60)], size: [0.06, 0.14], speed: [5, 12], life: [0.2, 0.5], fall: 2, shape: "ring", grain: SPARK },
  metal: { colors: [oklch(0.97, 0.04, 95), oklch(0.85, 0.16, 75)], size: [0.05, 0.14], speed: [6, 14], life: [0.25, 0.7], fall: 9, grain: SPARK },
  blossom: { colors: [oklch(0.88, 0.08, 5), oklch(0.78, 0.15, 5), oklch(0.96, 0.02, 5)], size: [0.03, 0.06], speed: [1.5, 5], life: [0.8, 1.6], fall: 0.7, grain: PETAL },
  snow: { colors: [oklch(0.97, 0.02, 220), oklch(0.85, 0.08, 225), oklch(0.75, 0.12, 240)], size: [0.025, 0.06], speed: [2, 7], life: [0.7, 1.5], fall: 1.2, grain: STAR },
  melon: { colors: [oklch(0.64, 0.23, 22), oklch(0.7, 0.2, 18), oklch(0.7, 0.18, 142), oklch(0.2, 0.02, 60)], size: [0.02, 0.055], speed: [2, 8], life: [0.4, 0.9], fall: 10, grain: PETAL },
  wave: { colors: [oklch(0.75, 0.13, 235), oklch(0.96, 0.02, 220), oklch(0.6, 0.15, 250)], size: [0.05, 0.13], speed: [4, 8], life: [0.4, 0.9], fall: 6, shape: "ring", grain: SPARK },
  bolt: { colors: [oklch(0.93, 0.18, 100), oklch(0.98, 0.05, 100), oklch(0.72, 0.17, 290)], size: [0.05, 0.13], speed: [4, 11], life: [0.18, 0.45], fall: 0, grain: SPARK },
  nacre: { colors: [oklch(0.86, 0.11, 175), oklch(0.8, 0.13, 320), oklch(0.88, 0.1, 230), oklch(0.93, 0.07, 110)], size: [0.02, 0.05], speed: [2, 8], life: [0.6, 1.2], fall: 4, grain: PETAL },
  flame: { colors: [oklch(0.72, 0.2, 45), oklch(0.85, 0.17, 80), oklch(0.6, 0.23, 28)], size: [0.02, 0.05], speed: [1, 5], life: [0.4, 0.9], fall: -5, grain: GLOW },
  galaxy: { colors: [oklch(0.72, 0.18, 305), oklch(0.8, 0.13, 230), oklch(0.97, 0.03, 300)], size: [0.02, 0.05], speed: [2, 6], life: [0.7, 1.5], fall: 0, shape: "ring", grain: GLOW },
  dokkaebi: { colors: [oklch(0.7, 0.17, 240), oklch(0.88, 0.11, 205), oklch(0.5, 0.2, 265)], size: [0.025, 0.06], speed: [1, 6], life: [0.5, 1.1], fall: -4, grain: GLOW },
  tiger: { colors: [oklch(0.76, 0.19, 58), oklch(0.95, 0.07, 88), oklch(0.58, 0.21, 36)], size: [0.05, 0.14], speed: [5, 13], life: [0.25, 0.7], fall: 4, grain: SPARK },
  firework: { colors: [oklch(0.72, 0.21, 12), oklch(0.88, 0.16, 88), oklch(0.74, 0.15, 228), oklch(0.82, 0.19, 145), oklch(0.72, 0.19, 310)], size: [0.02, 0.05], speed: [3, 9], life: [0.7, 1.5], fall: 3, grain: STAR },
  maple: { colors: [oklch(0.62, 0.21, 30), oklch(0.75, 0.18, 55), oklch(0.86, 0.15, 85)], size: [0.03, 0.065], speed: [2, 6], life: [0.8, 1.6], fall: 1, grain: PETAL },
  honey: { colors: [oklch(0.85, 0.17, 85), oklch(0.74, 0.17, 65), oklch(0.96, 0.09, 98)], size: [0.025, 0.06], speed: [2, 7], life: [0.5, 1.1], fall: 6, grain: DUST },
  celadon: { colors: [oklch(0.8, 0.07, 168), oklch(0.97, 0.015, 150), oklch(0.62, 0.08, 172)], size: [0.025, 0.055], speed: [2, 7], life: [0.6, 1.3], fall: 1.5, shape: "ring", grain: PETAL },
  neon: { colors: [oklch(0.7, 0.27, 350), oklch(0.87, 0.16, 195), oklch(0.89, 0.21, 125)], size: [0.05, 0.14], speed: [5, 12], life: [0.25, 0.6], fall: 0, shape: "ring", grain: SPARK },
  moon: { colors: [oklch(0.95, 0.09, 95), oklch(0.82, 0.12, 88), oklch(0.7, 0.13, 270)], size: [0.025, 0.065], speed: [1, 5], life: [0.8, 1.6], fall: -1, grain: STAR },
  dragon: { colors: [oklch(0.74, 0.14, 205), oklch(0.88, 0.15, 90), oklch(0.55, 0.16, 240)], size: [0.025, 0.065], speed: [2, 8], life: [0.6, 1.2], fall: -5, shape: "ring", grain: GLOW },
  gold: { colors: [oklch(0.87, 0.17, 88), oklch(0.96, 0.09, 95), oklch(0.75, 0.15, 75)], size: [0.05, 0.13], speed: [2.5, 7], life: [0.5, 1.1], fall: 7, grain: SPARK },
};

/** 날아가는 공과 함께 쏟아지는 조각. size는 화면 높이에 대한 크기, wide는 옆으로 퍼지는 정도 */
interface Rain { grain: number; size: [number, number]; wide: number }
const RAIN: Record<BatId, Rain> = {
  standard: { grain: SPARK, size: [0.03, 0.075], wide: 1 },
  light: { grain: SPARK, size: [0.04, 0.1], wide: 0.7 },
  heavy: { grain: DUST, size: [0.008, 0.028], wide: 1.1 },
  torpedo: { grain: SPARK, size: [0.04, 0.1], wide: 0.6 },
  metal: { grain: SPARK, size: [0.03, 0.09], wide: 1.2 },
  blossom: { grain: PETAL, size: [0.018, 0.042], wide: 1 },
  snow: { grain: STAR, size: [0.014, 0.045], wide: 1.1 },
  melon: { grain: PETAL, size: [0.012, 0.036], wide: 1.1 },
  wave: { grain: DUST, size: [0.007, 0.024], wide: 1 },
  bolt: { grain: SPARK, size: [0.03, 0.08], wide: 1.3 },
  nacre: { grain: PETAL, size: [0.012, 0.034], wide: 0.9 },
  flame: { grain: GLOW, size: [0.022, 0.065], wide: 0.7 },
  galaxy: { grain: STAR, size: [0.018, 0.055], wide: 0.9 },
  dokkaebi: { grain: GLOW, size: [0.022, 0.065], wide: 0.8 },
  tiger: { grain: SPARK, size: [0.035, 0.095], wide: 1 },
  firework: { grain: STAR, size: [0.016, 0.05], wide: 1.3 },
  maple: { grain: PETAL, size: [0.02, 0.046], wide: 1.2 },
  honey: { grain: DUST, size: [0.009, 0.028], wide: 1 },
  celadon: { grain: PETAL, size: [0.014, 0.036], wide: 0.9 },
  neon: { grain: SPARK, size: [0.04, 0.1], wide: 1.1 },
  moon: { grain: STAR, size: [0.018, 0.055], wide: 1 },
  dragon: { grain: GLOW, size: [0.024, 0.07], wide: 1 },
  gold: { grain: STAR, size: [0.018, 0.055], wide: 1.1 },
};

const MAX = 2400;

/** 순간 효과: 타격 섬광, 흙먼지, 불꽃놀이. 입자는 버퍼 하나로 GPU가 움직인다. */
export function createFx(scene: THREE.Scene) {
  const g = new THREE.BufferGeometry();
  const attr = (name: string, n: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(MAX * n), n);
    g.setAttribute(name, a);
    return a;
  };
  const pos = attr("position", 3);
  const vel = attr("aVel", 3);
  const col = attr("aCol", 3);
  const how = attr("aHow", 4); // 태어난 시각, 수명, 크기(m), 중력
  const kind = attr("aKind", 1);
  const u = { uTime: { value: 0 }, uPx: { value: 1 } };
  const dots = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    // 빛나는 알갱이는 더하고 가루는 덮도록 알파를 미리 곱한다
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec3 aVel, aCol; attribute vec4 aHow; attribute float aKind;
      uniform float uTime, uPx; varying vec4 vC; varying vec3 vK;
      void main() {
        float t = uTime - aHow.x, k = t / max(aHow.y, 0.001);
        // 공기 저항으로 느려지는 움직임
        vec3 p = position + aVel * (1.0 - exp(-t * 2.2)) / 2.2 - vec3(0.0, 0.5 * aHow.w * t * t, 0.0);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        bool on = k >= 0.0 && k < 1.0;
        gl_Position = on ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = on ? clamp(aHow.z * projectionMatrix[1][1] * uPx / -mv.z, 1.5, 90.0) : 0.0;
        vec3 now = mat3(viewMatrix) * (aVel * exp(-t * 2.2) - vec3(0.0, aHow.w * t, 0.0));
        float turn = aKind > 1.5 && aKind < 2.5 ? aHow.x * 97.0 + position.x * 31.0 + aCol.g * 40.0 + float(gl_VertexID) + t * 6.0 : atan(now.y, now.x + 1e-5);
        vK = vec3(cos(turn), sin(turn), aKind);
        vC = vec4(aCol, (1.0 - k) * (1.0 - k * 0.4));
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vC; varying vec3 vK;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
        vec2 p = vec2(q.x * vK.x + q.y * vK.y, q.y * vK.x - q.x * vK.y); // x가 날아가는 쪽
        float a, glow = 0.0; vec3 c = vC.rgb;
        if (vK.z < 0.5) a = 1.0 - smoothstep(0.5, 1.0, length(p));
        else if (vK.z < 1.5) {
          float d = length(p * vec2(1.0, 9.0 - 3.0 * p.x));
          a = 1.0 - smoothstep(0.15, 1.0, d); glow = 0.8;
          c = mix(c, vec3(1.0), 0.7 * (1.0 - smoothstep(0.0, 0.35, d)));
        } else if (vK.z < 2.5) {
          a = 1.0 - smoothstep(0.8, 1.0, length(p * vec2(1.05, 1.9 + 0.7 * p.x)));
          c *= 0.82 + 0.25 * p.x;
        } else if (vK.z > 3.5) {
          vec2 z = abs(q);
          a = smoothstep(0.75, 0.0, z.x + z.y + 9.0 * z.x * z.y) * (0.6 + 0.4 * vK.x); glow = 1.0;
          c = mix(c, vec3(1.0), 0.8 * smoothstep(0.35, 0.0, z.x + z.y));
        } else {
          float d = length(p);
          a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.7, 1.0, d)); glow = 1.0;
          c = mix(c, vec3(1.0), 0.75 * exp(-d * d * 40.0));
        }
        a *= vC.a;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - glow));
      }`,
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 4;

  // 맞는 순간의 짧은 번쩍임
  const WARM = new THREE.Color(1, 0.93, 0.78);
  const f = { uK: { value: 1 }, uPower: { value: 1 }, uTint: { value: WARM.clone() } };
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: f, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uK, uPower; uniform vec3 uTint; varying vec2 vU;
      void main() {
        float r = length(vU), fade = (1.0 - uK) * (1.0 - uK);
        float core = exp(-r * r * (18.0 + 70.0 * uK));
        gl_FragColor = vec4(uTint * core * fade * uPower * step(r, 1.0), 1.0);
      }`,
  }));
  flash.renderOrder = 7;
  flash.visible = false;
  scene.add(dots, flash);
  const impact = createImpact(scene);

  let at = 0;
  let born = -9;
  let last = -9; // 공이 마지막으로 지나간 시각
  let owed = 0; // 아직 못 뿌린 조각
  const prev = new THREE.Vector3();
  const [go, spot, side] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const eye = { at: new THREE.Vector3(), tan: 0.5 }; // 화면에서 늘 같은 크기로 보이게 재는 데 쓴다
  const later: { t: number; run: () => void }[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const emit = (p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, life: number, size: number, fall: number, grain = DUST) => {
    p.toArray(pos.array, at * 3);
    v.toArray(vel.array, at * 3);
    c.toArray(col.array, at * 3);
    kind.setX(at, grain);
    how.setXYZW(at, u.uTime.value, life, size, fall);
    at = (at + 1) % MAX;
  };
  const sent = () => [pos, vel, col, how, kind].forEach((a) => (a.needsUpdate = true));
  const ball = (speed: number) => new THREE.Vector3().randomDirection().multiplyScalar(speed);
  const chalk = oklch(0.95, 0.02, 90);
  const clay = oklch(0.62, 0.06, 50);
  const turf = oklch(0.56, 0.08, 130);
  const SHELLS = [oklch(0.86, 0.13, 82), oklch(0.95, 0.02, 90), oklch(0.66, 0.17, 28), oklch(0.75, 0.08, 250)];

  const burst = (p: THREE.Vector3, b: Burst, k: number) => {
    const pick = (i: number) => b.colors[i % b.colors.length];
    for (let i = 0; i < 60 * k; i++) {
      const v = ball(rnd(...b.speed));
      if (b.shape === "ring" && i % 3) {
        const a = Math.random() * Math.PI * 2;
        v.set(Math.cos(a), Math.sin(a), rnd(-0.25, 0)).multiplyScalar(b.speed[1] * rnd(0.85, 1) * 0.7);
      } else v.z = -Math.abs(v.z);
      emit(p, v, pick(i), rnd(...b.life), rnd(...b.size), b.fall, b.grain);
    }
  };

  return {
    /** power 0~1. 공에 묻은 흙과 가루가 튄다. 잘 맞으면 배트마다 다른 것이 터지고, 능력이 걸린 공이면 더 크게 터진다 */
    hit(p: THREE.Vector3, power: number, id: BatId | null = null, charged = false) {
      born = u.uTime.value;
      const b = id && power > 0.5 ? BURSTS[id] : null;
      f.uTint.value.copy(WARM);
      if (b) f.uTint.value.lerp(b.colors[0], charged ? 0.8 : 0.45);
      if (b) {
        burst(p, b, power * (charged ? 0.8 : 0.45));
        impact.hit(p, id!, (charged ? 0.4 : 0.3) * (id === "flame" ? 0.72 : 1) * (0.6 + 0.4 * power));
      }
      f.uPower.value = 0.35 + 0.65 * power;
      flash.position.copy(p);
      flash.scale.setScalar(0.5 + 0.5 * power);
      for (let i = 0; i < 10 + 34 * power; i++) {
        const v = ball(rnd(1, 3 + 5 * power));
        v.z = -Math.abs(v.z);
        emit(p, v, i % 3 ? chalk : clay, rnd(0.25, 0.7), rnd(0.008, 0.022), 5);
      }
      sent();
    },
    /** 잘 맞은 공이 날아간다. 배트마다 다른 조각이 공 뒤로 짧게 따라붙는다. 주인공은 공이므로 가리지 않는다. charged: 능력이 걸린 공 */
    wake(p: THREE.Vector3, id: BatId, charged: boolean) {
      impact.wake(p, id);
      const now = u.uTime.value;
      const dt = now - last;
      if (dt > 0.3 || dt < 0) {
        prev.copy(p);
        [last, owed] = [now, 0];
        return;
      }
      if (dt < 0.008) return;
      last = now;
      const [b, r] = [BURSTS[id], RAIN[id]];
      const tall = 2 * eye.at.distanceTo(p) * eye.tan; // 공이 있는 곳에서 화면에 담기는 높이 (m)
      go.subVectors(p, prev).divideScalar(dt);
      owed = Math.min(20, owed + dt * (charged ? 170 : 55));
      for (; owed >= 1; owed--) {
        spot.lerpVectors(prev, p, Math.random());
        const out = Math.random();
        side.randomDirection().multiplyScalar(tall * r.wide * (0.05 + 0.42 * out * out) * (charged ? 1 : 0.7));
        spot.addScaledVector(side, 0.03);
        side.addScaledVector(go, rnd(0.35, 0.85)); // 공을 따라 함께 날아가다 뒤처진다
        emit(spot, side, b.colors[Math.floor(Math.random() * b.colors.length)], rnd(0.25, 0.65), rnd(...r.size) * tall * 0.85, (b.fall * tall) / 14, r.grain);
      }
      prev.copy(p);
      sent();
    },
    /** 공이나 발이 땅을 친 자리의 먼지 */
    dust(p: THREE.Vector3, size = 1, grass = false) {
      for (let i = 0; i < 26; i++) {
        const v = ball(rnd(0.5, 2.4) * size);
        v.y = Math.abs(v.y) * 1.3;
        emit(p, v, grass && i % 2 ? turf : clay, rnd(0.4, 1), rnd(0.08, 0.3) * size, 2);
      }
      sent();
    },
    /** 홈런: p 뒤쪽 하늘에 불꽃을 차례로 쏜다. boom은 터질 때마다 불린다 */
    fireworks(p: THREE.Vector3, boom: (i: number) => void, id: BatId | null = null) {
      const shells = id && id !== "standard" ? [...BURSTS[id].colors, chalk] : SHELLS;
      const away = Math.atan2(p.x, -p.z);
      [-0.1, 0.12, -0.2, 0.03, 0.2].forEach((da, i) => later.push({ t: u.uTime.value + 0.15 + i * 0.32, run() {
        const a = away + da;
        const c = new THREE.Vector3(Math.sin(a) * 200, rnd(56, 74), -Math.cos(a) * 200);
        for (let n = 0; n < 130; n++) {
          emit(c, ball(rnd(26, 34)), n % 5 ? shells[i % shells.length] : chalk, rnd(1, 1.9), rnd(1.4, 2.8), 5, SPARK);
        }
        sent();
        boom(i);
      } }));
    },
    /** 불꽃 축제: 담장 위로 불기둥이 오르고 하늘에 불꽃이 이어진다. 카메라가 가운데 담장을 볼 때 쓴다 */
    festival(sec: number, boom: (i: number) => void) {
      const now = u.uTime.value;
      const n = Math.floor(sec / 0.22);
      for (let i = 0; i < n; i++) later.push({ t: now + 0.15 + i * 0.22, run() {
        const c = new THREE.Vector3((i % 2 ? 1 : -1) * rnd(6, 34), rnd(15, 40), -125);
        const color = SHELLS[i % SHELLS.length];
        for (let j = 0; j < 100; j++) emit(c, ball(rnd(20, 27)), j % 5 ? color : chalk, rnd(0.8, 1.4), rnd(1.6, 2.8), 5, SPARK);
        sent();
        boom(i);
      } });
      for (let t = 0; t < sec; t += 0.05) later.push({ t: now + t, run() {
        for (let j = 0; j < 27; j++) emit(new THREE.Vector3(((j % 9) - 4) * 8, 1, -112), new THREE.Vector3(rnd(-4, 4), rnd(24, 50), 0), j % 2 ? SHELLS[0] : chalk, rnd(0.5, 1), rnd(1, 2), 10, SPARK);
        sent();
      } });
    },
    /** 관중석에서 카메라 플래시가 크게 터진다 */
    cameras(sec: number) {
      const now = u.uTime.value;
      for (let t = 0; t < sec; t += 0.045) later.push({ t: now + t, run() {
        for (let j = 0; j < 5; j++) {
          const a = rnd(-0.5, 0.5), up = Math.random();
          emit(new THREE.Vector3(Math.sin(a) * (132 + up * 26), 7 + up * 15, -Math.cos(a) * (132 + up * 26)), side.set(0, 0, 0), chalk, rnd(0.12, 0.22), rnd(2, 6), 0, STAR);
        }
        sent();
      } });
    },
    points: dots,
    clear() {
      later.length = 0;
      last = -9;
      impact.clear();
    },
    tick(time: number, camera: THREE.PerspectiveCamera, heightPx: number) {
      eye.at.copy(camera.position);
      eye.tan = 1 / camera.projectionMatrix.elements[5];
      u.uTime.value = time;
      u.uPx.value = heightPx / 2;
      impact.tick(time, camera);
      const k = (time - born) / 0.12;
      flash.visible = k >= 0 && k < 1;
      f.uK.value = k;
      flash.quaternion.copy(camera.quaternion);
      for (let i = later.length - 1; i >= 0; i--) if (time >= later[i].t) later.splice(i, 1)[0].run();
    },
  };
}
