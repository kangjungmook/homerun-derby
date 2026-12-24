"""패치노트에 넣을 사진을 만든다. 폭 780(390의 두 배)으로 찍은 게임 화면에서 top부터 16:9로 잘라 src/assets/notes에 둔다
쓰는 법: python scripts/note-pic.py 화면.png 이름 top"""
import sys
from PIL import Image

src, name, top = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = Image.open(src).convert("RGB")
im = im.crop((0, top, im.width, top + round(im.width * 9 / 16))).resize((720, 405), Image.LANCZOS)
im.save(f"src/assets/notes/{name}.webp", quality=76, method=6)
