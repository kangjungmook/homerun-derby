/**
 * 느린 폰에서만 해상도를 낮춘다. 30장마다 평균 시간(ms)을 넣으면 바꿀 해상도를 돌려주고, 그대로 두면 null이다.
 * 먼저 가장 낮은 해상도로 잠깐 재 본다. 그래도 빨라지지 않으면 해상도 탓이 아니니(아이폰 저전력 모드의 30fps 제한 등)
 * 곧바로 처음 화질로 되돌리고 다시는 건드리지 않는다. 빨라지면 중간부터 써 보고, 그것도 느릴 때만 끝까지 낮춘다
 * @param tick 이 화면이 가장 빨리 바뀔 때의 간격 (ms). 저전력 모드에서는 33이다
 */
export function createTuner(full: number, floor: number, tick = 16.7) {
  const ok = Math.max(19, tick * 1.15);
  let before = 0;
  let slow = 0; // 연달아 느렸던 횟수. 한 번 튄 것은 세지 않는다
  let state: "watch" | "probe" | "try" | "done" = full > floor ? "watch" : "done";
  return (avg: number): number | null => {
    if (state === "done") return null;
    if (state === "probe") {
      const helped = avg < before * 0.8;
      state = helped ? "try" : "done";
      slow = 0;
      return helped ? (full + floor) / 2 : full;
    }
    slow = avg > ok ? slow + 1 : 0;
    if (slow < 3) return null;
    slow = 0;
    before = avg;
    state = state === "try" ? "done" : "probe";
    return floor;
  };
}
