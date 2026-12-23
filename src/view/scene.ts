import * as THREE from "three";
import type { Config } from "../config";
import { oklch } from "./color";
import { buildStadium } from "./stadium";

const HOME_POS = new THREE.Vector3(0, 1.58, 2.35);
const HOME_LOOK = new THREE.Vector3(0, 0.45, -18.44);
const HOME_FOV = 58;
const SWEET = 0.68; // m, 노브에서 배트 중심까지
const TRAIL = 22;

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
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 0.05, 900);
  const stadium = buildStadium(scene, cfg.park);

  scene.add(new THREE.HemisphereLight(oklch(0.95, 0.01, 250), oklch(0.45, 0.04, 120), 1.9));
  const sun = new THREE.DirectionalLight(oklch(0.98, 0.01, 90), 2.2);
  sun.position.set(-4, 10, 6);
  scene.add(sun);
  const lambert = (L: number, C: number, h: number) => new THREE.MeshLambertMaterial({ color: oklch(L, C, h) });

  // 피칭머신
  const machine = new THREE.Group();
  const steel = lambert(0.5, 0.012, 255);
  const dark = lambert(0.32, 0.012, 255);
  const wheelG = new THREE.CylinderGeometry(0.2, 0.2, 0.11, 24).rotateZ(Math.PI / 2);
  const hubG = new THREE.CylinderGeometry(0.08, 0.08, 0.13, 6).rotateZ(Math.PI / 2);
  const y = cfg.pitch.releaseHeight;
  const wheels = [y + 0.25, y - 0.25].map((wy) => {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(wheelG, dark), new THREE.Mesh(hubG, steel));
    w.position.set(0, wy, 0);
    machine.add(w);
    return w;
  });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, py: number, z: number, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, py, z);
    o.rotation.set(rx, 0, rz);
    machine.add(o);
    return o;
  };
  add(new THREE.BoxGeometry(0.07, 0.95, 0.3), steel, -0.13, y, 0);
  add(new THREE.BoxGeometry(0.07, 0.95, 0.3), steel, 0.13, y, 0);
  add(new THREE.BoxGeometry(0.42, 0.3, 0.42), dark, 0, y - 0.6, -0.15);
  const leg = new THREE.CylinderGeometry(0.03, 0.03, 1.25, 6);
  add(leg, steel, -0.28, 0.58, 0.15, -0.2, -0.32);
  add(leg, steel, 0.28, 0.58, 0.15, -0.2, 0.32);
  add(leg, steel, 0, 0.58, -0.35, 0.35);
  const lampOff = oklch(0.35, 0.03, 60);
  const lampOn = oklch(0.82, 0.16, 75);
  const lampMat = new THREE.MeshBasicMaterial({ color: lampOff });
  add(new THREE.SphereGeometry(0.075, 12, 8), lampMat, 0, y + 0.58, 0);
  machine.position.z = -cfg.pitch.distance - 0.15;
  scene.add(machine);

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
  const seen = (p: THREE.Vector3) => Math.max(1, (p.distanceTo(camera.position) * 0.0052) / R);

  // 배트: 노브가 원점, +y로 뻗음
  const profile = [[0, 0], [0.026, 0], [0.026, 0.018], [0.0125, 0.035], [0.0125, 0.3], [0.02, 0.45], [0.031, 0.6], [0.033, 0.7], [0.032, 0.82], [0.02, 0.85], [0, 0.852]];
  const bat = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([x, h]) => new THREE.Vector2(x, h)), 16), lambert(0.66, 0.075, 68),
  );
  scene.add(bat);
  const UP = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();

  // 조준점과 스트라이크 존
  const hud = new THREE.MeshBasicMaterial({ color: oklch(0.97, 0.01, 90), transparent: true, opacity: 0.9, depthTest: false });
  const aim = new THREE.Group();
  aim.add(new THREE.Mesh(new THREE.RingGeometry(0.062, 0.07, 40), hud), new THREE.Mesh(new THREE.CircleGeometry(0.009, 16), hud));
  const P = cfg.pitch;
  const zone = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      [-P.targetHalfWidth - 0.05, P.targetLow - 0.05], [P.targetHalfWidth + 0.05, P.targetLow - 0.05],
      [P.targetHalfWidth + 0.05, P.targetHigh + 0.05], [-P.targetHalfWidth - 0.05, P.targetHigh + 0.05],
    ].map(([x, h]) => new THREE.Vector3(x, h, 0))),
    new THREE.LineBasicMaterial({ color: oklch(0.95, 0.01, 90), transparent: true, opacity: 0.35, depthTest: false }),
  );
  aim.renderOrder = zone.renderOrder = 5;
  scene.add(aim, zone);

  const look = HOME_LOOK.clone();
  const want = new THREE.Vector3();
  let following = false;
  let shake = 0;
  let pixelRatio = Math.min(devicePixelRatio, 2);
  let time = 0;

  const resize = () => {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize);
  resize();

  return {
    renderer,
    board: stadium.board,
    /** 조준면(z = 0)에서 화면 1px이 몇 m인지 */
    metersPerPx: () => (2 * HOME_POS.z * Math.tan((HOME_FOV * Math.PI) / 360)) / innerHeight,
    setAim(x: number, h: number, visible: boolean) {
      aim.position.set(x, h, 0);
      aim.visible = zone.visible = visible;
    },
    setLamp(on: boolean) {
      lampMat.color.copy(on ? lampOn : lampOff);
    },
    setBall(x: number, h: number, z: number, spin = 0) {
      ball.visible = shadow.visible = true;
      ball.position.set(x, h, z);
      ball.rotation.x = spin;
      ball.scale.setScalar(seen(ball.position));
      shadow.position.set(x, 0.015, z);
      shadow.scale.setScalar(R * ball.scale.x * 1.3);
      trailPts.unshift(ball.position.clone());
      trailPts.length = Math.min(trailPts.length, TRAIL);
    },
    hideBall() {
      ball.visible = shadow.visible = false;
      trailPts.length = 0;
    },
    clearTrail: () => void (trailPts.length = 0),
    /** u: -1 준비, 0 타격 순간, 그 뒤 팔로스루 */
    setBat(u: number, x: number, h: number, z: number, visible = true) {
      bat.visible = visible;
      const k = Math.min(Math.max(u, -1), 1.6);
      const ease = k < 0 ? -((-k) ** 1.6) : 1 - (1 - k / 1.6) ** 2;
      const yaw = k < 0 ? ease * 1.9 : ease * 2.6;
      const lift = k < 0 ? -ease * 0.75 : ease * 0.55;
      dir.set(Math.cos(yaw) * Math.cos(lift), Math.sin(lift) - 0.12 * (1 + Math.min(ease, 0)), -Math.sin(yaw) * Math.cos(lift)).normalize();
      // 타격 순간에 배트 중심이 정확히 (x, h, z)에 온다
      bat.position.set(x - SWEET * 0.99, h + SWEET * 0.12, z);
      bat.quaternion.setFromUnitVectors(UP, dir);
    },
    follow(on: boolean) {
      following = on;
      if (!on) {
        camera.position.copy(HOME_POS);
        look.copy(HOME_LOOK);
        camera.fov = HOME_FOV;
        camera.updateProjectionMatrix();
      }
    },
    shake: (amount: number) => void (shake = amount),
    setCheer: (v: number) => void (stadium.crowd.uCheer.value = v),
    slower() {
      if (pixelRatio <= 1) return;
      pixelRatio = Math.max(1, pixelRatio * 0.8);
      resize();
    },
    render(dt: number) {
      time += dt;
      stadium.crowd.uTime.value = time;
      wheels[0].rotation.x += dt * 34;
      wheels[1].rotation.x -= dt * 34;
      if (following) {
        const b = ball.position;
        want.set(b.x * 0.55, Math.max(3.2, b.y * 0.55 + 3), Math.min(6, b.z * 0.55 + 9));
        camera.position.lerp(want, 1 - Math.exp(-dt * 2.4));
        look.lerp(b, 1 - Math.exp(-dt * 9));
        camera.fov += (50 - camera.fov) * (1 - Math.exp(-dt * 2));
        camera.updateProjectionMatrix();
      }
      camera.lookAt(look);
      if (shake > 0.0005) {
        camera.rotateX((Math.random() - 0.5) * shake);
        camera.rotateY((Math.random() - 0.5) * shake);
        shake *= Math.exp(-dt * 14);
      }
      const m = new THREE.Matrix4();
      for (let i = 0; i < TRAIL; i++) {
        const p = trailPts[i];
        const s = p ? seen(p) * (1 - i / TRAIL) * 0.9 : 0;
        m.makeScale(s, s, s);
        if (p) m.setPosition(p);
        trail.setMatrixAt(i, m);
      }
      trail.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    },
  };
}
