export type EntryMethod = "guest" | "google";
export type Device = "mobile" | "tablet" | "desktop";
export type Browser = "chrome" | "safari" | "firefox" | "edge" | "other";
export type Platform = "android" | "ios" | "windows" | "macos" | "linux" | "other";

export interface EntryEvent {
  method: EntryMethod;
  device: Device;
  browser: Browser;
  platform: Platform;
  version: string;
  language: string;
}

/** 서버에 저장할 이용 통계의 형식과 범위를 확인한다. */
export function parseEntry(value: unknown): EntryEvent | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const oneOf = (x: unknown, choices: string[]) => typeof x === "string" && choices.includes(x);
  if (!oneOf(v.method, ["guest", "google"]) || !oneOf(v.device, ["mobile", "tablet", "desktop"]) ||
      !oneOf(v.browser, ["chrome", "safari", "firefox", "edge", "other"]) ||
      !oneOf(v.platform, ["android", "ios", "windows", "macos", "linux", "other"]) ||
      typeof v.version !== "string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[a-zA-Z0-9.]{1,20})?$/.test(v.version) ||
      typeof v.language !== "string" || !/^[a-zA-Z]{2,3}$/.test(v.language)) return null;
  return { method: v.method as EntryMethod, device: v.device as Device, browser: v.browser as Browser,
    platform: v.platform as Platform, version: v.version, language: v.language.toLowerCase() };
}
