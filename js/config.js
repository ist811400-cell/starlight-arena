// 별빛 아레나 (Starlight Arena) — 전역 설정, 게임 템포, 강화된 단계별 보스 챌린지 스펙
window.Starlight = window.Starlight || {};

window.Starlight.CONFIG = {
  TILE_SIZE: 56,
  MAP_COLS: 24,
  MAP_ROWS: 18,
  WORLD_WIDTH: 24 * 56,
  WORLD_HEIGHT: 18 * 56,

  TILE: {
    FLOOR: 0,
    WALL: 1,
    BUSH: 2,
    CRATE: 3,
    WATER: 4,
    MINE: 5,
    SPAWN_BLUE: 6,
    SPAWN_RED: 7,
    BOSS_SPAWN: 8
  },

  MODES: {
    STAR_GRAB: 'star_grab',
    BOSS_RAID: 'boss_raid',
    BATTLE_ROYALE: 'battle_royale'
  },

  // 게임 템포 프리셋 (묵직하고 안정된 조작감·여유로운 행동 호흡!)
  TEMPOS: {
    calm: {
      id: 'calm',
      label: '여유롭게 (초등 추천)',
      moveMult: 0.84,
      bulletMult: 0.86,
      reloadMult: 1.28,
      aiFireMult: 1.65,
      bossAttackMult: 1.54,
      telegraphTime: 1.75,
      chargeWindup: 1.32,
      beamWindup: 1.75
    },
    normal: {
      id: 'normal',
      label: '보통 속도',
      moveMult: 0.90,
      bulletMult: 0.92,
      reloadMult: 1.16,
      aiFireMult: 1.38,
      bossAttackMult: 1.30,
      telegraphTime: 1.52,
      chargeWindup: 1.12,
      beamWindup: 1.52
    },
    fast: {
      id: 'fast',
      label: '빠르게 (아케이드)',
      moveMult: 1.00,
      bulletMult: 1.00,
      reloadMult: 1.04,
      aiFireMult: 1.12,
      bossAttackMult: 1.10,
      telegraphTime: 1.28,
      chargeWindup: 0.94,
      beamWindup: 1.28
    }
  },

  DIFFICULTIES: {
    easy: {
      id: 'easy',
      label: '쉬움 (3~4학년 추천)',
      enemyDmgMult: 0.72,
      enemyAimJitter: 0.26,
      enemyFireDelay: 0.55,
      allySmartness: 0.75,
      bossHpMult: 0.8,
      bossDmgMult: 0.75,
      bossSpeedMult: 0.86
    },
    normal: {
      id: 'normal',
      label: '보통 (5~6학년 추천)',
      enemyDmgMult: 0.92,
      enemyAimJitter: 0.16,
      enemyFireDelay: 0.32,
      allySmartness: 0.65,
      bossHpMult: 1.0,
      bossDmgMult: 1.0,
      bossSpeedMult: 1.0
    },
    hard: {
      id: 'hard',
      label: '도전 (고수 모드)',
      enemyDmgMult: 1.15,
      enemyAimJitter: 0.08,
      enemyFireDelay: 0.16,
      allySmartness: 0.55,
      bossHpMult: 1.32,
      bossDmgMult: 1.25,
      bossSpeedMult: 1.12
    }
  },

  // 협력 모드: 가파른 난이도 곡선 & 고유 시그니처 패턴·대필살기 보유 보스 6종 (+무한)
  BOSS_STAGES: [
    {
      stage: 1,
      id: 'slime',
      name: '몽실 먹구름 슬라임',
      emoji: '☁️',
      subtitle: '1단계 · 통통 점프 & 물결 고리',
      ultimateName: '거대 슬라임 대지진',
      ultimateChargeSec: 15,
      baseHp: 52000,
      stageTime: 100,
      radius: 44,
      speed: 58,
      baseDamage: 620,
      heavyDamage: 1200,
      bodyColor: '#0284c7',
      strokeColor: '#bae6fd',
      eyeColor: '#fef08a',
      attackColor: '#38bdf8',
      attackGlow: '#bae6fd',
      hazardColor: '#0ea5e9',
      shieldThresholds: [0.5],
      minionMax: 2,
      patternStyle: 'slime',
      floorColors: ['#312e81', '#2e2a76']
    },
    {
      stage: 2,
      id: 'storm_king',
      name: '번개 먹구름 대왕',
      emoji: '🌩️',
      subtitle: '2단계 · 번개 줄무늬 & 지그재그 돌진',
      ultimateName: '초대형 천둥 대벼락',
      ultimateChargeSec: 14,
      baseHp: 76000,
      stageTime: 105,
      radius: 48,
      speed: 68,
      baseDamage: 720,
      heavyDamage: 1420,
      bodyColor: '#4c1d95',
      strokeColor: '#d8b4fe',
      eyeColor: '#fde047',
      attackColor: '#8b5cf6',
      attackGlow: '#ddd6fe',
      hazardColor: '#7c3aed',
      shieldThresholds: [0.62, 0.25],
      minionMax: 3,
      patternStyle: 'storm',
      floorColors: ['#2e1065', '#3b0764']
    },
    {
      stage: 3,
      id: 'lava_golem',
      name: '화산 거북 대왕',
      emoji: '🔥',
      subtitle: '3단계 · 마그마 오라 각성 · 넓은 돌진 & 등딱지 벌집',
      ultimateName: '화산 대폭발 운석우',
      ultimateChargeSec: 13,
      baseHp: 108000,
      stageTime: 115,
      radius: 52,
      speed: 72,
      baseDamage: 810,
      heavyDamage: 1620,
      bodyColor: '#9a3412',
      strokeColor: '#fdba74',
      eyeColor: '#fef08a',
      attackColor: '#f97316',
      attackGlow: '#fed7aa',
      hazardColor: '#ea580c',
      shieldThresholds: [0.68, 0.30],
      minionMax: 3,
      patternStyle: 'lava',
      phase2TempoMult: 0.76,
      phase2Aura: { outer: 'rgba(249, 115, 22, 0.34)', inner: 'rgba(253, 224, 71, 0.24)', ring: 'rgba(251, 146, 60, 0.78)' },
      floorColors: ['#3f1708', '#351206']
    },
    {
      stage: 4,
      id: 'frost_yeti',
      name: '절대영도 빙하 황제',
      emoji: '❄️',
      subtitle: '4단계 · 서리 오라 · 휘어지는 2연속 돌진 & 얼음 부채꼴',
      ultimateName: '절대영도 빙하 폭풍',
      ultimateChargeSec: 12,
      baseHp: 148000,
      stageTime: 120,
      radius: 54,
      speed: 78,
      baseDamage: 890,
      heavyDamage: 1780,
      bodyColor: '#0369a1',
      strokeColor: '#67e8f9',
      eyeColor: '#e0f2fe',
      attackColor: '#22d3ee',
      attackGlow: '#cffafe',
      hazardColor: '#06b6d4',
      shieldThresholds: [0.72, 0.44, 0.18],
      minionMax: 4,
      patternStyle: 'frost',
      phase2TempoMult: 0.72,
      phase2Aura: { outer: 'rgba(34, 211, 238, 0.34)', inner: 'rgba(186, 230, 253, 0.26)', ring: 'rgba(103, 232, 249, 0.8)' },
      floorColors: ['#164e63', '#124356']
    },
    {
      stage: 5,
      id: 'star_dragon',
      name: '암흑 별빛 대황제',
      emoji: '🐉',
      subtitle: '5단계 · 성운 폭주 오라 · 은하 소용돌이 · 한 바퀴 돌진 & 낙뢰',
      ultimateName: '별빛 소멸 초신성',
      ultimateChargeSec: 11,
      baseHp: 198000,
      stageTime: 130,
      radius: 56,
      speed: 84,
      baseDamage: 980,
      heavyDamage: 1960,
      bodyColor: '#581c87',
      strokeColor: '#facc15',
      eyeColor: '#fde047',
      attackColor: '#ec4899',
      attackGlow: '#fbcfe8',
      hazardColor: '#db2777',
      shieldThresholds: [0.76, 0.50, 0.22],
      minionMax: 5,
      patternStyle: 'dragon',
      phase2TempoMult: 0.68,
      phase2Aura: { outer: 'rgba(168, 85, 247, 0.36)', inner: 'rgba(250, 204, 21, 0.24)', ring: 'rgba(244, 114, 182, 0.82)' },
      floorColors: ['#1e1b4b', '#311042']
    },
    {
      stage: 6,
      id: 'thunder_giant',
      name: '천둥 거신',
      emoji: '🔨',
      subtitle: '6단계 · 천둥 호령 · 교차 번개 · 회전 번개 & 대도약',
      ultimateName: '하늘 가르는 대번개',
      ultimateChargeSec: 11,
      baseHp: 280000,
      stageTime: 155,
      radius: 70,
      speed: 78,
      baseDamage: 1040,
      heavyDamage: 2060,
      bodyColor: '#475569',
      strokeColor: '#7dd3fc',
      eyeColor: '#fde047',
      attackColor: '#60a5fa',
      attackGlow: '#fef3c7',
      hazardColor: '#2563eb',
      shieldThresholds: [0.78, 0.52, 0.24],
      minionMax: 5,
      patternStyle: 'giant',
      phase2TempoMult: 0.7,
      phase2Aura: { outer: 'rgba(56, 189, 248, 0.34)', inner: 'rgba(253, 224, 71, 0.26)', ring: 'rgba(253, 224, 71, 0.85)' },
      floorColors: ['#2b3350', '#242b45']
    }
  ],

  COMBAT: {
    MAX_AMMO: 3,
    // 맞지 않고 이 시간(초)이 지나면 체력이 차오른다. 공격해도 끊기지 않고, 맞으면 처음부터 다시 센다.
    // RATE는 1초에 차오르는 양(최대 체력에 대한 비율). 함께하기는 server/raid_sim.js의 HEAL_ 값을 함께 바꾼다
    AUTO_HEAL_DELAY: 3.0,
    AUTO_HEAL_RATE: 0.12,
    AUTO_HEAL_DELAY_RAID: 3.0,
    AUTO_HEAL_RATE_RAID: 0.06,     // 보스전은 다 같이 싸우므로 절반 속도로 회복한다
    RESPAWN_TIME: 4.5,
    SPAWN_SHIELD_TIME: 2.5,
    // 쇼다운에서만 곱하는 캐릭터별 공격력 배율. 함께하기는 패시브가 있어 server/raid_sim.js의 ROYALE_POWER를 따로 쓴다
    ROYALE_POWER: { splash: 0.82, spark: 1.15, bloom: 1.65, dash: 0.86, popo: 1.30, volt: 1.45, nabi: 1.05, snow: 1.55, luna: 0.78 },
    // 볼트의 궁극기로 세우는 로봇 '너트': 체력, 서 있는 시간(초), 사거리, 쏘는 간격(초), 한 발의 공격력.
    // 함께하기는 server/raid_sim.js의 ROBOT 값을 함께 바꾼다
    ROBOT: { hp: 2600, radius: 20, sec: 8, secRaid: 12, range: 340, fireSec: 0.5, damage: 260 },
    // 별빛 난사(대박 아이템): 이 시간(초) 동안 탄이 줄지 않고 아주 빠르게 쏜다. gap은 캐릭터별 쏘는 간격(초).
    // 함께하기는 server/raid_sim.js의 같은 이름 값을 함께 바꾼다
    BLITZ: {
      sec: 5, chance: 0.10, quizChance: 0.10,
      gap: { splash: 0.16, spark: 0.19, bloom: 0.19, dash: 0.16, popo: 0.22, volt: 0.26, nabi: 0.24, snow: 0.25, luna: 0.30 }
    },
    // 피버 별: 경기마다 한 번 가운데로 떨어진다. 팀전은 잡은 팀 모두, 쇼다운은 잡은 한 명이 별빛 난사를 한다 (초)
    // 앞선 팀이 잡으면 sec, 뒤진 팀이 잡으면 secBehind 동안 이어진다. 자리도 가운데에서 뒤진 팀 쪽으로 shift만큼 옮겨진다. 함께하기는 server/raid_sim.js의 같은 이름 값을 함께 바꾼다
    FEVER: { at: 45, warn: 5, sec: 5, secBehind: 7, shift: 250, atRoyale: 20, secRoyale: 3, life: 25 },
    // 보스전에서만 필살기에 곱하는 배율. 함께하기는 server/raid_sim.js의 같은 이름 값을 함께 바꾼다
    RAID_SUPER_BOOST: 1.6,
    RAID_POWER: { popo: 1.5, nabi: 1.2, snow: 1.8, luna: 1.3 }, // 보스전에서만 곱하는 캐릭터별 공격력
    // 보스전 블룸 꽃밭: 자주 못 쓰는 대신 하나하나가 오래가고 많이 회복시킨다 (초, 회복 배율).
    // 함께하기는 server/raid_sim.js의 같은 이름 값을 함께 바꾼다
    RAID_GARDEN_SEC: 8,
    RAID_GARDEN_HEAL: 3,
    ROYALE_COUNTDOWN_SEC: 3,       // 쇼다운 시작 전 카운트다운(초). 함께하기는 server/raid_sim.js의 같은 이름 값을 함께 바꾼다
    ROYALE_TRUCE_SEC: 8,           // 쇼다운 시작 후 서로 공격할 수 없는 시간(초). 함께하기는 server/raid_sim.js의 같은 이름 값을 함께 바꾼다
    BUSH_REVEAL_DIST: 150,
    BUSH_SHOOT_REVEAL: 1.2,
    GEM_SPAWN_INTERVAL: 7.5,
    GEM_WIN_TARGET: 10,
    GEM_COUNTDOWN: 10.0,
    RESCUE_TIME: 2.0,
    RESCUE_RADIUS: 88,
    QUIZ_COOLDOWN_STAR: 20.0,
    QUIZ_COOLDOWN_RAID: 45.0,   // 보스전과 쇼다운은 자주 풀 수 없다 (함께하기는 server/raid_sim.js의 QUIZ_WAIT)
    QUIZ_COOLDOWN_ROYALE: 45.0,
    QUIZ_INITIAL_WAIT: 4.0,
    QUIZ_FIRST_WAIT: 20.0,      // 보스전 단계와 쇼다운을 시작할 때
    QUIZ_BUFF_DURATION: 5.5,
    SHIELD_DAMAGE_REDUCTION: 0.18,
    SHIELD_BREAK_STUN: 3.5,
    SHIELD_BREAK_BONUS_HP: 0.09
  },

  TEAM: {
    BLUE: 'blue',
    RED: 'red'
  },

  BOT_NAMES: {
    ALLY: ['하늘별', '민트초코', '구름요정', '햇살이', '무지개', '달빛소년', '별사탕'],
    ENEMY: ['번개돌이', '파도왕', '불꽃꼬마', '도토리', '혜성군', '바람결', '코코아']
  },

  DEFAULT_SETTINGS: {
    playerName: '우리반 영웅',
    difficulty: 'normal',
    tempo: 'calm',
    matchDuration: 120,
    quizEnabled: true,
    quizSubject: '전체',
    autoAimMode: false,
    autoFireMode: false,
    soundEnabled: true,
    bgmEnabled: true
  }
};

window.Starlight.getBossStageSpec = function (stageNum) {
  const list = window.Starlight.CONFIG.BOSS_STAGES;
  if (stageNum <= list.length) {
    return { ...list[stageNum - 1] };
  }
  const extra = stageNum - list.length;
  const base = list[(stageNum - 1) % list.length];
  return {
    ...base,
    stage: stageNum,
    name: `각성한 ${base.name} Lv.${stageNum}`,
    subtitle: `${stageNum}단계 · 전설의 무한 도전!`,
    ultimateChargeSec: 11,
    baseHp: Math.round(230000 * Math.pow(1.3, extra)),
    stageTime: 145,
    speed: Math.min(96, base.speed + extra * 4),
    baseDamage: Math.round(base.baseDamage * (1 + extra * 0.12)),
    heavyDamage: Math.round(base.heavyDamage * (1 + extra * 0.12)),
    shieldThresholds: [0.76, 0.5, 0.24],
    minionMax: Math.min(5, 4 + Math.floor(extra / 2))
  };
};
