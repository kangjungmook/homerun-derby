import { BAT_IDS, kindOf, type BatId } from "./coins";
import { powerRules } from "./power";
import { CONFIG, isBat, type BatKind, type Config, type Level } from "./config";
import { nameProblem } from "./name";
import type { SwingInput } from "./sim/contact";
import { playDuel, throwDuel, type Duel, type PitchInput, type Player, type Turn } from "./sim/duel";
import { SPOTS } from "./sim/field";
import { rulesOf } from "./sim/game";
import { realStart, stepReal, type Real } from "./sim/inning";
import { botSwing, saveStart, stepSave } from "./sim/save";

/** 서로 주고받는 말. 늘 아는 것을 통째로 보내므로, 몇 개를 놓치거나 새로고침해도 다음 말 하나로 이어진다 */
export interface Say {
  v: string; // 규칙이 같은 버전인지
  id: string;
  to: string | null; // 상대로 정한 사람
  role: Player; // 0 방을 연 사람, 1 초대받은 사람
  name: string;
  bat: BatKind;
  skin?: BatId; // 겉모습과 능력. 예전 버전은 보내지 않는다
  g: number; // 몇 번째 판
  want: number; // 하고 싶은 판. 둘 다 g보다 크면 새 판을 연다
  log: Turn[]; // 끝난 공
  thrown: PitchInput | null; // 던졌지만 아직 치지 않은 공
  go: number; // 타자가 이 번호의 공을 보기 시작했다
  hold: boolean; // 투수가 코스를 잡고 있다
  cut: number; // 이번 판에서 던지기 전에 무른 횟수 (양쪽 합)
  next: number; // 여기까지의 결과를 다 봤다
  bye?: boolean;
}
export type Trouble = "full" | "version" | "bye" | null;

const version = `${rulesOf(CONFIG)}/${JSON.stringify([CONFIG.duel, CONFIG.zone, CONFIG.flow, CONFIG.real, SPOTS])}`;
/** 5구 교대 홈런 대결, 1이닝 실전 야구 */
export type Mode = "derby" | "real";
/** 대결에서는 금속 배트를 쓰지 않는다 */
export const duelBat = (b: BatKind): BatKind => (b === "metal" ? "standard" : b);

export const duelSkin = (id: BatId): BatId => (kindOf(id) === "metal" ? "standard" : id);

/** power: 배트의 능력을 쓰는 방. 홈런 더비에서만 켤 수 있다 */
export function createMatch(me: { id: string; role: Player; name: string; bat: BatKind; skin?: BatId; mode?: Mode; power?: boolean }, c: Config = CONFIG) {
  const real = me.mode === "real";
  const power = !real && !!me.power;
  const v = version + (real ? "/real" : "") + (power ? `/power${powerRules()}` : "");
  const my: Say = { v, id: me.id, to: null, role: me.role, name: me.name, bat: duelBat(me.bat), skin: duelSkin(me.skin ?? me.bat), g: 0, want: 0, log: [], thrown: null, go: -1, hold: false, cut: 0, next: 0 };
  let peer: { name: string; bat: BatKind; skin: BatId } | null = null;
  let trouble: Trouble = null;
  let asked = false;
  let their = { next: 0, hold: false };

  /** 이번 판에서 내 자리. 판마다 먼저 던지는 사람을 바꾼다 */
  const side = () => (my.role ^ (my.g & 1)) as Player;
  const bats = (): [BatKind, BatKind] => {
    const both: [BatKind, BatKind] = [my.bat, peer?.bat ?? "standard"];
    return side() === 0 ? both : [both[1], both[0]];
  };
  const skins = (): [BatId, BatId] => {
    const both: [BatId, BatId] = [my.skin!, peer?.skin ?? "standard"];
    return side() === 0 ? both : [both[1], both[0]];
  };
  // 실전은 공이 많으므로 이미 계산한 데까지는 다시 하지 않는다
  let done: { turn: Turn; s: Real }[] = [];
  const play = (turns: Turn[]): Duel | Real => {
    if (!real) return playDuel(turns, c, bats(), power ? skins() : undefined);
    let n = 0;
    while (n < turns.length && done[n]?.turn === turns[n]) n++;
    done.length = n;
    for (; n < turns.length; n++) done.push({ turn: turns[n], s: stepReal(done[n - 1]?.s ?? realStart(), turns[n], c, bats()) });
    return done.at(-1)?.s ?? realStart();
  };
  const begin = (g: number) => {
    Object.assign(my, { g, want: g, log: [], thrown: null, go: -1, hold: false, cut: 0, next: 0 });
    their = { next: 0, hold: false };
    done = [];
  };

  /** 상대가 보낸 겉모습. 쥔 배트와 종류가 다르면 믿지 않는다 */
  const skinOf = (m: Say): BatId => (BAT_IDS.includes(m.skin!) && duelBat(kindOf(m.skin!)) === duelBat(m.bat) ? duelSkin(m.skin!) : duelBat(m.bat));

  /** 상대의 말을 듣는다. 규칙에 맞지 않는 말은 버린다 */
  function hear(raw: unknown): void {
    const m = raw as Say;
    if (!m || typeof m !== "object" || typeof m.id !== "string" || m.id === my.id || m.role !== 1 - my.role) return;
    if (my.to && m.id !== my.to) return;
    if (m.to !== null && m.to !== my.id) {
      if (my.role === 1) trouble = "full"; // 방 주인이 다른 사람과 겨루고 있다
      return;
    }
    if (m.v !== v) return void (trouble = "version");
    if (m.bye) {
      if (my.to) trouble = "bye";
      return;
    }
    if (![m.g, m.want, m.go, m.cut, m.next].every(Number.isInteger) || !Array.isArray(m.log) || !isBat(m.bat)) return;
    trouble = null;
    my.to = m.id;
    peer ??= { name: typeof m.name === "string" && m.name && !nameProblem(m.name) ? m.name : "손님", bat: duelBat(m.bat), skin: skinOf(m) };
    if (m.g > my.g) begin(m.g); // 상대가 이미 새 판을 열었거나, 내가 새로고침했다
    else if (m.want > my.g && my.want > my.g) begin(my.g + 1);
    asked = m.want > my.g;
    if (m.g !== my.g) return;
    their = { next: Math.max(their.next, m.next), hold: m.hold === true };
    try {
      if (m.log.length > my.log.length) {
        if (JSON.stringify(m.log.slice(0, my.log.length)) !== JSON.stringify(my.log)) return;
        // 내가 던진 공을 바꿔 적은 기록도 받지 않는다
        if (my.thrown && JSON.stringify(m.log[my.log.length].pitch) !== JSON.stringify(my.thrown)) return;
        const log = [...my.log, ...m.log.slice(my.log.length)];
        play(log);
        Object.assign(my, { log, thrown: null });
      }
      if (m.log.length !== my.log.length) return;
      if (m.cut > my.cut) Object.assign(my, { cut: m.cut, thrown: null, go: -1 });
      if (m.cut < my.cut) return; // 무르기 전에 보낸 말이 늦게 왔다
      if (m.thrown && !my.thrown && play(my.log).pitcher !== null) {
        throwDuel(m.thrown, c);
        my.thrown = m.thrown;
      }
      if (m.go === my.log.length) my.go = m.go;
    } catch { /* 규칙에 맞지 않는 공이나 스윙 */ }
  }

  return {
    say: (bye = false): Say => (bye ? { ...my, bye } : my),
    hear, side, bats, skins, play, power,
    get peer() { return peer; },
    get trouble() { return trouble; },
    /** 상대가 한 판 더 하자고 했는가 */
    get asked() { return asked; },
    get g() { return my.g; },
    get log(): readonly Turn[] { return my.log; },
    get thrown() { return my.thrown; },
    /** n번째 공을 타자가 보기 시작했는가 */
    seen: (n: number) => my.go >= n || my.log.length > n,
    throw: (p: PitchInput) => void Object.assign(my, { thrown: p, hold: false }),
    hold: (on: boolean) => void (my.hold = on),
    get theyHold() { return their.hold; },
    /** 던진 공을 무른다. 투수는 다시 고르고, 타자는 다시 기다린다 */
    cancel: () => void Object.assign(my, { cut: my.cut + 1, thrown: null, go: -1 }),
    /** n번째 공까지의 결과를 다 봤다. 둘 다 봐야 다음 공으로 간다 */
    pass: (n: number) => void (my.next = n),
    passed: (n: number) => [my.next >= n, their.next >= n] as const,
    watch: () => void (my.go = my.log.length),
    /** 타자의 답: 스윙 또는 지켜봄 */
    answer(swing: SwingInput | null) {
      if (!my.thrown) return;
      my.log = [...my.log, { pitch: my.thrown, swing }];
      my.thrown = null;
    },
    again: () => void (my.want = my.g + 1),
    get waiting() { return my.want > my.g; },
  };
}
export type Match = ReturnType<typeof createMatch>;

/** 투수 모드의 상대. 던지면 곧바로 답하는 컴퓨터 타자라서, 화면은 친구가 칠 때와 똑같이 움직인다 */
export function createBot(seed: number, level: Level): Match {
  let s = saveStart(level);
  let log: Turn[] = [];
  let mine = 0;
  return {
    ...createMatch({ id: "me", role: 0, name: "나", bat: "standard", mode: "real" }),
    peer: { name: "상대", bat: "standard", skin: "standard" },
    side: () => 0,
    get log(): readonly Turn[] { return log; },
    play: (turns) => (s = turns.length ? stepSave(s, turns.at(-1)!, CONFIG) : s),
    throw: (pitch) => void (log = [...log, { pitch, swing: botSwing(seed, s, throwDuel(pitch, CONFIG), level, CONFIG, seed % 9) }]),
    seen: (n) => log.length > n,
    pass: (n) => void (mine = n),
    passed: (n) => [mine >= n, true] as const,
  };
}
