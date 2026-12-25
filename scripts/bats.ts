// 상점의 배트 그림(src/assets/bats.webp)과 타격 효과 그림(src/assets/powers.webp)을 게임 속 모습 그대로 찍는다. 배트를 더하거나 차례를 바꾸면 다시 찍는다
// 개발 서버에서 연 화면이 이 파일을 불러 rack()과 powers()가 주는 캔버스를 webp로 저장한다. BAT_IDS의 차례로 한 칸씩이다
// @ts-nocheck
import * as THREE from "/node_modules/.vite/deps/three.js";
import { BAT_IDS } from "/src/coins.ts";
import { createBats } from "/src/view/bat.ts";
import { createImpact, TINT } from "/src/view/impact.ts";

const strip = (w, h) => { const c = document.createElement("canvas"); [c.width, c.height] = [w * BAT_IDS.length, h]; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; return [c, g]; };

export async function rack(look = { deg: -53.5, x: 0.008, y: 0.006, size: 0.485, turn: 90 }) {
  await document.fonts.load('800 38px "Barlow Condensed"');
  const [W, H] = [196, 140], [out, g] = strip(W, H);
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W * 4, H * 4, false);
  const batOf = createBats(r), s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-look.size / 2, look.size / 2, (look.size / 2) * (H / W), (-look.size / 2) * (H / W), 0.1, 10);
  cam.position.z = 3;
  s.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5));
  const k = new THREE.DirectionalLight(0xfff4e4, 2.2); k.position.set(-3, 5, 6); s.add(k);
  BAT_IDS.forEach((id, i) => {
    const b = batOf(id), m = new THREE.Mesh(b.geometry, b.material), h = new THREE.Group();
    m.rotation.y = (look.turn * Math.PI) / 180; m.position.y = -0.64; h.add(m); h.rotation.z = (look.deg * Math.PI) / 180; h.position.set(look.x, look.y, 0); s.add(h);
    r.setClearColor(0, 0); r.render(s, cam); g.drawImage(r.domElement, i * W, 0, W, H); s.remove(h);
  });
  return out;
}

export async function powers() {
  const N = 176, [out, g] = strip(N, N);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(N * 2, N * 2, false); r.setClearColor("#0a1017", 1);
  const s = new THREE.Scene(), im = createImpact(s), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10); cam.position.z = 1.25 / Math.tan(Math.PI / 12);
  // 효과마다 가장 알아보기 쉬운 때
  const when = { moon: 0.3, dragon: 0.32, firework: 0.5, maple: 0.3, dokkaebi: 0.35, neon: 0.3, celadon: 0.3, honey: 0.3 };
  // 가루를 조금 흩뿌린다. 언제나 같은 그림이 나온다
  const at = (i) => (i * 0.618034) % 1;
  const rnd = Math.random; let t = 1; Math.random = () => 0.37;
  BAT_IDS.forEach((id, i) => {
    t += 5; im.tick(t, cam); im.hit(new THREE.Vector3(), id, 1); im.tick(t + (when[id] ?? 0.25) * 0.55, cam);
    r.render(s, cam); g.drawImage(r.domElement, i * N, 0, N, N);
    for (let n = 0; n < 34; n++) { const a = at(n * 3 + i) * 6.283, d = N * (0.26 + at(n + i * 5) * 0.22); g.globalAlpha = 0.25 + at(n + 4) * 0.5; g.fillStyle = TINT[id][n % 2].getStyle(); g.beginPath(); g.arc((i + 0.5) * N + Math.cos(a) * d, N / 2 + Math.sin(a) * d, 0.5 + at(n + 9) * 0.8, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  });
  Math.random = rnd;
  return out;
}
