import "./style.css";
import { CONFIG } from "./config";
import { makePitches } from "./sim/pitch";
import { createScene } from "./view/scene";

const scene = createScene(document.querySelector("#stage")!, CONFIG);
const pitches = makePitches(1, CONFIG);
scene.board(0, 0, "1");
scene.follow(false);
scene.setAim(0, 0.8, true);
scene.setBat(-1, 0, 0.8, 0);
let last = 0;
requestAnimationFrame(function frame(now) {
  const { path } = pitches[Math.floor(now / 2000) % 10];
  const i = Math.min(Math.floor((now % 2000) * 0.24), path.length / 3 - 1) * 3;
  scene.setBall(path[i], path[i + 1], path[i + 2], now / 60);
  scene.render((now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
});
