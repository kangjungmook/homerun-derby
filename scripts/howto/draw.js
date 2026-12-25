// 풀스윙 치는 방법을 보여 주는 움직이는 그림. ?f=five 또는 ?f=combo로 열면 장면을 여러 칸으로 늘어놓는다. make.py가 찍어서 src/assets/how-*.webp로 만든다
import * as T from "three";
import { batterIdle, batterSwing, createPerson, mixBatter, peopleReady, smooth } from "/src/view/people.ts";
import { oklch } from "/src/view/color.ts";
const W = 720, H = 256, FPS = 20, COLS = 4, combo = new URLSearchParams(location.search).get("f") === "combo";
const SEC = combo ? 3.9 : 3.1, N = Math.round(SEC * FPS);
const HITS = [], LAST = combo ? 2.35 : 1.55, FULL = 2.05, FILL = 0.35, BEATS = combo ? [] : [0.45, 1.0];
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
const s = new T.Scene(), cam = new T.PerspectiveCamera(10.6, W / H, 0.1, 60), a = (34 * Math.PI) / 180;
const right = new T.Vector3(Math.sin(a), 0, -Math.cos(a)), look = new T.Vector3(-0.55, 1.24, 0).addScaledVector(right, 0.84);
cam.position.copy(look).add(new T.Vector3(Math.cos(a) * 7.2, 0.9, Math.sin(a) * 7.2)); cam.lookAt(look);
s.add(new T.HemisphereLight(0xffffff, 0x51604a, 1.7));
const key = new T.DirectionalLight(0xfff2de, 2.8); key.position.set(3, 6, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); key.shadow.bias = -0.002; s.add(key);
const rim = new T.DirectionalLight(0x9cc4ff, 2.2); rim.position.set(-5, 3, -3); s.add(rim);
const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshLambertMaterial({ color: "#1f5a2b" })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
s.fog = new T.Fog("#142036", 9, 24);
const p = createPerson({}); p.detail(true); s.add(p.group);
p.dress({ shirt: oklch(0.93, 0.006, 90), pants: oklch(0.36, 0.06, 258), under: oklch(0.31, 0.055, 258), cap: oklch(0.31, 0.055, 258), trim: oklch(0.68, 0.19, 42), number: "7" });
// 두 손에 쥔 폰. 진짜보다 조금만 크게 그린다. 앞면에는 게임 화면, 뒷면에는 카메라가 있다
const phone = new T.Group(), PW = 0.128, PH = 0.27, MID = 0.185;
const slab = (w, h, c) => { const q = new T.Shape(), x = w / 2, y = h / 2; q.moveTo(-x + c, -y); q.lineTo(x - c, -y); q.quadraticCurveTo(x, -y, x, -y + c); q.lineTo(x, y - c); q.quadraticCurveTo(x, y, x - c, y); q.lineTo(-x + c, y); q.quadraticCurveTo(-x, y, -x, y - c); q.lineTo(-x, -y + c); q.quadraticCurveTo(-x, -y, -x + c, -y); return q; };
const put = (geo, mat, z) => { const m = new T.Mesh(geo, mat); m.position.set(0, MID, z); phone.add(m); return m; };
put(new T.ExtrudeGeometry(slab(PW, PH, 0.022), { depth: 0.012, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 3 }), new T.MeshStandardMaterial({ color: "#1b1e25", roughness: 0.3, metalness: 0.3 }), -0.006).castShadow = true;
const art = await new T.ImageLoader().loadAsync("/src/assets/stress.webp"), pc = document.createElement("canvas"); pc.width = 236; pc.height = 512;
{ const c = pc.getContext("2d"), f = (col, y, h) => { c.fillStyle = col; c.fillRect(0, y, 236, h); };
  f("#1c3a78", 0, 190); f("#5b6f96", 150, 60); f("#3fae4c", 210, 180); f("#b8703f", 380, 132); c.drawImage(art, 0, 0, art.width / 4, art.height / 4, 18, 150, 200, 200);
  c.fillStyle = "#fff"; c.font = "76px call"; c.textAlign = "center"; c.fillText("20", 118, 100); c.fillStyle = "#0b0d12"; c.beginPath(); c.roundRect(84, 14, 68, 18, 9); c.fill(); }
const shot = new T.CanvasTexture(pc); shot.colorSpace = T.SRGBColorSpace;
const glass = new T.ShapeGeometry(slab(PW - 0.01, PH - 0.01, 0.018)); { const u = glass.attributes.uv, v = glass.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, v.getX(i) / (PW - 0.01) + 0.5, v.getY(i) / (PH - 0.01) + 0.5); }
put(glass, new T.MeshBasicMaterial({ map: shot, fog: false }), 0.0105);
s.add(phone);
const tex = await new T.TextureLoader().loadAsync("/src/assets/stress.webp"); tex.colorSpace = T.SRGBColorSpace; tex.repeat.set(1 / 4, 1 / 4);
const face = new T.Sprite(new T.SpriteMaterial({ map: tex, fog: false })); s.add(face);
const shade = new T.Mesh(new T.CircleGeometry(0.2, 32), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35 })); shade.rotation.x = -Math.PI / 2; s.add(shade);
await peopleReady(); await document.fonts.load("40px call"); await new Promise((f) => setTimeout(f, 300));
const out = document.createElement("canvas"); out.width = W * COLS; out.height = H * Math.ceil(N / COLS); document.body.append(out);
const g = out.getContext("2d"), AT = new T.Vector3(-0.12, 1.0, -0.12), tips = [];
const word = (t, x, y, size, k, color = "#fff") => { if (k <= 0) return; g.save(); g.translate(x, y); g.scale(k, k); g.font = `${size}px call`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = size / 5; g.strokeStyle = "#0d1522"; g.strokeText(t, 0, 0); g.fillStyle = color; g.fillText(t, 0, 0); g.restore(); };
const pop = (t, at, hold) => (t < at || t > at + hold ? 0 : 1 + 0.45 * Math.exp(-(t - at) * 14));
const px = (v) => { const q = v.clone().project(cam); return [(q.x / 2 + 0.5) * W, (0.5 - q.y / 2) * H]; };
/** 때리는 순간이 0인 시각마다 배트의 자리. 짧게 때리면 금방 제자리로 온다 */
function pose(t) {
  const idle = batterIdle(0.9 + Math.sin((t / SEC) * Math.PI * 2) * 0.1);
  let best = idle;
  for (const h of HITS) { const d = t - h; if (d > -0.15 && d < 0.2) best = mixBatter(idle, batterSwing(d < 0 ? -0.45 + (d + 0.15) * 3 : d * 2.6, 0.95, 0), d < 0 ? smooth((d + 0.15) / 0.1) : 1 - smooth((d - 0.02) / 0.18)); }
  const d = t - LAST;
  if (d > -0.3) { const w = batterSwing(d < 0 ? -1 + (d + 0.3) * 3.33 : Math.min(1.6, d * 5), 0.95, 0); best = mixBatter(w, idle, smooth((d - 0.75) / 0.6)); }
  return best;
}
for (let i = -6; i < N; i++) {
  const t = i / FPS, q = pose(t), since = t - LAST, hit = HITS.filter((h) => t >= h).length, near = HITS.findLast((h) => t >= h), dir = new T.Vector3(...q.dir).normalize();
  p.pose(q.pose); phone.position.set(...q.at); { const z = cam.position.clone().sub(phone.position).addScaledVector(dir, -cam.position.clone().sub(phone.position).dot(dir)).normalize(); phone.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(dir.clone().cross(z), dir, z)); }
  tips.push(phone.position.clone().addScaledVector(dir, 0.3)); if (tips.length > 5) tips.shift();
  if (i < 0) continue;
  // 공: 5구는 박자에 맞춰 날아오고, 연타는 앞에 떠 있다
  let size = combo ? 0.52 : 0.4, row = combo ? 2 : 0, flat = 0, turn = 0, show = true;
  if (since >= 0) { const k = since; row = 3; face.position.copy(AT).addScaledVector(right, k * 4.6).add(new T.Vector3(0, k * 2.6 - k * k * 0.9, 0)); turn = -k * 9; flat = Math.exp(-k * 16); show = k < 1.1; }
  else if (combo) { const e = near === undefined ? 1 : t - near, k = Math.exp(-e * 11); face.position.copy(AT).addScaledVector(right, 0.12 + 0.3 * k * Math.sin(Math.min(1, e * 12) * 1.6)); face.position.y += 0.03 * Math.sin((t / SEC) * Math.PI * 4); flat = near === undefined ? 0 : k; turn = -0.35 * k; if (t < 0.25) face.position.y += (0.25 - t) * 5; }
  else { const k = (LAST - t) / 1.3; show = k < 1; face.position.copy(AT).addScaledVector(right, k * 3.5); face.position.y += 0.5 * k * (1 - k); }
  face.visible = shade.visible = show; tex.offset.set(0, 1 - (row + 1) / 4); face.scale.set(size * (1 + 0.35 * flat), size * (1 - 0.3 * flat), 1); face.material.rotation = turn;
  shade.position.set(face.position.x, 0.01, face.position.z); shade.scale.setScalar(size * 1.6);
  r.render(s, cam);
  const X = (i % COLS) * W, Y = Math.floor(i / COLS) * H;
  g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.translate(X, Y);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#0d1626"); sky.addColorStop(1, "#24406a"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.drawImage(r.domElement, 0, 0);
  // 폰이 지나간 자리
  for (let k = 1; k < tips.length; k++) { const [a, b] = [px(tips[k - 1]), px(tips[k])]; if (tips[k].distanceTo(tips[k - 1]) < 0.1) continue; g.strokeStyle = `rgba(255,150,70,${0.16 * k})`; g.lineWidth = 3.5 * k; g.lineCap = "round"; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  const bang = since >= 0 ? since : near === undefined ? 9 : t - near;
  if (bang < 0.16) { const [x, y] = px(AT), big = since >= 0 ? 1 : 0.6; g.strokeStyle = `rgba(255,226,120,${1 - bang * 5})`; g.lineWidth = 6 * big; for (let k = 0; k < 11; k++) { const w = (k / 11) * Math.PI * 2 + 0.2, l = (44 + bang * 330) * big; g.beginPath(); g.moveTo(x + Math.cos(w) * l, y + Math.sin(w) * l); g.lineTo(x + Math.cos(w) * l * 1.45, y + Math.sin(w) * l * 1.45); g.stroke(); } }
  const cx = 540;
  if (combo) {
    const v = Math.min(1, Math.max(0, (t - FILL) / (FULL - FILL))), on = t >= FULL;
    if (since < 0.12) { // 차오르는 힘
      word(on ? "띵" : "가만히", cx, 74, on ? 76 : 52, on ? pop(t, FULL, 0.6) : 1, on ? "#ffd84a" : "#fff");
      g.save(); g.translate(cx, 150); g.transform(1, 0, -0.12, 1, 0, 0); g.fillStyle = "#0d1522"; g.strokeStyle = on ? "#ffd84a" : "#fff"; g.lineWidth = 4; g.beginPath(); g.roundRect(-130, -19, 260, 38, 9); g.fill(); g.stroke();
      g.fillStyle = on ? "#ffd84a" : "#ff6b2c"; g.beginPath(); g.roundRect(-123, -12, 246 * v, 24, 5); g.fill(); g.restore();
    } else word("휘두르기", cx, 74, 60, pop(t, LAST, 1.3), "#ff7a2f");
  }
  else { BEATS.forEach((b) => word("딱", cx, 62, 66, pop(t, b, 0.42))); word("휘두르기", cx, 172, 60, pop(t, LAST, 1.05), "#ff7a2f"); }
  g.restore();
}
document.title = "done";
