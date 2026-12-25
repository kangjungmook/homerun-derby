# game.npz와 구운 그림을 게임 파일로 묶는다: python export.py <작업 폴더>
#   src/assets/hero.bin   정점과 뼈 가중치 (읽는 곳: src/view/hero.ts)
#   src/assets/hero.webp  빨강, 초록 = 표면의 방향, 파랑 = 구석진 그늘
#   src/assets/face.webp  앞에서 본 얼굴 그림. 살색에 곱한다
import sys, os, struct, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shape import SH, EL, HA, HI, KN, AN, unit
W = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/assets/')
SLOTS = {'head': 0, 'shirt': 1, 'arm': 2, 'pants': 3, 'sock': 4, 'shoe': 5, 'hand': 6, 'sole': 7, 'belt': 8, 'buckle': 9, 'guard': 10, 'helmet': 11}
BONES = ["pelvis", "chest", "head", "upperR", "foreR", "upperL", "foreL", "thighR", "shinR", "thighL", "shinL", "footR", "footL"]
B = {b: i for i, b in enumerate(BONES)}
d = np.load(W + '/game.npz'); names = [str(n) for n in d['names']]
co, no, li, uv, part = d['co'], d['no'], d['li'], d['uv'], d['part']
ao = np.asarray(Image.open(W + '/ao.png').convert('L')).astype(np.float32) / 255; nm = np.asarray(Image.open(W + '/normal.png').convert('RGB')).copy(); N = len(ao)
at = lambda u: ao[np.clip(((1 - u[..., 1]) * N).astype(int), 0, N-1), np.clip((u[..., 0] * N).astype(int), 0, N-1)]
T = li.reshape(-1, 3); U = uv.reshape(-1, 3, 2)
w3 = np.array([[1/3]*3, [.7, .15, .15], [.15, .7, .15], [.15, .15, .7], [.45, .45, .1], [.1, .45, .45], [.45, .1, .45]])
light = np.max([at((U * k[None, :, None]).sum(1)) for k in w3], 0)
keep = (light > .05) | (part >= names.index('guard')) # 옷 속에 가려 절대 안 보이는 면
print('버린 면', (~keep).sum(), '/', len(keep))
sm = lambda x: (lambda t: t*t*(3 - 2*t))(np.clip(x, 0, 1))

def weights(name, p):
    x, y, z = p.T; ax = np.abs(x); s = np.where(x < 0, 'R', 'L'); n = len(p); w = np.zeros((n, len(BONES)))
    def put(b, v):
        for k in 'RL': m = s == k; w[m, B[b + k]] += (v * np.ones(n))[m]
    a = np.stack([ax, y, z], 1)
    if name == 'helmet': w[:, B['head']] = 1
    elif name == 'head': h = np.maximum(sm((y - 1.475) / .07), sm((z - .048) / .02)); w[:, B['head']] = h; w[:, B['chest']] = 1 - h # 목은 가슴과 나눠 갖고 턱은 머리를 따른다
    elif name in ('shirt', 'belt', 'buckle'):
        along = (a - SH) @ unit(EL - SH); q = (ax - .172) * .7592 - (1.415 - y) * .6507
        out = sm((ax + .35 * (y - 1.36) - .13) / .12); arm = out + (np.maximum(out, sm(along / .12)) - out) * sm((q + .13) / .06)
        arm *= sm((y - 1.17) / .08) * (name == 'shirt')
        c = sm((y - 1.02) / .15); put('upper', arm); w[:, B['chest']] += (1 - arm) * c; w[:, B['pelvis']] += (1 - arm) * (1 - c)
    elif name in ('arm', 'guard', 'hand'):
        t = (a - EL) @ unit(unit(EL - SH) + unit(HA - EL)); f = sm((t + .045) / .09) if name != 'hand' else np.ones(n); put('fore', f); put('upper', 1 - f)
    elif name == 'pants':
        th = sm((.985 - y + .25 * (ax - .09)) / .17); k = sm((KN[1] + .055 - y) / .11); c = sm((y - 1.02) / .15)
        cross = .5 * (1 - sm(ax / .035)) * th # 가랑이는 두 다리가 나눠 갖는다
        put('thigh', (th - cross) * (1 - k)); put('shin', (th - cross) * k)
        for k_, o in (('R', 'L'), ('L', 'R')): m = s == k_; w[m, B['thigh' + o]] += cross[m]
        w[:, B['pelvis']] += (1 - th) * (1 - c); w[:, B['chest']] += (1 - th) * c
    elif name == 'sock': f = sm((.135 - y) / .07); put('foot', f); put('shin', 1 - f)
    elif name in ('shoe', 'sole'): f = 1 - .75 * sm((y - .075) / .045); put('foot', f); put('shin', 1 - f)
    return w

tri = np.arange(len(li)).reshape(-1, 3)[keep]; prt = part[keep]
key = np.concatenate([li[:, None], np.round(uv * 16384).astype(int)], 1)
order = np.argsort(prt, kind='stable'); tri = tri[order]; prt = prt[order]
uniq, first, inv = np.unique(key[tri.ravel()], axis=0, return_index=True, return_inverse=True); src = tri.ravel()[first]; inv = inv.ravel()
# 그리는 차례대로 정점을 놓으면 그래픽 카드가 덜 일한다
seen = np.full(len(uniq), -1); seq = []; 
for i in inv:
    if seen[i] < 0: seen[i] = len(seq); seq.append(i)
idx = seen[inv]; src = src[np.array(seq)]; P = co[li[src]]; pn = np.empty(len(src), int); pn[idx] = np.repeat(prt, 3)
WT = np.zeros((len(src), len(BONES)))
for k, name in enumerate(names):
    m = pn == k
    if m.any(): WT[m] = weights(name, P[m])
top = np.argsort(-WT, 1)[:, :4]; tw = np.take_along_axis(WT, top, 1); tw /= tw.sum(1, keepdims=True); iw = np.round(tw * 255).astype(int); iw[:, 0] += 255 - iw.sum(1)
g0, g1 = [int((prt < names.index(n)).sum() * 3) for n in ('guard', 'helmet')]
nv, ni = len(src), len(idx); assert nv < 65536
slot = np.array([SLOTS[n] for n in names])[pn]
out = struct.pack('<4I', nv, ni, g0, g1)
out += np.round(P * 16000).astype('<i2').tobytes() + (b'\0\0' if nv % 2 else b'')
out += np.concatenate([np.round(no[src] * 127), slot[:, None]], 1).astype('i1').tobytes() + top.astype('u1').tobytes() + iw.astype('u1').tobytes()
u = uv[src].copy(); out += np.round(np.clip(u, 0, 1) * 65535).astype('<u2').tobytes() + idx.astype('<u2').tobytes()
open(OUT + 'hero.bin', 'wb').write(out); print('hero.bin', nv, '정점', ni // 3, '삼각형, 몸', g0 // 3, '보호대', (g1 - g0) // 3, '헬멧', (ni - g1) // 3, len(out) // 1024, 'KB')
nm[..., 2] = np.asarray(Image.open(W + '/ao.png').convert('L')); Image.fromarray(nm).save(OUT + 'hero.webp', quality=86, method=6)

# ---- 얼굴 ---- 살색에 곱하는 비율을 그린다. 1이면 그대로. 저장할 때는 sqrt(비율 / 2.5)
S = 1024; X, Y = np.meshgrid((np.arange(S) + .5) / S * .16 - .08, 1.69 - (np.arange(S) + .5) / S * .16); A = np.abs(X)
c = np.ones((S, S, 3)); rng = np.random.default_rng(7)
def soft(v, e): return np.clip(.5 - v / e, 0, 1)
def paint(m, col): global c; m = np.clip(m, 0, 1)[..., None]; c = c * (1 - m) + np.array(col) * m
def tint(m, col): global c; c = c * (1 - np.clip(m, 0, 1)[..., None] * (1 - np.array(col)))
g = lambda x, y, sx, sy: np.exp(-((A - x) / sx)**2 - ((Y - y) / sy)**2)
tint(.5 * g(.040, 1.612, .018, .013), [1.0, .80, .78]); tint(.35 * g(0, 1.612, .012, .012), [1., .8, .78]) # 볼과 코의 붉은 기
blur = lambda n: np.asarray(Image.fromarray((rng.random((n, n)) * 255).astype('u1')).resize((S, S), Image.BICUBIC)) / 255.
jaw = soft(Y - (1.590 + .9 * np.maximum(A - .028, 0)), .022) * (1 - .8 * g(0, 1.5555, .010, .006)); must = soft(np.abs(Y - 1.597) - .0055, .006) * soft(A - .027, .010)
tint(np.maximum(jaw, must) * (.24 + .16 * (blur(400) - .5)), [.50, .52, .58]) # 면도 자국
tint(.42 * g(.0305, 1.6545, .021, .0065), [.62, .52, .50]); tint(.30 * g(.0310, 1.6365, .016, .0040), [.72, .60, .60]) # 눈두덩, 눈 밑
tint(.55 * g(.0110, 1.6480, .0050, .010), [.70, .60, .58]) # 콧대 옆
tint(.75 * g(.0075, 1.6085, .0042, .0022), [.18, .11, .10]); tint(.35 * g(.0165, 1.612, .0022, .007), [.6, .5, .48]) # 콧구멍, 콧방울
tint(.30 * np.exp(-((A - (.0215 + (1.606 - Y) * .42)) / .0022)**2) * soft(np.abs(Y - 1.594) - .011, .008), [.62, .52, .50]) # 팔자 주름
# 입
bow = 1.5868 - .10 * np.maximum(A - .004, 0) - .0010 * np.exp(-(A / .0030)**2); low = 1.5712 + 7.5 * A**2; w_ = soft(A - .0235, .003)
paint(.62 * w_ * soft(Y - bow, .0012) * soft(1.5800 - Y, .001), [.72, .42, .40]); paint(.55 * w_ * soft(low - Y, .0022) * soft(Y - 1.5800, .001), [.88, .56, .54])
paint(.90 * soft(np.abs(Y - 1.5800 + .035 * A - .0006 * np.cos(A * 260)) - .0007, .0010) * soft(A - .0262, .003), [.24, .11, .10]); tint(.4 * g(0, 1.5665, .016, .0030), [.6, .52, .5])
# 눈
ex, ey = A - .0305, Y - 1.6450; k = np.clip(ex / .0150, -1, 1)
up = .0058 * (1 - np.abs(k)**2.3) + .0006 * k; dn = -.0041 * (1 - np.abs(k)**2.0) + .0006 * k
eye = soft(np.maximum(ey - up, dn - ey), .0007) * (np.abs(ex) < .0150)
shade = .62 + .38 * np.clip((up - ey) / .0045, 0, 1); paint(eye, [0, 0, 0]); c += eye[..., None] * np.stack([shade * 1.52, shade * 1.95, shade * 2.35], -1) * .92
r = np.hypot(X - np.sign(X) * .0303, Y - 1.6458); iris = soft(r - .0056, .0007) * eye
paint(iris, [0, 0, 0]); c += (iris * (.16 + .30 * np.clip((1.6462 - Y) / .005, 0, 1) + .10 * (r < .0036)))[..., None] * np.array([1., .72, .55])
paint(soft(r - .0026, .0006) * iris, [.02, .02, .03]); paint(soft(np.hypot(X - np.sign(X) * .0303 + .0018, Y - 1.6478) - .0011, .0006), [2.2, 2.4, 2.5])
paint(.95 * soft(np.abs(ey - up - .0004) - .0010, .0009) * (np.abs(ex) < .0158), [.07, .05, .05]); paint(.45 * soft(np.abs(ey - dn) - .0004, .0008) * (np.abs(ex) < .0145), [.35, .24, .22])
paint(.5 * soft(np.abs(ey - up - .0036) - .0004, .0010) * (np.abs(ex - .001) < .0140), [.45, .33, .31]) # 쌍꺼풀 선
# 눈썹: 안쪽이 굵고 바깥으로 가늘게 내려온다
bx = (A - .0125) / .0375; mid = 1.6622 + .0062 * np.sin(np.clip(bx, 0, 1) * 2.35) ; th_ = .0040 * (1 - np.clip(bx, 0, 1)**2.2) + .0009
hair = .72 + .5 * (np.asarray(Image.fromarray((rng.random((S // 14, S // 3)) * 255).astype('u1')).resize((S, S), Image.BICUBIC)) / 255. - .3)
paint(np.clip(soft(np.abs(Y - mid) - th_, .0018) * soft(-bx, .10) * soft(bx - 1, .08) * hair, 0, .96), [.10, .075, .065])
im = Image.fromarray(np.round(np.sqrt(np.clip(c / 2.5, 0, 1)) * 255).astype('u1')).resize((512, 512), Image.LANCZOS)
im.save(OUT + 'face.webp', quality=88, method=6); im.save(W + '/face.png')
print({f: os.path.getsize(OUT + f) // 1024 for f in ('hero.bin', 'hero.webp', 'face.webp')}, 'KB')
