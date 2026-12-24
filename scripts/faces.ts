// 프로필 그림 열두 칸(src/assets/faces.webp)과 움직이는 그림(src/assets/faces-move.webp, 한 줄이 열여섯 장)을 게임 속 선수와 장비로 찍는다. 개발 서버에서 연 화면이 이 파일을 불러 faces()와 move()가 주는 캔버스를 webp로 저장한다
// @ts-nocheck
import * as THREE from "/node_modules/.vite/deps/three.js";
import { createImpact } from "/src/view/impact.ts";
import { batterLoop, mixPose, BATTER, BATTER_HANDS, catcherPose, createPerson, peopleReady, windupPose, facePitcher } from "/src/view/people.ts";
import { createBats } from "/src/view/bat.ts";
import { oklch } from "/src/view/color.ts";
const kit = (shirt, cap, trim, pants, number, skin = 0.67) => ({ shirt: oklch(...shirt), cap: oklch(...cap), under: oklch(...cap), trim: oklch(...trim), pants: oklch(...pants), number, skin: oklch(skin, 0.065, 58) });
const W = [0.93, 0.006, 90];
const wait = (n) => new Promise((f) => setTimeout(f, n));
// [종류, 옷, 자세, 카메라가 보는 각도, 배경색]
const P = [
  ["bat", kit(W, [0.4,0.13,25], [0.42,0.13,25], W, "10", 0.67), "stance", 60, [0.5,0.13,28]],
  ["pit", kit([0.38,0.06,255], [0.31,0.055,258], W, W, "7", 0.71), "set", 18, [0.62,0.08,235]],
  ["cat", kit([0.55,0.09,205], [0.36,0.07,215], W, W, "2", 0.6), "crouch", -22, [0.42,0.07,190]],
  ["pit", kit([0.3,0.012,262], [0.25,0.012,262], [0.7,0.18,45], W, "34", 0.52), "over", 24, [0.68,0.16,50]],
  ["pit", kit([0.4,0.12,305], [0.3,0.1,305], [0.82,0.13,88], W, "18", 0.69), "under", 14, [0.8,0.12,88]],
  ["bat", kit([0.8,0.13,86], [0.26,0.02,262], [0.26,0.02,262], W, "1", 0.57), "stance", 28, [0.36,0.03,262]],
  ["pit", kit([0.93,0.02,120], [0.42,0.1,150], [0.42,0.1,150], W, "61", 0.66), "face", -20, [0.5,0.1,150]],
  ["pit", kit([0.94,0.006,90], [0.27,0.03,20], [0.5,0.17,25], W, "21", 0.5), "side", 20, [0.44,0.14,20]],
  ["cat", kit([0.3,0.05,262], [0.28,0.05,262], [0.85,0.12,88], W, "5", 0.7), "crouch", 16, [0.6,0.03,255]],
];
/** 실밥까지 붙인 야구공 */
function ball() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.62 })));
    const pt = (t) => new THREE.Vector3(0.75 * Math.sin(t) + 0.25 * Math.sin(3 * t), 0.75 * Math.cos(t) - 0.25 * Math.cos(3 * t), 0.866 * Math.cos(2 * t));
    const red = new THREE.MeshStandardMaterial({ color: "#b3261e", roughness: 0.5 });
    for (let i = 0; i < 108; i++) { const t = (i / 108) * Math.PI * 2, p = pt(t), d = pt(t + 0.01).sub(pt(t - 0.01)).normalize(), n = p.clone().normalize(), u = n.clone().cross(d);
      for (const k of [-1, 1]) { const a = p.clone().addScaledVector(d, -0.018), b = p.clone().addScaledVector(u, k * 0.085).addScaledVector(d, 0.03).normalize(); a.normalize();
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, a.distanceTo(b), 4, 8), red); m.position.copy(a.clone().add(b).multiplyScalar(0.503)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); } }
    return g;
}
const N = 192;
export async function faces(cols = 7) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, stencil: true }); r.setSize(N * 2, N * 2, false);
  const batOf = createBats(r);
  const cells = [];
  const paint = (scene, cam, bg) => {
    const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    const a = oklch(bg[0] + 0.1, bg[1], bg[2]).getStyle(), b = oklch(bg[0] - 0.14, bg[1], bg[2]).getStyle();
    const q = g.createRadialGradient(N * 0.35, N * 0.25, 0, N * 0.5, N * 0.5, N * 0.8); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, N, N);
    r.setClearColor(0, 0); r.render(scene, cam); g.imageSmoothingQuality = "high"; g.drawImage(r.domElement, 0, 0, N, N); cells.push(c);
  };
  const light = (s) => { s.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7)); const k = new THREE.DirectionalLight(0xfff4e4, 2.6); k.position.set(-3, 5, 6); s.add(k); return k; };
  for (const [kind, k, pose, deg, bg] of P) {
    const s = new THREE.Scene(); const key = light(s);
    const p = createPerson({ glove: kind !== "bat", helmet: kind !== "pit", mask: kind === "cat" }); s.add(p.group); p.dress(k); await peopleReady(); await wait(120);
    const q = pose === "stance" ? BATTER : pose === "crouch" ? catcherPose(0, 0.8) : pose === "face" ? facePitcher(0) : pose === "set" ? windupPose(0.1, 0, 0) : windupPose(pose === "over" ? 0.93 : 1, 0, 0, pose);
    p.pose(q);
    if (kind === "bat") { const b = batOf(k.number === "1" ? "flame" : "standard"), m = new THREE.Mesh(b.geometry, b.material); m.position.set(...BATTER_HANDS.at); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...BATTER_HANDS.dir).normalize()); s.add(m); }
    if (["over", "under", "side"].includes(pose)) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), new THREE.MeshLambertMaterial({ color: "#f4f1ea" })); m.position.set(...q.handR); s.add(m); }
    const face = ((q.yaw[2] + deg) * Math.PI) / 180, at = new THREE.Vector3(...q.neck); at.y += 0.07;
    const wide = ["over", "under", "side"].includes(pose);
    if (wide) at.lerp(new THREE.Vector3(...q.handR), 0.3);
    const cam = new THREE.PerspectiveCamera(wide ? 17 : 11.5, 1, 0.1, 40);
    cam.position.set(at.x + Math.sin(face) * 4, at.y + 0.1, at.z + Math.cos(face) * 4); cam.lookAt(at);
    key.position.set(at.x + Math.sin(face - 0.7) * 6, at.y + 5, at.z + Math.cos(face - 0.7) * 6); key.target.position.copy(at); s.add(key.target);
    paint(s, cam, bg);
    // 바닥 그림자는 몸을 가리지 않는다
  }
  { // 야구공
    const s = new THREE.Scene(); light(s); const g = ball(); s.add(g);
    g.rotation.set(0.5, -0.62, 0.35); const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 40); cam.position.set(0, 0, 7.2); paint(s, cam, [0.46, 0.09, 150]);
  }
  { // 엇갈린 배트
    const s = new THREE.Scene(); light(s);
    for (const [id, deg, z] of [["standard", 40, 0], ["flame", -40, 0.08]]) { const b = batOf(id), m = new THREE.Mesh(b.geometry, b.material), h = new THREE.Group(); b.geometry.computeBoundingBox(); const bb = b.geometry.boundingBox; m.position.y = -(bb.min.y + bb.max.y) / 2; h.add(m); h.rotation.z = (deg * Math.PI) / 180; h.position.z = z; s.add(h); }
    const cam = new THREE.PerspectiveCamera(11, 1, 0.1, 40); cam.position.set(0, 0, 4); paint(s, cam, [0.36, 0.07, 262]);
  }
  const out = document.createElement("canvas"); out.width = N * (cells.length + 1); out.height = N; const g = out.getContext("2d");
  const icon = new Image(); icon.src = "/icon-512.png"; await icon.decode(); g.imageSmoothingQuality = "high"; g.drawImage(icon, 0, 0, N, N);
  cells.forEach((c, i) => g.drawImage(c, (i + 1) * N, 0));
  return out;
}

const M = 144, FRAMES = 16;
/** 움직이는 그림. 위에서부터 풀스윙, 와인드업, 불타는 공, 불꽃놀이 */
export async function move() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, stencil: true }); r.setSize(M * 2, M * 2, false);
  const batOf = createBats(r), out = document.createElement("canvas"); out.width = M * FRAMES; out.height = M * 4; const g = out.getContext("2d"); g.imageSmoothingQuality = "high";
  const back = (i, row, bg) => { const [x, y] = [i * M, row * M], q = g.createRadialGradient(x + M * 0.35, y + M * 0.25, 0, x + M / 2, y + M / 2, M * 0.8); q.addColorStop(0, oklch(bg[0] + 0.1, bg[1], bg[2]).getStyle()); q.addColorStop(1, oklch(bg[0] - 0.14, bg[1], bg[2]).getStyle()); g.fillStyle = q; g.fillRect(x, y, M, M); };
  const put = (i, row, s, cam) => { r.setClearColor(0, 0); r.render(s, cam); g.save(); g.beginPath(); g.rect(i * M, row * M, M, M); g.clip(); g.drawImage(r.domElement, i * M, row * M, M, M); g.restore(); };
  const sun = (s) => { s.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7)); const k = new THREE.DirectionalLight(0xfff4e4, 2.6); k.position.set(-3, 5, 6); s.add(k); return k; };
  const stand = (bat) => (b, p) => { bat.position.set(...p.at); bat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...p.dir).normalize()); };
  { // 풀스윙
    const s = new THREE.Scene(), key = sun(s), p = createPerson({ helmet: true }); s.add(p.group); p.dress(kit([0.8, 0.13, 86], [0.26, 0.02, 262], [0.26, 0.02, 262], W, "1", 0.57)); await peopleReady(); await wait(120);
    const b = batOf("tiger"), m = new THREE.Mesh(b.geometry, b.material), hold = stand(m); s.add(m);
    const cam = new THREE.PerspectiveCamera(21, 1, 0.1, 40), a = (150 * Math.PI) / 180, at = new THREE.Vector3(-0.85, 1.22, 0); cam.position.set(at.x + Math.sin(a) * 4.4, at.y + 0.15, at.z + Math.cos(a) * 4.4); cam.lookAt(at); key.position.set(at.x + Math.sin(a - 0.7) * 6, 6, Math.cos(a - 0.7) * 6);
    [0.3, 0.7, 0.92, 1.02, 1.09, 1.14, 1.19, 1.24, 1.3, 1.4, 1.7, 2.3, 2.95, 3.2, 3.5, 3.85].forEach((c, i) => { const q = batterLoop(c, 0.2); p.pose(q.pose); hold(0, q); back(i, 0, [0.42, 0.12, 25]); put(i, 0, s, cam); });
  }
  { // 와인드업
    const s = new THREE.Scene(), key = sun(s), p = createPerson({ glove: true }); s.add(p.group); p.dress(kit([0.94, 0.006, 90], [0.33, 0.1, 262], [0.5, 0.19, 25], W, "1", 0.69)); await wait(120);
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), new THREE.MeshLambertMaterial({ color: "#f4f1ea" })); s.add(o);
    const cam = new THREE.PerspectiveCamera(25, 1, 0.1, 40), a = (28 * Math.PI) / 180, at = new THREE.Vector3(0, 1.12, 0.35); cam.position.set(at.x + Math.sin(a) * 4.6, at.y + 0.1, at.z + Math.cos(a) * 4.6); cam.lookAt(at); key.position.set(Math.sin(a - 0.7) * 6, 6, Math.cos(a - 0.7) * 6);
    const T = [0, 0.2, 0.34, 0.46, 0.57, 0.67, 0.76, 0.84, 0.91, 0.97, 1.05, 1.17, 1.4], end = windupPose(1.4, 0, 0), first = windupPose(0, 0, 0);
    for (let i = 0; i < FRAMES; i++) { const q = i < T.length ? windupPose(T[i], 0, 0) : mixPose(end, first, [0.35, 0.7, 0.93][i - T.length]); p.pose(q); o.visible = i < 10; o.position.set(...q.handR); back(i, 1, [0.5, 0.11, 255]); put(i, 1, s, cam); }
  }
  const lens = new THREE.PerspectiveCamera(30, 1, 0.1, 10); lens.position.z = 1 / Math.tan(Math.PI / 12);
  const rnd = Math.random; Math.random = () => 0.37;
  { // 불타는 공. 불길 두 장을 엇갈려 겹쳐 끊기지 않게 잇는다
    const s = new THREE.Scene(), im = createImpact(s), b = new THREE.Scene(); sun(b); const o = ball(); b.add(o); const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 40); cam.position.set(0, 0, 9.6);
    let t = 1;
    for (let i = 0; i < FRAMES; i++) {
      back(i, 2, [0.24, 0.05, 25]);
      for (const half of [0, 0.5]) { const k = (i / FRAMES + half) % 1; t += 5; im.tick(t, lens); im.hit(new THREE.Vector3(0, 0.12, 0), "flame", 1.25); im.tick(t + (0.05 + k * 0.6) * 0.55, lens); g.globalAlpha = Math.sin(Math.PI * k) ** 0.8; g.globalCompositeOperation = "lighter"; put(i, 2, s, lens); }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; o.rotation.set((i / FRAMES) * Math.PI * 2, 0.35, 0.3, "ZYX"); put(i, 2, b, cam);
    }
  }
  { // 불꽃놀이
    const s = new THREE.Scene(), im = createImpact(s), b = new THREE.Scene(); sun(b); const k = batOf("firework"), m = new THREE.Mesh(k.geometry, k.material), h = new THREE.Group(); m.position.y = -0.44; h.add(m); h.rotation.z = -0.7; h.position.y = -0.12; b.add(h); const cam = new THREE.PerspectiveCamera(12.5, 1, 0.1, 40); cam.position.set(0, 0, 4.4);
    let t = 1;
    for (let i = 0; i < FRAMES; i++) { back(i, 3, [0.25, 0.07, 275]); t += 5; im.tick(t, lens); im.hit(new THREE.Vector3(0, 0.2, 0), "firework", 1.15); im.tick(t + (0.03 + (i / FRAMES) * 0.95) * 0.55, lens); g.globalCompositeOperation = "lighter"; put(i, 3, s, lens); g.globalCompositeOperation = "source-over"; put(i, 3, b, cam); }
  }
  Math.random = rnd;
  return out;
}
