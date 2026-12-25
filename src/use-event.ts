/** 새로 넣은 것을 얼마나 쓰는지 센다. 누가 했는지는 보내지도 적지도 않는다. 서버가 아는 이름만 받는다
 *  pitch: 투수 모드에서 던진 구종, bat와 fit과 cheer: 상점에서 산 것, quest: 보상을 받은 도전과제 */
export const USES = {
  pitch: ["fastball", "sinker", "slider", "sweeper", "curve", "changeup", "cutter", "fork", "slowcurve", "knuckle"],
  bat: ["blossom", "snow", "melon", "wave", "bolt", "nacre", "flame", "galaxy", "dokkaebi", "gold", "tiger", "firework", "maple", "honey", "celadon", "neon", "moon", "dragon"],
  fit: ["0", "1", "2", "3", "4", "5", "6", "7", "8"],
  cheer: ["sky", "flip", "flash", "show"],
  quest: ["hr1", "hr50", "hr200", "hr500", "far130", "far145", "most10", "win5", "win20", "hit30", "boss3", "bossAll", "play30", "play100", "lv5", "lv15"],
};
export type UseKind = keyof typeof USES;
export interface Use { kind: UseKind; item: string; n: number }

/** 폰이 보낸 것에서 아는 값만 담는다. 하나라도 다르면 null */
export function parseUses(value: unknown): Use[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 20) return null;
  const out: Use[] = [];
  for (const v of value) {
    if (!v || typeof v !== "object" || typeof v.kind !== "string" || !Object.hasOwn(USES, v.kind) || !USES[v.kind as UseKind].includes(v.item) || !Number.isInteger(v.n) || v.n < 1 || v.n > (v.kind === "pitch" ? 100 : 1)) return null;
    out.push({ kind: v.kind, item: v.item, n: v.n });
  }
  // 같은 줄이 두 번 오면 한 번에 더하지 못한다
  return new Set(out.map((u) => u.kind + u.item)).size === out.length ? out : null;
}
