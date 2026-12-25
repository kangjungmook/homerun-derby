import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import bodyUrl from "../assets/body.bin?url";
import gloveUrl from "../assets/glove.bin?url";
import type { Arm } from "../sim/pitch";
import { oklch } from "./color";
import { HERO_SLOTS, heroMaterial, loadHero, type Hero, type HeroSlot } from "./hero";
import { BONES, HEAD, L, R, REST, SLOTS, type Bone, type P3, type Slot } from "./rig";

/** 관절 목표. 팔꿈치와 무릎은 굽는 방향만 정하고, 실제 위치는 팔다리 길이에 맞춰 계산한다. */
export interface Pose {
  hip: P3; neck: P3;
  handR: P3; handL: P3; elbowR: P3; elbowL: P3;
  footR: P3; footL: P3; kneeR: P3; kneeL: P3;
  /** 바라보는 방향(도). 0 = +z, 90 = +x: 골반, 가슴, 머리, 오른발, 왼발 */
  yaw: [number, number, number, number, number];
  /** 발뒤꿈치를 든 각도(도): 오른발, 왼발 */
  heel: [number, number];
}

const V = THREE.Vector3;
const vec = (p: P3) => new V(...p);
const rad = (d: number) => (d * Math.PI) / 180;
const heading = (deg: number) => new V(Math.sin(rad(deg)), 0, Math.cos(rad(deg)));
const UP = new V(0, 1, 0);
const dist = (a: P3, b: P3) => vec(a).distanceTo(vec(b));

/** a에서 b로 뻗고(y축) 앞면이 ref를 향하는(z축) 좌표계 */
function frame(a: THREE.Vector3, b: THREE.Vector3, ref: THREE.Vector3, stretch = 1) {
  const y = b.clone().sub(a).normalize();
  const z = ref.clone().addScaledVector(y, -ref.dot(y));
  if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x).cross(y);
  z.normalize();
  const x = y.clone().cross(z);
  return new THREE.Matrix4().makeBasis(x, y.multiplyScalar(stretch), z).setPosition(a);
}
const FRONT = new V(0, 0, 1);
const restRef = (b: Bone) => (b.startsWith("foot") ? UP : FRONT);
const REST_INV = Object.fromEntries(
  BONES.map((b) => [b, frame(vec(REST[b][0]), vec(REST[b][1]), restRef(b)).invert()]),
) as Record<Bone, THREE.Matrix4>;
const BIG = new V(1.14, 1.12, 1.14);
const HERO_BIG = new V(1.06, 1.05, 1.06);
const LEN = Object.fromEntries(BONES.map((b) => [b, dist(...REST[b])])) as Record<Bone, number>;

/** 두 마디 팔다리: 길이를 지키면서 끝점에 닿도록 가운데 관절을 구한다 */
function bend(a: THREE.Vector3, end: THREE.Vector3, hint: THREE.Vector3, l1: number, l2: number) {
  const dir = end.clone().sub(a);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.002);
  dir.normalize();
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const pole = hint.clone().sub(a);
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  const mid = a.clone().addScaledVector(dir, k).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - k * k)));
  return { mid, end: a.clone().addScaledVector(dir, d), pole };
}

interface Shape { body: THREE.BufferGeometry; glove: THREE.BufferGeometry }
interface Meshes extends Shape { mid: Shape; far: Shape; blob: THREE.BufferGeometry; hero: Hero; heroFar: THREE.BufferGeometry }
let meshes: Promise<Meshes> | null = null;
/** 선수 모델을 다 받았을 때. 받지 못하면 거절된다 */
export const peopleReady = () => meshes!;
async function load(url: string): Promise<THREE.BufferGeometry> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`선수 모델을 불러오지 못함: ${res.status}`);
  const b = await res.arrayBuffer();
  const [nv, ni] = new Uint32Array(b, 0, 2);
  const pos = Float32Array.from(new Int16Array(b, 8, nv * 3), (x) => x / 16000);
  const g = new THREE.BufferGeometry();
  let o = 8 + nv * 6;
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  // 정점 속성은 4바이트 단위여야 빠르다
  const n = new Int8Array(b, o, nv * 3);
  const n4 = new Int8Array(nv * 4);
  for (let i = 0; i < nv; i++) n4.set(n.subarray(i * 3, i * 3 + 3), i * 4);
  g.setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(n4, 4), 3, 0, true));
  o += nv * 3;
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(b, o, nv * 4), 4));
  o += nv * 4;
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(b, o, nv * 4), 4, true));
  o += nv * 4;
  g.setAttribute("slot", new THREE.BufferAttribute(Float32Array.from(new Uint8Array(b, o, nv)), 1));
  o += nv;
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, ni), 1));
  return g;
}

function capGeometry(helmet: boolean, mask: boolean) {
  const [hx, hy, hz] = HEAD;
  const s = helmet ? 1.13 : 1;
  const dome = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)
    .scale(0.089 * s, 0.092 * s, 0.107 * s).translate(hx, hy + 0.022, hz - 0.004);
  const brim = new THREE.CylinderGeometry(0.077, 0.081, 0.007, 24, 1, false, -Math.PI / 2, Math.PI)
    .scale(1, 1, 1.05).rotateX(0.16).translate(hx, hy + 0.024, hz + 0.075 * s);
  const list: THREE.BufferGeometry[] = [dome, brim];
  if (helmet && !mask)
    for (const x of [-1, 1]) list.push(new THREE.SphereGeometry(1, 14, 10).scale(0.024, 0.06, 0.05).translate(hx + x * 0.086, hy - 0.012, hz - 0.01));
  if (mask) {
    for (const [y, r] of [[0.02, 0.078], [-0.015, 0.083], [-0.05, 0.08], [-0.085, 0.066]])
      list.push(new THREE.TorusGeometry(r, 0.005, 6, 20, Math.PI).rotateX(Math.PI / 2).translate(hx, hy + y, hz + 0.045));
    list.push(new THREE.TorusGeometry(0.085, 0.006, 6, 20, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2).translate(hx, hy - 0.03, hz + 0.042));
  }
  return mergeGeometries(list);
}

export interface Kit {
  shirt: THREE.Color; pants: THREE.Color; under: THREE.Color; cap: THREE.Color; trim: THREE.Color;
  number: string;
  /** 옷의 세로줄, 타격 장갑의 색 */
  stripe?: THREE.Color; glove?: THREE.Color;
  skin?: THREE.Color;
  /** 소매 띠, 바지 옆줄, 팔꿈치 보호대의 색. 없으면 trim */
  accent?: THREE.Color;
}

function numberTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const t = new THREE.CanvasTexture(c);
  return {
    t,
    draw(s: string) {
      g.clearRect(0, 0, 128, 128);
      g.font = "700 126px 'Barlow Condensed', 'Arial Narrow', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#fff";
      g.fillText(s, 64, 108);
      t.needsUpdate = true;
    },
  };
}

// 조명탑 방향. 야간 경기 특유의 여러 갈래 그림자를 만든다.
const LAMPS: P3[] = [[-0.75, 1, -0.5], [0.8, 1, -0.35], [0.35, 1, 0.8]];

/** 가까운 정점끼리 묶어 면을 줄인다. 멀리 서 있는 수비수용이고, 정점 자료는 원본과 함께 쓴다 */
function coarse(g: THREE.BufferGeometry, cell: number) {
  const p = g.getAttribute("position");
  const slot = g.getAttribute("slot");
  const first = new Map<string, number>();
  const to = Array.from({ length: p.count }, (_, i) => {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v / cell)).join() + (slot ? slot.getX(i) : "");
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const idx: number[] = [];
  const all = g.index!.array;
  for (let i = 0; i < all.length; i += 3) {
    const [a, b, c] = [to[all[i]], to[all[i + 1]], to[all[i + 2]]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const [k, v] of Object.entries(g.attributes)) out.setAttribute(k, v);
  return out.setIndex(idx);
}

/** far: 언제나 멀리 서 있는 사람. 면과 그림자를 줄여 그린다. 그 밖의 사람은 detail로 가까이 볼 때만 자세히 그린다 */
export function createPerson(opt: { glove?: boolean; helmet?: boolean; mask?: boolean; far?: boolean }) {
  const group = new THREE.Group();
  const isHero = !!opt.helmet && !opt.mask && !opt.far; // 타자는 새로 만든 몸을 쓴다
  const bones = BONES.map(() => {
    const b = new THREE.Bone();
    b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
    return b;
  });
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  const kit = SLOTS.map(() => new THREE.Color());
  const trim = new THREE.Color();
  const belt = new THREE.Color();
  const pin = { value: new THREE.Vector4() }; // 세로줄의 색과, 줄이 있는지
  const lit = { value: 1 }; // 0에 가까우면 누구인지 모르는 검은 윤곽
  const sockTop = { value: opt.mask ? 0.53 : 0.33 }; // 포수는 정강이 보호대를 찬다
  const num = numberTexture();
  const cloth = new THREE.MeshLambertMaterial();
  cloth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKit: { value: kit }, uTrim: { value: trim }, uBelt: { value: belt }, uNum: { value: num.t }, uSock: sockTop, uLit: lit, uPin: pin });
    s.vertexShader = `attribute float slot; uniform vec3 uKit[7]; varying vec3 vKit, vRest; varying float vBack, vCloth;\n${s.vertexShader}`
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vKit = uKit[int(slot + 0.5)]; vRest = position; vBack = -normal.z;
        vCloth = abs(slot - 1.0) < 0.5 || abs(slot - 3.0) < 0.5 ? 1.0 : 0.0;`);
    s.fragmentShader = `uniform vec4 uPin; uniform vec3 uTrim, uBelt, uKit[7]; uniform float uSock, uLit; uniform sampler2D uNum; varying vec3 vKit, vRest; varying float vBack, vCloth;\n${s.fragmentShader}`
      .replace("#include <color_fragment>", /* glsl */ `
        diffuseColor.rgb = vKit;
        float px = fwidth(vRest.y) + 0.0008;
        float ax = abs(vRest.x);
        float trunk = step(ax, 0.2);
        // 소매, 양말, 옷깃, 머리카락의 경계는 정점이 아니라 픽셀에서 나눠 또렷하게 한다
        float along = ((ax - 0.172) * 0.18 + (1.415 - vRest.y) * 0.21) / 0.0765;
        float arm = step(0.2, ax) * step(1.02, vRest.y) * step(along, 1.4);
        vec3 sleeve = mix(mix(uKit[1], uTrim, step(0.56, along)), uKit[2], step(0.68, along));
        diffuseColor.rgb = mix(diffuseColor.rgb, sleeve, arm);
        float shin = step(0.14, vRest.y) * step(vRest.y, 0.56);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uKit[4], uKit[3], smoothstep(uSock - px, uSock + px, vRest.y)), shin);
        // 세로줄. 몸통과 다리를 저마다의 축으로 감은 각도로 그어 곧게 내려온다. 멀어서 한 점보다 가늘면 옅게 섞인다
        float limb = step(vRest.y, 0.94);
        float turn = limb > 0.5 ? atan(ax - 0.1, vRest.z) * 0.0828 : atan(vRest.x, vRest.z + 0.02) * 0.1433; // 한 바퀴에 13줄, 22줄
        float gap = limb > 0.5 ? 0.04002 : 0.04093;
        float lane = abs(fract(turn / gap) - 0.5) * gap;
        float fine = 0.7 * (fwidth(vRest.x) + fwidth(vRest.z)) + 0.0006;
        diffuseColor.rgb = mix(diffuseColor.rgb, uPin.rgb, uPin.a * max(vCloth, shin * step(uSock, vRest.y)) * (1.0 - smoothstep(0.0017, 0.0017 + fine, lane)) * min(1.0, 0.006 / fine) * 0.8 * (1.0 - arm));
        float collar = step(ax, 0.085) * step(1.44, vRest.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uTrim, uKit[0], step(1.478 - 0.02 * step(vBack, 0.0), vRest.y)), collar * step(1.462 - 0.02 * step(vBack, 0.0), vRest.y));
        float nape = step(1.585, vRest.y) * smoothstep(-0.35, -0.2, vBack - (vRest.y - 1.6) * 1.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.016, 0.012), nape * step(1.5, vRest.y));
        // 얼굴: 눈, 눈썹, 입, 볼과 턱의 그늘, 모자챙 그늘
        float face = step(vBack, -0.3) * step(1.52, vRest.y);
        vec2 eye = vec2(ax - 0.031, vRest.y - 1.638) / vec2(0.0165, 0.0095);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.78, 0.75), face * (1.0 - smoothstep(0.8, 1.1, length(eye))));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.015), face * (1.0 - smoothstep(0.8, 1.2, length(vec2(ax - 0.031, vRest.y - 1.638) / 0.0082))));
        float brow = 1.0 - smoothstep(0.7, 1.2, length(vec2(ax - 0.032, vRest.y - 1.6585 + ax * 0.06) / vec2(0.02, 0.005)));
        float lips = 1.0 - smoothstep(0.6, 1.2, length(vec2(ax, vRest.y - 1.575) / vec2(0.024, 0.0042)));
        diffuseColor.rgb *= 1.0 - face * (0.75 * brow + 0.5 * lips + 0.24 * smoothstep(1.655, 1.68, vRest.y) + 0.22 * smoothstep(0.03, 0.065, ax) + 0.2 * smoothstep(1.56, 1.535, vRest.y));
        // 벨트, 앞단추 선, 바지 옆줄, 신발 밑창
        diffuseColor.rgb = mix(diffuseColor.rgb, uBelt, trunk * (1.0 - smoothstep(0.018, 0.018 + px, abs(vRest.y - 1.04))));
        float torso = trunk * step(1.07, vRest.y) * step(vRest.y, 1.47);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, torso * step(vBack, -0.2) * (1.0 - smoothstep(0.004, 0.004 + px, abs(ax - 0.013))) * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8), step(vRest.y, 0.022));
        // 옷 주름: 무릎, 허리, 어깨에 모이고, 다리 사이와 겨드랑이는 어둡다
        float bunch = 0.3 + exp(-pow((vRest.y - 0.52) / 0.1, 2.0)) + 0.9 * exp(-pow((vRest.y - 1.09) / 0.07, 2.0)) + 0.6 * exp(-pow((ax - 0.2) / 0.07, 2.0)) * step(1.1, vRest.y);
        float crease = sin(vRest.y * 78.0 + sin(vRest.x * 34.0 + vRest.z * 27.0) * 2.2) * sin(vRest.y * 21.0 + vRest.x * 40.0 - vRest.z * 33.0);
        float tight = smoothstep(0.02, 0.0, fwidth(vRest.y) * 0.8);
        diffuseColor.rgb *= 1.0 + vCloth * tight * 0.15 * bunch * crease;
        diffuseColor.rgb *= 1.0 - vCloth * (0.34 * exp(-pow((vRest.y - 0.86) / 0.1, 2.0)) * smoothstep(0.075, 0.0, ax) + 0.22 * exp(-pow(length(vec2(ax - 0.19, vRest.y - 1.3)) / 0.06, 2.0)));
        // 등번호
        vec2 nu = vec2(0.5 - vRest.x / 0.23, (vRest.y - 1.17) / 0.23);
        float on = step(0.15, vBack) * step(0.0, min(nu.x, nu.y)) * step(max(nu.x, nu.y), 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, on * texture2D(uNum, nu).a) * uLit;`)
      .replace("#include <opaque_fragment>", /* glsl */ `
        // 조명탑이 윤곽을 비추는 밝은 테두리
        float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.05) * rim * (0.35 + 0.65 * clamp(vRest.y, 0.0, 1.0));
        #include <opaque_fragment>`);
  };
  const hero = isHero ? heroMaterial(num.t, lit, pin) : null;
  const capMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const cap = new THREE.Mesh(capGeometry(!!opt.helmet, !!opt.mask), capMat);
  cap.matrixAutoUpdate = false;
  if (!hero) group.add(cap);
  let glove: THREE.Mesh | null = null;
  let ready = false;
  let near = true;
  let refine = () => {};
  let pending: Pose | null = null;
  const M = Object.fromEntries(BONES.map((b, i) => [b, bones[i].matrixWorld])) as Record<Bone, THREE.Matrix4>;

  function pose(p: Pose) {
    pending = p;
    if (!ready) return;
    const set = (b: Bone, a: THREE.Vector3, z: THREE.Vector3, ref: THREE.Vector3) =>
      M[b].copy(frame(a, z, ref, a.distanceTo(z) / LEN[b]).multiply(REST_INV[b]));
    const [pelvisY, chestY, headY, footRY, footLY] = p.yaw;
    const hip = vec(p.hip);
    const neck = vec(p.neck);
    const spine = neck.clone().sub(hip);
    // 허리는 살짝 뒤로 휘게 둬서 막대처럼 보이지 않게 한다
    const waist = hip.clone().addScaledVector(spine, 0.3).addScaledVector(heading(pelvisY), 0.012);
    set("pelvis", hip, waist, heading(pelvisY));
    set("chest", waist, neck, heading(chestY));
    const look = heading(headY);
    set("head", neck, neck.clone().addScaledVector(UP, 0.145).addScaledVector(spine.normalize(), 0.03).addScaledVector(look, 0.03).sub(neck).setLength(LEN.head).add(neck), look);
    // 멀리서도 표정과 모자가 읽히게 머리를 조금 키운다
    M.head.copy(frame(neck, neck.clone().addScaledVector(new V().setFromMatrixColumn(M.head, 1), 1), look).scale(hero ? HERO_BIG : BIG).multiply(REST_INV.head));
    cap.matrix.copy(M.head);

    for (const [J, s, hand, elbow, foot, knee, footY, heel] of [
      [R, "R", p.handR, p.elbowR, p.footR, p.kneeR, footRY, p.heel[0]],
      [L, "L", p.handL, p.elbowL, p.footL, p.kneeL, footLY, p.heel[1]],
    ] as const) {
      const sh = vec(J.shoulder).applyMatrix4(M.chest);
      const arm = bend(sh, vec(hand), vec(elbow), LEN[`upper${s}`], LEN[`fore${s}`]);
      const inner = arm.pole.clone().negate().addScaledVector(heading(chestY), 0.15);
      set(`upper${s}`, sh, arm.mid, inner);
      set(`fore${s}`, arm.mid, arm.end, inner);
      if (glove && s === "L") {
        const palm = heading(headY);
        const up = arm.end.clone().sub(arm.mid).normalize().addScaledVector(UP, opt.mask ? 2 : 0.4);
        glove.matrix.copy(frame(arm.end, arm.end.clone().add(up), palm));
      }
      const hj = vec(J.hip).applyMatrix4(M.pelvis);
      const leg = bend(hj, vec(foot), vec(knee), LEN[`thigh${s}`], LEN[`shin${s}`]);
      const shinRef = leg.pole.clone().addScaledVector(heading(footY), 0.4);
      set(`thigh${s}`, hj, leg.mid, leg.pole.clone().addScaledVector(heading(pelvisY), 0.4));
      set(`shin${s}`, leg.mid, leg.end, shinRef);
      const toe = heading(footY).multiplyScalar(0.165 * Math.cos(rad(heel))).setY(-0.04 - 0.165 * Math.sin(rad(heel)));
      set(`foot${s}`, leg.end, leg.end.clone().add(toe), UP.clone().addScaledVector(heading(footY), 0.3));
    }
  }

  meshes ??= Promise.all([load(bodyUrl), load(gloveUrl), loadHero()]).then(([body, glove, hero]) => ({ body, glove, hero, heroFar: coarse(hero.body, 0.03), mid: { body: coarse(body, 0.012), glove: coarse(glove, 0.012) }, far: { body: coarse(body, 0.03), glove: coarse(glove, 0.03) }, blob: coarse(body, 0.06) }));
  void meshes.then((all) => {
    const g = opt.far ? all.far : all;
    const add = (m: THREE.Material, body = opt.far ? all.blob : hero ? all.heroFar : all.far.body) => { // 땅에 눕는 그림자는 윤곽만 맞으면 된다
      const mesh = new THREE.SkinnedMesh(body, m);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      group.add(mesh);
      return mesh;
    };
    hero?.wear(all.hero);
    const body = hero ? add(hero.mat, all.hero.body) : add(cloth, g.body);
    if (!opt.far && !hero) {
      refine = () => void (body.geometry = near ? all.body : all.mid.body);
      refine();
    }
    LAMPS.slice(0, opt.far ? 1 : 3).forEach((l, i) => {
      const dark = new THREE.MeshBasicMaterial({
        color: oklch(0.17, 0.015, 140), transparent: true, opacity: 0.26, depthWrite: false,
        stencilWrite: true, stencilRef: i + 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
      });
      dark.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace("#include <project_vertex>", `
          transformed.xz -= vec2(${(l[0] / l[1]).toFixed(3)}, ${(l[2] / l[1]).toFixed(3)}) * transformed.y;
          transformed.y = 0.012;
          #include <project_vertex>`);
      };
      dark.customProgramCacheKey = () => `shadow${i}`;
      add(dark).renderOrder = -1;
    });
    if (opt.glove) {
      glove = new THREE.Mesh(g.glove, new THREE.MeshLambertMaterial({ color: oklch(0.48, 0.085, 52) }));
      glove.matrixAutoUpdate = false;
      glove.visible = lit.value === 1;
      if (opt.mask) glove.geometry = g.glove.clone().scale(1.2, 1.1, 1.3);
      group.add(glove);
    }
    ready = true;
    if (pending) pose(pending);
  });

  return {
    group,
    pose,
    /** 가까이서 보는 화면인가. 아니면 면을 줄여 그린다 */
    detail(on: boolean) {
      if (near === on) return;
      near = on;
      refine();
    },
    dress(k: Kit, bright = 1) {
      lit.value = bright;
      if (glove) glove.visible = bright === 1;
      const skin = k.skin ?? oklch(0.67, 0.065, 58);
      const color: Record<Slot, THREE.Color> = {
        skin, shirt: k.shirt, under: k.under, pants: k.pants, sock: k.under,
        shoe: oklch(0.27, 0.012, 255), hand: opt.helmet && !opt.mask ? k.glove ?? oklch(0.86, 0.01, 90) : skin,
      };
      SLOTS.forEach((s, i) => kit[i].copy(color[s]));
      trim.copy(k.trim);
      if (hero) {
        const own: Record<HeroSlot, THREE.Color> = {
          skin, arm: skin, shirt: k.shirt, pants: k.pants, sock: k.under, shoe: oklch(0.24, 0.012, 255), hand: color.hand, sole: oklch(0.8, 0.005, 90),
          belt: oklch(0.22, 0.012, 255), buckle: oklch(0.72, 0.008, 255), guard: k.accent ?? k.trim, helmet: k.cap,
        };
        HERO_SLOTS.forEach((s, i) => hero.kit[i].copy(own[s]));
        hero.trim.copy(k.trim);
        hero.accent.copy(k.accent ?? k.trim);
      }
      belt.copy(k.cap);
      if (k.stripe) pin.value.set(k.stripe.r, k.stripe.g, k.stripe.b, 1);
      else pin.value.w = 0;
      capMat.color.copy(k.cap).multiplyScalar(bright);
      num.draw(k.number);
      void document.fonts?.load("700 126px 'Barlow Condensed'").then(() => num.draw(k.number));
    },
  };
}

// 우투수 투구 동작. +z가 홈, 원점은 투수판. 시각 1에 공을 놓는 손은 sim/pitch.ts의 ARMS와 맞다 (x에서 0.45를 뺀 자리, z 1.56).
// 글러브를 올릴 때까지(0.2)와 던지고 고쳐 선 자세(1.65)는 모든 폼이 같아서, 폼을 바꿔도 몸이 튀지 않는다
const WINDUP: [number, Pose][] = [
  [0, {
    hip: [0, 0.93, 0], neck: [0, 1.465, 0.02], yaw: [0, 0, 0, -14, 14], heel: [0, 0],
    handR: [-0.03, 1.2, 0.26], handL: [0.045, 1.19, 0.25], elbowR: [-0.45, 1.05, -0.05], elbowL: [0.45, 1.05, -0.05],
    footR: [-0.12, 0.085, 0], footL: [0.13, 0.085, 0.02], kneeR: [-0.15, 0.5, 0.3], kneeL: [0.15, 0.5, 0.3],
  }],
  [0.2, {
    hip: [0.02, 0.93, -0.04], neck: [0.01, 1.465, -0.03], yaw: [-25, -20, 0, -70, 0], heel: [0, 12],
    handR: [-0.06, 1.3, 0.24], handL: [0.01, 1.29, 0.24], elbowR: [-0.45, 1.1, -0.1], elbowL: [0.42, 1.1, 0.05],
    footR: [-0.06, 0.085, 0], footL: [0.14, 0.1, -0.12], kneeR: [-0.3, 0.5, 0.2], kneeL: [0.1, 0.5, 0.3],
  }],
  [0.46, {
    hip: [0, 0.94, 0.0], neck: [0.02, 1.47, -0.05], yaw: [-98, -100, -25, -90, -85], heel: [0, 18],
    handR: [-0.24, 1.24, 0.0], handL: [-0.23, 1.23, 0.07], elbowR: [-0.1, 0.95, -0.5], elbowL: [-0.1, 0.95, 0.5],
    footR: [0, 0.085, 0], footL: [-0.13, 0.62, 0.14], kneeR: [-0.4, 0.5, -0.05], kneeL: [-0.5, 1.15, 0.15],
  }],
  [0.7, {
    hip: [-0.02, 0.82, 0.5], neck: [0.03, 1.33, 0.38], yaw: [-75, -98, -8, -90, -30], heel: [8, 0],
    handR: [-0.02, 1.08, -0.18], handL: [-0.08, 1.3, 0.98], elbowR: [0.15, 1.35, -0.1], elbowL: [-0.4, 1.4, 0.7],
    footR: [0, 0.095, 0.02], footL: [0.02, 0.2, 1.1], kneeR: [-0.4, 0.4, 0.4], kneeL: [-0.2, 0.8, 1.0],
  }],
  [0.87, {
    hip: [-0.02, 0.8, 0.84], neck: [-0.02, 1.33, 0.86], yaw: [-20, -62, 0, -60, 0], heel: [40, 0],
    handR: [-0.2, 1.7, 0.42], handL: [0.1, 1.24, 1.3], elbowR: [-0.45, 1.35, 0.25], elbowL: [0.4, 1.2, 1.2],
    footR: [0, 0.18, 0.1], footL: [0.05, 0.085, 1.34], kneeR: [-0.2, 0.4, 0.6], kneeL: [0.05, 0.6, 1.7],
  }],
  [1, {
    hip: [0, 0.85, 1.0], neck: [-0.1, 1.37, 1.24], yaw: [8, 14, 0, -40, 0], heel: [62, 0],
    handR: [-0.45, 1.7, 1.56], handL: [0.16, 1.12, 1.32], elbowR: [-0.7, 1.45, 1.2], elbowL: [0.5, 1.0, 1.0],
    footR: [-0.05, 0.27, 0.24], footL: [0.05, 0.085, 1.34], kneeR: [-0.1, 0.4, 0.9], kneeL: [0.05, 0.6, 1.8],
  }],
  [1.17, {
    hip: [0.02, 0.86, 1.08], neck: [0.05, 1.22, 1.48], yaw: [35, 52, 8, -25, 4], heel: [70, 0],
    handR: [0.24, 0.88, 1.78], handL: [0.34, 1.02, 1.2], elbowR: [-0.2, 0.85, 1.9], elbowL: [0.6, 1.0, 1.0],
    footR: [-0.16, 0.42, 0.55], footL: [0.05, 0.085, 1.34], kneeR: [-0.2, 0.4, 1.2], kneeL: [0.05, 0.6, 1.8],
  }],
  [1.65, {
    hip: [-0.05, 0.86, 1.26], neck: [-0.05, 1.36, 1.42], yaw: [4, 4, 0, -10, 10], heel: [0, 0],
    handR: [-0.16, 1.0, 1.72], handL: [0.08, 1.05, 1.72], elbowR: [-0.5, 1.0, 1.3], elbowL: [0.4, 1.0, 1.3],
    footR: [-0.28, 0.085, 1.28], footL: [0.12, 0.085, 1.34], kneeR: [-0.3, 0.5, 1.8], kneeL: [0.15, 0.5, 1.8],
  }],
];
/** 사이드암: 몸통은 세운 채 팔을 어깨 높이로 옆으로 휘두른다 */
const SIDE: [number, Pose][] = [
  ...WINDUP.slice(0, 3),
  [0.7, { ...WINDUP[3][1],
    hip: [-0.02, 0.79, 0.5], neck: [-0.03, 1.29, 0.4], yaw: [-78, -104, -8, -90, -30],
    handR: [-0.06, 0.98, -0.16], elbowR: [0.15, 1.2, -0.15], handL: [-0.12, 1.2, 0.98],
  }],
  [0.87, { ...WINDUP[4][1],
    hip: [-0.02, 0.77, 0.84], neck: [-0.05, 1.28, 0.9], yaw: [-20, -66, 0, -60, 0],
    handR: [-0.56, 1.13, 0.45], elbowR: [-0.5, 1.2, 0.2], handL: [0.12, 1.14, 1.3],
  }],
  [1, { ...WINDUP[5][1],
    hip: [0.02, 0.82, 1.0], neck: [-0.05, 1.31, 1.22], yaw: [10, 22, 0, -40, 0],
    handR: [-0.75, 1.12, 1.56], elbowR: [-0.8, 1.2, 1.2],
  }],
  [1.17, { ...WINDUP[6][1],
    hip: [0.03, 0.84, 1.08], neck: [0.06, 1.23, 1.42], yaw: [38, 62, 8, -25, 4],
    handR: [0.3, 1.02, 1.74], elbowR: [-0.1, 1.05, 2.0],
  }],
  WINDUP[7],
];
/** 언더핸드: 허리를 깊이 숙이고 팔을 무릎 아래로 내렸다가 앞으로 떠올린다 */
const UNDER: [number, Pose][] = [
  ...WINDUP.slice(0, 2),
  [0.46, { ...WINDUP[2][1], hip: [0.02, 0.92, 0], neck: [-0.08, 1.44, -0.02] }],
  [0.7, { ...WINDUP[3][1],
    hip: [0.05, 0.74, 0.5], neck: [-0.27, 1.13, 0.52], yaw: [-78, -88, -10, -90, -30],
    handR: [-0.2, 0.66, -0.02], elbowR: [-0.1, 0.9, -0.2], handL: [-0.36, 0.98, 1.0], elbowL: [-0.5, 0.95, 0.8],
  }],
  [0.87, { ...WINDUP[4][1],
    hip: [0.06, 0.69, 0.86], neck: [-0.29, 1.02, 1.0], yaw: [-24, -52, 0, -60, 0],
    handR: [-0.56, 0.42, 0.72], elbowR: [-0.6, 0.7, 0.6], handL: [0.06, 0.92, 1.34], elbowL: [0.35, 0.8, 1.2],
  }],
  [1, { ...WINDUP[5][1],
    hip: [0.06, 0.72, 1.0], neck: [-0.27, 1.02, 1.26], yaw: [8, 8, 0, -40, 0],
    handR: [-0.61, 0.44, 1.56], elbowR: [-0.75, 0.6, 1.2], handL: [0.14, 0.86, 1.4], elbowL: [0.4, 0.75, 1.1],
  }],
  [1.17, { ...WINDUP[6][1],
    hip: [0.05, 0.78, 1.08], neck: [-0.1, 1.12, 1.44], yaw: [30, 40, 6, -25, 4],
    handR: [-0.08, 1.12, 1.92], elbowR: [-0.45, 0.8, 1.8], handL: [0.32, 0.95, 1.3],
  }],
  WINDUP[7],
];
const FORMS: Record<Arm, [number, Pose][]> = { over: WINDUP, side: SIDE, under: UNDER };
const KEYS = Object.keys(WINDUP[0][1]) as (keyof Pose)[];

/** 단조 3차 보간: 동작은 부드럽고, 디딘 발은 미끄러지지 않는다 */
function ease(arm: Arm, k: number, v: number): number {
  const flat = FLAT[arm]; // 폼마다 시각은 같고 자세만 다르다
  const n = WINDUP.length;
  let i = 0;
  while (i < n - 2 && k > WINDUP[i + 1][0]) i++;
  const T = (j: number) => WINDUP[j][0];
  const Y = (j: number) => flat[j][v];
  const slope = (j: number) => (Y(j + 1) - Y(j)) / (T(j + 1) - T(j));
  const tan = (j: number) => {
    if (j === 0 || j === n - 1) return 0;
    const a = slope(j - 1);
    const b = slope(j);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = T(i + 1) - T(i);
  const s = (k - T(i)) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * Y(i) + (s3 - 2 * s2 + s) * h * tan(i) + (3 * s2 - 2 * s3) * Y(i + 1) + (s3 - s2) * h * tan(i + 1);
}
const FLAT = Object.fromEntries(Object.entries(FORMS).map(([arm, form]) => [arm, form.map(([, p]) => KEYS.flatMap((k) => p[k] as number[]))])) as Record<Arm, number[][]>;

export function windupPose(t: number, x: number, z: number, arm: Arm = "over"): Pose {
  const c = Math.min(Math.max(t, 0), WINDUP[WINDUP.length - 1][0]);
  let v = 0;
  const out: Record<string, number[]> = {};
  for (const k of KEYS) {
    const n = WINDUP[0][1][k].length;
    const point = n === 3;
    out[k] = Array.from({ length: n }, (_, i) => ease(arm, c, v++) + (point ? [x, 0, z][i] : 0));
  }
  return out as unknown as Pose;
}

export const BATTER: Pose = {
  hip: [-1.0, 0.87, 0.05], neck: [-0.92, 1.39, 0.05], yaw: [98, 106, 168, 88, 112], heel: [0, 6],
  handR: [-0.74, 1.4, 0.3], handL: [-0.73, 1.33, 0.28], elbowR: [-0.8, 1.0, 0.7], elbowL: [-0.5, 1.0, -0.1],
  footR: [-1.0, 0.085, 0.4], footL: [-0.98, 0.09, -0.36], kneeR: [-0.5, 0.5, 0.3], kneeL: [-0.5, 0.5, -0.25],
};
export const BATTER_HANDS = { at: [-0.725, 1.27, 0.27] as P3, dir: [-0.22, 0.88, 0.42] as P3 };

/** 미트를 (x, y)에 대고 앉은 포수 */
export const catcherPose = (x: number, y: number): Pose => ({
  hip: [0.02, 0.4, 1.68], neck: [0.02 + x * 0.15, 0.9, 1.45], yaw: [180, 180 + x * 25, 180, 150, 210], heel: [30, 30],
  handL: [x, y - 0.12, 1.0], elbowL: [-0.6, 0.5, 1.2], handR: [0.2, 0.62, 1.36], elbowR: [0.6, 0.6, 1.5],
  footR: [0.27, 0.14, 1.5], footL: [-0.25, 0.14, 1.5], kneeR: [0.7, 0.75, 0.9], kneeL: [-0.7, 0.75, 0.9],
});

// ---- 가만히 있을 때의 움직임. 발은 땅에 붙인 채 몸만 산다 ----
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** 0~1 사이의 자리를 옮겨 다니며 머문다. 사람의 시선과 버릇은 일정하게 흔들리지 않는다 */
function wander(t: number, every: number, seed: number) {
  const n = Math.floor(t / every);
  const a = hash(n + seed);
  return a + (hash(n + 1 + seed) - a) * smooth((t - n * every - every + 0.4) / 0.4);
}
/** every초마다 한 번, len초 동안 0→1→0 */
function tic(t: number, every: number, len: number, shift: number) {
  const u = ((t + shift) % every) / len;
  return u < 1 ? Math.sin(Math.PI * u) ** 2 : 0;
}
const plus = (p: P3, x: number, y: number, z: number): P3 => [p[0] + x, p[1] + y, p[2] + z];
/** 숨쉬기와 무게 옮기기. side는 몸을 싣는 방향, k는 세기 */
export function breathe(p: Pose, t: number, k: number, side: [number, number], turn: number): Pose {
  const s = (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 2.1 + 1)) * 0.05 * k;
  const b = Math.sin(t * 2.4) * 0.011 * k;
  const [x, z] = [side[0] * s, side[1] * s];
  const y = p.yaw;
  return {
    ...p,
    hip: plus(p.hip, x, -Math.abs(s) * 0.45, z), neck: plus(p.neck, x * 1.25, b, z * 1.25),
    handR: plus(p.handR, x * 1.2, b * 1.6, z * 1.2), handL: plus(p.handL, x * 1.2, b * 1.6, z * 1.2),
    yaw: [y[0] + s * 90, y[1] + s * 160, y[2] + turn * k, y[3], y[4]],
  };
}

/** 투수: 사인을 보고 고개를 젓고, 글러브 속에서 공을 고쳐 쥔다. 던지기 시작하면(0 < wind) 버릇이 사라진다 */
export function pitcherPose(wind: number, x: number, z: number, t: number, arm: Arm = "over"): Pose {
  const k = 1 - smooth(wind / 0.12) + smooth((wind - 1.5) / 0.15);
  const p = windupPose(wind, x, z, arm);
  if (k <= 0) return p;
  const shakeOff = tic(t, 7.3, 0.9, 3) * Math.sin(t * 13) * 24;
  const q = breathe(p, t, k, [1, 0.15], (wander(t, 1.9, 3) - 0.5) * 60 + shakeOff);
  const grip = tic(t, 3.1, 1.3, 0) * k;
  q.handR = plus(q.handR, -0.14 * grip, (0.02 + 0.03 * Math.sin(t * 11)) * grip, 0.03 * grip);
  q.handL = plus(q.handL, 0.08 * grip, -0.09 * grip, 0.03 * grip);
  return q;
}

/** 타자: 배트를 돌리며 앞뒤로 무게를 옮기고 앞발로 박자를 센다. 배트가 놓일 자리도 함께 준다 */
export function batterIdle(t: number): { pose: Pose; at: P3; dir: P3 } {
  const w = 0.35 + 0.65 * wander(t, 1.9, 8);
  const a = t * 4.1;
  const p = breathe(BATTER, t * 1.35, 1.3, [0.1, 1], (wander(t, 2.9, 5) - 0.5) * 20);
  const [hx, hy, hz] = [Math.cos(a) * 0.035 * w, Math.sin(a) * 0.05 * w - 0.01, Math.sin(a * 0.5) * 0.05 * w];
  const tap = tic(t, 2.2, 0.5, 1);
  const pose: Pose = {
    ...p, handR: plus(p.handR, hx, hy, hz), handL: plus(p.handL, hx, hy, hz),
    footL: plus(p.footL, 0, 0.11 * tap, -0.05 * tap), heel: [0, 6 + 24 * tap],
  };
  const d = pose.handR.map((v, i) => v - BATTER.handR[i]);
  const [dx, dy, dz] = BATTER_HANDS.dir;
  return { pose, at: plus(BATTER_HANDS.at, d[0], d[1], d[2]), dir: [dx + Math.sin(a) * 0.36 * w, dy, dz + Math.cos(a) * 0.38 * w] };
}

/** 포수: 앉은 채 몸을 고르고, 미트를 대 주고, 오른손으로 사인을 낸다 */
export function catcherIdle(x: number, y: number, t: number): Pose {
  const p = breathe(catcherPose(x, y), t * 1.1 + 2, 0.9, [1, 0], (wander(t, 2.7, 11) - 0.5) * 36);
  const sign = tic(t, 4.9, 1.6, 2);
  const pat = tic(t, 5.3, 0.5, 0);
  p.handL = plus(catcherPose(x, y).handL, Math.sin(t * 1.7) * 0.014, Math.sin(t * 2.3) * 0.016 - 0.07 * pat, 0.06 * pat);
  p.handR = plus(p.handR, -0.12 * sign, (-0.14 + 0.03 * Math.sin(t * 14)) * sign, -0.05 * sign);
  return p;
}

/** 타자의 스윙. [시점, 골반·가슴·머리 방향, 손, 배트 방향]. 시점 0에 배트 중심이 공 앞에 온다 */
const SWING: [number, [number, number, number], P3, P3, P3, P3][] = [
  [-0.55, [118, 108, 160], [-0.74, 1.3, 0.24], [-0.1, 0.75, 0.65], [-0.97, 0.85, 0.0], [-0.93, 1.38, 0.06]],
  [0, [165, 150, 125], [-0.6, 0, -0.08], [0.98, -0.12, -0.1], [-0.97, 0.84, -0.08], [-0.95, 1.36, 0.04]],
  [0.7, [182, 190, 130], [-0.7, 1.12, -0.5], [0.05, 0.12, -1], [-0.97, 0.85, -0.1], [-0.98, 1.37, 0.06]],
  [1.6, [190, 215, 150], [-1.12, 1.4, -0.3], [-0.8, 0.35, 0.45], [-0.97, 0.87, -0.1], [-1.0, 1.4, 0.06]],
];
export function batterSwing(u: number, height: number, t: number): { pose: Pose; at: P3; dir: P3 } {
  const idle = batterIdle(t);
  const y = idle.pose.yaw;
  const keys: typeof SWING = [[-1, [y[0], y[1], y[2]], idle.pose.handR, idle.dir, idle.pose.hip, idle.pose.neck], ...SWING];
  const c = Math.min(Math.max(u, -1), 1.6);
  let i = 0;
  while (i < keys.length - 2 && c > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const k = (c - a[0]) / (b[0] - a[0]);
  const mix = (p: P3, q: P3) => p.map((v, n) => v + (q[n] - v) * k) as P3;
  const hands = (p: P3): P3 => (p[1] ? p : [p[0], height + 0.08, p[2]]); // 맞는 순간의 손 높이는 공에 맞춘다
  const [yaw, hand, dir] = [mix(a[1], b[1]), mix(hands(a[2]), hands(b[2])), mix(a[3], b[3])];
  const turn = Math.min(1, Math.max(0, c + 1)); // 뒷발은 끌리며 돌아간다
  return {
    at: plus(hand, -dir[0] * 0.13, -dir[1] * 0.13, -dir[2] * 0.13), dir,
    pose: {
      ...BATTER, hip: mix(a[4], b[4]), neck: mix(a[5], b[5]),
      handR: hand, handL: plus(hand, -dir[0] * 0.08, -dir[1] * 0.08, -dir[2] * 0.08),
      elbowR: [-0.8 - 0.2 * turn, 1.0, 0.7 - 0.8 * turn], elbowL: [-0.5, 1.0, -0.1 - 0.5 * turn],
      yaw: [yaw[0], yaw[1], yaw[2], 88 + 60 * turn, 112 + 30 * turn], heel: [50 * turn, 6],
      footR: [-1.0, 0.085 + 0.1 * turn, 0.36], kneeR: [-0.5, 0.5, 0.3 - 0.5 * turn],
    },
  };
}

/** 자세를 통째로 옮기고 돌린다. deg는 바라볼 방향(0 = +z) */
export function place(p: Pose, x: number, z: number, deg: number): Pose {
  const [s, c] = [Math.sin(rad(deg)), Math.cos(rad(deg))];
  const out = { heel: p.heel, yaw: p.yaw.map((y) => y + deg) } as unknown as Record<string, number[]>;
  for (const k of KEYS) if (p[k].length === 3) out[k] = [c * p[k][0] + s * p[k][2]! + x, p[k][1], c * p[k][2]! - s * p[k][0] + z];
  return out as unknown as Pose;
}
export const mixPose = (a: Pose, b: Pose, k: number) =>
  k <= 0 ? a : k >= 1 ? b : Object.fromEntries(KEYS.map((n) => [n, a[n].map((v, i) => v + (b[n][i]! - v) * k)])) as unknown as Pose;

type Swinger = ReturnType<typeof batterIdle>;
/** 타자의 두 자세 사이. 배트도 함께 옮긴다 */
export function mixBatter(a: Swinger, b: Swinger, k: number): Swinger {
  const mix = (p: P3, q: P3) => p.map((v, i) => v + (q[i] - v) * k) as P3;
  return { pose: mixPose(a.pose, b.pose, k), at: mix(a.at, b.at), dir: mix(a.dir, b.dir) };
}
/** 메인 화면의 타자: 배트를 흔들며 기다리다 휘두르고, 자세를 고쳐 잡기를 되풀이한다 */
export function batterLoop(s: number, t: number): Swinger {
  const c = s % 7;
  if (c > 3.9) return batterIdle(t);
  const swing = batterSwing(c < 1.42 ? -1 + Math.max(0, c - 0.5) * 2.4 : 1.2 + (c - 1.42) * 0.12, 0.9, t);
  return mixBatter(swing, batterIdle(t), smooth((c - 2.8) / 1.1));
}

/** 다음 타자가 대기석 쪽에서 타석까지 걸어 들어와 자세를 잡는다. s: 흐른 시간 (s). 다 들어왔으면 null */
const [WALK, SETTLE] = [1.6, 0.6];
export const ENTER_MS = (WALK + SETTLE) * 1000;
export function batterEnter(s: number, t: number): Swinger | null {
  if (s >= WALK + SETTLE) return null;
  const [x0, z0, x1, z1] = [-2.75, 2.4, -1, 0.02];
  const u = Math.min(1, s / WALK);
  const d = u * (1.25 - 0.25 * u); // 타석에 다다르며 느려진다
  const [x, z] = [x0 + (x1 - x0) * d, z0 + (z1 - z0) * d];
  const deg = (Math.atan2(x1 - x0, z1 - z0) * 180) / Math.PI;
  const step = mixPose(STAND, running(Math.hypot(x1 - x0, z1 - z0) * d * 4.4), 0.7 * smooth((1 - u) / 0.15));
  // 배트는 오른손에 늘어뜨려 든다
  const hand: P3 = [-0.29, 0.86, 0.12 + 0.06 * Math.sin(s * 7)];
  const hang: P3 = [-0.12, -0.7, 0.7];
  const walk = place({ ...step, handR: hand }, x, z, deg);
  const [sin, cos] = [Math.sin(rad(deg)), Math.cos(rad(deg))];
  const dir: P3 = [cos * hang[0] + sin * hang[2], hang[1], cos * hang[2] - sin * hang[0]];
  const k = smooth((s - WALK + 0.3) / (SETTLE + 0.3));
  return mixBatter({ pose: walk, at: plus(walk.handR, -dir[0] * 0.13, -dir[1] * 0.13, -dir[2] * 0.13), dir }, batterIdle(t), k);
}

/** 무릎을 굽히고 공을 기다리는 수비수 */
const READY: Pose = {
  hip: [0, 0.76, -0.12], neck: [0, 1.2, 0.17], yaw: [0, 0, 0, -16, 16], heel: [6, 6],
  handR: [-0.2, 0.74, 0.42], handL: [0.2, 0.74, 0.44], elbowR: [-0.45, 0.85, 0.1], elbowL: [0.45, 0.85, 0.1],
  footR: [-0.31, 0.09, 0], footL: [0.31, 0.09, 0], kneeR: [-0.36, 0.5, 0.5], kneeL: [0.36, 0.5, 0.5],
};
export const STAND: Pose = {
  hip: [0, 0.92, 0], neck: [0, 1.45, 0.02], yaw: [0, 0, 0, -14, 14], heel: [0, 0],
  handR: [-0.27, 0.86, 0.1], handL: [0.27, 0.9, 0.16], elbowR: [-0.36, 1.1, -0.15], elbowL: [0.36, 1.1, -0.15],
  footR: [-0.15, 0.085, 0], footL: [0.15, 0.085, 0.02], kneeR: [-0.17, 0.5, 0.3], kneeL: [0.17, 0.5, 0.3],
};
/** 대결 전후에 카메라를 보고 선 두 사람. 투수는 글러브를 앞에 모으고, 타자는 배트를 어깨에 걸친다 */
export const facePitcher = (t: number): Pose => place(breathe({ ...HOLD, footR: [-0.2, 0.085, 0], footL: [0.2, 0.085, 0.04] }, t, 1, [1, 0], 0), -0.44, 0, 16);
export function faceBatter(t: number): Swinger {
  const deg = -16;
  const p = place(breathe({ ...STAND, handR: [-0.3, 1.24, 0.24], elbowR: [-0.42, 1.0, 0.02], footR: [-0.2, 0.085, 0], footL: [0.2, 0.085, 0.04] }, t * 1.1 + 2, 1, [1, 0], 0), 0.44, 0, deg);
  const [sin, cos] = [Math.sin(rad(deg)), Math.cos(rad(deg))];
  const lean: P3 = [-0.12, 0.72, -0.68];
  const dir: P3 = [cos * lean[0] + sin * lean[2], lean[1], cos * lean[2] - sin * lean[0]];
  return { pose: p, at: plus(p.handR, -dir[0] * 0.13, -dir[1] * 0.13, -dir[2] * 0.13), dir };
}

/** 달리기. a는 걸음의 위상 */
export function running(a: number): Pose {
  const s = Math.sin(a);
  const up = (v: number) => 0.09 + 0.36 * Math.max(0, v);
  return {
    hip: [0, 0.88 + 0.03 * Math.cos(a * 2), 0], neck: [0, 1.39 + 0.03 * Math.cos(a * 2), 0.17], yaw: [-12 * s, 16 * s, 0, 0, 0],
    heel: [Math.max(0, -s) * 50, Math.max(0, s) * 50],
    handR: [-0.2, 1.08 - 0.1 * s, 0.1 - 0.32 * s], handL: [0.2, 1.08 + 0.1 * s, 0.1 + 0.32 * s],
    elbowR: [-0.34, 1.05, -0.3 - 0.2 * s], elbowL: [0.34, 1.05, -0.3 + 0.2 * s],
    footR: [-0.09, up(Math.cos(a)), 0.46 * s], footL: [0.09, up(-Math.cos(a)), -0.46 * s],
    kneeR: [-0.1, 0.6, 0.9], kneeL: [0.1, 0.6, 0.9],
  };
}
/** 서 있다가 crouch만큼 자세를 낮춘 모습. 주자가 쓴다 */
export const readyPose = (crouch: number, t: number) => breathe(mixPose(STAND, READY, crouch), t, 1, [1, 0], 0);
/** 앞쪽 h 높이로 오는 공에 글러브를 댄다 */
function reaching(h: number): Pose {
  const low = Math.min(1, Math.max(0, (1 - h) / 0.8));
  return {
    hip: [0, 0.92 - 0.36 * low, -0.16 * low], neck: [0, 1.45 - 0.47 * low, 0.05 + 0.24 * low], yaw: [0, 0, 0, -16, 16], heel: [10 * low, 0],
    handL: [0.08, h, 0.45], handR: [-0.08, h + 0.06, 0.38], elbowL: [0.5, h, 0.1], elbowR: [-0.45, h, 0.1],
    footR: [-0.17 - 0.18 * low, 0.09, -0.12 * low], footL: [0.17 + 0.16 * low, 0.09, 0.08], kneeR: [-0.38, 0.5, 0.5], kneeL: [0.38, 0.5, 0.5],
  };
}
/** 공을 잡은 뒤 가슴 앞에 쥔다 */
const HOLD: Pose = { ...STAND, handL: [0.1, 1.2, 0.3], handR: [-0.05, 1.18, 0.32], elbowL: [0.4, 1.0, 0.05], elbowR: [-0.4, 1.0, 0.05] };

/**
 * 수비수. crouch: 자세를 낮춘 정도, run: 뛰는 정도, step: 걸음의 위상, reach: 글러브를 댄 정도, h: 공 높이, kept: 잡고 나서 흐른 시간 (s)
 */
export function fielderPose(f: { crouch: number; run: number; step: number; reach: number; h: number; kept: number }, t: number): Pose {
  const idle = breathe(mixPose(STAND, READY, smooth(f.crouch)), t, 1 - f.run, [1, 0], (wander(t, 2.3, 4) - 0.5) * 30 * (1 - f.crouch));
  const p = mixPose(mixPose(idle, running(f.step), smooth(f.run)), reaching(f.h), smooth(f.reach));
  return mixPose(p, HOLD, smooth(f.kept / 0.5));
}
