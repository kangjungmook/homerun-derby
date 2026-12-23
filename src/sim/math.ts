// 서버 재검증용: Math.sin/cos/pow 등은 엔진마다 끝자리가 다를 수 있어 sim 안에서 쓰지 않는다.
// 사칙연산과 Math.sqrt는 IEEE 754로 결과가 고정된다.
export type Vec = [number, number, number];

export const DEG = 3.141592653589793 / 180;
export const RPM = (2 * 3.141592653589793) / 60;

/** |x| <= pi 에서만 쓴다. */
export function sin(x: number): number {
  const x2 = x * x;
  let term = x;
  let sum = x;
  for (let n = 1; n <= 12; n++) {
    term *= -x2 / (2 * n * (2 * n + 1));
    sum += term;
  }
  return sum;
}

export function cos(x: number): number {
  const s = sin(x / 2);
  return 1 - 2 * s * s;
}

export const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

/** mulberry32: 정수 연산만 쓰는 시드 난수 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
