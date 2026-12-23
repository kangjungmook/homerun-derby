export interface Handlers {
  press(stamp: number): void;
  move(dxPx: number, dyPx: number): void;
  /** stamp: 손을 뗀 이벤트의 시각 (performance.now 기준 ms) */
  release(stamp: number, heldMs: number, x: number, y: number): void;
}

/** 일부 구형 웹뷰는 timeStamp를 1970년 기준으로 준다. 그때만 현재 시각으로 대신한다. */
const stampOf = (e: Event) => (Math.abs(e.timeStamp - performance.now()) < 5000 ? e.timeStamp : performance.now());

/** 확대·축소를 막는다. 아이폰은 viewport 설정을 무시해서 몸짓 이벤트도 막아야 한다. 두 번 두드리기는 CSS touch-action이 막는다 */
export function blockZoom(): void {
  const stop = (e: Event) => e.preventDefault();
  for (const t of ["gesturestart", "gesturechange"]) document.addEventListener(t, stop, { passive: false });
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
}

/** 터치와 마우스를 Pointer Events 하나로 처리한다. */
export function bindInput(el: HTMLElement, h: Handlers): void {
  let id: number | null = null;
  let x = 0;
  let y = 0;
  let downAt = 0;
  el.addEventListener("pointerdown", (e) => {
    if (id !== null || e.button !== 0) return;
    id = e.pointerId;
    try { el.setPointerCapture(id); } catch { /* 합성 이벤트에는 활성 포인터가 없다 */ }
    x = e.clientX;
    y = e.clientY;
    downAt = stampOf(e);
    h.press(downAt);
  });
  el.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    h.move(e.clientX - x, e.clientY - y);
    x = e.clientX;
    y = e.clientY;
  });
  el.addEventListener("pointerup", (e) => {
    if (e.pointerId !== id) return;
    id = null;
    h.move(e.clientX - x, e.clientY - y);
    const t = stampOf(e);
    h.release(t, t - downAt, x, y);
  });
  // 시스템 제스처로 끊기면 스윙하지 않는다
  el.addEventListener("pointercancel", (e) => {
    if (e.pointerId === id) id = null;
  });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
