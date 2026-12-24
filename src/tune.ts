const OK = 19; // ms, 한 장을 그리는 데 이보다 오래 걸리면 느리다
const FLOOR = 1;

/**
 * 느린 폰에서 해상도를 낮춘다. 30장마다 평균 시간(ms)을 넣으면 바꿀 해상도를 돌려주고, 그대로 두면 null이다.
 * 화면은 16ms, 33ms처럼 뚝뚝 끊겨 바뀌므로, 한 단계 낮춰 효과가 없어 보여도 끝까지 내려가 본다.
 * 끝까지 내려가도 그대로면 해상도 탓이 아니니(절전 모드의 30fps 제한 등) 처음으로 되돌리고 멈춘다
 */
export function createTuner(ratio: number) {
  const full = ratio;
  let before = 0; // 낮추기 전의 시간
  let slow = 0; // 연달아 느렸던 횟수. 한 번 튄 것은 세지 않는다
  let done = false;
  return (avg: number): number | null => {
    if (done) return null;
    slow = avg > OK ? slow + 1 : 0;
    if (slow < 2) return null;
    slow = 0;
    if (ratio > FLOOR) {
      before ||= avg;
      return ratio = Math.max(FLOOR, ratio * Math.min(0.85, Math.max(0.65, Math.sqrt(16 / avg))));
    }
    done = true;
    return avg > before * 0.93 && full > FLOOR && before ? ratio = full : null;
  };
}
