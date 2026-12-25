# 선수의 모양. 거리 함수(음수면 안쪽)로 부위를 만들고 부드럽게 이어 붙인다.
# 좌표는 게임과 같다: +y 위, +z 정면, 사람 기준 왼쪽이 +x, 단위 m. 관절 자리는 src/view/rig.ts와 같아야 한다
import numpy as np

SH, EL, HA = np.array([.172, 1.415, -.005]), np.array([.352, 1.205, -.015]), np.array([.535, 1.0, .01])
HI, KN, AN, TO = np.array([.092, .93, 0]), np.array([.118, .5, .015]), np.array([.128, .085, -.015]), np.array([.14, .045, .15])
unit = lambda v: v / np.linalg.norm(v)

def curve(xs, ys):
    """정해 준 점을 출렁임 없이 잇는 곡선 (PCHIP)"""
    x, y = np.asarray(xs, float), np.asarray(ys, float)
    h, d = np.diff(x), np.diff(y) / np.diff(x)
    m = np.empty_like(y); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1):
        a, b = 2 * h[i] + h[i-1], h[i] + 2 * h[i-1]
        m[i] = 0 if d[i-1] * d[i] <= 0 else (a + b) / (a / d[i-1] + b / d[i])
    def f(t):
        t = np.clip(t, x[0], x[-1]); i = np.clip(np.searchsorted(x, t, side='right') - 1, 0, len(x) - 2)
        s = (t - x[i]) / h[i]
        return (y[i] * (1 + 2*s) * (1-s)**2 + m[i] * h[i] * s * (1-s)**2 + y[i+1] * s*s * (3 - 2*s) + m[i+1] * h[i] * s*s * (s-1)).astype(np.float32)
    return f

def egg(c, r):
    c, r = np.asarray(c, float), np.asarray(r, float)
    def f(x, y, z):
        a, b, e = (x-c[0]) / r[0], (y-c[1]) / r[1], (z-c[2]) / r[2]
        k0 = np.sqrt(a*a + b*b + e*e); k1 = np.sqrt((a/r[0])**2 + (b/r[1])**2 + (e/r[2])**2)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    f.box = (c - r, c + r); return f

def limb(*pts):
    """점마다 굵기가 다른 둥근 관. pts: (x, y, z, r)"""
    P = np.asarray(pts, float)
    def f(x, y, z):
        out = np.full(x.shape, 9., np.float32)
        for a, b in zip(P[:-1], P[1:]):
            d = b[:3] - a[:3]
            t = np.clip(((x-a[0])*d[0] + (y-a[1])*d[1] + (z-a[2])*d[2]) / (d @ d), 0, 1)
            out = np.minimum(out, np.sqrt((x-a[0]-d[0]*t)**2 + (y-a[1]-d[1]*t)**2 + (z-a[2]-d[2]*t)**2) - (a[3] + (b[3]-a[3]) * t))
        return out
    f.box = ((P[:, :3] - P[:, 3:]).min(0), (P[:, :3] + P[:, 3:]).max(0)); return f

def loft(a, b, rows, power=2., fold=None, front=(0, 0, 1)):
    """a에서 b로 뻗은 몸. rows: (거리, 옆 반지름, 앞 반지름, 뒤 반지름, 옆으로 밀기, 앞으로 밀기)"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ax = unit(b - a); fr = np.asarray(front, float); fr = unit(fr - ax * (fr @ ax)); sd = np.cross(fr, ax)
    if sd[0] < 0: sd = -sd
    T = np.asarray(rows, float); lo, hi = T[0, 0], T[-1, 0]
    ru, rf, rb, cu, cv = [curve(T[:, 0], T[:, i]) for i in range(1, 6)]
    def f(x, y, z):
        X, Y, Z = x-a[0], y-a[1], z-a[2]
        t = X*ax[0] + Y*ax[1] + Z*ax[2]
        u = X*sd[0] + Y*sd[1] + Z*sd[2] - cu(t); v = X*fr[0] + Y*fr[1] + Z*fr[2] - cv(t)
        rv = np.where(v > 0, rf(t), rb(t))
        k = (np.abs(u / ru(t))**power + np.abs(v / rv)**power) ** (1 / power)
        l = np.sqrt(u*u + v*v)
        d = np.where(k > .05, l * (1 - 1 / np.maximum(k, .05)), -np.minimum(ru(t), rv))
        if fold: d = d - fold(t, np.arctan2(u, v), x, y, z)
        e = np.maximum(np.maximum(lo - t, t - hi), -1)
        r = .004 # 끝은 살짝 둥글린다
        return np.where((e > -r) & (d > -r), np.sqrt(np.maximum(d + r, 0)**2 + np.maximum(e + r, 0)**2) - r, np.maximum(d, e))
    m = T[:, 1:4].max() + np.abs(T[:, 4:]).max() + .01
    f.box = (np.minimum(a + ax*lo, a + ax*hi) - m, np.maximum(a + ax*lo, a + ax*hi) + m); return f

mirror = lambda f: _box(lambda x, y, z: f(-x, y, z), (f.box[0] * [-1, 1, 1], f.box[1] * [-1, 1, 1]))
def _box(g, b): g.box = (np.minimum(*b), np.maximum(*b)); return g

# ---- 옷 주름 ----
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
def ridge(p): # 골은 넓고 마루는 좁은 물결
    s = .5 + .5 * np.sin(p); return s * s * (3 - 2 * s) - .5
def warp(x, y, z): return 1.7 * np.sin(x*23 + 1.3) + 1.5 * np.sin(z*29 + y*9) + 1.1 * np.sin(y*17 - x*31 + 2)

def shirt_fold(t, th, x, y, z):
    w = warp(x, y, z)
    waist = bump(y, 1.085, .045)
    side = np.abs(np.sin(th))
    a = .0042 * waist * ridge(th * 11 + w * 1.3 + y * 30) # 허리에서 위로 뻗는 주름
    b = .0030 * bump(y, 1.16, .07) * (.35 + .65*side) * ridge(y * 105 + w * 1.6 + th * 2.2 * np.sign(x))
    c = .0032 * bump(y, 1.30, .07) * bump(np.abs(x), .16, .05) * ridge((y * .8 + np.abs(x) * 1.1) * 120 + w)
    return a + b + c + .0009 * ridge(y * 47 + x * 38 + w * 1.5)

def sleeve_fold(t, th, x, y, z):
    return .0032 * bump(t, .125, .05) * ridge(t * 125 + warp(x, y, z) * 1.2 + np.cos(th) * 1.6) + .0025 * bump(t, .175, .03) * ridge(th * 6 + warp(x, y, z))

def pants_fold(t, th, x, y, z):
    w = warp(x, y, z)
    crotch = bump(y, .85, .075) * np.clip(1.2 - np.abs(x) / .11, 0, 1)
    knee = bump(y, .50, .075)
    cuff = bump(y, .405, .035)
    return (.0048 * crotch * ridge((y + np.abs(x) * .75) * 98 + w * .8) + .0036 * knee * (.6 + .4 * np.cos(th + np.pi)) * ridge(y * 118 + w * 1.4 + np.sin(th) * 1.5)
        + .0055 * cuff * ridge(th * 7.5 + w * 1.4 + y * 40) + .0014 * ridge(y * 34 + th * 1.5 + w * 1.6))

# ---- 부위: (이름, 거리 함수, 이어 붙이는 정도). 이름이 같은 것끼리 먼저 잇고, 이름이 다르면 또렷하게 나뉜다 ----
def body():
    P = []
    both = lambda n, f, k: P.extend([(n, f, k), (n, mirror(f), k)])
    up = lambda rows: [(y,) + tuple(r) for y, *r in rows]
    # 몸통: 허리는 잘록하고 가슴과 등이 넓다
    P.append(('shirt', loft([0, 0, 0], [0, 1, 0], up([
        (1.052, .140, .098, .098, 0, .004), (1.075, .150, .108, .104, 0, .004), (1.11, .151, .108, .103, 0, .004), (1.17, .152, .108, .100, 0, .002),
        (1.25, .166, .118, .110, 0, .0), (1.32, .178, .126, .120, 0, -.004), (1.38, .172, .113, .118, 0, -.010), (1.43, .135, .086, .098, 0, -.014), (1.475, .094, .070, .080, 0, -.014), (1.525, .072, .062, .068, 0, -.012)]), 2.35, shirt_fold), .03))
    both('shirt', egg([.078, 1.335, .062], [.080, .062, .052]), .05) # 가슴
    both('shirt', egg([.095, 1.335, -.072], [.070, .085, .045]), .05) # 어깨뼈
    both('shirt', limb((.030, 1.475, -.024, .038), (.095, 1.446, -.020, .043), (.158, 1.418, -.010, .052)), .05) # 승모근
    both('shirt', loft(SH, EL, [(-.055, .026, .030, .030, 0, 0), (-.03, .050, .052, .052, .003, 0), (0, .066, .066, .066, .006, 0), (.045, .0745, .073, .074, .003, 0), (.10, .0735, .073, .074, .001, 0), (.16, .071, .071, .072, 0, 0), (.196, .0715, .0715, .0725, 0, 0)], 2.1, sleeve_fold), .055)
    # 목과 머리
    P.append(('head', loft([0, 1.40, -.020], [0, 1.60, .004], [(0, .074, .064, .070, 0, 0), (.06, .0645, .057, .064, 0, 0), (.12, .0590, .053, .058, 0, 0), (.175, .0570, .050, .057, 0, 0), (.22, .030, .030, .030, 0, 0)], 2.1), .02))
    P.append(('head', egg([0, 1.668, -.002], [.0735, .088, .094]), .03))
    P.append(('head', loft([0, 0, 0], [0, 1, 0], up([
        (1.536, .032, .030, .040, 0, .060), (1.549, .0470, .046, .060, 0, .048), (1.568, .0590, .062, .075, 0, .035), (1.59, .0665, .077, .085, 0, .022), (1.62, .0685, .084, .090, 0, .012),
        (1.65, .0705, .088, .090, 0, .006), (1.69, .070, .086, .088, 0, .003), (1.725, .058, .068, .070, 0, 0), (1.75, .028, .035, .035, 0, 0)]), 2.35), .022))
    P.append(('head', egg([0, 1.5505, .087], [.023, .0140, .016]), .02)) # 턱
    both('head', limb((.012, 1.6655, .0925, .0075), (.034, 1.6695, .0850, .0085), (.055, 1.663, .064, .0075)), .012) # 눈썹뼈
    both('head', egg([.047, 1.617, .059], [.021, .015, .020]), .03) # 광대
    both('head', egg([.038, 1.592, .055], [.021, .026, .020]), .03) # 볼
    P.append(('head', limb((0, 1.661, .0915, .0070), (0, 1.636, .1025, .0078), (0, 1.6165, .1125, .0098)), .010)) # 코
    both('head', egg([.0105, 1.6135, .1015], [.0085, .0075, .0095]), .006)
    P.append(('head', limb((-.019, 1.5835, .0885, .0045), (0, 1.5865, .0985, .0062), (.019, 1.5835, .0885, .0045)), .007)) # 입술
    P.append(('head', limb((-.015, 1.5745, .0880, .0050), (0, 1.5735, .0965, .0068), (.015, 1.5745, .0880, .0050)), .007))
    both('head', egg([.0745, 1.632, -.004], [.0085, .029, .018]), .006) # 귀
    # 팔: 위팔 앞뒤 근육, 팔꿈치에서 굵어졌다가 손목으로 가늘어진다
    both('arm', loft(SH, EL, [(.08, .050, .052, .052, 0, 0), (.15, .052, .058, .056, 0, 0), (.21, .049, .053, .050, 0, .001), (.262, .0435, .0445, .0435, 0, 0), (.285, .040, .041, .040, 0, 0), (.31, .026, .026, .026, 0, 0)], 2.15), .03)
    both('arm', loft(EL, HA, [(-.045, .024, .026, .026, 0, 0), (-.02, .040, .042, .042, 0, 0), (.02, .0455, .048, .044, .002, .003), (.065, .0485, .052, .044, .003, .003), (.12, .043, .045, .039, .002, .002), (.175, .0325, .034, .031, 0, 0), (.225, .0265, .030, .029, 0, 0)], 2.15), .03)
    # 손: 배트를 감아쥔 주먹. 손의 뼈 끝이 배트의 가운데다
    d = unit(HA - EL); z = unit(np.array([0, 0, 1.]) - d * d[2]); u = np.cross(z, d); u = u if u[0] < 0 else -u # u: 손바닥이 보는 몸 쪽
    at = lambda t, uu, zz, r: (*(HA + d*t + u*uu + z*zz), r)
    both('hand', loft(EL, HA, [(.196, .0325, .037, .035, 0, 0), (.212, .0315, .036, .034, 0, 0), (.226, .030, .034, .033, 0, 0)], 2.2), .004) # 손목 띠
    both('hand', limb(at(-.070, .000, .000, .027), at(-.045, -.010, .012, .0265), at(-.008, -.020, .026, .0185)), .016)
    both('hand', limb(at(-.070, .000, .000, .027), at(-.045, -.010, -.010, .0265), at(-.008, -.020, -.026, .0175)), .016)
    both('hand', limb(at(-.035, -.014, .000, .024), at(-.004, -.022, .000, .0185)), .016)
    for i, (zz, s) in enumerate([(.031, .97), (.0105, 1.03), (-.0100, 1.), (-.0295, .88)]):
        both('hand', limb(at(.006, -.028*s, zz, .0128*s), at(.034*s, -.013, zz, .0122*s), at(.034*s, .015, zz, .0116*s), at(.010, .030*s, zz, .0110*s), at(-.010, .026, zz, .0100*s)), .0045)
    both('hand', limb(at(-.045, .004, .022, .0185), at(-.022, .022, .034, .0145), at(.004, .036, .040, .0120), at(.022, .034, .030, .0105)), .010) # 엄지
    # 왼쪽 팔꿈치 보호대: 헐렁한 천 토시 위에 두툼한 판
    def guard_fold(t, th, x, y, z): return .0012 * ridge(t * 190 + np.cos(th))
    G0, G1 = EL + unit(SH - EL)*.062, EL + d*.062
    P.append(('guard', loft(G0, G1, [(-.002, .0545, .0580, .0565, 0, 0), (.008, .0575, .0600, .0590, 0, 0), (.062, .0565, .0590, .0590, 0, 0), (.112, .0555, .0590, .0550, 0, .001), (.124, .0530, .0560, .0520, 0, .001)], 2.2, guard_fold), .004))
    P.append(('guard', limb((*(EL + d*-.022 + np.array([.030, .024, -.034])), .024), (*(EL + d*.022 + np.array([.030, .024, -.034])), .023)), .012))
    # 바지: 골반, 엉덩이, 허벅지. 무릎 아래에서 부풀었다가 조여진다
    P.append(('pants', loft([0, 0, 0], [0, 1, 0], up([(.86, .130, .085, .100, 0, -.004), (.90, .156, .098, .112, 0, -.006), (.95, .160, .105, .118, 0, -.006), (1.0, .1525, .103, .110, 0, -.002), (1.052, .142, .100, .100, 0, .003)]), 2.3, pants_fold), .04))
    both('pants', egg([.070, .915, -.062], [.078, .080, .066]), .045)
    both('pants', loft(HI, KN, [(-.09, .035, .045, .045, -.02, 0), (-.05, .060, .070, .075, -.012, 0), (.0, .079, .086, .092, -.004, 0), (.06, .087, .092, .095, 0, .002), (.14, .0865, .092, .090, .002, .004), (.24, .077, .084, .078, .002, .004), (.34, .0665, .072, .067, 0, .002), (.41, .062, .066, .063, 0, 0), (.47, .040, .044, .042, 0, 0)], 2.2, pants_fold), .045)
    both('pants', loft(KN, AN, [(-.06, .038, .042, .040, 0, 0), (-.02, .060, .063, .060, 0, 0), (.0, .0625, .0665, .064, 0, .001), (.05, .065, .064, .071, 0, -.002), (.09, .068, .063, .078, 0, -.004), (.115, .064, .058, .073, 0, -.004), (.128, .0585, .053, .067, 0, -.004)], 2.1, pants_fold), .04)
    # 허리띠와 고리
    P.append(('belt', loft([0, 0, 0], [0, 1, 0], up([(1.034, .1475, .1055, .1050, 0, .003), (1.066, .1475, .1055, .1050, 0, .003)]), 2.3), .002))
    P.append(('buckle', egg([0, 1.05, .1085], [.024, .0165, .0055]), .001))
    for th in (.42, 1.05, 2.1, 2.72):
        both('pants', limb((.1465*np.sin(th), 1.030, .003+.104*np.cos(th), .0075), (.1465*np.sin(th), 1.070, .003+.104*np.cos(th), .0075)), .002)
    # 양말: 종아리 근육은 뒤쪽 위에 있다
    both('sock', loft(KN, AN, [(.08, .052, .050, .058, 0, 0), (.14, .0555, .050, .069, 0, -.004), (.19, .0530, .047, .067, 0, -.004), (.26, .0415, .040, .050, 0, -.002), (.33, .0345, .037, .040, 0, 0), (.42, .035, .040, .040, 0, 0)], 2.1), .02)
    # 신발
    ax = unit((TO - AN) * [1, 0, 1]); heel = AN * [1, 0, 1] - ax * .045
    fr = (0, 1, 0)
    both('shoe', loft(heel + [0, .012, 0], heel + ax*.27 + [0, .012, 0], [(-.022, .022, .040, .010, 0, 0), (0, .036, .074, .011, 0, 0), (.04, .0385, .086, .011, 0, 0), (.075, .039, .076, .011, 0, 0), (.115, .043, .057, .011, 0, 0), (.165, .0485, .043, .011, 0, 0), (.21, .046, .034, .010, 0, 0), (.245, .034, .026, .008, 0, 0), (.262, .018, .016, .006, 0, 0)], 2.5, front=fr), .01)
    both('sole', loft(heel + [0, .010, 0], heel + ax*.27 + [0, .010, 0], [(-.028, .024, .008, .010, 0, 0), (0, .0405, .009, .010, 0, 0), (.09, .0405, .008, .009, 0, 0), (.165, .0525, .008, .010, 0, 0), (.215, .049, .008, .010, 0, 0), (.252, .036, .008, .008, 0, 0), (.270, .018, .006, .006, 0, 0)], 2.6, front=fr), .003)
    return P

def gear():
    """머리에 쓰는 것: 타자 헬멧"""
    edge = curve([0, .75, 1.08, 1.30, 1.95, 2.25, 3.1416], [1.671, 1.668, 1.640, 1.590, 1.584, 1.604, 1.606])
    outer = egg([0, 1.676, -.006], [.0975, .1025, .1195]); inner = egg([0, 1.676, -.006], [.0885, .0935, .1100])
    def helmet(x, y, z):
        ax = np.abs(x); th = np.arctan2(ax, z)
        # 아래는 공 모양으로 오므라들지 않고 곧게 내려온다
        yy = np.where(y < 1.676, 1.676 + (y - 1.676) * .34, y)
        o = outer(x, yy, z) - .0032 * np.exp(-((ax - .030) / .008)**2) * np.clip((y - 1.70) / .03, 0, 1) - .0022 * np.exp(-((ax - .030) / .003)**2) * 0
        shell = _smax(_smax(o, -inner(x, yy, z), .003), edge(th) - y, .005)
        hole = egg([.094, 1.626, -.012], [.03, .0125, .0105])(ax, y, z) # 귓구멍
        shell = _smax(shell, -hole, .004)
        for zz in (-.035, -.005, .025): shell = _smax(shell, -egg([.046, 1.765 - abs(zz + .005)*.35, zz], [.0045, .02, .010])(ax, y, z), .002) # 바람구멍
        q = np.sqrt((x / .0885)**2 + ((z - .070) / .117)**2)
        plate = np.maximum((q - 1) * .09, .055 - z)
        mid = 1.6735 - .10 * (z - .09) - 2.1 * x*x + .012 * np.exp(-((z - .085) / .03)**2) * 0
        brim = _smax(plate, np.abs(y - mid) - .0034, .004)
        return _smin(shell, brim, .010)
    helmet.box = (np.array([-.105, 1.57, -.13]), np.array([.105, 1.79, .195]))
    return [('helmet', helmet, .001)]

def carve(d, name, x, y, z):
    """파내는 곳: 눈구멍, 입, 옷깃, 단추 여밈"""
    ax = np.abs(x)
    if name == 'head':
        e = egg([.0305, 1.6455, .0990], [.0175, .0098, .0170])(ax, y, z)
        d = _smax(d, -e, .010)
        d = np.minimum(d, egg([.0305, 1.6450, .0735], [.0145, .0125, .0145])(ax, y, z)) # 눈알
        d = d + .0022 * np.exp(-((y - 1.5800 + ax*.04) / .0016)**2) * (ax < .024) * (z > .06)
        d = d + .0018 * np.exp(-((y - 1.600) / .010)**2 - (ax / .0035)**2) * (z > .06)
    if name == 'shirt':
        lip = 1.500 + .024*np.clip(-(z + .012) / .06, -1.2, 1) + 1.5 * np.maximum(np.sqrt(ax**2 + (z + .012)**2) - .072, 0) # 옷깃은 앞이 낮다
        d = _smax(d, y - lip, .004)
        front = z > .02
        d = d - .0016 * front * (y < 1.45) * np.clip((.0155 - np.abs(x - .002)) / .002, 0, 1)
        for by in (1.115, 1.19, 1.265, 1.34, 1.405): d = d - .0022 * front * np.clip((.0052 - np.sqrt((x - .002)**2 + (y - by)**2)) / .0012, 0, 1)
    if name == 'shoe':
        for i in range(5):
            s = .062 + i * .017 # 신발 끈
            d = d - .0022 * (y > .045) * np.exp(-((z + .06 - s) / .0042)**2) * np.clip((.021 - np.abs(ax - .132)) / .004, 0, 1)
    return d

def _smax(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h*h*k*.25
def _smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h*h*k*.25

LO, HI_ = np.array([-.62, -.012, -.17]), np.array([.62, 1.78, .24])
def groups(h, only=None):
    """이름마다 (거리 격자, 시작 칸)을 돌려준다"""
    P = body() + gear(); out = {}
    for name in dict.fromkeys(n for n, *_ in P):
        if only and name not in only: continue
        L = [(f, k) for n, f, k in P if n == name]
        lo = np.maximum(np.min([f.box[0] for f, _ in L], 0) - .03, LO - .02); hi = np.minimum(np.max([f.box[1] for f, _ in L], 0) + .03, HI_ + .02)
        i0 = np.floor(lo / h).astype(int); n = np.ceil(hi / h).astype(int) - i0 + 1
        g = np.full(n, 1., np.float32)
        for f, k in L:
            a = np.clip(np.floor((f.box[0] - .06) / h).astype(int) - i0, 0, n); b = np.clip(np.ceil((f.box[1] + .06) / h).astype(int) - i0 + 1, 0, n)
            if (b <= a).any(): continue
            s = tuple(slice(p, q) for p, q in zip(a, b))
            x, y, z = [((np.arange(p, q) + o) * h).astype(np.float32) for p, q, o in zip(a, b, i0)]
            g[s] = _smin(g[s], f(x[:, None, None], y[None, :, None], z[None, None, :]) if False else f(*np.meshgrid(x, y, z, indexing='ij')), k)
        x, y, z = np.meshgrid(*[((np.arange(m) + o) * h).astype(np.float32) for m, o in zip(n, i0)], indexing='ij', copy=False)
        out[name] = (carve(g, name, x, y, z).astype(np.float32), i0)
    return out
