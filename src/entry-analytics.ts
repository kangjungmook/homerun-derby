import { PROJECT, KEY } from "./api";
import type { Browser, Device, EntryMethod, Platform } from "./entry-event";
import { visitor } from "./play-log";
import { load } from "./store";
import { version } from "../package.json";

const sent = new Set<EntryMethod>();

/** 홈에 실제로 입장했을 때 페이지당 방식별로 한 번 전송한다. */
export function trackEntry(method: EntryMethod) {
  if (import.meta.env.DEV || sent.has(method)) return; // 만드는 중에 연 것은 세지 않는다
  sent.add(method);
  const ua = navigator.userAgent;
  const platform: Platform = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/i.test(ua) ||
    (/Mac/i.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : /Windows/i.test(ua) ? "windows" :
    /Mac/i.test(ua) ? "macos" : /Linux/i.test(ua) ? "linux" : "other";
  const device: Device = /iPad|Tablet/i.test(ua) || (platform === "ios" && !/iPhone|iPod/i.test(ua)) ||
    (platform === "android" && !/Mobile/i.test(ua)) ? "tablet" : /Mobile|iPhone|iPod/i.test(ua) ? "mobile" : "desktop";
  const browser: Browser = /Edg|EdgiOS|EdgA/i.test(ua) ? "edge" : /Firefox|FxiOS/i.test(ua) ? "firefox" :
    /Chrome|CriOS/i.test(ua) ? "chrome" : /Safari/i.test(ua) ? "safari" : "other";
  const language = navigator.language.split(/[-_]/)[0].toLowerCase();
  void fetch(`https://${PROJECT}.supabase.co/functions/v1/derby`, {
    method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, keepalive: true,
    body: JSON.stringify({ do: "entry", token: load("token", ""), visitor: visitor(), event: { method, device, browser, platform, version,
      language: /^[a-z]{2,3}$/.test(language) ? language : "und" } }),
  }).then((r) => { if (!r.ok) throw new Error("entry unavailable"); }).catch(() => {
    sent.delete(method); // 통계 전송 실패가 게임 입장을 막지 않는다.
  });
}
