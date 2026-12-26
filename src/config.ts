// 물리·조작 수치는 전부 여기. 단위는 이름이나 주석에 적는다.
// 좌표계: 홈플레이트가 원점, +x 1루 쪽, +y 위, -z 외야.
export const CONFIG = {
  physics: {
    dt: 1 / 240, // s, 고정
    gravity: 9.80665,
    airDensity: 1.2, // kg/m^3
    ballMass: 0.145, // kg
    ballRadius: 0.0366, // m
    // 항력계수 Cd = dragCd + dragSpin * S, 양력계수 Cl = S / (liftA + liftB * S), S = 회전 표면속도 / 공 속도
    // Nathan이 공개한 백스핀별 비거리 표(103mph, 27도: 0rpm 336ft ~ 3000rpm 403ft)에 맞춘 값. 오차 1ft 안쪽
    dragCd: 0.395,
    dragSpin: 0.051,
    liftA: 0.4,
    liftB: 2.32,
    bounce: 0.42,
    turfGrip: 0.5, // 튈 때 잔디가 공을 붙잡는 마찰계수. 낮게 튀면 조금, 높이 떨어지면 많이 느려진다
    rollDecel: 5, // m/s^2, 구를 때 잔디의 저항. 공기저항은 따로 더한다
    maxFlightSec: 14,
  },
  pitch: {
    count: 10,
    distance: 18.44, // m
    releaseHeight: 1.7, // m
    derbyType: "fastball", // 더비와 랭킹전은 치기 좋게 직구만 던진다. 변화구는 실전 야구, 도장깨기, 친구와의 대결에만 나온다
    warmupKmh: [85, 90, 95], // 처음 3구
    startKmh: 104, // 4구째 직구 기준
    endKmh: 128, // 마지막 구 직구 기준
    targetHalfWidth: 0.2, // m
    targetLow: 0.64,
    targetHigh: 0.98,
    // 우투수. rpm: 총 회전수, axis: 타자 쪽(+z)으로 오는 공의 회전축 (z는 공을 휘게 하지 않는 자이로 회전)
    // speed와 axis는 2025 MLB 우투수 평균 구속과 변화량(Statcast)에 맞춘 값
    types: {
      fastball: { speed: 1.00, rpm: 2259, axis: [-0.699, -0.349, 0.624] },
      sinker: { speed: 0.99, rpm: 2168, axis: [-0.335, -0.692, 0.640] },
      slider: { speed: 0.91, rpm: 2408, axis: [-0.073, 0.139, 0.988] },
      sweeper: { speed: 0.87, rpm: 2500, axis: [-0.022, 0.523, 0.852] },
      curve: { speed: 0.85, rpm: 2470, axis: [0.421, 0.313, 0.851] },
      changeup: { speed: 0.91, rpm: 1741, axis: [-0.231, -0.709, 0.666] },
    },
  },
  // 랭킹전과 더비에는 나오지 않는 구종. pitch에 넣으면 규칙의 지문이 바뀌어 랭킹 서버가 기록을 받지 않으므로 따로 둔다
  // 커터와 포크볼은 MLB 평균 변화량에 맞춘 값. sway는 너클볼이 흔들리는 힘 (m/s², 좌우와 위아래)
  extra: {
    cutter: { speed: 0.94, rpm: 2390, axis: [-0.340, 0.079, 0.937], sway: 0 },
    fork: { speed: 0.88, rpm: 1250, axis: [-0.072, -0.375, 0.924], sway: 0 },
    slowcurve: { speed: 0.72, rpm: 2700, axis: [0.489, 0.286, 0.824], sway: 0 },
    knuckle: { speed: 0.78, rpm: 50, axis: [-1, 0, 0], sway: 6.5 },
  },
  swing: {
    delayMs: 80, // 배트가 공을 지나 돌아 나가는 빠르기 (화면용)
    whiffMs: 75, // 이보다 어긋나면 헛스윙
    whiffHeight: 0.11, // m, 상하 허용 (실제 약 0.07 + 폰 조작 보정)
    whiffWidth: 0.28, // m, 좌우 허용
    // 아래 일곱 개는 기본형 배트. 다른 배트는 BATS가 덮어쓴다
    batKmh: 124, // 77mph. 온 힘으로 정확히 맞혀야 담장을 넘는다
    restitution: 0.243, // 타구속도 = e*투구속도 + (1+e)*배트속도
    sweetX: 0, // m, 가장 잘 맞는 지점. 음수면 손잡이 쪽 (조작 허용치에 맞춰 실제의 3배로 키운 길이)
    lossHandle: 0.46, // 손잡이 쪽 끝에 맞았을 때의 정확도 손실(0~1)
    lossTip: 0.38, // 배트 끝 쪽
    // 민 방향으로 날아가되, 이르면 왼쪽으로 늦으면 오른쪽으로 밀린다. 45도를 넘으면 파울
    sprayDegPerMs: 0.8,
    maxAimDeg: 60, // 민 방향의 한계
    fullSpeed: 6, // m/s, 손가락이 이 이상 빠르면 온 힘으로 친 것. 폰에서 1초에 화면 세로의 두 배쯤
    softest: 0.7, // 아주 천천히 밀었을 때의 배트 속도 비율
    baseLaunchDeg: 18, // 정중앙에 맞았을 때
    launchDegPerMiss: 62, // 상하 허용치만큼 빗맞았을 때 더해지는 각
    baseBackspin: 1500, // rpm
    backspinPerMiss: 5000,
    maxBackspin: 4200,
    sideSpin: 800, // rpm, 45도 방향에서의 휘는 회전
    // 정확도 손실(0~1), 각 허용치 끝에서의 값
    lossHeight: 0.62,
    lossTiming: 0.45,
    solid: 0.93, // 이 이상이면 정타
  },
  park: {
    fenceLine: 95, // m, 좌우 폴
    fenceCenter: 120,
    fenceHeight: 3,
  },
  zone: { halfWidth: 0.236, low: 0.487, high: 1.004 }, // m, 2025 KBO 자동 판정 존을 키 180cm 타자에 맞춘 크기 (폭 47.18cm, 높이는 키의 27.04~55.75%)
  duel: {
    pitchesPerSide: 5,
    maxExtraRounds: 10, // 동점 승부(1구씩)를 이만큼 하면 무승부
    fastballKmh: 122,
    aimX: [-0.45, 0.45], // m, 투수가 노릴 수 있는 범위
    aimY: [0.4, 1.25],
    // 손을 뗀 타이밍 오차에 따른 제구
    meterMs: 1200, // 원이 한 번 줄어드는 시간. 누르고 있으면 반복된다
    meterPerfectMs: 900, // 원이 딱 겹치는 시점
    aimGain: 0.8, // 손가락 이동 대비 코스 이동 배율
    perfectMs: 45, // 이 안이면 노린 곳으로 간다
    worstMs: 260, // 이 이상은 똑같이 최악으로 본다
    earlyMiss: 0.28, // m, 빨리 떼면 바깥으로 빠지는 최대 거리
    earlyRise: 0.18, // m, 빨리 떼면 뜨는 최대 높이
    latePull: 0.9, // 늦게 떼면 가운데로 몰리는 최대 비율
    speedLoss: 0.08, // 최악일 때 구속 손실 비율
    points: { homeRun: 3, longHit: 1, takenBall: 1 },
    longHit: 80, // m
  },
  // 실전 야구: 스트라이크, 볼, 아웃, 주루
  real: {
    strikes: 3,
    balls: 4,
    outs: 3,
    maxExtra: 3, // 연장(주자를 2루에 두고 시작)을 이만큼 하면 무승부
    launchDeg: 12, // 정중앙에 맞으면 뻗는 직선타. 더 아래로 당겨야 뜬다
    firstSec: 4.15, // s, 친 뒤 1루까지
    baseSec: 4.15, // 이어서 한 베이스 더
    leadSec: 3.5, // 루에 있던 주자가 다음 루까지
    twoOutSec: 0.6, // 2아웃이면 그만큼 일찍 뛴다
    tagSec: 3.9, // 뜬공이 잡힌 뒤 3루에서 홈까지
    inTransfer: 0.85, // 내야수가 잡아서 던지기까지
    outTransfer: 1.15,
    throwSpeed: 33, // m/s, 약 119km/h
    stepTransfer: 0.2, // 잡은 사람이 직접 루를 밟으러 뛰기까지
    relayTransfer: 0.6, // 중계나 병살에서 받아서 다시 던지기까지
    relayOver: 50, // m, 외야에서 이보다 멀면 중계를 거친다
    contestSec: 1.2, // 홈에 이만큼 늦을 때까지는 그래도 던져 본다
    // 컴퓨터 투수
    zoneShare: 0.6, // 스트라이크를 던질 확률
    behindShare: 0.8, // 3볼이면 존에 넣는다
    aheadShare: 0.4, // 2스트라이크면 유인구를 던진다
  },
  input: {
    aimStart: [0, 0.8], // m
    aimX: [-1, 1],
    aimY: [0.2, 1.5],
    // 당겼다가 휘두르기 (gesture.ts). 길이는 홈플레이트 면 위의 m이고, 폰에서 0.1m가 약 26px
    commit: 0.14, // 이만큼 올라가면 휘두른 것
    minSpeed: 0.9, // m/s, 이보다 느리면 스윙이 아니라 손을 옮기는 것
    swingMs: 45, // 휘두르기 시작해서 배트가 공에 닿기까지
    recoverMs: 380, // 헛친 배트를 거두고 다시 휘두를 수 있을 때까지
    power: 1.1, // 손가락 빠르기 대비 스윙 빠르기
    aimLock: 0.025, // m, 공에서 이 안이면 제대로 맞춘 것. 금색으로 바뀐다
    aimMiss: 0.75, // 그 밖으로 벗어난 거리 가운데 빗맞는 데 치는 비율
    aimMs: 85, // 손을 떼고 배트가 공에 닿기까지
    aimKeep: 50, // ms, 손을 떼며 밀린 것은 치지 않는다. 떼기 직전 이만큼 가운데 공에 가장 가까웠던 자리로 친다
    aimPower: 0.9, // 동그라미를 맞추고 손을 뗀 스윙의 힘. 가장 센 스윙이 1
    aimLift: 8, // 도, 정확히 맞춘 스윙이 더 뜨는 각
    aimPull: 0, // 도/m, 몸쪽 공은 왼쪽으로 당겨지고 바깥쪽 공은 오른쪽으로 밀리는 각
    aimLate: 18, // 도, 타이밍이 허용치 끝까지 늦으면 뜨고 그만큼 이르면 깔리는 각
    aimHigh: 15, // 도/m, 높은 공이 더 뜨는 각
    aimGain: 1.3, // 손가락 이동 대비 동그라미 이동 배율
    follow: 0.5, // 배트가 공의 좌우를 따라가는 비율
    chase: 0.7, // 스트라이크존을 벗어난 거리만큼 더 빗나가는 비율
    levelPull: 0.6, // 이만큼 당기면 기본 발사각
    liftPerM: 25, // 도/m, 더 깊이 당길 때 더 뜨는 각
    liftMax: 8, // 도, 당긴 깊이로 바꿀 수 있는 한계
    lateLift: 30, // 도, 타이밍이 허용치 끝까지 늦으면 뜨고 그만큼 이르면 깔리는 각
    midY: 0.81, // 공이 오는 평균 높이
    heightLift: 45, // 도/m, 높은 공이 더 뜨는 각
    latencyMs: 20, // 화면·터치 지연 보정의 첫 값. 치면서 그 폰에 맞춰진다 (main.ts)
    maxLatencyMs: 70,
  },
  flow: {
    windupMs: 1000,
    duelReadyMs: 900, // 타석에 들어선 뒤 투수가 움직이기까지
    resultMs: 500, // 낙구 후 다음으로 넘어가는 버튼이 나올 때까지
    whiffMs: 450,
    callMs: 1100, // 실전에서 볼, 스트라이크를 알리고 다음 공으로 넘어갈 때까지
    maxFollowMs: 7000,
  },
};
export type Config = typeof CONFIG;

/** 구글 로그인의 공개용 클라이언트 ID. 비어 있으면 로그인을 숨긴다. 바꾸면 서버도 다시 배포한다 */
export const GOOGLE_CLIENT = "1096482282070-b8plofcemak98g398vr88p1aeu06vgi8.apps.googleusercontent.com";

/** 개발자 페이지에서 받은 구글 증표에만 붙는 표시. 게임에서 받은 증표와 섞어 쓰지 못한다 */
export const ADMIN_NONCE = "derby-dev";

export type BatKind = "standard" | "light" | "heavy" | "torpedo" | "metal";
/**
 * 배트마다 다른 값. 관성모멘트(MOI, 손잡이 6인치 지점, oz-in²)에서 계산했다 (test/bat.test.ts):
 * 배트속도는 MOI가 클수록 느리고, 튕겨 내는 힘(restitution)은 MOI가 클수록 세다.
 * speed는 기본형 대비 배트속도, quick은 타이밍 허용치의 배율로, 가벼운 배트가 다루기 쉽다는 점을 옮긴 조작 수치다.
 */
export const BATS: Record<BatKind, { grams: number; moi: number; speed: number; quick: number; swing: Partial<Config["swing"]> }> = {
  standard: { grams: 960, moi: 13350, speed: 1, quick: 1, swing: {} },
  light: { grams: 880, moi: 11500, speed: 1.04, quick: 1.1, swing: { restitution: 0.21, delayMs: 77 } },
  heavy: { grams: 1020, moi: 15000, speed: 0.969, quick: 0.9, swing: { restitution: 0.267, delayMs: 83 } },
  // 무게와 관성모멘트는 기본형과 같고, 잘 맞는 곳이 1.5cm 손 쪽에 있으며 12% 넓다
  torpedo: { grams: 960, moi: 13350, speed: 1, quick: 1, swing: { sweetX: -0.045, lossHandle: 0.36, lossTip: 0.42 } },
  // 속이 빈 몸통이 눌렸다 펴지며 같은 스윙에서 5~7mph 더 빠르게 친다. 프로에서 금지라 랭킹전에서도 뺀다
  metal: { grams: 880, moi: 11500, speed: 1.04, quick: 1.1, swing: { restitution: 0.256, delayMs: 77 } },
};
export const isBat = (v: unknown): v is BatKind => typeof v === "string" && Object.hasOwn(BATS, v);
/** 배트를 쥐었을 때의 스윙 수치 */
export const swingWith = (s: Config["swing"], bat: BatKind): Config["swing"] =>
  ({ ...s, ...BATS[bat].swing, batKmh: s.batKmh * BATS[bat].speed, whiffMs: s.whiffMs * BATS[bat].quick });

export type Level = "easy" | "normal" | "hard";
/** 혼자 하기의 난이도. 보통은 위 수치 그대로이고, 랭킹전은 언제나 보통으로 한다. */
export const LEVELS: Record<Level, { pitch: Partial<Config["pitch"]>; swing: Partial<Config["swing"]> }> = {
  easy: {
    pitch: { warmupKmh: [72, 76, 80], startKmh: 84, endKmh: 100, targetHalfWidth: 0.14 },
    swing: { whiffMs: 105, whiffHeight: 0.145, whiffWidth: 0.34, sprayDegPerMs: 0.6, batKmh: 136, lossTiming: 0.25 },
  },
  normal: { pitch: {}, swing: {} },
  hard: {
    pitch: { warmupKmh: [100, 106, 112], startKmh: 122, endKmh: 148, targetHalfWidth: 0.25 },
    swing: { whiffMs: 58, whiffHeight: 0.092, whiffWidth: 0.24, sprayDegPerMs: 0.92, batKmh: 122 },
  },
};

/**
 * 실전 야구에서만 다른 수치. 더비의 각도와 쉬움의 힘을 그대로 쓰면 잘 맞은 공이 거의 다 담장을 넘어
 * 주자가 쌓일 틈이 없다. 도장깨기는 투수마다 수치를 따로 맞췄으므로 쓰지 않는다
 */
export const REAL_BAT: { input: Partial<Config["input"]>; swing: Record<Level, Partial<Config["swing"]>> } = {
  input: { aimLift: 3, aimLate: 15, aimHigh: 22.5, aimPull: 80 },
  swing: { easy: { batKmh: 126 }, normal: {}, hard: {} },
};

/**
 * 폰을 휘둘러 치는 풀스윙. 화면을 못 보고 소리에 맞춰 치므로 공은 느리고 고르게 오고, 타이밍은 넉넉하다.
 * 대신 온 힘으로 휘둘러야 담장을 넘는다
 */
export const BODY_BAT: { pitch: Partial<Config["pitch"]>; swing: Partial<Config["swing"]>; input: Partial<Config["input"]>; pull: number } = {
  pitch: { count: 5, warmupKmh: [76, 78, 80], startKmh: 84, endKmh: 88, targetHalfWidth: 0.1 },
  swing: { whiffMs: 170, sprayDegPerMs: 0.28, lossTiming: 0.3, batKmh: 136 },
  input: { lateLift: 10, heightLift: 15, latencyMs: 40, maxLatencyMs: 200 },
  pull: 0.9, // 홈런이 나올 만큼 띄운다
};

/** 도장깨기는 투수마다 난이도를 맞춰 두었으므로, 조준한 스윙이 늘 같은 각으로 뜬다 */
export const BOSS_AIM: Partial<Config["input"]> = { aimLate: 0, aimHigh: 0 };

/** 처음 온 사람이 치는 첫 더비의 공 */
export const FIRST_BALLS = 5;

/** 10구 더비를 이만큼 치면 권할 난이도. 알맞으면 null */
export const nextLevel = (level: Level, hr: number): Level | null =>
  level === "easy" ? (hr >= 5 ? "normal" : null) : hr >= 5 && level === "normal" ? "hard" : hr <= 1 ? (level === "hard" ? "normal" : "easy") : null;
