from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(__file__).resolve().parent
W, H = 1080, 1350
BG, CREAM, GOLD, MUTED = '#103d31', '#fff8e6', '#ffbf39', '#c5d8ca'
canvas = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(canvas)
font_path = Path('C:/Windows/Fonts/malgunbd.ttf')
regular_path = Path('C:/Windows/Fonts/malgun.ttf')
def font(size, bold=True):
    return ImageFont.truetype(str(font_path if bold else regular_path), size)
def label(x, y, text, size, color=CREAM, bold=True):
    d.text((x, y), text, font=font(size, bold), fill=color, anchor='lt')

# Subtle field markings and a compact masthead.
for offset in range(0, 460, 38):
    d.arc((760-offset, -260-offset, 1350+offset, 330+offset), 5, 170, fill='#205342', width=2)
d.rounded_rectangle((48, 43, 270, 84), radius=20, fill=GOLD)
label(65, 52, 'FREE GAME', 23, BG)
label(48, 114, '야구 좋아하세요?', 78)
label(50, 216, 'HOME RUN DERBY', 27, GOLD)

hero = Image.open(ROOT / 'public' / 'og.jpg').convert('RGB').resize((984, 517), Image.Resampling.LANCZOS)
mask = Image.new('L', hero.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, 983, 516), radius=26, fill=255)
canvas.paste(hero, (48, 278), mask)

label(48, 850, '친구랑 홈런 한판!', 70)
label(50, 945, '설치 없이 폰으로 가볍게 즐기는 야구 게임', 34, MUTED, False)
d.rounded_rectangle((48, 1030, 1032, 1178), radius=24, fill='#205342')
label(75, 1053, '해보시고 의견 남겨주세요!', 39)
label(76, 1111, '부족한 점은 댓글로 알려주시면 반영할게요.', 30, MUTED, False)
d.line((48, 1214, 1032, 1214), fill='#39705a', width=2)
label(48, 1250, 'gohomrun.pages.dev', 38, GOLD)
canvas.save(OUT / 'homerun-instagram.png', optimize=True)
