# 제목과 버튼, 판정 문구에 쓰는 글자만 Noto Sans KR 900(SIL OFL 1.1)에서 뽑는다. 문구를 바꾸면 다시 실행: python scripts/subset-font.py
# 원본은 윈도우에 들어 있는 가변 글꼴이다. 다른 곳에서는 첫 인자로 NotoSansKR-VF.ttf의 경로를 준다
# 문구가 어느 파일에 있든 빠지지 않게 src 전체를 훑는다. 빠지면 test/font.test.ts가 알려 준다
import glob, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
code = "".join(open(f, encoding="utf8").read() for f in glob.glob("src/**/*.ts", recursive=True))
code = re.sub(r"/\*.*?\*/|//[^\n]*", "", code, flags=re.S)
text = "".join(sorted(set(re.findall(r"[가-힣]", code))))
font = TTFont(sys.argv[1] if len(sys.argv) > 1 else "C:/Windows/Fonts/NotoSansKR-VF.ttf")
owner = font["name"].getDebugName(0)
opt = subset.Options(flavor="woff", layout_features=["kern"], hinting=False)
cut = subset.Subsetter(opt)
cut.populate(text=text + "".join(map(chr, range(32, 127))))
cut.subset(font)
font = instancer.instantiateVariableFont(font, {"wght": 900})
font.flavor = "woff"
font.save("src/assets/call.woff")
ofl = open("src/assets/call-LICENSE.txt", encoding="utf8").read()
open("src/assets/call-LICENSE.txt", "w", encoding="utf8").write(owner + "\n" + ofl[ofl.index("\n") + 1:])
open("src/assets/call-glyphs.txt", "w", encoding="utf8").write(text)
print(len(text), "글자")
