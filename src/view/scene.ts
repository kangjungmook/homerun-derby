import * as THREE from "three";
import type { BatKind, Config } from "../config";
import { oklch } from "./color";
import { createFielders } from "./fielders";
import { batterEnter, batterIdle, batterLoop, batterSwing, catcherIdle, createPerson, pitcherPose, place, type Kit } from "./people";
import { createFx } from "./fx";
import { forearmGeometry, gripGeometry, placeHand } from "./hands";
import type { Bases } from "../sim/field";
import { createRunners } from "./runners";
import { buildStadium } from "./stadium";

const HOME_POS = new THREE.Vector3(0, 1.58, 3.2);
const HOME_LOOK = new THREE.Vector3(0, 0.45, -18.44);
const HOME_FOV = 46;
/** 메인 화면의 배경. derby 휘두르는 타자, real 마주 선 투수, rank 전광판 */
export type Backdrop = "derby" | "real" | "rank";
export type View = "batter" | "pitcher" | "enter" | Backdrop;
// 투수 시점은 센터 쪽 중계 카메라처럼 멀리서 당겨 찍는다
const VIEWS = {
  batter: { pos: HOME_POS, look: HOME_LOOK, fov: HOME_FOV, near: 0.05 },
  pitcher: { pos: new THREE.Vector3(0, 10, -110), look: new THREE.Vector3(0.12, -0.5, 0), fov: 2.95, near: 5 },
  // 타석으로 들어서는 타자의 등 뒤
  enter: { pos: new THREE.Vector3(-2.5, 1.45, 4.6), look: new THREE.Vector3(-0.85, 1.05, -1), fov: 40, near: 0.05 },
  derby: { pos: new THREE.Vector3(1.75, 0.55, 2.3), look: new THREE.Vector3(-0.95, 0.55, -0.2), fov: 46, near: 0.05 },
  real: { pos: new THREE.Vector3(1.6, 1, -15.2), look: new THREE.Vector3(0.45, 1.02, -19.6), fov: 29, near: 0.05 },
  rank: { pos: new THREE.Vector3(0, 7, 22), look: new THREE.Vector3(0, 14, -164), fov: 30, near: 0.5 },
};
const HITTERS = ["7", "8", "10", "25", "3", "13", "22", "34", "5"]; // 타순대로의 등번호
const SKINS = [0.67, 0.6, 0.71, 0.52, 0.66, 0.63, 0.69, 0.57, 0.65];
const FIT_ASPECT = 390 / 844; // 좌우 폭을 맞춘 기준 화면
const SWEET = 0.68; // m, 노브에서 배트 중심까지
const TRAIL = 44;
const FAR = new THREE.Vector3(0, -999, 0);

/** [노브에서의 거리에 따른 반지름, 높이]와 몸통색. 모두 노브가 원점, +y로 뻗는다 */
const HANDLE = [[0, 0], [0.026, 0], [0.026, 0.018], [0.0125, 0.035], [0.0125, 0.285], [0.0128, 0.295], [0.0135, 0.34], [0.02, 0.45]];
const BARREL = [[0.031, 0.6], [0.033, 0.7], [0.032, 0.82], [0.02, 0.85], [0, 0.852]];
const BAT_LOOK: Record<BatKind, { barrel: number[][]; color: [number, number, number]; shine: number }> = {
  standard: { barrel: BARREL, color: [0.7, 0.085, 70], shine: 60 },
  light: { barrel: [[0.029, 0.6], [0.0305, 0.7], [0.03, 0.82], [0.018, 0.85], [0, 0.848]], color: [0.83, 0.05, 85], shine: 40 },
  heavy: { barrel: [[0.032, 0.58], [0.0335, 0.7], [0.0335, 0.84], [0.022, 0.87], [0, 0.872]], color: [0.38, 0.06, 45], shine: 90 },
  torpedo: { barrel: [[0.032, 0.56], [0.0335, 0.64], [0.0325, 0.7], [0.027, 0.78], [0.021, 0.83], [0.012, 0.848], [0, 0.852]], color: [0.6, 0.1, 55], shine: 60 },
  metal: { barrel: BARREL, color: [0.78, 0.012, 250], shine: 160 },
};
function batGeometry(kind: BatKind) {
  const profile = [...HANDLE, ...BAT_LOOK[kind].barrel];
  const g = new THREE.LatheGeometry(profile.map(([x, h]) => new THREE.Vector2(x, h)), 24);
  const pos = g.getAttribute("position");
  const wood = oklch(...BAT_LOOK[kind].color);
  const tape = oklch(0.27, 0.012, 60);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) (pos.getY(i) < 0.29 ? tape : wood).toArray(colors, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

function ballTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f3f1ea";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#a8322c";
  g.lineWidth = 5;
  for (const phase of [0, Math.PI]) {
    g.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const y = 64 + 34 * Math.sin((x / 256) * Math.PI * 4 + phase) * 0.6 + (phase ? 22 : -22);
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createScene(canvas: HTMLCanvasElement, cfg: Config) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 0.05, 900);
  const stadium = buildStadium(scene, cfg.park);

  scene.add(new THREE.HemisphereLight(oklch(0.95, 0.01, 250), oklch(0.45, 0.04, 120), 1.9));
  const sun = new THREE.DirectionalLight(oklch(0.98, 0.01, 90), 2.2);
  sun.position.set(-4, 10, 6);
  scene.add(sun);

  // 선수들. 투수가 공을 놓는 손이 투구 궤적의 시작점과 겹치도록 세운다
  const RUBBER = { x: 0.45, z: -cfg.pitch.distance - 1.56 };
  const pitcher = createPerson({ glove: true });
  const batter = createPerson({ helmet: true });
  const catcher = createPerson({ glove: true, helmet: true, mask: true });
  const fielders = createFielders(scene, pitcher, catcher);
  const runners = createRunners(scene, batter, cfg);
  for (const who of [pitcher, batter, catcher]) scene.add(who.group);
  const KITS: Kit[] = [
    { shirt: oklch(0.93, 0.006, 90), pants: oklch(0.92, 0.006, 90), under: oklch(0.4, 0.11, 25), cap: oklch(0.4, 0.12, 25), trim: oklch(0.42, 0.13, 25), number: "11" },
    { shirt: oklch(0.38, 0.06, 255), pants: oklch(0.8, 0.008, 255), under: oklch(0.3, 0.045, 258), cap: oklch(0.31, 0.055, 258), trim: oklch(0.92, 0.01, 90), number: "7" },
  ];

  // 공, 잔상, 바닥 그림자
  const R = cfg.physics.ballRadius;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), new THREE.MeshLambertMaterial({ map: ballTexture(), emissive: oklch(0.45, 0, 0) }));
  const trail = new THREE.InstancedMesh(
    new THREE.SphereGeometry(R, 8, 6),
    new THREE.MeshBasicMaterial({ color: oklch(0.92, 0.01, 90), transparent: true, opacity: 0.2, depthWrite: false }), TRAIL,
  );
  trail.frustumCulled = false;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: oklch(0.18, 0.01, 140), transparent: true, opacity: 0.45, depthWrite: false }),
  );
  scene.add(ball, trail, shadow);
  const trailPts: THREE.Vector3[] = [];
  /** 멀리서도 보이도록 화면상 최소 크기를 보장한다 */
  let big = 0; // 타구를 쫓는 동안 1. 멀리 간 공이 사람이나 담장만 해 보이지 않게 줄이고, 대신 꼬리로 보이게 한다
  const seen = (p: THREE.Vector3) => Math.max(1, (p.distanceTo(camera.position) * (0.0052 - 0.0015 * big) * Math.min(1, camera.fov / HOME_FOV)) / R);

  const bat = new THREE.Mesh(
    batGeometry("standard"), new THREE.MeshPhongMaterial({ vertexColors: true, specular: oklch(0.5, 0.02, 80), shininess: 60 }),
  );
  scene.add(bat);
  const heldBat = new THREE.Mesh(bat.geometry, bat.material);
  batter.group.add(heldBat);
  // 1인칭으로 보이는 타자의 장갑과 팔
  const skin = new THREE.MeshLambertMaterial({ vertexColors: true });
  const [grip, forearm] = [gripGeometry(), forearmGeometry()];
  // 아래가 왼손, 위가 오른손
  const palms = [-1, 1].map((side) => {
    const m = new THREE.Mesh(grip, skin);
    m.scale.x = side;
    const a = new THREE.Mesh(forearm, skin);
    scene.add(m, a);
    return { m, a };
  });
  const ELBOWS = [new THREE.Vector3(-0.56, 0.5, 2.1), new THREE.Vector3(-0.86, 0.62, 2.1)];
  const REST_AT = new THREE.Vector3(-0.24, 0.76, 1.15); // 준비 자세의 손 위치
  const UP = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();

  // 조준점과 스트라이크 존
  const hud = new THREE.MeshBasicMaterial({ color: oklch(0.97, 0.01, 90), transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide });
  const aim = new THREE.Group();
  aim.add(new THREE.Mesh(new THREE.RingGeometry(0.06, 0.072, 48), hud), new THREE.Mesh(new THREE.CircleGeometry(0.009, 16), hud));
  const Z = cfg.zone;
  const zone = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      [-Z.halfWidth, Z.low], [Z.halfWidth, Z.low],
      [Z.halfWidth, Z.high], [-Z.halfWidth, Z.high],
    ].map(([x, h]) => new THREE.Vector3(x, h, 0))),
    new THREE.LineBasicMaterial({ color: oklch(0.95, 0.01, 90), transparent: true, opacity: 0.35, depthTest: false }),
  );
  aim.renderOrder = zone.renderOrder = 5;
  scene.add(aim, zone);
  // 손가락이 지나간 길. 공의 어디를 지났는지 눈으로 남긴다
  const SWIPE = 32;
  const swipe = new THREE.Line(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(SWIPE * 3), 3)),
    new THREE.LineBasicMaterial({ color: oklch(0.97, 0.01, 90), transparent: true, opacity: 0.7, depthTest: false }),
  );
  swipe.frustumCulled = swipe.visible = false;
  swipe.renderOrder = 5;
  scene.add(swipe);
  const meter = new THREE.Mesh(
    new THREE.RingGeometry(0.093, 0.105, 48),
    new THREE.MeshBasicMaterial({ color: oklch(0.7, 0.19, 42), transparent: true, depthTest: false, side: THREE.DoubleSide }),
  );
  meter.renderOrder = 6;
  meter.visible = false;
  scene.add(meter);
  // 던질 공이 지나갈 길. 점 사이는 1/60초라, 느린 공일수록 촘촘하다
  const DOTS = 48;
  const route = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: oklch(0.7, 0.19, 42), transparent: true, opacity: 0.95, depthTest: false }), DOTS,
  );
  route.frustumCulled = false;
  route.renderOrder = 4;
  route.visible = false;
  scene.add(route);
  let routePts: number[] = [];

  const fx = createFx(scene);
  const trailMat = trail.material as THREE.MeshBasicMaterial;

  const look = HOME_LOOK.clone();
  const want = new THREE.Vector3();
  let following = false;
  let view: View = "batter";
  let shake = 0;
  let punch = 0;
  let near: THREE.Vector3 | null = null; // 슬로모션 때 다가가 볼 지점
  let lift = 0; // 홈런 뒤 불꽃이 보이게 시선을 올리는 높이 (m)
  let pixelRatio = Math.min(devicePixelRatio, 2);
  let time = 0;
  let drift = 0; // 메인 화면 카메라가 천천히 도는 시간 (s)
  let drifting = true;

  let wind = 0; // 투구 동작의 진행 (0 준비, 1 공을 놓는 순간)
  let held = false; // 투수가 공을 쥐고 있는가
  let rival: number | null = null; // 상대 타자의 스윙 (-1 준비, 0 맞는 순간). null이면 기다린다
  let rivalY = 0.8;
  let entering = Infinity; // 다음 타자가 걸어 나온 뒤 흐른 시간 (s)
  let order = 0; // 타순 0~8
  let kitOf: 0 | 1 = 0; // 던지는 쪽의 옷
  const mitt = new THREE.Vector2(0, 0.8);
  const mittAt = mitt.clone();
  /** 선수들은 매 프레임 살아 움직인다 */
  const act = (dt: number) => {
    if (following && wind >= 1) wind = Math.min(wind + dt, 3); // 던진 뒤 자세를 고쳐 선다
    const p = pitcherPose(wind, RUBBER.x, RUBBER.z, time);
    if (!fielders.busy(7)) pitcher.pose(p);
    if (held) {
      ball.visible = true;
      ball.position.set(...p.handR);
      ball.scale.setScalar(view === "batter" ? seen(ball.position) * 0.8 : 1);
    }
    const crouch = wind > 0.6 && wind < 1.8 ? 1 : 0.35;
    const kept = fielders.act(dt, time, ball.position, crouch);
    const ran = runners.act(time, crouch);
    if (kept) {
      ball.position.copy(kept);
      ball.scale.setScalar(seen(kept) * 0.7);
      shadow.visible = false;
    }
    // 치는 사람의 눈으로 볼 때는 타자와 포수가 보이지 않는다. 카메라가 떠오르면 나타난다
    catcher.group.visible = view === "pitcher" || view === "enter" || (following && camera.position.y > 2.4);
    batter.group.visible = catcher.group.visible || view === "derby";
    if (!batter.group.visible) return;
    heldBat.visible = !ran; // 달릴 때는 배트를 놓는다
    if (!fielders.busy(8)) {
      mittAt.lerp(mitt, 1 - Math.exp(-dt * 12));
      catcher.pose(catcherIdle(mittAt.x, mittAt.y, time));
    }
    if (ran) return;
    entering += dt;
    const b = view === "derby" ? batterLoop(drifting ? drift : 2, time) : batterEnter(entering, time) ?? (following ? batterSwing(1.6, rivalY, time) : rival === null ? batterIdle(time) : batterSwing(rival, rivalY, time));
    batter.pose(b.pose);
    heldBat.position.set(...b.at);
    heldBat.quaternion.setFromUnitVectors(UP, dir.set(...b.dir).normalize());
  };
  const hitter = (n: number): Kit => ({ ...KITS[1 - kitOf], number: HITTERS[n], skin: oklch(SKINS[n], 0.065, 58) });
  const dress = (pitcherKit: 0 | 1) => {
    kitOf = pitcherKit;
    const field = KITS[pitcherKit];
    pitcher.dress(field);
    fielders.dress(field);
    batter.dress(hitter(order));
    catcher.dress({ ...field, shirt: field.cap, number: "2" });
  };
  dress(0);

  // 달리는 주자를 비추는 작은 창. 자리와 테두리는 화면(.pip)이 정하고, 그 안을 여기서 그린다
  const pips = [...document.querySelectorAll<HTMLElement>(".pip")].map((el) => ({ el, cam: new THREE.PerspectiveCamera(20, 1, 1, 400), at: new THREE.Vector3(0, -99, 0) }));
  let watch = false;
  const drawPips = (dt: number) => {
    pips.forEach(({ el, cam, at }, i) => {
      const m = watch && following && camera.position.y > 5 ? runners.moving[i] : undefined;
      if (el.hidden === !!m) el.hidden = !m;
      if (!m) return void at.setY(-99);
      const a = (m.deg * Math.PI) / 180;
      want.set(m.x + Math.sin(a) * 0.8, 1, m.z + Math.cos(a) * 0.8); // 뛰는 쪽을 조금 더 보여 준다
      at.lerp(want, at.distanceTo(want) > 5 ? 1 : 1 - Math.exp(-dt * 8));
      const [w, h] = [el.clientWidth, el.clientHeight];
      cam.position.set(at.x * 0.3, 7, 14);
      cam.aspect = w / h;
      cam.fov = (Math.atan(1.3 / cam.position.distanceTo(at)) * 360) / Math.PI;
      cam.updateProjectionMatrix();
      cam.lookAt(at);
      if (el.lastElementChild!.textContent !== m.name) el.lastElementChild!.textContent = m.name;
      const box = [el.offsetLeft + el.clientLeft, canvas.clientHeight - el.offsetTop - el.clientTop - h, w, h] as const;
      renderer.setViewport(...box);
      renderer.setScissor(...box);
      renderer.setScissorTest(true);
      renderer.render(scene, cam);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
  };

  let fit = 1;
  const resize = () => {
    renderer.setPixelRatio(pixelRatio);
    // 창 크기가 아니라 캔버스가 실제로 차지한 크기를 쓴다. 인앱 브라우저는 주소창 때문에 둘이 다르다
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 기준보다 길쭉한 폰에서도 좌우가 잘리지 않게 그만큼 물러선다
    fit = Math.min(1, camera.aspect / FIT_ASPECT);
    camera.zoom = fit;
    // 가로로 눕힌 폰은 오른쪽 판(style.css의 46%, 최대 400px)이 덮는 만큼 장면을 왼쪽으로 민다
    if (h <= 520 && w > h && view !== "batter" && view !== "enter") camera.setViewOffset(w, h, Math.min(w * 0.46, 400) / 2, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    renderer,
    board: stadium.board,
    /** 조준면(z = 0)에서 화면 1px이 몇 m인지 */
    metersPerPx: () => (2 * Math.abs(VIEWS[view].pos.z) * Math.tan((VIEWS[view].fov * Math.PI) / 360)) / fit / canvas.clientHeight,
    /** 1대1 대결: 던지는 쪽의 옷을 정하고 시점을 바꾼다 */
    setPlayers(pitcherKit: 0 | 1, v: View) {
      route.visible = false;
      rival = null;
      stadium.showCrowd(v === "batter");
      fielders.show(v === "batter"); // 센터 쪽 카메라에는 잡히지 않는다
      runners.show(v === "batter");
      dress(pitcherKit);
      view = v;
      resize();
    },
    /** 메인 화면 또는 혼자 치는 타석 */
    setAlone(v: "batter" | Backdrop) {
      stadium.showCrowd(true);
      fielders.show(true);
      runners.show(true);
      order = 0;
      entering = Infinity;
      dress(0);
      wind = 0;
      held = meter.visible = route.visible = false;
      if (v !== view) drift = 0;
      rival = null;
      view = v;
      resize();
    },
    /** 다음 타자(타순 0~8)가 걸어 들어온다. show면 카메라가 등 뒤에서 지켜본다 */
    enter(n: number, show: boolean) {
      order = n;
      dress(kitOf);
      entering = 0;
      if (show) this.setView("enter");
    },
    /** 옷과 선수는 그대로 두고 카메라만 옮긴다 */
    setView(v: View) {
      view = v;
      if (v !== "enter") entering = Infinity;
      resize();
      this.follow(false);
    },
    drift(on: boolean) {
      drifting = on;
      stadium.crowd.uMove.value = on ? 1 : 0;
    },
    hero: stadium.hero,
    ribbon: stadium.ribbon,
    /** t: 0 준비, 1 공을 놓는 순간 */
    setPitcher(t: number) {
      wind = t;
      held = t < 1;
    },
    /** 투수 쪽에서 보는 상대 타자의 스윙 */
    swingRival(u: number | null, h = 0.8) {
      rival = u;
      rivalY = h;
    },
    /** k: 1이면 원이 조준점과 겹친다. null이면 숨긴다 */
    setMeter(x: number, h: number, k: number | null) {
      meter.visible = k !== null;
      meter.position.set(x, h, 0);
      if (k !== null) meter.scale.setScalar(k);
      mitt.set(x, h);
    },
    /** 투수에게 보여 줄 공의 길. path는 1/240초마다의 위치, end는 홈에 닿는 스텝. null이면 숨긴다 */
    setRoute(path: number[] | null, end = 0) {
      route.visible = path !== null;
      if (path) routePts = Array.from({ length: Math.min(DOTS, Math.floor(end / 4) + 1) }, (_, i) => path.slice(i * 12, i * 12 + 3)).flat();
    },
    /** 화면의 자리(px)가 홈플레이트 면(z = 0)의 어디인지 */
    toPlate(px: number, py: number): [number, number] {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const v = VIEWS.batter;
      const k = (2 * Math.abs(v.pos.z) * Math.tan((v.fov * Math.PI) / 360)) / fit / height;
      want.set(0, 0.81, 0).project(camera); // 카메라가 살짝 내려다보므로 가운데 높이를 기준으로 잰다
      return [(px - left - ((want.x + 1) / 2) * width) * k, 0.81 - (py - top - ((1 - want.y) / 2) * height) * k];
    },
    setSwipe(path: { x: number; y: number }[] | null) {
      swipe.visible = path !== null && path.length > 1;
      if (!path) return;
      const p = swipe.geometry.attributes.position as THREE.BufferAttribute;
      const pts = path.slice(-SWIPE);
      pts.forEach((q, i) => p.setXYZ(i, q.x, q.y, 0));
      p.needsUpdate = true;
      swipe.geometry.setDrawRange(0, pts.length);
    },
    setAim(x: number, h: number, visible: boolean) {
      aim.position.set(x, h, 0);
      aim.scale.setScalar(view === "pitcher" ? 1.4 : 1);
      zone.material.opacity = view === "pitcher" ? 0.8 : 0.6;
      zone.visible = visible;
      aim.visible = visible && view === "pitcher"; // 타자는 조준점 없이 공만 보고 친다
    },
    setBall(x: number, h: number, z: number, spin = 0) {
      held = false;
      ball.visible = shadow.visible = true;
      ball.position.set(x, h, z);
      ball.rotation.x = spin;
      ball.scale.setScalar(seen(ball.position));
      shadow.position.set(x, 0.015, z);
      shadow.scale.setScalar(R * ball.scale.x * 1.3);
      trailPts.unshift(ball.position.clone());
      trailPts.length = Math.min(trailPts.length, following ? TRAIL : TRAIL / 2);
    },
    hideBall() {
      held = false;
      ball.visible = shadow.visible = false;
      trailPts.length = 0;
    },
    clearTrail: () => void (trailPts.length = 0),
    /** 수비수들이 타구를 쫓는다 */
    play: fielders.play,
    /** 루에 선 주자. who는 루마다의 타순(0~8) */
    setRunners: (bases: Bases, who: number[] = []) => runners.set(bases, who.map((n) => hitter(Math.max(0, n)))),
    run: runners.run,
    /** 달리는 주자를 작은 창으로 보일지 */
    watchRunners: (on: boolean) => void (watch = on),
    setPlay(ms: number) {
      fielders.setTime(ms);
      runners.setTime(ms);
    },
    fx,
    ballAt: () => ball.position,
    /** 화면을 순간적으로 당겼다 놓는다 */
    punch: (amount: number) => void (punch = amount),
    /** u: -2 끝까지 모음, -1 준비, 0 타격 순간, 그 뒤 팔로스루 */
    setBat(u: number, x: number, h: number, z: number, visible = true) {
      bat.visible = visible;
      for (const p of palms) p.m.visible = p.a.visible = visible;
      if (!visible) return;
      const load = Math.min(1, Math.max(0, -1 - u));
      const k = Math.min(Math.max(u, -1), 1.6);
      const ease = k < 0 ? -((-k) ** 1.6) : 1 - (1 - k / 1.6) ** 2;
      const yaw = k < 0 ? ease * 2.2 - load * 0.55 : ease * 2.6;
      const lift = k < 0 ? -ease * 1.12 + load * 0.2 : ease * 0.55;
      dir.set(Math.cos(yaw) * Math.cos(lift), Math.sin(lift) - 0.12 * (1 + Math.min(ease, 0)), -Math.sin(yaw) * Math.cos(lift)).normalize();
      // 타격 순간에 배트 중심이 정확히 (x, h, z)에 온다
      bat.position.set(x - SWEET * 0.99, h + SWEET * 0.12, z);
      if (k < 0) bat.position.lerp(REST_AT, (-k) ** 1.3);
      bat.position.x -= load * 0.05;
      bat.position.y -= load * 0.05;
      bat.position.z += load * 0.1;
      if (k <= -1) bat.position.y += Math.sin(time * 2.2) * 0.006;
      bat.quaternion.setFromUnitVectors(UP, dir);
      palms.forEach(({ m, a }, i) => placeHand(m, a, want.copy(bat.position).addScaledVector(dir, 0.078 + i * 0.088), dir, ELBOWS[i]));
    },
    /**
     * 공이 홈을 지나는 순간을 포수 뒤에서 찍어 to에 그린다. bat은 스윙한 조준점.
     * 본 화면의 한쪽에 그린 뒤 복사하므로, 같은 프레임의 render보다 먼저 불러야 한다
     */
    snapshot(to: HTMLCanvasElement, x: number, h: number, swing: { x: number; y: number } | null) {
      const w = Math.min(to.clientWidth, canvas.clientWidth);
      const tall = Math.min(to.clientHeight, canvas.clientHeight);
      if (!w || !tall) return;
      const cam = new THREE.PerspectiveCamera(23.5, w / tall, 0.1, 900);
      cam.position.set(-0.22, 1.2, 4.2);
      cam.lookAt(-0.22, 0.84, 0);
      cam.updateMatrixWorld();
      const off = [bat, trail, aim, zone, swipe, meter, route, pitcher.group, catcher.group, ...palms.flatMap((p) => [p.m, p.a])];
      const was = [ball, shadow, batter.group, heldBat, ...off].map((o) => [o, o.visible] as const);
      const keep = { p: ball.position.clone(), s: ball.scale.clone(), r: ball.rotation.x, g: shadow.position.clone() };
      for (const o of off) o.visible = false;
      ball.visible = shadow.visible = batter.group.visible = heldBat.visible = true;
      ball.position.set(x, h, 0.1);
      ball.scale.setScalar(1.15);
      ball.rotation.x = 0.6;
      shadow.position.set(x, 0.015, 0.1);
      const b = swing ? batterSwing(0, swing.y, time) : batterIdle(time);
      const side = swing ? swing.x : 0;
      batter.pose(place(b.pose, side, 0, 0));
      heldBat.position.set(b.at[0] + side, b.at[1], b.at[2]);
      heldBat.quaternion.setFromUnitVectors(UP, dir.set(...b.dir).normalize());
      stadium.showCrowd(true);
      renderer.setViewport(0, 0, w, tall);
      renderer.setScissor(0, 0, w, tall);
      renderer.setScissorTest(true);
      renderer.render(scene, cam);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);

      const r = Math.max(2, pixelRatio);
      [to.width, to.height] = [w * r, tall * r];
      const g = to.getContext("2d")!;
      g.drawImage(canvas, 0, canvas.height - tall * pixelRatio, w * pixelRatio, tall * pixelRatio, 0, 0, to.width, to.height);
      g.scale(r, r);
      const px = (a: number, c: number) => {
        want.set(a, c, 0).project(cam);
        return [((want.x + 1) / 2) * w, ((1 - want.y) / 2) * tall] as const;
      };
      const [l, t] = px(-Z.halfWidth, Z.high);
      const [q, d] = px(Z.halfWidth, Z.low);
      g.fillStyle = "oklch(0.97 0.01 90 / 0.14)";
      g.strokeStyle = "oklch(0.97 0.01 90)";
      g.lineWidth = 2;
      g.fillRect(l, t, q - l, d - t);
      g.strokeRect(l, t, q - l, d - t);
      const [bx, by] = px(x, h);
      g.strokeStyle = "oklch(0.7 0.19 42)";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(bx, by, Math.max(8, tall * 0.055), 0, Math.PI * 2);
      g.stroke();

      stadium.showCrowd(view !== "pitcher");
      for (const [o, v] of was) o.visible = v;
      ball.position.copy(keep.p);
      ball.scale.copy(keep.s);
      ball.rotation.x = keep.r;
      shadow.position.copy(keep.g);
    },
    follow(on: boolean) {
      following = on;
      if (!on) {
        near = null;
        lift = 0;
        fielders.reset();
        camera.position.copy(VIEWS[view].pos);
        look.copy(VIEWS[view].look);
        camera.fov = VIEWS[view].fov;
        camera.near = VIEWS[view].near;
        camera.updateProjectionMatrix();
      }
    },
    /** 배트를 바꿔 든다 */
    useBat(kind: BatKind) {
      bat.geometry.dispose();
      bat.geometry = heldBat.geometry = batGeometry(kind);
      bat.material.shininess = BAT_LOOK[kind].shine;
    },
    /** 슬로모션 동안 맞은 곳으로 다가간다. null이면 놓는다 */
    closeUp: (p: THREE.Vector3 | null) => void (near = p),
    /** 맞는 순간 공이 눌린 정도 (0~1) */
    squash: (k: number) => void (ball.scale.z *= 1 - 0.35 * k),
    lookUp: (m: number) => void (lift = m),
    shake: (amount: number) => void (shake = amount),
    setCheer: (v: number) => void (stadium.crowd.uCheer.value = v),
    pixelRatio: () => pixelRatio,
    setPixelRatio(v: number) {
      pixelRatio = v;
      resize();
    },
    /** pace: 슬로모션이면 1보다 작다. 카메라는 제 속도로 움직인다 */
    render(dt: number, pace = 1) {
      time += dt * pace;
      stadium.tick(time);
      stadium.crowd.uBall.value.copy(following ? ball.position : FAR);
      act(dt);
      if (following) {
        // 눈높이를 벗어나면 1인칭 팔과 배트는 치운다. 그 자리에 타자가 서 있다
        if (camera.position.y > 2.4) for (const o of [bat, ...palms.flatMap((p) => [p.m, p.a])]) o.visible = false;
        // 중계 카메라: 홈 뒤 높은 자리에서, 공과 그 아래 땅이 함께 보이도록 당기고 민다
        const b = ball.position;
        const c = camera.position;
        c.lerp(want.set(b.x * 0.06, 12.5, 22), 1 - Math.exp(-dt * 3.2));
        const d = Math.max(4, Math.hypot(b.x - c.x, b.z - c.z));
        const [up, low] = [Math.atan2(b.y - c.y, d), Math.atan2(-c.y, d)];
        const wide = lift ? 44 : Math.min(58, Math.max(50 - d * 0.32, 13, ((up - low) * 270) / Math.PI + 9));
        want.set(b.x, c.y + Math.tan((up + low) / 2 - wide * 0.0007) * d + lift, b.z);
        look.lerp(want, 1 - Math.exp(-dt * (lift ? 2.5 : 9)));
        camera.fov += (wide - camera.fov) * (1 - Math.exp(-dt * 3));
        camera.updateProjectionMatrix();
      }
      if (near) {
        const k = 1 - Math.exp(-dt * 5);
        camera.position.lerp(want.set(near.x + 0.34, near.y - 0.3, near.z + 1.55), k);
        look.lerp(ball.position, 1 - Math.exp(-dt * 10));
        camera.fov += (42 - camera.fov) * k;
        camera.updateProjectionMatrix();
      }
      if (view !== "batter" && view !== "pitcher") {
        if (drifting) drift += dt;
        camera.position.x = VIEWS[view].pos.x + (view === "rank" ? Math.sin(drift * 0.16) * 14 : Math.sin(drift * 0.4) * 0.12);
      }
      camera.lookAt(look);
      if (punch > 0) {
        punch = punch < 0.001 ? 0 : punch * Math.exp(-dt * 9);
        camera.zoom = fit * (1 + punch);
        camera.updateProjectionMatrix();
      }
      if (shake > 0.0005) {
        camera.rotateX((Math.random() - 0.5) * shake);
        camera.rotateY((Math.random() - 0.5) * shake);
        shake *= Math.exp(-dt * 14);
      }
      big += ((following ? 1 : 0) - big) * (1 - Math.exp(-dt * 5));
      trailMat.opacity = 0.2 + 0.15 * big;
      const m = new THREE.Matrix4();
      for (let i = 0; i < TRAIL; i++) {
        const p = trailPts[i];
        const s = p ? seen(p) * (1 - i / trailPts.length) * 0.9 : 0;
        m.makeScale(s, s, s);
        if (p) m.setPosition(p);
        trail.setMatrixAt(i, m);
      }
      trail.instanceMatrix.needsUpdate = true;
      if (route.visible) {
        const n = routePts.length / 3;
        for (let i = 0; i < DOTS; i++) {
          const wave = drifting ? Math.max(0, 1 - Math.abs(i - ((time * 34) % (n + 10))) / 4) : 0; // 공이 가는 방향으로 흐른다
          const s = i < n ? 0.014 + 0.022 * wave : 0;
          m.makeScale(s, s, s);
          if (i < n) m.setPosition(routePts[i * 3], routePts[i * 3 + 1], routePts[i * 3 + 2]);
          route.setMatrixAt(i, m);
        }
        route.instanceMatrix.needsUpdate = true;
      }
      fx.tick(time, camera, renderer.domElement.height);
      renderer.render(scene, camera);
      drawPips(dt);
    },
  };
}
