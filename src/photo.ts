// 풀스윙에서 치는 '내 사진' 공. 사진은 이 폰의 저장 공간에만 두고 서버로 보내지 않는다
import { load, save } from "./store";

const SIDE = 320; // 저장하는 사진의 한 변 (px)
const HOLE = 0.72; // 공에서 사진이 차지하는 크기
export const photo = () => { const v = load<unknown>("photo", ""); return typeof v === "string" && v.startsWith("data:image/jpeg;base64,") ? v : ""; };
export const dropPhoto = () => save("photo", "");

export function picture(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error("열 수 없는 사진입니다"));
    i.src = url;
  });
}
/** 고른 파일을 연다 */
export async function openFile(f: File): Promise<HTMLImageElement> {
  if (f.size > 40e6) throw new Error("사진이 너무 큽니다");
  const url = await new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(new Error("열 수 없는 사진입니다"));
    r.readAsDataURL(f);
  });
  return picture(url);
}
/** 자른 자리. x와 y는 가운데(0~1), zoom은 짧은 변에 꽉 채운 것이 1 */
export interface Crop { x: number; y: number; zoom: number }
export function clampCrop(c: Crop, w: number, h: number): Crop {
  const zoom = Math.min(5, Math.max(1, c.zoom)), half = Math.min(w, h) / zoom / 2;
  const hold = (v: number, all: number) => Math.min(1 - half / all, Math.max(half / all, v));
  return { zoom, x: hold(c.x, w), y: hold(c.y, h) };
}
const cut = (img: HTMLImageElement, c: Crop): [number, number, number, number] => {
  const s = Math.min(img.width, img.height) / c.zoom;
  return [c.x * img.width - s / 2, c.y * img.height - s / 2, s, s];
};
export function keepPhoto(img: HTMLImageElement, c: Crop) {
  const to = document.createElement("canvas");
  to.width = to.height = SIDE;
  to.getContext("2d")!.drawImage(img, ...cut(img, c), 0, 0, SIDE, SIDE);
  save("photo", to.toDataURL("image/jpeg", 0.86));
}

/** 사진을 박은 야구공. 맞을수록(stage 0~3) 사진이 아니라 공의 가죽과 실밥이 망가진다 */
export function drawBall(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, size: number, stage = 0, c: Crop = { x: 0.5, y: 0.5, zoom: 1 }) {
  const r = size * 0.43, all = Math.PI * 2;
  g.save();
  g.translate(x + size / 2, y + size / 2);
  const skin = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.05);
  for (const [at, col] of [[0, "#fffdf6"], [0.6, "#efe8da"], [1, "#a89e8d"]] as const) skin.addColorStop(at, col);
  g.fillStyle = skin;
  g.beginPath();
  g.arc(0, 0, r, 0, all);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(0, 0, r * HOLE, 0, all);
  g.clip();
  g.drawImage(img, ...cut(img, c), -r * HOLE, -r * HOLE, r * HOLE * 2, r * HOLE * 2);
  g.restore();
  g.lineWidth = size * 0.012;
  g.strokeStyle = "#8d8372";
  g.beginPath();
  g.arc(0, 0, r * HOLE, 0, all);
  g.stroke();
  // 사진을 두른 실밥. 맞을수록 풀려 나온다
  g.strokeStyle = "#c8281f";
  g.lineCap = "round";
  g.lineWidth = size * 0.014;
  const loose = [0, 5, 14, 26][stage], n = 44, mid = r * (1 + HOLE) / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * all, off = (i * 17) % n < loose;
    g.save();
    g.rotate(a);
    g.translate(mid, 0);
    if (off) g.rotate(((i % 5) - 2) * 0.45);
    const l = r * (off ? 0.15 : 0.075);
    g.beginPath();
    g.moveTo(-l, -l * 0.7);
    g.lineTo(0, 0);
    g.lineTo(l, -l * 0.7);
    g.stroke();
    g.restore();
  }
  // 흙과 반창고
  for (let i = 0; i < stage * 4; i++) {
    const a = i * 2.4 + 0.5;
    g.fillStyle = `rgba(122,78,40,${0.3 + (i % 3) * 0.08})`;
    g.beginPath();
    g.ellipse(Math.cos(a) * mid, Math.sin(a) * mid, r * 0.13, r * 0.07, a + 1.57, 0, all);
    g.fill();
  }
  for (const a of [[], [-0.75], [-0.75, 2.5], [-0.75, 2.5, -2.3]][stage]) {
    g.save();
    g.rotate(a);
    g.translate(mid, 0);
    g.rotate(0.35);
    g.fillStyle = "#e2ad78";
    g.beginPath();
    g.roundRect(-r * 0.24, -r * 0.075, r * 0.48, r * 0.15, r * 0.07);
    g.fill();
    g.fillStyle = "#f5dfbf";
    g.fillRect(-r * 0.07, -r * 0.075, r * 0.14, r * 0.15);
    g.restore();
  }
  const shade = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.35, 0, 0, r); // 사진도 공처럼 둥글어 보이게 한다
  shade.addColorStop(0, "rgba(255,255,255,0.1)");
  shade.addColorStop(0.55, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(12,10,20,0.42)");
  g.fillStyle = shade;
  g.beginPath();
  g.arc(0, 0, r, 0, all);
  g.fill();
  g.restore();
}
/** 망가지는 네 단계를 위에서부터 한 줄로 그린다. 순서는 assets/stress.webp와 같다 */
export async function ballSheet(cell = 256): Promise<HTMLCanvasElement> {
  const img = await picture(photo()), to = document.createElement("canvas");
  [to.width, to.height] = [cell, cell * 4];
  const g = to.getContext("2d")!;
  for (let i = 0; i < 4; i++) drawBall(g, img, 0, i * cell, cell, i);
  return to;
}
