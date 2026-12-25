// 후원 창의 컵 그림(src/assets/give.webp)을 만든다. 개발 서버를 켜고 node scripts/give/shot.mjs
import * as T from "/node_modules/three/build/three.module.js";
const W = 1200, H = 900, cv = document.createElement("canvas");
document.body.append(cv);
const r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H); r.setClearColor(0, 0); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
const s = new T.Scene(), cam = new T.PerspectiveCamera(20, W / H, .1, 60);
cam.position.set(0, 2.1, 13.2); cam.lookAt(0, .02, 0);
const M = (color, o = {}) => new T.MeshPhysicalMaterial({ color, roughness: .5, clearcoat: .2, ...o });
const put = (g, geo, m, p = [0, 0, 0], q = [0, 0, 0], k = [1, 1, 1]) => { const x = new T.Mesh(geo, m); x.position.set(...p); x.rotation.set(...q); x.scale.set(...k); x.castShadow = x.receiveShadow = true; g.add(x); return x; };
const spin = (pts) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 96);
const white = M("#f7f1e6", { roughness: .6 }), red = M("#cf3a2c", { roughness: .6 }), dark = M("#2a211e", { roughness: .4, clearcoat: .5 });

// 컵: 하얀 종이컵에 주황 띠, 띠에는 로고
const cup = new T.Group(), rad = (y) => .72 + (y + 1.1) * .13;
put(cup, spin([[0, -1.1], [.7, -1.1], [.72, -1.06], [rad(.95), .95]]), white);
const logo = await new T.TextureLoader().loadAsync("/src/assets/jungmook.webp");
logo.colorSpace = T.SRGBColorSpace; logo.anisotropy = 8;
put(cup, spin([[rad(-.62) + .012, -.62], [rad(-.62) + .035, -.6], [rad(.5) + .035, .48], [rad(.5) + .012, .5]]), M("#ff5a36", { roughness: .75 }));
{ // 로고를 띠의 곡면에 맞춰 붙인다
  const n = 24, w = .92, geo = new T.PlaneGeometry(w, w, n, n), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) - .06, R = rad(y) + .042, a = p.getX(i) / R; p.setXYZ(i, Math.sin(a) * R, y, Math.cos(a) * R); }
  geo.computeVertexNormals();
  put(cup, geo, new T.MeshStandardMaterial({ map: logo, transparent: true, roughness: .7 })).castShadow = false;
}
// 뚜껑
put(cup, spin([[rad(.95) + .06, .9], [rad(.95) + .09, .94], [rad(.95) + .09, 1.02], [rad(.95) - .01, 1.08], [rad(.95) - .06, 1.26], [rad(.95) - .12, 1.3], [rad(.95) - .2, 1.24], [0, 1.24]]), dark);
put(cup, new T.CapsuleGeometry(.045, .16, 6, 12), M("#0d0a09"), [0, 1.245, .62], [0, 0, Math.PI / 2], [1, 1, .6]);
cup.position.set(-.38, .05, 0); cup.rotation.set(0, .16, .07); s.add(cup);

// 컵에 기댄 야구공
const ball = new T.Group();
put(ball, new T.SphereGeometry(.62, 96, 64), white);
const seam = (t) => { const a = .4, b = Math.PI / 2 - a, x = Math.cos(t) * a, u = new T.Vector3(Math.sin(Math.PI / 2 - (Math.PI / 2 - a) * Math.cos(t)) * Math.cos(t / 2 + a * Math.sin(2 * t)), Math.sin(Math.PI / 2 - b * Math.cos(t)) * Math.sin(t / 2 + a * Math.sin(2 * t)), Math.cos(Math.PI / 2 - b * Math.cos(t))); return u.normalize(); };
const N = 104;
for (let i = 0; i < N; i++) {
  const t = i / N * 4 * Math.PI, p = seam(t), f = seam(t + .01).sub(p).normalize(), side = new T.Vector3().crossVectors(p, f).normalize();
  for (const d of [-1, 1]) {
    const dir = side.clone().multiplyScalar(d).addScaledVector(f, .75).normalize(), at = p.clone().addScaledVector(side, d * .062).normalize().multiplyScalar(.622);
    const m = put(ball, new T.CapsuleGeometry(.011, .06, 4, 8), red, at.toArray()); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
  }
}
ball.position.set(.92, -.52, .5); ball.rotation.set(.5, -.5, .9); s.add(ball);

const floor = new T.Mesh(new T.PlaneGeometry(20, 20), new T.ShadowMaterial({ opacity: .42 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.13; floor.receiveShadow = true; s.add(floor);
s.add(new T.HemisphereLight("#ffffff", "#6a5a50", 1.5));
const k = new T.DirectionalLight("#fff3e0", 3.1); k.position.set(-3, 6, 5); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); k.shadow.bias = -.0006; k.shadow.normalBias = .02; k.shadow.radius = 6; s.add(k);
const rim = new T.DirectionalLight("#a9c8ff", 2.4); rim.position.set(4, 2, -3); s.add(rim);
r.render(s, cam);
document.title = "done";
