import type { BatId } from "./coins";
import type { Config } from "./config";
import type { Outcome } from "./sim/contact";

/** 이번 공에 더해지는 능력. power: 배트 속도, ease: 타이밍 여유. 1이면 그대로다 */
export interface Boost { name: string; power: number; ease: number; step: number; steps: number }
interface Seen { n: number; streak: number; dry: number; homers: number; inside: boolean }
interface Power { name: string; steps?: number; about: string; when(s: Seen): [power: number, ease: number, step?: number] | null }

/**
 * 배트마다 하나씩 가진 능력. 혼자 하는 홈런 더비와 30초 더비, 능력을 켠 대결방에서 걸린다.
 * 랭킹전은 모두 같은 조건이어야 하고 서버가 같은 공식으로 다시 계산하므로 여기서 손대지 않는다
 */
export const POWERS: Record<BatId, Power> = {
  standard: { name: "집중력", about: "홈런을 두 번 놓치면 다음 공이 치기 쉬워진다", when: (s) => (s.dry >= 2 ? [1.02, 1.3] : null) },
  light: { name: "몰아치기", about: "홈런을 치면 다음 공이 치기 쉬워진다", when: (s) => (s.streak ? [1.02, 1.3] : null) },
  heavy: { name: "묵직한 한 방", about: "네 번째 공마다 힘이 크게 실린다", when: (s) => (s.n % 4 === 3 ? [1.07, 1.1] : null) },
  torpedo: { name: "몸쪽 사냥", about: "몸쪽으로 오는 공에 힘이 실린다", when: (s) => (s.inside ? [1.04, 1.1] : null) },
  metal: { name: "울림", about: "홈런을 치면 다음 공에 힘이 실린다", when: (s) => (s.streak ? [1.04, 1] : null) },
  blossom: { name: "만개", steps: 4, about: "홈런을 칠수록 힘이 쌓인다. 네 단계까지 핀다", when: (s) => (s.homers ? [1 + 0.012 * Math.min(4, s.homers), 1.05, Math.min(4, s.homers)] : null) },
  melon: { name: "수박 쪼개기", about: "세 번째 공마다 힘이 실린다", when: (s) => (s.n % 3 === 2 ? [1.055, 1.1] : null) },
  wave: { name: "밀물", about: "두 공에 한 번 물결이 밀려와 치기 쉬워진다", when: (s) => (s.n % 2 ? [1.025, 1.15] : null) },
  bolt: { name: "낙뢰", about: "홈런을 두 개 칠 때마다 벼락이 실린다. 홈런을 칠 때까지 간다", when: (s) => (s.homers % 3 === 2 ? [1.08, 1.15] : null) },
  flame: { name: "달아오름", steps: 3, about: "홈런을 이어 칠수록 뜨거워진다. 세 단계까지 오른다", when: (s) => (s.streak ? [1 + 0.025 * Math.min(3, s.streak), 1, Math.min(3, s.streak)] : null) },
  galaxy: { name: "느린 별", about: "홈런을 놓치면 다음 공이 천천히 보인다", when: (s) => (s.dry ? [1.015, 1.25] : null) },
  gold: { name: "황금 손", about: "홈런과 능력 대결 승리로 받는 코인이 절반 더 많다", when: () => null },
};

/** 지금까지의 결과와 다음 공의 좌우 위치(m, 음수가 몸쪽)로 정하는 능력. 걸리지 않으면 null */
export function boostFor(id: BatId, done: Outcome[], plateX: number): Boost | null {
  let [streak, dry, homers] = [0, 0, 0];
  for (const o of done) {
    if (o === "homerun") [streak, dry, homers] = [streak + 1, 0, homers + 1];
    else [streak, dry] = [0, dry + 1];
  }
  const p = POWERS[id];
  const hit = p.when({ n: done.length, streak, dry, homers, inside: plateX < -0.04 });
  return hit && { name: p.name, power: hit[0], ease: hit[1], step: hit[2] ?? 0, steps: p.steps ?? 0 };
}

export const boosted = (s: Config["swing"], b: Boost): Config["swing"] =>
  ({ ...s, batKmh: s.batKmh * b.power, whiffMs: s.whiffMs * b.ease, lossTiming: s.lossTiming / b.ease });

/** 능력의 규칙이 같은지 견주는 값. 두 폰의 규칙이 다르면 서로 다른 점수가 나온다 */
export function powerRules(): number {
  let h = 0x811c9dc5;
  for (const id of Object.keys(POWERS) as BatId[])
    for (let n = 0; n <= 5; n++)
      for (let bits = 0; bits < 1 << n; bits++) {
        const done = Array.from({ length: n }, (_, i): Outcome => (bits & (1 << i) ? "homerun" : "take"));
        for (const x of [-0.1, 0.1]) for (const ch of JSON.stringify(boostFor(id, done, x))) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
      }
  return h;
}

/** 무엇이 얼마나 좋아졌는지 한 줄로 */
export const gainOf = (b: Boost) => [b.power > 1 && `힘 +${Math.round((b.power - 1) * 100)}%`, b.ease > 1 && `타이밍 여유 +${Math.round((b.ease - 1) * 100)}%`].filter(Boolean).join("  ");

/** 홈런으로 받는 코인의 배수 */
export const coinRate = (id: BatId) => (id === "gold" ? 1.5 : 1);
