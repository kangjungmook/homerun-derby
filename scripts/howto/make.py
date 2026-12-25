# 개발 서버(5174)를 켜 두고 실행하면 치는 방법 두 편을 찍어 src/assets/how-five.webp, how-combo.webp로 만든다. PIL이 있어야 한다
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
W, H, COLS, FPS = 720, 256, 4, 20
def film(name, sec):
    n = round(sec * FPS); tall = H * -(-n // COLS); box = os.path.abspath(f".vite/howto-{name}"); os.makedirs(box, exist_ok=True)
    png = os.path.join(box, "a.png")
    subprocess.run([CHROME, "--headless=new", f"--user-data-dir={box}", "--enable-unsafe-swiftshader", "--hide-scrollbars", f"--window-size={W * COLS},{tall}",
                    "--virtual-time-budget=20000", f"--screenshot={png}", f"http://localhost:5174/scripts/howto/index.html?f={name}"], stderr=subprocess.DEVNULL, timeout=55)
    a = Image.open(png).convert("RGB")
    f = [a.crop((i % COLS * W, i // COLS * H, i % COLS * W + W, i // COLS * H + H)) for i in range(n)]
    out = f"src/assets/how-{name}.webp"
    f[0].save(out, save_all=True, append_images=f[1:], duration=1000 // FPS, loop=0, quality=62, method=4)
    a.resize((a.width // 2, a.height // 2)).save(f".vite/how-{name}.png")
    return out, os.path.getsize(out)
with ThreadPoolExecutor(2) as ex: print(list(ex.map(lambda a: film(*a), [("five", 3.1), ("combo", 4.2)])))
