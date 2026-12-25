# 후원 링크와 QR을 src/give-link.ts에 적는다. 비우면 게임에서 후원 단추가 사라진다
#   python scripts/give-qr.py https://qr.kakaopay.com/...   또는 받은 QR 그림 파일
#   python scripts/give-qr.py off
import re, sys
import cv2, numpy as np
link = sys.argv[1]
if link == "off": link = ""
elif not link.startswith("http"):
    link = cv2.QRCodeDetector().detectAndDecode(cv2.imdecode(np.fromfile(link, np.uint8), cv2.IMREAD_COLOR))[0]
if link and not re.fullmatch(r"https://qr\.kakaopay\.com/[A-Za-z0-9]{6,60}", link): sys.exit("카카오페이 송금 링크가 아닙니다: " + repr(link))
size, path = 0, ""
if link:
    q = cv2.QRCodeEncoder.create().encode(link)
    on = np.argwhere(q < 128); q = q[on[:, 0].min():on[:, 0].max() + 1, on[:, 1].min():on[:, 1].max() + 1]
    size = len(q) + 8  # 둘레에 네 칸을 비운다
    big = np.pad(cv2.resize(q, None, fx=8, fy=8, interpolation=cv2.INTER_NEAREST), 32, constant_values=255)
    assert cv2.QRCodeDetector().detectAndDecode(big)[0] == link, "QR을 다시 읽지 못했습니다"
    for y, row in enumerate(q):
        for m in re.finditer("1+", "".join("1" if v < 128 else "0" for v in row)): path += f"M{m.start() + 4} {y + 4}h{len(m[0])}v1h-{len(m[0])}z"
open("src/give-link.ts", "w", encoding="utf8", newline="\n").write(f'''// scripts/give-qr.py가 적는다. 손으로 고치지 않는다
/** 카카오페이 송금 링크. 비어 있으면 후원 단추가 어디에도 나오지 않는다 */
export const GIVE: string = "{link}";
export const QR = {{ size: {size}, path: "{path}" }};
''')
print(link or "껐습니다", size)
