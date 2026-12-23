import type { Config } from "../config";
import { flyHit, type Ball, type HitFlight } from "./flight";
import { cos, DEG, RPM, sin } from "./math";
import type { Pitch } from "./pitch";

/** 서버로 보낼 입력. 전부 정수라 직렬화해도 값이 변하지 않는다. */
export interface SwingInput {
  t: number; // 투구 시작부터 배트가 공 자리를 지난 순간까지, 0.1ms 단위
  x: number; // 배트 중심, mm
  y: number;
  a: number; // 민 방향, 0.1도 단위. 0은 가운데, 음수면 왼쪽
  s: number; // 민 빠르기, mm/s
}

export type Outcome = "take" | "whiff" | "foul" | "grounder" | "liner" | "fly" | "homerun";

export interface SwingResult {
  outcome: Outcome;
  timingMs: number | null; // 음수면 빠름
  missX: number | null; // m, 공 - 배트 중심
  missY: number | null;
  solid: boolean;
  batKmh: number;
  exitKmh: number;
  launchDeg: number;
  sprayDeg: number; // 음수면 좌측(당겨침)
  backspin: number; // rpm
  distance: number; // m
  flight: HitFlight | null;
}

/** 배럴 타구: 98mph는 26~30도, 빠를수록 넓어져 116mph는 8~50도 (Statcast 기준을 직선으로 이음) */
export function barrel(r: SwingResult): boolean {
  const mph = r.exitKmh / 1.609344;
  const t = Math.min(1, (mph - 98) / 18);
  return r.outcome !== "foul" && t >= 0 && r.launchDeg >= 26 - 18 * t && r.launchDeg <= 30 + 20 * t;
}

export function launch(
  kmh: number, launchDeg: number, sprayDeg: number, backspin: number, sidespin: number,
  p: Ball["p"],
): Ball {
  const s = kmh / 3.6;
  const cl = cos(launchDeg * DEG);
  const sx = sin(sprayDeg * DEG);
  const cx = cos(sprayDeg * DEG);
  return {
    p: [...p],
    v: [s * cl * sx, s * sin(launchDeg * DEG), -s * cl * cx],
    w: [backspin * RPM * cx, sidespin * RPM, backspin * RPM * sx],
  };
}

export function resolveSwing(pitch: Pitch, input: SwingInput | null, c: Config): SwingResult {
  const none: SwingResult = {
    outcome: "take", timingMs: null, missX: null, missY: null, solid: false,
    batKmh: 0, exitKmh: 0, launchDeg: 0, sprayDeg: 0, backspin: 0, distance: 0, flight: null,
  };
  if (!input) return none;
  const S = c.swing;
  const timingMs = input.t / 10 - pitch.plateSec * 1000;
  const missX = pitch.plateX - input.x / 1000;
  const missY = pitch.plateY - input.y / 1000;
  const nt = timingMs / S.whiffMs;
  const nx = missX / S.whiffWidth;
  const ny = missY / S.whiffHeight;
  const batKmh = S.batKmh * (S.softest + (1 - S.softest) * Math.min(1, input.s / 1000 / S.fullSpeed));
  const seen = { ...none, timingMs, missX, missY, batKmh };
  if (nt * nt > 1 || nx * nx + ny * ny > 1) return { ...seen, outcome: "whiff" };

  const off = (missX - S.sweetX) / S.whiffWidth; // 음수면 손잡이 쪽에 맞았다
  const quality =
    (1 - S.lossHeight * ny * ny) * (1 - (off < 0 ? S.lossHandle : S.lossTip) * off * off) * (1 - S.lossTiming * nt * nt);
  const exitKmh =
    quality * (S.restitution * pitch.plateSpeed * 3.6 + (1 + S.restitution) * batKmh);
  const launchDeg = S.baseLaunchDeg + S.launchDegPerMiss * ny;
  const sprayDeg = input.a / 10 + timingMs * S.sprayDegPerMs;
  const spin = S.baseBackspin + S.backspinPerMiss * ny;
  const backspin = Math.max(-S.maxBackspin, Math.min(S.maxBackspin, spin));
  const sidespin = (-sprayDeg / 45) * S.sideSpin;

  const flight = flyHit(
    launch(exitKmh, launchDeg, sprayDeg, backspin, sidespin, [pitch.plateX, pitch.plateY, 0]), c,
  );
  const outcome: Outcome = flight.homeRun ? "homerun"
    : !flight.fair ? "foul"
    : launchDeg < 8 ? "grounder"
    : launchDeg < 21 ? "liner"
    : "fly";
  return {
    ...seen, outcome, solid: outcome === "homerun" || (quality >= S.solid && outcome !== "foul"),
    exitKmh, launchDeg, sprayDeg, backspin, distance: flight.distance, flight,
  };
}
