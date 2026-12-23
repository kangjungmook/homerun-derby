// 물리·조작 수치는 전부 여기. 단위는 이름이나 주석에 적는다.
// 좌표계: 홈플레이트가 원점, +x 1루 쪽, +y 위, -z 외야.
export const CONFIG = {
  physics: {
    dt: 1 / 240, // s, 고정
    gravity: 9.80665,
    airDensity: 1.2, // kg/m^3
    ballMass: 0.145, // kg
    ballRadius: 0.0366, // m
    dragCd: 0.35,
    // 양력계수 Cl = S / (liftA + liftB * S), S = 회전 표면속도 / 공 속도
    liftA: 0.4,
    liftB: 2.32,
    bounce: 0.42,
    bounceFriction: 0.72,
    rollDecel: 4.5, // m/s^2
    maxFlightSec: 14,
  },
  pitch: {
    count: 10,
    distance: 18.44, // m
    releaseHeight: 1.7, // m
    warmupKmh: [85, 90, 95], // 처음 3구
    startKmh: 104, // 4구째 직구 기준
    endKmh: 128, // 마지막 구 직구 기준
    targetHalfWidth: 0.2, // m
    targetLow: 0.64,
    targetHigh: 0.98,
    // rpm: 총 회전수. axis: 타자 쪽(+z)으로 오는 공의 회전축
    types: {
      fastball: { speed: 1, rpm: 2100, axis: [-1, 0, 0] },
      curve: { speed: 0.82, rpm: 2500, axis: [0.9, 0.44, 0] },
      slider: { speed: 0.91, rpm: 2300, axis: [0.1, 0.99, 0] },
      changeup: { speed: 0.85, rpm: 1500, axis: [-0.6, -0.8, 0] },
    },
  },
  swing: {
    delayMs: 80, // 손을 뗀 뒤 배트가 공에 닿기까지
    whiffMs: 75, // 이보다 어긋나면 헛스윙
    whiffHeight: 0.11, // m, 상하 허용 (실제 약 0.07 + 폰 조작 보정)
    whiffWidth: 0.28, // m, 좌우 허용
    batKmh: 134,
    restitution: 0.2, // 타구속도 = e*투구속도 + (1+e)*배트속도
    sprayDegPerMs: 1.0, // 45도를 넘으면 파울 방향
    baseLaunchDeg: 18, // 정중앙에 맞았을 때
    launchDegPerMiss: 62, // 상하 허용치만큼 빗맞았을 때 더해지는 각
    baseBackspin: 1500, // rpm
    backspinPerMiss: 5000,
    maxBackspin: 4200,
    sideSpin: 800, // rpm, 45도 방향에서의 휘는 회전
    // 정확도 손실(0~1), 각 허용치 끝에서의 값
    lossHeight: 0.62,
    lossWidth: 0.4,
    lossTiming: 0.45,
    solid: 0.93, // 이 이상이면 정타
  },
  park: {
    fenceLine: 100, // m, 좌우 폴
    fenceCenter: 122,
    fenceHeight: 3,
  },
  zone: { halfWidth: 0.25, low: 0.59, high: 1.03 }, // m, 스트라이크 존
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
    perfectMs: 25, // 이 안이면 노린 곳으로 간다
    worstMs: 200, // 이 이상은 똑같이 최악으로 본다
    earlyMiss: 0.28, // m, 빨리 떼면 바깥으로 빠지는 최대 거리
    earlyRise: 0.18, // m, 빨리 떼면 뜨는 최대 높이
    latePull: 0.9, // 늦게 떼면 가운데로 몰리는 최대 비율
    speedLoss: 0.08, // 최악일 때 구속 손실 비율
    points: { homeRun: 3, longHit: 1, takenBall: 1 },
    longHit: 80, // m
  },
  input: {
    aimGain: 1.25, // 손가락 이동 대비 조준점 이동 배율
    aimStart: [0, 0.8], // m
    aimX: [-0.45, 0.45],
    aimY: [0.35, 1.35],
    latencyMs: 0, // 화면·터치 지연 보정. 늦게 판정되면 올린다
  },
  flow: {
    windupMs: 1000,
    duelReadyMs: 900, // 타석에 들어선 뒤 투수가 움직이기까지
    hitStopMs: 70,
    resultMs: 1300, // 낙구 후 다음 공까지
    whiffMs: 900,
    maxFollowMs: 7000,
  },
};
export type Config = typeof CONFIG;

export type Level = "easy" | "normal" | "hard";
/** 혼자 하기의 난이도. 보통은 위 수치 그대로이고, 랭킹전은 언제나 보통으로 한다. */
export const LEVELS: Record<Level, { pitch: Partial<Config["pitch"]>; swing: Partial<Config["swing"]> }> = {
  easy: {
    pitch: { warmupKmh: [72, 76, 80], startKmh: 84, endKmh: 100, targetHalfWidth: 0.14 },
    swing: { whiffMs: 100, whiffHeight: 0.145, whiffWidth: 0.34, sprayDegPerMs: 0.75 },
  },
  normal: { pitch: {}, swing: {} },
  hard: {
    pitch: { warmupKmh: [100, 106, 112], startKmh: 122, endKmh: 148, targetHalfWidth: 0.25 },
    swing: { whiffMs: 58, whiffHeight: 0.092, whiffWidth: 0.24, sprayDegPerMs: 1.15 },
  },
};
