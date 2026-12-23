# 판정 문구에 쓰는 글자만 Black Han Sans(SIL OFL 1.1)에서 뽑는다. 문구를 바꾸면 다시 실행: python scripts/subset-font.py
import re, shutil
from fontTools import subset
ui = open("src/ui.ts", encoding="utf8").read() + open("src/menu.ts", encoding="utf8").read()
text = "".join(sorted(set(re.findall(r"[가-힣]", ui))))
src = "node_modules/@fontsource/black-han-sans/"
subset.main([src + "files/black-han-sans-korean-400-normal.woff", f"--text={text}", "--flavor=woff", "--output-file=src/assets/call.woff"])
shutil.copy(src + "LICENSE", "src/assets/call-LICENSE.txt")
print(len(text), "글자")
