// 별빛 아레나 — 16인+ 학급 협동 보스 레이드 권위 서버 시뮬레이션 엔진 (30Hz)
const TILE_SIZE = 56;
const MAP_COLS = 32;
const MAP_ROWS = 24;
const WORLD_WIDTH = MAP_COLS * TILE_SIZE;
const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE;

const TILE = { FLOOR: 0, WALL: 1, BUSH: 2, CRATE: 3 };
const DEG_PER_RAD = 180 / Math.PI;
const toDeg = (rad) => Math.round((rad || 0) * DEG_PER_RAD);
// 맞지 않고 DELAY초가 지나면 1초에 최대 체력의 RATE만큼 차오른다. 혼자 하기는 js/config.js의 AUTO_HEAL_ 값을 함께 바꾼다
const HEAL_DELAY = 3.0;
const HEAL_RATE = 0.12;
const HEAL_DELAY_RAID = 3.0;
const HEAL_RATE_RAID = 0.06;
const ROYALE_COUNTDOWN_SEC = 3; // 쇼다운 시작 전 카운트다운(초). 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const ROYALE_TRUCE_SEC = 8; // 쇼다운 시작 후 서로 공격할 수 없는 시간(초). 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
// 팀전(별 모으기 / 처치 대결) 규칙
const TEAM_MIN_PLAYERS = 10; // 이보다 적으면 봇으로 채운다 (5 대 5)
const TEAM_MATCH_TIME = { team_star: 180, team_kill: 180 }; // 제한 시간(초)
const TEAM_RESPAWN_SEC = 4.5; // 쓰러진 뒤 다시 나오는 시간(초)
const TEAM_SPAWN_SHIELD_SEC = 2.5; // 다시 나온 직후의 보호막(초)
const TEAM_STAR_GOAL = 10; // 우리 팀이 가진 별이 이만큼이면 (한 팀이 9명 이상이면 조금씩 늘어 최대 15개)
const TEAM_STAR_HOLD_SEC = 10; // 이 시간(초)을 지켜 내면 승리
const TEAM_KILLS_PER_MEMBER = 2.5; // 처치 대결에서 막판을 부르는 점수 = 한 팀 인원 × 이 값
// 처치 대결의 역전 규칙: 막판에는 점수가 커지고, 앞선 팀의 왕관을 잡으면 현상금을 더 얻는다
const KILL_FINAL_SEC = 30; // 한 팀이 목표 점수를 모으거나 시간이 이만큼 남으면 막판이 시작된다(초)
const KILL_FINAL_POINTS = 2; // 막판에 한 번 쓰러뜨릴 때 얻는 점수 (그 전에는 1점)
const CROWN_PER = 12; // 이만큼의 인원마다 왕관 하나 (적어도 하나)
const CROWN_MIN_STREAK = 2; // 쓰러지지 않고 이만큼 잡아야 왕관을 쓸 수 있다
const CROWN_BOUNTY = 3; // 왕관 현상금의 시작 값
const CROWN_BOUNTY_GAP = 3; // 두 팀의 점수 차가 이만큼 벌어질 때마다 현상금이 1점씩 커진다
const CROWN_BOUNTY_MAX = 9;
const TEAM_NAMES = { blue: '파랑 팀', red: '빨강 팀' };
const TEAM_COLORS = { blue: '#38bdf8', red: '#fb7185' };
// 보스전에서만 필살기에 곱하는 배율 (혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다)
const RAID_SUPER_BOOST = 1.6;
// 보스전 블룸 꽃밭: 자주 못 쓰는 대신 하나하나가 오래가고 많이 회복시킨다 (초, 회복 배율). 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const RAID_GARDEN_SEC = 8;
const RAID_GARDEN_HEAL = 3;
// 볼트의 궁극기로 세우는 로봇 '너트'. 혼자 하기는 js/config.js의 ROBOT 값을 함께 바꾼다
const ROBOT = {
  hp: 2600, radius: 20,
  sec: 10, secRaid: 12, // 서 있는 시간(초)
  range: 340, fireSec: 0.5, damage: 260 // 사거리, 쏘는 간격(초, 게임 속도에 따라 늘어난다), 한 발의 공격력
};
// 별빛 난사(대박 아이템): 이 시간(초) 동안 탄이 줄지 않고 아주 빠르게 쏜다. 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const BLITZ = {
  sec: 5,
  chance: 0.10, // 보급품이 나올 때 별빛 난사일 확률
  quizChance: 0.10, // 퀴즈를 맞혔을 때 덤으로 나올 확률
  gap: { splash: 0.16, spark: 0.19, bloom: 0.19, dash: 0.16, popo: 0.22, volt: 0.26 } // 캐릭터별 쏘는 간격(초)
};
// 피버 별: 경기마다 한 번 가운데로 떨어진다. 팀전은 잡은 팀 모두, 쇼다운은 잡은 한 명이 별빛 난사를 한다 (초)
// 앞선 팀이 잡으면 sec, 뒤진 팀이 잡으면 secBehind 동안 이어진다. 자리도 가운데에서 뒤진 팀 쪽으로 shift만큼 옮겨져 역전 기회가 된다. 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const FEVER = { at: 45, warn: 5, sec: 5, secBehind: 7, shift: 250, atRoyale: 20, secRoyale: 3, life: 25 };
const MAX_PROJECTILES = 140;
const MAX_ALLY_PROJECTILES = 115;
const MAX_ZONES = 26;
const MAX_EVENTS_PER_SNAP = 36;

// 32x24 대형 학급 보스 레이드 맵 (16~30명 여유롭게 활동 가능)
const LARGE_RAID_LAYOUT = [
  '################################',
  '#..............................#',
  '#....BB........CC........BB....#',
  '#..#....1......1......1....#..1#',
  '#..#..BB................BB.#...#',
  '#.........##........##.........#',
  '#..1......#..........#......1..#',
  '#....CC........BB........CC....#',
  '#..BB......................BB..#',
  '#..1....#..............#....1..#',
  '#.......#..............#.......#',
  '#..1............X...........1..#',
  '#..............................#',
  '#.......#..............#.......#',
  '#..1....#..............#....1..#',
  '#..BB......................BB..#',
  '#....CC........BB........CC....#',
  '#..1......#..........#......1..#',
  '#.........##........##.........#',
  '#..#..BB................BB.#...#',
  '#..#....1......1......1....#..1#',
  '#....BB........CC........BB....#',
  '#..............................#',
  '################################'
];

// 48x36 초대형 16~30인 별빛 쇼다운(배틀로얄) 맵 (파워 상자 48개 + 중앙 보물창고 + 20개 광역 스폰)
const SHOWDOWN_LAYOUT = [
  '################################################',
  '#..............................................#',
  '#..1...CC...BBBB......1.......BBBB...CC....1...#',
  '#...........BBBB..............BBBB.............#',
  '#...###..C........###....###........C..###.....#',
  '#...#....................................#.....#',
  '#........1...BBBB...C....C...BBBB...1..........#',
  '#..C.........BBBB............BBBB.........C....#',
  '#.....##..............##..............##.......#',
  '#.1...#...C....BBBB...##...BBBB....C...#....1..#',
  '#..............BBBB........BBBB................#',
  '#...BBBB....##..................##....BBBB.....#',
  '#...BBBB....#....C...BBBB...C....#....BBBB.....#',
  '#.......C.......B...B.CC.B...B.......C.........#',
  '#..##..........B...B.C..C.B...B..........##....#',
  '#..#...1...BB..B....C....C....B..BB...1...#....#',
  '#..........BB.......C....C.......BB............#',
  '#..1....C..BB......C......C......BB..C....1....#',
  '#..1....C..BB......C......C......BB..C....1....#',
  '#..........BB.......C....C.......BB............#',
  '#..#...1...BB..B....C....C....B..BB...1...#....#',
  '#..##..........B...B.C..C.B...B..........##....#',
  '#.......C.......B...B.CC.B...B.......C.........#',
  '#...BBBB....#....C...BBBB...C....#....BBBB.....#',
  '#...BBBB....##..................##....BBBB.....#',
  '#..............BBBB........BBBB................#',
  '#.1...#...C....BBBB...##...BBBB....C...#....1..#',
  '#.....##..............##..............##.......#',
  '#..C.........BBBB............BBBB.........C....#',
  '#........1...BBBB...C....C...BBBB...1..........#',
  '#...#....................................#.....#',
  '#...###..C........###....###........C..###.....#',
  '#...........BBBB..............BBBB.............#',
  '#..1...CC...BBBB......1.......BBBB...CC....1...#',
  '#..............................................#',
  '################################################'
];

// 38x24 팀전 맵. 왼쪽 위 1/4만 그린 뒤 상하좌우로 뒤집어 붙이므로 두 팀의 지형이 똑같다
// (1 = 파랑 팀 시작 자리, 오른쪽은 자동으로 2 = 빨강 팀 시작 자리)
const TEAM_QUARTER = [
  '###################',
  '#..................',
  '#......BB.......BBB',
  '#..1...BB...C...BBB',
  '#........#.........',
  '#..#.....#..BB.....',
  '#1.#..C.....BB...#.',
  '#..#..C..........#.',
  '#......##...C......',
  '#.1.........C..BB..',
  '#...BB..........B..',
  '#1..BB...#.........'
];
const TEAM_LAYOUT = (() => {
  const top = TEAM_QUARTER.map((row) => row + [...row].reverse().join('').replace(/1/g, '2'));
  return [...top, ...[...top].reverse()];
})();

const CHARACTERS = {
  splash: { id: 'splash', name: '스플래시', emoji: '💧', color: '#0ea5e9', accent: '#bae6fd', dark: '#0369a1', maxHp: 4800, speed: 242, radius: 21, reloadTime: 1.32, attackRange: 290, aimSpread: 0.44, superRange: 335, superRadius: 138 },
  spark:  { id: 'spark',  name: '스파크',   emoji: '✨', color: '#f59e0b', accent: '#fef08a', dark: '#b45309', maxHp: 3450, speed: 236, radius: 19, reloadTime: 1.22, attackRange: 440, superRange: 530 },
  bloom:  { id: 'bloom',  name: '블룸',     emoji: '🌸', color: '#ec4899', accent: '#fbcfe8', dark: '#9d174d', maxHp: 3650, speed: 236, radius: 19, reloadTime: 1.18, attackRange: 370, superRange: 340, superRadius: 150 },
  dash:   { id: 'dash',   name: '대시',     emoji: '💨', color: '#10b981', accent: '#a7f3d0', dark: '#047857', maxHp: 3100, speed: 278, radius: 18, reloadTime: 1.05, attackRange: 290, superRange: 270 },
  popo:   { id: 'popo',   name: '포포',     emoji: '🎨', color: '#8b5cf6', accent: '#ddd6fe', dark: '#5b21b6', maxHp: 3150, speed: 232, radius: 19, reloadTime: 1.40, attackRange: 395, aimRadius: 78, superRange: 410 },
  volt:   { id: 'volt',   name: '볼트',     emoji: '🔧', color: '#ef4444', accent: '#fed7aa', dark: '#991b1b', maxHp: 3350, speed: 234, radius: 19, reloadTime: 1.26, attackRange: 375, superRange: 300 }
};

// 쇼다운에서만 곱하는 캐릭터별 공격력 배율 (우승률을 고르게 맞춘 값. 혼자 하기는 js/config.js의 ROYALE_POWER를 함께 바꾼다)
const ROYALE_POWER = { splash: 0.82, spark: 1.35, bloom: 1.65, dash: 0.86, popo: 1.30, volt: 1.45 };

// 팀전에서만 곱하는 캐릭터별 공격력 배율. 별 모으기와 처치 대결은 유리한 캐릭터가 달라 따로 둔다
const TEAM_POWER = {
  team_star: { splash: 0.8, spark: 1.22, bloom: 1.45, dash: 1.36, popo: 0.77, volt: 1.75 },
  team_kill: { splash: 1.07, spark: 0.98, bloom: 1.1, dash: 1.7, popo: 0.5, volt: 1.32 }
};

const TEMPOS = {
  calm:   { id: 'calm',   label: '여유롭게 (초등 추천)', moveMult: 0.84, bulletMult: 0.86, reloadMult: 1.28, bossAttackMult: 1.54, telegraphTime: 1.75, chargeWindup: 1.32, beamWindup: 1.75 },
  normal: { id: 'normal', label: '보통 속도',            moveMult: 0.90, bulletMult: 0.92, reloadMult: 1.16, bossAttackMult: 1.30, telegraphTime: 1.52, chargeWindup: 1.12, beamWindup: 1.52 },
  fast:   { id: 'fast',   label: '빠르게 (아케이드)',    moveMult: 1.00, bulletMult: 1.00, reloadMult: 1.04, bossAttackMult: 1.10, telegraphTime: 1.28, chargeWindup: 0.94, beamWindup: 1.28 }
};

const DIFFICULTIES = {
  easy:   { id: 'easy',   label: '쉬움 (3~4학년)', bossHpMult: 0.80, bossDmgMult: 0.85, bossSpeedMult: 0.86 },
  normal: { id: 'normal', label: '보통 (5~6학년)', bossHpMult: 1.00, bossDmgMult: 1.15, bossSpeedMult: 1.00 },
  hard:   { id: 'hard',   label: '도전 (고수)',    bossHpMult: 1.32, bossDmgMult: 1.40, bossSpeedMult: 1.12 }
};

const BOSS_STAGES = [
  {
    stage: 1, id: 'slime', name: '몽실 먹구름 슬라임', emoji: '☁️',
    subtitle: '1단계 · 점프 돌진 & 점액 지대', ultimateName: '거대 슬라임 대지진',
    baseHp: 52000, stageTime: 105, radius: 48, speed: 62, baseDamage: 620, heavyDamage: 1200,
    bodyColor: '#0284c7', strokeColor: '#bae6fd', eyeColor: '#fef08a', attackColor: '#38bdf8', attackGlow: '#bae6fd', hazardColor: '#0ea5e9',
    shieldThresholds: [0.5], minionMax: 3, patternStyle: 'slime', floorColors: ['#312e81', '#2e2a76']
  },
  {
    stage: 2, id: 'storm_king', name: '번개 먹구름 대왕', emoji: '🌩️',
    subtitle: '2단계 · 십자(+) 번개 레인 & 번개 돌진', ultimateName: '초대형 천둥 대벼락',
    baseHp: 76000, stageTime: 110, radius: 52, speed: 70, baseDamage: 720, heavyDamage: 1420,
    bodyColor: '#4c1d95', strokeColor: '#d8b4fe', eyeColor: '#fde047', attackColor: '#8b5cf6', attackGlow: '#ddd6fe', hazardColor: '#7c3aed',
    shieldThresholds: [0.62, 0.25], minionMax: 4, patternStyle: 'storm', floorColors: ['#2e1065', '#3b0764']
  },
  {
    stage: 3, id: 'lava_golem', name: '화산 마그마 용왕', emoji: '🔥',
    subtitle: '3단계 · 마그마 오라 각성 & 연쇄 화산 운석', ultimateName: '화산 대폭발 운석우',
    baseHp: 108000, stageTime: 115, radius: 56, speed: 72, baseDamage: 810, heavyDamage: 1620,
    bodyColor: '#9a3412', strokeColor: '#fdba74', eyeColor: '#fef08a', attackColor: '#f97316', attackGlow: '#fed7aa', hazardColor: '#ea580c',
    shieldThresholds: [0.68, 0.30], minionMax: 4, patternStyle: 'lava',
    phase2TempoMult: 0.76,
    phase2Aura: { outer: 'rgba(249, 115, 22, 0.34)', inner: 'rgba(253, 224, 71, 0.24)', ring: 'rgba(251, 146, 60, 0.78)' },
    floorColors: ['#3f1708', '#351206']
  },
  {
    stage: 4, id: 'frost_yeti', name: '절대영도 빙하 황제', emoji: '❄️',
    subtitle: '4단계 · 서리 오라 · 2연속 돌진 & X/+ 교차 빙결 광선', ultimateName: '절대영도 빙하 폭풍',
    baseHp: 148000, stageTime: 120, radius: 58, speed: 78, baseDamage: 890, heavyDamage: 1780,
    bodyColor: '#0369a1', strokeColor: '#67e8f9', eyeColor: '#e0f2fe', attackColor: '#22d3ee', attackGlow: '#cffafe', hazardColor: '#06b6d4',
    shieldThresholds: [0.72, 0.44, 0.18], minionMax: 5, patternStyle: 'frost',
    phase2TempoMult: 0.72,
    phase2Aura: { outer: 'rgba(34, 211, 238, 0.34)', inner: 'rgba(186, 230, 253, 0.26)', ring: 'rgba(103, 232, 249, 0.8)' },
    floorColors: ['#164e63', '#124356']
  },
  {
    stage: 5, id: 'star_dragon', name: '암흑 별빛 대황제', emoji: '🐉',
    subtitle: '5단계 · 성운 폭주 오라 · 8방향 광선 · 2연속 급습 & 낙뢰', ultimateName: '별빛 소멸 초신성',
    baseHp: 198000, stageTime: 130, radius: 60, speed: 84, baseDamage: 980, heavyDamage: 1960,
    bodyColor: '#581c87', strokeColor: '#facc15', eyeColor: '#fde047', attackColor: '#ec4899', attackGlow: '#fbcfe8', hazardColor: '#db2777',
    shieldThresholds: [0.76, 0.50, 0.22], minionMax: 6, patternStyle: 'dragon',
    phase2TempoMult: 0.68,
    phase2Aura: { outer: 'rgba(168, 85, 247, 0.36)', inner: 'rgba(250, 204, 21, 0.24)', ring: 'rgba(244, 114, 182, 0.82)' },
    floorColors: ['#1e1b4b', '#311042']
  }
];

const BOT_NAMES = [
  '하늘별', '민트초코', '구름요정', '햇살이', '무지개', '달빛소년', '별사탕',
  '파도왕', '도토리', '바람결', '코코아', '초록잎', '솔방울', '눈꽃송이', '새싹이', '번개돌이'
];

function getBossStageSpec(stageNum) {
  if (stageNum <= BOSS_STAGES.length) return { ...BOSS_STAGES[stageNum - 1] };
  const extra = stageNum - BOSS_STAGES.length;
  const base = BOSS_STAGES[(stageNum - 1) % BOSS_STAGES.length];
  return {
    ...base,
    stage: stageNum,
    name: `각성한 ${base.name} Lv.${stageNum}`,
    subtitle: `${stageNum}단계 · 전설의 무한 도전!`,
    baseHp: Math.round(188000 * Math.pow(1.28, extra)),
    stageTime: 130,
    speed: Math.min(96, base.speed + extra * 4),
    baseDamage: Math.round(base.baseDamage * (1 + extra * 0.12)),
    heavyDamage: Math.round(base.heavyDamage * (1 + extra * 0.12)),
    shieldThresholds: [0.76, 0.5, 0.24],
    minionMax: Math.min(8, 5 + Math.floor(extra / 2))
  };
}

class ClassroomRaidSim {
  constructor(quizStore, callbacks) {
    this.quizStore = quizStore;
    this.cb = callbacks; // { broadcast, sendToPlayer }

    this.state = 'lobby'; // lobby | boss_intro | playing | paused | global_quiz | stage_clear | ended
    this.settings = {
      gameMode: 'boss_raid', // 'boss_raid' (협동 레이드) | 'battle_royale' (16~30인 별빛 쇼다운)
      tempo: 'calm',
      difficulty: 'normal',
      quizEnabled: true,
      quizSubject: '전체',
      coopPassRate: 65, // 학급 협동 퀴즈 통과 기준 (%)
      teamPick: true, // 팀전 대기실에서 학생이 팀을 직접 바꿀 수 있는지
      introMode: 'manual' // manual (교사 직접 넘김) | auto10 (10초 자동) | auto6 (6초 자동)
    };

    this.bestRecord = { clearedStages: 0, reachedStage: 0 };
    this.players = new Map(); // id -> playerObj
    this.seatMemo = new Map(); // 나간 학생의 팀 (이름 -> 팀). 새로 고침해도 같은 팀으로 돌아온다
    this.nextId = 1;
    this.nextBotNum = 1;

    this.baseMap = this._parseMap();
    this.grid = [];
    this.boss = null;
    this.minions = [];
    this.projectiles = [];
    this._projPool = [];   // GC 없는 투사체 오브젝트 풀
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.zones = [];
    this.telegraphs = [];
    this.beamTelegraphs = [];
    this.pickups = [];
    this.pickupTimer = 9.0;
    this.crateHpMap = new Map();
    this.royaleTotal = 16;
    this.royaleAlive = 16;
    this.royaleGasDelay = 22.0;
    this.royaleTruce = 0; // 쇼다운 시작 직후 서로 공격할 수 없는 남은 시간
    this.startCountdown = 0; // 쇼다운 시작 전 카운트다운 남은 시간
    this.lastStartBeep = 99;
    this.endDelay = null; // 쓰러지는 모습을 보여 준 뒤 경기를 끝내기 위한 대기
    this.royaleGasWarned = false;
    this.royaleGasAnnounced = false;
    this.royaleTop3Announced = false;
    this.eventsQueue = []; // 경량 시각·사운드 트리거만 전송 (클라이언트 로컬 생성)
    this._tickHitByAttacker = new Map();
    this._tickBotBossSw = null;
    this.castDirty = new Set(); // 합계가 바뀐 필살기
    this.snapCount = 0;
    this.teamScore = { blue: 0, red: 0 };
    this.crowns = []; // 처치 대결에서 왕관을 쓴 사람들의 id
    this.teamCount = { team: null, left: 0, beep: 99 };
    this.teamGoal = TEAM_STAR_GOAL;
    this.starTimer = 0;

    this.time = 0;
    this.timeLeft = 105;
    this.bossStage = 1;
    this.clearedStages = 0;
    this.teamPowerBonus = 0;
    this.teamTimeBonus = 0;
    this.teamBuffTimer = 0;
    this.bossShieldBreaks = 0;
    this.bossUltimatesSuffered = 0;
    this.ultFlash = 0;
    this.stormInset = 0;
    this.bossDefeatTimer = 0;
    this.bossDefeatDuration = 2.60; // 0.15s 히트스톱 + 1.30s 슬로우모션 붕괴 + 1.15s K.O.!! 배너 펀치-인
    this.bossDefeatKoSec = 1.15;
    this.bossDefeatBoomTimer = 0;
    this.bossDefeatStep = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.banner = null;

    // 전원 동시 협동 퀴즈 상태 (대필살기 저지 / 스테이지 보너스)
    this.globalQuiz = null;
    // 스테이지 클리어 투표 상태
    this.stageVote = null;
    this.bossIntroTimer = 0;
    this.bossIntroManual = true;
    this.bossIntroInfo = null;
    this.result = null;
  }

  isBattleRoyale() {
    return this.settings && this.settings.gameMode === 'battle_royale';
  }

  // 두 팀으로 나누어 싸우는 모드인지 (별 모으기 / 처치 대결)
  isTeamMode() {
    return !!this.settings && (this.settings.gameMode === 'team_star' || this.settings.gameMode === 'team_kill');
  }

  // 학생끼리 겨루는 모드인지 (쇼다운 + 팀전)
  isPvp() {
    return this.isBattleRoyale() || this.isTeamMode();
  }

  // owner의 공격이 other에게 통하는지. 팀전에서는 같은 편을 맞히지 않는다
  _isFoe(owner, other) {
    if (!owner) return true;
    if (owner.id === other.id) return false;
    return !this.isTeamMode() || owner.team !== other.team;
  }

  _parseMap() {
    const layout = this.isBattleRoyale() ? SHOWDOWN_LAYOUT : (this.isTeamMode() ? TEAM_LAYOUT : LARGE_RAID_LAYOUT);
    const rows = layout.length;
    const cols = layout[0].length;
    this.mapCols = cols;
    this.mapRows = rows;
    this.worldWidth = cols * TILE_SIZE;
    this.worldHeight = rows * TILE_SIZE;
    const grid = [];
    const spawns = [];
    const teamSpawns = { blue: [], red: [] };
    let bossSpawn = { x: this.worldWidth / 2, y: this.worldHeight / 2 };
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const ch = layout[r][c];
        let t = TILE.FLOOR;
        if (ch === '#') t = TILE.WALL;
        else if (ch === 'B') t = TILE.BUSH;
        else if (ch === 'C') t = TILE.CRATE;
        else if (ch === '1' || ch === '2') {
          const sp = { x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE };
          spawns.push(sp);
          teamSpawns[ch === '1' ? 'blue' : 'red'].push(sp);
        }
        else if (ch === 'X') bossSpawn = { x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE };
        row.push(t);
      }
      grid.push(row);
    }
    return { rows, cols, grid, spawns, teamSpawns, bossSpawn };
  }

  _resetGrid() {
    this.grid = this.baseMap.grid.map((row) => [...row]);
  }

  getStaticMapInfo() {
    const cols = this.mapCols || MAP_COLS;
    const rows = this.mapRows || MAP_ROWS;
    return {
      mode: this.settings.gameMode || 'boss_raid',
      tileSize: TILE_SIZE,
      cols,
      rows,
      worldWidth: this.worldWidth || cols * TILE_SIZE,
      worldHeight: this.worldHeight || rows * TILE_SIZE,
      grid: this.baseMap.grid
    };
  }

  getRoster() {
    const list = [];
    for (const p of this.players.values()) {
      list.push({
        id: p.id,
        name: p.name,
        charId: p.char.id,
        emoji: p.char.emoji,
        color: p.char.color,
        isBot: p.isBot,
        seat: p.seat,
        seatLock: p.seatLock,
        trapped: p.trapped,
        studyBubble: p.studyBubble
      });
    }
    return list;
  }

  getLobbyPayload() {
    return {
      type: 'lobby_state',
      state: this.state,
      settings: this.settings,
      bestRecord: this.bestRecord,
      firstBossHp: this._raidBossHp(getBossStageSpec(1)), // 교사 대기실 안내에 쓴다
      roster: this.getRoster(),
      subjects: this.quizStore.getSubjects(),
      quizCount: this.quizStore.getAll().length
    };
  }

  broadcastLobby() {
    this.cb.broadcast(this.getLobbyPayload());
  }

  // 학생 입장 (경기 중 지각 입장도 자연스럽게 허용!)
  addPlayer(clientId, name, charId, isBot = false) {
    const char = CHARACTERS[charId] || CHARACTERS.spark;
    const idx = this.players.size;
    const sp = this.baseMap.spawns[idx % this.baseMap.spawns.length];
    const cleanName = String(name || '학생').trim().slice(0, 12) || `학생${idx + 1}`;

    const player = {
      id: clientId,
      name: cleanName,
      char,
      isBot,
      x: sp.x + (Math.random() - 0.5) * 24,
      y: sp.y + (Math.random() - 0.5) * 24,
      aimAngle: 0,
      radius: char.radius,
      hp: char.maxHp,
      maxHp: char.maxHp,
      ammo: 3,
      superCharge: 0,
      powerStars: 0,
      eliminated: false,
      team: '',
      seat: '', // 대기실에서 정해 둔 팀 (blue | red)
      seatLock: false, // 선생님이 정해 준 팀이라 학생이 바꿀 수 없다
      gems: 0,
      respawnTimer: 0,
      placement: 0,
      isTempBot: false,
      trapped: false,
      rescueProgress: 0,
      studyBubble: false,
      studyBubbleTimer: 0,
      activePersonalQuiz: null,
      quizCooldown: 4.0,
      shieldTimer: 2.5,
      buffTimer: 0,
      speedBuffTimer: 0,
      furyBuffTimer: 0,
      blitzTimer: 0, // 별빛 난사 남은 시간
      magnetTimer: 0,
      slowTimer: 0,
      outOfCombatTimer: 0,
      bossContactCd: 0,
      hitFlash: 0,
      animState: 0,
      attackAnimTimer: 0,
      superAnimTimer: 0,
      fireCooldown: 0,
      pendingShots: [],
      leap: null,
      dash: null,
      knockback: null,
      wasRegening: false,
      inBush: false,
      revealTimer: 0,
      stormTick: 0,
      z: 0,
      input: { mx: 0, my: 0, aimAngle: 0, aimDist: 280, fire: false, superReq: false, autoAim: false, autoFire: false },
      ai: { fireWait: 0.6 + Math.random() * 0.5, strafeDir: Math.random() < 0.5 ? -1 : 1, strafeTimer: 1.5, dodgeDelay: 0.45 + Math.random() * 0.5, alertness: Math.random() },
      stats: { damageDealt: 0, healingDone: 0, rescues: 0, quizzesSolved: 0, distanceMoved: 0, kills: 0, starsCollected: 0 }
    };

    this._seatNewcomer(player);
    this.players.set(clientId, player);
    if (this.isTeamMode() && !isBot && (this.state === 'playing' || this.state === 'paused')) this._joinTeamMidMatch(player);
    this.broadcastLobby();
    return player;
  }

  updatePlayerSelection(clientId, name, charId) {
    const p = this.players.get(clientId);
    if (!p) return;
    if (name) p.name = String(name).trim().slice(0, 12) || p.name;
    if (charId && CHARACTERS[charId] && this.state === 'lobby') {
      p.char = CHARACTERS[charId];
      p.radius = p.char.radius;
      p.maxHp = p.char.maxHp;
      p.hp = p.char.maxHp;
    }
    this.broadcastLobby();
  }

  removePlayer(clientId) {
    if (!this.players.has(clientId)) return;
    const gone = this.players.get(clientId);
    this.players.delete(clientId);
    this.robots = this.robots.filter((rb) => rb.owner !== gone);
    if (!gone.isBot) {
      if (this.seatMemo.size >= 100) this.seatMemo.delete(this.seatMemo.keys().next().value);
      this.seatMemo.set(gone.name, { seat: gone.seat, lock: gone.seatLock });
    }
    if (this.isTeamMode() && gone.team && (this.state === 'playing' || this.state === 'paused')) this._fillTeamGap(gone);
    this.broadcastLobby();
    if ((this.state === 'playing' || this.state === 'boss_intro') && this.players.size === 0) {
      this.state = 'lobby';
      this.bossIntroTimer = 0;
      this.bossIntroInfo = null;
      this.broadcastLobby();
    }
  }

  // ===== 팀전 대기실: 팀 자리 정하기 =====
  // 한 팀의 인원. 학생 수를 먼저 보고, 같으면 봇까지 센다
  _seatCount(seat, studentsOnly = true) {
    let n = 0;
    for (const p of this.players.values()) if (p.seat === seat && !(studentsOnly && p.isBot)) n += 1;
    return n;
  }

  // 새로 들어온 사람은 인원이 적은 팀에 앉힌다. 나갔다 온 학생은 앉아 있던 팀으로 돌아간다
  _seatNewcomer(p) {
    const memo = p.isBot ? null : this.seatMemo.get(p.name);
    if (memo) {
      this.seatMemo.delete(p.name);
      const other = memo.seat === 'blue' ? 'red' : 'blue';
      if (memo.lock || this._seatCount(memo.seat) <= this._seatCount(other) + 1) {
        p.seat = memo.seat;
        p.seatLock = memo.lock;
        return;
      }
    }
    const gap = (p.isBot ? 0 : this._seatCount('blue') - this._seatCount('red'))
      || this._seatCount('blue', false) - this._seatCount('red', false);
    p.seat = gap < 0 ? 'blue' : (gap > 0 ? 'red' : (Math.random() < 0.5 ? 'blue' : 'red'));
  }

  // 학생이 직접 팀을 바꾼다. 상대 팀 학생이 이미 더 많으면 바꿀 수 없다
  pickSeat(clientId, seat) {
    const p = this.players.get(clientId);
    if (!p || p.isBot || this.state !== 'lobby' || !this.isTeamMode()) return;
    if (seat !== 'blue' && seat !== 'red') return;
    if (p.seat === seat || p.seatLock || !this.settings.teamPick) return;
    if (this._seatCount(seat) > this._seatCount(p.seat)) return;
    p.seat = seat;
    this.broadcastLobby();
  }

  // 선생님이 팀을 정해 준다. 인원 제한이 없고, 풀어 주기 전까지 학생이 바꿀 수 없다
  setSeat(targetId, seat) {
    const p = this.players.get(targetId);
    if (!p || this.state !== 'lobby' || (seat !== 'blue' && seat !== 'red')) return;
    p.seat = seat;
    p.seatLock = true;
    this.broadcastLobby();
  }

  unlockSeat(targetId) {
    const p = this.players.get(targetId);
    if (!p) return;
    p.seatLock = false;
    this.broadcastLobby();
  }

  // 고정된 사람은 그대로 두고 나머지를 섞어 두 팀 인원을 맞춘다 (학생부터, 그다음 봇)
  shuffleSeats() {
    if (this.state !== 'lobby') return;
    this.seatMemo.forEach((m, name) => { if (!m.lock) this.seatMemo.delete(name); });
    const loose = [...this.players.values()].filter((p) => !p.seatLock);
    loose.forEach((p) => { p.seat = ''; });
    loose
      .map((p) => ({ p, k: (p.isBot ? 1 : 0) + Math.random() * 0.9 }))
      .sort((a, b) => a.k - b.k)
      .forEach(({ p }) => this._seatNewcomer(p));
    this.broadcastLobby();
  }

  addTestBots(count = 5) {
    const charIds = Object.keys(CHARACTERS);
    const maxTotal = 30;
    for (let i = 0; i < count; i++) {
      if (this.players.size >= maxTotal) break;
      const botId = `bot_${this.nextBotNum++}`;
      const bName = BOT_NAMES[(this.nextBotNum - 2) % BOT_NAMES.length] + '(봇)';
      const cid = charIds[(this.players.size) % charIds.length];
      this.addPlayer(botId, bName, cid, true);
    }
  }

  clearTestBots() {
    for (const [id, p] of this.players.entries()) {
      if (p.isBot) this.players.delete(id);
    }
    this.broadcastLobby();
  }

  updateSettings(patch) {
    let modeChanged = false;
    if (patch.gameMode && ['boss_raid', 'battle_royale', 'team_star', 'team_kill'].includes(patch.gameMode) && this.state === 'lobby') {
      if (this.settings.gameMode !== patch.gameMode) {
        this.settings.gameMode = patch.gameMode;
        modeChanged = true;
      }
    }
    if (patch.tempo && TEMPOS[patch.tempo]) this.settings.tempo = patch.tempo;
    if (patch.difficulty && DIFFICULTIES[patch.difficulty]) this.settings.difficulty = patch.difficulty;
    if (typeof patch.teamPick === 'boolean') this.settings.teamPick = patch.teamPick;
    if (typeof patch.quizEnabled === 'boolean') this.settings.quizEnabled = patch.quizEnabled;
    if (typeof patch.quizSubject === 'string') this.settings.quizSubject = patch.quizSubject;
    if (patch.coopPassRate !== undefined) {
      this.settings.coopPassRate = Math.max(30, Math.min(100, Number(patch.coopPassRate) || 65));
    }
    if (patch.introMode && ['manual', 'auto10', 'auto6'].includes(patch.introMode)) {
      this.settings.introMode = patch.introMode;
    }
    if (modeChanged) {
      this.baseMap = this._parseMap();
      this.cb.broadcast({ type: 'map_info', map: this.getStaticMapInfo() });
    }
    this.broadcastLobby();
  }

  setPlayerInput(clientId, data) {
    const p = this.players.get(clientId);
    if (!p || p.isBot) return;
    const mx = Math.max(-1, Math.min(1, Number(data.mx) || 0));
    const my = Math.max(-1, Math.min(1, Number(data.my) || 0));
    // 학생 화면의 시계(ct)로 방향이 바뀐 때를 기억해 둔다. 스냅샷의 ak는 "학생 시계로 언제까지 반영한 위치인지"이다.
    const ct = Number(data.ct) || 0;
    if (ct > 0) {
      const turned = Math.abs(mx - p.input.mx) + Math.abs(my - p.input.my) > 0.2;
      if (turned || !p.inCt || Math.abs(ct - (p.inCt + p.inAge * 1000)) > 120) { p.inCt = ct; p.inAge = 0; }
    }
    p.input.mx = mx;
    p.input.my = my;
    if (typeof data.aimDeg === 'number' && !Number.isNaN(data.aimDeg)) p.input.aimAngle = data.aimDeg * (Math.PI / 180);
    else if (typeof data.aimAngle === 'number' && !Number.isNaN(data.aimAngle)) p.input.aimAngle = data.aimAngle;
    if (typeof data.aimDist === 'number' && !Number.isNaN(data.aimDist)) p.input.aimDist = data.aimDist;
    p.input.fire = !!data.fire;
    p.input.autoAim = !!data.autoAim;
    p.input.autoFire = !!data.autoFire;
    if (data.superReq) p.input.superReq = true;
  }

  // ===== 경기 시작 & 스테이지 생성 =====
  _cleanupTempBots() {
    for (const [id, p] of this.players.entries()) {
      if (p.isTempBot) this.players.delete(id);
    }
  }

  startMatch() {
    this._cleanupTempBots();
    this.baseMap = this._parseMap();
    this.cb.broadcast({ type: 'map_info', map: this.getStaticMapInfo() });

    if (this.isBattleRoyale()) {
      // 16인 미만 접속 시 빈 자리를 스마트 AI 봇으로 자동 보충 (최대 30명 실접속 그대로 지원!)
      const charIds = Object.keys(CHARACTERS);
      while (this.players.size < 16) {
        const botId = `bot_${this.nextBotNum++}`;
        const bName = BOT_NAMES[(this.nextBotNum - 2) % BOT_NAMES.length] + '(봇)';
        const cid = charIds[this.players.size % charIds.length];
        const bp = this.addPlayer(botId, bName, cid, true);
        bp.isTempBot = true;
      }
    } else if (this.isTeamMode()) {
      // 대기실에서 정한 팀 그대로 시작한다. 두 팀이 똑같이 5명 이상이 되도록 적은 쪽에 봇을 더한다
      for (;;) {
        const blue = this._seatCount('blue', false);
        const red = this._seatCount('red', false);
        if (blue === red && blue + red >= TEAM_MIN_PLAYERS) break;
        this._addTempBot();
      }
    } else if (this.players.size === 0) {
      this.addTestBots(6);
    }

    this.time = 0;
    this.bossStage = 1;
    this.clearedStages = 0;
    this.teamPowerBonus = 0;
    this.teamTimeBonus = 0;
    this.teamBuffTimer = 0;
    this.bossShieldBreaks = 0;
    this.bossUltimatesSuffered = 0;
    this.ultFlash = 0;
    this.stormInset = 0;
    this.globalQuiz = null;
    this.stageVote = null;
    this.result = null;
    this.startCountdown = 0;
    this.endDelay = null;
    this.fever = null;
    this.blitzNews = null;

    for (const p of this.players.values()) {
      p.maxHp = p.char.maxHp;
      p.hp = p.char.maxHp;
      p.ammo = 3;
      p.superCharge = 0;
      p.powerStars = 0;
      p.eliminated = false;
      p.blitzTimer = 0;
      p.team = '';
      p.gems = 0;
      p.respawnTimer = 0;
      p.placement = 0;
      p.trapped = false;
      p.studyBubble = false;
      p.inBush = false;
      p.revealTimer = 0;
      p.activePersonalQuiz = null;
      p.stats = { damageDealt: 0, healingDone: 0, rescues: 0, quizzesSolved: 0, distanceMoved: 0, kills: 0, starsCollected: 0 };
    }

    this.cb.broadcast({ type: 'match_started', gameMode: this.settings.gameMode, stage: 1 });
    if (this.isBattleRoyale()) {
      this._startBattleRoyale();
    } else if (this.isTeamMode()) {
      this._startTeamMatch();
    } else {
      this.spawnBossStage(1);
    }
    this.broadcastLobby();
  }

  _addTempBot() {
    const charIds = Object.keys(CHARACTERS);
    const botId = `bot_${this.nextBotNum++}`;
    const bName = BOT_NAMES[(this.nextBotNum - 2) % BOT_NAMES.length] + '(봇)';
    const bp = this.addPlayer(botId, bName, charIds[this.players.size % charIds.length], true);
    bp.isTempBot = true;
    return bp;
  }

  // ===== 팀전 (별 모으기 / 처치 대결) =====
  _startTeamMatch() {
    this._clearArena();
    this.fever = null;
    const spot = { blue: 0, red: 0 };
    for (const p of this.players.values()) {
      p.team = p.seat;
      this._placeAtBase(p, spot[p.team]++);
      p.quizCooldown = 4.0;
    }
    this.teamScore = { blue: 0, red: 0 };
    this.teamCount = { team: null, left: 0, beep: 99 };
    this.crowns = [];
    this.finalRush = false;
    this.leadTeam = null;
    this.maxBehind = { blue: 0, red: 0 };
    for (const p of this.players.values()) p.streak = 0;
    this.starTimer = 1.0;
    this.fever = { wait: FEVER.at, team: null, left: 0 };
    this.teamGoal = this.settings.gameMode === 'team_star'
      ? Math.max(TEAM_STAR_GOAL, Math.min(15, Math.round((this.players.size / 2) * 1.2)))
      : Math.max(10, Math.round(Math.ceil(this.players.size / 2) * TEAM_KILLS_PER_MEMBER));
    this.royaleTruce = 0;
    this.startCountdown = ROYALE_COUNTDOWN_SEC;
    this.lastStartBeep = 99;
    this.banner = null;
    this.pickupTimer = 8.0;
    this.timeLeft = TEAM_MATCH_TIME[this.settings.gameMode];
    this.state = 'playing';
  }

  // 우리 팀 진영에 세운다. seat가 없으면 아무 자리나 고른다
  _placeAtBase(p, seat = -1) {
    const list = this.baseMap.teamSpawns[p.team];
    const sp = list[(seat >= 0 ? seat : Math.floor(Math.random() * list.length)) % list.length];
    p.x = sp.x + (Math.random() - 0.5) * 20;
    p.y = sp.y + (Math.random() - 0.5) * 20;
    p.homeX = sp.x;
    p.homeY = sp.y;
    p.z = 0;
    p.aimAngle = p.team === 'blue' ? 0 : Math.PI;
    p.maxHp = p.char.maxHp;
    p.hp = p.maxHp;
    p.ammo = 3;
    p.eliminated = false;
    p.trapped = false;
    p.respawnTimer = 0;
    p.inBush = false;
    p.revealTimer = 0;
    p.speedBuffTimer = 0;
    p.furyBuffTimer = 0;
    p.blitzTimer = this.fever && this.fever.team === p.team ? this.fever.left : 0; // 피버 중에 다시 나오면 남은 시간만큼
    p.buffTimer = 0;
    p.magnetTimer = 0;
    p.slowTimer = 0;
    p.outOfCombatTimer = 0;
    p.pendingShots = [];
    p.leap = null;
    p.dash = null;
    p.knockback = null;
    p.moveVx = 0;
    p.moveVy = 0;
    p.ai.vx = 0;
    p.ai.vy = 0;
    p.ai.lane = (Math.random() - 0.5) * 560;
    p.shieldTimer = TEAM_SPAWN_SHIELD_SEC;
  }

  // 경기 중에 들어온 학생: 앉은 팀(적은 팀이거나 나가기 전의 팀)에 넣고, 채움 봇이 있으면 자리를 바꾼다
  _joinTeamMidMatch(p) {
    const all = [...this.players.values()].filter((a) => a !== p);
    p.team = p.seat;
    const bot = all.find((a) => a.isTempBot && a.team === p.team);
    if (bot) {
      this._dropStars(bot);
      this.players.delete(bot.id);
    }
    this._placeAtBase(p);
    this._evenTeams();
  }

  // 두 팀 인원이 다르면 적은 팀에 봇을 넣어 맞춘다
  _evenTeams() {
    const count = (t) => [...this.players.values()].filter((a) => a.team === t).length;
    for (let gap = count('blue') - count('red'); gap !== 0; gap += gap > 0 ? -1 : 1) {
      const bot = this._addTempBot();
      bot.team = gap > 0 ? 'red' : 'blue';
      bot.seat = bot.team;
      this._placeAtBase(bot);
    }
  }

  // 경기 중에 나간 학생: 들고 있던 별을 떨어뜨리고 봇이 대신 들어온다
  _fillTeamGap(gone) {
    this._dropStars(gone);
    if ([...this.players.values()].some((a) => !a.isBot)) this._evenTeams();
  }

  _dropStars(p) {
    const n = p.gems || 0;
    p.gems = 0;
    const spin = Math.random() * Math.PI * 2; // 어느 한쪽 팀으로만 별이 튀지 않게 한다
    for (let i = 0; i < n; i++) {
      const a = spin + (Math.PI * 2 * i) / n + Math.random() * 0.5;
      const d = 34 + Math.random() * 40;
      const safe = this._findSafeLanding(p.x, p.y, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 16);
      this._spawnStar(safe.x, safe.y);
    }
  }

  _spawnStar(x, y) {
    this.pickups.push({ id: `pk_${this.nextId++}`, x: Math.round(x), y: Math.round(y), kind: 'star', life: 9999 });
  }

  // 가운데 별샘에서 별이 나오는 간격(초). 사람이 많으면 더 자주 나온다
  _starInterval() {
    return Math.max(4.6, Math.min(6.5, 80 / Math.max(1, this.players.size)));
  }

  // 별 모으기에서는 지금 들고 있는 별, 처치 대결에서는 모은 점수
  _getTeamScores() {
    if (this.settings.gameMode !== 'team_star') return this.teamScore;
    const out = { blue: 0, red: 0 };
    for (const p of this.players.values()) if (p.team) out[p.team] += p.gems || 0;
    return out;
  }

  _tickTeam(dt) {
    const before = this.timeLeft;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (!this.endDelay) {
      if (before > 30 && this.timeLeft <= 30) this.showBanner('⏰ 30초 남았어요! 마지막까지 힘내요!', '#fde047', 2.4);
      if (this.timeLeft <= 0) {
        this._endTeamMatch(this._teamLeader(), 'time');
        return;
      }
      if (this.settings.gameMode === 'team_star') this._updateStarRush(dt);
      else this._updateKillRush();
    }

    for (const p of this.players.values()) {
      if (p.eliminated) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0 && !this.endDelay) {
          this._placeAtBase(p);
          this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 84, c: TEAM_COLORS[p.team], rs: p.id });
        }
        continue;
      }
      this._updatePlayer(p, dt);
    }
    this._updateProjectiles(dt);
    this._updateLobbed(dt);
    this._updateRobots(dt);
    this._updateZones(dt);
    this._updateFever(dt);
    this._updatePickups(dt);
  }

  // 지금 앞선 팀. 점수가 같으면 처치 수로 정하고, 그것도 같으면 무승부
  _teamLeader() {
    const s = this._getTeamScores();
    if (s.blue !== s.red) return s.blue > s.red ? 'blue' : 'red';
    const k = this.teamScore;
    if (k.blue !== k.red) return k.blue > k.red ? 'blue' : 'red';
    return 'draw';
  }

  // 처치 대결: 막판을 시작하고, 앞선 팀에서 누가 왕관을 쓰는지 정한다
  _updateKillRush() {
    const s = this.teamScore;
    if (!this.finalRush && (this.timeLeft <= KILL_FINAL_SEC || Math.max(s.blue, s.red) >= this.teamGoal)) {
      this.finalRush = true;
      this.timeLeft = Math.min(this.timeLeft, KILL_FINAL_SEC);
      this.showBanner(`🔥 막판 ${Math.ceil(this.timeLeft)}초! 이제 한 번에 ${KILL_FINAL_POINTS}점!`, '#fb923c', 2.8);
      this.pushSfx('match_start');
    }
    // 왕관은 쓰러지거나 우리 팀이 앞서지 못하게 될 때까지 쓴다
    const lead = s.blue === s.red ? null : (s.blue > s.red ? 'blue' : 'red');
    this.crowns = this.crowns.filter((id) => {
      const p = this.players.get(id);
      return p && !p.eliminated && p.team === lead;
    });
    const want = lead ? Math.max(1, Math.round(this.players.size / CROWN_PER)) : 0;
    while (this.crowns.length < want) {
      let king = null;
      for (const p of this.players.values()) {
        if (p.team !== lead || p.eliminated || !(p.streak >= CROWN_MIN_STREAK) || this.crowns.includes(p.id)) continue;
        if (!king || p.streak > king.streak || (p.streak === king.streak && p.stats.kills > king.stats.kills)) king = p;
      }
      if (!king) break;
      this.crowns.push(king.id);
      this.pushFloater(king.x, king.y - king.radius - 46, '👑 왕관!', '#fde047', true);
    }
  }

  // 왕관을 쓴 상대를 쓰러뜨리면 더 얻는 점수. 점수 차가 클수록 커져서 뒤진 팀에 역전 기회가 된다
  _crownBounty() {
    const gap = Math.abs(this.teamScore.blue - this.teamScore.red);
    return Math.min(CROWN_BOUNTY_MAX, CROWN_BOUNTY + Math.floor(gap / CROWN_BOUNTY_GAP));
  }

  // 처치 대결 점수를 올리고, 앞선 팀이 바뀌면 모두에게 알린다
  _scoreKill(target, attacker, crowned) {
    const points = (this.finalRush ? KILL_FINAL_POINTS : 1) + (crowned ? this._crownBounty() : 0);
    const s = this.teamScore;
    s[attacker.team] += points;
    this.pushFloater(target.x, target.y - target.radius - 24, `+${points}점`, crowned ? '#fde047' : TEAM_COLORS[attacker.team], crowned);
    if (crowned) {
      attacker.stats.crowns = (attacker.stats.crowns || 0) + 1;
      this.showBanner(`👑 ${attacker.name}, 왕관을 잡았어요! ${TEAM_NAMES[attacker.team]} +${points}점!`, '#fde047', 2.4);
    }
    this.maxBehind.blue = Math.max(this.maxBehind.blue, s.red - s.blue);
    this.maxBehind.red = Math.max(this.maxBehind.red, s.blue - s.red);
    if (s.blue === s.red) return;
    const lead = s.blue > s.red ? 'blue' : 'red';
    if (this.leadTeam && this.leadTeam !== lead && Math.max(s.blue, s.red) >= this.teamGoal * 0.4) {
      this.showBanner(`🔥 역전! ${TEAM_NAMES[lead]}이 앞서요!${crowned ? ` 👑 +${points}점` : ''}`, TEAM_COLORS[lead], 2.4);
      this.pushSfx('kill_chime');
    }
    this.leadTeam = lead;
  }

  _updateStarRush(dt) {
    this.starTimer -= dt;
    if (this.starTimer <= 0) {
      this.starTimer = this._starInterval();
      if (this.pickups.filter((pk) => pk.kind === 'star').length < 12) {
        const a = Math.random() * Math.PI * 2;
        const d = 40 + Math.random() * 50;
        const cx = this.worldWidth / 2;
        const cy = this.worldHeight / 2;
        this._spawnStar(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
        this.eventsQueue.push({ k: 'sw', x: Math.round(cx), y: Math.round(cy), r: 72, c: '#fde047' });
      }
    }

    const s = this._getTeamScores();
    const lead = s.blue >= this.teamGoal && s.blue > s.red
      ? 'blue'
      : (s.red >= this.teamGoal && s.red > s.blue ? 'red' : null);
    const tc = this.teamCount;
    if (!lead) {
      if (tc.team) this.showBanner(`✨ ${TEAM_NAMES[tc.team]}의 카운트다운이 멈췄어요!`, '#fde047', 1.8);
      tc.team = null;
      return;
    }
    if (tc.team !== lead) {
      tc.team = lead;
      tc.left = TEAM_STAR_HOLD_SEC;
      tc.beep = TEAM_STAR_HOLD_SEC + 1;
      this.showBanner(`⭐ ${TEAM_NAMES[lead]} 별 ${this.teamGoal}개! ${TEAM_STAR_HOLD_SEC}초를 지키면 승리!`, TEAM_COLORS[lead], 2.6);
      return;
    }
    tc.left = Math.max(0, tc.left - dt);
    const sec = Math.ceil(tc.left);
    if (sec < tc.beep && sec > 0) {
      tc.beep = sec;
      if (sec <= 5) this.pushSfx('start_count');
    }
    if (tc.left <= 0) {
      this.showBanner(`🏆 ${TEAM_NAMES[lead]}이 별을 지켜 냈어요!`, TEAM_COLORS[lead], 2.4);
      this._queueEnd(1.4, () => this._endTeamMatch(lead, 'goal'));
    }
  }

  // 팀전에서 쓰러졌을 때: 탈락하지 않고 잠시 뒤 우리 진영에서 다시 나온다
  _teamKnockOut(target, attacker) {
    target.eliminated = true;
    target.blitzTimer = 0;
    target.respawnTimer = TEAM_RESPAWN_SEC;
    target.pendingShots = [];
    target.leap = null;
    target.dash = null;
    target.knockback = null;
    this._pushFall(target, attacker);
    this._dropStars(target);
    this.pushSfx('knockout', target.id);
    this.eventsQueue.push({ k: 'sw', x: Math.round(target.x), y: Math.round(target.y), r: 78, c: TEAM_COLORS[target.team] });
    const crowned = this.crowns.includes(target.id);
    if (crowned) this.crowns = this.crowns.filter((id) => id !== target.id);
    target.streak = 0;
    if (!attacker || !attacker.stats || attacker.team === target.team) return;
    attacker.stats.kills = (attacker.stats.kills || 0) + 1;
    attacker.streak = (attacker.streak || 0) + 1;
    if (!attacker.isBot) this.pushSfx('kill_chime', attacker.id);
    if (this.settings.gameMode === 'team_kill') this._scoreKill(target, attacker, crowned);
    else this.teamScore[attacker.team] += 1;
  }

  // 팀전 봇이 갈 곳
  _teamBotGoal(bot) {
    const starMode = this.settings.gameMode === 'team_star';
    const cx = this.worldWidth / 2;
    const cy = this.worldHeight / 2;
    const side = bot.team === 'blue' ? -1 : 1;
    let foe = null;
    let foeD = Infinity;
    let foeScore = Infinity;
    let carrier = null;
    for (const a of this.players.values()) {
      if (!this._isFoe(bot, a) || a.eliminated || a.studyBubble) continue;
      if (starMode && a.gems > (carrier ? carrier.gems : 0)) carrier = a;
      if (!this._isVisibleToPlayer(a, bot)) continue;
      const d = Math.hypot(a.x - bot.x, a.y - bot.y);
      const score = d - (a.id === bot.ai.rivalId ? 45 : 0) - (this.crowns.includes(a.id) ? 60 : 0);
      if (score < foeScore) { foeScore = score; foeD = d; foe = a; }
    }
    bot.ai.rivalId = foe ? foe.id : null;

    // 별을 많이 들었거나 많이 다쳤으면 우리 진영 쪽으로 물러난다
    const holding = starMode && (bot.gems >= 4 || (this.teamCount.team === bot.team && bot.gems > 0));
    if (holding || (bot.hp / bot.maxHp < 0.32 && foe && foeD < 340)) {
      return { x: bot.homeX - side * 70, y: bot.homeY + bot.ai.strafeDir * 60 };
    }
    const fever = this._feverGoal(bot);
    if (fever) return fever;
    if (starMode) {
      let star = null;
      let starD = 430;
      for (const pk of this.pickups) {
        if (pk.kind !== 'star') continue;
        const d = Math.hypot(pk.x - bot.x, pk.y - bot.y);
        if (d < starD) { starD = d; star = pk; }
      }
      if (star && (!foe || foeD > 150 || starD < 120)) return star;
      if (carrier && this.teamCount.team && this.teamCount.team !== bot.team) return carrier;
    }
    const engageD = bot.ai.engaged ? 360 : 305;
    bot.ai.engaged = !!foe && foeD <= engageD;
    if (bot.ai.engaged) return this._orbitGoal(bot, foe.x, foe.y, Math.max(150, bot.char.attackRange * 0.72) + 45);
    return { x: cx + side * (starMode ? 110 : 40), y: cy + (bot.ai.lane || 0) * (starMode ? 0.6 : 1) };
  }

  _endTeamMatch(winner, why) {
    const scores = { ...this._getTeamScores() };
    const starMode = this.settings.gameMode === 'team_star';
    this.state = 'ended';
    this.globalQuiz = null;
    this.stageVote = null;
    this.endDelay = null;
    const list = [...this.players.values()];
    const badges = [];
    const badge = (icon, title, fn, detail, min = 1) => {
      let best = null;
      let val = 0;
      for (const a of list) { const v = fn(a); if (v > val) { val = v; best = a; } }
      if (best && val >= min) badges.push({ icon, title, winner: best.name, charEmoji: best.char.emoji, detail: `${TEAM_NAMES[best.team]} · ${detail(val)}` });
    };
    if (starMode) badge('⭐', '별 수집왕', (a) => a.stats.starsCollected || 0, (v) => `별 ${v}개를 모았어요!`);
    badge('👑', '왕관 사냥꾼', (a) => a.stats.crowns || 0, (v) => `왕관 ${v}번 획득!`);
    badge('💥', '최고의 승부사', (a) => a.stats.kills || 0, (v) => `${v}번 처치!`);
    badge('🎯', '최고의 명사수', (a) => a.stats.damageDealt, (v) => `총 피해량 ${Math.round(v).toLocaleString()}`);
    badge('🌸', '힐링 천사', (a) => a.stats.healingDone, (v) => `팀 회복 +${Math.round(v).toLocaleString()}`, 300);
    badge('📚', '퀴즈 박사', (a) => a.stats.quizzesSolved, (v) => `퀴즈 ${v}문제 정답!`);

    const how = why === 'time' ? '⏰ 시간 종료! ' : '';
    const unit = starMode ? '별' : '점수';
    this.result = {
      victory: true,
      gameMode: this.settings.gameMode,
      winner,
      scores,
      goal: this.teamGoal,
      comeback: !starMode && winner !== 'draw' && this.maxBehind[winner] >= this.teamGoal * 0.3, // 크게 뒤지다 이긴 역전승
      members: Object.fromEntries(list.map((p) => [p.id, p.team])),
      subtitle: winner === 'draw'
        ? `${how}두 팀이 끝까지 똑같이 잘 싸웠어요!`
        : `${how}${TEAM_NAMES[winner]} 승리! (${unit} 파랑 ${scores.blue} : ${scores.red} 빨강)`,
      playerCount: list.length,
      clearedStages: 0,
      reachedStage: 1,
      bossName: '',
      bossShieldBreaks: 0,
      bestRecord: this.bestRecord,
      badges
    };
    this.result.stats = this._contribution(true);
    this.cb.broadcast({ type: 'match_ended', result: this.result });
    this.broadcastLobby();
  }

  // 학생끼리 겨루는 모드의 경기장 초기화
  _clearArena() {
    this._resetGrid();
    this.boss = null;
    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.zones = [];
    this.telegraphs = [];
    this.beamTelegraphs = [];
    this.pickups = [];
    this.crateHpMap = new Map();
    const rows = this.mapRows || MAP_ROWS;
    const cols = this.mapCols || MAP_COLS;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (this.grid[r][c] === TILE.CRATE) {
          this.crateHpMap.set(`${c},${r}`, { hp: 2800, maxHp: 2800 });
        }
      }
    }
    this.stormInset = 0;
    this.bossDefeatTimer = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
  }

  _startBattleRoyale() {
    this._clearArena();
    const spawns = [...this.baseMap.spawns].sort(() => Math.random() - 0.5);
    let idx = 0;
    for (const p of this.players.values()) {
      const sp = spawns[idx % spawns.length] || { x: this.worldWidth / 2, y: this.worldHeight / 2 };
      idx++;
      p.x = sp.x + (Math.random() - 0.5) * 20;
      p.y = sp.y + (Math.random() - 0.5) * 20;
      p.trapped = false;
      p.eliminated = false;
      p.inBush = false;
      p.revealTimer = 0;
      p.placement = 0;
      p.powerStars = 0;
      p.speedBuffTimer = 0;
      p.furyBuffTimer = 0;
      p.blitzTimer = 0;
      p.magnetTimer = 0;
      p.quizCooldown = 4.0;
      p.shieldTimer = ROYALE_TRUCE_SEC;
      p.pendingShots = [];
      p.leap = null;
      p.dash = null;
      p.knockback = null;
      p.z = 0;
      p.maxHp = p.char.maxHp;
      p.hp = p.char.maxHp;
    }

    this.royaleTotal = this.players.size;
    this.royaleAlive = this.players.size;
    this.royaleGasDelay = 22.0;
    this.royaleTruce = ROYALE_TRUCE_SEC;
    this.startCountdown = ROYALE_COUNTDOWN_SEC;
    this.lastStartBeep = 99;
    this.banner = null;
    this.royaleGasWarned = false;
    this.royaleGasAnnounced = false;
    this.royaleTop3Announced = false;
    this.fever = { wait: FEVER.atRoyale, team: null, left: 0 };
    this.pickupTimer = 4.0;
    this.stormInset = 0;
    this.timeLeft = 300;
    this.bossDefeatTimer = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.state = 'playing';
  }

  // 1~30명 인원수 자동 보스 체력 스케일링 (16~30명 집중 사격에서도 40~65초 쫀득한 협동전 유지!)
  _raidBossHp(spec) {
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    return Math.round(spec.baseHp * (0.45 + Math.max(1, this.players.size) * 0.31) * diff.bossHpMult);
  }

  spawnBossStage(stageNum) {
    this._resetGrid();
    const spec = getBossStageSpec(stageNum);
    this.bossStage = stageNum;

    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.zones = [];
    this.telegraphs = [];
    this.beamTelegraphs = [];
    this.pickups = [];
    this.pickupTimer = 9.0;
    this.bossDefeatTimer = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.globalQuiz = null;
    this.stageVote = null;

    const scaledHp = this._raidBossHp(spec);

    this.timeLeft = spec.stageTime + this.teamTimeBonus;
    this.teamTimeBonus = 0;

    let idx = 0;
    for (const p of this.players.values()) {
      const sp = this.baseMap.spawns[idx % this.baseMap.spawns.length];
      idx++;
      p.x = sp.x + (Math.random() - 0.5) * 26;
      p.y = sp.y + (Math.random() - 0.5) * 26;
      p.trapped = false;
      p.rescueProgress = 0;
      p.studyBubble = false;
      p.studyBubbleTimer = 0;
      p.activePersonalQuiz = null;
      p.quizCooldown = 4.5;
      p.shieldTimer = 2.6;
      p.pendingShots = [];
      p.leap = null;
      p.dash = null;
      p.z = 0;
      p.hp = Math.max(p.hp, Math.round(p.maxHp * 0.65));
    }

    this.boss = {
      id: 'boss',
      spec,
      name: spec.name,
      x: this.baseMap.bossSpawn.x,
      y: this.baseMap.bossSpawn.y,
      radius: spec.radius,
      hp: scaledHp,
      maxHp: scaledHp,
      phase: 1,
      attackTimer: 3.0,
      patternIndex: 0,
      spiralAngle: 0,
      hitFlash: 0,
      animState: 0,
      windupAnimTimer: 0,
      castAnimTimer: 0,
      slowTimer: 0,
      stunTimer: 0,
      charge: null,
      chargeChainLeft: 0,
      delayedPattern: null,
      shieldThresholds: [...spec.shieldThresholds],
      dead: false,
      bobPhase: 0
    };

    const manualHold = this.settings.introMode === 'manual';
    const dur = manualHold ? 0 : (this.settings.introMode === 'auto6' ? 6.0 : 10.0);
    this.bossIntroManual = manualHold;
    this.bossIntroTimer = dur;
    this.bossIntroInfo = {
      type: 'boss_intro',
      stage: stageNum,
      bossId: spec.id,
      bossName: spec.name,
      subtitle: spec.subtitle,
      ultimateName: spec.ultimateName,
      maxHp: scaledHp,
      duration: dur,
      manualHold
    };
    this.state = 'boss_intro';
    this.cb.broadcast(this.bossIntroInfo);
    this.broadcastLobby();
  }

  skipBossIntro() {
    if (this.state !== 'boss_intro') return;
    this.state = 'playing';
    this.bossIntroTimer = 0;
    this.bossIntroInfo = null;
    this.cb.broadcast({ type: 'boss_intro_done' });
    this.broadcastLobby();
    this.pushSfx('match_start');
    if (this.boss && this.boss.spec) {
      const spec = this.boss.spec;
      this.showBanner(`${spec.emoji} ${this.bossStage}단계 [${spec.name}] 출현!`, spec.strokeColor, 2.3);
    }
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.cb.broadcast({ type: 'pause_state', paused: true });
      this.broadcastLobby();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.cb.broadcast({ type: 'pause_state', paused: false });
      this.broadcastLobby();
    }
  }

  returnToLobby() {
    this._cleanupTempBots();
    this.state = 'lobby';
    this.globalQuiz = null;
    this.stageVote = null;
    this.bossIntroTimer = 0;
    this.bossIntroManual = true;
    this.bossIntroInfo = null;
    this.result = null;
    this.cb.broadcast({ type: 'return_lobby' });
    this.broadcastLobby();
  }

  finishMatchNow() {
    if (this.isBattleRoyale()) {
      this._endBattleRoyale(true);
      return;
    }
    if (this.isTeamMode()) {
      this._endTeamMatch(this._teamLeader(), 'stop');
      return;
    }
    this._endMatch(
      this.clearedStages > 0,
      this.clearedStages > 0
        ? `🏆 멋져요! 우리 반 ${this.players.size}명이 힘을 합쳐 ${this.clearedStages}단계 보스까지 클리어했어요!`
        : `👏 ${this.bossStage}단계 보스에 도전하며 멋진 협동심을 보여줬어요!`
    );
  }

  // ===== A. 평소 전투 중 개인 퀴즈 (📖 공부 보호막 — 전투 계속 진행!) =====
  openPersonalQuiz(clientId) {
    if (this.state !== 'playing' || !this.settings.quizEnabled) return;
    const p = this.players.get(clientId);
    if (!p || p.isBot || p.eliminated || p.studyBubble || p.quizCooldown > 0) return;
    if (this.isBattleRoyale() && this.royaleAlive <= 2) return;
    if (p.gems > 0 || this.endDelay) return; // 별을 든 채 보호막 안에 숨는 것을 막는다

    const q = this.quizStore.pickRandom(this.settings.quizSubject);
    const quizId = `pq_${this.nextId++}`;
    p.studyBubble = true;
    p.studyBubbleTimer = 14.0;
    p.activePersonalQuiz = { quizId, quiz: q };

    this.cb.sendToPlayer(clientId, {
      type: 'personal_quiz',
      quizId,
      subject: q.subject,
      question: q.question,
      choices: q.choices,
      timeLimit: 14,
      trappedCount: this._getTrappedPlayers().length
    });
  }

  answerPersonalQuiz(clientId, quizId, choiceIdx) {
    const p = this.players.get(clientId);
    if (!p || !p.studyBubble || !p.activePersonalQuiz) return;
    if (quizId && p.activePersonalQuiz.quizId !== quizId) return;

    const q = p.activePersonalQuiz.quiz;
    const correct = choiceIdx === q.answer;
    p.studyBubble = false;
    p.studyBubbleTimer = 0;
    p.activePersonalQuiz = null;
    p.quizCooldown = 16.0;
    // 배틀로얄 퀴즈 안전장치: 퀴즈 종료 직후 2.2초 안전 보호막 + 독구름 유예 보장!
    if (this.isPvp()) {
      p.shieldTimer = Math.max(p.shieldTimer || 0, 2.2);
      p.stormTick = Math.max(p.stormTick || 0, 2.2);
    }

    let feedback = '';
    const lucky = correct && Math.random() < BLITZ.quizChance; // 퀴즈를 맞히면 드물게 별빛 난사가 덤으로 나온다
    if (correct) {
      p.stats.quizzesSolved += 1;
      if (this.isBattleRoyale()) {
        p.powerStars = (p.powerStars || 0) + 1;
        p.stats.starsCollected = (p.stats.starsCollected || 0) + 1;
        p.maxHp += 400;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.4));
        const bonusKinds = ['speed_boots', 'golden_shield', 'power_fury'];
        const pickBuff = bonusKinds[Math.floor(Math.random() * bonusKinds.length)];
        let buffLabel = '🛡️ 황금 방패(7.5초)';
        if (pickBuff === 'speed_boots') {
          p.speedBuffTimer = Math.max(p.speedBuffTimer || 0, 7.5);
          buffLabel = '⚡ 질주 부츠(7.5초)';
        } else if (pickBuff === 'power_fury') {
          p.furyBuffTimer = Math.max(p.furyBuffTimer || 0, 7.5);
          buffLabel = '🔥 광폭 물약(7.5초)';
        } else {
          p.shieldTimer = Math.max(p.shieldTimer || 0, 7.5);
        }
        this.pushSfx('power_star', clientId);
        this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 94, c: '#facc15' });
        this.pushFloater(p.x, p.y - 34, `⭐ 퀴즈 파워 Lv.${p.powerStars} + ${buffLabel}!`, '#fef08a', true);
        const exp = q.explain ? ` (💡 ${q.explain})` : '';
        feedback = `⭐ 정답! 파워 스타 +1 + ${buffLabel} 획득!${exp}`;
      } else if (this.isTeamMode()) {
        p.superCharge = 100;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.4));
        p.speedBuffTimer = Math.max(p.speedBuffTimer || 0, 7.5);
        this.pushSfx('quiz_ok', clientId);
        this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 94, c: '#facc15' });
        this.pushFloater(p.x, p.y - 34, '📚 정답! 궁극기 100%!', '#4ade80', true);
        feedback = `🎉 정답! 궁극기 100% + 체력 회복 + ⚡ 질주(7.5초)!${q.explain ? ` (💡 ${q.explain})` : ''}`;
      } else {
        p.superCharge = 100;
        p.buffTimer = 6.0;
        this.applyHeal(p, Math.round(p.maxHp * 0.2));

        // 본인 혹은 가장 가까운 갇힌 친구 최대 2명 즉시 구출!
        let rescued = 0;
        if (p.trapped) {
          p.trapped = false;
          p.hp = Math.round(p.maxHp * 0.65);
          p.shieldTimer = 2.4;
          rescued++;
        }
        const trappedOthers = this._getTrappedPlayers()
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
          .slice(0, 2);
        for (const t of trappedOthers) {
          t.trapped = false;
          t.rescueProgress = 0;
          t.hp = Math.round(t.maxHp * 0.65);
          t.shieldTimer = 2.4;
          rescued++;
          this.pushFloater(t.x, t.y - 26, `🤝 ${p.name} 퀴즈 구출!`, '#38bdf8');
        }
        p.stats.rescues += rescued;

        // 주변 아군 소폭 버프!
        for (const ally of this.players.values()) {
          if (ally.id !== p.id && !ally.trapped && Math.hypot(ally.x - p.x, ally.y - p.y) <= 280) {
            ally.buffTimer = Math.max(ally.buffTimer, 4.5);
          }
        }

        this.pushSfx('quiz_ok', clientId);
        this.pushFloater(p.x, p.y - 34, rescued > 0 ? `🤝 퀴즈 구출 + 궁극기!` : `📚 정답! 궁극기 100%!`, '#4ade80');
        const exp = q.explain ? ` (💡 ${q.explain})` : '';
        feedback = rescued > 0
          ? `🎉 정답! 궁극기 100% + 친구 ${rescued}명 구출!${exp}`
          : `🎉 정답! 궁극기 100% + 회복 + 주변 버프!${exp}`;
      }
      if (lucky) {
        this._startBlitz(p, BLITZ.sec + 1.1); // 정답 창이 닫히는 시간(1.1초)만큼 더 준다
        feedback = `💫 대박! 별빛 난사 ${BLITZ.sec}초! ${feedback}`;
      }
    } else {
      p.slowTimer = Math.max(p.slowTimer, 1.5);
      if (this.boss && !this.boss.dead) {
        const healAmt = Math.round(this.boss.maxHp * 0.008);
        this.boss.hp = Math.min(this.boss.maxHp, this.boss.hp + healAmt);
        if (this.minions.length < this._getMinionCap()) this.spawnBossMinion(1);
      }
      this.pushSfx('quiz_no', clientId);
      const exp = q.explain ? ` (💡 ${q.explain})` : '';
      feedback = `💡 아쉬워요! 정답은 "${q.choices[q.answer]}"예요.${exp}`;
    }

    this.cb.sendToPlayer(clientId, {
      type: 'personal_quiz_result',
      correct,
      choiceIdx,
      correctIndex: q.answer,
      feedback
    });
  }

  // ===== B. 보스 대필살기 / 스테이지 보너스 「전원 동시 학급 협동 퀴즈」 =====
  startGlobalQuiz(kind) {
    const q = this.quizStore.pickRandom(this.settings.quizSubject);
    const total = Math.max(1, this.players.size);
    const rate = kind === 'ultimate' ? this.settings.coopPassRate : 60;
    const target = Math.max(1, Math.ceil(total * (rate / 100)));
    const timeLimit = 14.0;

    // 개인 공부 방울 중인 학생은 자동 해제하고 전원 동시 퀴즈로 합류
    for (const p of this.players.values()) {
      p.studyBubble = false;
      p.activePersonalQuiz = null;
    }

    this.state = 'global_quiz';
    this.globalQuiz = {
      kind, // 'ultimate' | 'stage_bonus'
      quiz: q,
      timeLeft: timeLimit,
      timeLimit,
      total,
      target,
      answers: new Map(), // playerId -> { choiceIdx, correct }
      botSchedule: [],
      revealTimer: 0,
      resolved: false,
      passed: false
    };

    // 테스트 봇은 2~9초 사이에 70% 정답률로 자연스럽게 응답
    for (const p of this.players.values()) {
      if (p.isBot) {
        this.globalQuiz.botSchedule.push({
          id: p.id,
          delay: 1.8 + Math.random() * 6.8,
          correct: Math.random() < 0.7
        });
      }
    }

    this.cb.broadcast({
      type: 'global_quiz_start',
      kind,
      stage: this.bossStage,
      bossName: this.boss ? this.boss.spec.name : '',
      ultimateName: this.boss ? this.boss.spec.ultimateName : '',
      subject: q.subject,
      question: q.question,
      choices: q.choices,
      timeLimit,
      total,
      target,
      passRate: rate
    });
  }

  answerGlobalQuiz(clientId, choiceIdx) {
    if (this.state !== 'global_quiz' || !this.globalQuiz || this.globalQuiz.resolved) return;
    const gq = this.globalQuiz;
    if (!this.players.has(clientId) || gq.answers.has(clientId)) return;

    const correct = choiceIdx === gq.quiz.answer;
    gq.answers.set(clientId, { choiceIdx, correct });
    if (correct) {
      const p = this.players.get(clientId);
      if (p) p.stats.quizzesSolved += 1;
    }

    this._broadcastGlobalQuizProgress();
    if (gq.answers.size >= this.players.size) {
      this._resolveGlobalQuiz();
    }
  }

  _broadcastGlobalQuizProgress() {
    const gq = this.globalQuiz;
    if (!gq) return;
    let correct = 0;
    for (const a of gq.answers.values()) if (a.correct) correct++;
    this.cb.broadcast({
      type: 'global_quiz_progress',
      answered: gq.answers.size,
      correct,
      target: gq.target,
      total: Math.max(1, this.players.size),
      timeLeft: Math.max(0, Number(gq.timeLeft.toFixed(1)))
    });
  }

  _resolveGlobalQuiz() {
    const gq = this.globalQuiz;
    if (!gq || gq.resolved) return;
    gq.resolved = true;
    let correct = 0;
    for (const a of gq.answers.values()) if (a.correct) correct++;
    gq.passed = correct >= gq.target;
    gq.correctCount = correct;
    gq.revealTimer = 2.6;

    this.cb.broadcast({
      type: 'global_quiz_reveal',
      kind: gq.kind,
      passed: gq.passed,
      correct,
      target: gq.target,
      total: Math.max(1, this.players.size),
      correctIndex: gq.quiz.answer,
      correctText: gq.quiz.choices[gq.quiz.answer],
      explain: gq.quiz.explain || ''
    });
  }

  _finishGlobalQuizReveal() {
    const gq = this.globalQuiz;
    if (!gq) return;
    this.globalQuiz = null;

    if (gq.kind === 'ultimate') {
      this.state = 'playing';
      if (gq.passed) {
        this.bossShieldBreaks += 1;
        if (this.boss && !this.boss.dead) {
          this.boss.stunTimer = 4.0;
          this.boss.charge = null;
          this.boss.chargeChainLeft = 0;
          this.boss.delayedPattern = null;
          const ratio = gq.correctCount / Math.max(1, gq.total);
          const dmg = Math.round(this.boss.maxHp * (0.08 + ratio * 0.06));
          this.pushSfx('shield_break');
          this.pushFloater(this.boss.x, this.boss.y - 65, `💥 학급 협동 저지! -${dmg.toLocaleString()}`, '#4ade80');
          this.applyDamage(this.boss, dmg, null, true, true);
        }
        this.teamBuffTimer = 6.0;
        for (const [pid, ans] of gq.answers.entries()) {
          const p = this.players.get(pid);
          if (p && ans.correct) {
            p.superCharge = 100;
            if (!p.trapped) this.applyHeal(p, Math.round(p.maxHp * 0.18));
          }
        }
        if (this.state === 'playing') {
          this.showBanner(`💥 ${gq.correctCount}/${gq.total}명 정답! 필살기 저지 성공!`, '#10b981', 1.8);
        }
      } else {
        this.triggerBossUltimate();
      }
    } else if (gq.kind === 'stage_bonus') {
      if (gq.passed) {
        this._startUpgradeVote();
      } else {
        // 통과 못해도 기본 회복(+35%) 받고 다음 단계 진출!
        for (const p of this.players.values()) {
          p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
        }
        this.spawnBossStage(this.bossStage + 1);
      }
    }
  }

  // ===== C. 스테이지 클리어 16인 다수결 업그레이드 투표 =====
  _startUpgradeVote() {
    const nextSpec = getBossStageSpec(this.bossStage + 1);
    this.state = 'stage_clear';
    this.stageVote = {
      clearedStage: this.bossStage,
      nextStage: this.bossStage + 1,
      nextBossName: `${nextSpec.emoji} ${nextSpec.name}`,
      timeLeft: 10.0,
      votes: new Map(), // playerId -> 'power' | 'vitality' | 'time_super'
      botSchedule: []
    };
    const opts = ['power', 'vitality', 'time_super'];
    for (const p of this.players.values()) {
      if (p.isBot) {
        this.stageVote.botSchedule.push({
          id: p.id,
          delay: 1.0 + Math.random() * 4.0,
          choice: opts[Math.floor(Math.random() * opts.length)]
        });
      }
    }
    this.cb.broadcast({
      type: 'stage_vote_start',
      clearedStage: this.bossStage,
      nextStage: this.bossStage + 1,
      nextBossName: `${nextSpec.emoji} ${nextSpec.name}`,
      nextBossSub: nextSpec.subtitle,
      timeLeft: 10
    });
  }

  castUpgradeVote(clientId, upgradeId) {
    if (this.state !== 'stage_clear' || !this.stageVote) return;
    if (!['power', 'vitality', 'time_super'].includes(upgradeId)) return;
    if (!this.players.has(clientId)) return;
    this.stageVote.votes.set(clientId, upgradeId);
    this._broadcastVoteCounts();

    if (this.stageVote.votes.size >= this.players.size) {
      this.finalizeUpgradeVote();
    }
  }

  _getVoteCounts() {
    const counts = { power: 0, vitality: 0, time_super: 0 };
    if (!this.stageVote) return counts;
    for (const v of this.stageVote.votes.values()) counts[v] = (counts[v] || 0) + 1;
    return counts;
  }

  _broadcastVoteCounts() {
    this.cb.broadcast({
      type: 'stage_vote_progress',
      counts: this._getVoteCounts(),
      voted: this.stageVote ? this.stageVote.votes.size : 0,
      total: Math.max(1, this.players.size),
      timeLeft: this.stageVote ? Math.max(0, Math.ceil(this.stageVote.timeLeft)) : 0
    });
  }

  finalizeUpgradeVote() {
    if (!this.stageVote) return;
    const counts = this._getVoteCounts();
    let winner = 'power';
    if (counts.vitality > counts[winner]) winner = 'vitality';
    if (counts.time_super > counts[winner]) winner = 'time_super';

    if (winner === 'power') {
      this.teamPowerBonus += 0.16;
      for (const p of this.players.values()) p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.45));
    } else if (winner === 'vitality') {
      for (const p of this.players.values()) {
        p.maxHp = Math.round(p.maxHp * 1.14);
        p.hp = p.maxHp;
      }
    } else {
      this.teamTimeBonus = 30;
      for (const p of this.players.values()) {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.5));
        p.superCharge = 100;
      }
    }

    const labels = {
      power: '⚔️ 우리 팀 공격력 +16% 선택!',
      vitality: '❤️ 팀 전원 최대체력 +14% & 완치 선택!',
      time_super: '⏰ 제한시간 +30초 & 전원 궁극기 100% 선택!'
    };
    this.cb.broadcast({ type: 'stage_vote_done', winner, label: labels[winner] });
    this.stageVote = null;
    this.spawnBossStage(this.bossStage + 1);
  }

  // ===== 메인 30Hz 틱 =====
  tick(dt) {
    // 0. 보스전 시작 전 패턴 그림 요약 인트로 대기 (기본: 교사 수동 넘김 / 옵션: 10초·6초 자동)
    if (this.state === 'boss_intro') {
      if (!this.bossIntroManual) {
        this.bossIntroTimer -= dt;
        if (this.bossIntroTimer <= 0) {
          this.skipBossIntro();
        }
      }
      return;
    }

    // 1. 전원 동시 퀴즈 상태 진행
    if (this.state === 'global_quiz' && this.globalQuiz) {
      const gq = this.globalQuiz;
      if (!gq.resolved) {
        gq.timeLeft -= dt;
        // 봇 응답 시뮬레이션
        for (const bs of gq.botSchedule) {
          if (bs.done) continue;
          bs.delay -= dt;
          if (bs.delay <= 0) {
            bs.done = true;
            const choice = bs.correct ? gq.quiz.answer : ((gq.quiz.answer + 1) % 4);
            this.answerGlobalQuiz(bs.id, choice);
          }
        }
        if (gq.timeLeft <= 0) this._resolveGlobalQuiz();
      } else {
        gq.revealTimer -= dt;
        if (gq.revealTimer <= 0) this._finishGlobalQuizReveal();
      }
      return;
    }

    // 2. 스테이지 업그레이드 투표 진행
    if (this.state === 'stage_clear' && this.stageVote) {
      this.stageVote.timeLeft -= dt;
      for (const bs of this.stageVote.botSchedule) {
        if (bs.done) continue;
        bs.delay -= dt;
        if (bs.delay <= 0) {
          bs.done = true;
          this.castUpgradeVote(bs.id, bs.choice);
        }
      }
      if (this.stageVote && this.stageVote.timeLeft <= 0) {
        this.finalizeUpgradeVote();
      }
      return;
    }

    if (this.state !== 'playing') return;

    // 🎬 보스 K.O.!! 2.60초 시네마틱: 0.15s 히트스톱 + 1.30s 슬로우모션 붕괴 연쇄파열 → 1.15s ko_banner.png 펀치-인!
    if (this.bossDefeatTimer > 0) {
      const elapsed = this.bossDefeatDuration - this.bossDefeatTimer;
      this.bossDefeatTimer -= dt;
      this.bossDefeatBoomTimer -= dt;
      if (this.boss && this.bossDefeatTimer > this.bossDefeatKoSec) {
        this.koBannerActive = false;
        if (elapsed >= 0.15 && this.bossDefeatBoomTimer <= 0) {
          this.bossDefeatBoomTimer = Math.max(0.16, 0.30 - this.bossDefeatStep * 0.028);
          this.pushSfx(`boss_defeat_${this.bossDefeatStep++}`);
          this.eventsQueue.push({ k: 'shards', x: Math.round(this.boss.x), y: Math.round(this.boss.y), st: this.boss.spec.patternStyle, n: 9 });
        }
      } else if (this.boss && !this.bossDefeatClimaxDone) {
        this.bossDefeatClimaxDone = true;
        this.koBannerActive = true;
        this.pushSfx('boss_defeat_finale');
        this.eventsQueue.push({ k: 'ko', x: Math.round(this.boss.x), y: Math.round(this.boss.y), st: this.boss.spec.patternStyle });
      }
      if (this.bossDefeatTimer <= 0) {
        this.bossDefeatTimer = 0;
        this.koBannerActive = false;
        this.pushSfx('stage_clear');
        if (this.settings.quizEnabled) {
          this.startGlobalQuiz('stage_bonus');
        } else {
          this._startUpgradeVote();
        }
      }
      return;
    }

    // 쇼다운 시작 전 3·2·1: 모두 제자리에서 기다린다
    if (this.startCountdown > 0) {
      const sec = Math.ceil(this.startCountdown);
      if (sec < this.lastStartBeep) {
        this.lastStartBeep = sec;
        this.pushSfx('start_count');
      }
      this.startCountdown = Math.max(0, this.startCountdown - dt);
      if (this.startCountdown <= 0) {
        this.pushSfx('match_start');
        if (this.settings.gameMode === 'team_star') {
          this.showBanner(`⭐ 가운데 별 ${this.teamGoal}개를 모아 ${TEAM_STAR_HOLD_SEC}초를 지키면 승리!`, '#facc15', 3.4);
        } else if (this.settings.gameMode === 'team_kill') {
          this.showBanner(`💥 쓰러뜨리면 1점! ${this.teamGoal}점을 모으면 막판 ${KILL_FINAL_SEC}초 시작!`, '#facc15', 3.4);
        } else {
          this.showBanner(`🏆 ${ROYALE_TRUCE_SEC}초 동안 공격 금지! 상자를 깨 ⭐를 모으세요!`, '#facc15', 3.4);
        }
      }
      return;
    }

    // 마지막 캐릭터가 쓰러지는 모습을 보여 준 뒤 경기를 끝낸다
    if (this.endDelay) {
      this.endDelay.timer -= dt;
      if (this.endDelay.timer <= 0) {
        const { fn } = this.endDelay;
        this.endDelay = null;
        fn();
        if (this.state !== 'playing') return;
      }
    }

    this.time += dt;
    if (this.ultFlash > 0) this.ultFlash = Math.max(0, this.ultFlash - dt);
    if (this.teamBuffTimer > 0) this.teamBuffTimer = Math.max(0, this.teamBuffTimer - dt);
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }
    if (this.blitzNews) {
      // 다른 알림이 떠 있으면 끝난 뒤에 알린다. 난사가 거의 끝났으면 알리지 않는다
      const p = this.players.get(this.blitzNews);
      if (!p || !(p.blitzTimer > 1)) this.blitzNews = null;
      else if (!this.banner) {
        this.showBanner(`💫 ${p.name}, 별빛 난사!`, p.team ? TEAM_COLORS[p.team] : '#fde047', 1.6);
        this.blitzNews = null;
      }
    }

    if (this.isTeamMode()) {
      this._tickTeam(dt);
      return;
    }

    if (this.isBattleRoyale()) {
      const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
      if (this.royaleTruce > 0) {
        this.royaleTruce = Math.max(0, this.royaleTruce - dt);
        if (this.royaleTruce <= 0) this.showBanner('⚔️ 전투 시작! 이제 서로 공격할 수 있어요!', '#fb7185', 2.2);
      }
      if (this.royaleGasDelay > 0) {
        this.royaleGasDelay = Math.max(0, this.royaleGasDelay - dt);
        if (this.royaleGasDelay <= 10.0 && this.royaleGasDelay > 0 && !this.royaleGasWarned) {
          this.royaleGasWarned = true;
          this.showBanner('⚠️ 10초 뒤 외곽에서 독구름이 천천히 다가옵니다!', '#c084fc', 2.6);
        }
        if (this.royaleGasDelay <= 0 && !this.royaleGasAnnounced) {
          this.royaleGasAnnounced = true;
          this.pushSfx('gas_warn');
          this.showBanner('☠️ 독구름이 천천히 좁혀옵니다! 중앙으로 이동하세요!', '#a855f7', 2.8);
        }
      } else {
        const maxInset = Math.min(this.worldWidth || WORLD_WIDTH, this.worldHeight || WORLD_HEIGHT) * 0.44;
        const shrinkRate = 10.2 * (0.9 + (tempo.moveMult || 0.85) * 0.12);
        this.stormInset = Math.min(maxInset, this.stormInset + shrinkRate * dt);
      }

      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0 || (this.royaleAlive <= 1 && !this.endDelay)) {
        this._endBattleRoyale(this.timeLeft <= 0);
        return;
      }

      for (const p of this.players.values()) {
        this._updatePlayer(p, dt);
      }
      if (this.state !== 'playing') return;

      this._updateProjectiles(dt);
      this._updateLobbed(dt);
      this._updateRobots(dt);
      this._updateZones(dt);
      this._updateFever(dt);
      this._updatePickups(dt);
      if (this.state === 'playing' && this.royaleAlive <= 1 && !this.endDelay) {
        this._endBattleRoyale(false);
      }
      return;
    }

    const stormTarget = (this.boss && !this.boss.dead
      && (this.boss.phase >= 3 || (this.boss.spec.patternStyle === 'dragon' && this.boss.phase >= 2))) ? 140 : 0;
    this.stormInset += (stormTarget - this.stormInset) * Math.min(1, dt * 0.4);

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this._endMatch(
        this.clearedStages > 0,
        this.clearedStages > 0
          ? `⏰ 시간 종료! 총 ${this.clearedStages}단계 클리어 · ${this.bossStage}단계 [${this.boss.spec.name}]까지 도전!`
          : '⏰ 제한 시간이 끝났어요! 보스 패턴을 피하고 협동 퀴즈로 기절시켜 보세요!'
      );
      return;
    }

    this._updateBoss(dt);
    if (this.state !== 'playing') return;

    for (const p of this.players.values()) {
      this._updatePlayer(p, dt);
    }

    this._updateProjectiles(dt);
    this._updateLobbed(dt);
    this._updateRobots(dt);
    this._updateZones(dt);
    this._updateTelegraphs(dt);
    this._updateBeamTelegraphs(dt);
    this._updatePickups(dt);
  }

  _getMinionCap() {
    if (!this.boss) return 4;
    return Math.min(10, this.boss.spec.minionMax + Math.floor(this.players.size / 4));
  }

  _getTrappedPlayers() {
    const out = [];
    for (const p of this.players.values()) if (p.trapped) out.push(p);
    return out;
  }

  _getAlivePlayers() {
    const out = [];
    for (const p of this.players.values()) if (!p.trapped && !p.eliminated) out.push(p);
    return out;
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (!b || b.dead) return;
    const spec = b.spec;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;

    b.bobPhase += dt * 2.8;
    if (b.hitFlash > 0) b.hitFlash -= dt;
    if (b.slowTimer > 0) b.slowTimer -= dt;
    if (b.windupAnimTimer > 0) b.windupAnimTimer = Math.max(0, b.windupAnimTimer - dt);
    if (b.castAnimTimer > 0) b.castAnimTimer = Math.max(0, b.castAnimTimer - dt);
    const prevBx = b.x;
    const prevBy = b.y;

    // 1. 보스 대필살기: 전원 동시 학급 협동 퀴즈 발동!
    const ratio = b.hp / b.maxHp;
    if (b.shieldThresholds.length > 0 && ratio <= b.shieldThresholds[0]) {
      b.shieldThresholds.shift();
      if (this.settings.quizEnabled) {
        this.pushSfx('shield_up');
        this.startGlobalQuiz('ultimate');
        return;
      } else {
        this.triggerBossUltimate();
        if (this.state !== 'playing') return;
      }
    }

    if (b.phase === 1 && ratio <= 0.50) {
      b.phase = 2;
      this.pushSfx(`bs_${spec.patternStyle}_phase`);
      this.eventsQueue.push({ k: 'sw', x: Math.round(b.x), y: Math.round(b.y), r: 155, c: spec.strokeColor });
      const auraMsg = spec.phase2Aura ? '오라 각성 · 속도 UP!' : '패턴 강화!';
      this.showBanner(`⚡ ${spec.name} 2페이즈! ${auraMsg}`, spec.strokeColor, 1.8);
    } else if (b.phase === 2 && ratio <= 0.25) {
      b.phase = 3;
      this.pushSfx(`bs_${spec.patternStyle}_phase`);
      this.eventsQueue.push({ k: 'sw', x: Math.round(b.x), y: Math.round(b.y), r: 180, c: '#fb7185' });
      this.showBanner(`🔥 ${spec.name} 격노 페이즈 주의!`, '#fb7185', 1.8);
    }

    const alive = this._getAlivePlayers().filter((p) => !p.studyBubble);

    if (b.delayedPattern && b.stunTimer <= 0) {
      b.delayedPattern.timer -= dt;
      if (b.delayedPattern.timer <= 0) {
        const fn = b.delayedPattern.fn;
        b.delayedPattern = null;
        fn();
      }
    }

    if (b.stunTimer > 0) {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
    } else if (b.charge) {
      this._updateBossCharge(b, dt, alive);
    } else if (alive.length > 0) {
      let target = alive[0];
      let minD = Infinity;
      for (const a of alive) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < minD) { minD = d; target = a; }
      }

      const spd = (spec.speed + (b.phase - 1) * 12) * diff.bossSpeedMult * tempo.moveMult * (b.slowTimer > 0 ? 0.72 : 1);
      if (minD > 130) {
        const ang = Math.atan2(target.y - b.y, target.x - b.x);
        b.x += Math.cos(ang) * spd * dt;
        b.y += Math.sin(ang) * spd * dt;
        this._resolveTileCollision(b);
      }

      for (const a of alive) {
        if (a.bossContactCd <= 0 && Math.hypot(a.x - b.x, a.y - b.y) < b.radius + a.radius + 4) {
          a.bossContactCd = 1.1;
          this.applyDamage(a, Math.round(spec.baseDamage * 0.55 * diff.bossDmgMult), null);
          const ang = Math.atan2(a.y - b.y, a.x - b.x);
          a.x += Math.cos(ang) * 44;
          a.y += Math.sin(ang) * 44;
          this._resolveTileCollision(a);
        }
      }

      b.attackTimer -= dt;
      if (b.attackTimer <= 0) {
        this._executeBossPattern(b, target, alive);
      }
    }

    const bMoved = Math.hypot(b.x - prevBx, b.y - prevBy);
    b.animState = b.stunTimer > 0
      ? 0
      : ((b.castAnimTimer > 0 || (b.charge && b.charge.phase === 'dash'))
        ? 3
        : ((b.windupAnimTimer > 0 || (b.charge && b.charge.phase === 'windup'))
          ? 2
          : (bMoved > 0.25 ? 1 : 0)));

    // 꼬마 부하 업데이트
    for (const m of this.minions) {
      if (m.dead) continue;
      if (m.hitFlash > 0) m.hitFlash -= dt;
      if (m.hitCooldown > 0) m.hitCooldown -= dt;
      let nearest = null;
      let minD = Infinity;
      for (const a of alive) {
        const d = Math.hypot(a.x - m.x, a.y - m.y);
        if (d < minD) { minD = d; nearest = a; }
      }
      if (nearest) {
        const ang = Math.atan2(nearest.y - m.y, nearest.x - m.x);
        m.x += Math.cos(ang) * m.speed * dt;
        m.y += Math.sin(ang) * m.speed * dt;
        this._resolveTileCollision(m);
        if (minD < m.radius + nearest.radius + 6 && m.hitCooldown <= 0) {
          m.hitCooldown = 1.1;
          this.applyDamage(nearest, Math.round(430 * diff.bossDmgMult), null);
        }
      }
    }
    this.minions = this.minions.filter((m) => !m.dead);

    // 구름 거품 동료 구출 판정
    const livingAll = this._getAlivePlayers();
    for (const trapped of this._getTrappedPlayers()) {
      let rescuer = null;
      for (const ally of livingAll) {
        if (!ally.studyBubble && Math.hypot(ally.x - trapped.x, ally.y - trapped.y) <= 92) {
          rescuer = ally;
          break;
        }
      }
      if (rescuer) {
        trapped.rescueProgress += dt;
        if (trapped.rescueProgress >= 2.0) {
          trapped.trapped = false;
          trapped.rescueProgress = 0;
          trapped.hp = Math.round(trapped.maxHp * 0.65);
          trapped.shieldTimer = 2.4;
          rescuer.stats.rescues += 1;
          rescuer.superCharge = Math.min(100, rescuer.superCharge + 30);
          this.pushSfx('rescue');
          this.pushFloater(trapped.x, trapped.y - 28, `🤝 ${rescuer.name} 구출!`, '#38bdf8');
        }
      } else {
        trapped.rescueProgress = Math.max(0, trapped.rescueProgress - dt * 0.4);
      }
    }
  }

  _startBossCharge(b, target, spawnHazard, chainLeft = 0) {
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const style = b.spec.patternStyle;
    const ang = Math.atan2(target.y - b.y, target.x - b.x);
    const dist = Math.min(460, Math.max(270, Math.hypot(target.x - b.x, target.y - b.y) + 95));
    const safeEnd = this._findSafeLanding(b.x, b.y, b.x + Math.cos(ang) * dist, b.y + Math.sin(ang) * dist, b.radius);
    const windup = Math.max(0.65, tempo.chargeWindup * (b.phase >= 2 ? (b.spec.phase2TempoMult || 0.9) : 1.0));
    b.chargeChainLeft = chainLeft;
    b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, windup);
    b.castAnimTimer = 0;
    this.pushSfx(`charge_warn_${style}`);
    this.showBanner(chainLeft > 0 ? '💨 2연속 보스 돌진 주의!' : '💨 보스 돌진 주의!', '#facc15', 1.8);
    b.charge = {
      phase: 'windup',
      angle: Math.atan2(safeEnd.y - b.y, safeEnd.x - b.x),
      startX: b.x, startY: b.y, targetX: safeEnd.x, targetY: safeEnd.y,
      width: b.radius * 1.9,
      timer: windup, maxTimer: windup,
      damage: Math.round(b.spec.heavyDamage * diff.bossDmgMult), hitIds: new Set(),
      spawnHazard
    };
  }

  _executeBossPattern(b, target, alive) {
    const spec = b.spec;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const style = spec.patternStyle;
    const dmgOrb = Math.round(spec.baseDamage * diff.bossDmgMult);
    const dmgHeavy = Math.round(spec.heavyDamage * diff.bossDmgMult);
    const bSpd = tempo.bulletMult;
    const phaseTempo = (b.phase >= 2 ? (spec.phase2TempoMult || 0.88) : 1.0) * (b.phase >= 3 ? 0.90 : 1.0);
    const nPlayers = this.players.size;
    const pat = b.patternIndex % 4;
    b.patternIndex += 1;
    if (target && this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
      this.eventsQueue.push({ k: 'b_lng', a: toDeg(Math.atan2(target.y - b.y, target.x - b.x)), d: 9 });
    }

    const fireRing = (count, offset, speedAdd = 0) => {
      for (let i = 0; i < count; i++) {
        const ang = offset + (Math.PI * 2 * i) / count;
        this._spawnProjectile({
          owner: null, team: 'red',
          x: b.x + Math.cos(ang) * (b.radius - 6),
          y: b.y + Math.sin(ang) * (b.radius - 6),
          angle: ang, speed: (255 + b.phase * 24 + speedAdd) * bSpd, range: 650, radius: 12,
          damage: dmgOrb, slowHit: style === 'frost' ? 2.0 : 0,
          color: spec.attackColor, glow: spec.attackGlow, shape: `boss_${style}`, easing: 'in'
        });
      }
    };

    if (pat === 0) {
      b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.96);
      this.pushSfx(`bs_${style}_barrage`);
      const count = style === 'slime' ? 10
        : (style === 'storm' ? 12
          : (style === 'lava' ? (b.phase >= 2 ? 16 : 12)
            : (style === 'frost' ? 12 : 16)));
      const offset = b.spiralAngle;
      b.spiralAngle += 0.36;
      fireRing(count, offset, (this.bossStage >= 3 && b.phase >= 2) ? 28 : 0);

      if (style === 'frost' && b.phase >= 2) {
        const nextOff = offset + Math.PI / count;
        b.delayedPattern = {
          timer: 0.55,
          fn: () => {
            if (!this.boss || this.boss.dead || this.boss.stunTimer > 0) return;
            this.pushSfx('bs_frost_barrage');
            fireRing(12, nextOff, 32);
          }
        };
      } else if (style === 'dragon') {
        const strikes = Math.min(8, (b.phase >= 2 ? 3 : 2) + Math.floor(nPlayers / 6));
        const shuffled = [...alive].sort(() => Math.random() - 0.5);
        for (let i = 0; i < strikes; i++) {
          const pick = shuffled[i % shuffled.length];
          this.telegraphs.push({
            x: Math.max(90, Math.min(WORLD_WIDTH - 90, pick.x + (Math.random() - 0.5) * 65)),
            y: Math.max(90, Math.min(WORLD_HEIGHT - 90, pick.y + (Math.random() - 0.5) * 65)),
            radius: 74, elapsed: 0, duration: Math.max(0.95, tempo.telegraphTime * phaseTempo),
            damage: dmgHeavy, color: spec.attackColor, style: 'dragon',
            icon: '⚡', isLightning: true, leaveHazard: b.phase >= 2
          });
        }
      }
      b.attackTimer = (2.3 - b.phase * 0.14) * tempo.bossAttackMult * phaseTempo;
    } else if (pat === 1) {
      if (style === 'storm' || style === 'frost' || style === 'dragon') {
        this.pushSfx(`boss_warn_${style}`);
        const beamWarn = style === 'storm' ? '⚡ 십자 번개 광선 주의!'
          : (style === 'frost' ? '❄️ 빙결 십자 광선 주의!' : '🌟 성운 광선 주의!');
        this.showBanner(beamWarn, spec.strokeColor, 1.8);
        const baseRot = b.patternIndex % 2 === 0 ? 0 : Math.PI / 4;
        const angles = style === 'dragon' && b.phase >= 2
          ? [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (5 * Math.PI) / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4]
          : [baseRot, baseRot + Math.PI / 2, baseRot + Math.PI, baseRot + (3 * Math.PI) / 2];
        const beamDur = Math.max(0.88, tempo.beamWindup * (b.phase >= 2 ? phaseTempo : 1.0));
        b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, beamDur);
        this.beamTelegraphs.push({
          x: b.x, y: b.y, angles, length: 760, width: style === 'dragon' ? 72 : 68,
          elapsed: 0, duration: beamDur, damage: dmgHeavy,
          color: spec.attackColor, style, fired: false, flashTimer: 0
        });
        if (style === 'frost') {
          const zCount = Math.min(5, (b.phase >= 2 ? 3 : 2) + Math.floor(nPlayers / 6));
          for (let i = 0; i < zCount; i++) {
            const pick = alive[Math.floor(Math.random() * alive.length)];
            this.spawnHazardZone(pick.x + (Math.random() - 0.5) * 90, pick.y + (Math.random() - 0.5) * 90, 80, 6.4);
          }
          if (b.phase >= 2) {
            const altRot = baseRot === 0 ? Math.PI / 4 : 0;
            b.delayedPattern = {
              timer: beamDur + 0.34,
              fn: () => {
                if (!this.boss || this.boss.dead || this.boss.stunTimer > 0) return;
                this.pushSfx('boss_warn_frost');
                this.beamTelegraphs.push({
                  x: this.boss.x, y: this.boss.y,
                  angles: [altRot, altRot + Math.PI / 2, altRot + Math.PI, altRot + (3 * Math.PI) / 2],
                  length: 760, width: 66,
                  elapsed: 0, duration: beamDur, damage: dmgHeavy,
                  color: spec.attackColor, style: 'frost', fired: false, flashTimer: 0
                });
              }
            };
          }
        }
        b.attackTimer = (2.6 - b.phase * 0.12) * tempo.bossAttackMult * phaseTempo;
      } else {
        b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, 0.82);
        this.pushSfx(`boss_warn_${style}`);
        this.showBanner(style === 'lava' ? '☄️ 화산 운석 주의!' : '💧 슬라임 파동 주의!', spec.strokeColor, 1.8);
        const baseStrikes = style === 'lava' ? (4 + (b.phase >= 2 ? 2 : 0)) : 3;
        const strikes = Math.min(12, baseStrikes + Math.floor(nPlayers / 3));
        const rad = style === 'lava' ? 86 : 72;
        const shuffled = [...alive].sort(() => Math.random() - 0.5);
        for (let i = 0; i < strikes; i++) {
          const pick = shuffled[i % shuffled.length];
          this.telegraphs.push({
            x: Math.max(90, Math.min(WORLD_WIDTH - 90, pick.x + (Math.random() - 0.5) * 75)),
            y: Math.max(90, Math.min(WORLD_HEIGHT - 90, pick.y + (Math.random() - 0.5) * 75)),
            radius: rad, elapsed: 0,
            duration: Math.max(0.95, tempo.telegraphTime * (style === 'lava' && b.phase >= 2 ? phaseTempo : 1.0)),
            damage: dmgHeavy, color: spec.attackColor, style,
            icon: style === 'lava' ? '☄️' : '💧', leaveHazard: true
          });
        }
        b.attackTimer = (2.6 - b.phase * 0.12) * tempo.bossAttackMult * phaseTempo;
      }
    } else if (pat === 2) {
      const chainLeft = (b.phase >= 2 && (style === 'frost' || style === 'dragon')) ? 1 : 0;
      const leaveHaz = style === 'slime' || style === 'lava' || style === 'frost' || style === 'dragon';
      this._startBossCharge(b, target, leaveHaz, chainLeft);
    } else {
      b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.96);
      this.pushSfx(`bs_${style}_barrage`);
      const aim = Math.atan2(target.y - b.y, target.x - b.x);
      const fan = (style === 'dragon' || b.phase >= 3 || (style === 'frost' && b.phase >= 2)) ? 5 : 3;
      const half = (fan - 1) / 2;
      for (let k = -half; k <= half; k++) {
        this._spawnProjectile({
          owner: null, team: 'red', x: b.x, y: b.y,
          angle: aim + k * 0.21, speed: (300 + b.phase * 24) * bSpd, range: 650, radius: 12,
          damage: dmgOrb, slowHit: style === 'frost' ? 2.0 : 0,
          color: spec.attackColor, glow: spec.attackGlow, shape: `boss_${style}`, easing: 'in'
        });
      }
      const extra = Math.min(10, (style === 'dragon' ? 3 : 2) + Math.floor(nPlayers / 4));
      const shuffled = [...alive].sort(() => Math.random() - 0.5);
      for (let i = 0; i < extra; i++) {
        const pick = shuffled[i % shuffled.length];
        this.telegraphs.push({
          x: Math.max(90, Math.min(WORLD_WIDTH - 90, pick.x + (Math.random() - 0.5) * 65)),
          y: Math.max(90, Math.min(WORLD_HEIGHT - 90, pick.y + (Math.random() - 0.5) * 65)),
          radius: style === 'dragon' ? 74 : 70, elapsed: 0, duration: Math.max(0.95, tempo.telegraphTime * phaseTempo),
          damage: dmgHeavy, color: spec.attackColor, style,
          icon: style === 'lava' ? '☄️' : (style === 'frost' ? '❄️' : '⚡'),
          isLightning: style === 'storm' || style === 'dragon',
          leaveHazard: style === 'lava' || style === 'frost' || style === 'dragon'
        });
      }
      if (this.minions.length < this._getMinionCap()) {
        this.spawnBossMinion(Math.min(3, 1 + Math.floor(nPlayers / 8)));
      }
      b.attackTimer = (2.5 - b.phase * 0.12) * tempo.bossAttackMult * phaseTempo;
    }
  }

  _updateBossCharge(b, dt, alive) {
    const ch = b.charge;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const style = b.spec.patternStyle;
    const phaseTempo = (b.phase >= 2 ? (b.spec.phase2TempoMult || 0.88) : 1.0) * (b.phase >= 3 ? 0.90 : 1.0);
    ch.timer -= dt;
    if (ch.phase === 'windup') {
      if (ch.timer <= 0) {
        ch.phase = 'dash';
        ch.timer = 0.72;
        ch.maxTimer = 0.72;
        b.windupAnimTimer = 0;
        b.castAnimTimer = 1.04;
        this.pushSfx(`bs_${style}_charge`);
      }
    } else if (ch.phase === 'dash') {
      const t = 1 - Math.max(0, ch.timer / ch.maxTimer);
      // Ease-In-Out Cubic 보스 돌진 이징
      const easedT = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      b.x = ch.startX + (ch.targetX - ch.startX) * easedT;
      b.y = ch.startY + (ch.targetY - ch.startY) * easedT;
      this._breakCratesInRadius(b.x, b.y, b.radius + 14);
      for (const a of alive) {
        if (ch.hitIds.has(a.id)) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) <= b.radius + a.radius + 10) {
          ch.hitIds.add(a.id);
          this.applyDamage(a, ch.damage, null);
          const ang = Math.atan2(a.y - b.y, a.x - b.x);
          const safe = this._findSafeLanding(a.x, a.y, a.x + Math.cos(ang) * 76, a.y + Math.sin(ang) * 76, a.radius);
          a.knockback = { sx: a.x, sy: a.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.3, ah: 55 };
        }
      }
      for (const rb of this.robots) {
        if (ch.hitIds.has(rb.id) || Math.hypot(rb.x - b.x, rb.y - b.y) > b.radius + rb.radius + 10) continue;
        ch.hitIds.add(rb.id);
        this._hurtRobot(rb, ch.damage, null);
      }
      if (ch.timer <= 0) {
        ch.phase = 'recover';
        ch.timer = b.chargeChainLeft > 0 ? 0.38 : 0.52;
        this.pushSfx(`bs_${style}_slam`);
        this.eventsQueue.push({ k: 'scorch', x: Math.round(b.x), y: Math.round(b.y), r: 48, sl: 120 });
        if (ch.spawnHazard) this.spawnHazardZone(b.x, b.y, style === 'dragon' ? 98 : 92, 6.4);
        // 3단계 2페이즈+: 착지 화염 방사탄 6발 / 5단계: 착지 별빛 방사탄 8발!
        const burstN = style === 'dragon' ? 8 : (style === 'lava' && b.phase >= 2 ? 6 : 0);
        if (burstN > 0) {
          const dmgOrb = Math.round(b.spec.baseDamage * diff.bossDmgMult);
          for (let i = 0; i < burstN; i++) {
            const ang = (Math.PI * 2 * i) / burstN + b.spiralAngle;
            this._spawnProjectile({
              owner: null, team: 'red',
              x: b.x + Math.cos(ang) * (b.radius - 4),
              y: b.y + Math.sin(ang) * (b.radius - 4),
              angle: ang, speed: (275 + b.phase * 22) * tempo.bulletMult, range: 560, radius: 12,
              damage: dmgOrb, color: b.spec.attackColor, glow: b.spec.attackGlow, shape: `boss_${style}`, easing: 'in'
            });
          }
        }
      }
    } else if (ch.timer <= 0) {
      if (b.chargeChainLeft > 0 && alive.length > 0) {
        b.chargeChainLeft -= 1;
        let nextTarget = alive[0];
        let minD = Infinity;
        for (const a of alive) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < minD) { minD = d; nextTarget = a; }
        }
        this._startBossCharge(b, nextTarget, ch.spawnHazard, b.chargeChainLeft);
      } else {
        b.charge = null;
        b.attackTimer = 1.6 * tempo.bossAttackMult * phaseTempo;
      }
    }
  }

  triggerBossUltimate() {
    const b = this.boss;
    if (!b || b.dead) return;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    this.bossUltimatesSuffered += 1;
    this.ultFlash = 0.7;
    this.pushSfx('ult_boom');
    this.showBanner(`💥 [${b.spec.ultimateName}] 대폭발! 친구를 구출하세요!`, '#ef4444', 1.8);

    for (const a of this._getAlivePlayers()) {
      const ultDmg = Math.round(a.maxHp * (0.48 + Math.min(0.14, this.bossStage * 0.03)) * diff.bossDmgMult);
      this.applyDamage(a, ultDmg, null, false, true);
      if (!a.trapped) {
        const ang = Math.atan2(a.y - b.y, a.x - b.x);
        const safe = this._findSafeLanding(a.x, a.y, a.x + Math.cos(ang) * 82, a.y + Math.sin(ang) * 82, a.radius);
        a.knockback = { sx: a.x, sy: a.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.32, ah: 62 };
      }
    }
    if (this.state === 'playing') {
      this.spawnBossMinion(Math.min(4, 2 + Math.floor(this.players.size / 8)));
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4 + Math.random() * 0.5;
        const hx = Math.max(120, Math.min(WORLD_WIDTH - 120, b.x + Math.cos(ang) * 230));
        const hy = Math.max(120, Math.min(WORLD_HEIGHT - 120, b.y + Math.sin(ang) * 190));
        this.spawnHazardZone(hx, hy, 86, 6.0);
      }
    }
  }

  spawnBossMinion(count = 1) {
    if (!this.boss || this.boss.dead) return;
    const b = this.boss;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    this.pushSfx(`bs_${b.spec.patternStyle}_minion`);
    for (let i = 0; i < count; i++) {
      if (this.minions.length >= this._getMinionCap() + 2) break;
      const a = Math.random() * Math.PI * 2;
      const safe = this._findSafeLanding(b.x, b.y, b.x + Math.cos(a) * (b.radius + 40), b.y + Math.sin(a) * (b.radius + 40), 18);
      this.minions.push({
        id: `m_${this.nextId++}`,
        x: safe.x, y: safe.y, radius: 17,
        hp: 1400 + this.bossStage * 320, maxHp: 1400 + this.bossStage * 320,
        speed: (140 + this.bossStage * 7) * tempo.moveMult,
        color: b.spec.bodyColor, stroke: b.spec.strokeColor,
        hitCooldown: 0.4, hitFlash: 0, dead: false
      });
    }
  }

  spawnHazardZone(x, y, radius = 80, duration = 6.0) {
    if (!this.boss) return;
    const spec = this.boss.spec;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const style = spec.patternStyle;
    const dps = Math.round((style === 'lava' ? 380 : (style === 'dragon' ? 400 : 280)) * diff.bossDmgMult);
    this.zones.push({
      id: `z_${this.nextId++}`, kind: 'hazard', style, ownerId: null,
      x, y, radius, dps, slow: style === 'frost' || style === 'slime',
      color: spec.hazardColor || '#ef4444',
      icon: style === 'frost' ? '❄️' : (style === 'lava' ? '🔥' : (style === 'slime' ? '🫧' : (style === 'dragon' ? '🐉' : '⚡'))),
      timer: duration, maxTimer: duration, tick: 0.4
    });
  }

  _isInBush(x, y) {
    const c = Math.floor(x / TILE_SIZE);
    const r = Math.floor(y / TILE_SIZE);
    return !!(this.grid[r] && this.grid[r][c] === TILE.BUSH);
  }

  _isVisibleToPlayer(target, viewer) {
    if (!target || target.eliminated) return false;
    if (!this.isPvp()) return true;
    if (viewer && !this._isFoe(viewer, target)) return true;
    if (!target.inBush || (target.revealTimer || 0) > 0 || target.studyBubble || target.trapped) return true;
    if (!viewer) return false;
    return Math.hypot(target.x - viewer.x, target.y - viewer.y) <= 135;
  }

  _updatePlayer(p, dt) {
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    p.inAge = (p.inAge || 0) + dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    if (p.revealTimer > 0) p.revealTimer = Math.max(0, p.revealTimer - dt);
    if (p.attackAnimTimer > 0) p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt);
    if (p.superAnimTimer > 0) p.superAnimTimer = Math.max(0, p.superAnimTimer - dt);
    if (p.shieldTimer > 0) p.shieldTimer -= dt;
    if (p.buffTimer > 0) p.buffTimer -= dt;
    if (p.speedBuffTimer > 0) p.speedBuffTimer = Math.max(0, p.speedBuffTimer - dt);
    if (p.furyBuffTimer > 0) p.furyBuffTimer = Math.max(0, p.furyBuffTimer - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.slowTimer > 0) p.slowTimer -= dt;
    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (p.bossContactCd > 0) p.bossContactCd -= dt;
    if (p.quizCooldown > 0) p.quizCooldown = Math.max(0, p.quizCooldown - dt);

    // 개인 퀴즈 공부 보호막 타임아웃 체크
    if (p.studyBubble) {
      p.studyBubbleTimer -= dt;
      if (p.studyBubbleTimer <= 0) {
        this.answerPersonalQuiz(p.id, p.activePersonalQuiz ? p.activePersonalQuiz.quizId : null, -1);
      }
      return;
    }

    if (p.trapped || p.eliminated) return;

    if (p.blitzTimer > 0) {
      p.blitzTimer = Math.max(0, p.blitzTimer - dt);
      p.ammo = 3;
      if (p.isBot) p.ai.fireWait = 0;
    }
    if (p.ammo < 3) {
      const furyReload = p.furyBuffTimer > 0 ? 1.35 : 1.0;
      p.ammo = Math.min(3, p.ammo + (dt * furyReload) / (p.char.reloadTime * tempo.reloadMult));
    }

    const isBR = this.isPvp();
    p.outOfCombatTimer += dt;
    if (p.outOfCombatTimer >= (isBR ? HEAL_DELAY : HEAL_DELAY_RAID) && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (isBR ? HEAL_RATE : HEAL_RATE_RAID) * dt);
      p.wasRegening = true;
    } else {
      p.wasRegening = false;
    }

    if (p.knockback) {
      const kb = p.knockback;
      kb.el += dt;
      const t = Math.min(1, kb.el / kb.dur);
      const easeOut = 1 - Math.pow(1 - t, 3);
      p.x = kb.sx + (kb.tx - kb.sx) * easeOut;
      p.y = kb.sy + (kb.ty - kb.sy) * easeOut;
      p.z = Math.sin(t * Math.PI) * kb.ah;
      if (t >= 1) { p.z = 0; p.knockback = null; this._resolveTileCollision(p); }
      return;
    }

    if (this.stormInset > 14) {
      const ww = this.worldWidth || WORLD_WIDTH;
      const wh = this.worldHeight || WORLD_HEIGHT;
      const inStorm = p.x < TILE_SIZE + this.stormInset || p.x > ww - TILE_SIZE - this.stormInset
        || p.y < TILE_SIZE + this.stormInset || p.y > wh - TILE_SIZE - this.stormInset;
      if (inStorm) {
        p.stormTick -= dt;
        if (p.stormTick <= 0) {
          p.stormTick = 0.85;
          this.applyDamage(p, isBR ? 420 : 240, null);
        }
      }
    }

    if (p.pendingShots.length > 0) {
      for (const s of p.pendingShots) s.delay -= dt;
      const ready = p.pendingShots.filter((s) => s.delay <= 0);
      p.pendingShots = p.pendingShots.filter((s) => s.delay > 0);
      for (const s of ready) s.fn();
    }

    if (p.leap) {
      const lp = p.leap;
      lp.elapsed += dt;
      const t = Math.min(1, lp.elapsed / lp.duration);
      const easeLeap = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      p.x = lp.startX + (lp.targetX - lp.startX) * easeLeap;
      p.y = lp.startY + (lp.targetY - lp.startY) * easeLeap;
      p.z = Math.sin(t * Math.PI) * 95;
      if (t >= 1) {
        p.z = 0;
        p.leap = null;
        this._resolveTileCollision(p);
        this._breakCratesInRadius(p.x, p.y, lp.radius * 0.85);
        this.pushSfx('sup_imp_splash', null, p.id);
        this.eventsQueue.push({ k: 'sup_fx', fk: 'tsunami_crown', pid: p.id, x: Math.round(p.x), y: Math.round(p.y), r: lp.radius });
        this._blastRobots(p, p.x, p.y, lp.radius, lp.damage);
        if (isBR) {
          for (const other of this.players.values()) {
            if (!this._isFoe(p, other) || other.eliminated || other.trapped || other.studyBubble || this._isRoyaleTruce()) continue;
            if (Math.hypot(other.x - p.x, other.y - p.y) <= lp.radius + other.radius) {
              this.applyDamage(other, lp.damage, p, false, false, { sup: true, cast: lp.cast });
              if (!other.eliminated) {
                const ang = Math.atan2(other.y - p.y, other.x - p.x);
                const safe = this._findSafeLanding(other.x, other.y, other.x + Math.cos(ang) * 62, other.y + Math.sin(ang) * 62, other.radius);
                other.knockback = { sx: other.x, sy: other.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.3, ah: 48 };
              }
            }
          }
        }
        if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - p.x, this.boss.y - p.y) <= lp.radius + this.boss.radius) {
          this.applyDamage(this.boss, lp.damage, p, true, false, { sup: true, cast: lp.cast });
        }
        for (const m of this.minions) {
          if (!m.dead && Math.hypot(m.x - p.x, m.y - p.y) <= lp.radius + m.radius) {
            this.applyDamage(m, lp.damage, p, true, false, { sup: true, cast: lp.cast });
          }
        }
      }
      return;
    }

    if (p.dash) {
      const ds = p.dash;
      if (!ds.total) ds.total = Math.max(0.18, ds.remaining);
      ds.remaining -= dt;
      const prog = 1 - Math.max(0, ds.remaining / ds.total);
      const dashEase = 1.34 * (1 - 0.50 * prog);
      p.x += ds.vx * dashEase * dt;
      p.y += ds.vy * dashEase * dt;
      this._resolveTileCollision(p);
      if (isBR) {
        for (const other of this.players.values()) {
          if (!this._isFoe(p, other) || other.eliminated || other.trapped || other.studyBubble || ds.hitIds.has(other.id)) continue;
          if (Math.hypot(other.x - p.x, other.y - p.y) <= p.radius + other.radius + 14) {
            ds.hitIds.add(other.id);
            this.applyDamage(other, ds.damage, p, false, false, { sup: true, cast: ds.cast });
          }
        }
        for (const rb of this.robots) {
          if (!this._isRobotFoe(p, rb) || ds.hitIds.has(rb.id) || Math.hypot(rb.x - p.x, rb.y - p.y) > p.radius + rb.radius + 14) continue;
          ds.hitIds.add(rb.id);
          this._hurtRobot(rb, ds.damage, p);
        }
      }
      if (this.boss && !this.boss.dead && !ds.hitIds.has('boss')) {
        if (Math.hypot(this.boss.x - p.x, this.boss.y - p.y) <= p.radius + this.boss.radius + 14) {
          ds.hitIds.add('boss');
          this.applyDamage(this.boss, ds.damage, p, true, false, { sup: true, cast: ds.cast });
        }
      }
      if (ds.remaining <= 0) p.dash = null;
      return;
    }

    let speed = p.char.speed * tempo.moveMult;
    if (p.buffTimer > 0 || this.teamBuffTimer > 0) speed *= 1.15;
    if (p.speedBuffTimer > 0) speed *= 1.35;
    if (p.slowTimer > 0) speed *= 0.62;
    p.curSpeed = speed;

    const prevX = p.x;
    const prevY = p.y;

    if (p.isBot) {
      this._updateBotPlayer(p, dt, speed);
    } else {
      let mx = p.input.mx;
      let my = p.input.my;
      const mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; }
      const targetVx = mx * speed;
      const targetVy = my * speed;
      // 누르면 바로 출발하고 떼면 바로 멈춘다 (js/engine.js와 같은 값)
      const accelRate = mag > 0.05 ? 30 : 40;
      const mBlend = 1 - Math.exp(-accelRate * dt);
      p.moveVx = (p.moveVx || 0) + (targetVx - (p.moveVx || 0)) * mBlend;
      p.moveVy = (p.moveVy || 0) + (targetVy - (p.moveVy || 0)) * mBlend;
      if (Math.hypot(p.moveVx, p.moveVy) < 2 && mag < 0.05) { p.moveVx = 0; p.moveVy = 0; }
      p.x += p.moveVx * dt;
      p.y += p.moveVy * dt;
      this._resolveTileCollision(p);

      if (p.input.autoAim) {
        const smart = this._findSmartAim(p);
        p.aimAngle = smart.target ? smart.angle : (mag > 0.15 ? Math.atan2(my, mx) : p.aimAngle);
        if (p.input.fire) this._tryFireBasic(p, smart.angle, smart.dist);
        if (p.input.superReq) { p.input.superReq = false; this._tryCastSuper(p, smart.angle, smart.dist); }
      } else {
        p.aimAngle = p.input.aimAngle;
        if (p.input.fire) this._tryFireBasic(p, p.input.aimAngle, p.input.aimDist);
        if (p.input.superReq) { p.input.superReq = false; this._tryCastSuper(p, p.input.aimAngle, p.input.aimDist, true); }
      }
      if (!p.input.fire && p.input.autoFire && p.ammo >= 1 && p.fireCooldown <= 0) {
        const smart = this._findSmartAim(p);
        if (smart.target && smart.dist <= p.char.attackRange + 35) {
          p.aimAngle = smart.angle;
          this._tryFireBasic(p, smart.angle, smart.dist);
          // 연사의 남은 탄도 마우스 쪽이 아니라 자동으로 겨눈 적 쪽으로 나가게 한다
          p.burstAngle = smart.angle;
        }
      }
    }

    const movedDist = Math.hypot(p.x - prevX, p.y - prevY);
    p.stats.distanceMoved += movedDist;
    p.inBush = this._isInBush(p.x, p.y);
    p.animState = (p.trapped || p.studyBubble)
      ? 0
      : ((p.superAnimTimer > 0 || p.leap || p.dash)
        ? 3
        : (p.attackAnimTimer > 0 ? 2 : (movedDist > 0.35 ? 1 : 0)));
  }

  // 봇이 대상(보스·라이벌·상자) 둘레를 알맞은 거리로 도는 목표 지점.
  // 거리에 따라 방향이 끊김 없이 이어져서, 경계선에서 앞뒤로 떨리지 않는다.
  _orbitGoal(bot, tx, ty, ideal) {
    const dx = bot.x - tx;
    const dy = bot.y - ty;
    const d = Math.hypot(dx, dy) || 1;
    const out = Math.max(-1, Math.min(1, (ideal - d) / 90)); // 가까우면 +(물러남), 멀면 -(다가감)
    const side = bot.ai.strafeDir * Math.sqrt(1 - out * out);
    return {
      x: bot.x + ((dx * out - dy * side) / d) * 120,
      y: bot.y + ((dy * out + dx * side) / d) * 120
    };
  }

  // 봇 이동: 목표 쪽으로 속도를 부드럽게 바꾼다. edge는 피한 직후 다시 들어가지 않을 위험 구역.
  _steerBot(bot, goalX, goalY, speed, dt, edge) {
    const ai = bot.ai;
    const dx = goalX - bot.x;
    const dy = goalY - bot.y;
    const dist = Math.hypot(dx, dy);
    const want = dist > 14 ? speed * Math.min(1, dist / 45) : 0;
    let wx = dist > 0 ? (dx / dist) * want : 0;
    let wy = dist > 0 ? (dy / dist) * want : 0;
    if (edge) {
      const ex = bot.x - edge.x;
      const ey = bot.y - edge.y;
      const ed = Math.hypot(ex, ey) || 1;
      const inward = (wx * ex + wy * ey) / ed;
      if (inward < 0) { wx -= (ex / ed) * inward; wy -= (ey / ed) * inward; }
    }
    const k = 1 - Math.exp(-10 * dt);
    ai.vx = (ai.vx || 0) + (wx - (ai.vx || 0)) * k;
    ai.vy = (ai.vy || 0) + (wy - (ai.vy || 0)) * k;
    const oldX = bot.x;
    const oldY = bot.y;
    const push = Math.hypot(ai.vx, ai.vy) * dt;
    bot.x += ai.vx * dt;
    bot.y += ai.vy * dt;
    this._resolveTileCollision(bot);
    // 벽에 막히면 옆으로 비켜 가고, 오래 막히면 도는 방향을 바꾼다
    if (push > speed * dt * 0.3 && Math.hypot(bot.x - oldX, bot.y - oldY) < push * 0.35) {
      ai.blocked = (ai.blocked || 0) + dt;
      if (ai.blocked > 0.35) { ai.blocked = 0; ai.strafeDir *= -1; ai.strafeTimer = 1.5; }
      const sidestep = Math.atan2(ai.vy, ai.vx) + ai.strafeDir * 1.35;
      bot.x += Math.cos(sidestep) * speed * 0.85 * dt;
      bot.y += Math.sin(sidestep) * speed * 0.85 * dt;
      this._resolveTileCollision(bot);
    } else {
      ai.blocked = 0;
    }
  }

  _updateBotPlayer(bot, dt, speed) {
    bot.ai.strafeTimer -= dt;
    if (bot.ai.strafeTimer <= 0) {
      bot.ai.strafeDir *= -1;
      bot.ai.strafeTimer = 1.5 + Math.random() * 1.5;
      bot.ai.alertness = Math.random();
    }
    if (bot.ai.fireWait > 0) bot.ai.fireWait -= dt;

    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    let goalX = this.boss ? this.boss.x : ww / 2;
    let goalY = this.boss ? this.boss.y : wh / 2;
    let urgent = false;
    let dodging = false;
    let dangerEdge = null;

    if (bot.ai.alertness < 0.62) {
      for (const tg of this.telegraphs) {
        if (tg.elapsed < bot.ai.dodgeDelay) continue;
        const d = Math.hypot(bot.x - tg.x, bot.y - tg.y);
        if (d < tg.radius + 20) {
          const ang = Math.atan2(bot.y - tg.y, bot.x - tg.x);
          goalX = bot.x + Math.cos(ang) * 140;
          goalY = bot.y + Math.sin(ang) * 140;
          urgent = true;
          dodging = true;
          break;
        }
        if (d < tg.radius + 75) dangerEdge = tg;
      }
    }

    if (this.isTeamMode()) {
      const g = this._teamBotGoal(bot);
      goalX = g.x;
      goalY = g.y;
      urgent = true;
    }

    if (!urgent && this.isBattleRoyale()) {
      const safeMargin = TILE_SIZE + this.stormInset + 95;
      // 독구름에서 한번 나오기 시작하면 조금 더 안쪽까지 나온 뒤에 다른 행동을 한다
      const gasMargin = safeMargin + (bot.ai.leavingGas ? 50 : 0);
      const nearGas = bot.x < gasMargin || bot.x > ww - gasMargin || bot.y < gasMargin || bot.y > wh - gasMargin;
      bot.ai.leavingGas = nearGas;
      const isSafePt = (px, py) => px >= safeMargin - 35 && px <= ww - safeMargin + 35 && py >= safeMargin - 35 && py <= wh - safeMargin + 35;

      if (nearGas) {
        goalX = ww / 2 + bot.ai.strafeDir * 70;
        goalY = wh / 2;
      } else {
        let bestStar = null;
        let bestStarD = 360;
        for (const pk of this.pickups) {
          if (pk.kind !== 'power_star' || pk.collected || !isSafePt(pk.x, pk.y)) continue;
          const d = Math.hypot(pk.x - bot.x, pk.y - bot.y);
          if (d < bestStarD) { bestStarD = d; bestStar = pk; }
        }
        let nearRival = null;
        let nearRivalD = Infinity;
        let nearRivalScore = Infinity;
        for (const a of this.players.values()) {
          if (a.id === bot.id || a.eliminated || a.trapped || a.studyBubble || this._isRoyaleTruce()) continue;
          if (!this._isVisibleToPlayer(a, bot)) continue;
          const d = Math.hypot(a.x - bot.x, a.y - bot.y);
          // 싸우던 상대를 조금 더 가깝게 쳐서, 비슷한 거리의 두 상대 사이에서 왔다 갔다 하지 않게 한다
          const score = d - (a.id === bot.ai.rivalId ? 45 : 0);
          if (score < nearRivalScore) { nearRivalScore = score; nearRivalD = d; nearRival = a; }
        }
        bot.ai.rivalId = nearRival ? nearRival.id : null;
        const engageD = bot.ai.engaged ? 345 : 290;
        bot.ai.engaged = !!nearRival && nearRivalD <= engageD;
        const fever = this._feverGoal(bot);
        if (fever && bot.hp / bot.maxHp > 0.4) {
          goalX = fever.x;
          goalY = fever.y;
        } else if (bestStar && (!nearRival || nearRivalD > 190)) {
          goalX = bestStar.x;
          goalY = bestStar.y;
        } else if (nearRival && bot.hp / bot.maxHp < 0.30 && nearRivalD < 320) {
          const away = Math.atan2(bot.y - nearRival.y, bot.x - nearRival.x);
          goalX = Math.max(safeMargin, Math.min(ww - safeMargin, bot.x + Math.cos(away) * 190));
          goalY = Math.max(safeMargin, Math.min(wh - safeMargin, bot.y + Math.sin(away) * 190));
        } else if (!bot.ai.engaged) {
          let bestCrate = null;
          let bestCrateD = 480;
          for (const key of this.crateHpMap.keys()) {
            const [cs, rs] = key.split(',');
            const cx = (Number(cs) + 0.5) * TILE_SIZE;
            const cy = (Number(rs) + 0.5) * TILE_SIZE;
            if (!isSafePt(cx, cy)) continue;
            const d = Math.hypot(cx - bot.x, cy - bot.y);
            if (d < bestCrateD) { bestCrateD = d; bestCrate = { x: cx, y: cy }; }
          }
          if (bestCrate) {
            const idealD = Math.min(145, bot.char.attackRange * 0.65);
            const g = this._orbitGoal(bot, bestCrate.x, bestCrate.y, idealD + 20);
            goalX = g.x;
            goalY = g.y;
          } else {
            const angC = Math.atan2(wh / 2 - bot.y, ww / 2 - bot.x) + bot.ai.strafeDir * 0.55;
            goalX = bot.x + Math.cos(angC) * 180;
            goalY = bot.y + Math.sin(angC) * 180;
          }
        } else {
          const ideal = Math.max(150, bot.char.attackRange * 0.72);
          const g = this._orbitGoal(bot, nearRival.x, nearRival.y, ideal + 45);
          goalX = g.x;
          goalY = g.y;
        }
      }
      urgent = true;
    }

    if (!urgent) {
      let trappedFriend = null;
      let minD = Infinity;
      for (const a of this.players.values()) {
        if (a.trapped) {
          const d = Math.hypot(a.x - bot.x, a.y - bot.y);
          if (d < minD) { minD = d; trappedFriend = a; }
        }
      }
      if (trappedFriend) {
        goalX = trappedFriend.x;
        goalY = trappedFriend.y;
      } else if (this.boss && !this.boss.dead) {
        const ideal = Math.max(190, bot.char.attackRange * 0.78);
        const g = this._orbitGoal(bot, this.boss.x, this.boss.y, ideal + 50);
        goalX = g.x;
        goalY = g.y;
      }
    }

    this._steerBot(bot, goalX, goalY, speed, dt, dodging ? null : dangerEdge);

    const smart = this._findSmartAim(bot);
    if (smart.target) {
      bot.aimAngle = smart.angle;
      const td = Math.hypot(smart.target.x - bot.x, smart.target.y - bot.y);
      if (bot.superCharge >= 100 && !smart.target.isCrate && !smart.target.isRobot && td <= bot.char.superRange + 30) {
        this._tryCastSuper(bot, smart.angle, td);
      } else if (bot.ai.fireWait <= 0 && td <= bot.char.attackRange + 30 && bot.ammo >= 1) {
        this._tryFireBasic(bot, smart.angle, td);
        bot.ai.fireWait = (this.isPvp() ? 0.55 : 0.65) + Math.random() * 0.45;
      }
    }
  }

  // 쇼다운 시작 직후, 서로 공격할 수 없는 시간인지
  _isRoyaleTruce() {
    return this.royaleTruce > 0 && this.isBattleRoyale();
  }

  _findSmartAim(p) {
    if (this.isTeamMode() && p.char.id === 'bloom') {
      const hurt = this._findHurtAlly(p, 0.55);
      if (hurt) return hurt;
    }
    if (this.isPvp()) {
      let best = null;
      let minD = Infinity;
      const truce = this._isRoyaleTruce(); // 공격 금지 시간에는 상대 대신 상자를 겨눈다
      for (const a of this.players.values()) {
        if (truce || !this._isFoe(p, a) || a.eliminated || a.trapped || a.studyBubble || a.leap) continue;
        if (!this._isVisibleToPlayer(a, p)) continue;
        const d = Math.hypot(a.x - p.x, a.y - p.y);
        if (d < minD) { minD = d; best = a; }
      }
      // 사거리 안에 상대가 없으면 가까이 서 있는 상대 로봇을 겨눈다
      if (!best || minD > p.char.attackRange) {
        let bot = null;
        let botD = p.char.attackRange + 10;
        for (const rb of this.robots) {
          if (truce || !this._isRobotFoe(p, rb)) continue;
          const d = Math.hypot(rb.x - p.x, rb.y - p.y);
          if (d < botD) { botD = d; bot = rb; }
        }
        if (bot) return { angle: Math.atan2(bot.y - p.y, bot.x - p.x), dist: Math.min(p.char.attackRange, botD), target: bot };
      }
      if (best && minD <= p.char.attackRange + 130) {
        return { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.min(p.char.attackRange, minD), target: best };
      }
      let bestCrate = null;
      let bestCrateD = this.isTeamMode() && p.isBot ? 130 : p.char.attackRange + 55; // 팀전 봇은 길을 막은 상자만 부순다
      for (const key of this.crateHpMap.keys()) {
        const [cs, rs] = key.split(',');
        const cx = (Number(cs) + 0.5) * TILE_SIZE;
        const cy = (Number(rs) + 0.5) * TILE_SIZE;
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < bestCrateD) { bestCrateD = d; bestCrate = { x: cx, y: cy, isCrate: true }; }
      }
      if (bestCrate) {
        return { angle: Math.atan2(bestCrate.y - p.y, bestCrate.x - p.x), dist: Math.min(p.char.attackRange, bestCrateD), target: bestCrate };
      }
      if (best) return { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.min(p.char.attackRange, minD), target: best };
      return { angle: p.aimAngle, dist: p.char.attackRange * 0.72, target: null };
    }

    if (p.char.id === 'bloom') {
      const hurt = this._findHurtAlly(p, 0.68);
      if (hurt) return hurt;
    }
    let best = null;
    let minD = Infinity;
    for (const m of this.minions) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < minD && d < p.char.attackRange + 80) { minD = d; best = m; }
    }
    if (this.boss && !this.boss.dead) {
      const d = Math.hypot(this.boss.x - p.x, this.boss.y - p.y);
      if (!best || d < minD + 80) { minD = d; best = this.boss; }
    }
    if (best) return { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.min(p.char.attackRange, minD), target: best };
    return { angle: p.aimAngle, dist: p.char.attackRange * 0.72, target: null };
  }

  // 블룸이 회복시킬, 사거리 안의 가장 많이 다친 같은 편
  _findHurtAlly(p, lowR) {
    let best = null;
    for (const a of this.players.values()) {
      if (a.id === p.id || a.team !== p.team || a.eliminated || a.trapped || a.studyBubble) continue;
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d <= p.char.attackRange + 30 && a.hp / a.maxHp < lowR) { lowR = a.hp / a.maxHp; best = a; }
    }
    return best ? { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.hypot(best.x - p.x, best.y - p.y), target: best } : null;
  }

  _getDamageMult(p) {
    if (this.isTeamMode()) {
      let mult = TEAM_POWER[this.settings.gameMode][p.char.id] || 1;
      if (p.buffTimer > 0) mult *= 1.15;
      if (p.furyBuffTimer > 0) mult *= 1.35;
      return p.isBot ? mult * 0.88 : mult;
    }
    if (this.isBattleRoyale()) {
      let mult = 1.0 + (p.powerStars || 0) * 0.10;
      if (p.buffTimer > 0) mult += 0.15;
      if (p.furyBuffTimer > 0) mult += 0.35;
      if (p.isBot) mult *= 0.88;
      return mult * (ROYALE_POWER[p.char.id] || 1);
    }
    let mult = 1.0 + this.teamPowerBonus;
    if (p.buffTimer > 0 || this.teamBuffTimer > 0) mult += 0.22;
    if (p.isBot) mult *= 0.65;
    return mult;
  }

  _tryFireBasic(p, angle, targetDist) {
    if (p.fireCooldown > 0 || p.ammo < 1 || p.leap || p.dash) return;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    p.ammo -= 1;
    p.burstAngle = null;
    const blitz = p.blitzTimer > 0;
    p.fireCooldown = blitz ? BLITZ.gap[p.char.id] : 0.54;
    if (blitz) p.ammo = 3;
    p.revealTimer = Math.max(p.revealTimer || 0, 1.15);
    p.aimAngle = angle;

    const dmgScale = this._getDamageMult(p);
    const bSpd = tempo.bulletMult;
    const id = p.char.id;
    p.attackAnimTimer = Math.max(p.attackAnimTimer || 0, id === 'spark' ? 0.66 : (id === 'dash' ? 0.60 : 0.54));
    p.animState = p.superAnimTimer > 0 ? 3 : 2;
    if (!p.isBot) this.pushSfx(`shoot_${id}`, p.id);

    const emitMuzzle = (ang, col, size) => {
      if ((!p.isBot && this.eventsQueue.length < MAX_EVENTS_PER_SNAP) || this.eventsQueue.length < 22) {
        this.eventsQueue.push({
          k: 'mf', pid: p.id,
          x: Math.round(p.x + Math.cos(ang) * (p.radius + 9)),
          y: Math.round(p.y + Math.sin(ang) * (p.radius + 9)),
          a: toDeg(ang), c: col, s: Math.round(size)
        });
      }
    };

    if (id === 'splash') {
      emitMuzzle(angle, '#7dd3fc', 24);
      for (let i = 0; i < 5; i++) {
        const a = angle - 0.22 + (0.44 * i) / 4;
        this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, angle: a, speed: 550 * bSpd, range: p.char.attackRange, radius: 9.5, damage: Math.round(350 * dmgScale), color: '#38bdf8', glow: '#bae6fd', superGain: 7, shape: 'droplet', easing: 'out' });
      }
    } else if (id === 'spark') {
      for (let i = 0; i < 3; i++) {
        p.pendingShots.push({
          delay: i * 0.1,
          fn: () => {
            if (p.trapped || p.studyBubble) return;
            const a = (p.burstAngle ?? p.aimAngle) + (Math.random() - 0.5) * 0.04;
            emitMuzzle(a, '#fef08a', 17);
            this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20, angle: a, speed: 650 * bSpd, range: p.char.attackRange, radius: 8, damage: Math.round(410 * dmgScale), color: '#fbbf24', glow: '#fef08a', superGain: 10, shape: 'star', easing: 'in' });
          }
        });
      }
    } else if (id === 'bloom') {
      emitMuzzle(angle, '#fbcfe8', 21);
      const bloomBaseDmg = this.isBattleRoyale() ? 780 : 620;
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 20, y: p.y + Math.sin(angle) * 20, angle, speed: 520 * bSpd, range: p.char.attackRange, radius: 15, damage: Math.round(bloomBaseDmg * dmgScale), healAlly: p.isBot ? 380 : 620, pierceAllies: true, color: '#f472b6', glow: '#fbcfe8', superGain: 16, shape: 'petal', easing: 'out' });
    } else if (id === 'dash') {
      for (let i = 0; i < 2; i++) {
        p.pendingShots.push({
          delay: i * 0.12,
          fn: () => {
            if (p.trapped || p.studyBubble) return;
            const a = p.burstAngle ?? p.aimAngle;
            emitMuzzle(a, '#6ee7b7', 20);
            this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, angle: a, speed: 600 * bSpd, range: p.char.attackRange, radius: 13, damage: Math.round(480 * dmgScale), color: '#34d399', glow: '#a7f3d0', superGain: 14, shape: 'crescent', easing: 'out' });
          }
        });
      }
    } else if (id === 'popo') {
      emitMuzzle(angle, '#c4b5fd', 18);
      const dist = Math.max(85, Math.min(p.char.attackRange, targetDist || p.char.attackRange * 0.72));
      this.lobbed.push({
        id: `lb_${this.nextId++}`, owner: p, kind: 'paint',
        startX: p.x, startY: p.y, targetX: p.x + Math.cos(angle) * dist, targetY: p.y + Math.sin(angle) * dist,
        elapsed: 0, duration: 0.62, arcHeight: 75, radius: 78,
        impactDamage: Math.round(460 * dmgScale), zoneDps: Math.round(145 * dmgScale), zoneDuration: 2.3,
        color: '#a78bfa', superGain: blitz ? 0 : 13
      });
    } else if (id === 'volt') {
      emitMuzzle(angle, '#fdba74', 21);
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 22, y: p.y + Math.sin(angle) * 22, angle, speed: 580 * bSpd, range: p.char.attackRange, radius: 14, damage: Math.round(1000 * dmgScale), color: '#f59e0b', glow: '#fed7aa', superGain: 22, shape: 'gear', easing: 'out' });
    }
  }

  // aimed: 학생이 자리를 직접 겨눴는지 (볼트의 로봇만 구분한다)
  _tryCastSuper(p, angle, targetDist, aimed = false) {
    if (p.superCharge < 100 || p.leap || p.dash) return;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    p.superCharge = 0;
    p.revealTimer = Math.max(p.revealTimer || 0, 1.35);
    p.aimAngle = angle;

    const dmgScale = this._getDamageMult(p) * (this.isPvp() ? 1 : RAID_SUPER_BOOST);
    const bSpd = tempo.bulletMult;
    const id = p.char.id;
    // 이번 필살기가 준 피해·회복을 모두 더해 쓴 학생에게 보여 준다
    const cast = p.isBot ? null : { id: this.nextId++, to: p.id, dmg: 0, heal: 0, hits: new Set() };
    p.superAnimTimer = Math.max(p.superAnimTimer || 0, id === 'splash' ? 0.96 : (id === 'dash' ? 0.84 : 0.90));
    p.animState = 3;
    const superNames = { splash: '쓰나미 대점프', spark: '별빛 메가 캐논', bloom: '생명의 별빛 꽃밭', dash: '초음속 질풍 베기', popo: '무지개 페인트 폭격', volt: '너트 출동' };
    this.pushSfx(`super_${id}`, null, p.id);
    this.eventsQueue.push({
      k: 'sfx_cast', ch: id, x: Math.round(p.x), y: Math.round(p.y), a: toDeg(angle),
      c: p.char.color, ac: p.char.accent, nm: p.name, sn: superNames[id] || '궁극기', em: p.char.emoji, pid: p.id
    });
    this.eventsQueue.push({
      k: 'mf', pid: p.id,
      x: Math.round(p.x + Math.cos(angle) * (p.radius + 10)),
      y: Math.round(p.y + Math.sin(angle) * (p.radius + 10)),
      a: toDeg(angle), c: '#fde047', s: 28
    });

    if (id === 'splash') {
      const dist = Math.min(p.char.superRange, targetDist || 250);
      const safe = this._findSafeLanding(p.x, p.y, p.x + Math.cos(angle) * dist, p.y + Math.sin(angle) * dist, p.radius);
      p.leap = { startX: p.x, startY: p.y, targetX: safe.x, targetY: safe.y, elapsed: 0, duration: 0.56, radius: p.char.superRadius, damage: Math.round(1550 * dmgScale), cast };
    } else if (id === 'spark') {
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 28, y: p.y + Math.sin(angle) * 28, angle, speed: 860 * bSpd, range: p.char.superRange + 50, radius: 34, damage: Math.round(1620 * dmgScale), color: '#f59e0b', glow: '#fef08a', pierceEnemies: true, breaksCrates: true, superGain: 0, shape: 'laser', easing: 'in', cast });
    } else if (id === 'bloom') {
      const dist = Math.min(p.char.superRange, targetDist || 120);
      this.lobbed.push({
        id: `lb_${this.nextId++}`, owner: p, kind: 'heal_garden', isSuper: true, cast,
        startX: p.x, startY: p.y,
        targetX: Math.max(80, Math.min((this.worldWidth || WORLD_WIDTH) - 80, p.x + Math.cos(angle) * dist)),
        targetY: Math.max(80, Math.min((this.worldHeight || WORLD_HEIGHT) - 80, p.y + Math.sin(angle) * dist)),
        elapsed: 0, duration: 0.48, arcHeight: 85, radius: 150,
        zoneDuration: this.isPvp() ? 5.5 : RAID_GARDEN_SEC,
        healPerSec: Math.round((p.isBot ? 220 : 420) * (this.isPvp() ? 1 : RAID_SUPER_BOOST * RAID_GARDEN_HEAL)), color: '#f472b6'
      });
    } else if (id === 'dash') {
      p.dash = { vx: Math.cos(angle) * 900 * tempo.moveMult, vy: Math.sin(angle) * 900 * tempo.moveMult, remaining: 0.28, damage: Math.round(1020 * dmgScale), hitIds: new Set(), cast };
      p.buffTimer = Math.max(p.buffTimer, 4.0);
      p.magnetTimer = Math.max(p.magnetTimer || 0, 4.2);
    } else if (id === 'popo') {
      const dist = Math.min(p.char.superRange, targetDist || 260);
      const cx = p.x + Math.cos(angle) * dist;
      const cy = p.y + Math.sin(angle) * dist;
      const colors = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7'];
      [[0, 0], [-70, -45], [70, -45], [-65, 55], [65, 55]].forEach(([ox, oy], idx) => {
        this.lobbed.push({
          id: `lb_${this.nextId++}`, owner: p, kind: 'paint', isSuper: true, cast,
          startX: p.x, startY: p.y, targetX: cx + ox, targetY: cy + oy,
          elapsed: 0, duration: 0.52 + idx * 0.06, arcHeight: 112, radius: 82,
          impactDamage: Math.round(420 * dmgScale), zoneDps: Math.round(155 * dmgScale), zoneDuration: 3.0,
          color: colors[idx], superGain: 0
        });
      });
    } else if (id === 'volt') {
      // 직접 겨눴으면 그 자리에, 자동 조준이면 상대에게 붙지 않게 나와 상대 사이에 세운다
      const want = aimed ? (targetDist || 160) : (targetDist || 230) - 130;
      const dist = Math.max(56, Math.min(p.char.superRange, want));
      const safe = this._findSafeLanding(p.x, p.y, p.x + Math.cos(angle) * dist, p.y + Math.sin(angle) * dist, ROBOT.radius);
      this.lobbed.push({
        id: `lb_${this.nextId++}`, owner: p, kind: 'robot', isSuper: true, cast,
        startX: p.x, startY: p.y, targetX: safe.x, targetY: safe.y,
        elapsed: 0, duration: 0.46, arcHeight: 92, radius: 46,
        shotDamage: Math.round(ROBOT.damage * dmgScale), color: p.char.color
      });
    }
  }

  // ===== 볼트의 로봇 '너트' =====
  // owner(보스는 null)의 공격이 이 로봇에게 통하는지
  _isRobotFoe(owner, rb) {
    if (rb.dead) return false;
    return owner ? this.isPvp() && this._isFoe(owner, rb.owner) : !this.isPvp();
  }

  _landRobot(lb) {
    const owner = lb.owner;
    if (!owner || this.players.get(owner.id) !== owner || (owner.eliminated && this.isBattleRoyale())) return;
    // 한 사람이 1대만 세운다. 새로 세우면 먼저 있던 로봇은 사라진다
    for (const old of this.robots) if (old.owner === owner) this._endRobot(old, false);
    this.robots = this.robots.filter((rb) => !rb.dead);
    const sec = this.isPvp() ? ROBOT.sec : ROBOT.secRaid;
    this.robots.push({
      id: `rb_${this.nextId++}`, isRobot: true, owner, cast: lb.cast,
      x: lb.targetX, y: lb.targetY, radius: ROBOT.radius, hp: ROBOT.hp, maxHp: ROBOT.hp,
      timer: sec, maxTimer: sec, fireCd: 0.3, shots: 0, damage: lb.shotDamage,
      angle: Math.atan2(lb.targetY - lb.startY, lb.targetX - lb.startX), dead: false
    });
    this.eventsQueue.push({ k: 'sup_fx', fk: 'robot_land', pid: owner.id, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius, c: owner.char.color });
    this.pushSfx('sup_imp_volt', null, owner.id);
  }

  // broken: 상대가 부쉈는지 (아니면 시간이 다 되어 돌아간다)
  _endRobot(rb, broken) {
    if (rb.dead) return;
    rb.dead = true;
    this.eventsQueue.push({ k: 'rb_end', pid: rb.owner.id, x: Math.round(rb.x), y: Math.round(rb.y), b: broken ? 1 : 0 });
    this.pushSfx(broken ? 'robot_break' : 'robot_leave', null, rb.owner.id);
  }

  _hurtRobot(rb, dmg, attacker, info = null) {
    if (rb.dead || dmg <= 0 || (this.endDelay && this.isPvp()) || this._isRoyaleTruce()) return;
    rb.hp -= dmg;
    const ang = info && typeof info.angle === 'number' ? info.angle : (attacker ? Math.atan2(rb.y - attacker.y, rb.x - attacker.x) : 0);
    if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
      const mine = attacker && !attacker.isBot;
      const ev = {
        k: mine ? 'hit' : 'sw', rb: rb.id,
        x: Math.round(rb.x - Math.cos(ang) * rb.radius * 0.55), y: Math.round(rb.y - Math.sin(ang) * rb.radius * 0.55), a: toDeg(ang),
        c: attacker ? attacker.char.accent : '#fb7185', d: dmg, big: dmg >= 850 ? 1 : 0, tb: 0
      };
      if (mine) { ev.to = attacker.id; ev.ch = attacker.char.id; }
      this.eventsQueue.push(ev);
    }
    if (rb.hp <= 0) this._endRobot(rb, true);
  }

  // 둥근 범위 공격이 로봇에게 주는 피해
  _blastRobots(owner, x, y, radius, dmg) {
    for (const rb of this.robots) {
      if (this._isRobotFoe(owner, rb) && Math.hypot(rb.x - x, rb.y - y) <= radius + rb.radius) this._hurtRobot(rb, dmg, owner);
    }
  }

  // 두 자리 사이에 탄을 막는 벽이나 상자가 없는지
  _isClearShot(x1, y1, x2, y2) {
    const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 16);
    for (let i = 1; i < n; i++) {
      const t = this._getTile(Math.floor((x1 + (x2 - x1) * i / n) / TILE_SIZE), Math.floor((y1 + (y2 - y1) * i / n) / TILE_SIZE));
      if (t === TILE.WALL || t === TILE.CRATE) return false;
    }
    return true;
  }

  // 로봇이 쏠 상대: 사거리 안에서 가장 가깝고, 사이에 벽이 없는 상대
  _robotTarget(rb) {
    let best = null;
    let bestD = ROBOT.range;
    const look = (t) => {
      const d = Math.hypot(t.x - rb.x, t.y - rb.y) - (t.radius || 0);
      if (d < bestD && this._isClearShot(rb.x, rb.y, t.x, t.y)) { bestD = d; best = t; }
    };
    if (this.isPvp()) {
      if (this._isRoyaleTruce()) return null;
      for (const a of this.players.values()) {
        if (!this._isFoe(rb.owner, a) || a.eliminated || a.trapped || a.studyBubble || a.leap) continue;
        // 수풀에 숨은 상대는 주인이나 로봇 가까이에 있을 때만 알아본다
        if (this._isVisibleToPlayer(a, rb.owner) || Math.hypot(a.x - rb.x, a.y - rb.y) <= 135) look(a);
      }
      for (const o of this.robots) if (this._isRobotFoe(rb.owner, o)) look(o);
    } else {
      for (const m of this.minions) if (!m.dead) look(m);
      if (this.boss && !this.boss.dead) look(this.boss);
    }
    return best;
  }

  _updateRobots(dt) {
    if (!this.robots.length) return;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    const edge = TILE_SIZE + this.stormInset;
    for (const rb of this.robots) {
      if (rb.dead) continue;
      rb.timer -= dt;
      if (rb.timer <= 0 || (rb.owner.eliminated && this.isBattleRoyale())) { this._endRobot(rb, false); continue; }
      if (this.stormInset > 14 && (rb.x < edge || rb.x > ww - edge || rb.y < edge || rb.y > wh - edge)) {
        rb.hp -= rb.maxHp * 0.2 * dt;
        if (rb.hp <= 0) { this._endRobot(rb, true); continue; }
      }
      rb.fireCd -= dt;
      if (rb.fireCd > 0) continue;
      const target = this._robotTarget(rb);
      if (!target) { rb.fireCd = 0.12; continue; }
      rb.fireCd = ROBOT.fireSec * tempo.reloadMult;
      rb.shots += 1;
      rb.angle = Math.atan2(target.y - rb.y, target.x - rb.x);
      this._spawnProjectile({ owner: rb.owner, team: 'blue', x: rb.x + Math.cos(rb.angle) * 20, y: rb.y + Math.sin(rb.angle) * 20, angle: rb.angle, speed: 600 * tempo.bulletMult, range: ROBOT.range + 40, radius: 9, damage: rb.damage, color: '#22d3ee', glow: '#cffafe', superGain: 0, shape: 'bolt', cast: rb.cast, rb: true });
    }
    this.robots = this.robots.filter((rb) => !rb.dead);
  }

  _releaseProjectile(p) {
    p.owner = null;
    p.cast = null;
    p.hitIds.clear();
    p.healedIds.clear();
    if (this._projPool.length < MAX_PROJECTILES + 40) this._projPool.push(p);
  }

  _spawnProjectile(opts) {
    // 30명 난전 투사체 폭주 방지: 보스 탄막은 항상 우선 보장, 아군 투사체는 상한 적용!
    if (opts.team === 'blue') {
      if (this.projectiles.length >= MAX_ALLY_PROJECTILES) {
        let evictIdx = -1;
        for (let i = 0; i < this.projectiles.length; i++) {
          const cur = this.projectiles[i];
          if (cur.team === 'blue' && !cur.pierceEnemies) { evictIdx = i; break; }
        }
        if (evictIdx === -1) return;
        const old = this.projectiles[evictIdx];
        this.projectiles.splice(evictIdx, 1);
        this._releaseProjectile(old);
      }
    } else if (this.projectiles.length >= MAX_PROJECTILES + 40) {
      return;
    }

    // 별빛 난사로 쏜 탄은 궁극기를 채우지 않는다. 난사가 궁극기로 끝없이 이어지는 것을 막는다
    const gain = opts.owner && opts.owner.blitzTimer > 0 ? 0 : (opts.superGain ?? 10);
    let proj = this._projPool.pop();
    if (proj) {
      proj.id = this.nextId++;
      proj.owner = opts.owner;
      proj.ownerId = opts.owner ? opts.owner.id : null;
      proj.team = opts.team;
      proj.x = opts.x; proj.y = opts.y;
      proj.vx = Math.cos(opts.angle) * opts.speed;
      proj.vy = Math.sin(opts.angle) * opts.speed;
      proj.angle = opts.angle; proj.distTraveled = 0; proj.range = opts.range;
      proj.radius = opts.radius || 9; proj.damage = opts.damage || 300;
      proj.healAlly = opts.healAlly || 0; proj.slowHit = opts.slowHit || 0;
      proj.pierceEnemies = !!opts.pierceEnemies; proj.pierceAllies = !!opts.pierceAllies; proj.breaksCrates = !!opts.breaksCrates;
      proj.color = opts.color; proj.glow = opts.glow; proj.superGain = gain; proj.shape = opts.shape || 'orb';
      proj.easing = opts.easing || 'linear';
      proj.cast = opts.cast || null;
      proj.rb = !!opts.rb; // 로봇이 쏜 탄
      proj.hitIds.clear(); proj.healedIds.clear(); proj.dead = false;
    } else {
      proj = {
        id: this.nextId++,
        owner: opts.owner,
        ownerId: opts.owner ? opts.owner.id : null,
        team: opts.team,
        x: opts.x, y: opts.y,
        vx: Math.cos(opts.angle) * opts.speed,
        vy: Math.sin(opts.angle) * opts.speed,
        angle: opts.angle, distTraveled: 0, range: opts.range,
        radius: opts.radius || 9, damage: opts.damage || 300,
        healAlly: opts.healAlly || 0, slowHit: opts.slowHit || 0,
        pierceEnemies: !!opts.pierceEnemies, pierceAllies: !!opts.pierceAllies, breaksCrates: !!opts.breaksCrates,
        color: opts.color, glow: opts.glow, superGain: gain, shape: opts.shape || 'orb',
        easing: opts.easing || 'linear',
        cast: opts.cast || null,
        rb: !!opts.rb,
        hitIds: new Set(), healedIds: new Set(), dead: false
      };
    }
    this.projectiles.push(proj);
  }

  // 쓰러지는 모습이 끝날 때까지 기다렸다가 경기를 끝낸다
  _queueEnd(delay, fn) {
    if (!this.endDelay) this.endDelay = { timer: delay, fn };
  }

  applyDamage(target, amount, attacker, isBossUnit = false, bypassShield = false, hitInfo = null) {
    if (!target || target.dead || target.trapped || target.eliminated) return;
    if (this.endDelay && this.isPvp()) return; // 승부가 정해진 뒤에는 더 다치지 않는다
    const isSuper = !!(hitInfo && hitInfo.sup); // 궁극기 직격
    if (attacker && attacker !== target && this._isRoyaleTruce()) return;
    if (!isBossUnit && (target.leap || target.studyBubble)) return;

    let dmg = amount;
    if (!isBossUnit && !bypassShield) {
      if (target.shieldTimer > 0) dmg = Math.round(dmg * 0.45);
      else if (target.buffTimer > 0 || this.teamBuffTimer > 0) dmg = Math.round(dmg * 0.78);
    }
    if (dmg <= 0) return;

    if (hitInfo && hitInfo.cast) this._logCast(hitInfo.cast, dmg, 0, target);
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 0.08;
    if (!isBossUnit) target.outOfCombatTimer = 0;

    // 접촉면 좌표 + 정수 각도(도) + 무기 ID 계산 (클라이언트 로컬에서 파티클·플래시·데미지 숫자 생성!)
    const hAng = (hitInfo && typeof hitInfo.angle === 'number')
      ? hitInfo.angle
      : (attacker ? Math.atan2(target.y - attacker.y, target.x - attacker.x) : 0);
    const hx = (hitInfo && !isSuper && typeof hitInfo.x === 'number') // 궁극기는 맞은 상대의 몸에서 터진다
      ? hitInfo.x
      : (target.x - Math.cos(hAng) * (target.radius || 20) * 0.55);
    const hy = (hitInfo && !isSuper && typeof hitInfo.y === 'number') // 궁극기는 맞은 상대의 몸에서 터진다
      ? hitInfo.y
      : (target.y - Math.sin(hAng) * (target.radius || 20) * 0.55);
    const wId = (hitInfo && hitInfo.charId) || (attacker && attacker.char ? attacker.char.id : '');
    const isHeavy = bypassShield || isSuper || dmg >= 850;
    const tb = target === this.boss ? 1 : 0;
    const mid = (isBossUnit && !tb) ? target.id : 0;
    const swCol = bypassShield ? '#4ade80' : (attacker && attacker.char ? attacker.char.accent : '#fde047');

    if (attacker && attacker.stats) {
      attacker.stats.damageDealt += dmg;
      const byRobot = !!(hitInfo && hitInfo.rb);
      if (!attacker.isBot && !byRobot) {
        // 같은 스냅샷 내 동일 유저의 연타(샷건 5발 등)는 1개 이벤트로 합산해 대역폭 절감!
        const key = `${attacker.id}:${tb ? 'b' : mid}`;
        const prev = this._tickHitByAttacker.get(key);
        if (prev) {
          prev.d += dmg;
          if (isHeavy) prev.big = 1;
          if (isSuper) prev.sp = 1;
        } else if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
          const ev = {
            k: 'hit', x: Math.round(hx), y: Math.round(hy), a: toDeg(hAng),
            ch: wId, to: attacker.id, c: swCol, d: dmg, big: isHeavy ? 1 : 0, tb
          };
          if (mid) ev.mid = mid;
          if (isSuper) ev.sp = 1;
          this.eventsQueue.push(ev);
          this._tickHitByAttacker.set(key, ev);
        }
      } else if (tb) {
        // 봇 보스 타격은 1스냅샷당 1개 이벤트로 합산!
        if (this._tickBotBossSw) {
          this._tickBotBossSw.d += dmg;
          if (isHeavy) this._tickBotBossSw.big = 1;
        } else if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
          const ev = {
            k: 'sw', x: Math.round(hx), y: Math.round(hy), a: toDeg(hAng),
            c: swCol, d: dmg, big: isHeavy ? 1 : 0, tb: 1
          };
          this.eventsQueue.push(ev);
          this._tickBotBossSw = ev;
        }
      } else if (this.eventsQueue.length < 28) {
        const ev = { k: 'sw', x: Math.round(hx), y: Math.round(hy), a: toDeg(hAng), c: swCol, d: dmg, big: isHeavy ? 1 : 0, tb: 0 };
        if (mid) ev.mid = mid;
        if (byRobot && !attacker.isBot) ev.o = attacker.id; // 로봇 주인에게는 피해 숫자를 보여 준다
        this.eventsQueue.push(ev);
      }
      // 배틀로얄 PvP 피격: 피해 대상 플레이어에게도 플래시·찌그러짐·피격음·은신 해제 전달!
      if (!isBossUnit) {
        target.revealTimer = Math.max(target.revealTimer || 0, 0.85);
        if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
          this.eventsQueue.push({ k: 'p_hit', pid: target.id, x: Math.round(hx), y: Math.round(hy), a: toDeg(hAng), d: dmg, sp: isSuper ? 1 : 0, c: swCol });
        }
        if (!target.isBot) this.pushSfx('player_hurt', target.id);
      }
    } else if (!isBossUnit) {
      // 플레이어 피격: p_hit 트리거 1개로 로컬 플래시 + 스파크 + 데미지 숫자 생성!
      if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
        this.eventsQueue.push({
          k: 'p_hit', pid: target.id, x: Math.round(hx), y: Math.round(hy), a: toDeg(hAng), d: dmg
        });
      }
      if (!target.isBot) this.pushSfx('player_hurt', target.id);
    } else if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
      this.eventsQueue.push({
        k: 'sw', x: Math.round(hx), y: Math.round(hy), a: toDeg(hAng),
        c: swCol, d: dmg, big: isHeavy ? 1 : 0, tb
      });
    }

    if (target.hp <= 0) {
      if (isBossUnit) {
        target.dead = true;
        if (target === this.boss) {
          this.clearedStages += 1;
          if (this.clearedStages > this.bestRecord.clearedStages) {
            this.bestRecord.clearedStages = this.clearedStages;
            this.bestRecord.reachedStage = Math.max(this.bestRecord.reachedStage, this.bossStage + 1);
          }
          this.projectiles = this.projectiles.filter((p) => p.team === 'blue');
          this.telegraphs = [];
          this.beamTelegraphs = [];
          this.bossDefeatTimer = 2.60;
          this.bossDefeatDuration = 2.60;
          this.bossDefeatKoSec = 1.15;
          this.bossDefeatBoomTimer = 0.16;
          this.bossDefeatStep = 1;
          this.bossDefeatClimaxDone = false;
          this.koBannerActive = false;
          this.banner = null;
          this.pushSfx('boss_defeat_0');
          this.eventsQueue.push({ k: 'shards', x: Math.round(target.x), y: Math.round(target.y), st: target.spec.patternStyle, n: 10 });
        } else if (attacker) {
          attacker.superCharge = Math.min(100, attacker.superCharge + 16);
        }
      } else if (this.isTeamMode()) {
        this._teamKnockOut(target, attacker);
      } else if (this.isBattleRoyale()) {
        target.eliminated = true;
        target.blitzTimer = 0;
        this._pushFall(target, attacker);
        target.placement = this.royaleAlive;
        this.royaleAlive = Math.max(0, this.royaleAlive - 1);
        target.pendingShots = [];
        target.leap = null;
        target.dash = null;
        if (attacker && attacker.stats && attacker.id !== target.id) {
          attacker.stats.kills = (attacker.stats.kills || 0) + 1;
          if (!attacker.isBot) this.pushSfx('kill_chime', attacker.id);
        }
        this.pushSfx('knockout', target.id);
        this.eventsQueue.push({ k: 'sw', x: Math.round(target.x), y: Math.round(target.y), r: 78, c: '#facc15' });
        this.pushFloater(target.x, target.y - 24, `💥 ${target.name} 탈락!`, '#fb7185');

        // 보유 파워 스타 드롭 (1~5개)
        const dropStars = Math.min(5, 1 + Math.floor((target.powerStars || 0) / 2));
        for (let i = 0; i < dropStars; i++) {
          const a = (Math.PI * 2 * i) / dropStars + Math.random() * 0.4;
          const dist = 28 + Math.random() * 34;
          const safe = this._findSafeLanding(target.x, target.y, target.x + Math.cos(a) * dist, target.y + Math.sin(a) * dist, 16);
          this._spawnPowerStar(safe.x, safe.y);
        }

        if (!target.isBot) {
          this.cb.sendToPlayer(target.id, {
            type: 'royale_eliminated',
            placement: target.placement,
            total: this.royaleTotal,
            killerName: attacker ? attacker.name : '독구름',
            alive: this.royaleAlive
          });
        }
        if (this.royaleAlive === 3 && !this.royaleTop3Announced) {
          this.royaleTop3Announced = true;
          this.pushSfx('top3_sting');
          this.showBanner('🔥 최후의 결전! 생존자 단 3명!', '#facc15', 2.5);
        }
        if (this.royaleAlive <= 1) this._queueEnd(1.7, () => this._endBattleRoyale(false));
      } else {
        target.trapped = true;
        target.blitzTimer = 0;
        target.rescueProgress = 0;
        target.pendingShots = [];
        target.leap = null;
        target.dash = null;
        this.pushSfx('knockout', target.id);
        this.pushFloater(target.x, target.y - 24, '🫧 구해줘!', '#38bdf8');
        if (this._getAlivePlayers().length === 0) {
          this._queueEnd(1.3, () => {
            if (this._getAlivePlayers().length > 0) return; // 그 사이 풀려났으면 계속한다
            this._endMatch(
              this.clearedStages > 0,
              this.clearedStages > 0
                ? `👏 모두 구름 거품에 갇혔지만 ${this.bossStage}단계 [${this.boss.spec.name}]까지 멋지게 도전했어요!`
                : '🫧 모두 구름 거품에 갇혔어요! 보스의 패턴을 피하고 친구를 구출하며 다시 도전해 봐요!'
            );
          });
        }
      }
    }
  }

  // 필살기 한 번의 합계를 쌓는다. 스냅샷을 보낼 때 쓴 학생에게 함께 알린다
  _logCast(cast, dmg, heal, target) {
    cast.dmg += dmg;
    cast.heal += heal;
    cast.hits.add(target);
    this.castDirty.add(cast);
  }

  // charge가 false면(꽃밭) 궁극기를 거의 채우지 않는다. 꽃밭이 다음 꽃밭을 바로 채워 끝없이 나오는 것을 막는다
  applyHeal(target, amount, healer = null, cast = null, charge = true) {
    if (!target || target.trapped || target.hp >= target.maxHp) return;
    // 자동 회복 때문에 체력에 소수점이 있다. 회복량은 늘 정수로 세고 보여 준다
    const actual = Math.min(Math.ceil(target.maxHp - target.hp), Math.round(amount));
    if (actual <= 0) return;
    target.hp = Math.min(target.maxHp, target.hp + actual);
    if (cast) this._logCast(cast, 0, actual, target);
    if (healer && healer.stats) {
      healer.stats.healingDone += actual;
      if (!(healer.blitzTimer > 0)) healer.superCharge = Math.min(100, healer.superCharge + (charge ? 10 : (this.isPvp() ? 0 : 2)));
    }
    this.pushFloater(target.x, target.y - target.radius, `+${actual}`, '#4ade80');
  }

  _updateProjectiles(dt) {
    const isBR = this.isPvp();
    const isTeam = this.isTeamMode();
    for (const p of this.projectiles) {
      if (p.dead) continue;
      const prog = Math.min(1, p.distTraveled / Math.max(1, p.range));
      const easeMult = p.easing === 'out'
        ? (1.28 - 0.56 * (1 - Math.pow(1 - prog, 1.8)))
        : (p.easing === 'in' ? (0.68 + 0.64 * Math.pow(prog, 1.8)) : 1.0);
      const sx = p.vx * easeMult * dt;
      const sy = p.vy * easeMult * dt;
      p.x += sx;
      p.y += sy;
      p.distTraveled += Math.hypot(sx, sy);
      if (p.distTraveled >= p.range) { p.dead = true; continue; }

      const c = Math.floor(p.x / TILE_SIZE);
      const r = Math.floor(p.y / TILE_SIZE);
      const tile = this._getTile(c, r);
      if (tile === TILE.WALL || tile === TILE.CRATE) {
        if (tile === TILE.CRATE && isBR) {
          this._damageCrateAt(c, r, p.breaksCrates ? 9999 : p.damage, p.owner);
          if (!p.breaksCrates) {
            p.dead = true;
            continue;
          }
        } else if (p.breaksCrates && tile === TILE.CRATE) {
          this.grid[r][c] = TILE.FLOOR;
          this.eventsQueue.push({ k: 'crate', x: Math.round((c + 0.5) * TILE_SIZE), y: Math.round((r + 0.5) * TILE_SIZE) });
        } else {
          if (this.eventsQueue.length < 28) {
            this.eventsQueue.push({ k: 'wall', x: Math.round(p.x), y: Math.round(p.y), a: toDeg(p.angle), c: p.color });
          }
          p.dead = true;
          continue;
        }
      }

      if (isTeam && p.healAlly > 0 && p.owner) {
        for (const a of this.players.values()) {
          if (this._isFoe(p.owner, a) || a.id === p.ownerId || a.eliminated || a.studyBubble || p.healedIds.has(a.id) || a.hp >= a.maxHp) continue;
          if (Math.hypot(a.x - p.x, a.y - p.y) <= a.radius + p.radius) {
            p.healedIds.add(a.id);
            this.applyHeal(a, p.healAlly, p.owner);
          }
        }
      }
      if (isBR) {
        for (const a of this.players.values()) {
          if (this._isRoyaleTruce()) break; // 공격 금지 시간에는 상대를 그냥 지나간다
          if (!this._isFoe(p.owner, a) || a.eliminated || a.trapped || a.leap || a.studyBubble || p.hitIds.has(a.id)) continue;
          if (Math.hypot(a.x - p.x, a.y - p.y) <= a.radius + p.radius) {
            p.hitIds.add(a.id);
            this.applyDamage(a, p.damage, p.owner, false, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: p.shape === 'laser', cast: p.cast, rb: p.rb });
            // 배틀로얄 밸런스: 힐러 '블룸'은 상대 명중 시 꽃잎 흡수 자가 치유(+220)!
            if (!isTeam && p.owner && p.owner.char && p.owner.char.id === 'bloom' && p.healAlly > 0 && !p.owner.eliminated) {
              this.applyHeal(p.owner, 220, p.owner);
            }
            if (p.owner && p.superGain > 0) p.owner.superCharge = Math.min(100, p.owner.superCharge + p.superGain);
            if (!p.pierceEnemies) { p.dead = true; break; }
          }
        }
        for (const rb of this.robots) {
          if (p.dead || this._isRoyaleTruce()) break;
          if (!this._isRobotFoe(p.owner, rb) || p.hitIds.has(rb.id) || Math.hypot(rb.x - p.x, rb.y - p.y) > rb.radius + p.radius) continue;
          p.hitIds.add(rb.id);
          this._hurtRobot(rb, p.damage, p.owner, { angle: p.angle });
          if (p.superGain > 0) p.owner.superCharge = Math.min(100, p.owner.superCharge + p.superGain * 0.5);
          if (!p.pierceEnemies) p.dead = true;
        }
      } else if (p.team === 'blue') {
        if (p.healAlly > 0) {
          for (const a of this.players.values()) {
            if (a.id === p.ownerId || a.trapped || a.studyBubble || p.healedIds.has(a.id) || a.hp >= a.maxHp) continue;
            if (Math.hypot(a.x - p.x, a.y - p.y) <= a.radius + p.radius) {
              p.healedIds.add(a.id);
              this.applyHeal(a, p.healAlly, p.owner);
            }
          }
        }
        if (this.boss && !this.boss.dead && !p.hitIds.has('boss')) {
          if (Math.hypot(this.boss.x - p.x, this.boss.y - p.y) <= this.boss.radius + p.radius) {
            p.hitIds.add('boss');
            this.applyDamage(this.boss, p.damage, p.owner, true, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: p.shape === 'laser', cast: p.cast, rb: p.rb });
            if (p.owner && p.superGain > 0) p.owner.superCharge = Math.min(100, p.owner.superCharge + p.superGain * 0.65);
            if (!p.pierceEnemies) { p.dead = true; continue; }
          }
        }
        for (const m of this.minions) {
          if (m.dead || p.hitIds.has(m.id)) continue;
          if (Math.hypot(m.x - p.x, m.y - p.y) <= m.radius + p.radius) {
            p.hitIds.add(m.id);
            this.applyDamage(m, p.damage, p.owner, true, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: p.shape === 'laser', cast: p.cast, rb: p.rb });
            if (p.owner && p.superGain > 0) p.owner.superCharge = Math.min(100, p.owner.superCharge + p.superGain);
            if (!p.pierceEnemies) { p.dead = true; break; }
          }
        }
      } else {
        for (const a of this.players.values()) {
          if (a.trapped || a.leap || a.studyBubble || p.hitIds.has(a.id)) continue;
          if (Math.hypot(a.x - p.x, a.y - p.y) <= a.radius + p.radius) {
            p.hitIds.add(a.id);
            this.applyDamage(a, p.damage, null, false, false, { x: p.x, y: p.y, angle: p.angle });
            if (p.slowHit > 0) a.slowTimer = Math.max(a.slowTimer, p.slowHit);
            p.dead = true;
            break;
          }
        }
        for (const rb of this.robots) {
          if (p.dead) break;
          if (!this._isRobotFoe(null, rb) || Math.hypot(rb.x - p.x, rb.y - p.y) > rb.radius + p.radius) continue;
          this._hurtRobot(rb, p.damage, null, { angle: p.angle });
          p.dead = true;
        }
      }
    }
    // 풀 회수 + 제자리 배열 압축 (매 틱 filter() 할당 제거!)
    let w = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.dead) {
        this._releaseProjectile(p);
      } else {
        this.projectiles[w++] = p;
      }
    }
    this.projectiles.length = w;
  }

  _updateLobbed(dt) {
    for (const lb of this.lobbed) {
      lb.elapsed += dt;
      if (lb.elapsed >= lb.duration) {
        lb.done = true;
        if (lb.kind === 'paint') {
          if (this.isPvp()) {
            for (const a of this.players.values()) {
              if (!this._isFoe(lb.owner, a) || a.eliminated || a.trapped || a.leap || a.studyBubble || this._isRoyaleTruce()) continue;
              if (Math.hypot(a.x - lb.targetX, a.y - lb.targetY) <= lb.radius + a.radius) {
                this.applyDamage(a, lb.impactDamage, lb.owner, false, false, { sup: lb.isSuper, cast: lb.cast });
                if (lb.owner && lb.superGain) lb.owner.superCharge = Math.min(100, lb.owner.superCharge + lb.superGain);
              }
            }
            this._blastRobots(lb.owner, lb.targetX, lb.targetY, lb.radius, lb.impactDamage);
            const minC = Math.floor((lb.targetX - lb.radius) / TILE_SIZE);
            const maxC = Math.floor((lb.targetX + lb.radius) / TILE_SIZE);
            const minR = Math.floor((lb.targetY - lb.radius) / TILE_SIZE);
            const maxR = Math.floor((lb.targetY + lb.radius) / TILE_SIZE);
            for (let cr = minR; cr <= maxR; cr++) {
              for (let cc = minC; cc <= maxC; cc++) {
                if (this._getTile(cc, cr) === TILE.CRATE && Math.hypot((cc + 0.5) * TILE_SIZE - lb.targetX, (cr + 0.5) * TILE_SIZE - lb.targetY) <= lb.radius + 24) {
                  this._damageCrateAt(cc, cr, lb.impactDamage, lb.owner);
                }
              }
            }
          }
          if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - lb.targetX, this.boss.y - lb.targetY) <= lb.radius + this.boss.radius) {
            this.applyDamage(this.boss, lb.impactDamage, lb.owner, true, false, { sup: lb.isSuper, cast: lb.cast });
            if (lb.owner && lb.superGain) lb.owner.superCharge = Math.min(100, lb.owner.superCharge + lb.superGain * 0.6);
          }
          for (const m of this.minions) {
            if (!m.dead && Math.hypot(m.x - lb.targetX, m.y - lb.targetY) <= lb.radius + m.radius) {
              this.applyDamage(m, lb.impactDamage, lb.owner, true, false, { sup: lb.isSuper, cast: lb.cast });
            }
          }
          if (lb.isSuper) {
            this.eventsQueue.push({ k: 'sup_fx', fk: 'rainbow_splat', pid: lb.owner ? lb.owner.id : null, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius, c: lb.color });
            if (lb.owner && !lb.owner.isBot) this.pushSfx('sup_imp_popo', lb.owner.id);
          }
          if (this.zones.length >= MAX_ZONES) {
            const oldIdx = this.zones.findIndex((z) => z.kind === 'paint');
            if (oldIdx >= 0) this.zones.splice(oldIdx, 1);
          }
          this.zones.push({ id: `z_${this.nextId++}`, kind: 'paint', owner: lb.owner, x: lb.targetX, y: lb.targetY, radius: lb.radius, dps: lb.zoneDps, cast: lb.cast, color: lb.color, timer: lb.zoneDuration, maxTimer: lb.zoneDuration, tick: 0.35 });
        } else if (lb.kind === 'robot') {
          this._landRobot(lb);
        } else {
          this.eventsQueue.push({ k: 'sup_fx', fk: 'bloom_mandala', pid: lb.owner ? lb.owner.id : null, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius });
          this.pushSfx('sup_imp_bloom', null, lb.owner ? lb.owner.id : null);
          this.zones.push({ id: `z_${this.nextId++}`, kind: 'heal_garden', owner: lb.owner, x: lb.targetX, y: lb.targetY, radius: lb.radius, healPerSec: lb.healPerSec, cast: lb.cast, color: '#f472b6', timer: lb.zoneDuration, maxTimer: lb.zoneDuration, tick: 0.2 });
        }
      }
    }
    this.lobbed = this.lobbed.filter((l) => !l.done);
  }

  _updateZones(dt) {
    // 겹친 페인트 장판 중복 폭딜 방지 쿨다운 감소
    for (const a of this.players.values()) {
      if (a.paintZoneCd > 0) a.paintZoneCd = Math.max(0, a.paintZoneCd - dt);
    }
    if (this.boss && this.boss.paintZoneCd > 0) this.boss.paintZoneCd = Math.max(0, this.boss.paintZoneCd - dt);

    for (const z of this.zones) {
      z.timer -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.5;
        if (z.kind === 'paint') {
          if (this.isPvp()) {
            for (const a of this.players.values()) {
              if (!this._isFoe(z.owner, a) || a.eliminated || a.trapped || a.leap || a.studyBubble) continue;
              if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.6) {
                if ((a.paintZoneCd || 0) <= 0) {
                  a.paintZoneCd = 0.42;
                  this.applyDamage(a, Math.round(z.dps * 0.5), z.owner, false, false, z.cast ? { cast: z.cast } : null);
                }
                a.slowTimer = Math.max(a.slowTimer, 0.55);
              }
            }
          }
          if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - z.x, this.boss.y - z.y) <= z.radius + this.boss.radius * 0.7) {
            if ((this.boss.paintZoneCd || 0) <= 0) {
              this.boss.paintZoneCd = 0.42;
              this.applyDamage(this.boss, Math.round(z.dps * 0.5), z.owner, true, false, z.cast ? { cast: z.cast } : null);
            }
            this.boss.slowTimer = Math.max(this.boss.slowTimer, 0.55);
          }
        } else if (z.kind === 'heal_garden') {
          for (const a of this.players.values()) {
            if (a.eliminated || a.trapped || a.studyBubble) continue;
            if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.5) {
              if (!this.isPvp() || !z.owner || !this._isFoe(z.owner, a)) {
                this.applyHeal(a, z.healPerSec * 0.5, z.owner, z.cast, false);
              } else if (!a.leap) {
                // 겨루는 모드의 블룸 꽃밭: 영역 안 상대에게 꽃가루 지속 피해!
                this.applyDamage(a, 95, z.owner, false, false, z.cast ? { cast: z.cast } : null);
              }
            }
          }
        } else if (z.kind === 'hazard') {
          for (const a of this.players.values()) {
            if (!a.trapped && !a.leap && !a.studyBubble && Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.55) {
              this.applyDamage(a, Math.round(z.dps * 0.5), null);
              if (z.slow) a.slowTimer = Math.max(a.slowTimer, 0.85);
            }
          }
        }
      }
    }
    this.zones = this.zones.filter((z) => z.timer > 0);
  }

  _updateTelegraphs(dt) {
    for (const tg of this.telegraphs) {
      tg.elapsed += dt;
      if (tg.elapsed >= tg.duration) {
        tg.done = true;
        this.pushSfx(`bs_${tg.style || 'slime'}_slam`);
        this.eventsQueue.push({ k: 'scorch', x: Math.round(tg.x), y: Math.round(tg.y), r: Math.round(tg.radius * 0.72) });
        if ((tg.isLightning || tg.style === 'storm' || tg.style === 'dragon' || tg.icon === '⚡') && this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
          this.eventsQueue.push({ k: 'bolt', x: Math.round(tg.x), y: Math.round(tg.y), s: Math.round(tg.radius * 2.1) });
        }
        for (const a of this.players.values()) {
          if (!a.trapped && !a.leap && !a.studyBubble && Math.hypot(a.x - tg.x, a.y - tg.y) <= tg.radius + a.radius * 0.65) {
            this.applyDamage(a, tg.damage, null);
          }
        }
        this._blastRobots(null, tg.x, tg.y, tg.radius, tg.damage);
        if (tg.leaveHazard) this.spawnHazardZone(tg.x, tg.y, Math.round(tg.radius * 0.9), 5.6);
      }
    }
    this.telegraphs = this.telegraphs.filter((tg) => !tg.done);
  }

  _updateBeamTelegraphs(dt) {
    for (const bt of this.beamTelegraphs) {
      if (!bt.fired) {
        bt.elapsed += dt;
        if (bt.elapsed >= bt.duration) {
          bt.fired = true;
          bt.flashTimer = 0.4;
          if (this.boss && !this.boss.dead) {
            this.boss.windupAnimTimer = 0;
            this.boss.castAnimTimer = Math.max(this.boss.castAnimTimer || 0, 1.0);
          }
          this.pushSfx(`bs_${bt.style || 'storm'}_beam`);
          this.eventsQueue.push({ k: 'sw', x: Math.round(bt.x), y: Math.round(bt.y), r: 130, c: bt.color || '#facc15' });
          if ((bt.style === 'storm' || bt.style === 'dragon') && this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
            this.eventsQueue.push({ k: 'bolt', x: Math.round(bt.x), y: Math.round(bt.y), s: 132 });
            for (const ang of bt.angles) {
              if (this.eventsQueue.length >= MAX_EVENTS_PER_SNAP) break;
              this.eventsQueue.push({ k: 'bolt', x: Math.round(bt.x + Math.cos(ang) * 230), y: Math.round(bt.y + Math.sin(ang) * 230), s: 96 });
            }
          }
          for (const a of this.players.values()) {
            if (a.trapped || a.leap || a.studyBubble) continue;
            for (const ang of bt.angles) {
              const dx = a.x - bt.x;
              const dy = a.y - bt.y;
              const proj = dx * Math.cos(ang) + dy * Math.sin(ang);
              const perp = Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang));
              if (proj >= 10 && proj <= bt.length && perp <= bt.width / 2 + a.radius * 0.65) {
                this.applyDamage(a, bt.damage, null);
                break;
              }
            }
          }
          for (const rb of this.robots) {
            const dx = rb.x - bt.x;
            const dy = rb.y - bt.y;
            if (bt.angles.some((ang) => {
              const proj = dx * Math.cos(ang) + dy * Math.sin(ang);
              return proj >= 10 && proj <= bt.length && Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang)) <= bt.width / 2 + rb.radius * 0.65;
            })) this._hurtRobot(rb, bt.damage, null);
          }
        }
      } else {
        bt.flashTimer -= dt;
      }
    }
    this.beamTelegraphs = this.beamTelegraphs.filter((bt) => !bt.fired || bt.flashTimer > 0);
  }

  // 별빛 난사를 시작한다. quiet: 피버처럼 여러 명이 한꺼번에 받아 따로 알리지 않을 때
  _startBlitz(p, sec = BLITZ.sec, quiet = false) {
    p.blitzTimer = Math.max(p.blitzTimer || 0, sec);
    p.fireCooldown = 0;
    this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 104, c: '#fde047', gp: p.id });
    if (quiet) return;
    this.pushFloater(p.x, p.y - 34, `💫 ${p.name} 별빛 난사!`, '#fef08a', true);
    this.pushSfx('buff_star_blitz', p.id, p.id);
    this.blitzNews = p.id;
  }

  // 피버 별: 자리를 정해 미리 알리고, 떨어뜨리고, 피버 시간을 센다
  _updateFever(dt) {
    const f = this.fever;
    if (!f) return;
    if (f.team) {
      f.left -= dt;
      if (f.left <= 0) f.team = null;
    }
    if (f.wait === null || this.endDelay) return;
    const before = f.wait;
    f.wait -= dt;
    if (before > FEVER.warn && f.wait <= FEVER.warn) {
      const lead = this.isTeamMode() ? this._teamLeader() : 'draw';
      const side = lead === 'draw' ? 0 : (lead === 'blue' ? 1 : -1); // 파랑 팀 진영이 왼쪽
      f.x = Math.round((this.worldWidth || WORLD_WIDTH) / 2 + side * FEVER.shift);
      f.y = Math.round((this.worldHeight || WORLD_HEIGHT) / 2);
      const where = side ? `${TEAM_NAMES[side > 0 ? 'red' : 'blue']} 쪽에` : '가운데에';
      this.showBanner(`🌟 ${FEVER.warn}초 뒤 ${where} 피버 별이 떨어져요!`, '#fde047', 2.6);
      this.pushSfx('fever_warn');
      this._pickFeverRunners();
    }
    if (f.wait <= 0) {
      f.wait = null;
      const { x, y } = f;
      this.pickups.push({ id: `pk_${this.nextId++}`, x, y, kind: 'fever_star', life: FEVER.life });
      this.eventsQueue.push({ k: 'sw', x, y, r: 150, c: '#fde047' });
      this.pushSfx('fever_drop');
      this.showBanner(this.isTeamMode() ? '🌟 피버 별! 먼저 잡은 팀 모두 난사!' : '🌟 피버 별! 먼저 잡으면 별빛 난사!', '#fde047', 2.4);
    }
  }

  // 피버 별을 잡으러 갈 봇을 정한다. 팀마다 가까운 몇 명만 가고 나머지는 하던 일을 한다
  _pickFeverRunners() {
    const { x: cx, y: cy } = this.fever;
    const groups = new Map();
    for (const p of this.players.values()) {
      p.ai.fever = false;
      if (!p.isBot || p.eliminated) continue;
      const key = p.team || 'all';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
      list.slice(0, Math.max(2, Math.round(list.length * 0.35))).forEach((p) => { p.ai.fever = true; });
    }
  }

  // 봇이 피버 별 쪽으로 갈 때의 목표. 갈 때가 아니면 null
  _feverGoal(bot) {
    const f = this.fever;
    if (!f || !bot.ai.fever) return null;
    const star = this.pickups.find((pk) => pk.kind === 'fever_star');
    if (star) return star;
    if (f.wait === null || f.wait > FEVER.warn) return null;
    return f;
  }

  _takeFeverStar(p) {
    const f = this.fever;
    this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 190, c: '#fde047', gp: p.id });
    this.pushSfx('fever_on');
    if (!p.team) {
      this._startBlitz(p, FEVER.secRoyale, true);
      this.pushFloater(p.x, p.y - 34, `🌟 ${p.name} 피버!`, '#fef08a', true);
      this.showBanner(`🌟 ${p.name}, 피버! ${FEVER.secRoyale}초 동안 별빛 난사!`, '#fde047', 2.4);
      return;
    }
    const lead = this._teamLeader();
    const behind = lead !== 'draw' && lead !== p.team;
    const sec = behind ? FEVER.secBehind : FEVER.sec;
    f.team = p.team;
    f.left = sec;
    for (const a of this.players.values()) {
      if (a.team === p.team && !a.eliminated) this._startBlitz(a, sec, true);
    }
    this.showBanner(`🌟 ${TEAM_NAMES[p.team]} ${behind ? '역전 피버' : '피버'}! ${sec}초 동안 모두 난사!`, TEAM_COLORS[p.team], 2.6);
  }

  // 전장 보급품 (보스전: ❤️ 회복 열매 / ⚡ 궁극기 별, 배틀로얄: ⭐ 파워 스타 + 4종 단발·지속 버프 아이템!)
  _spawnPowerStar(x, y) {
    this.pickups.push({ id: `pk_${this.nextId++}`, x: Math.round(x), y: Math.round(y), kind: 'power_star', life: 90.0 });
  }

  _spawnRoyaleSupplyItem(x, y, forcedKind = null) {
    const pool = ['speed_boots', 'golden_shield', 'power_fury', 'heal_berry'];
    const kind = forcedKind || (Math.random() < BLITZ.chance ? 'star_blitz' : pool[Math.floor(Math.random() * pool.length)]);
    this.pickups.push({ id: `pk_${this.nextId++}`, x: Math.round(x), y: Math.round(y), kind, life: 32.0 });
  }

  _damageCrateAt(c, r, dmg, attacker = null) {
    if (this._getTile(c, r) !== TILE.CRATE) return false;
    const key = `${c},${r}`;
    let info = this.crateHpMap.get(key);
    if (!info) {
      info = { hp: 2800, maxHp: 2800 };
      this.crateHpMap.set(key, info);
    }
    const cx = Math.round((c + 0.5) * TILE_SIZE);
    const cy = Math.round((r + 0.5) * TILE_SIZE);
    info.hp = Math.max(0, info.hp - dmg);
    if (attacker && !attacker.isBot && this.eventsQueue.length < MAX_EVENTS_PER_SNAP) {
      this.eventsQueue.push({ k: 'hit', x: cx, y: cy, a: 0, ch: attacker.char.id, to: attacker.id, c: '#fde047', d: dmg, big: 0, tb: 0 });
    }
    if (info.hp <= 0) {
      this.grid[r][c] = TILE.FLOOR;
      this.crateHpMap.delete(key);
      this.eventsQueue.push({ k: 'crate', x: cx, y: cy });
      if (this.isPvp()) {
        if (this.isBattleRoyale()) this._spawnPowerStar(cx, cy);
        if (Math.random() < 0.45) {
          const ang = Math.random() * Math.PI * 2;
          const safe = this._findSafeLanding(cx, cy, cx + Math.cos(ang) * 38, cy + Math.sin(ang) * 38, 16);
          this._spawnRoyaleSupplyItem(safe.x, safe.y);
        }
      }
    }
    return true;
  }

  _updatePickups(dt) {
    const isBR = this.isPvp();
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    this.pickupTimer -= dt;
    const nonStarCount = this.pickups.filter((pk) => pk.kind !== 'power_star' && pk.kind !== 'star' && pk.kind !== 'fever_star').length;
    const cap = this.isTeamMode() ? 4 : (isBR ? 6 : 3);
    if (this.pickupTimer <= 0 && nonStarCount < cap) {
      this.pickupTimer = isBR ? (7.5 + Math.random() * 2.5) : (10.5 + Math.random() * 3.5);
      const pad = TILE_SIZE * 2.4 + this.stormInset;
      for (let tries = 0; tries < 14; tries++) {
        const px = pad + Math.random() * Math.max(80, ww - pad * 2);
        const py = pad + Math.random() * Math.max(80, wh - pad * 2);
        if (!this._isWalkable(px, py, 22)) continue;
        if (this.boss && !this.boss.dead && Math.hypot(px - this.boss.x, py - this.boss.y) < 190) continue;
        if (isBR) {
          this._spawnRoyaleSupplyItem(px, py);
        } else {
          const kind = Math.random() < BLITZ.chance ? 'star_blitz' : (Math.random() < 0.55 ? 'heal_berry' : 'super_star');
          this.pickups.push({ id: `pk_${this.nextId++}`, x: Math.round(px), y: Math.round(py), kind, life: 20.0 });
          this.pushFloater(px, py - 24, { heal_berry: '❤️ 회복 열매!', super_star: '⚡ 궁극기 별!', star_blitz: '💫 별빛 난사!' }[kind], kind === 'heal_berry' ? '#86efac' : '#fef08a');
        }
        break;
      }
    }

    for (const pk of this.pickups) {
      pk.life -= dt;
      if (pk.life <= 0) continue;
      let takers = this.players.values();
      if (pk.kind === 'fever_star') {
        // 여럿이 한꺼번에 닿으면 가장 가까운 사람이 잡는다
        takers = [...takers].sort((a, b) => Math.hypot(a.x - pk.x, a.y - pk.y) - Math.hypot(b.x - pk.x, b.y - pk.y));
      }
      for (const a of takers) {
        if (a.eliminated || a.trapped || a.studyBubble || a.leap) continue;
        const dx = a.x - pk.x;
        const dy = a.y - pk.y;
        const dist = Math.hypot(dx, dy);
        if (isBR && a.magnetTimer > 0 && dist < 210 && dist > 1) {
          pk.x = Math.round(pk.x + (dx / dist) * 400 * dt);
          pk.y = Math.round(pk.y + (dy / dist) * 400 * dt);
        }
        if (dist <= a.radius + 24) {
          pk.collected = true;
          if (pk.kind === 'star') {
            a.gems += 1;
            a.stats.starsCollected = (a.stats.starsCollected || 0) + 1;
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 56, c: '#fde047', gp: a.id });
            this.pushSfx('power_star', a.id, a.id);
          } else if (pk.kind === 'power_star') {
            a.powerStars = (a.powerStars || 0) + 1;
            a.stats.starsCollected = (a.stats.starsCollected || 0) + 1;
            a.maxHp += 400;
            a.hp = Math.min(a.maxHp, a.hp + 400);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 78, c: '#facc15', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `⭐ ${a.name} 파워 UP! (Lv.${a.powerStars})`, '#fef08a', !a.isBot);
            this.pushSfx('power_star', a.id, a.id);
          } else if (pk.kind === 'star_blitz') {
            this._startBlitz(a);
          } else if (pk.kind === 'fever_star') {
            this._takeFeverStar(a);
          } else if (pk.kind === 'speed_boots') {
            a.speedBuffTimer = Math.max(a.speedBuffTimer || 0, 7.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 80, c: '#38bdf8', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `⚡ ${a.name} 질주 부츠!`, '#7dd3fc', !a.isBot);
            this.pushSfx('buff_speed_boots', a.id, a.id);
          } else if (pk.kind === 'golden_shield') {
            a.shieldTimer = Math.max(a.shieldTimer || 0, 7.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 82, c: '#facc15', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `🛡️ ${a.name} 황금 방패!`, '#fef08a', !a.isBot);
            this.pushSfx('buff_golden_shield', a.id, a.id);
          } else if (pk.kind === 'power_fury') {
            a.furyBuffTimer = Math.max(a.furyBuffTimer || 0, 7.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 84, c: '#fb7185', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `🔥 ${a.name} 광폭 물약!`, '#fda4af', !a.isBot);
            this.pushSfx('buff_power_fury', a.id, a.id);
          } else if (pk.kind === 'heal_berry') {
            this.applyHeal(a, Math.round(a.maxHp * (isBR ? 0.38 : 0.35)), a);
            if (!isBR) {
              for (const ally of this.players.values()) {
                if (ally.id !== a.id && !ally.trapped && !ally.studyBubble && Math.hypot(ally.x - pk.x, ally.y - pk.y) <= 250) {
                  this.applyHeal(ally, Math.round(ally.maxHp * 0.16), a);
                }
              }
            }
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: isBR ? 84 : 130, c: '#4ade80', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `❤️ ${a.name} 회복 열매!`, '#86efac');
            this.pushSfx(`pickup_${pk.kind}`, isBR ? a.id : null, a.id);
          } else {
            a.superCharge = Math.min(100, a.superCharge + 65);
            a.buffTimer = Math.max(a.buffTimer, 4.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 110, c: '#facc15', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `⚡ ${a.name} 궁극기 별!`, '#fef08a');
            this.pushSfx(`pickup_${pk.kind}`);
          }
          break;
        }
      }
    }
    this.pickups = this.pickups.filter((pk) => !pk.collected && pk.life > 0);
  }

  _getTile(c, r) {
    const rows = this.mapRows || MAP_ROWS;
    const cols = this.mapCols || MAP_COLS;
    if (r < 0 || r >= rows || c < 0 || c >= cols) return TILE.WALL;
    return this.grid[r][c];
  }

  _isWalkable(x, y, rad = 16) {
    const minC = Math.floor((x - rad) / TILE_SIZE);
    const maxC = Math.floor((x + rad) / TILE_SIZE);
    const minR = Math.floor((y - rad) / TILE_SIZE);
    const maxR = Math.floor((y + rad) / TILE_SIZE);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const t = this._getTile(c, r);
        if (t === TILE.WALL || t === TILE.CRATE) return false;
      }
    }
    return true;
  }

  _findSafeLanding(sx, sy, tx, ty, r) {
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    const cx = Math.max(TILE_SIZE + r, Math.min(ww - TILE_SIZE - r, tx));
    const cy = Math.max(TILE_SIZE + r, Math.min(wh - TILE_SIZE - r, ty));
    for (let s = 0; s <= 12; s++) {
      const t = 1 - s / 12;
      const x = sx + (cx - sx) * t;
      const y = sy + (cy - sy) * t;
      if (this._isWalkable(x, y, r)) return { x, y };
    }
    return { x: sx, y: sy };
  }

  _resolveTileCollision(ent) {
    const r = ent.radius;
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    ent.x = Math.max(TILE_SIZE + r, Math.min(ww - TILE_SIZE - r, ent.x));
    ent.y = Math.max(TILE_SIZE + r, Math.min(wh - TILE_SIZE - r, ent.y));
    const minC = Math.floor((ent.x - r) / TILE_SIZE) - 1;
    const maxC = Math.floor((ent.x + r) / TILE_SIZE) + 1;
    const minR = Math.floor((ent.y - r) / TILE_SIZE) - 1;
    const maxR = Math.floor((ent.y + r) / TILE_SIZE) + 1;
    for (let row = minR; row <= maxR; row++) {
      for (let col = minC; col <= maxC; col++) {
        const t = this._getTile(col, row);
        if (t !== TILE.WALL && t !== TILE.CRATE) continue;
        const rx = col * TILE_SIZE;
        const ry = row * TILE_SIZE;
        const closeX = Math.max(rx, Math.min(ent.x, rx + TILE_SIZE));
        const closeY = Math.max(ry, Math.min(ent.y, ry + TILE_SIZE));
        const dx = ent.x - closeX;
        const dy = ent.y - closeY;
        const dSq = dx * dx + dy * dy;
        if (dSq < r * r) {
          const d = Math.sqrt(dSq);
          if (d > 0.001) { ent.x += (dx / d) * (r - d); ent.y += (dy / d) * (r - d); }
          else ent.y -= r;
        }
      }
    }
  }

  _breakCratesInRadius(x, y, rad) {
    const minC = Math.floor((x - rad) / TILE_SIZE);
    const maxC = Math.floor((x + rad) / TILE_SIZE);
    const minR = Math.floor((y - rad) / TILE_SIZE);
    const maxR = Math.floor((y + rad) / TILE_SIZE);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (this._getTile(c, r) === TILE.CRATE && Math.hypot((c + 0.5) * TILE_SIZE - x, (r + 0.5) * TILE_SIZE - y) <= rad) {
          this.grid[r][c] = TILE.FLOOR;
          this.crateHpMap.delete(`${c},${r}`);
          const cx = Math.round((c + 0.5) * TILE_SIZE);
          const cy = Math.round((r + 0.5) * TILE_SIZE);
          this.eventsQueue.push({ k: 'crate', x: cx, y: cy });
          if (this.isBattleRoyale()) this._spawnPowerStar(cx, cy);
        }
      }
    }
  }

  showBanner(text, color = '#f59e0b', dur = 2.3) {
    this.banner = { text, color, timer: dur };
  }

  // 쓰러지는 모습을 모든 화면에 알린다. 맞은 방향으로 밀려나며 넘어간다.
  _pushFall(target, attacker) {
    const pushed = !!(attacker && attacker.id !== target.id);
    const ang = pushed ? Math.atan2(target.y - attacker.y, target.x - attacker.x) : 0;
    const end = pushed
      ? this._findSafeLanding(target.x, target.y, target.x + Math.cos(ang) * 46, target.y + Math.sin(ang) * 46, target.radius)
      : { x: target.x, y: target.y };
    this.eventsQueue.push({
      k: 'fall', pid: target.id, by: pushed ? attacker.id : null, ch: target.char.id,
      x: Math.round(target.x), y: Math.round(target.y), tx: Math.round(end.x), ty: Math.round(end.y),
      d: pushed && Math.abs(target.x - attacker.x) > 4 ? Math.sign(target.x - attacker.x) : 0
    });
  }

  pushSfx(name, targetId = null, ownerId = null) {
    const ev = { k: 'sfx', n: name, to: targetId };
    if (ownerId) ev.ow = ownerId;
    this.eventsQueue.push(ev);
  }

  pushFloater(x, y, text, color, isBig = false) {
    if (this.eventsQueue.length < 44) {
      this.eventsQueue.push({ k: 'flt', x: Math.round(x), y: Math.round(y), t: text, c: color, bg: isBig ? 1 : 0 });
    }
  }

  _endBattleRoyale(byTimeout = false) {
    this.state = 'ended';
    this.globalQuiz = null;
    this.stageVote = null;
    const list = Array.from(this.players.values());
    const survivors = list.filter((p) => !p.eliminated).sort((a, b) => ((b.powerStars || 0) - (a.powerStars || 0)) || (b.hp - a.hp));
    const champion = survivors[0] || list.sort((a, b) => (a.placement || 99) - (b.placement || 99))[0];
    if (champion) champion.placement = 1;

    const topBy = (fn) => {
      let best = null, val = 0;
      for (const a of list) { const v = fn(a); if (v > val) { val = v; best = a; } }
      return best ? { actor: best, value: val } : null;
    };

    const badges = [];
    if (champion) {
      badges.push({
        icon: '🏆', title: '별빛 쇼다운 챔피언',
        winner: champion.name, charEmoji: champion.char.emoji,
        detail: `최후의 1인 · 파워 스타 ⭐ ${champion.powerStars || 0}개!`
      });
    }
    const starKing = topBy((a) => a.stats.starsCollected || a.powerStars || 0);
    if (starKing) badges.push({ icon: '⭐', title: '파워 스타 수집왕', winner: starKing.actor.name, charEmoji: starKing.actor.char.emoji, detail: `파워 스타 ${starKing.value}개 획득 (+${starKing.value * 10}% 화력)` });
    const killHero = topBy((a) => a.stats.kills || 0);
    if (killHero) badges.push({ icon: '💥', title: '최고의 사냥꾼', winner: killHero.actor.name, charEmoji: killHero.actor.char.emoji, detail: `라이벌 ${killHero.value}명 처치!` });
    const dmgHero = topBy((a) => a.stats.damageDealt);
    if (dmgHero) badges.push({ icon: '🎯', title: '최고의 명사수', winner: dmgHero.actor.name, charEmoji: dmgHero.actor.char.emoji, detail: `총 피해량 ${Math.round(dmgHero.value).toLocaleString()}` });
    const quizHero = topBy((a) => a.stats.quizzesSolved);
    if (quizHero) badges.push({ icon: '📚', title: '쇼다운 퀴즈 박사', winner: quizHero.actor.name, charEmoji: quizHero.actor.char.emoji, detail: `퀴즈 ${quizHero.value}문제 정답!` });

    this.result = {
      victory: true,
      gameMode: 'battle_royale',
      subtitle: champion
        ? (byTimeout ? `⏰ 시간 종료! [${champion.name}] 학생이 최다 파워 스타로 우승했어요!` : `🏆 대단해요! [${champion.name}] 학생이 ${list.length}명 중 최후의 1인에 올랐어요!`)
        : '🏆 별빛 쇼다운 경기가 종료되었습니다!',
      playerCount: list.length,
      championName: champion ? champion.name : '',
      championEmoji: champion ? champion.char.emoji : '🏆',
      championStars: champion ? (champion.powerStars || 0) : 0,
      clearedStages: 0,
      reachedStage: 1,
      bossName: '',
      bossShieldBreaks: 0,
      bestRecord: this.bestRecord,
      badges
    };
    this.result.stats = this._contribution(true);
    this.cb.broadcast({ type: 'match_ended', result: this.result });
    this.broadcastLobby();
  }

  _endMatch(victory, subtitle) {
    this.state = 'ended';
    this.globalQuiz = null;
    this.stageVote = null;
    this.bossIntroTimer = 0;
    this.bossIntroManual = true;
    this.bossIntroInfo = null;
    if (this.clearedStages > this.bestRecord.clearedStages || (this.clearedStages === this.bestRecord.clearedStages && this.bossStage > this.bestRecord.reachedStage)) {
      this.bestRecord.clearedStages = Math.max(this.bestRecord.clearedStages, this.clearedStages);
      this.bestRecord.reachedStage = Math.max(this.bestRecord.reachedStage, this.bossStage);
    }

    const list = Array.from(this.players.values());
    const topBy = (fn) => {
      let best = null, val = 0;
      for (const a of list) { const v = fn(a); if (v > val) { val = v; best = a; } }
      return best ? { actor: best, value: val } : null;
    };

    const badges = [];
    const quizHero = topBy((a) => a.stats.quizzesSolved);
    if (quizHero) badges.push({ icon: '📚', title: '학급 퀴즈 박사', winner: quizHero.actor.name, charEmoji: quizHero.actor.char.emoji, detail: `퀴즈 ${quizHero.value}문제 정답!` });
    const rescueHero = topBy((a) => a.stats.rescues);
    if (rescueHero) badges.push({ icon: '🤝', title: '협동 구조 영웅', winner: rescueHero.actor.name, charEmoji: rescueHero.actor.char.emoji, detail: `갇힌 친구 ${rescueHero.value}회 구출` });
    const dmgHero = topBy((a) => a.stats.damageDealt);
    if (dmgHero) badges.push({ icon: '🎯', title: '최고의 명사수', winner: dmgHero.actor.name, charEmoji: dmgHero.actor.char.emoji, detail: `총 피해량 ${Math.round(dmgHero.value).toLocaleString()}` });
    const healHero = topBy((a) => a.stats.healingDone);
    if (healHero && healHero.value >= 300) badges.push({ icon: '🌸', title: '힐링 천사', winner: healHero.actor.name, charEmoji: healHero.actor.char.emoji, detail: `팀 회복 +${Math.round(healHero.value).toLocaleString()}` });
    const runHero = topBy((a) => Math.round(a.stats.distanceMoved / TILE_SIZE));
    if (runHero) badges.push({ icon: '🔥', title: '끝까지 도전상', winner: runHero.actor.name, charEmoji: runHero.actor.char.emoji, detail: `경기장 ${runHero.value}칸 활약!` });

    this.result = {
      victory,
      subtitle,
      playerCount: list.length,
      clearedStages: this.clearedStages,
      reachedStage: this.bossStage,
      bossName: this.boss ? this.boss.spec.name : '',
      bossShieldBreaks: this.bossShieldBreaks,
      bestRecord: this.bestRecord,
      badges
    };
    this.result.stats = this._contribution(true);
    this.cb.broadcast({ type: 'match_ended', result: this.result });
    this.broadcastLobby();
  }

  // 학생별 공헌도. { 학생 id: [피해, 회복, 보스전은 구조 · 나머지는 처치] }
  _contribution(all = false) {
    const raid = !this.isBattleRoyale() && !this.isTeamMode();
    const out = {};
    for (const p of this.players.values()) {
      const s = p.stats;
      const third = (raid ? s.rescues : s.kills) || 0;
      if (all || s.damageDealt || s.healingDone || third) out[p.id] = [Math.round(s.damageDealt), Math.round(s.healingDone), third];
    }
    return out;
  }

  // 16.7Hz 초경량 정수화 스냅샷 생성 (30명 기준 대역폭 최소화!)
  getSnapshot() {
    const isBR = this.isBattleRoyale();
    const isTeam = this.isTeamMode();
    const crates = [];
    const snapRows = this.mapRows || MAP_ROWS;
    const snapCols = this.mapCols || MAP_COLS;
    for (let r = 0; r < snapRows; r++) {
      for (let c = 0; c < snapCols; c++) {
        if (this.grid[r] && this.grid[r][c] === TILE.CRATE) {
          if (isBR || isTeam) {
            const info = this.crateHpMap.get(`${c},${r}`);
            crates.push(info ? [c, r, Math.ceil(info.hp), info.maxHp] : [c, r, 2800, 2800]);
          } else {
            crates.push([c, r]);
          }
        }
      }
    }

    const players = [];
    for (const p of this.players.values()) {
      const row = {
        id: p.id, n: p.name, ch: p.char.id,
        x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z),
        a: toDeg(p.aimAngle),
        hp: Math.ceil(p.hp), mhp: p.maxHp,
        am: Math.round(p.ammo * 100), sp: Math.floor(p.superCharge),
        tr: p.trapped ? 1 : 0, rp: Math.round(p.rescueProgress * 100),
        sb: p.studyBubble ? 1 : 0, qc: Math.ceil(p.quizCooldown),
        sh: p.shieldTimer > 0 ? Math.ceil(p.shieldTimer * 10) : 0, bf: (p.buffTimer > 0 || this.teamBuffTimer > 0) ? 1 : 0,
        spb: p.speedBuffTimer > 0 ? Math.ceil(p.speedBuffTimer * 10) : 0, frb: p.furyBuffTimer > 0 ? Math.ceil(p.furyBuffTimer * 10) : 0,
        bz: p.blitzTimer > 0 ? Math.ceil(p.blitzTimer * 10) : undefined, // 별빛 난사 남은 시간(1/10초)
        rg: p.wasRegening ? 1 : 0, bot: p.isBot ? 1 : 0,
        ib: p.inBush ? 1 : 0, rv: (p.revealTimer || 0) > 0 ? 1 : 0,
        an: p.animState || 0,
        ps: p.powerStars || 0, el: p.eliminated ? 1 : 0, kl: p.stats.kills || 0
      };
      if (isTeam) {
        row.tm = p.team === 'red' ? 2 : 1; // 1 파랑, 2 빨강
        row.gs = p.gems || 0; // 들고 있는 별
        if (this.crowns.includes(p.id)) row.kg = this._crownBounty(); // 왕관을 썼으면 현상금
        if (p.eliminated) row.rs = Math.max(1, Math.ceil(p.respawnTimer)); // 다시 나올 때까지 남은 시간(초)
      }
      if (!p.isBot) {
        row.ak = p.inCt ? Math.round(p.inCt + p.inAge * 1000) : 0;
        row.sv = Math.round(p.curSpeed || 0);
        row.fm = (p.leap || p.dash || p.knockback) ? 1 : 0; // 점프·돌진·밀려남처럼 서버가 움직이는 중
      }
      players.push(row);
    }

    const boss = this.boss ? {
      x: Math.round(this.boss.x), y: Math.round(this.boss.y), r: Math.round(this.boss.radius),
      hp: Math.ceil(this.boss.hp), mhp: this.boss.maxHp, ph: this.boss.phase,
      st: Math.round(this.boss.stunTimer * 10),
      an: this.boss.animState || 0,
      dead: this.boss.dead ? 1 : 0, bob: Math.round(this.boss.bobPhase * 100),
      spec: {
        id: this.boss.spec.id,
        name: this.boss.spec.name, emoji: this.boss.spec.emoji,
        bodyColor: this.boss.spec.bodyColor, strokeColor: this.boss.spec.strokeColor,
        phase2Aura: this.boss.spec.phase2Aura || null
      },
      chg: this.boss.charge ? {
        ph: this.boss.charge.phase,
        sx: Math.round(this.boss.charge.startX), sy: Math.round(this.boss.charge.startY),
        tx: Math.round(this.boss.charge.targetX), ty: Math.round(this.boss.charge.targetY),
        a: toDeg(this.boss.charge.angle), w: Math.round(this.boss.charge.width),
        p: Math.round((1 - Math.max(0, this.boss.charge.timer / Math.max(0.1, this.boss.charge.maxTimer))) * 100)
      } : null
    } : null;

    for (const c of this.castDirty) this.eventsQueue.push({ k: 'cast', to: c.to, id: c.id, d: c.dmg, h: c.heal, n: c.hits.size });
    this.castDirty.clear();
    const events = this.eventsQueue;
    this.eventsQueue = [];
    this._tickHitByAttacker.clear();
    this._tickBotBossSw = null;

    // 교사 전자칠판 실시간 중계 보드용 초경량 TOP 순위 요약
    const pArr = Array.from(this.players.values());
    const topList = (fn, lim) => pArr
      .map((p) => ({ n: p.name, ch: p.char.id, v: fn(p) }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v)
      .slice(0, lim);
    const board = isBR ? {
      br: 1,
      ra: this.royaleAlive,
      rt: this.royaleTotal,
      stars: topList((p) => p.powerStars || 0, 3),
      kills: topList((p) => p.stats.kills || 0, 3),
      dmg: topList((p) => p.stats.damageDealt, 3),
      tr: 0,
      sb: pArr.filter((p) => p.studyBubble).length
    } : isTeam ? {
      team: this.settings.gameMode === 'team_star' ? 'star' : 'kill',
      stars: topList((p) => p.stats.starsCollected || 0, 3),
      kills: topList((p) => p.stats.kills || 0, 3),
      dmg: topList((p) => p.stats.damageDealt, 3),
      heal: topList((p) => p.stats.healingDone, 2),
      tr: 0,
      sb: pArr.filter((p) => p.studyBubble).length
    } : {
      dmg: topList((p) => p.stats.damageDealt, 3),
      rsc: topList((p) => p.stats.rescues, 2),
      qz: topList((p) => p.stats.quizzesSolved, 2),
      tr: pArr.filter((p) => p.trapped).length,
      sb: pArr.filter((p) => p.studyBubble).length
    };

    // 보스전·팀전 학생 화면의 순위판: 0.5초에 한 번만 보낸다
    const ranks = !isBR && this.snapCount++ % 8 === 0 ? this._contribution() : undefined;
    const scores = isTeam ? this._getTeamScores() : null;
    const ownerTeam = (o) => (isTeam && o ? (o.team === 'red' ? 2 : 1) : undefined);

    return {
      type: 'snap',
      angDeg: 1,
      gm: isBR ? 'br' : (isTeam ? 'team' : 'raid'),
      rk: ranks,
      tw: isTeam ? {
        k: this.settings.gameMode === 'team_star' ? 'star' : 'kill',
        b: scores.blue, r: scores.red, g: this.teamGoal,
        ct: this.teamCount.team ? (this.teamCount.team === 'red' ? 2 : 1) : 0, // 카운트다운 중인 팀
        cs: Math.ceil(this.teamCount.left),
        fp: this.finalRush ? KILL_FINAL_POINTS : 0, // 처치 대결 막판이면 한 번에 얻는 점수
        mp: Math.round((1 - Math.max(0, this.starTimer) / this._starInterval()) * 100) // 다음 별이 나올 때까지의 진행률(%)
      } : undefined,
      ra: this.royaleAlive,
      rt: this.royaleTotal,
      gd: Math.ceil(this.royaleGasDelay),
      cd: Math.round(this.startCountdown * 100), // 쇼다운 시작 카운트다운 남은 시간(1/100초)
      tc: Math.ceil(this.royaleTruce), // 쇼다운 공격 금지 남은 시간(초)
      st: this.state,
      t: Math.round(this.time * 100),
      tl: Math.ceil(this.timeLeft),
      stg: this.bossStage,
      pb: Math.round(this.teamPowerBonus * 100),
      tb: Math.ceil(this.teamBuffTimer),
      uf: Math.round(this.ultFlash * 100),
      si: Math.round(this.stormInset),
      df: Math.round(Math.max(0, this.bossDefeatTimer) * 100),
      dc: this.bossDefeatClimaxDone ? 1 : 0,
      ko: this.koBannerActive ? 1 : 0,
      bn: this.banner ? { t: this.banner.text, c: this.banner.color } : null,
      fw: this.fever && this.fever.wait !== null && this.fever.wait <= FEVER.warn ? [Math.round(this.fever.wait * 10), this.fever.x, this.fever.y] : undefined, // 피버 별이 떨어질 때까지 남은 시간(1/10초)과 자리
      cr: crates,
      pl: players,
      b: boss,
      mn: this.minions.map((m) => ({ id: m.id, x: Math.round(m.x), y: Math.round(m.y), r: Math.round(m.radius), hp: Math.ceil(m.hp), mhp: m.maxHp, c: m.color, s: m.stroke })),
      pr: this.projectiles.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), a: toDeg(p.angle), r: Math.round(p.radius), c: p.color, g: p.glow, sh: p.shape, tm: ownerTeam(p.owner) || (p.team === 'blue' ? 1 : 0), ow: p.ownerId, pg: Math.round(Math.min(1, p.distTraveled / Math.max(1, p.range)) * 100) })),
      lb: this.lobbed.map((l) => ({ sx: Math.round(l.startX), sy: Math.round(l.startY), tx: Math.round(l.targetX), ty: Math.round(l.targetY), p: Math.round(Math.min(1, l.elapsed / l.duration) * 100), ah: Math.round(l.arcHeight), r: Math.round(l.radius), c: l.color, k: l.kind, ow: l.owner ? l.owner.id : null, tm: ownerTeam(l.owner) })),
      rb: this.robots.length ? this.robots.map((r) => ({
        id: r.id, x: Math.round(r.x), y: Math.round(r.y), a: toDeg(r.angle), n: r.shots,
        h: Math.max(1, Math.round((r.hp / r.maxHp) * 100)), l: Math.round((r.timer / r.maxTimer) * 100), ow: r.owner.id, tm: ownerTeam(r.owner)
      })) : undefined,
      zn: this.zones.map((z) => ({ x: Math.round(z.x), y: Math.round(z.y), r: Math.round(z.radius), c: z.color, k: z.kind, st: z.style || '', ic: z.icon || '', a: Math.round(Math.min(1, z.timer / 0.6) * 100), ow: z.owner ? z.owner.id : null, tm: ownerTeam(z.owner) })),
      tg: this.telegraphs.map((tg) => ({ x: Math.round(tg.x), y: Math.round(tg.y), r: Math.round(tg.radius), p: Math.round(Math.min(1, tg.elapsed / tg.duration) * 100), ic: tg.icon })),
      bt: this.beamTelegraphs.map((bt) => ({ x: Math.round(bt.x), y: Math.round(bt.y), ag: bt.angles.map(toDeg), l: Math.round(bt.length), w: Math.round(bt.width), p: Math.round(Math.min(1, bt.elapsed / bt.duration) * 100), f: bt.fired ? 1 : 0, ft: Math.round(bt.flashTimer * 100), c: bt.color, st: bt.style || 'storm' })),
      pk: this.pickups.map((pk) => ({ x: Math.round(pk.x), y: Math.round(pk.y), k: pk.kind, l: Math.round(pk.life) })),
      bd: board,
      ev: events
    };
  }
}

module.exports = { ClassroomRaidSim };
