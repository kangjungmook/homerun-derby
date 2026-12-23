import * as THREE from "three";
import { BASES, ran, REACT, SPOTS, type Grab, type Play } from "../sim/field";
import { createPerson, fielderPose, mixPose, place, windupPose, type Kit } from "./people";

const NUMBERS = ["3", "4", "6", "5", "7", "8", "9"];
const HOLD_H = 1.25; // m, 송구를 받는 높이

/** at: 공이 글러브에 들어오는 시각 (s). 공과 상관없이 움직이면 ball이 null이다 */
interface Run { x: number; z: number; ball: THREE.Vector3 | null; at: number }
type Person = ReturnType<typeof createPerson>;

/** 그 루에서 송구를 받을 사람. who가 던진다 */
function cover(base: number, who: number, x: number): number {
  const [first, second] = [[0, 7], x > 0 ? [2, 1] : [1, 2], [3, 2], [8, 7]][base - 1];
  return who === first ? second : first;
}

/** 아홉 명의 움직임. 누가 언제 잡고 어디로 던지는지는 sim/field.ts가 정하고 여기서는 보여 주기만 한다. 투수와 포수는 타구에 관여할 때만 맡는다 */
export function createFielders(scene: THREE.Scene, pitcher: Person, catcher: Person) {
  const men = SPOTS.map(([x, z, v], i) => {
    const who = i === 7 ? pitcher : i === 8 ? catcher : createPerson({ glove: true, far: true });
    if (i < 7) scene.add(who.group);
    return { ...who, x, z, v, guest: i > 6, run: null as Run | null, turn: Math.atan2(-x, -z) };
  });
  let ms = -1; // 타구가 날아간 시간
  let frame = 0;
  let grab: Grab | null = null;
  let toss: Play["toss"] = null;
  const from = new THREE.Vector3(); // 던진 손
  const to = new THREE.Vector3();

  return {
    show: (on: boolean) => men.forEach((m) => { if (!m.guest) m.group.visible = on; }),
    dress: (k: Kit) => men.forEach((m, i) => { if (!m.guest) m.dress({ ...k, number: NUMBERS[i] }); }),
    reset() {
      ms = -1;
      grab = toss = null;
      for (const m of men) m.run = null;
    },
    /** 타구에 누가 어디로 뛸지 정한다. spot: 아무도 못 잡는 공을 담장까지 쫓아가 올려다볼 자리 */
    play(g: Grab | null, spot: [number, number] | null, t: Play["toss"] = null) {
      ms = 0;
      [grab, toss] = [g, t];
      const far = (x: number, z: number) => men.map((m) => ({ m, d: Math.hypot(m.x - x, m.z - z) })).filter((o) => !o.m.guest && !o.m.run).sort((a, b) => a.d - b.d);
      if (g) {
        const d = Math.hypot(g.x, g.z) || 1;
        men[g.who].run = { x: g.x + (g.x / d) * 0.45, z: g.z + (g.z / d) * 0.45, ball: new THREE.Vector3(g.x, g.y, g.z), at: g.sec };
        if (t) {
          const [x, z] = BASES[t.base - 1];
          to.set(x, HOLD_H, z);
          const r = Math.hypot(g.x - x, g.z - z) || 1;
          men[cover(t.base, g.who, g.x)].run = { x: x - ((g.x - x) / r) * 0.4, z: z - ((g.z - z) / r) * 0.4, ball: to.clone(), at: t.end };
        }
        // 가까운 두 명은 뒤를 받치러 움직인다
        for (const { m, d: gap } of far(g.x, g.z).slice(0, 2)) {
          const k = Math.min(0.45, Math.max(0, 1 - 6 / gap));
          m.run = { x: m.x + (g.x - m.x) * k, z: m.z + (g.z - m.z) * k, ball: null, at: Infinity };
        }
      } else if (spot) far(...spot)[0].m.run = { x: spot[0], z: spot[1], ball: null, at: Infinity };
    },
    setTime: (v: number) => void (ms = v),
    /** 투수(7)나 포수(8)가 타구에 뛰어들었는가 */
    busy: (i: number) => men[i].run !== null,
    /** ball: 지금 공의 자리, crouch: 투구에 맞춰 자세를 낮춘 정도. 공이 수비수에게 있거나 던져졌으면 그 자리를 돌려준다 */
    act(dt: number, time: number, ball: THREE.Vector3, crouch: number): THREE.Vector3 | null {
      let kept: THREE.Vector3 | null = null;
      frame++;
      const t = Math.max(0, ms / 1000);
      men.forEach((m, i) => {
        const r = m.run;
        if (m.guest && !r) return;
        // 가만히 있는 동안에는 세 프레임에 한 번만 자세를 새로 잡는다
        if (!m.group.visible || (ms < 0 && (frame + i) % 3)) return;
        const total = r ? Math.hypot(r.x - m.x, r.z - m.z) : 0;
        // 멈춘 데서 점점 빨라진다. 잡을 사람은 공이 올 때 닿을 만큼만 뛴다
        const pace = r?.ball ? total / ran(m.v, Math.max(0.3, r.at - REACT)) : 1;
        const s = r ? Math.min(total, ran(m.v, t - REACT) * pace) : 0;
        const k = total ? s / total : 0;
        const [x, z] = r ? [m.x + (r.x - m.x) * k, m.z + (r.z - m.z) * k] : [m.x, m.z];
        const moving = r ? Math.min(1, s / 0.8, (total - s) / 0.8) : 0;
        const throwing = toss && i === grab?.who ? t - toss.start : -9;
        const look = ms < 0 ? Math.atan2(-x, -z) : Math.atan2(ball.x - x, ball.z - z);
        const face = throwing > -0.6 ? Math.atan2(to.x - x, to.z - z)
          : r?.ball && t >= r.at ? Math.atan2(-x, -z) : moving > 0.3 ? Math.atan2(r!.x - m.x, r!.z - m.z) : look;
        const diff = Math.atan2(Math.sin(face - m.turn), Math.cos(face - m.turn));
        m.turn = ms < 0 ? face : m.turn + diff * (1 - Math.exp(-dt * 9));
        let pose = fielderPose({
          crouch: ms < 0 ? crouch : Math.max(0, 1 - t * 3), run: moving, step: s * 2.1,
          reach: r?.ball ? Math.min(1, Math.max(0, 1 - (r.at - t) / 0.35)) : 0, h: r?.ball?.y ?? 1, kept: r ? Math.max(0, t - r.at) : 0,
        }, time + i * 7.7);
        // 투수의 동작에서 다리를 든 뒤부터가 송구 동작이다. 앞으로 나가는 걸음은 줄인다
        if (throwing > -0.45) {
          const w = windupPose(Math.min(1.65, 1 + throwing * 1.1), 0, 0);
          pose = mixPose(pose, place(w, 0, -w.hip[2] * 0.6, 0), Math.min(1, (throwing + 0.45) / 0.15));
        }
        const p = place(pose, x, z, (m.turn * 180) / Math.PI);
        m.pose(p);
        if (!r?.ball || t < r.at) return;
        if (throwing < 0) from.set(...p.handR);
        if (throwing < 0 || i !== grab!.who) kept = new THREE.Vector3(...p.handL).add(new THREE.Vector3(...p.handR)).multiplyScalar(0.5);
        if (throwing > -0.25 && throwing < 0) kept = from.clone();
      });
      if (toss && t >= toss.start && t < toss.end) {
        const T = toss.end - toss.start;
        const u = (t - toss.start) / T;
        kept = from.clone().lerp(to, u);
        kept.y += 4.9 * T * T * u * (1 - u);
      }
      return kept;
    },
  };
}
