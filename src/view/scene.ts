import * as THREE from "three";
import type { BatId } from "../coins";
import { FITS, type Cheer } from "../closet";
import type { Config } from "../config";
import { createShake } from "../feel";
import { createBats, createRack } from "./bat";
import { createReticle } from "./reticle";
import { edge, lit } from "./glow";
import { oklch } from "./color";
import { createFielders } from "./fielders";
import { batterEnter, batterIdle, batterLoop, faceBatter, facePitcher, batterSwing, catcherIdle, createPerson, pitcherPose, place, type Kit } from "./people";
import { CHEER_SEC, cheerPose } from "./cheer";
import { createFx } from "./fx";
import { hue } from "../crest";
import { type Arm, forearmGeometry, gripGeometry, placeArm, upperArmGeometry } from "./hands";
import type { Bases } from "../sim/field";
import type { Arm as Form } from "../sim/pitch";
import { createRunners } from "./runners";
import { buildStadium } from "./stadium";
import stressArt from "../assets/stress.webp";
import { ballSheet } from "../photo";
import { PHOTO } from "../stress";
import { mixSwing, newSwing, swingAt } from "./swing";

const HOME_POS = new THREE.Vector3(0, 1.58, 3.2);
const HOME_LOOK = new THREE.Vector3(0, 0.45, -18.44);
const HOME_FOV = 46;
/** 메인 화면의 배경. derby 휘두르는 타자, real 마주 선 투수, save 마운드에서 본 타자, rank 전광판, bat 배트 꽂이, fit 옷과 세리머니를 보는 타자 */
type Lch = [number, number, number];
export type Backdrop = "derby" | "real" | "save" | "rank" | "bat" | "fit" | "club";
export type View = "batter" | "cheer" | "pitcher" | "enter" | "versus" | Backdrop;
// 투수 시점은 센터 쪽 중계 카메라처럼 멀리서 당겨 찍는다
const VIEWS = {
  batter: { pos: HOME_POS, look: HOME_LOOK, fov: HOME_FOV, near: 0.05 },
  pitcher: { pos: new THREE.Vector3(0, 10, -110), look: new THREE.Vector3(-0.12, -0.1, 0), fov: 2.1, near: 5 },
  // 타석으로 들어서는 타자의 등 뒤
  enter: { pos: new THREE.Vector3(-2.5, 1.45, 4.6), look: new THREE.Vector3(-0.85, 1.05, -1), fov: 40, near: 0.05 },
  // 마주 겨룰 두 사람
  versus: { pos: new THREE.Vector3(0, 0.8, 7.2), look: new THREE.Vector3(0, 0.36, 0), fov: 30, near: 0.05 },
  derby: { pos: new THREE.Vector3(1.75, 0.55, 2.3), look: new THREE.Vector3(-0.95, 0.55, -0.2), fov: 46, near: 0.05 },
  real: { pos: new THREE.Vector3(1.6, 1, -15.2), look: new THREE.Vector3(0.5, 0.74, -19.6), fov: 27, near: 0.05 },
  save: { pos: new THREE.Vector3(1.75, 1.55, -23.4), look: new THREE.Vector3(-0.35, 0.72, -17), fov: 32, near: 0.05 },
  rank: { pos: new THREE.Vector3(0, 7, 22), look: new THREE.Vector3(0, 7, -164), fov: 30, near: 0.5 },
  // 홈런을 치고 이쪽을 보는 타자. 낮은 데서 올려다봐 하늘과 외야가 뒤에 깔린다
  cheer: { pos: new THREE.Vector3(0.3, 0.55, 6.4), look: new THREE.Vector3(0, 1.3, 0), fov: 30, near: 0.05 },
  fit: { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 24, near: 0.05 },
  // 구단 옷을 입고 이쪽을 보는 타자
  club: { pos: new THREE.Vector3(0.35, 0.95, 5), look: new THREE.Vector3(0, 1.12, 0), fov: 30, near: 0.05 },
  bat: { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 30, near: 0.05 },
};
const HITTERS = ["7", "8", "10", "25", "3", "13", "22", "34", "5"]; // 타순대로의 등번호
const SKINS = [0.67, 0.6, 0.71, 0.52, 0.66, 0.63, 0.69, 0.57, 0.65];
const FIT_ASPECT = 390 / 844; // 좌우 폭을 맞춘 기준 화면
const SWEET = 0.68; // m, 노브에서 배트 중심까지
const TRAIL = 44;
const FAR = new THREE.Vector3(0, -999, 0);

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

export function createScene(canvas: HTMLCanvasElement, cfg: Config, calm: () => boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 0.05, 900);
  const stadium = buildStadium(scene, cfg.park);

  const sky = new THREE.HemisphereLight(oklch(0.95, 0.01, 250), oklch(0.45, 0.04, 120), 1.9);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(oklch(0.98, 0.01, 90), 2.2);
  sun.position.set(-4, 10, 6);
  scene.add(sun);
  const vignette = edge();
  vignette.visible = lit("edge");
  scene.add(vignette);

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

  const paint = (c?: Lch) => c && oklch(...c);
  const SUITS = FITS.map((f): Kit => ({ shirt: oklch(...f.shirt), cap: oklch(...f.cap), under: oklch(...(f.under ?? f.cap)), trim: oklch(...f.trim), pants: oklch(...f.pants), number: f.number, stripe: paint(f.stripe), glove: paint(f.glove) }));
  const PLAIN = [...KITS];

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
  // 풀스윙에서 공 대신 날아오는 얼굴. 언제나 화면을 마주 보고, 맞으면 표정이 바뀌어 빙글빙글 날아간다
  const faces = new THREE.Texture();
  faces.colorSpace = THREE.SRGBColorSpace;
  faces.repeat.set(1 / 4, 1 / 4);
  const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: faces, transparent: true, depthWrite: false }));
  face.visible = false;
  scene.add(face);
  let snap: THREE.CanvasTexture | null = null; // 고른 사진을 박은 공
  let faceNo = -1;
  let hurtFor = -1; // 맞은 뒤 흐른 시간 (초). 맞기 전에는 -1
  let hung = -1; // 모았다가 한 방: 눈앞에 떠서 맞는 동안의 망가진 정도(0~2). 아니면 -1
  let faceSize = 0.36; // m
  let flat = 0; // 납작하게 눌린 정도
  const HANG = new THREE.Vector3(0.12, 1.02, -0.5);
  const sway3 = new THREE.Vector3(), rush3 = new THREE.Vector3(); // 맞아서 밀려난 거리와 빠르기. 용수철처럼 돌아온다
  const turnFace = () => {
    const mine = faceNo === PHOTO && snap;
    face.material.map = mine || faces;
    face.material.map.offset.set(mine ? 0 : faceNo / 4, 1 - ((hurtFor >= 0 ? 3 : Math.max(0, hung)) + 1) / 4);
  };
  const showFace = (dt: number) => {
    face.visible = faceNo >= 0 && ball.visible;
    ball.material.visible = faceNo < 0;
    if (!face.visible) return;
    flat *= Math.exp(-dt * 13);
    if (hung >= 0 && hurtFor < 0) {
      for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
        const s = Math.min(left, 0.008);
        rush3.addScaledVector(sway3, -260 * s).multiplyScalar(Math.exp(-9 * s));
        sway3.addScaledVector(rush3, s);
      }
      ball.position.copy(HANG).add(sway3);
      ball.position.y += Math.sin(time * 3) * 0.02;
      face.position.copy(ball.position);
      face.scale.set(0.98 * (1 + 0.32 * flat), 0.98 * (1 - 0.3 * flat), 1);
      face.material.depthTest = true;
      face.material.rotation = -sway3.x * 1.5;
      shadow.position.set(ball.position.x, 0.015, ball.position.z);
      shadow.scale.setScalar(0.3);
      trailPts.length = 0;
      return;
    }
    const d = ball.position.distanceTo(camera.position);
    const px = (2 * d * Math.tan((camera.fov * Math.PI) / 360)) / (camera.zoom * high);
    const calmSize = Math.max(faceSize, 46 * px);
    if (hurtFor >= 0) hurtFor += dt;
    const grown = Math.min(1, Math.max(0, hurtFor) / 0.3);
    const size = calmSize + (Math.min(7, Math.max(0.7, 58 * px)) - calmSize) * grown;
    face.position.copy(ball.position);
    face.scale.set(size * (1 + 0.45 * flat), size * (1 - 0.4 * flat), 1);
    face.material.depthTest = hurtFor < 0; // 관중석에 떨어져도 묻히지 않는다
    face.material.rotation = hurtFor < 0 ? Math.sin(time * 9) * 0.12 : -hurtFor * 7;
  };
  const trailPts: THREE.Vector3[] = [];
  let big = 0; // 타구를 쫓는 동안 1
  let high = 1; // 화면의 세로 길이 (px)
  /**
   * 공을 몇 배로 그릴지. 던진 공은 멀리서도 보이게 키운다.
   * 타구는 당겨 찍은 화면에서 관중 머리보다 커 보이지 않게 지름 16cm에서 멈춘다. 그래도 화면에서 3.6px보다 작아지지는 않고, 나머지는 꼬리가 알려 준다
   */
  const seen = (p: THREE.Vector3) => {
    const d = p.distanceTo(camera.position);
    const near = d * 0.0052 * Math.min(1, camera.fov / HOME_FOV);
    const px = (2 * d * Math.tan((camera.fov * Math.PI) / 360)) / (camera.zoom * high);
    return Math.max(1, (near + (Math.min(near, Math.max(0.08, 1.8 * px)) - near) * big) / R);
  };

  const batOf = createBats(renderer);
  const bat = new THREE.Mesh(batOf("standard").geometry, batOf("standard").material);
  const heldBat = new THREE.Mesh(bat.geometry, bat.material);
  const rack = createRack(scene, batOf);
  batter.group.add(heldBat);
  // 1인칭으로 보이는 내 배트와 두 팔. 아래가 왼손, 위가 오른손
  const own = new THREE.Group();
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true });
  const [grip, forearm, upperArm] = [gripGeometry(), forearmGeometry(), upperArmGeometry()];
  const arms = [-1, 1].map((side): Arm => {
    const [hand, fore, upper] = [grip, forearm, upperArm].map((g) => new THREE.Mesh(g, cloth));
    hand.scale.x = side;
    own.add(hand, fore, upper);
    return { hand, fore, upper };
  });
  let worn = -1, dyed = "";
  const sleeves = (k?: Kit) => {
    for (const g of new Set(arms.flatMap((a) => [a.hand.geometry, a.fore.geometry, a.upper.geometry]))) g.dispose();
    const [hand, fore, upper] = k ? [gripGeometry(k.under, k.glove), forearmGeometry(k.under), upperArmGeometry(k.under, k.shirt)] : [gripGeometry(), forearmGeometry(), upperArmGeometry()];
    for (const a of arms) [a.hand.geometry, a.fore.geometry, a.upper.geometry] = [hand, fore, upper];
  };
  own.add(bat);
  scene.add(own);
  const POLES = [new THREE.Vector3(-0.1, -1, -0.3), new THREE.Vector3(0.1, -1, 0.5)]; // 팔꿈치가 벌어지는 쪽
  const [now, goal, from] = [newSwing(), newSwing(), newSwing()];
  let [batU, fromU, batTime] = [-9, 0, 0];
  const STRIDE = new THREE.Vector3(-0.04, -0.05, -0.55); // 휘두를 때 몸이 나가는 거리 (m)
  let lean = 0; // 휘두르며 앞으로 나간 정도 (0~1)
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
  // 투수에게 보여 주는 타자의 강한 칸(1)과 약한 칸(-1). sim/save.ts의 hotCells와 같은 차례
  const cells = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const [w, h] = [Z.halfWidth * 2 / 3, (Z.high - Z.low) / 3];
    const cell = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.95), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide }));
    cell.position.set((i % 3 - 1) * w, Z.high - (Math.floor(i / 3) + 0.5) * h, 0);
    cell.renderOrder = 3;
    cells.add(cell);
  }
  cells.visible = false;
  scene.add(cells);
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
  const reticle = createReticle(scene, bat, SWEET);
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
  let known = true; // 대결 화면의 타자가 누구인지 아는가
  let view: View = "batter";
  const shake = createShake();
  let sway = 1; // 설정에서 고른 흔들림의 세기 (0~1)
  let punch = 0;
  let lift = 0; // 홈런 뒤 불꽃이 보이게 시선을 올리는 높이 (m)
  // 3배로 촘촘한 폰은 2배로 그리면 살짝 흐리다. 화면이 큰 태블릿과 컴퓨터는 2배면 충분하다
  let pixelRatio = Math.min(devicePixelRatio, Math.min(innerWidth, innerHeight) < 500 ? 2.5 : 2);
  let time = 0;
  let drift = 0; // 메인 화면 카메라가 천천히 도는 시간 (s)
  let drifting = true;

  let wind = 0; // 투구 동작의 진행 (0 준비, 1 공을 놓는 순간)
  let held = false; // 투수가 공을 쥐고 있는가
  let arm: Form = "over"; // 투구 폼
  let rival: number | null = null; // 상대 타자의 스윙 (-1 준비, 0 맞는 순간). null이면 기다린다
  let rivalY = 0.8;
  let entering = Infinity; // 다음 타자가 걸어 나온 뒤 흐른 시간 (s)
  let order = 0; // 타순 0~8
  let party: Cheer | "" = ""; // 하고 있는 세리머니
  let partyAt = 0; // 세리머니를 시작한 시각 (s)
  let boom: (i: number) => void = () => {};
  let kitOf: 0 | 1 = 0; // 던지는 쪽의 옷
  const mitt = new THREE.Vector2(0, 0.8);
  const mittAt = mitt.clone();
  /** 선수들은 매 프레임 살아 움직인다 */
  const act = (dt: number) => {
    if (following && wind >= 1) wind = Math.min(wind + dt, 3); // 던진 뒤 자세를 고쳐 선다
    pitcher.group.visible = view !== "fit" && view !== "cheer"; // 타자 뒤에 겹쳐 서지 않는다
    const p = pitcherPose(wind, RUBBER.x, RUBBER.z, time, arm);
    if (!fielders.busy(7)) pitcher.pose(p);
    if (held) {
      ball.visible = true;
      ball.position.set(...p.handR);
      ball.scale.setScalar(view === "batter" ? seen(ball.position) * 0.8 : 1);
    }
    const crouch = wind > 0.6 && wind < 1.8 ? 1 : 0.35;
    const kept = fielders.act(dt, time, ball.position, crouch, [p, catcherIdle(mittAt.x, mittAt.y, time)]);
    const ran = runners.act(time, crouch);
    if (kept) {
      ball.position.copy(kept);
      ball.scale.setScalar(seen(kept) * 0.7);
      if (trailPts.length) trailPts[0].copy(kept); // 꼬리도 던진 공을 따라간다. 잡은 자리에 공이 하나 더 남지 않는다
      shadow.visible = false;
    }
    // 치는 사람의 눈으로 볼 때는 타자와 포수가 보이지 않는다. 카메라가 떠오르면 나타난다
    if (view === "versus") {
      catcher.group.visible = false;
      batter.group.visible = true;
      heldBat.visible = known;
      pitcher.pose(facePitcher(time));
      const f = faceBatter(time);
      batter.pose(f.pose);
      heldBat.position.set(...f.at);
      heldBat.quaternion.setFromUnitVectors(UP, dir.set(...f.dir).normalize());
      return;
    }
    if (view === "cheer" || view === "fit" || view === "club") {
      catcher.group.visible = false;
      batter.group.visible = true;
      if (view === "fit" && party && time - partyAt > CHEER_SEC + 0.7) celebrate(party); // 상점에서는 되풀이해 보여 준다
      const f = cheerPose(party, time - partyAt, time);
      batter.pose(f.pose);
      heldBat.visible = f.bat;
      heldBat.position.set(...f.at);
      heldBat.quaternion.setFromUnitVectors(UP, dir.set(...f.dir).normalize());
      stadium.crowd.uFlash.value = party === "flash" && !calm() && time - partyAt > 0.5 && time - partyAt < CHEER_SEC ? 1 : 0;
      return;
    }
    stadium.crowd.uFlash.value = 0;
    catcher.group.visible = view === "pitcher" || view === "save" || view === "enter" || (following && camera.position.y > 2.4);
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
  const celebrate = (id: Cheer | "") => {
    fx.clear();
    party = id;
    partyAt = time;
    if (calm()) return;
    if (id === "show") fx.festival(CHEER_SEC, boom);
    if (id === "flash") fx.cameras(CHEER_SEC);
  };
  const hitter = (n: number): Kit => ({ ...KITS[1 - kitOf], ...(n && { number: HITTERS[n] }), skin: oklch(SKINS[n], 0.065, 58) });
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
    let drew = false;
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
      drew = true;
    });
    if (!drew) return; // 화면 크기를 묻는 것만으로도 폰은 글자와 버튼의 자리를 다시 셈한다
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
  };

  // 첫 화면은 중계 카메라처럼 뒤를 흐리고 선수만 또렷하게 둔다. 뒤를 4분의 1 크기로 그려 흐린 뒤 크게 펴고, 그 위에 선수를 그린다
  let behind = new THREE.FramebufferTexture(1, 1);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uMap: { value: behind }, uAspect: { value: 1 }, uBlur: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uAspect, uBlur;
      void main() {
        if (uBlur < 0.5) { vec2 q = vUv - vec2(0.5, 0.66); gl_FragColor = vec4(texture2D(uMap, vUv).rgb * (1.08 - 1.1 * dot(q, q)), 1.0); return; }
        vec3 sum = vec3(0.0); float all = 0.0;
        for (float i = 0.0; i < 90.0; i++) {
          float a = i * 2.39996, r = sqrt((i + 0.5) / 90.0) * 0.015;
          vec3 c = texture2D(uMap, vUv + vec2(cos(a) / uAspect, sin(a)) * r).rgb;
          float w = 1.0 + 9.0 * pow(max(c.r, max(c.g, c.b)), 6.0); // 조명은 동그랗게 번진다
          sum += c * w; all += w;
        }
        gl_FragColor = vec4(sum / all, 1.0);
      }`,
  }));
  lens.frustumCulled = false;
  const KEY = { derby: [5, 5, 0.6], real: [4, 4.5, 4.5], versus: [2.5, 4.5, 6], save: [4, 4.5, -5], fit: [2.5, 4.5, 6] } as const; // 선수를 옆에서 비추는 조명탑
  const drawPortrait = (who: THREE.Object3D[], key: readonly [number, number, number]) => {
    const { width: w, height: h } = renderer.domElement;
    const [sw, sh] = [Math.ceil(w / 4), Math.ceil(h / 4)];
    if (behind.image.width !== sw || behind.image.height !== sh) {
      behind.dispose();
      behind = new THREE.FramebufferTexture(sw, sh);
      behind.minFilter = behind.magFilter = THREE.LinearFilter;
      lens.material.uniforms.uMap.value = behind;
      lens.material.uniforms.uAspect.value = w / h;
    }
    for (const w of who) w.visible = false;
    vignette.visible = false; // 아래 lens가 가장자리를 어둡게 한다
    renderer.setViewport(0, 0, sw / pixelRatio, sh / pixelRatio);
    renderer.render(scene, camera);
    renderer.copyFramebufferToTexture(behind);
    lens.material.uniforms.uBlur.value = 1;
    renderer.render(lens, camera);
    renderer.copyFramebufferToTexture(behind);
    lens.material.uniforms.uBlur.value = 0;
    renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
    renderer.render(lens, camera);
    vignette.visible = lit("edge");
    for (const w of who) w.visible = true;
    for (const o of [...who, sky, sun]) o.traverse((c) => c.layers.enable(1));
    const [day, at] = [[sky.intensity, sun.intensity], sun.position.clone()];
    [sky.intensity, sun.intensity] = [1.6, 4];
    sun.position.set(...key);
    renderer.autoClear = false;
    camera.layers.set(1);
    renderer.render(scene, camera);
    camera.layers.set(0);
    renderer.autoClear = true;
    [sky.intensity, sun.intensity] = day;
    sun.position.copy(at);
    for (const w of who) w.traverse((c) => c.layers.disable(1));
  };

  let fit = 1;
  const resize = () => {
    renderer.setPixelRatio(pixelRatio);
    // 창 크기가 아니라 캔버스가 실제로 차지한 크기를 쓴다. 인앱 브라우저는 주소창 때문에 둘이 다르다
    const { clientWidth: w, clientHeight: h } = canvas;
    high = Math.max(1, h);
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
    if (view === "fit") {
      // 타자의 온몸이 위 단추와 아래 판 사이에 들어오게 한다
      const side = h <= 520 && w > h;
      const [hud, sheet] = ["hud", "sheet"].map((n) => document.querySelector(`[data-s=bat] .${n}`)!.getBoundingClientRect());
      const [top, end] = side ? [h * 0.12, h * 0.97] : [hud.bottom, sheet.top - 4];
      const tall = (2.2 * h) / Math.max(60, end - top); // m, 화면 위아래로 보이는 길이
      const v = VIEWS.fit;
      v.pos.set(0.5, 0.75, (tall * fit) / (2 * Math.tan((v.fov * Math.PI) / 360)));
      camera.position.copy(v.pos);
      look.copy(v.look.set(0, 1.08, 0));
      camera.setViewOffset(w, h, side ? Math.min(w * 0.46, 400) / 2 : 0, h / 2 - (top + end) / 2, w, h);
      camera.updateProjectionMatrix();
    }
    // 구단 화면의 아래 판은 내용마다 높이가 다르다. 그 위 빈 곳에 선수가 오게 한다
    const sheet = view === "club" || view === "versus" ? document.querySelector(".menu:not([hidden]) .clubpage .stage + .sheet") : null;
    if (sheet && !(h <= 520 && w > h)) {
      // 머리끝(1.72m)을 빈 곳의 맨 위에 두고, 적어도 허리(1m)까지는 보이게 줄인다
      const top = (document.querySelector(".clubpage .own")?.getBoundingClientRect().bottom ?? 26) + 22;
      const v = VIEWS[view], eye = new THREE.PerspectiveCamera(v.fov, w / h, 0.05, 100);
      eye.position.copy(v.pos);
      eye.lookAt(v.look);
      eye.updateMatrixWorld();
      const [head, waist] = [1.72, 0.95].map((y) => (-new THREE.Vector3(0, y, 0).project(eye).y * h) / 2);
      camera.zoom = Math.max(0.5, Math.min(1.1 * fit, (sheet.getBoundingClientRect().top + 34 - top) / (waist - head)));
      camera.setViewOffset(w, h, 0, h / 2 + head * camera.zoom - top, w, h);
      camera.updateProjectionMatrix();
    }
    if (view === "bat") {
      // 진열대가 위 단추와 아래 판 사이의 빈 곳 한가운데에 오게 한다. 눕힌 폰에서는 왼쪽을 다 쓴다
      const side = h <= 520 && w > h;
      const [hud, sheet] = ["hud", "sheet"].map((n) => document.querySelector(`[data-s=bat] .${n}`)!.getBoundingClientRect());
      const mid = side ? h * 0.52 : (hud.bottom + sheet.top) / 2 + 6;
      const tall = (0.9 * h) / (side ? (w - Math.min(w * 0.46, 400)) * 0.86 : Math.min(w * 0.88, 420)); // m, 화면 위아래로 보이는 길이
      const v = VIEWS.bat;
      camera.position.copy(v.pos.set(0, -60 - (0.5 - mid / h) * tall, (tall * fit) / (2 * Math.tan((v.fov * Math.PI) / 360))));
      look.copy(v.look.set(0, v.pos.y, 0));
    }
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
    /** 대결할 두 사람을 세운다. 아직 오지 않은 사람은 검은 윤곽으로 둔다 */
    versus(first: boolean, second: boolean) {
      stadium.showCrowd(true);
      fielders.show(true);
      runners.show(true);
      order = 0;
      wind = 0;
      held = meter.visible = route.visible = false;
      known = second;
      dress(0);
      pitcher.dress(KITS[0], first ? 1 : 0.008);
      batter.dress(hitter(0), second ? 1 : 0.008);
      this.setView("versus");
    },
    /** 구단 색으로 만든 옷. 던지는 사람은 foe, 치는 사람은 mine. show가 있으면 메뉴 뒤에 세우고, 아니면 타석에 선다. null이면 연습 구단 */
    dye(mine: number, foe?: number | null, show = true) {
      const kit = (i: number | null): Kit => {
        const [a, b] = i === null ? ["0.52 0.02 262", "0.9 0.01 90"] : hue(i).map((c) => c.slice(6, -1));
        const [main, edge] = [a, b].map((c) => c.split(" ").map(Number) as Lch), pale = main[0] > 0.8;
        const deep: Lch = pale ? edge : [main[0] * 0.82, main[1], main[2]];
        return { shirt: oklch(...main), cap: oklch(...deep), under: oklch(...deep), trim: oklch(...edge), pants: pale ? oklch(0.9, 0.01, 90) : oklch(0.86, 0.008, 90), number: "10" };
      };
      const key = `${mine},${foe},${show}`;
      if (key === dyed && show) return resize();
      [KITS[0], KITS[1]] = show && foe !== undefined ? [kit(mine), kit(foe)] : [foe === undefined ? PLAIN[0] : kit(foe), kit(mine)];
      sleeves(KITS[1]);
      worn = -2;
      dyed = "";
      if (!show) return dress(kitOf);
      if (foe !== undefined) this.versus(true, true);
      else {
        party = "";
        this.setAlone("club");
      }
      dyed = key;
    },
    /** 도장깨기의 몇 번째 투수가 던지고, 나는 누구에게서 얻은 옷을 입는가. -1이면 원래 옷 */
    wear(foe: number, mine: number) {
      dyed = "";
      KITS[0] = SUITS[foe] ?? PLAIN[0];
      const k = KITS[1] = SUITS[mine] ?? PLAIN[1];
      if (mine !== worn) {
        worn = mine;
        sleeves(SUITS[mine] && k);
      }
      dress(kitOf);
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
      celebrate("");
      rack.show(v === "bat");
      resize();
    },
    /** 홈런을 친 타자를 비추고 세리머니를 한다. 다음 공을 준비하면(follow(false)) 타석으로 돌아온다 */
    cheer(id: Cheer, onBoom: (i: number) => void) {
      view = "cheer";
      runners.show(false); // 홈으로 들어오는 주자가 앞을 가리지 않는다
      this.follow(false, true);
      ball.visible = shadow.visible = false;
      trailPts.length = 0;
      boom = onBoom;
      celebrate(id);
    },
    /** 상점에서 세리머니를 미리 본다 */
    tryCheer(id: Cheer | "") {
      boom = () => {};
      celebrate(id);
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
    /** 이번 공을 던질 폼 */
    setArm(a: Form = "over") {
      arm = a;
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
    /** 타자가 조준하는 배트. null이면 숨긴다. held: 누르고 있다, on: 공이 올 자리에 맞췄다 */
    setSpot: (at: [number, number] | null, held = false, on = false) => reticle.spot(at, held, on, time, pixelRatio),
    /** 공이 올 자리. k가 1이면 배트를 두른 원과 크기가 같다. now: 지금 떼면 잘 맞는다 */
    setGoal: (at: [number, number] | null, k = 1, now = false) => reticle.goal(at, k, now, pixelRatio),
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
      // 카메라가 살짝 내려다보므로 가운데 높이(0.81m)가 화면에 놓이는 자리를 기준으로 잰다. 휘두르며 움직인 카메라는 따지지 않는다
      const down = Math.atan2(v.pos.y - 0.81, v.pos.z) - Math.atan2(v.pos.y - v.look.y, v.pos.z - v.look.z);
      const mid = Math.tan(down) * v.pos.z; // m, 화면 가운데에서 아래로
      return [(px - left - width / 2) * k, 0.81 - (py - top - height / 2) * k + mid];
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
    setCells(hot: number[] | null) {
      cells.visible = hot !== null;
      hot?.forEach((v, i) => {
        const c = cells.children[i] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
        c.visible = v !== 0;
        c.material.color = v > 0 ? oklch(0.6, 0.2, 27) : oklch(0.6, 0.15, 250);
      });
    },
    /** ring: 투수의 조준점도 보인다 */
    setAim(x: number, h: number, visible: boolean, ring = false) {
      aim.position.set(x, h, 0);
      aim.scale.setScalar(1);
      zone.material.opacity = view === "pitcher" ? 0.8 : 0.6;
      zone.visible = visible;
      aim.visible = ring && view === "pitcher"; // 타자는 조준점 없이 공만 보고 친다
    },
    /** spin: 구른 각도, heading: 공이 가는 쪽 (0이면 중견수, 오른쪽이 +) */
    setBall(x: number, h: number, z: number, spin = 0, heading = 0) {
      held = false;
      ball.visible = shadow.visible = true;
      ball.position.set(x, h, z);
      ball.rotation.set(spin, -heading, 0, "YXZ");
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
    /** 공 대신 보일 얼굴. -1이면 그냥 야구공이다 */
    /** 고른 사진을 공에 다시 입힌다. 경기를 시작하기 전에 부른다 */
    async photo() {
      const sheet = await ballSheet();
      snap?.dispose();
      snap = new THREE.CanvasTexture(sheet);
      snap.colorSpace = THREE.SRGBColorSpace;
      snap.repeat.set(1, 1 / 4);
      renderer.initTexture(snap);
    },
    setFace(n: number) {
      if (n >= 0 && !faces.image) {
        const art = new Image();
        art.onload = () => {
          faces.image = art;
          faces.needsUpdate = true;
          renderer.initTexture(faces);
        };
        art.src = stressArt;
      }
      faceNo = n;
      hurtFor = hung = -1;
      flat = 0;
      faceSize = 0.36;
      turnFace();
    },
    /** 모았다가 한 방: 얼굴을 눈앞에 띄운다. level은 망가진 정도 */
    hang(level: number) {
      if (hung < 0) {
        held = false;
        ball.visible = shadow.visible = true;
        ball.position.copy(HANG);
        sway3.set(0, 1.4, 0); // 위에서 내려와 자리를 잡는다
        rush3.set(0, 0, 0);
        hurtFor = -1;
      }
      hung = level;
      turnFace();
    },
    /** 떠 있는 얼굴을 때린다. k는 세기, side는 맞은 쪽 */
    bash(k: number, side: number) {
      rush3.set(side * (1.6 + 2.4 * k), 0.8 + 1.2 * k, -2 - 4 * k);
      flat = Math.min(1, 0.5 + 0.5 * k);
    },
    /** 얼굴이 배트에 맞았다 */
    hurt() {
      if (hung >= 0) faceSize = 0.98; // 눈앞에 있던 크기에서 이어진다
      hurtFor = 0;
      hung = -1;
      flat = 1;
      turnFace();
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
    punch: (amount: number) => void (punch = amount * sway),
    /** u: -2 끝까지 모음, -1 준비, 0 타격 순간, 그 뒤 팔로스루 */
    setBat(u: number, x: number, h: number, z: number, visible = true) {
      own.visible = visible;
      if (!visible) return;
      const dt = Math.max(0, time - batTime);
      batTime = time;
      // 손짓은 공에 닿기 직전에야, 스페이스바는 닿는 순간에 스윙이 된다. 보이는 배트는 순간이동하거나 되돌아가지 않고 제 빠르기로 따라잡는다
      const last = batU;
      if (u > -1 && last !== -9) u = Math.max(last, Math.min(u, Math.max(last, -0.6) + dt * 14));
      swingAt(u, x, h, z, SWEET, goal);
      // 모은 자세에서 이어 가다가 맞는 순간에 딱 맞춘다
      if (u > -1 && last <= -1) {
        mixSwing(from, now, 1);
        fromU = u;
      }
      if (u <= -1) mixSwing(now, goal, last === -9 ? 1 : 1 - Math.exp(-dt / 0.06));
      else {
        mixSwing(now, goal, 1);
        if (u < 0 && fromU < 0) {
          const k = (u / fromU) ** 2;
          mixSwing(now, from, k);
          for (const v of [now.hands, now.left, now.right]) v.addScaledVector(STRIDE, k * lean); // 모은 손은 나가는 몸을 따라간다
        }
      }
      batU = u;
      lean += ((u > -1 && !calm() ? 1 : 0) - lean) * (1 - Math.exp(-dt / (u > -1 ? 0.05 : 0.16)));
      bat.position.copy(now.hands);
      if (u <= -1) bat.position.y += Math.sin(time * 2.2) * 0.006;
      bat.quaternion.setFromUnitVectors(UP, now.dir);
      arms.forEach((a, i) => placeArm(a, want.copy(bat.position).addScaledVector(now.dir, 0.078 + i * 0.088), now.dir, i ? now.right : now.left, POLES[i]));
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
      const off = [own, trail, aim, cells, zone, swipe, ...reticle.parts, meter, route, pitcher.group, catcher.group];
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
      batter.detail(true);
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
    follow(on: boolean, stay = false): void {
      following = on;
      if (!on && !stay && view === "cheer") {
        view = "batter";
        runners.show(true);
        celebrate("");
      }
      if (!on) {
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
    useBat(id: BatId) {
      const { geometry, material } = batOf(id);
      bat.geometry = heldBat.geometry = geometry;
      bat.material = heldBat.material = material;
      rack.pick(id);
    },
    /** 사기 전에 꽂이에서 살펴본다 */
    peekBat: (id: BatId) => rack.pick(id),
    /** 맞는 순간 공이 눌린 정도 (0~1) */
    squash: (k: number) => void ball.scale.multiply(want.set(1 + 0.3 * k, 1 + 0.3 * k, 1 - 0.35 * k)),
    /** 보이는 배트가 공에 닿았는가. 상대의 배트는 언제나 제때 닿는다 */
    batThere: () => !own.visible || batU >= 0,
    lookUp: (m: number) => void (lift = m),
    shake: shake.add,
    steady: (k: number) => void (sway = k),
    setCheer: (v: number) => void (stadium.crowd.uCheer.value = v),
    /** 숨어 있는 것까지 모두 한 번 점 하나 크기로 그려 둔다. 경기 중에 처음 보일 때 준비하느라 멈칫하지 않는다 */
    async warm() {
      // 셰이더를 먼저 나눠서 준비한다. 한꺼번에 그리면 로딩 화면이 몇 초 멈춘다
      await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 6000))]).catch(() => {});
      const was: [THREE.Object3D, boolean, boolean][] = [];
      scene.traverse((o) => void was.push([o, o.visible, o.frustumCulled]));
      for (const [o] of was) [o.visible, o.frustumCulled] = [true, false];
      renderer.setViewport(0, 0, 1, 1);
      renderer.render(scene, camera);
      renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);
      for (const [o, visible, culled] of was) [o.visible, o.frustumCulled] = [visible, culled];
    },
    view: () => view,
    pixelRatio: () => pixelRatio,
    setPixelRatio(v: number) {
      pixelRatio = v;
      resize();
    },
    /** pace: 슬로모션이면 1보다 작다. 카메라는 제 속도로 움직인다 */
    render(dt: number, pace = 1) {
      time += dt * pace;
      for (const who of [pitcher, batter, catcher]) who.detail(view !== "batter"); // 타석에서는 투수도 18m 밖에 있다
      stadium.tick(time, renderer.domElement.height);
      stadium.crowd.uBall.value.copy(following ? ball.position : FAR);
      act(dt);
      if (view === "bat") rack.tick(dt, time, drifting);
      if (following) {
        // 눈높이를 벗어나면 1인칭 팔과 배트는 치운다. 그 자리에 타자가 서 있다
        if (camera.position.y > 2.4) own.visible = false;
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
      if (view !== "batter" && view !== "pitcher") {
        if (drifting) drift += dt;
        camera.position.x = VIEWS[view].pos.x + (view === "bat" || view === "fit" ? 0 : view === "rank" ? Math.sin(drift * 0.16) * 14 : Math.sin(drift * 0.4) * 0.12);
      }
      // 휘두를 때 몸이 공 쪽으로 따라 나간다
      if (view === "batter" && !following) camera.position.copy(HOME_POS).add(want.copy(STRIDE).multiplyScalar(lean));
      camera.lookAt(look);
      if (punch > 0) {
        punch = punch < 0.001 ? 0 : punch * Math.exp(-dt * pace * 9);
        camera.zoom = fit * (1 + punch);
        camera.updateProjectionMatrix();
      }
      const jolt = shake.tick(dt);
      if (jolt) {
        const k = sway * Math.min(1, camera.fov / HOME_FOV); // 당겨 찍을수록 같은 각도도 크게 흔들려 보인다
        camera.rotateX(jolt[0] * k);
        camera.rotateY(jolt[1] * k);
        camera.rotateZ(jolt[2] * k);
      }
      big += ((following ? 1 : 0) - big) * (1 - Math.exp(-dt * 5));
      trailMat.opacity = 0.2 + 0.3 * big;
      showFace(dt * pace);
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
      if (view === "derby") drawPortrait([batter.group], KEY.derby);
      else if (view === "real") drawPortrait([pitcher.group], KEY.real);
      else if (view === "save") drawPortrait([pitcher.group], KEY.save);
      else if (view === "versus") drawPortrait([pitcher.group, batter.group], KEY.versus);
      else if (view === "cheer" || view === "fit") drawPortrait([batter.group, fx.points], KEY.fit);
      else renderer.render(scene, camera);
      drawPips(dt);
    },
  };
}
