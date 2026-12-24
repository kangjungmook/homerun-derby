import type { PitchType } from "./sim/pitch";

/** 고르는 화면에 놓이는 차례 */
export const PITCH_NAME: Record<PitchType, string> = {
  fastball: "직구", sinker: "투심", cutter: "커터", slider: "슬라이더", sweeper: "스위퍼",
  curve: "커브", slowcurve: "슬로커브", changeup: "체인지업", fork: "포크볼", knuckle: "너클볼",
};
