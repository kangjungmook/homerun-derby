# 제목과 판정 문구에 쓰는 글자만 Black Han Sans(SIL OFL 1.1)에서 뽑는다. 문구를 바꾸면 다시 실행: python scripts/subset-font.py
# 문구가 어느 파일에 있든 빠지지 않게 src 전체를 훑는다. 빠지면 test/font.test.ts가 알려 준다
import glob, re, shutil
from fontTools import subset
code = "".join(open(f, encoding="utf8").read() for f in glob.glob("src/**/*.ts", recursive=True))
code = re.sub(r"/\*.*?\*/|//[^\n]*", "", code, flags=re.S)
text = "".join(sorted(set(re.findall(r"[가-힣]", code))))
src = "node_modules/@fontsource/black-han-sans/"
subset.main([src + "files/black-han-sans-korean-400-normal.woff", f"--text={text}", "--flavor=woff", "--output-file=src/assets/call.woff"])
shutil.copy(src + "LICENSE", "src/assets/call-LICENSE.txt")
open("src/assets/call-glyphs.txt", "w", encoding="utf8").write(text)
print(len(text), "글자")
