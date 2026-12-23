import type { Config } from "./config";
import type { SwingResult } from "./sim/contact";

// [config 경로, 이름, 최소, 최대, 간격]
const SLIDERS: [string, string, number, number, number][] = [
  ["swing.fullSpeed", "온 힘의 빠르기 m/s", 2, 10, 0.5],
  ["swing.whiffMs", "타이밍 허용 ms", 40, 140, 5],
  ["swing.whiffHeight", "상하 허용 m", 0.06, 0.25, 0.005],
  ["swing.whiffWidth", "좌우 허용 m", 0.1, 0.5, 0.01],
  ["swing.batKmh", "배트 속도 km/h", 90, 160, 1],
  ["swing.sprayDegPerMs", "1ms당 좌우 각도", 0.4, 2, 0.05],
  ["swing.baseLaunchDeg", "기본 발사각", 0, 35, 1],
  ["input.swingMs", "휘둘러 닿기까지 ms", 0, 120, 5],
  ["input.power", "손가락 힘", 0.5, 2.5, 0.05],
  ["input.lateLift", "타이밍에 따른 각", 0, 40, 1],
  ["input.latencyMs", "지연 보정 ms", -50, 100, 5],
  ["pitch.startKmh", "4구째 속도 km/h", 80, 130, 1],
  ["pitch.endKmh", "마지막 속도 km/h", 90, 160, 1],
  ["physics.dragCd", "공기저항 계수", 0.2, 0.6, 0.01],
  ["flow.hitStopMs", "멈춤 ms", 0, 200, 10],
];

export function createDebug(cfg: Config, onChange: () => void) {
  const box = document.createElement("aside");
  box.className = "debug";
  box.innerHTML = `<pre></pre><details><summary>수치 조절</summary></details>`;
  const pre = box.querySelector("pre")!;
  const details = box.querySelector("details")!;
  for (const [path, name, min, max, step] of SLIDERS) {
    const [group, key] = path.split(".");
    const target = (cfg as unknown as Record<string, Record<string, number>>)[group];
    const label = document.createElement("label");
    const text = document.createElement("span");
    const input = document.createElement("input");
    Object.assign(input, { type: "range", min, max, step });
    input.value = String(target[key]);
    const show = () => (text.textContent = `${name} ${target[key]}`);
    input.addEventListener("input", () => {
      target[key] = Number(input.value);
      show();
      onChange();
    });
    show();
    label.append(text, input);
    details.append(label);
  }
  document.body.append(box);
  let hit = "아직 스윙 없음";
  let fps = 0;
  let seedText = "";
  const draw = () => (pre.textContent = `${fps.toFixed(0)} fps  시드 ${seedText}\n${hit}`);
  return {
    seed(v: number) { seedText = String(v); draw(); },
    fps(v: number) { fps = v; draw(); },
    swing(r: SwingResult) {
      const cm = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}cm`;
      hit = r.timingMs === null ? "스윙 없음"
        : `타이밍 ${r.timingMs >= 0 ? "+" : ""}${r.timingMs.toFixed(1)}ms (- 빠름)\n공-배트 좌우 ${cm(r.missX!)} 상하 ${cm(r.missY!)}\n배트 ${r.batKmh.toFixed(0)}km/h 방향 ${r.sprayDeg.toFixed(0)}° 회전 ${r.backspin.toFixed(0)}rpm ${r.outcome}`;
      draw();
    },
  };
}
