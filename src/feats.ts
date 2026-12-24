import { give, unlock } from "./coins";
import { FREE_FACES } from "./face";
import type { End } from "./profile";
import { plus, profile, type Profile } from "./profile";
import { QUESTS, statOf, type Quest } from "./quest";
import { load, save } from "./store";

const NONE: Profile = { games: 0, homers: 0, paid: 0, best: 0, most: 0, won: 0, lost: 0, ab: 0, hits: 0 };
/** 이 폰에서 끝낸 판을 더해 둔다. 로그인하지 않은 사람도 도전과제를 할 수 있게 한다 */
export const count = (e: End) => save("feats", plus({ ...NONE, ...load("feats", {}) }, e));

const claimed = () => load<string[]>("claimed", []);
/** 도전과제마다 지금 어디까지 왔는지. 계정의 기록과 이 폰의 기록 가운데 많은 쪽을 본다 */
export function feats() {
  const [mine, here, got] = [profile() ?? NONE, { ...NONE, ...load("feats", {}) }, claimed()], boss = load("beaten", 0);
  return QUESTS.map((q) => {
    const now = Math.min(q.goal, Math.max(statOf(mine, q.stat, boss), statOf(here, q.stat, boss)));
    return { q, now, got: got.includes(q.id), ready: now >= q.goal && !got.includes(q.id) };
  });
}
export const readyCount = () => feats().filter((f) => f.ready).length;
/** 보상을 받는다. 두 번 받지 않는다 */
export function claim(q: Quest): boolean {
  if (!feats().some((f) => f.q === q && f.ready)) return false;
  save("claimed", [...claimed(), q.id]);
  if (q.coin) give(q.coin);
  if (q.bat) unlock(q.bat);
  return true;
}
/** 새로 이룬 도전과제. 한 번 알린 것은 다시 알리지 않는다 */
export function fresh(): Quest[] {
  const told = load<string[]>("told", []), now = feats().filter((f) => f.ready && !told.includes(f.q.id)).map((f) => f.q);
  if (now.length) save("told", [...told, ...now.map((q) => q.id)]);
  return now;
}
/** 이 그림을 골라 쓸 수 있는가 */
export const hasFace = (n: number) => n < FREE_FACES || QUESTS.some((q) => q.face === n && claimed().includes(q.id));
