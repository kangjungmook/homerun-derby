import { KEY, PROJECT } from "./api";
import { parseSite, PLAIN, type Site } from "./site";
import { load, save } from "./store";

let now: Site = parseSite(load<unknown>("site", null)) ?? PLAIN;
now = { ...now, closed: PLAIN.closed }; // 점검은 지난번 것을 믿지 않고 서버가 말할 때만 막는다
let at = -Infinity;
export const site = () => now;

/** 운영 값을 다시 받는다. 바뀌었으면 true. 받지 못하면 알던 대로 간다 */
export async function freshSite(force = false): Promise<boolean> {
  if (!force && performance.now() - at < 120_000) return false;
  at = performance.now();
  try {
    const r = await fetch(`https://${PROJECT}.supabase.co/functions/v1/derby`, { method: "POST", headers: { apikey: KEY }, body: JSON.stringify({ do: "site" }), signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return false;
    const { doc } = await r.json(), next = doc ? parseSite(doc) : PLAIN;
    if (!next || JSON.stringify(next) === JSON.stringify(now)) return false;
    now = next;
    save("site", next);
    return true;
  } catch { return false; }
}
