"""로딩 화면의 그림 두 장을 만든다: 밤 경기장(boot-field.webp)과 캐릭터(boot-hero.webp).
쓰는 법: python scripts/boot.py 경기장.png 캐릭터.png
경기장은 게임 화면을 타석에서 정사각형으로 찍은 것(전광판과 이름은 빼고), 캐릭터는 /scripts/icon.html?load 를 저장한 것"""
import sys
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter
W = 1100
im = Image.open(sys.argv[1]).convert("RGB").resize((W, W), Image.LANCZOS)
# 초점은 캐릭터에 있다. 뒤를 흐리고, 밝은 곳은 빛이 번지게 한다
soft = im.filter(ImageFilter.GaussianBlur(2.2))
hot = im.point(lambda v: max(0, v - 165) * 3)
for size, k in ((14, 1.2), (60, 1.5)):
    soft = ImageChops.screen(soft, ImageEnhance.Brightness(hot.filter(ImageFilter.GaussianBlur(size))).enhance(k))
# 밤하늘은 파랗게, 관중석 위는 노을처럼 따뜻하게
tint = Image.new("RGB", (1, W))
stops = [(0, (14, 26, 74)), (0.3, (34, 58, 128)), (0.42, (84, 50, 56)), (0.52, (18, 16, 24)), (1, (0, 0, 0))]
for y in range(W):
    t = y / W
    (a, p), (b, q) = next((s, e) for s, e in zip(stops, stops[1:]) if t <= e[0])
    tint.putpixel((0, y), tuple(round(u + (v - u) * (t - a) / (b - a)) for u, v in zip(p, q)))
out = ImageChops.screen(soft, tint.resize((W, W)))
# 조명탑에서 내려오는 빛줄기
beam = Image.new("L", (W, W))
d = ImageDraw.Draw(beam)
for x, to in ((368, 1), (732, -1)):
    for s in (-0.35, 0.15, 0.6):
        d.polygon([(x - 14, 415), (x + 14, 415), (x + to * W * s + 170, W), (x + to * W * s - 60, W)], fill=46)
beam = ImageChops.multiply(beam.filter(ImageFilter.GaussianBlur(16)), Image.linear_gradient("L").resize((W, W)).point(lambda v: 255 - v))
out = ImageChops.screen(out, Image.merge("RGB", [beam, beam, beam.point(lambda v: min(255, int(v * 1.15)))]))
ImageEnhance.Contrast(ImageEnhance.Color(out).enhance(1.3)).enhance(1.12).save("src/assets/boot-field.webp", quality=74, method=6)
hero = Image.open(sys.argv[2]).resize((1000, 1000), Image.LANCZOS)
rgb = ImageEnhance.Contrast(ImageEnhance.Color(hero.convert("RGB")).enhance(1.12)).enhance(1.1)
Image.merge("RGBA", (*rgb.split(), hero.getchannel("A"))).save("src/assets/boot-hero.webp", quality=80, alpha_quality=80, method=6)
