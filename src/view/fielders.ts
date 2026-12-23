import * as THREE from "three";
import type { Config } from "../config";
import { fenceAt } from "../sim/flight";
import { createPerson, fielderPose, place, type Kit } from "./people";

/** 1루수, 2루수, 유격수, 3루수, 좌익수, 중견수, 우익수가 서는 자리와 뛰는 빠르기(m/s) */
const SPOTS = [[20, -27, 6], [9.5, -41, 6], [-10, -41, 6], [-20, -27, 6], [-31, -76, 7.3], [8, -91, 7.3], [31, -76, 7.3]];
const NUMBERS = ["3", "4", "6", "5", "7", "8", "9"];
const REACT = 0.35; // s, 타구를 보고 뛰기 시작할 때까지
const REACH = 0.9; // m, 몸을 던지지 않고 글러브가 닿는 거리
const STEP = 240;

interface Run { x: number; z: number; ball: THREE.Vector3 | null; at: number }

/** 아홉 명 중 투수와 포수를 뺀 일곱. 보여 주기만 하고 판정에는 관여하지 않는다 */
export function createFielders(scene: THREE.Scene, park: Config["park"]) {
  const men = SPOTS.map(([x, z, v]) => {
    const who = createPerson({ glove: true, far: true });
    scene.add(who.group);
    return { ...who, x, z, v, run: null as Run | null, turn: Math.atan2(-x, -z) };
  });
  let ms = -1; // 타구가 날아간 시간
  let frame = 0;

  return {
    show: (on: boolean) => men.forEach((m) => void (m.group.visible = on)),
    dress: (k: Kit) => men.forEach((m, i) => m.dress({ ...k, number: NUMBERS[i] })),
    reset() {
      ms = -1;
      for (const m of men) m.run = null;
    },
    /** 타구를 보고 누가 어디로 뛸지 정한다. 잡으면 그 시각(ms), 못 잡으면 Infinity. early: 떨어지기 전에도 잡는가 */
    play(path: number[], landStep: number, kind: "out" | "in" | "foul", early: boolean): number {
      ms = 0;
      const far = (x: number, z: number) => men.map((m) => ({ m, d: Math.hypot(m.x - x, m.z - z) })).sort((a, b) => a.d - b.d);
      const last = path.length / 3 - 1;
      if (kind === "in") {
        for (let i = Math.round(REACT * STEP); i <= last; i += 4) {
          const [x, y, z] = path.slice(i * 3, i * 3 + 3);
          if (y > 2.1 || (!early && i < landStep)) continue;
          const got = men.map((m) => ({ m, spare: m.v * (i / STEP - REACT) + REACH - Math.hypot(m.x - x, m.z - z) })).sort((a, b) => b.spare - a.spare)[0];
          if (got.spare < 0) continue;
          const d = Math.hypot(x, z);
          const ball = new THREE.Vector3(x, y, z);
          got.m.run = { x: x + (x / d) * 0.45, z: z + (z / d) * 0.45, ball, at: i / STEP };
          // 가까운 두 명은 뒤를 받치러 움직인다
          for (const { m, d: gap } of far(x, z).filter((o) => o.m !== got.m).slice(0, 2)) {
            const k = Math.min(0.45, Math.max(0, 1 - 6 / gap));
            m.run = { x: m.x + (x - m.x) * k, z: m.z + (z - m.z) * k, ball: null, at: Infinity };
          }
          return (i / STEP) * 1000;
        }
      }
      if (kind !== "foul") {
        // 담장까지 쫓아가 올려다본다
        const [x, z] = [path[landStep * 3], path[landStep * 3 + 2]];
        const d = Math.hypot(x, z);
        const to = Math.min(d, fenceAt(x, z, park) - 1.6) / d;
        far(x, z)[0].m.run = { x: x * to, z: z * to, ball: null, at: Infinity };
      }
      return Infinity;
    },
    setTime: (v: number) => void (ms = v),
    /** ball: 지금 공의 자리, crouch: 투구에 맞춰 자세를 낮춘 정도. 공을 잡고 있으면 그 자리를 돌려준다 */
    act(dt: number, time: number, ball: THREE.Vector3, crouch: number): THREE.Vector3 | null {
      let kept: THREE.Vector3 | null = null;
      frame++;
      men.forEach((m, i) => {
        // 가만히 있는 동안에는 세 프레임에 한 번만 자세를 새로 잡는다
        if (!m.group.visible || (ms < 0 && (frame + i) % 3)) return;
        const t = Math.max(0, ms / 1000);
        const r = m.run;
        const total = r ? Math.hypot(r.x - m.x, r.z - m.z) : 0;
        const s = r ? Math.min(total, Math.max(0, t - REACT) * m.v) : 0;
        const k = total ? s / total : 0;
        const [x, z] = r ? [m.x + (r.x - m.x) * k, m.z + (r.z - m.z) * k] : [m.x, m.z];
        const moving = r ? Math.min(1, s / 0.8, (total - s) / 0.8) : 0;
        const look = ms < 0 ? Math.atan2(-x, -z) : Math.atan2(ball.x - x, ball.z - z);
        const face = r?.ball && t >= r.at ? Math.atan2(-x, -z) : moving > 0.3 ? Math.atan2(r!.x - m.x, r!.z - m.z) : look;
        const diff = Math.atan2(Math.sin(face - m.turn), Math.cos(face - m.turn));
        m.turn = ms < 0 ? face : m.turn + diff * (1 - Math.exp(-dt * 9));
        const p = place(fielderPose({
          crouch: ms < 0 ? crouch : Math.max(0, 1 - t * 3), run: moving, step: s * 2.1,
          reach: r?.ball ? Math.min(1, Math.max(0, 1 - (r.at - t) / 0.35)) : 0, h: r?.ball?.y ?? 1, kept: r ? Math.max(0, t - r.at) : 0,
        }, time + i * 7.7), x, z, (m.turn * 180) / Math.PI);
        m.pose(p);
        if (r?.ball && t >= r.at) kept = new THREE.Vector3(...p.handL).add(new THREE.Vector3(...p.handR)).multiplyScalar(0.5);
      });
      return kept;
    },
  };
}
