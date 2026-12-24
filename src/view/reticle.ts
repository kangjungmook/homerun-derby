import * as THREE from "three";
import { oklch } from "./color";

const SIZE = 0.8; // m, 그림을 그리는 판의 한 변
const RING = 0.1; // m, 배트를 두른 원의 반지름. 좁혀 오는 원도 떼는 순간 이 크기가 된다
const [CREAM, GOLD] = [oklch(0.98, 0.015, 90), oklch(0.86, 0.16, 88)];

/** 선의 굵기를 화면의 픽셀로 재는 판. 원이 커져도 선은 굵어지지 않는다. draw는 색 rgb와 진하기 a를 정한다 */
function sheet(order: number, uniforms: Record<string, THREE.IUniform>, draw: string) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float ${Object.keys(uniforms).filter((k) => k !== "uColor").join(", ")}; varying vec2 vP;
      float px; // 화면의 1px이 몇 m인가
      float line(float d, float w) { return 1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, abs(d) / px); }
      float inside(float d) { return 1.0 - smoothstep(-0.5, 0.5, d / px); }
      // 어디서나 보이게 선 둘레에 옅은 그늘을 깐다
      void ink(inout vec3 rgb, inout float a, vec3 c, float k) { rgb = mix(rgb, c, k / max(1e-4, k + a * (1.0 - k))); a = k + a * (1.0 - k); }
      void main() {
        float r = length(vP); px = fwidth(r) * uPx;
        vec3 rgb = vec3(0.0); float a = 0.0;
        ${draw}
        if (a < 0.004) discard;
        gl_FragColor = vec4(rgb, a);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = order;
  m.visible = false;
  return m;
}

/** 조준하는 배트와, 공이 올 자리로 좁혀 오는 원. sweet: 노브에서 배트 중심까지 (m) */
export function createReticle(scene: THREE.Scene, source: THREE.Mesh, sweet: number) {
  // 들고 있는 바로 그 배트를 눕혀 비춘다. 손잡이 쪽은 스며들 듯 사라진다
  const fade = document.createElement("canvas");
  [fade.width, fade.height] = [2, 256];
  const g = fade.getContext("2d")!;
  const slope = g.createLinearGradient(0, 256, 0, 0); // 아래가 노브
  slope.addColorStop(0.3, "#000");
  slope.addColorStop(0.66, "#fff");
  g.fillStyle = slope;
  g.fillRect(0, 0, 2, 256);
  const alphaMap = new THREE.CanvasTexture(fade);
  const bat = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>();
  bat.rotation.set(0, 1.4, -Math.PI / 2, "ZYX"); // 상표가 앞을 본다
  bat.position.x = -sweet;
  bat.renderOrder = 6;
  let worn: THREE.Material | null = null;
  const wear = () => {
    worn = source.material as THREE.Material;
    if (bat.material instanceof THREE.MeshPhysicalMaterial) bat.material.dispose();
    bat.material = (worn as THREE.MeshPhysicalMaterial).clone();
    Object.assign(bat.material, { alphaMap, transparent: true, depthTest: false, depthWrite: false });
    bat.geometry = source.geometry;
  };
  wear();

  const s = { uColor: { value: CREAM.clone() }, uPx: { value: 1 }, uOn: { value: 0 }, uHeld: { value: 1 } };
  const ring = sheet(7, s, /* glsl */ `
    float d = r - ${RING.toFixed(3)};
    ink(rgb, a, vec3(0.0), 0.3 * exp(-abs(d) / px / 3.0));
    ink(rgb, a, uColor, uOn * 0.55 * exp(-abs(d) / px / 6.0));
    ink(rgb, a, uColor, uOn * 0.12 * inside(d));
    ink(rgb, a, uColor, line(d, 2.4));
    a *= uHeld;`);
  const spot = new THREE.Group();
  spot.add(bat, ring);
  spot.visible = false;

  const t = { uColor: { value: CREAM.clone() }, uPx: { value: 1 }, uK: { value: 1 }, uNow: { value: 0 } };
  const goal = sheet(8, t, /* glsl */ `
    // 공이 올 자리에 비친 야구공
    const float B = 0.036;
    float body = inside(r - B);
    vec2 q = vP / B;
    float light = 0.8 + 0.28 * dot(normalize(vec3(q, sqrt(max(0.02, 1.0 - dot(q, q))))), normalize(vec3(-0.4, 0.7, 0.6)));
    ink(rgb, a, vec3(0.0), 0.35 * exp(-max(0.0, r - B) / px / 3.0));
    ink(rgb, a, vec3(0.93, 0.91, 0.86) * light, body);
    float seam = min(abs(length(q - vec2(1.45, 0.0)) - 1.02), abs(length(q + vec2(1.45, 0.0)) - 1.02)) * B;
    ink(rgb, a, vec3(0.62, 0.03, 0.03), body * line(seam, 1.6));
    // 네 조각으로 나뉘어 돌며 좁혀 오다가, 떼는 순간 하나로 이어진다
    float far = uK - 1.0, d = r - ${RING.toFixed(3)} * uK;
    float turn = atan(vP.y, vP.x) + far * 1.1;
    float side = abs(mod(turn, 1.5707963) - 0.7853982) - (0.7853982 - 0.34 * min(1.0, far * 1.6));
    float arc = far < 0.01 ? 1.0 : inside(side * r);
    float near = 1.0 - clamp(far / 1.9, 0.0, 1.0);
    ink(rgb, a, vec3(0.0), arc * 0.3 * exp(-abs(d) / px / 3.0));
    ink(rgb, a, uColor, uNow * 0.7 * exp(-abs(d) / px / 9.0));
    ink(rgb, a, uColor, arc * (0.55 + 0.45 * near) * line(d, 2.0 + near * near));`);
  scene.add(spot, goal);

  let [was, since] = [false, 0];
  return {
    parts: [spot, goal],
    /** 조준하는 배트. null이면 숨긴다. held: 누르고 있다, on: 공이 올 자리에 맞췄다, time은 초 */
    spot(at: [number, number] | null, held: boolean, on: boolean, time: number, px: number) {
      spot.visible = ring.visible = at !== null;
      if (!at) return;
      if (worn !== source.material) wear();
      bat.material.envMap = (worn as THREE.MeshPhysicalMaterial).envMap; // 3D 화면이 되살아나면 반사가 바뀐다
      bat.material.opacity = held ? 0.92 : 0.55;
      spot.position.set(at[0], at[1], 0);
      if (on && !was) since = time;
      was = on;
      ring.scale.setScalar(on ? 1 + 0.16 * Math.exp(-(time - since) * 14) : 1); // 맞추는 순간 톡 커졌다 돌아온다
      s.uColor.value.copy(on ? GOLD : CREAM);
      s.uOn.value = on ? 1 : 0;
      s.uHeld.value = held ? 1 : 0.7;
      s.uPx.value = px;
    },
    /** 공이 올 자리. k가 1이면 배트를 두른 원과 크기가 같다. now: 지금 떼면 잘 맞는다 */
    goal(at: [number, number] | null, k: number, now: boolean, px: number) {
      goal.visible = at !== null;
      if (!at) return;
      goal.position.set(at[0], at[1], 0);
      t.uK.value = k;
      t.uNow.value = now ? 1 : 0;
      t.uColor.value.copy(now ? GOLD : CREAM);
      t.uPx.value = px;
    },
  };
}
