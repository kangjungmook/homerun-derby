import * as THREE from "three";
import { BATS, type BatKind } from "../config";
import { oklch } from "./color";

type Lch = [number, number, number];
type Look = {
  /** [노브에서의 거리, 반지름] m. 손잡이 위쪽부터 배트 끝까지 */
  barrel: number[][];
  /** 끝을 파냈는가. 금속은 마개로 막는다 */
  cup: boolean;
  body: Lch;
  grain: Lch;
  /** 손잡이 쪽을 다르게 칠한 색 */
  handle: Lch;
  tape: Lch;
  mark: Lch;
};
const STANDARD = [[0.42, 0.0163], [0.52, 0.0232], [0.62, 0.0298], [0.72, 0.0328], [0.8, 0.0331], [0.836, 0.0318]];
/** 손에 쥐었을 때와 고르는 화면에서 한눈에 다르게 보이도록 배트마다 색을 달리한다 */
const LOOK: Record<BatKind, Look> = {
  standard: { barrel: STANDARD, cup: true, body: [0.72, 0.1, 70], grain: [0.5, 0.09, 55], handle: [0.72, 0.1, 70], tape: [0.24, 0.012, 60], mark: [0.24, 0.03, 45] },
  light: { barrel: [[0.42, 0.0158], [0.52, 0.0215], [0.62, 0.0272], [0.72, 0.0302], [0.8, 0.0306], [0.832, 0.0292]], cup: true, body: [0.87, 0.045, 85], grain: [0.68, 0.065, 70], handle: [0.42, 0.09, 255], tape: [0.93, 0.008, 90], mark: [0.38, 0.1, 257] },
  heavy: { barrel: [[0.42, 0.0172], [0.52, 0.0252], [0.62, 0.0318], [0.72, 0.0338], [0.82, 0.0339], [0.856, 0.0325]], cup: true, body: [0.27, 0.025, 40], grain: [0.19, 0.02, 40], handle: [0.68, 0.1, 65], tape: [0.24, 0.012, 60], mark: [0.82, 0.11, 85] },
  torpedo: { barrel: [[0.42, 0.0192], [0.5, 0.0272], [0.58, 0.0326], [0.65, 0.0338], [0.72, 0.0318], [0.79, 0.0264], [0.834, 0.0222]], cup: false, body: [0.42, 0.13, 28], grain: [0.3, 0.1, 25], handle: [0.72, 0.1, 70], tape: [0.24, 0.012, 60], mark: [0.94, 0.012, 90] },
  metal: { barrel: STANDARD, cup: false, body: [0.86, 0.008, 250], grain: [0.7, 0.01, 250], handle: [0.3, 0.02, 260], tape: [0.24, 0.012, 60], mark: [0.66, 0.19, 42] },
};
const TAPE = [0.032, 0.29]; // m, 테이프를 감은 구간

function shape({ barrel, cup }: Look) {
  const v = (h: number, r: number) => new THREE.Vector2(r, h);
  const neck = [[0.038, 0.0134], [0.08, 0.0126], [0.16, 0.0125], [0.24, 0.0127], [0.32, 0.0134]];
  const body = new THREE.SplineCurve([...neck, ...barrel].map(([h, r]) => v(h, r))).getPoints(72);
  const [h, r] = barrel[barrel.length - 1];
  const round = [20, 45, 70].map((d) => (d * Math.PI) / 180).map((a) => v(h + 0.017 * Math.sin(a), r - 0.009 * (1 - Math.cos(a))));
  const end = cup
    ? [v(h + 0.017, r - 0.013), v(h + 0.013, r - 0.0165), v(h + 0.002, r - 0.02), v(h - 0.004, 0)]
    : [v(h + 0.0185, r - 0.013), v(h + 0.0205, r - 0.02), v(h + 0.021, 0)];
  const knob = [[0, 0], [0, 0.021], [0.003, 0.0248], [0.009, 0.0262], [0.015, 0.0255], [0.021, 0.0218], [0.028, 0.0165]].map(([y, x]) => v(y, x));
  const pts = [...knob, ...body, ...round, ...end];
  const g = new THREE.LatheGeometry(pts, 40);
  const long = h + 0.021;
  const [pos, uv] = [g.getAttribute("position"), g.getAttribute("uv")];
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / long); // 무늬가 길이대로 고르게 놓이게 한다
  return { g, long };
}

/** 나뭇결, 테이프, 색띠, 상표. 가로가 둘레, 세로가 길이다 */
function paint(kind: BatKind, long: number) {
  const L = LOOK[kind];
  const [W, H] = [256, 1024];
  const c = document.createElement("canvas");
  [c.width, c.height] = [W, H];
  const g = c.getContext("2d")!;
  const css = ([l, ch, h]: Lch, a = 1) => `#${oklch(l, ch, h).getHexString()}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
  const y = (m: number) => H * (1 - m / long);
  const band = (from: number, to: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(0, y(to), W, y(from) - y(to));
  };
  const metal = kind === "metal";
  band(0, long, css(L.body));
  // 난수 대신 황금비로 흩뿌려 언제나 같은 무늬가 나온다
  const at = (i: number) => (i * 0.618034) % 1;
  for (let i = 0; i < (metal ? 160 : 90); i++) {
    const x0 = at(i) * W;
    const sway = metal ? 0 : 5 + at(i + 7) * 7;
    g.strokeStyle = css(L.grain, metal ? 0.12 : 0.1 + at(i + 3) * 0.32);
    g.lineWidth = metal ? 1 : 0.6 + at(i + 5) * 1.8;
    for (const wrap of [-W, 0, W]) {
      g.beginPath();
      for (let k = 0; k <= 32; k++) g.lineTo(x0 + wrap + Math.sin(k * 0.22 + x0 * 0.05) * sway, (k / 32) * H);
      g.stroke();
    }
  }
  // 넓은 결이 산처럼 겹치는 판목 무늬
  if (!metal) for (let i = 0; i < 9; i++) {
    g.strokeStyle = css(L.grain, 0.3);
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(W * 0.02, y(0.62), 6 + i * 5, 60 + i * 34, 0, 0, Math.PI * 2);
    g.stroke();
  }
  const dip = metal ? 0.44 : 0.4;
  if (L.handle !== L.body && L.handle.join() !== L.body.join()) {
    g.globalAlpha = metal ? 1 : 0.88;
    band(0, dip, css(L.handle));
    g.globalAlpha = 1;
    band(dip, dip + 0.004, css(L.mark));
  }
  band(dip + 0.012, dip + 0.015, css(L.mark));
  // 손잡이 테이프: 비스듬히 겹쳐 감는다
  band(TAPE[0], TAPE[1], css(L.tape));
  g.save();
  g.beginPath();
  g.rect(0, y(TAPE[1]), W, y(TAPE[0]) - y(TAPE[1]));
  g.clip();
  const turn = 24; // px
  for (let k = 0; k < H / turn + 2; k++) for (const [d, color, w] of [[0, "#00000088", 3.5], [3, "#ffffff2c", 2]] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(0, k * turn + d);
    g.lineTo(W, (k - 1) * turn + d);
    g.stroke();
  }
  g.restore();
  band(TAPE[1], TAPE[1] + 0.005, css(L.mark));
  if (metal) {
    band(0.5, 0.515, css(L.mark));
    band(0.79, long, css(L.handle));
    band(0.782, 0.79, css(L.mark));
  }
  // 상표는 앞뒤에 하나씩. 배트를 세웠을 때 아래에서 위로 읽힌다
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const x of [W * 0.25, W * 0.75]) {
    g.save();
    g.translate(x, y(kind === "torpedo" ? 0.64 : 0.68));
    g.rotate(-Math.PI / 2);
    g.fillStyle = g.strokeStyle = css(L.mark);
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, 0, 92, 31, 0, 0, Math.PI * 2);
    g.stroke();
    g.font = `800 38px "Barlow Condensed", sans-serif`;
    g.fillText("DERBY", 0, 2);
    g.font = `700 17px "Barlow Condensed", sans-serif`;
    g.fillText(`${BATS[kind].grams}G`, -122, 1);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** 배트에 비칠 밤 경기장: 어두운 하늘과 흙, 양쪽 조명탑 */
function stadiumGlow(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  const flat = (c: THREE.Color, k = 1) => new THREE.MeshBasicMaterial({ color: c.multiplyScalar(k), side: THREE.DoubleSide });
  const box = (m: THREE.Material, w: number, h: number, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    o.position.set(x, y, z);
    o.lookAt(0, 0, 0);
    s.add(o);
  };
  s.background = oklch(0.42, 0.03, 260);
  box(flat(oklch(0.5, 0.06, 50)), 60, 60, 0, -8, 0.01);
  const lamp = flat(oklch(0.98, 0.012, 90), 9);
  box(lamp, 4, 9, -11, 6, 7);
  box(lamp, 3, 9, 12, 5, 3);
  box(lamp, 8, 2, 0, 12, -6);
  const pm = new THREE.PMREMGenerator(renderer);
  const map = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return map;
}

export function createBats(renderer: THREE.WebGLRenderer) {
  let glow = stadiumGlow(renderer);
  const made = new Map<BatKind, { geometry: THREE.BufferGeometry; material: THREE.MeshPhysicalMaterial }>();
  // 꺼졌던 3D 화면이 되살아나면 그려 둔 반사는 비어 있다
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    glow = stadiumGlow(renderer);
    for (const b of made.values()) b.material.envMap = glow;
  });
  /** 배트의 모양과 겉면. 처음 쓸 때 한 번만 만든다 */
  return (kind: BatKind) => {
    let b = made.get(kind);
    if (!b) {
      const { g, long } = shape(LOOK[kind]);
      const metal = kind === "metal";
      made.set(kind, b = {
        geometry: g,
        material: new THREE.MeshPhysicalMaterial({
          map: paint(kind, long), envMap: glow, envMapIntensity: metal ? 1.1 : 0.7,
          metalness: metal ? 0.85 : 0, roughness: metal ? 0.3 : 0.5, clearcoat: metal ? 0.3 : 0.7, clearcoatRoughness: 0.18,
        }),
      });
    }
    return b;
  };
}

const ORDER = Object.keys(BATS) as BatKind[];
/** 더그아웃의 배트 꽂이. 다섯 자루를 나란히 세우고, 고른 배트만 앞으로 나와 천천히 돈다 */
export function createRack(scene: THREE.Scene, batOf: ReturnType<typeof createBats>) {
  const rack = new THREE.Group();
  rack.position.set(0, -60, 0); // 경기장 아래, 다른 화면에는 보이지 않는 곳
  rack.visible = false;
  scene.add(rack);
  // 벽의 널판과, 고른 배트 뒤로 떨어지는 불빛
  const c = document.createElement("canvas");
  [c.width, c.height] = [512, 512];
  const g = c.getContext("2d")!;
  g.fillStyle = "oklch(0.25 0.022 262)";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 32; i++) {
    g.fillStyle = `oklch(${0.235 + ((i * 0.618) % 1) * 0.035} 0.024 262)`;
    g.fillRect(i * 16, 0, 15, 512);
  }
  const wallMap = new THREE.CanvasTexture(c);
  wallMap.colorSpace = THREE.SRGBColorSpace;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ map: wallMap }));
  wall.position.set(0, 0.4, -0.16);
  const spotCanvas = document.createElement("canvas");
  spotCanvas.width = spotCanvas.height = 128;
  const sg = spotCanvas.getContext("2d")!;
  const fade = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, "rgba(255,226,190,0.55)");
  fade.addColorStop(1, "rgba(255,226,190,0)");
  sg.fillStyle = fade;
  sg.fillRect(0, 0, 128, 128);
  const spot = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 1.25),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spotCanvas), transparent: true, depthWrite: false, opacity: 0.6 }),
  );
  spot.position.set(0, 0.46, -0.15);
  const wood = new THREE.MeshLambertMaterial({ color: oklch(0.36, 0.05, 50) });
  const rail = (y: number, h: number, z: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(8, h, d), wood);
    m.position.set(0, y, z);
    rack.add(m);
  };
  rail(-0.035, 0.05, -0.05, 0.2);
  rail(0.33, 0.035, -0.115, 0.06);
  rack.add(wall, spot);

  let bats: THREE.Mesh[] = [];
  let [gap, away] = [0.15, 3];
  let picked = 0;
  return {
    group: rack,
    pick(kind: BatKind) {
      picked = ORDER.indexOf(kind);
    },
    show(on: boolean) {
      rack.visible = on;
      if (!on || bats.length) return;
      bats = ORDER.map((k) => {
        const { geometry, material } = batOf(k);
        const m = new THREE.Mesh(geometry, material);
        rack.add(m);
        return m;
      });
    },
    /** 배트 사이의 간격과 카메라까지의 거리 (m). 화면의 이름 칸과 줄을 맞춘다 */
    space: (m: number, d: number) => void ([gap, away] = [m, d]),
    tick(dt: number, time: number, turning: boolean) {
      if (!rack.visible) return;
      const k = 1 - Math.exp(-dt * 9);
      bats.forEach((b, i) => {
        const on = i === picked;
        b.position.z += ((on ? 0.14 : -0.05) - b.position.z) * k;
        b.position.x = (i - 2) * gap * (1 - b.position.z / away); // 앞으로 나와도 이름 칸과 줄이 맞는다
        b.position.y += ((on ? 0.03 : 0) - b.position.y) * k;
        const face = Math.PI / 2; // 상표가 앞을 본다
        if (on && turning) b.rotation.y = face + time * 0.7;
        else b.rotation.y += (face + Math.round((b.rotation.y - face) / Math.PI) * Math.PI - b.rotation.y) * k;
      });
      spot.position.x += ((picked - 2) * gap - spot.position.x) * k;
    },
  };
}
