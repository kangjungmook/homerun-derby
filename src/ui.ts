import type { Outcome, SwingResult } from "./sim/contact";
import type { GameResult } from "./sim/game";

const NAME: Record<Outcome, string> = {
  take: "스윙 없음", whiff: "헛스윙", foul: "파울", grounder: "땅볼",
  liner: "라인드라이브", fly: "뜬공", homerun: "홈런",
};

function advice(r: SwingResult): string {
  if (r.timingMs === null) return "손을 떼야 스윙합니다";
  const t = Math.round(r.timingMs);
  if (r.outcome === "whiff" && Math.abs(t) <= 40 && r.missY !== null) {
    if (Math.abs(r.missY) > 0.06) return r.missY > 0 ? "공보다 아래를 휘둘렀습니다" : "공보다 위를 휘둘렀습니다";
    return "공과 좌우로 멀었습니다";
  }
  if (Math.abs(t) <= 12) return "타이밍이 정확했습니다";
  return `타이밍이 ${Math.abs(t) > 40 ? "많이" : "조금"} ${t < 0 ? "빨랐습니다" : "늦었습니다"}`;
}

export function createUi(root: HTMLElement, onRestart: () => void) {
  root.innerHTML = `
    <header class="bar">
      <p><span class="k">공</span> <b data-id="count"></b></p>
      <p><span class="k">홈런</span> <b data-id="hr"></b></p>
      <p><span class="k">최고</span> <b data-id="best"></b></p>
    </header>
    <p class="hint" data-id="hint">화면을 누른 채 움직여 조준하고<br />공이 올 때 손을 떼면 스윙합니다</p>
    <section class="call" data-id="call" aria-live="polite" hidden>
      <h2 data-id="name"></h2>
      <p class="note" data-id="note"></p>
      <dl data-id="stats">
        <div><dt>타구 속도</dt><dd><b data-id="ev"></b> km/h</dd></div>
        <div><dt>발사각</dt><dd><b data-id="la"></b>°</dd></div>
        <div><dt>비거리</dt><dd><b data-id="dist"></b> m</dd></div>
      </dl>
    </section>
    <section class="end" data-id="end" hidden>
      <h2 data-id="endHr"></h2>
      <p class="note" data-id="endBest"></p>
      <ol data-id="list"></ol>
      <button type="button" data-id="again">10구 다시 치기</button>
    </section>`;
  const $ = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  $("again").addEventListener("click", onRestart);
  const m = (v: number) => (v > 0 ? `${Math.round(v)}m` : "-");

  return {
    score(ball: number, total: number, homeRuns: number, best: number) {
      $("count").textContent = `${ball}/${total}`;
      $("hr").textContent = String(homeRuns);
      $("best").textContent = m(best);
    },
    hint: (on: boolean) => void ($("hint").hidden = !on),
    /** landed 전에는 결과와 비거리를 숨겨 긴장감을 남긴다 */
    call(r: SwingResult, landed: boolean) {
      const hit = r.flight !== null;
      $("call").classList.toggle("hr", landed && r.outcome === "homerun");
      $("name").textContent = landed || !hit ? NAME[r.outcome] : r.solid ? "정타" : "타구";
      $("note").textContent = advice(r);
      $("stats").hidden = !hit;
      $("ev").textContent = r.exitKmh.toFixed(0);
      $("la").textContent = r.launchDeg.toFixed(0);
      $("dist").textContent = landed ? r.distance.toFixed(0) : "–";
      $("call").hidden = false;
    },
    clear: () => void ($("call").hidden = true),
    end(g: GameResult | null, adjusted: boolean) {
      $("end").hidden = !g;
      if (!g) return;
      $("call").hidden = true;
      $("endHr").textContent = `홈런 ${g.homeRuns}개`;
      $("endBest").textContent =
        (g.best > 0 ? `최고 비거리 ${g.best.toFixed(1)}m` : "페어 타구가 없었습니다") + (adjusted ? " (수치 조정됨)" : "");
      $("list").replaceChildren(...g.results.map((r) => {
        const li = document.createElement("li");
        const fair = r.flight && r.outcome !== "foul";
        li.classList.toggle("hr", r.outcome === "homerun");
        li.textContent = fair ? m(r.distance) : r.outcome === "foul" ? "파울" : r.outcome === "whiff" ? "헛스윙" : "-";
        li.title = NAME[r.outcome];
        return li;
      }));
      $("again").focus({ preventScroll: true });
    },
  };
}
