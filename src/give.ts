import art from "./assets/give.webp";
import { GIVE, QR } from "./give-link";

export const canGive = GIVE !== "";
export const GIVE_TEXT = "개발자에게 커피 사주기";

/** 손에 든 폰인가. 폰은 자기 화면의 QR을 찍을 수 없어 단추로 연다 */
export const onPhone = (coarse: boolean, w: number, h: number) => coarse && Math.min(w, h) < 600;

let pop: HTMLDialogElement | null = null;
/** 후원 창. 저절로 뜨지 않고 단추를 눌렀을 때만 연다. 게임 안에서는 돈을 다루지 않고 카카오페이로 보낸다 */
export function openGive() {
  if (!canGive) return;
  if (!pop) {
    pop = document.createElement("dialog");
    pop.className = "notice give";
    pop.setAttribute("aria-labelledby", "giveName");
    const phone = onPhone(matchMedia("(pointer: coarse)").matches, screen.width, screen.height);
    pop.innerHTML = `<div>
      <img src="${art}" alt="" width="480" height="383" />
      <section><h3 id="giveName">커피 한 잔 사주실래요?</h3>
      <p>혼자 만드는 게임입니다. 금액은 카카오페이에서 직접 정합니다</p>
      ${phone ? `<a class="go" href="${GIVE}" target="_blank" rel="noopener noreferrer">카카오페이로 보내기</a>`
        : `<svg viewBox="0 0 ${QR.size} ${QR.size}" role="img" aria-label="카카오페이 송금 QR 코드" shape-rendering="crispEdges"><path d="${QR.path}" /></svg><p class="scan">폰 카메라로 찍으면 카카오페이가 열립니다</p>`}
      <p class="same">보내도 코인, 배트, 순위는 그대로입니다</p>
      <button type="button" class="link quit">다음에 할게요</button></section>
    </div>`;
    pop.querySelector("button")!.addEventListener("click", () => pop!.close());
    // 창 바깥을 눌러도 닫힌다. 단추가 아닌 곳은 폰에서 click이 오지 않아 손을 뗀 때를 본다
    pop.addEventListener("pointerup", (e) => { if (e.target === pop) pop!.close(); });
    document.body.append(pop);
  }
  pop.showModal();
}
