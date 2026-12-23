"""로딩 화면 그림 줄이기: icon.html?boot 에서 저장한 PNG의 빈 위아래를 잘라 src/assets/boot.webp로 만든다.
쓰는 법: python scripts/boot.py 저장한.png"""
import sys
from PIL import Image
im = Image.open(sys.argv[1])
S = im.width // 6
cells = [im.crop((i % 6 * S, i // 6 * S, i % 6 * S + S, i // 6 * S + S)) for i in range(24)]
boxes = [c.getbbox() for c in cells]
print("좌우 여백", min(b[0] for b in boxes), S - max(b[2] for b in boxes))
top, low = min(b[1] for b in boxes) - 4, max(b[3] for b in boxes) + 4
out = Image.new("RGBA", (S * 6, (low - top) * 4))
for i, c in enumerate(cells):
    out.paste(c.crop((0, top, S, low)), (i % 6 * S, i // 6 * (low - top)))
out.save("src/assets/boot.webp", quality=72, method=6)
print("한 칸", S, low - top)
