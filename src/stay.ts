import { KEY, PROJECT } from "./api";
import { visitor } from "./play-log";
import { load } from "./store";

/** 화면을 보며 쓴 시간만 센다. 가려졌거나, 손댄 지 2분이 넘으면 자리를 비운 것으로 본다 */
export function stopwatch(idle = 120_000) {
  let last = 0, touched = -Infinity, sum = 0;
  return {
    touch: (now: number) => void (touched = now),
    /** 보이는 동안 자주 부른다. 부른 사이의 시간을 더한다. 오래 멈췄다 부르면 그사이는 버린다 */
    tick(now: number, seen: boolean) {
      const gap = now - last;
      last = now;
      if (seen && gap > 0 && gap < 5000 && now - touched < idle) sum += gap;
    },
    /** 모인 초를 꺼낸다. 남은 1초 미만은 다음으로 넘긴다 */
    take(): number {
      const s = Math.floor(sum / 1000);
      sum -= s * 1000;
      return s;
    },
  };
}

const EVERY = 120_000, SOON = 5000;
export function countStay() {
  if (import.meta.env.DEV) return; // 만드는 중에 켜 둔 시간은 세지 않는다
  const w = stopwatch(), now = () => performance.now();
  let next = now() + SOON, on = false; // on: 서버가 지금 켜 둔 사람으로 알고 있는가
  const send = (left = false) => {
    const secs = w.take();
    next = now() + EVERY;
    if (secs < 1 && !(left && on)) return;
    on = !left;
    void fetch(`https://${PROJECT}.supabase.co/functions/v1/derby`, {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ do: "stay", token: load("token", ""), visitor: visitor(), secs, ...(left && { left }) }),
    }).catch(() => {});
  };
  for (const e of ["pointerdown", "pointermove", "keydown"]) addEventListener(e, () => w.touch(now()), { passive: true, capture: true });
  w.touch(now());
  setInterval(() => {
    w.tick(now(), !document.hidden);
    if (now() > next) send();
  }, 1000);
  // 폰에서는 끄는 때를 알려 주지 않으므로 가려질 때마다 보낸다
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return void (next = Math.min(next, now() + SOON));
    w.tick(now(), true);
    send(true);
  });
}
