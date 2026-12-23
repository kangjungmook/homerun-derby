import { barrel, type Outcome, type SwingResult } from "./sim/contact";
import type { Duel, Player } from "./sim/duel";
import type { GameResult } from "./sim/game";
import type { PitchType } from "./sim/pitch";
import { fenceAt } from "./sim/flight";
import { CONFIG } from "./config";

const NAME: Record<Outcome, string> = {
  take: "스윙 없음", whiff: "헛스윙", foul: "파울", grounder: "땅볼",
  liner: "라인드라이브", fly: "뜬공", homerun: "홈런",
};

export const PITCH_NAME: Record<PitchType, string> = {
  fastball: "직구", sinker: "투심", slider: "슬라이더", sweeper: "스위퍼", curve: "커브", changeup: "체인지업",
};
export const PLAYER = ["A", "B"] as const;

/** 1대1 대결에서 결과에 덧붙이는 정보 */
export interface TurnNote {
  pitch: string;
  points: number;
  strike: boolean;
}

/** 타이밍 오차 12ms 이내에 잘 뜬 정타 */
export const perfect = (r: SwingResult) =>
  r.solid && Math.abs(r.timingMs ?? 99) <= 12 && r.launchDeg >= 10 && r.launchDeg <= 40;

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

/** 끝난 화면의 버튼: 글자와 누르면 할 일 */
export type Act = [string, () => void];

export function createUi(root: HTMLElement, onExit: () => void) {
  root.innerHTML = `
    <header class="bar" data-id="solo" hidden>
      <p class="big"><span class="k">홈런</span> <b data-id="hr"></b></p>
      <p class="mid"><span class="k" data-id="count"></span><span class="pips" data-id="pips"></span></p>
      <p class="big"><span class="k">최고</span> <b data-id="best"></b></p>
    </header>
    <header class="bar" data-id="duel" hidden>
      <p class="team a"><span>A</span> <b data-id="a"></b></p>
      <p class="mid"><span class="k" data-id="turn"></span><span class="pips" data-id="pips2"></span></p>
      <p class="team b"><b data-id="b"></b> <span>B</span></p>
    </header>
    <button type="button" class="exit" data-id="exit" hidden>나가기</button>
    <p class="hint" data-id="hint" hidden>화면을 누른 채 움직여 조준하고<br />공이 올 때 손을 떼면 스윙합니다</p>
    <div class="pop" data-id="pop" aria-live="polite"></div>
    <section class="call" data-id="call" hidden>
      <p class="note" data-id="note"></p>
      <div class="timing" data-id="timing"><span>빠름</span><i><b></b></i><span>늦음</span></div>
      <svg data-id="arc" viewBox="0 0 320 84" aria-hidden="true">
        <path class="ground" d="M4 80H316" /><path class="fence" data-id="fence" /><text data-id="fenceM"></text>
        <polyline data-id="line" /><circle data-id="dot" r="4" />
      </svg>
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
      <p class="note" data-id="endMsg" role="status"></p>
      <button type="button" data-id="again"></button>
      <button type="button" class="link other" data-id="other"></button>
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
  let acts: [Act, Act] | null = null;
  $("again").addEventListener("click", () => acts?.[0][1]());
  $("other").addEventListener("click", () => acts?.[1][1]());
  // 잘못 스쳐 판을 잃지 않게 두 번 눌러야 나간다
  let asked = 0;
  const calmExit = () => {
    clearTimeout(asked);
    asked = 0;
    $("exit").textContent = "나가기";
  };
  $("exit").addEventListener("click", () => {
    if (asked) {
      calmExit();
      return onExit();
    }
    $("exit").textContent = "한 번 더 누르면 나갑니다";
    asked = window.setTimeout(calmExit, 2500);
  });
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
  /** 판정 문구를 크게 한 번 띄운다. 같은 자리를 다시 쓰므로 앞 문구는 바로 바뀐다 */
  const pop = (word: string, sub = "", tone = "") => {
    const el = document.createElement("p");
    el.className = `word ${tone}`;
    el.append(word);
    if (sub) {
      const s = document.createElement("small");
      s.textContent = sub;
      el.append(s);
    }
    $("pop").replaceChildren(el);
  };
  const pips = (id: string, total: number, done: Outcome[]) => {
    $(id).replaceChildren(...Array.from({ length: total }, (_, i) => {
      const e = document.createElement("i");
      const o = done[i];
      e.className = o === "homerun" ? "hr" : !o ? (i === done.length ? "now" : "") : ["take", "whiff", "foul"].includes(o) ? "out" : "hit";
      return e;
    }));
  };
  /** 매 스윙의 타이밍을 눈금 위에 찍는다. 가운데 칸이 퍼펙트 */
  const timing = (r: SwingResult) => {
    const on = r.timingMs !== null;
    $("timing").hidden = !on;
    if (on) root.querySelector<HTMLElement>(".timing b")!.style.left = `${50 + (Math.max(-80, Math.min(80, r.timingMs!)) / 80) * 48}%`;
  };
  let track: [number, number][] = [];
  const m = (v: number) => (v > 0 ? `${Math.round(v)}m` : "-");

  return {
    score(done: Outcome[], total: number, homeRuns: number, best: number) {
      $("count").textContent = `${Math.min(done.length + 1, total)}구 / ${total}구`;
      pips("pips", total, done);
      $("hr").textContent = String(homeRuns);
      $("best").textContent = m(best);
    },
    /** 어떤 판인지에 맞는 점수판만 보인다. null이면 메인 화면이라 모두 숨긴다 */
    mode(m: "alone" | "duel" | null) {
      $("solo").hidden = m !== "alone";
      $("duel").hidden = m !== "duel";
      $("exit").hidden = m === null;
      $("hint").hidden = m !== "alone";
      $("end").hidden = $("pass").hidden = $("picker").hidden = true;
      calmExit();
    },
    /** 끝난 화면의 안내와 버튼. busy면 첫 버튼을 잠근다 */
    after(msg: string, again: Act, other: Act, busy = false) {
      acts = [again, other];
      $("endMsg").textContent = msg;
      $("again").textContent = again[0];
      $("other").textContent = other[0];
      ($("again") as HTMLButtonElement).disabled = busy;
    },
    hint: (on: boolean) => void ($("hint").hidden = !on),
    duel(d: Duel, turn: string, done: Outcome[], total: number) {
      pips("pips2", total, done);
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
    /** 맞는 순간: 결과는 아직 숨기고 얼마나 잘 맞았는지만 알린다 */
    contact(r: SwingResult) {
      const t = r.timingMs ?? 0;
      if (perfect(r)) pop("퍼펙트", "배트 중심에 맞았습니다", "gold");
      else if (r.solid) pop("정타", advice(r));
      else if (Math.abs(t) > 12) pop(t < 0 ? "빨랐다" : "늦었다", advice(r), "dim");
      else if (r.missX !== null && r.missX < -0.12) pop("먹힌 타구", "손잡이 쪽에 맞았습니다", "dim");
      else if (r.missX !== null && r.missX > 0.12) pop("끝에 맞음", "배트 끝에 걸렸습니다", "dim");
      else pop("빗맞음", "공의 중심을 벗어났습니다", "dim");
    },
    /** 큰 타구가 떨어지기 전의 중계 멘트. 결과는 말하지 않는다 */
    say: (text: string) => pop(text, "", "cast"),
    /** 타구 분석 창. path는 떨어질 때까지의 궤적 */
    flight(r: SwingResult, landSec: number, turn?: TurnNote) {
      const f = r.flight!;
      const end = Math.min(f.path.length / 3 - 1, Math.round(landSec / CONFIG.physics.dt));
      const [ex, ez] = [f.path[end * 3], f.path[end * 3 + 2]];
      const fence = fenceAt(ex, ez, CONFIG.park);
      const k = 312 / Math.max(fence + 18, Math.hypot(ex, ez) + 6);
      track = [];
      for (let n = 0; n <= 60; n++) {
        const i = Math.round((end * n) / 60) * 3;
        track.push([4 + Math.max(0, Math.hypot(f.path[i], f.path[i + 2])) * k, Math.max(5, 80 - f.path[i + 1] * Math.min(k, 1.9))]);
      }
      const fx = 4 + fence * k;
      $("fence").setAttribute("d", `M${fx} 80V${80 - 10}`);
      $("fenceM").setAttribute("x", String(fx - 8));
      $("fenceM").setAttribute("y", "75");
      $("fenceM").textContent = `${fence.toFixed(0)}m`;
      $("note").textContent = turn ? turn.pitch : "";
      timing(r);
      $("ev").textContent = r.exitKmh.toFixed(0);
      $("la").textContent = r.launchDeg.toFixed(0);
      $("dist").textContent = "–";
      $("stats").hidden = false;
      $("arc").removeAttribute("hidden");
      $("call").classList.remove("hr");
      $("call").hidden = false;
    },
    /** 날아가는 동안 궤적을 이어 그린다. k: 0~1 */
    trace(k: number) {
      const n = Math.min(60, Math.max(0, k) * 60);
      const i = Math.min(59, Math.floor(n));
      const [a, b] = [track[i], track[i + 1]];
      const tip = [a[0] + (b[0] - a[0]) * (n - i), a[1] + (b[1] - a[1]) * (n - i)];
      $("line").setAttribute("points", [...track.slice(0, i + 1), tip].join(" "));
      $("dot").setAttribute("cx", String(tip[0]));
      $("dot").setAttribute("cy", String(tip[1]));
    },
    /** 판정. streak: 이번까지 이어진 홈런 수 */
    verdict(r: SwingResult, streak: number, turn?: TurnNote) {
      const gain = turn?.points ? `+${turn.points}점` : "";
      const line = (...s: string[]) => s.filter(Boolean).join("  ");
      const d = `${r.distance.toFixed(0)}m`;
      if (r.flight) {
        $("dist").textContent = r.distance.toFixed(0);
        $("call").classList.toggle("hr", r.outcome === "homerun");
      }
      if (r.outcome === "homerun")
        return pop(r.distance >= 130 ? "초대형 홈런" : "홈런", line(d, barrel(r) ? "배럴" : "", streak > 1 ? `${streak}연속` : "", gain), "gold huge");
      if (r.flight) return pop(NAME[r.outcome], line(r.outcome === "foul" ? "" : d, barrel(r) ? "배럴 타구" : "", gain), r.outcome === "foul" ? "dim" : "");
      $("arc").setAttribute("hidden", "");
      $("stats").hidden = true;
      timing(r);
      $("note").textContent = turn ? turn.pitch : "";
      $("call").hidden = !turn && r.timingMs === null;
      if (r.outcome === "whiff") return pop("헛스윙", line(advice(r), gain), "dim");
      if (!turn) return pop("지켜봄", advice(r), "dim");
      pop(turn.strike ? "스트라이크" : "볼", line(turn.strike ? "존에 들어온 공이었습니다" : "잘 참았습니다", gain), turn.strike ? "dim" : "");
    },
    clear() {
      $("call").hidden = true;
      $("pop").replaceChildren();
    },
    endDuel(d: Duel) {
      const w = d.winner;
      $("call").hidden = true;
      $("pop").replaceChildren();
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
      $("end").hidden = false;
      $("exit").hidden = true;
    },
    end(g: GameResult, adjusted: boolean) {
      $("end").hidden = false;
      $("exit").hidden = $("hint").hidden = true;
      $("list").classList.remove("two");
      $("call").hidden = true;
      $("pop").replaceChildren();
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
