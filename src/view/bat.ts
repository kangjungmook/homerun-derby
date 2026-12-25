import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAT_IDS, kindOf, type BatId } from "../coins";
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
  /** 금속처럼 비친다 */
  shiny?: boolean;
  /** 옻칠처럼 매끈하다 */
  gloss?: boolean;
  /** 몸통에 박힌 쇠 징 */
  studs?: boolean;
};
const STANDARD = [[0.42, 0.0163], [0.52, 0.0232], [0.62, 0.0298], [0.72, 0.0328], [0.8, 0.0331], [0.836, 0.0318]];
/** 손에 쥐었을 때와 고르는 화면에서 한눈에 다르게 보이도록 배트마다 색을 달리한다 */
const KIND: Record<BatKind, Look> = {
  standard: { barrel: STANDARD, cup: true, body: [0.72, 0.1, 70], grain: [0.5, 0.09, 55], handle: [0.72, 0.1, 70], tape: [0.24, 0.012, 60], mark: [0.24, 0.03, 45] },
  light: { barrel: [[0.42, 0.0158], [0.52, 0.0215], [0.62, 0.0272], [0.72, 0.0302], [0.8, 0.0306], [0.832, 0.0292]], cup: true, body: [0.87, 0.045, 85], grain: [0.68, 0.065, 70], handle: [0.42, 0.09, 255], tape: [0.93, 0.008, 90], mark: [0.38, 0.1, 257] },
  heavy: { barrel: [[0.42, 0.0172], [0.52, 0.0252], [0.62, 0.0318], [0.72, 0.0338], [0.82, 0.0339], [0.856, 0.0325]], cup: true, body: [0.27, 0.025, 40], grain: [0.19, 0.02, 40], handle: [0.68, 0.1, 65], tape: [0.24, 0.012, 60], mark: [0.82, 0.11, 85] },
  torpedo: { barrel: [[0.42, 0.0192], [0.5, 0.0272], [0.58, 0.0326], [0.65, 0.0338], [0.72, 0.0318], [0.79, 0.0264], [0.834, 0.0222]], cup: false, body: [0.42, 0.13, 28], grain: [0.3, 0.1, 25], handle: [0.72, 0.1, 70], tape: [0.24, 0.012, 60], mark: [0.94, 0.012, 90] },
  metal: { barrel: STANDARD, cup: false, body: [0.86, 0.008, 250], grain: [0.7, 0.01, 250], handle: [0.3, 0.02, 260], tape: [0.24, 0.012, 60], mark: [0.66, 0.19, 42], shiny: true },
};
const LOOK: Record<BatId, Look> = {
  ...KIND,
  blossom: { ...KIND.light, body: [0.86, 0.07, 5], grain: [0.78, 0.09, 5], handle: [0.55, 0.13, 5], tape: [0.95, 0.01, 5], mark: [0.48, 0.15, 5] },
  snow: { ...KIND.light, body: [0.9, 0.028, 225], grain: [0.8, 0.045, 230], handle: [0.33, 0.085, 255], tape: [0.93, 0.008, 90], mark: [0.4, 0.1, 250] },
  melon: { ...KIND.standard, body: [0.62, 0.15, 142], grain: [0.5, 0.12, 145], handle: [0.6, 0.19, 22], tape: [0.24, 0.012, 60], mark: [0.97, 0.01, 90] },
  wave: { ...KIND.standard, body: [0.42, 0.11, 250], grain: [0.35, 0.1, 255], handle: [0.93, 0.02, 230], tape: [0.93, 0.008, 90], mark: [0.97, 0.01, 230] },
  bolt: { ...KIND.torpedo, body: [0.27, 0.05, 275], grain: [0.2, 0.04, 275], handle: [0.86, 0.17, 95], tape: [0.24, 0.012, 60], mark: [0.88, 0.17, 95] },
  nacre: { ...KIND.standard, body: [0.15, 0.012, 300], grain: [0.19, 0.02, 300], handle: [0.34, 0.12, 25], tape: [0.24, 0.012, 60], mark: [0.86, 0.09, 175], gloss: true },
  flame: { ...KIND.heavy, body: [0.24, 0.02, 30], grain: [0.18, 0.02, 30], handle: [0.5, 0.18, 30], tape: [0.24, 0.012, 60], mark: [0.97, 0.03, 90] },
  galaxy: { ...KIND.light, body: [0.25, 0.09, 295], grain: [0.2, 0.07, 285], handle: [0.6, 0.14, 310], tape: [0.24, 0.012, 60], mark: [0.9, 0.06, 310] },
  dokkaebi: { ...KIND.heavy, barrel: [[0.42, 0.0178], [0.52, 0.0262], [0.62, 0.0325], [0.72, 0.035], [0.82, 0.0362], [0.856, 0.0345]], cup: false, body: [0.23, 0.018, 250], grain: [0.13, 0.01, 250], handle: [0.62, 0.1, 78], tape: [0.3, 0.1, 25], mark: [0.8, 0.13, 215], studs: true },
  tiger: { ...KIND.heavy, body: [0.7, 0.165, 58], grain: [0.6, 0.15, 50], handle: [0.2, 0.015, 60], tape: [0.24, 0.012, 60], mark: [0.95, 0.03, 85] },
  firework: { ...KIND.light, body: [0.22, 0.055, 278], grain: [0.18, 0.045, 278], handle: [0.6, 0.21, 18], tape: [0.93, 0.008, 90], mark: [0.9, 0.12, 88] },
  maple: { ...KIND.light, body: [0.9, 0.05, 82], grain: [0.8, 0.08, 70], handle: [0.42, 0.13, 30], tape: [0.24, 0.012, 60], mark: [0.42, 0.14, 30] },
  honey: { ...KIND.standard, body: [0.82, 0.165, 82], grain: [0.72, 0.16, 70], handle: [0.22, 0.02, 70], tape: [0.9, 0.12, 92], mark: [0.24, 0.03, 60], gloss: true },
  celadon: { ...KIND.standard, body: [0.7, 0.055, 168], grain: [0.62, 0.05, 170], handle: [0.5, 0.06, 172], tape: [0.24, 0.012, 60], mark: [0.96, 0.015, 150], gloss: true },
  neon: { ...KIND.torpedo, body: [0.16, 0.03, 300], grain: [0.2, 0.05, 300], handle: [0.66, 0.26, 350], tape: [0.24, 0.012, 60], mark: [0.88, 0.15, 195], gloss: true },
  moon: { ...KIND.standard, body: [0.25, 0.065, 268], grain: [0.2, 0.05, 268], handle: [0.86, 0.09, 92], tape: [0.24, 0.03, 268], mark: [0.93, 0.08, 95], gloss: true },
  dragon: { ...KIND.heavy, body: [0.46, 0.1, 218], grain: [0.34, 0.08, 228], handle: [0.78, 0.14, 85], tape: [0.3, 0.11, 25], mark: [0.88, 0.14, 90], gloss: true },
  gold: { ...KIND.heavy, body: [0.82, 0.14, 85], grain: [0.7, 0.13, 75], handle: [0.27, 0.03, 40], tape: [0.24, 0.012, 60], mark: [0.32, 0.06, 50], shiny: true },
};
const TAPE = [0.032, 0.29]; // m, 테이프를 감은 구간

function shape({ barrel, cup, studs }: Look) {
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
  if (!studs) return { g, long };
  // 징은 손잡이 위에 칠한 놋쇠색을 가져다 쓴다
  const at = (y: number) => {
    const i = barrel.findIndex(([m]) => m >= y);
    const [[a, p], [b, q]] = [barrel[i - 1], barrel[i]];
    return p + ((q - p) * (y - a)) / (b - a);
  };
  const parts: THREE.BufferGeometry[] = [g];
  for (let row = 0; row < 7; row++) for (let k = 0; k < 6; k++) {
    if (row > 1 && row < 6 && k % 3 === 0) continue; // 상표 자리
    const y = 0.485 + row * 0.056;
    const s = new THREE.LatheGeometry([[0.0088, -0.003], [0.0084, 0.0014], [0.0058, 0.0058], [0, 0.0088]].map(([x, h]) => v(h, x)), 8);
    const m = s.getAttribute("uv");
    for (let i = 0; i < m.count; i++) m.setXY(i, 0.5, 0.35 / long);
    const a = ((k + (row > 1 && row < 6 ? (row % 2 ? 0.12 : -0.12) : (row % 2) / 2)) / 6) * Math.PI * 2 + Math.PI / 2;
    s.rotateX(Math.PI / 2).translate(0, y, at(y)).rotateY(a);
    parts.push(s);
  }
  return { g: mergeGeometries(parts), long };
}

type Pen = { g: CanvasRenderingContext2D; css: (c: Lch, a?: number) => string; y: (m: number) => number; W: number; at: (i: number) => number };
/** 코인으로 여는 배트의 그림. 손잡이 위(0.42m)부터 끝까지, 둘레로 이어지게 그린다 */
const DECO: Partial<Record<BatId, (p: Pen) => void>> = {
  blossom({ g, css, y, W, at }) {
    for (let i = 0; i < 46; i++) {
      g.save();
      g.translate(at(i) * W, y(0.43 + at(i * 3 + 1) * 0.42));
      g.rotate(i);
      g.scale(0.7 + at(i + 4) * 0.7, 1.2 * (0.7 + at(i + 4) * 0.7)); // 둘레 쪽으로 눌려 보이는 만큼 세로를 늘린다
      g.fillStyle = css(i % 3 ? [0.97, 0.02, 5] : [0.7, 0.15, 5], 0.95);
      for (let k = 0; k < 5; k++) {
        g.rotate((Math.PI * 2) / 5);
        g.beginPath();
        g.ellipse(0, -7, 4.5, 7, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  },
  /** 여섯 갈래 눈 결정 */
  snow({ g, css, y, W, at }) {
    g.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const big = i % 3 === 0, r = big ? 36 + at(i) * 12 : 12 + at(i + 2) * 9;
      const [x, m] = [at(i * 2 + 1) * W, y(0.44 + ((i + 0.5) / 26) * 0.4)];
      for (const wrap of [-W, 0, W]) {
        g.save();
        g.translate(x + wrap, m);
        g.scale(0.8, 1.15);
        g.rotate(at(i + 5));
        g.strokeStyle = big ? css([0.5, 0.13, 247]) : css([0.68, 0.1, 235], 0.8);
        g.lineWidth = big ? 5 : 2.4;
        for (let k = 0; k < 6; k++) {
          g.rotate(Math.PI / 3);
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(0, -r);
          for (const [d, l] of [[0.42, 0.3], [0.7, 0.24]]) for (const s of [-1, 1]) {
            g.moveTo(0, -r * d);
            g.lineTo(s * r * l * 0.87, -r * (d + l * 0.5));
          }
          g.stroke();
        }
        g.restore();
      }
    }
  },
  /** 까만 옻칠에 박은 자개: 덩굴과 꽃, 위아래의 거북등 무늬 */
  nacre({ g, css, y, W, at }) {
    const pearl = (i: number, a = 1) => css([0.83 + at(i) * 0.12, 0.07 + at(i + 3) * 0.05, 150 + at(i * 7 + 2) * 200], a);
    for (const m of [0.435, 0.8]) for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) {
      const [cx, cy] = [((k + (r % 2) / 2) * W) / 8, y(m) - r * 23];
      for (const wrap of [0, W]) {
        g.fillStyle = pearl(k * 3 + r * 5 + m * 100);
        g.beginPath();
        for (let q = 0; q < 6; q++) g.lineTo(cx - wrap + Math.sin((q * Math.PI) / 3) * 13, cy + Math.cos((q * Math.PI) / 3) * 13);
        g.fill();
        g.fillStyle = css([0.15, 0.012, 300]);
        g.beginPath();
        g.arc(cx - wrap, cy, 4, 0, Math.PI * 2);
        g.fill();
      }
    }
    const top = 0.77, from = 0.505;
    for (const side of [0, 0.5]) {
      const vine = (t: number) => (side + 0.02 + Math.sin(t * Math.PI * 3.2) * 0.1) * W;
      g.lineWidth = 3.5;
      for (let k = 0; k < 60; k++) for (const wrap of [0, W]) {
        g.strokeStyle = pearl(k);
        g.beginPath();
        g.moveTo(vine(k / 60) + wrap, y(from + (top - from) * (k / 60)));
        g.lineTo(vine((k + 1.2) / 60) + wrap, y(from + (top - from) * ((k + 1.2) / 60)));
        g.stroke();
      }
      for (let k = 0; k < 15; k++) for (const wrap of [-W, 0, W]) { // 잎
        const t = (k + 0.5) / 15, s = k % 2 ? 1 : -1;
        g.save();
        g.translate(vine(t) + wrap, y(from + (top - from) * t));
        g.rotate(s * 1.05);
        g.fillStyle = pearl(k * 5 + side * 30);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(-9, -17, 0, -35);
        g.quadraticCurveTo(9, -17, 0, 0);
        g.fill();
        g.restore();
      }
      for (const t of [0.14, 0.5, 0.86]) for (const wrap of [-W, 0, W]) { // 꽃
        g.save();
        g.translate(vine(t) + wrap, y(from + (top - from) * t));
        g.scale(0.85, 1.15);
        for (let q = 0; q < 8; q++) {
          g.rotate(Math.PI / 4);
          g.fillStyle = pearl(q * 3 + t * 40);
          g.beginPath();
          g.ellipse(0, -15, 6.5, 13, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = css([0.8, 0.13, 85]);
        g.beginPath();
        g.arc(0, 0, 6, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  },
  /** 까맣게 그을린 나무가 갈라진 틈으로 파란 불이 비친다 */
  dokkaebi({ g, css, y, W, at }) {
    g.lineJoin = "round";
    for (const [c, w, a] of [[[0.45, 0.15, 255], 15, 0.32], [[0.68, 0.16, 235], 6, 0.75], [[0.95, 0.05, 205], 2, 1]] as [Lch, number, number][]) {
      g.strokeStyle = css(c, a);
      for (let i = 0; i < 30; i++) for (const wrap of [-W, 0, W]) {
        // 불꽃 혀처럼 휘어 오르다가 끝이 가늘어진다
        const x0 = at(i * 3 + 1) * W + wrap, m0 = 0.41 + at(i) * 0.34, long = 0.07 + at(i + 9) * 0.1, bend = (at(i + 4) - 0.5) * 60;
        for (let k = 0; k < 10; k++) {
          const p = (t: number): [number, number] => [x0 + Math.sin(t * 5 + i) * 9 + bend * t * t, y(m0 + long * t)];
          g.beginPath();
          g.moveTo(...p(k / 10));
          g.lineTo(...p((k + 1.1) / 10));
          g.lineWidth = w * 1.3 * Math.sin(Math.PI * (0.12 + 0.88 * ((k + 0.5) / 10)) ** 0.8);
          g.stroke();
        }
      }
    }
  },
  /** 양옆에서 가운데로 파고드는 줄무늬. 배 쪽은 희다 */
  tiger({ g, css, y, W, at }) {
    for (const cx of [0, W]) {
      const f = g.createLinearGradient(cx - 46, 0, cx + 46, 0);
      f.addColorStop(0, css([0.94, 0.03, 85], 0));
      f.addColorStop(0.5, css([0.94, 0.03, 85], 0.95));
      f.addColorStop(1, css([0.94, 0.03, 85], 0));
      g.fillStyle = f;
      g.fillRect(cx - 46, 0, 92, y(0.4));
    }
    g.fillStyle = css([0.17, 0.015, 50]);
    for (let i = 0; i < 17; i++) for (const s of [-1, 1]) for (const base of [0, W / 2]) {
      const x0 = base + (s > 0 ? 6 : W / 2 - 6), m = y(0.425 + i * 0.026 + (s > 0 ? 0.008 : 0)), long = (52 + at(i * 3 + (s > 0 ? 1 : 5) + base) * 42), w = 8 + at(i + 2) * 6, dip = 16 + at(i + 8) * 14;
      g.beginPath();
      g.moveTo(x0, m - w);
      g.quadraticCurveTo(x0 + s * long * 0.55, m - w * 0.9 + dip * 0.3, x0 + s * long, m + dip);
      g.quadraticCurveTo(x0 + s * long * 0.5, m + w * 1.1 + dip * 0.5, x0, m + w);
      g.fill();
    }
  },
  /** 밤하늘에 터진 폭죽 */
  firework({ g, css, y, W, at }) {
    const hues: Lch[] = [[0.7, 0.2, 18], [0.86, 0.16, 88], [0.74, 0.14, 225], [0.8, 0.18, 145], [0.7, 0.18, 310]];
    g.lineCap = "round";
    for (let i = 0; i < 13; i++) {
      const [x, m, r, n] = [at(i * 2 + 1) * W, y(0.45 + (i / 12) * 0.37), i % 3 ? 24 + at(i) * 14 : 52 + at(i) * 14, i % 3 ? 15 : 26];
      for (const wrap of [-W, 0, W]) for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i, q = 0.6 + at(k * 3 + i) * 0.4, [c, s] = [Math.cos(a) * 0.82 * q, Math.sin(a) * 1.15 * q];
        g.strokeStyle = css(hues[i % 5], 0.9);
        g.lineWidth = i % 3 ? 1.8 : 2.4;
        g.beginPath();
        g.moveTo(x + wrap + c * r * 0.3, m + s * r * 0.3);
        g.lineTo(x + wrap + c * r * 0.82, m + s * r * 0.82);
        g.stroke();
        g.fillStyle = css([0.97, 0.04, hues[i % 5][2]]);
        g.beginPath();
        g.arc(x + wrap + c * r, m + s * r, i % 3 ? 1.3 : 2, 0, Math.PI * 2);
        g.fill();
      }
    }
  },
  /** 바람에 날리는 단풍잎 */
  maple({ g, css, y, W, at }) {
    const half = [[0, -1], [0.14, -0.7], [0.3, -0.78], [0.23, -0.34], [0.5, -0.58], [0.58, -0.4], [0.9, -0.42], [0.75, -0.14], [0.86, 0.02], [0.42, 0.28], [0.47, 0.42], [0.05, 0.34]];
    const tones: Lch[] = [[0.56, 0.21, 28], [0.68, 0.19, 48], [0.78, 0.16, 75], [0.48, 0.18, 25]];
    for (let i = 0; i < 56; i++) {
      const r = i % 3 ? 14 + at(i) * 8 : 29 + at(i) * 9, x = at(i * 2 + 1) * W, m = y(0.43 + ((i + 0.5) / 56) * 0.43);
      for (const wrap of [-W, 0, W]) {
        g.save();
        g.translate(x + wrap, m);
        g.scale(0.9, 1.1);
        g.rotate(at(i + 3) * 6.3);
        g.scale(r, r);
        g.fillStyle = g.strokeStyle = css(tones[i % 4]);
        g.lineWidth = 0.09;
        g.beginPath();
        for (const [a, b] of half) g.lineTo(a, b);
        for (const [a, b] of [...half].reverse()) g.lineTo(-a, b);
        g.fill();
        g.beginPath();
        g.moveTo(0, 0.3);
        g.quadraticCurveTo(0.05, 0.6, 0.16, 0.85);
        g.stroke();
        g.strokeStyle = css([0.9, 0.08, 80], 0.6);
        g.lineWidth = 0.05;
        g.beginPath();
        for (const [a, b] of [[0, -0.75], [0.6, -0.3], [-0.6, -0.3], [0.3, 0.2], [-0.3, 0.2]]) { g.moveTo(0, 0.3); g.lineTo(a, b); }
        g.stroke();
        g.restore();
      }
    }
  },
  /** 벌집과 벌 */
  honey({ g, css, y, W, at }) {
    const s = W / 7 / Math.sqrt(3); // 둘레에 일곱 칸
    for (let r = 0; r < 24; r++) for (let k = -1; k < 8; k++) {
      const cx = ((k + (r % 2) / 2) * W) / 7, cy = y(0.41) - r * s * 1.5, i = ((k + 7) % 7) * 5 + r * 3, q = at(i);
      const f = g.createRadialGradient(cx, cy - s * 0.3, 0, cx, cy, s);
      const base: Lch = q > 0.72 ? [0.62, 0.15, 62] : q > 0.4 ? [0.76, 0.17, 74] : [0.86, 0.16, 88];
      f.addColorStop(0, css([base[0] + 0.1, base[1], base[2] + 6]));
      f.addColorStop(1, css(base));
      g.fillStyle = f;
      g.strokeStyle = css([0.48, 0.12, 58]);
      g.lineWidth = 4;
      g.beginPath();
      for (let c = 0; c < 6; c++) g.lineTo(cx + Math.sin((c * Math.PI) / 3) * s, cy + Math.cos((c * Math.PI) / 3) * s);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // 벌은 상표를 비켜 앞뒤와 옆에 앉는다
    for (const [i, [x, m]] of [[0.21, 0.46], [0.3, 0.53], [0.27, 0.8], [0.71, 0.46], [0.8, 0.53], [0.77, 0.8], [0, 0.62], [0.5, 0.66], [0.02, 0.74]].entries()) for (const wrap of [-W, 0, W]) {
      g.save();
      g.translate(x * W + wrap, y(m));
      g.rotate((at(i + 4) - 0.5) * 2.4);
      g.fillStyle = css([0.97, 0.02, 220], 0.85);
      for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * 14, -7, 13, 7.5, d * 0.5, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = css([0.2, 0.02, 60]);
      g.beginPath();
      g.ellipse(0, 0, 10, 17, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = css([0.9, 0.17, 95]);
      for (const m of [-5, 3, 10]) g.fillRect(-8.5, m, 17, 3.6);
      g.restore();
    }
  },
  /** 비췻빛 유약에 흰 흙으로 새긴 학과 구름 */
  celadon({ g, css, y, W, at }) {
    g.lineCap = g.lineJoin = "round";
    const white = css([0.97, 0.012, 140]), dark = css([0.3, 0.03, 190]);
    g.strokeStyle = css([0.5, 0.05, 172], 0.55); // 유약의 잔금
    g.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      let [x, m, a] = [at(i) * W, y(0.42 + at(i * 7 + 2) * 0.44), at(i + 5) * 6.3];
      g.beginPath();
      g.moveTo(x, m);
      for (let k = 0; k < 4; k++) { a += (at(i * 3 + k) - 0.5) * 1.6; x += Math.cos(a) * 15; m += Math.sin(a) * 15; g.lineTo(x, m); }
      g.stroke();
    }
    for (const m of [0.425, 0.832]) for (let k = 0; k < 16; k++) { // 위아래의 연꽃잎 띠
      g.strokeStyle = white;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(((k + 0.5) * W) / 16, y(m), 7, 15, 0, 0, Math.PI * 2);
      g.stroke();
    }
    const crane = (r: number) => {
      g.fillStyle = g.strokeStyle = white;
      for (const d of [-1, 1]) { // 활짝 편 날개
        g.beginPath();
        g.moveTo(0, -0.12 * r);
        g.quadraticCurveTo(d * 0.5 * r, -0.62 * r, d * 1.02 * r, -0.2 * r);
        g.quadraticCurveTo(d * 0.55 * r, -0.08 * r, d * 0.1 * r, 0.3 * r);
        g.fill();
      }
      g.beginPath();
      g.ellipse(0, 0.08 * r, 0.13 * r, 0.34 * r, 0, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 0.09 * r;
      g.beginPath();
      g.moveTo(0, -0.18 * r);
      g.quadraticCurveTo(0.16 * r, -0.5 * r, 0, -0.82 * r);
      g.stroke();
      g.strokeStyle = dark;
      g.lineWidth = 0.055 * r;
      g.beginPath();
      g.moveTo(0, -0.84 * r);
      g.lineTo(-0.05 * r, -1.08 * r);
      for (const d of [-0.05, 0.05]) { g.moveTo(d * r, 0.4 * r); g.lineTo(d * 1.6 * r, 0.86 * r); }
      for (const d of [-1, 1]) { g.moveTo(d * 0.98 * r, -0.2 * r); g.lineTo(d * 0.56 * r, -0.04 * r); }
      g.stroke();
      g.fillStyle = css([0.55, 0.2, 28]);
      g.beginPath();
      g.arc(0, -0.85 * r, 0.07 * r, 0, Math.PI * 2);
      g.fill();
    };
    for (let i = 0; i < 8; i++) for (const wrap of [-W, 0, W]) {
      const [side, m] = [[0.25, 0.485], [0.75, 0.485], [0.24, 0.795], [0.74, 0.795], [0, 0.55], [0.5, 0.55], [0, 0.7], [0.5, 0.7]][i]; // 상표를 비켜 앞뒤와 옆
      g.save();
      g.translate(side * W + wrap, y(m));
      g.rotate((at(i) - 0.5) * 0.9);
      crane(36);
      g.restore();
      g.strokeStyle = white; // 구름
      g.lineWidth = 3;
      g.save();
      g.translate((side + 0.24) * W + wrap, y(m + 0.045));
      g.beginPath();
      g.arc(-9, 0, 7, Math.PI, 0);
      g.arc(5, 0, 7, Math.PI, 0.5);
      g.quadraticCurveTo(2, 12, -14, 9);
      g.stroke();
      g.restore();
    }
  },
  /** 밤거리의 네온관 */
  neon({ g, css, y, W, at }) {
    g.lineCap = g.lineJoin = "round";
    const tones: Lch[] = [[0.68, 0.27, 350], [0.85, 0.16, 195], [0.88, 0.21, 125], [0.66, 0.25, 305]];
    const tube = (c: Lch, w: number, path: () => void) => {
      for (const [lw, a, tone] of [[w * 5, 0.13, c], [w * 2.8, 0.28, c], [w * 1.4, 1, c], [w * 0.5, 0.95, [0.97, 0.04, c[2]]]] as [number, number, Lch][]) {
        g.strokeStyle = css(tone, a);
        g.lineWidth = lw;
        g.beginPath();
        path();
        g.stroke();
      }
    };
    for (let i = 0; i < 9; i++) { // 둘레를 도는 꺾은 줄
      const m = 0.43 + i * 0.047;
      tube(tones[i % 4], 5, () => { for (let k = -1; k <= 9; k++) g.lineTo((k * W) / 8, y(m) + (k % 2 ? 11 : -11)); });
    }
    for (let i = 0; i < 6; i++) for (const wrap of [-W, 0, W]) { // 줄 사이의 별과 동그라미
      const [x, m, r] = [(i % 2 ? 0 : 0.5) * W + wrap, y(0.5 + i * 0.06), 19 + at(i) * 7];
      g.save();
      g.fillStyle = css([0.16, 0.03, 300], 0.85);
      g.beginPath();
      g.arc(x, m, r + 9, 0, Math.PI * 2);
      g.fill();
      g.restore();
      tube(tones[(i + 1) % 4], 4, () => {
        if (i % 2) return g.arc(x, m, r * 0.8, 0, Math.PI * 2);
        for (let k = 0; k <= 10; k++) { const q = (k * Math.PI) / 5, l = k % 2 ? r * 0.48 : r * 1.15; g.lineTo(x + Math.sin(q) * l, m - Math.cos(q) * l); }
      });
    }
  },
  /** 손잡이에서 끝으로 갈수록 차오르는 달 */
  moon({ g, css, y, W, at }) {
    for (let i = 0; i < 120; i++) {
      g.fillStyle = css([0.96, 0.04, 90], 0.35 + at(i + 2) * 0.6);
      g.beginPath();
      g.arc(at(i) * W, y(0.42 + at(i * 5 + 3) * 0.44), 0.7 + at(i + 9) ** 4 * 2.6, 0, Math.PI * 2);
      g.fill();
    }
    const disc = (x: number, m: number, r: number, k: number) => { // k: 0 그믐, 1 보름
      const f = g.createRadialGradient(x, m, r * 0.7, x, m, r * 2);
      f.addColorStop(0, css([0.9, 0.1, 92], 0.42 * k + 0.08));
      f.addColorStop(1, css([0.9, 0.1, 92], 0));
      g.fillStyle = f;
      g.fillRect(x - r * 2, m - r * 2, r * 4, r * 4);
      g.fillStyle = css([0.36, 0.06, 268]);
      g.beginPath();
      g.arc(x, m, r, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.beginPath(); // 밝은 쪽: 오른쪽 반원과, 차오르는 만큼 불룩한 경계
      g.arc(x, m, r, -Math.PI / 2, Math.PI / 2);
      g.ellipse(x, m, Math.abs(2 * k - 1) * r, r, 0, Math.PI / 2, -Math.PI / 2, k < 0.5);
      g.clip();
      g.fillStyle = css([0.95, 0.075, 95]);
      g.fillRect(x - r, m - r, r * 2, r * 2);
      g.fillStyle = css([0.84, 0.08, 88], 0.8);
      for (const [a, b, q] of [[-0.35, -0.3, 0.24], [0.3, -0.42, 0.15], [0.28, 0.2, 0.28], [-0.3, 0.42, 0.17], [-0.05, -0.02, 0.1]]) {
        g.beginPath();
        g.arc(x + a * r, m + b * r, q * r, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    };
    for (const x of [0.25, 0.75]) [0.15, 0.5, 0.85].forEach((k, i) => disc(x * W, y(0.447 + i * 0.05), 21, k)); // 상표 아래의 초승달, 반달, 배부른 달
    for (const x of [0, W / 2, W]) [0.6, 0.72].forEach((m) => disc(x, y(m), 24, 1));
    for (const x of [0, W / 4, W / 2, (W * 3) / 4, W]) disc(x, y(0.812), 27, 1); // 어느 쪽에서 보아도 보름달이 뜬다
  },
  /** 청룡의 비늘과 배, 금빛 구름 */
  dragon({ g, css, y, W, at }) {
    const [w, h] = [W / 6, 36];
    for (let r = -1; r <= 15; r++) for (let k = -1; k <= 6; k++) { // 손잡이 쪽부터 겹쳐 그려 비늘이 아래로 포개진다
      const cx = (k + (((r % 2) + 2) % 2) / 2) * w + w / 2, cy = y(0.41) - r * h, q = at(((k + 6) % 6) * 3 + r * 5 + 9);
      const f = g.createLinearGradient(0, cy - h, 0, cy + h * 0.7);
      f.addColorStop(0, css([0.3, 0.09, 235]));
      f.addColorStop(1, css([0.6 + q * 0.08, 0.125, 200 + q * 14]));
      g.fillStyle = f;
      g.strokeStyle = css([0.84, 0.12, 95], 0.85);
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(cx - w / 2, cy - h);
      g.quadraticCurveTo(cx - w * 0.52, cy + h * 0.3, cx, cy + h * 0.72);
      g.quadraticCurveTo(cx + w * 0.52, cy + h * 0.3, cx + w / 2, cy - h);
      g.fill();
      g.stroke();
    }
    const belly = (m: number) => ((m - 0.41) / 0.45) * W * 1.5; // 배트를 감아 오르는 금빛 배와 갈기
    for (const wrap of [-2, -1, 0, 1].map((k) => k * W + W * 0.02)) for (let i = 0; i < 46; i++) {
      const m = 0.41 + (i / 46) * 0.45, x = belly(m) + wrap;
      g.fillStyle = css(i % 2 ? [0.86, 0.13, 90] : [0.74, 0.14, 78]);
      g.beginPath();
      g.moveTo(x - 17, y(m) + 3);
      g.lineTo(x + 17, y(m) - 5);
      g.lineTo(x + 17, y(m) - 15);
      g.lineTo(x - 17, y(m) - 9);
      g.fill();
      if (i % 2) continue;
      g.fillStyle = css([0.6, 0.21, 32]);
      g.beginPath();
      g.moveTo(x + 17, y(m) + 5);
      g.quadraticCurveTo(x + 27, y(m) - 4, x + 34 + at(i) * 6, y(m) - 22);
      g.quadraticCurveTo(x + 21, y(m) - 20, x + 17, y(m) - 17);
      g.fill();
    }
  },
  melon({ g, css, y, W }) {
    g.strokeStyle = css([0.3, 0.09, 148]);
    g.lineWidth = 15;
    g.lineJoin = "round";
    for (let i = 0; i <= 6; i++) {
      g.beginPath();
      for (let k = 0; k <= 40; k++) g.lineTo((i * W) / 6 + (k % 2 ? 6 : -6), y(0.42 + k * 0.012));
      g.stroke();
    }
  },
  wave({ g, css, y, W }) {
    const tones: Lch[] = [[0.52, 0.12, 240], [0.63, 0.12, 225], [0.75, 0.1, 210], [0.96, 0.02, 220]];
    for (let i = 0; i < 12; i++) {
      g.strokeStyle = css(tones[i % 4]);
      g.lineWidth = i % 4 === 3 ? 6 : 13;
      g.beginPath();
      for (let x = 0; x <= W; x += 4) g.lineTo(x, y(0.44 + i * 0.036) + Math.sin((x / W) * Math.PI * 6 + i) * 9);
      g.stroke();
    }
  },
  bolt({ g, css, y, W }) {
    g.fillStyle = css([0.88, 0.17, 95]);
    for (const x of [0, W / 2, W]) for (const m of [0.46, 0.75]) {
      const [cx, cy] = [x, y(m)];
      g.beginPath();
      for (const [a, b] of [[10, -74], [-22, 8], [-3, 8], [-12, 74], [22, -12], [4, -12]]) g.lineTo(cx + a, cy + b);
      g.fill();
    }
  },
  flame({ g, css, y, W }) {
    const layers: [Lch, number][] = [[[0.55, 0.21, 30], 1], [[0.7, 0.19, 48], 0.72], [[0.87, 0.16, 90], 0.42]];
    for (const [c, k] of layers) {
      g.fillStyle = css(c);
      g.beginPath();
      g.moveTo(0, y(0.42));
      for (let i = 0; i < 8; i++) {
        const tip = 0.42 + (i % 2 ? 0.3 : 0.2) * k;
        g.quadraticCurveTo(((i + 0.1) * W) / 8, y(0.42 + 0.1 * k), ((i + 0.55) * W) / 8, y(tip));
        g.quadraticCurveTo(((i + 0.8) * W) / 8, y(0.42 + 0.12 * k), ((i + 1) * W) / 8, y(0.42 + 0.03 * k));
      }
      g.lineTo(W, y(0.42));
      g.fill();
    }
  },
  galaxy({ g, css, y, W, at }) {
    for (let i = 0; i < 7; i++) {
      const [x, m] = [at(i) * W, y(0.46 + i * 0.06)];
      for (const wrap of [-W, 0, W]) {
        const f = g.createRadialGradient(x + wrap, m, 0, x + wrap, m, 80);
        f.addColorStop(0, css(i % 2 ? [0.62, 0.2, 340] : [0.6, 0.15, 260], 0.75));
        f.addColorStop(1, css(i % 2 ? [0.62, 0.2, 340] : [0.6, 0.15, 260], 0));
        g.fillStyle = f;
        g.fillRect(0, m - 80, W, 160);
      }
    }
    for (let i = 0; i < 170; i++) {
      g.fillStyle = css([0.98, 0.02, 90], 0.5 + at(i + 2) * 0.5);
      g.beginPath();
      g.arc(at(i) * W, y(0.42 + at(i * 5 + 3) * 0.44), 0.7 + at(i + 9) ** 4 * 3.4, 0, Math.PI * 2);
      g.fill();
    }
  },
};

/** 나뭇결, 테이프, 색띠, 상표. 가로가 둘레, 세로가 길이다 */
function paint(id: BatId, long: number) {
  const L = LOOK[id];
  const kind = kindOf(id);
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
  for (let i = 0; i < (L.shiny ? 160 : 90); i++) {
    const x0 = at(i) * W;
    const sway = L.shiny ? 0 : 5 + at(i + 7) * 7;
    g.strokeStyle = css(L.grain, L.shiny ? 0.12 : 0.1 + at(i + 3) * 0.32);
    g.lineWidth = L.shiny ? 1 : 0.6 + at(i + 5) * 1.8;
    for (const wrap of [-W, 0, W]) {
      g.beginPath();
      for (let k = 0; k <= 32; k++) g.lineTo(x0 + wrap + Math.sin(k * 0.22 + x0 * 0.05) * sway, (k / 32) * H);
      g.stroke();
    }
  }
  // 넓은 결이 산처럼 겹치는 판목 무늬
  if (!L.shiny && !DECO[id]) for (let i = 0; i < 9; i++) {
    g.strokeStyle = css(L.grain, 0.3);
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(W * 0.02, y(0.62), 6 + i * 5, 60 + i * 34, 0, 0, Math.PI * 2);
    g.stroke();
  }
  DECO[id]?.({ g, css, y, W, at });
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
    if (DECO[id]) { // 그림 위에서도 상표가 읽히게 바탕을 깐다
      g.fillStyle = css(L.body);
      g.fill();
      g.fillStyle = css(L.mark);
    }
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
  const made = new Map<BatId, { geometry: THREE.BufferGeometry; material: THREE.MeshPhysicalMaterial }>();
  // 꺼졌던 3D 화면이 되살아나면 그려 둔 반사는 비어 있다
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    glow = stadiumGlow(renderer);
    for (const b of made.values()) b.material.envMap = glow;
  });
  /** 배트의 모양과 겉면. 처음 쓸 때 한 번만 만든다 */
  return (id: BatId) => {
    let b = made.get(id);
    if (!b) {
      const { g, long } = shape(LOOK[id]);
      const { shiny: metal, gloss } = LOOK[id];
      made.set(id, b = {
        geometry: g,
        material: new THREE.MeshPhysicalMaterial({
          map: paint(id, long), envMap: glow, envMapIntensity: metal ? 1.1 : gloss ? 0.9 : 0.7,
          metalness: metal ? 0.85 : 0, roughness: metal ? 0.3 : gloss ? 0.35 : 0.5, clearcoat: metal ? 0.3 : gloss ? 1 : 0.7, clearcoatRoughness: gloss ? 0.08 : 0.18,
        }),
      });
    }
    return b;
  };
}

/** 배트 진열대. 고른 배트 하나를 눕혀 놓고 천천히 돌린다. 다른 배트를 고르면 옆으로 밀려나며 바뀐다 */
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
  wall.position.set(0, 0, -0.16);
  const spotCanvas = document.createElement("canvas");
  spotCanvas.width = spotCanvas.height = 128;
  const sg = spotCanvas.getContext("2d")!;
  const fade = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  // 아주 옅은 색에 투명도를 주면 아이폰에서 초록 점이 생긴다. 검정에서 밝아지는 그림을 더해서 비춘다
  fade.addColorStop(0, "rgb(92,82,70)");
  fade.addColorStop(0.35, "rgb(66,59,50)");
  fade.addColorStop(0.7, "rgb(24,21,18)");
  fade.addColorStop(1, "rgb(0,0,0)");
  sg.fillStyle = fade;
  sg.fillRect(0, 0, 128, 128);
  const spotMap = new THREE.CanvasTexture(spotCanvas);
  spotMap.colorSpace = THREE.SRGBColorSpace;
  const spot = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.8),
    new THREE.MeshBasicMaterial({ map: spotMap, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
  );
  spot.position.set(0, 0, -0.15);
  const wood = new THREE.MeshLambertMaterial({ color: oklch(0.36, 0.05, 50) });
  const rail = (y: number, h: number, z: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(8, h, d), wood);
    m.position.set(0, y, z);
    rack.add(m);
  };
  rail(-0.19, 0.035, -0.1, 0.1);
  rack.add(wall, spot);

  const LEAN = 0.09; // 끝이 살짝 들린다
  const shown = new Map<BatId, THREE.Mesh>();
  let picked: BatId | null = null;
  let from = 1; // 새 배트가 들어오는 쪽
  return {
    group: rack,
    pick(id: BatId) {
      if (picked) from = BAT_IDS.indexOf(id) < BAT_IDS.indexOf(picked) ? -1 : 1;
      picked = id;
    },
    show: (on: boolean) => void (rack.visible = on),
    tick(dt: number, time: number, turning: boolean) {
      if (!rack.visible || !picked) return;
      if (!shown.has(picked)) {
        const { geometry, material } = batOf(picked);
        const m = new THREE.Mesh(geometry, material);
        m.rotation.order = "ZYX";
        m.userData.x = shown.size ? from * 1.3 : 0;
        shown.set(picked, m);
        rack.add(m);
      }
      const k = turning ? 1 - Math.exp(-dt * 11) : 1;
      for (const [id, m] of shown) {
        const on = id === picked;
        m.userData.x += ((on ? 0 : -from * 1.5) - m.userData.x) * k;
        if (!on && Math.abs(m.userData.x) > 1.3) {
          rack.remove(m);
          shown.delete(id);
          continue;
        }
        m.position.set(m.userData.x - 0.438 * Math.cos(LEAN), -0.438 * Math.sin(LEAN), 0);
        m.rotation.set(0, Math.PI / 2 + (turning ? Math.sin(time * 0.6) * 1.1 : 0), LEAN - Math.PI / 2); // 상표가 앞에 머물도록 앞뒤로 돌려 보인다
      }
    },
  };
}
