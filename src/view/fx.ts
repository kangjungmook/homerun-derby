import * as THREE from "three";
import { oklch } from "./color";

const MAX = 900;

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
  const u = { uTime: { value: 0 }, uPx: { value: 1 } };
  const dots = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aVel, aCol; attribute vec4 aHow;
      uniform float uTime, uPx; varying vec4 vC;
      void main() {
        float t = uTime - aHow.x, k = t / max(aHow.y, 0.001);
        // 공기 저항으로 느려지는 움직임
        vec3 p = position + aVel * (1.0 - exp(-t * 2.2)) / 2.2 - vec3(0.0, 0.5 * aHow.w * t * t, 0.0);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        bool on = k >= 0.0 && k < 1.0;
        gl_Position = on ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = on ? clamp(aHow.z * projectionMatrix[1][1] * uPx / -mv.z, 1.5, 90.0) : 0.0;
        vC = vec4(aCol, (1.0 - k) * (1.0 - k * 0.4));
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vC;
      void main() {
        float a = 1.0 - smoothstep(0.25, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vC.rgb, vC.a * a);
        #include <colorspace_fragment>
      }`,
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 4;

  // 타격 섬광: 퍼지는 고리와 빛살
  const f = { uK: { value: 1 }, uPower: { value: 1 } };
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: f, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uK, uPower; varying vec2 vU;
      void main() {
        float r = length(vU), a = atan(vU.y, vU.x), fade = (1.0 - uK) * (1.0 - uK);
        float ring = exp(-pow((r - 0.2 - 0.7 * uK) * 16.0, 2.0)) * 0.7;
        float ray = pow(abs(sin(a * 4.0 + 0.6) * sin(a * 7.0 + 1.9)), 9.0) * smoothstep(0.95, 0.1, r) * 1.6 * uPower;
        float core = exp(-r * r * (18.0 + 70.0 * uK)) * 1.5;
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * (ring + ray + core) * fade * uPower * step(r, 1.0), 1.0);
      }`,
  }));
  flash.renderOrder = 7;
  flash.visible = false;
  scene.add(dots, flash);

  let at = 0;
  let born = -9;
  const later: { t: number; run: () => void }[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const emit = (p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, life: number, size: number, fall: number) => {
    p.toArray(pos.array, at * 3);
    v.toArray(vel.array, at * 3);
    c.toArray(col.array, at * 3);
    how.setXYZW(at, u.uTime.value, life, size, fall);
    at = (at + 1) % MAX;
  };
  const sent = () => [pos, vel, col, how].forEach((a) => (a.needsUpdate = true));
  const ball = (speed: number) => new THREE.Vector3().randomDirection().multiplyScalar(speed);
  const chalk = oklch(0.95, 0.02, 90);
  const clay = oklch(0.62, 0.06, 50);
  const turf = oklch(0.56, 0.08, 130);
  const SHELLS = [oklch(0.86, 0.13, 82), oklch(0.95, 0.02, 90), oklch(0.66, 0.17, 28), oklch(0.75, 0.08, 250)];

  return {
    /** power 0~1. 세게 맞을수록 크고 빛살이 생긴다 */
    hit(p: THREE.Vector3, power: number) {
      born = u.uTime.value;
      f.uPower.value = 0.35 + 0.65 * power;
      flash.position.copy(p);
      flash.scale.setScalar(0.7 + 1.5 * power);
      for (let i = 0; i < 10 + 34 * power; i++) {
        const v = ball(rnd(1, 3 + 5 * power));
        v.z = -Math.abs(v.z);
        emit(p, v, chalk, rnd(0.2, 0.5), rnd(0.008, 0.022), 5);
      }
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
    fireworks(p: THREE.Vector3, boom: (i: number) => void) {
      const away = Math.atan2(p.x, -p.z);
      [-0.1, 0.12, -0.2, 0.03, 0.2].forEach((da, i) => later.push({ t: u.uTime.value + 0.15 + i * 0.32, run() {
        const a = away + da;
        const c = new THREE.Vector3(Math.sin(a) * 200, rnd(56, 74), -Math.cos(a) * 200);
        for (let n = 0; n < 130; n++) {
          emit(c, ball(rnd(26, 34)), n % 5 ? SHELLS[i % 4] : chalk, rnd(1, 1.9), rnd(0.4, 0.9), 5);
        }
        sent();
        boom(i);
      } }));
    },
    clear: () => void (later.length = 0),
    tick(time: number, camera: THREE.Camera, heightPx: number) {
      u.uTime.value = time;
      u.uPx.value = heightPx / 2;
      const k = (time - born) / 0.28;
      flash.visible = k >= 0 && k < 1;
      f.uK.value = k;
      flash.quaternion.copy(camera.quaternion);
      for (let i = later.length - 1; i >= 0; i--) if (time >= later[i].t) later.splice(i, 1)[0].run();
    },
  };
}
