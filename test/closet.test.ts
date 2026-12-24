import { beforeEach, expect, it } from "vitest";
import { buyCheer, buyFit, cheer, CHEER_IDS, CHEERS, fit, FIT_IDS, FITS, ownsCheer, ownsFit, PLAIN, wonFit } from "../src/closet";
import { coins } from "../src/coins";
import { save } from "../src/store";
import { CHEER_SEC, cheerPose } from "../src/view/cheer";

beforeEach(() => {
  for (const [k, v] of Object.entries({ coins: 0, fits: [], cheers: [], uniform: PLAIN, cheer: "", beaten: 0 })) save(k, v);
});

it("유니폼은 코인으로 사고, 모자라면 못 산다. 사지 않은 옷은 입을 수 없다", () => {
  const n = FITS.findIndex((f) => f.price > 0);
  save("uniform", n);
  expect([fit(), buyFit(n), coins()]).toEqual([PLAIN, false, 0]);
  save("coins", FITS[n].price + 10);
  expect([buyFit(n), buyFit(n), coins(), fit()]).toEqual([true, false, 10, n]);
});
it("도장깨기 유니폼은 이겨야 얻고 살 수는 없다. 예전에 얻은 옷은 번호 그대로 입는다", () => {
  save("coins", 99999);
  expect(FIT_IDS.filter(wonFit).map((n) => FITS[n].price)).toEqual([0, 0, 0, 0, 0]);
  expect([buyFit(2), ownsFit(2)]).toEqual([false, false]);
  save("beaten", 3);
  save("uniform", 2);
  expect([ownsFit(2), ownsFit(3), fit()]).toEqual([true, false, 2]);
});
it("세리머니를 사고 고른다. 저장한 값이 이상하면 없는 것으로 본다", () => {
  save("cheer", "flip");
  expect(cheer()).toBe("");
  save("coins", CHEERS.flip.price);
  expect([buyCheer("flip"), coins(), cheer(), ownsCheer("show")]).toEqual([true, 0, "flip", false]);
  for (const bad of ["toString", 3, null]) {
    save("cheer", bad);
    save("uniform", bad === 3 ? 99 : bad);
    expect([cheer(), fit()]).toEqual(["", PLAIN]);
  }
});
it("세리머니를 하는 동안 몸과 배트의 자리는 늘 숫자이고, 손은 갑자기 튀지 않는다", () => {
  for (const id of CHEER_IDS) {
    let last = cheerPose(id, 0, 1);
    for (let s = 0; s < CHEER_SEC + 0.7; s += 1 / 60) {
      const f = cheerPose(id, s, 1 + s);
      expect([...f.at, ...f.dir, ...Object.values(f.pose).flat()].every(Number.isFinite), `${id} ${s}`).toBe(true);
      expect(Math.hypot(...f.pose.handR.map((v, i) => v - last.pose.handR[i])), `${id} ${s}`).toBeLessThan(0.14);
      if (f.bat && last.bat) expect(Math.hypot(...f.at.map((v, i) => v - last.at[i])), `${id} 배트 ${s}`).toBeLessThan(0.3);
      last = f;
    }
  }
});
