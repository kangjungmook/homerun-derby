import type { Outcome, SwingResult } from "./sim/contact";
import type { Duel, Player } from "./sim/duel";
import type { GameResult } from "./sim/game";
import type { PitchType } from "./sim/pitch";

const NAME: Record<Outcome, string> = {
  take: "스윙 없음", whiff: "헛스윙", foul: "파울", grounder: "땅볼",
  liner: "라인드라이브", fly: "뜬공", homerun: "홈런",
};

export const PITCH_NAME: Record<PitchType, string> = {
  fastball: "직구", slider: "슬라이더", curve: "커브", changeup: "체인지업",
};
export const PLAYER = ["A", "B"] as const;

/** 1대1 대결에서 결과에 덧붙이는 정보 */
export interface TurnNote {
  pitch: string;
  points: number;
  strike: boolean;
}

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
    <header class="bar" data-id="solo">
      <p><span class="k">공</span> <b data-id="count"></b></p>
      <p><span class="k">홈런</span> <b data-id="hr"></b></p>
      <p><span class="k">최고</span> <b data-id="best"></b></p>
    </header>
    <header class="bar" data-id="duel" hidden>
      <p><span class="k">A</span> <b data-id="a"></b></p>
      <p data-id="turn"></p>
      <p><span class="k">B</span> <b data-id="b"></b></p>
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
      <a class="other" data-id="other"></a>
    </section>
    <section class="end" data-id="pass" hidden>
      <h2 data-id="passName"></h2>
      <p class="note" data-id="passNote"></p>
      <button type="button" data-id="passGo"></button>
    </section>
    <section class="picker" data-id="picker" hidden>
      <p class="note">누른 채 코스를 잡고, 두 원이 겹칠 때 떼세요</p>
      <div class="types" role="radiogroup" aria-label="구종"></div>
    </section>`;
  const $ = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  $("again").addEventListener("click", onRestart);
  let type: PitchType = "fastball";
  const types = root.querySelector(".types")!;
  for (const [key, name] of Object.entries(PITCH_NAME) as [PitchType, string][]) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "radio", name: "pitch", value: key, checked: key === type });
    input.addEventListener("change", () => (type = key));
    const text = document.createElement("span");
    text.textContent = name;
    label.append(input, text);
    types.append(label);
  }
  let onPass = () => {};
  $("passGo").addEventListener("click", () => {
    $("pass").hidden = true;
    onPass();
  });
  const m = (v: number) => (v > 0 ? `${Math.round(v)}m` : "-");

  return {
    score(ball: number, total: number, homeRuns: number, best: number) {
      $("count").textContent = `${ball}/${total}`;
      $("hr").textContent = String(homeRuns);
      $("best").textContent = m(best);
    },
    hint: (on: boolean) => void ($("hint").hidden = !on),
    duel(d: Duel, turn: string) {
      $("solo").hidden = true;
      $("duel").hidden = false;
      $("a").textContent = String(d.score[0]);
      $("b").textContent = String(d.score[1]);
      $("turn").textContent = turn;
    },
    /** 폰을 넘기는 화면 */
    pass(title: string, note: string, button: string, go: () => void) {
      $("passName").textContent = title;
      $("passNote").textContent = note;
      $("passGo").textContent = button;
      onPass = go;
      $("pass").hidden = false;
    },
    picker: (on: boolean) => void ($("picker").hidden = !on),
    pitchType: () => type,
    /** landed 전에는 결과와 비거리를 숨겨 긴장감을 남긴다 */
    call(r: SwingResult, landed: boolean, turn?: TurnNote) {
      const hit = r.flight !== null;
      $("call").classList.toggle("hr", landed && r.outcome === "homerun");
      $("name").textContent = landed || !hit ? NAME[r.outcome] : r.solid ? "정타" : "타구";
      const said = turn && r.outcome === "take"
        ? (turn.strike ? "존에 들어온 공이었습니다" : "잘 참았습니다") : advice(r);
      $("note").textContent = turn ? `${turn.pitch} · ${said}` : said;
      if (turn && landed) {
        if (r.outcome === "take") $("name").textContent = turn.strike ? "스트라이크" : "볼";
        if (turn.points) $("name").textContent += ` +${turn.points}점`;
      }
      $("stats").hidden = !hit;
      $("ev").textContent = r.exitKmh.toFixed(0);
      $("la").textContent = r.launchDeg.toFixed(0);
      $("dist").textContent = landed ? r.distance.toFixed(0) : "–";
      $("call").hidden = false;
    },
    clear: () => void ($("call").hidden = true),
    endDuel(d: Duel) {
      const w = d.winner;
      $("call").hidden = true;
      $("endHr").textContent = w === "draw" || w === null ? "무승부" : `${PLAYER[w]} 승리`;
      $("endBest").textContent = `A ${d.score[0]} : ${d.score[1]} B`;
      $("list").classList.add("two");
      $("list").replaceChildren(...([0, 1] as Player[]).map((p) => {
        const li = document.createElement("li");
        const own = d.turns.filter((t) => t.pitcher !== p);
        const hr = own.filter((t) => t.swing.outcome === "homerun").length;
        const best = Math.max(0, ...own.filter((t) => t.swing.outcome !== "foul").map((t) => t.swing.distance));
        li.textContent = `${PLAYER[p]} 타석: 홈런 ${hr}개, 최고 ${m(best)}`;
        return li;
      }));
      $("again").textContent = "다시 대결";
      $("end").hidden = false;
    },
    other(text: string, href: string) {
      $("other").textContent = text;
      $("other").setAttribute("href", href);
    },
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
