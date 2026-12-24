export interface Handlers {
  press(stamp: number, x: number, y: number): void;
  /** 앞의 둘은 움직인 거리, x와 y는 화면에서의 자리 (px) */
  move(dxPx: number, dyPx: number, x: number, y: number, stamp: number): void;
  /** stamp: 손을 뗀 이벤트의 시각 (performance.now 기준 ms) */
  release(stamp: number, heldMs: number, x: number, y: number): void;
}

/** 일부 구형 웹뷰는 timeStamp를 1970년 기준으로 준다. 그때만 현재 시각으로 대신한다. */
const stampOf = (e: Event) => (Math.abs(e.timeStamp - performance.now()) < 5000 ? e.timeStamp : performance.now());

/** 확대·축소를 막는다. 아이폰은 viewport 설정을 무시해서 몸짓 이벤트도 막아야 한다. 두 번 두드리기도 touch-action만으로는 다 막히지 않는다 */
export function blockZoom(): void {
  const stop = (e: Event) => e.preventDefault();
  for (const t of ["gesturestart", "gesturechange"]) document.addEventListener(t, stop, { passive: false });
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let last = 0;
  let from = [0, 0];
  document.addEventListener("touchstart", (e) => { from = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if ((e.target as Element).closest("a, .google, [id^=credential_picker]")) return; // 링크와 구글이 그린 버튼은 button 태그가 아니라서 막으면 눌리지 않는다
    const on = (e.target as Element).closest<HTMLElement>("button, label, summary, input");
    if (on?.matches("input:not([type=radio]):not([type=checkbox])")) return; // 글자 칸과 막대는 브라우저에 맡긴다
    const t = e.changedTouches[0];
    const tap = Math.hypot(t.clientX - from[0], t.clientY - from[1]) < 10;
    const twice = tap && e.timeStamp - last < 400;
    if (tap) last = e.timeStamp;
    if (on ? !twice : !tap && !(e.target as Element).matches("#stage")) return; // 버튼의 첫 터치와 스크롤은 그대로 둔다
    if (!e.cancelable) return;
    e.preventDefault();
    on?.click(); // 막으면 사라지는 클릭을 대신 넣어, 빠르게 두 번 눌러도 다 먹는다
  }, { passive: false });
  // 아이폰은 자판을 열 때 화면을 밀어 올리고 그대로 두기도 한다. 닉네임을 쓰는 동안이 아니면 제자리로 돌린다
  const back = () => { if (scrollY && !document.activeElement?.matches("#nick")) scrollTo(0, 0); };
  addEventListener("scroll", back);
  document.addEventListener("focusout", () => setTimeout(back));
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
    h.press(downAt, x, y);
  });
  el.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    // 한 프레임에 묶여 온 움직임도 하나씩 풀어 빠른 스윙을 촘촘히 읽는다
    const all = e.getCoalescedEvents?.() ?? [];
    for (const m of all.length ? all : [e]) {
      h.move(m.clientX - x, m.clientY - y, m.clientX, m.clientY, stampOf(m));
      x = m.clientX;
      y = m.clientY;
    }
  });
  el.addEventListener("pointerup", (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const t = stampOf(e);
    if (e.clientX !== x || e.clientY !== y) h.move(e.clientX - x, e.clientY - y, e.clientX, e.clientY, t);
    [x, y] = [e.clientX, e.clientY];
    h.release(t, t - downAt, x, y);
  });
  // 시스템 제스처로 끊기면 스윙하지 않는다
  el.addEventListener("pointercancel", (e) => {
    if (e.pointerId === id) id = null;
  });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
