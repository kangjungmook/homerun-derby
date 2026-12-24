// 프로필 그림 열두 칸(src/assets/faces.webp)을 게임 속 선수와 장비로 찍는다. 개발 서버에서 연 화면이 이 파일을 불러 faces()가 주는 캔버스를 webp로 저장한다
// @ts-nocheck
import * as THREE from "/node_modules/.vite/deps/three.js";
import { BATTER, BATTER_HANDS, catcherPose, createPerson, peopleReady, windupPose, facePitcher } from "/src/view/people.ts";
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
    const s = new THREE.Scene(); light(s); const g = new THREE.Group(); s.add(g);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.62 })));
    const pt = (t) => new THREE.Vector3(0.75 * Math.sin(t) + 0.25 * Math.sin(3 * t), 0.75 * Math.cos(t) - 0.25 * Math.cos(3 * t), 0.866 * Math.cos(2 * t));
    const red = new THREE.MeshStandardMaterial({ color: "#b3261e", roughness: 0.5 });
    for (let i = 0; i < 108; i++) { const t = (i / 108) * Math.PI * 2, p = pt(t), d = pt(t + 0.01).sub(pt(t - 0.01)).normalize(), n = p.clone().normalize(), u = n.clone().cross(d);
      for (const k of [-1, 1]) { const a = p.clone().addScaledVector(d, -0.018), b = p.clone().addScaledVector(u, k * 0.085).addScaledVector(d, 0.03).normalize(); a.normalize();
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, a.distanceTo(b), 4, 8), red); m.position.copy(a.clone().add(b).multiplyScalar(0.503)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m); } }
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
