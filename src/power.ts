import type { BatId } from "./bats";
import type { Config } from "./config";
import type { Outcome } from "./sim/contact";

/** 이번 공에 더해지는 능력. power: 배트 속도, ease: 타이밍 여유. 1이면 그대로다 */
export interface Boost { name: string; power: number; ease: number; step: number; steps: number }
interface Seen { n: number; streak: number; dry: number; homers: number; inside: boolean; outside: boolean; lucky: boolean }
/** 이 배트가 돕는 것. 배트를 고를 때 이것으로 추린다 */
export type Goal = "far" | "hit" | "coin";
interface Power { goal: Goal; name: string; steps?: number; about: string; when(s: Seen): [power: number, ease: number, step?: number] | null }

/**
 * 배트마다 하나씩 가진 능력. 혼자 하는 홈런 더비와 30초 더비, 능력을 켠 대결방에서 걸린다.
 * 랭킹전은 모두 같은 조건이어야 하고 서버가 같은 공식으로 다시 계산하므로 여기서 손대지 않는다
 */
export const POWERS: Record<BatId, Power> = {
  standard: { goal: "hit", name: "집중력", about: "홈런을 두 번 놓치면 다음 공이 치기 쉬워진다", when: (s) => (s.dry >= 2 ? [1.02, 1.3] : null) },
  light: { goal: "hit", name: "몰아치기", about: "홈런을 치면 다음 공이 치기 쉬워진다", when: (s) => (s.streak ? [1.02, 1.3] : null) },
  heavy: { goal: "far", name: "묵직한 한 방", about: "네 번째 공마다 힘이 크게 실린다", when: (s) => (s.n % 4 === 3 ? [1.07, 1.1] : null) },
  torpedo: { goal: "far", name: "몸쪽 사냥", about: "몸쪽으로 오는 공에 힘이 실린다", when: (s) => (s.inside ? [1.04, 1.1] : null) },
  metal: { goal: "far", name: "울림", about: "홈런을 치면 다음 공에 힘이 실린다", when: (s) => (s.streak ? [1.04, 1] : null) },
  blossom: { goal: "far", name: "만개", steps: 4, about: "홈런을 칠수록 힘이 쌓인다. 네 단계까지 핀다", when: (s) => (s.homers ? [1 + 0.012 * Math.min(4, s.homers), 1.05, Math.min(4, s.homers)] : null) },
  snow: { goal: "hit", name: "첫눈", about: "다섯 공마다 처음 두 공이 치기 쉬워진다", when: (s) => (s.n % 5 < 2 ? [1.02, 1.2] : null) },
  melon: { goal: "far", name: "수박 쪼개기", about: "세 번째 공마다 힘이 실린다", when: (s) => (s.n % 3 === 2 ? [1.055, 1.1] : null) },
  wave: { goal: "hit", name: "밀물", about: "두 공에 한 번 물결이 밀려와 치기 쉬워진다", when: (s) => (s.n % 2 ? [1.025, 1.15] : null) },
  bolt: { goal: "far", name: "낙뢰", about: "홈런을 두 개 칠 때마다 벼락이 실린다. 홈런을 칠 때까지 간다", when: (s) => (s.homers % 3 === 2 ? [1.08, 1.15] : null) },
  nacre: { goal: "far", name: "밀어치기", about: "바깥쪽으로 오는 공에 힘이 실린다", when: (s) => (s.outside ? [1.04, 1.1] : null) },
  flame: { goal: "far", name: "달아오름", steps: 3, about: "홈런을 이어 칠수록 뜨거워진다. 세 단계까지 오른다", when: (s) => (s.streak ? [1 + 0.025 * Math.min(3, s.streak), 1, Math.min(3, s.streak)] : null) },
  galaxy: { goal: "hit", name: "느린 별", about: "홈런을 놓치면 다음 공이 천천히 보인다", when: (s) => (s.dry ? [1.015, 1.25] : null) },
  dokkaebi: { goal: "far", name: "도깨비불", about: "열에 세 공쯤 갑자기 아주 강해진다. 언제일지는 모른다", when: (s) => (s.lucky ? [1.09, 1.25] : null) },
  tiger: { goal: "far", name: "포효", about: "홈런을 세 번 놓치면 다음 공에 힘이 크게 실린다", when: (s) => (s.dry >= 3 ? [1.1, 1.3] : null) },
  firework: { goal: "far", name: "연발", about: "홈런을 두 번 이어 치면 다음 공이 강하고 쉬워진다", when: (s) => (s.streak >= 2 ? [1.07, 1.35] : null) },
  maple: { goal: "hit", name: "늦단풍", about: "열 공마다 뒤의 다섯 공이 치기 쉬워진다", when: (s) => (s.n % 10 >= 5 ? [1.02, 1.2] : null) },
  honey: { goal: "far", name: "벌떼", steps: 3, about: "홈런을 놓칠수록 벌이 모여 힘이 실린다. 세 단계까지 모인다", when: (s) => (s.dry ? [1 + 0.02 * Math.min(3, s.dry), 1.05, Math.min(3, s.dry)] : null) },
  celadon: { goal: "hit", name: "학의 날개", about: "몸쪽이나 바깥쪽으로 오는 공이 치기 쉬워진다", when: (s) => (s.inside || s.outside ? [1.01, 1.15] : null) },
  neon: { goal: "far", name: "정조준", about: "한가운데로 오는 공에 힘이 크게 실린다", when: (s) => (s.inside || s.outside ? null : [1.07, 1.2]) },
  moon: { goal: "far", name: "차오르는 달", steps: 4, about: "공마다 달이 차오르며 힘이 쌓인다. 네 단계까지 차면 다시 기운다", when: (s) => (s.n % 5 ? [1 + 0.016 * (s.n % 5), 1.08, s.n % 5] : null) },
  dragon: { goal: "far", name: "승천", about: "홈런을 세 개 치면 용이 올라 판이 끝날 때까지 힘이 실린다", when: (s) => (s.homers >= 3 ? [1.05, 1.15] : null) },
  gold: { goal: "coin", name: "황금 손", about: "홈런과 능력 대결 승리로 받는 코인이 절반 더 많다", when: () => null },
};

/** 지금까지의 결과와 다음 공의 좌우 위치(m, 음수가 몸쪽)로 정하는 능력. 걸리지 않으면 null */
export function boostFor(id: BatId, done: Outcome[], plateX: number): Boost | null {
  let [streak, dry, homers] = [0, 0, 0];
  for (const o of done) {
    if (o === "homerun") [streak, dry, homers] = [streak + 1, 0, homers + 1];
    else [streak, dry] = [0, dry + 1];
  }
  const p = POWERS[id];
  const hit = p.when({ n: done.length, streak, dry, homers, inside: plateX < -0.04, outside: plateX > 0.04, lucky: Math.abs(Math.round(plateX * 1000)) % 10 < 3 }); // 공이 오는 자리의 mm 끝자리로 뽑아, 서버와 상대 폰에서도 같은 공에 걸린다
  return hit && { name: p.name, power: hit[0], ease: hit[1], step: hit[2] ?? 0, steps: p.steps ?? 0 };
}

/** 걸린 능력이 무엇을 얼마나 돕는지 */
export const effect = (b: Boost) => [b.power > 1 ? `힘 +${Math.round((b.power - 1) * 100)}%` : "", b.ease > 1 ? `맞히기 +${Math.round((b.ease - 1) * 100)}%` : ""].filter(Boolean).join(", ");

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

/** 홈런으로 받는 코인의 배수 */
export const coinRate = (id: BatId) => (id === "gold" ? 1.5 : 1);
