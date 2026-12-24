import * as THREE from "three";
import type { Config } from "../config";
import type { Bases, Play } from "../sim/field";
import { BASES } from "../sim/field";
import { createPerson, place, readyPose, running, type Kit } from "./people";

/** 타석, 1루, 2루, 3루, 홈 */
const STOPS = [[-0.9, 0], ...BASES];
const LEAD = 3; // m, 루에서 떨어져 선 거리

/** 루에 나간 주자 셋과, 치고 달리는 타자. 어디까지 뛰는지는 sim/field.ts가 정한다 */
export function createRunners(scene: THREE.Scene, batter: ReturnType<typeof createPerson>, c: Config) {
  const men = [1, 2, 3].map((base) => {
    const who = createPerson({ helmet: true, far: true });
    who.group.visible = false;
    scene.add(who.group);
    return { ...who, base };
  });
  let on: Bases = [false, false, false];
  let play: Play | null = null;
  let shown = true;
  let ms = -1;
  /** 지금 뛰고 있는 사람. 앞선 주자부터, 타자는 맨 뒤 */
  const moving: { name: string; x: number; z: number; deg: number }[] = [];
  const F = c.real;

  /** 출발한 루에서 dist(m)만큼 나아간 자리와 방향 */
  const along = (from: number, dist: number) => {
    let [i, d] = [from, dist];
    for (;; i++) {
      const [a, b] = [STOPS[i], STOPS[i + 1]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= L || i === 3) {
        const k = Math.min(1, d / L);
        return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, deg: (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI };
      }
      d -= L;
    }
  };
  const length = (from: number, to: number) => {
    let L = 0;
    for (let i = from; i < to; i++) L += Math.hypot(STOPS[i + 1][0] - STOPS[i][0], STOPS[i + 1][1] - STOPS[i][1]);
    return L;
  };

  return {
    moving,
    show(v: boolean) { shown = v; },
    /** 공을 기다리는 동안 루에 선 주자들과 그들의 옷 */
    set(bases: Bases, kits: Kit[]) {
      men.forEach((m, i) => { if (bases[i]) m.dress(kits[i]); });
      on = bases;
      play = null;
      ms = -1;
    },
    run(p: Play) {
      play = p;
      ms = 0;
    },
    setTime: (v: number) => void (ms = v),
    /** 타자가 달리고 있으면 true. 그때는 타석의 자세를 잡지 않는다 */
    act(time: number, crouch: number): boolean {
      const t = ms / 1000;
      moving.length = 0;
      for (const m of men) {
        m.group.visible = shown && on[m.base - 1];
        if (!m.group.visible) continue;
        const move = play?.moves.find((v) => v.from === m.base);
        if (!move || move.to === m.base) {
          const p = along(m.base, LEAD);
          m.pose(place(readyPose(play ? 0 : crouch, time + m.base * 5), p.x, p.z, -Math.atan2(p.x, -p.z) * 57.3)); // 홈 쪽을 본다
          continue;
        }
        const total = length(m.base, move.to) - LEAD;
        const start = move.tag ? play!.grab!.sec : 0.15;
        const sec = move.tag ? F.tagSec : F.leadSec + (move.to - m.base - 1) * F.baseSec - start;
        const s = Math.min(move.out ? 0.94 : 1, Math.max(0, (t - start) / sec)) * total; // 잡힌 주자는 루에 닿지 못한다
        const p = along(m.base, LEAD + s);
        m.group.visible = move.to < 4 || s < total;
        if (m.group.visible) moving.unshift({ name: `${m.base}루 주자`, ...p });
        m.pose(place(s > 0 && s < total * (move.out ? 0.94 : 1) ? running(s * 2.1) : readyPose(0, time), p.x, p.z, p.deg));
      }
      const me = play?.moves.at(-1);
      if (!me || t < 0.55) return false;
      // 뜬공이 잡히면 1루로 가다 멈춘다
      const goal = me.to || 1;
      const total = length(0, goal);
      const end = F.firstSec + (goal - 1) * F.baseSec;
      const s = Math.min(1, ((me.to ? t : Math.min(t, play!.grab!.sec)) - 0.55) / (end - 0.55)) * total;
      const p = along(0, s);
      const going = s < total && (me.to || t < play!.grab!.sec);
      moving.push({ name: "타자", ...p });
      batter.pose(place(going ? running(s * 2.1) : readyPose(0, time), p.x, p.z, p.deg));
      return true;
    },
  };
}
