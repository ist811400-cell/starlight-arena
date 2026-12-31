// 별빛 아레나 — 16인+ 학급 협동 보스 레이드 권위 서버 시뮬레이션 엔진 (30Hz)
const Supers = require('../js/supers.js'); // 궁극기 규칙 (혼자 하기와 같은 파일)
const Terrain = require('../js/terrain.js'); // 보스전 단계별 지형 (학생 화면과 같은 파일)
const FloorAttacks = require('../js/floor_attacks.js'); // 보스별 바닥 공격 모양 (학생 화면과 같은 파일)
const BossCharge = require('../js/boss_charge.js'); // 보스별 돌진 길 (학생 화면과 같은 파일)
const BossMoves = require('../js/boss_moves.js'); // 보스마다 하나씩 있는 특별 공격 (학생 화면과 같은 파일)
const Cards = require('../js/power_cards.js'); // 강화 카드 목록과 값 (학생 화면과 같은 파일)
const Passives = require('../js/passives.js'); // 캐릭터 패시브 (학생 화면과 같은 파일)
const BossFinale = require('../js/boss_finale.js'); // 보스 격파 연출의 시간표 (학생 화면과 같은 파일)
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
const HEAL_RATE_RAID = 0.03; // 함께하기 보스전. 혼자 하기(js/config.js)는 0.06 그대로 둔다
const NO_QUIZ_HEAL = 2; // 퀴즈를 끄고 하는 보스전은 회복을 이만큼 곱한다
const ROYALE_COUNTDOWN_SEC = 3; // 쇼다운 시작 전 카운트다운(초). 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const ROYALE_TRUCE_SEC = 8; // 쇼다운 시작 후 서로 공격할 수 없는 시간(초). 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
// 팀전(별 모으기 / 처치 대결) 규칙
const TEAM_MIN_PLAYERS = 10; // 이보다 적으면 봇으로 채운다 (5 대 5)
// 봇으로 채우지 않을 때 인원이 적은 팀의 최대 체력을 올린다. 모드별로 상대가 1배 더 많을 때마다 더하는 비율(봇끼리 겨뤄 반반쯤 이기게 맞췄다), max: 가장 많이 올려도 이만큼
const SMALL_TEAM = { team_kill: 1.2, team_star: 2.4, team_zone: 2.4, max: 2 };
const TEAM_MATCH_TIME = { team_star: 180, team_kill: 180, team_zone: 180 }; // 제한 시간(초)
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
// 거점 점령전: 거점 안에 우리 팀만 있으면 점령도가 오르고, 먼저 100%가 되면 이긴다
const ZONE = {
  speed: 2.2, speedPair: 1.35, // 1초에 오르는 점령도(%). 거점이 두 개인 지도는 speedPair
  crowd: [0, 1, 1.25, 1.4], // 거점 안의 우리 팀 수에 따른 배율 (3명부터 같다)
  big: 18, // 이 인원부터 거점이 커진다
  finalSec: 30, finalMult: 1.5, finalRespawn: 3.5, // 막판(초), 막판의 점령 배율, 막판에 다시 나오는 시간(초)
  overSec: 15, overGap: 15, overLeave: 1, // 연장전의 최대 시간(초), 연장전이 열리는 점수 차(%), 이만큼(초) 거점을 비우면 끝난다
  feverAt: 50, feverShift: 220,
  winSec: 3.4, // 이긴 장면을 보여 주는 시간(초)
  score: 220 // 거점을 지킨 1초를 활약 점수 몇 점으로 칠지
};
const ZONE_INSIDE = new Set(['splash', 'nabi', 'snow', 'dash']); // 거점 안쪽에서 싸우는 봇
const TEAM_NAMES = { blue: '파랑 팀', red: '빨강 팀' };
const TEAM_COLORS = { blue: '#38bdf8', red: '#fb7185' };
// 보스전에서만 필살기에 곱하는 배율 (혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다)
const RAID_SUPER_BOOST = 1.6;
const RAID_POWER = { popo: 1.5, nabi: 1.2, snow: 1.35, luna: 1.3 }; // 보스전에서만 곱하는 캐릭터별 공격력 (눈꽃 과도한 화력 조정)
// 보스전 블룸 꽃밭: 자주 못 쓰는 대신 하나하나가 오래가고 많이 회복시킨다 (초, 회복 배율)
// 회복 배율은 함께하기만 1.5다(여럿이 깔면 피가 너무 금방 차서 줄였다). 혼자 하기는 js/config.js의 같은 이름 값(3)을 쓴다
const RAID_GARDEN_SEC = 8;
const RAID_GARDEN_HEAL = 0.75;
// 보스를 깬 뒤 투표로 받는 보너스(함께하기). power: 공격력, vitality: 최대 체력(+자동회복), sup: 궁극기 피해(+충전속도), garden: 블룸 꽃밭 회복. 모두 끝까지 쌓인다
const UPGRADE = { power: 0.35, vitality: 0.18, sup: 0.5, garden: 0.25, vitRegen: 0.25, supCharge: 0.15 };
// 볼트의 궁극기로 세우는 로봇 '너트'. 혼자 하기는 js/config.js의 ROBOT 값을 함께 바꾼다
const ROBOT = {
  hp: 2600, radius: 20,
  sec: 8, secRaid: 12, // 서 있는 시간(초)
  range: 340, fireSec: 0.5, damage: 260 // 사거리, 쏘는 간격(초, 게임 속도에 따라 늘어난다), 한 발의 공격력
};
// 별빛 난사(대박 아이템): 이 시간(초) 동안 탄이 줄지 않고 아주 빠르게 쏜다. 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const BLITZ = {
  sec: 5,
  chance: 0.10, // 보급품이 나올 때 별빛 난사일 확률
  quizChance: 0.10, // 퀴즈를 맞혔을 때 덤으로 나올 확률
  gap: { splash: 0.16, spark: 0.19, bloom: 0.19, dash: 0.16, popo: 0.22, volt: 0.26, nabi: 0.24, snow: 0.25, luna: 0.30 } // 캐릭터별 쏘는 간격(초)
};
// 피버 별: 경기마다 한 번 가운데로 떨어진다. 팀전은 잡은 팀 모두, 쇼다운은 잡은 한 명이 별빛 난사를 한다 (초)
// 앞선 팀이 잡으면 sec, 뒤진 팀이 잡으면 secBehind 동안 이어진다. 자리도 가운데에서 뒤진 팀 쪽으로 shift만큼 옮겨져 역전 기회가 된다. 혼자 하기는 js/config.js의 같은 이름 값을 함께 바꾼다
const FEVER = { at: 45, warn: 5, sec: 5, secBehind: 7, shift: 250, atRoyale: 20, secRoyale: 3, life: 25 };
// 함께하기 보스전 구조 시간(초). 인원이 crowd명 이상이면 같은 단계에서 갇힐 때마다 more씩 max까지 늘어난다
const RESCUE = { sec: 2, more: 1, max: 5, crowd: 12 };
const MAX_HUMAN_PLAYERS = 36;
const KICK_COOLDOWN_MS = 12000;
const MAX_PROJECTILES = 230;
const MAX_ALLY_PROJECTILES = 190;
const MAX_ZONES = 26;
const MAX_EVENTS_PER_SNAP = 36;
// 초등 교실 기본 비속어·부적절 닉네임 필터
const BAD_NAME_RE = /시발|씨발|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|지랄|ㅈㄹ|개새|새끼|존나|ㅈㄴ|미친놈|미친년|엿먹|닥쳐|꺼져|죽어|섹스|야동|fuck|shit|bitch|asshole/i;
// 별빛 여권 칭호 화이트리스트 (서버에서 허용 목록 외 문자열 차단)
const VALID_TITLES = new Set([
  '새싹 별빛', '퀴즈 새싹', '퀴즈 마스터', '국어 달인', '사회 박사', '영어 고수',
  '수학 천재', '구조 천사', '치유의 손길', '용 사냥꾼', '쇼다운 왕', '별빛 전설'
]);
const RESCUE_SHIELD = 0.5; // 구조된 친구와 구해 준 친구의 보호막(초)
const QUIZ_MISS_GUARD = 1.0; // 퀴즈를 틀리거나 시간이 끝난 뒤 무적(초)
const MUTATOR_IDS = ['none', 'super_fest', 'quiz_rush', 'loot_rain', 'random_terrain'];
const PVP_TERRAIN_STAGES = [2, 4, 5]; // 바람길, 얼음판, 별빛 문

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

const mirrorQuad = (quarter, flipSpawn = false) => {
  const top = quarter.map((row) => {
    const rev = [...row].reverse().join('');
    return row + (flipSpawn ? rev.replace(/1/g, '2') : rev);
  });
  return [...top, ...[...top].reverse()];
};

// 48x36 쇼다운 맵 로테이션 (3종: 보물창고 숲 / 사방 수풀 미로 / 십자 요새)
const SHOWDOWN_QUARTER_1 = [
  '########################',
  '#.......................',
  '#..1....CC....BBBB......',
  '#.............BBBB......',
  '#...##...B.........##..C',
  '#...#....B..1......#....',
  '#........BBBB...........',
  '#..C.....BBBB....C......',
  '#....BB........###......',
  '#.1..BB...C....#........',
  '#.......................',
  '#...###...BBBB....C.....',
  '#...#.....BBBB..........',
  '#.......C........BBB..C.',
  '#..1.............BBB....',
  '#.......##...C..........',
  '#..BB...#.........C.....',
  '#..BB......1............'
];
const SHOWDOWN_QUARTER_2 = [
  '########################',
  '#.......................',
  '#..1..###...CC..........',
  '#.....#..........BBBB...',
  '#..C..#..1.......BBBB...',
  '#................C......',
  '#....BBBB....##.........',
  '#....BBBB....##....C....',
  '#..C....................',
  '#.......###.....BBBB....',
  '#.1.....#..C....BBBB....',
  '#.......#...............',
  '#...BB.......C.....###..',
  '#...BB..1..........#....',
  '#...............C.......',
  '#..###...C..........BB..',
  '#..#..........1.....BB..',
  '#.......CC..............'
];
const SHOWDOWN_LAYOUTS = [
  // look: 바닥 분위기(js/arena_look.js), land: 지도의 장치(js/terrain.js의 LANDS), tip: 시작 전에 이름 아래 나오는 한 줄
  { name: '보물창고 숲', tip: '가운데 보물 상자를 노려 보세요!', layout: SHOWDOWN_LAYOUT },
  { name: '사방 수풀 미로', look: 'map_night', land: 'maze', tip: '별빛 문에 들어가면 같은 색 문으로 순간이동해요!', layout: mirrorQuad(SHOWDOWN_QUARTER_1, false) },
  { name: '십자 요새 아레나', look: 'map_ice', land: 'fortress', tip: '파란 얼음판 위에서는 미끄러워요!', layout: mirrorQuad(SHOWDOWN_QUARTER_2, false) }
];

// 38x24 팀전 맵 로테이션 (3종: 기본 별빛 숲 / 쌍둥이 다리 격전지 / 비밀 수풀 정원)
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
const TEAM_QUARTER_1 = [
  '###################',
  '#..................',
  '#..1....####.......',
  '#.......#....C..BB.',
  '#..BB...........BB.',
  '#1.BB..C....###....',
  '#...........#......',
  '#....###....#..C...',
  '#.1..#.............',
  '#.......BB....##...',
  '#..C....BB.........',
  '#1..........C......'
];
const TEAM_QUARTER_2 = [
  '###################',
  '#..................',
  '#..1..BBB......BB..',
  '#.....BBB..C...BB..',
  '#..#...............',
  '#1.#...BB...#..BBB.',
  '#......BB...#..BBB.',
  '#..C............C..',
  '#.1....##...BB.....',
  '#......##...BB..C..',
  '#...BBB............',
  '#1..BBB............'
];
const TEAM_LAYOUT = mirrorQuad(TEAM_QUARTER, true);
const TEAM_LAYOUTS = [
  // zones: 거점 [가로 칸, 세로 칸, 반지름, 사람이 많을 때 반지름]
  { name: '별빛 숲 아레나', tip: '수풀에 숨어 빈틈을 노려 보세요!', zones: [[19, 12, 195, 220]], layout: TEAM_LAYOUT },
  { name: '쌍둥이 다리 격전지', look: 'map_cloud', land: 'bridge', tip: '두 줄기 바람길 위에서는 빨라져요!', zones: [[19, 6.5, 155, 175], [19, 17.5, 155, 175]], layout: mirrorQuad(TEAM_QUARTER_1, true) },
  { name: '비밀 수풀 정원', look: 'map_temple', land: 'garden', tip: '별빛 문이 정원 양쪽을 이어 줘요!', zones: [[19, 12, 185, 210]], layout: mirrorQuad(TEAM_QUARTER_2, true) }
];

const CHARACTERS = {
  splash: { id: 'splash', name: '스플래시', emoji: '💧', color: '#0ea5e9', accent: '#bae6fd', dark: '#0369a1', maxHp: 4800, speed: 242, radius: 21, reloadTime: 1.32, attackRange: 290, aimSpread: 0.44, superRange: 335, superRadius: 138 },
  spark:  { id: 'spark',  name: '스파크',   emoji: '✨', color: '#f59e0b', accent: '#fef08a', dark: '#b45309', maxHp: 3450, speed: 236, radius: 19, reloadTime: 1.22, attackRange: 440, superRange: 530 },
  bloom:  { id: 'bloom',  name: '블룸',     emoji: '🌸', color: '#ec4899', accent: '#fbcfe8', dark: '#9d174d', maxHp: 3650, speed: 236, radius: 19, reloadTime: 1.18, attackRange: 370, superRange: 340, superRadius: 150 },
  dash:   { id: 'dash',   name: '대시',     emoji: '💨', color: '#10b981', accent: '#a7f3d0', dark: '#047857', maxHp: 3100, speed: 278, radius: 18, reloadTime: 1.05, attackRange: 290, superRange: 270 },
  popo:   { id: 'popo',   name: '포포',     emoji: '🎨', color: '#8b5cf6', accent: '#ddd6fe', dark: '#5b21b6', maxHp: 3150, speed: 232, radius: 19, reloadTime: 1.40, attackRange: 395, aimRadius: 78, superRange: 410 },
  volt:   { id: 'volt',   name: '볼트',     emoji: '🔧', color: '#ef4444', accent: '#fed7aa', dark: '#991b1b', maxHp: 3350, speed: 234, radius: 19, reloadTime: 1.26, attackRange: 375, superRange: 300 },
  nabi:   { id: 'nabi',   name: '나비',     emoji: '🎣', color: '#64748b', accent: '#e2e8f0', dark: '#334155', maxHp: 4200, speed: 240, radius: 19, reloadTime: 1.20, attackRange: 165, aimSpread: 1.9, superRange: 460 },
  snow:   { id: 'snow',   name: '눈꽃',     emoji: '⛄', color: '#7196dc', accent: '#e3efff', dark: '#33507f', maxHp: 4000, speed: 234, radius: 19, reloadTime: 1.24, attackRange: 345, superRange: 95, superRadius: 95 },
  luna:   { id: 'luna',   name: '루나',     emoji: '🌙', color: '#6366f1', accent: '#e0e7ff', dark: '#312e81', maxHp: 2850, speed: 236, radius: 19, reloadTime: 1.48, attackRange: 560, superRange: 720 }
};

// 쇼다운에서만 곱하는 캐릭터별 공격력 배율 (패시브까지 넣고 우승률을 고르게 맞춘 값. 혼자 하기는 패시브가 없어 js/config.js의 ROYALE_POWER를 따로 쓴다)
const ROYALE_POWER = { splash: 0.82, spark: 1.09, bloom: 1.65, dash: 0.86, popo: 1.45, volt: 1.48, nabi: 1.05, snow: 1.55, luna: 0.78 };
// 쇼다운에서 절반이 탈락하기 전에 쓰러진 학생은 퀴즈를 맞히면 한 번만 돌아온다. open: 쓰러진 뒤 문제가 열릴 때까지(초), people: 이보다 적게 시작한 판에는 없다
// room: 독구름이 이보다 가까이 닫혔으면 돌아올 자리가 없어 부활도 없다
const COMEBACK = { open: 1.7, people: 4, stars: 0.5, shield: 4, guard: 2.4, room: 420 };
// 탈락한 학생의 응원 퀴즈: 맞히면 모두가 먹을 수 있는 보급품이 떨어진다. wait, miss: 맞히거나 틀린 뒤 기다리는 시간(초), shard: 별 조각 1개를 받는 정답 수, max: 떨어져 있을 수 있는 보급품 수
const CHEER = { wait: 12, miss: 16, shard: 2, max: 10 };
// 2인 쇼다운: 쓰러져도 짝이 버티면 wait초 뒤 짝 옆으로 돌아온다. 퀴즈를 맞히면 바로 돌아온다. follow: 봇이 짝에게서 이만큼 멀어지면 따라간다
const DUO = { wait: 15, follow: 230 };
const EMOTE = { kinds: 6, show: 2.4, gap: 4 }; // 감정 표현: 가짓수, 보이는 시간(초), 다시 쓸 때까지(초). 그림은 js/emotes.js
const INTRO_SEC = 3.6; // 학생끼리 겨루는 모드에서 3, 2, 1을 세기 전에 누가 나오는지 소개하는 시간(초)
const GUESS_SEC = 12; // 쇼다운에서 탈락한 뒤 우승할 친구를 고를 수 있는 시간(초)
// 쇼다운에서 상자에 줄 때만 더 곱하는 피해. 포포는 한 상자에 공격이 5번 들어 혼자 느렸다(이제 3번)
// 루나는 가까이에서 약해 상자를 깨기 답답하다
const ROYALE_CRATE = { popo: 1.5, luna: 1.45 };

// 팀전에서만 곱하는 캐릭터별 공격력 배율. 별 모으기와 처치 대결은 유리한 캐릭터가 달라 따로 둔다
const TEAM_POWER = {
  team_star: { splash: 0.8, spark: 1.05, bloom: 1.45, dash: 1.36, popo: 0.77, volt: 1.68, nabi: 0.95, snow: 1.6, luna: 0.98 },
  team_kill: { splash: 1.07, spark: 0.98, bloom: 1.1, dash: 1.7, popo: 0.72, volt: 1.32, nabi: 1.1, snow: 1.5, luna: 0.68 },
  team_zone: { splash: 0.64, spark: 1, bloom: 1.45, dash: 1.25, popo: 0.78, volt: 1.27, nabi: 0.98, snow: 1.48, luna: 1.15 }
};

// 궁극기로 쏜 탄인지 (맞았을 때 크게 보여 준다)
const isSuperShot = (shape) => shape === 'laser' || shape === 'meteor_pierce';

const TEMPOS = {
  calm:   { id: 'calm',   label: '여유롭게 (초등 추천)', moveMult: 0.84, bulletMult: 0.86, reloadMult: 1.28, bossAttackMult: 1.54, telegraphTime: 1.75, chargeWindup: 1.32, beamWindup: 1.75 },
  normal: { id: 'normal', label: '보통 속도',            moveMult: 0.90, bulletMult: 0.92, reloadMult: 1.16, bossAttackMult: 1.30, telegraphTime: 1.52, chargeWindup: 1.12, beamWindup: 1.52 },
  fast:   { id: 'fast',   label: '빠르게 (아케이드)',    moveMult: 1.00, bulletMult: 1.00, reloadMult: 1.04, bossAttackMult: 1.10, telegraphTime: 1.28, chargeWindup: 0.94, beamWindup: 1.28 }
};

// 함께하기의 빠르기. 위 표에 한꺼번에 곱한다 (0.9 = 10% 느리게). 혼자 하기는 js/config.js의 표를 그대로 쓴다
const COOP_PACE = 0.9;
for (const t of Object.values(TEMPOS)) {
  t.moveMult *= COOP_PACE;
  t.bulletMult *= COOP_PACE;
  for (const k of ['reloadMult', 'bossAttackMult', 'telegraphTime', 'chargeWindup', 'beamWindup']) t[k] /= COOP_PACE;
}
const FIRE_GAP = 0.54 / COOP_PACE; // 공격과 공격 사이의 가장 짧은 시간(초)
const SHOT_KEEP = 0.7; // 손을 떼어 쏜 한 발은 바로 못 쏘면 이만큼 기다렸다가 나간다(초)
const GAS_SPEED = 13.3; // 쇼다운 독구름이 1초에 다가오는 거리
const GAS_RUSH = { people: 3, sec: 10, max: 3 }; // 이만큼만 남으면 독구름이 sec초마다 처음 빠르기만큼씩 더 빨라진다(최대 max배). 서로 피하기만 하며 늘어지지 않게 한다
const ROYALE_HP = 1.2; // 쇼다운에서만 곱하는 최대 체력

// 가득 찬 체력에서 한 방에 갇히지 않는 규칙. full: 가득으로 보는 체력, left: 남는 체력, sec: 한 번으로 보는 시간(초)
const LAST_STAND = { full: 0.95, left: 0.1, sec: 0.35 };
const BANNER_WAIT = 3; // 피하라는 알림에 밀린 알림은 이만큼 지나면 버린다(초)
const MIN_WARN = 1.1; // 보스 공격이 터지기 전에 보여 주는 가장 짧은 예고(초)

// 보스전 역전 퀴즈. 갇힌 친구가 많아지면 '역전 찬스'가 열리고, 가장 먼저 개인 퀴즈를 맞힌 한 명이 판을 뒤집는다
// 갇힌 친구가 모두 체력이 가득 차서 풀려나고, 보스가 멈추고 크게 다친다
// share: 이만큼 갇히면 열림, close: 이보다 줄면 닫힘, stun: 보스가 멈추는 시간(초), hit: 보스가 잃는 체력 비율, fall: 모두 갇힌 뒤 문제가 뜰 때까지(초)
// 역전은 단계마다 한 번뿐이다. 아직 쓰지 않았는데 모두 갇히면 바로 끝나지 않고 다 같이 퀴즈를 푼다 (마지막 찬스)
const QUIZ_CHANCE = { share: 0.5, close: 0.25, stun: 4, hit: 0.15, fall: 1.3 };
// 보스전 봇도 학생처럼 개인 퀴즈를 푼다. first·gap: 푸는 간격(초), solve: 푸는 데 걸리는 시간, stuck: 갇힌 뒤 열 때까지, right: 정답률
// 개인 퀴즈를 다시 풀 수 있을 때까지 기다리는 시간(초). first는 보스전 단계나 쇼다운을 시작할 때
const QUIZ_GUARD = 1.4; // 답을 낸 뒤 정답 창이 화면을 가리는 동안(1.1초)과 창이 닫힌 직후까지 다치지 않는다(초)
const QUIZ_WAIT = { raid: 45, royale: 45, team: 30, first: 20 };
const BOT_QUIZ = { first: [20, 45], gap: [45, 60], solve: [4, 9], stuck: [1.5, 3.5], join: 0.5, right: 0.75 };
const between = ([a, b]) => a + Math.random() * (b - a);

const DIFFICULTIES = {
  easy:   { id: 'easy',   label: '쉬움 (3~4학년)', bossHpMult: 0.80, bossDmgMult: 0.85, bossSpeedMult: 0.86 },
  normal: { id: 'normal', label: '보통 (5~6학년)', bossHpMult: 1.00, bossDmgMult: 1.15, bossSpeedMult: 1.00 },
  hard:   { id: 'hard',   label: '도전 (고수)',    bossHpMult: 1.32, bossDmgMult: 1.40, bossSpeedMult: 1.12 }
};

const BOSS_STAGES = [
  {
    stage: 1, id: 'slime', name: '몽실 먹구름 슬라임', emoji: '☁️',
    subtitle: '1단계 · 통통 점프 & 물결 고리', ultimateName: '거대 슬라임 대지진',
    baseHp: 52000, stageTime: 105, radius: 48, speed: 62, baseDamage: 620, heavyDamage: 1200,
    bodyColor: '#0284c7', strokeColor: '#bae6fd', eyeColor: '#fef08a', attackColor: '#38bdf8', attackGlow: '#bae6fd', hazardColor: '#0ea5e9',
    shieldThresholds: [0.5], minionMax: 3, patternStyle: 'slime', floorColors: ['#312e81', '#2e2a76']
  },
  {
    stage: 2, id: 'storm_king', name: '번개 먹구름 대왕', emoji: '🌩️',
    subtitle: '2단계 · 번개 줄무늬 & 지그재그 돌진', ultimateName: '초대형 천둥 대벼락',
    baseHp: 76000, stageTime: 110, radius: 52, speed: 70, baseDamage: 720, heavyDamage: 1420,
    bodyColor: '#4c1d95', strokeColor: '#d8b4fe', eyeColor: '#fde047', attackColor: '#8b5cf6', attackGlow: '#ddd6fe', hazardColor: '#7c3aed',
    shieldThresholds: [0.62, 0.25], minionMax: 4, patternStyle: 'storm', floorColors: ['#2e1065', '#3b0764']
  },
  {
    stage: 3, id: 'lava_golem', name: '화산 거북 대왕', emoji: '🔥',
    subtitle: '3단계 · 마그마 오라 각성 · 넓은 돌진 & 등딱지 벌집', ultimateName: '화산 대폭발 운석우',
    baseHp: 108000, stageTime: 115, radius: 56, speed: 72, baseDamage: 810, heavyDamage: 1620,
    bodyColor: '#9a3412', strokeColor: '#fdba74', eyeColor: '#fef08a', attackColor: '#f97316', attackGlow: '#fed7aa', hazardColor: '#ea580c',
    shieldThresholds: [0.68, 0.30], minionMax: 4, patternStyle: 'lava',
    phase2TempoMult: 0.76,
    phase2Aura: { outer: 'rgba(249, 115, 22, 0.34)', inner: 'rgba(253, 224, 71, 0.24)', ring: 'rgba(251, 146, 60, 0.78)' },
    floorColors: ['#3f1708', '#351206']
  },
  {
    stage: 4, id: 'frost_yeti', name: '절대영도 빙하 황제', emoji: '❄️',
    subtitle: '4단계 · 서리 오라 · 휘어지는 2연속 돌진 & 얼음 부채꼴', ultimateName: '절대영도 빙하 폭풍',
    baseHp: 148000, stageTime: 120, radius: 58, speed: 78, baseDamage: 890, heavyDamage: 1780,
    bodyColor: '#0369a1', strokeColor: '#67e8f9', eyeColor: '#e0f2fe', attackColor: '#22d3ee', attackGlow: '#cffafe', hazardColor: '#06b6d4',
    shieldThresholds: [0.72, 0.44, 0.18], minionMax: 5, patternStyle: 'frost',
    phase2TempoMult: 0.72,
    phase2Aura: { outer: 'rgba(34, 211, 238, 0.34)', inner: 'rgba(186, 230, 253, 0.26)', ring: 'rgba(103, 232, 249, 0.8)' },
    floorColors: ['#164e63', '#124356']
  },
  {
    stage: 5, id: 'star_dragon', name: '암흑 별빛 대황제', emoji: '🐉',
    subtitle: '5단계 · 성운 폭주 오라 · 은하 소용돌이 · 한 바퀴 돌진 & 낙뢰', ultimateName: '별빛 소멸 초신성',
    baseHp: 198000, stageTime: 130, radius: 60, speed: 84, baseDamage: 980, heavyDamage: 1960,
    bodyColor: '#581c87', strokeColor: '#facc15', eyeColor: '#fde047', attackColor: '#ec4899', attackGlow: '#fbcfe8', hazardColor: '#db2777',
    shieldThresholds: [0.76, 0.50, 0.22], minionMax: 6, patternStyle: 'dragon',
    phase2TempoMult: 0.68,
    phase2Aura: { outer: 'rgba(168, 85, 247, 0.36)', inner: 'rgba(250, 204, 21, 0.24)', ring: 'rgba(244, 114, 182, 0.82)' },
    floorColors: ['#1e1b4b', '#311042']
  },
  {
    stage: 6, id: 'thunder_giant', name: '천둥 거신', emoji: '🔨',
    subtitle: '6단계 · 천둥 호령 · 교차 번개 · 회전 번개 & 대도약', ultimateName: '하늘 가르는 대번개',
    baseHp: 232000, stageTime: 155, radius: 72, speed: 78, baseDamage: 1040, heavyDamage: 2060,
    bodyColor: '#475569', strokeColor: '#7dd3fc', eyeColor: '#fde047', attackColor: '#60a5fa', attackGlow: '#fef3c7', hazardColor: '#2563eb',
    shieldThresholds: [0.78, 0.52, 0.24], minionMax: 6, patternStyle: 'giant',
    phase2TempoMult: 0.7,
    phase2Aura: { outer: 'rgba(56, 189, 248, 0.34)', inner: 'rgba(253, 224, 71, 0.26)', ring: 'rgba(253, 224, 71, 0.85)' },
    floorColors: ['#2b3350', '#242b45']
  }
];

const BOT_NAMES = [
  '하늘별', '민트초코', '구름요정', '햇살이', '무지개', '달빛소년', '별사탕',
  '파도왕', '도토리', '바람결', '코코아', '초록잎', '솔방울', '눈꽃송이', '새싹이', '번개돌이'
];

// 7단계부터 되풀이되는 각성 보스. 6단계보다 약해지지 않게 피해는 6단계 보스의 값에서 시작한다
const AWAKE = { hp: 315000, hpUp: 1.065, hurt: 0.2 };

function getBossStageSpec(stageNum) {
  if (stageNum <= BOSS_STAGES.length) return { ...BOSS_STAGES[stageNum - 1] };
  const extra = stageNum - BOSS_STAGES.length;
  const base = BOSS_STAGES[(stageNum - 1) % BOSS_STAGES.length];
  return {
    ...base,
    stage: stageNum,
    name: `각성한 ${base.name} Lv.${stageNum}`,
    subtitle: `${stageNum}단계 · 전설의 무한 도전!`,
    baseHp: Math.round(AWAKE.hp * Math.pow(AWAKE.hpUp, extra)),
    stageTime: 150,
    speed: Math.min(96, base.speed + extra * 4),
    baseDamage: Math.round(BOSS_STAGES[BOSS_STAGES.length - 1].baseDamage * (1 + extra * AWAKE.hurt)),
    heavyDamage: Math.round(BOSS_STAGES[BOSS_STAGES.length - 1].heavyDamage * (1 + extra * AWAKE.hurt)),
    shieldThresholds: [0.76, 0.5, 0.24],
    minionMax: Math.min(8, 5 + Math.floor(extra / 2))
  };
}

// 한 사람의 강화 카드 묶음. bonus: 별 조각으로 더 받은 카드 수, best: 모드마다 1분 활약 점수의 최고 기록
const newDeck = () => ({ lv: {}, picks: 0, offer: null, redraw: 0, shards: 0, bonus: 0, best: {}, gain: null, today: false });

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
      startStage: 1, // 협동 레이드를 시작할 보스 단계 (1~6)
      royaleDuo: false, // 쇼다운을 둘씩 한 팀으로 하는지
      emotes: true, // 감정 표현을 쓸 수 있는지
      fillBots: true, // 쇼다운과 팀전에서 빈자리를 봇으로 채울지
      teamPick: true, // 팀전 대기실에서 학생이 팀을 직접 바꿀 수 있는지
      introMode: 'manual', // manual (교사 직접 넘김) | auto10 (10초 자동) | auto6 (6초 자동)
      mutator: 'none', // none | super_fest | quiz_rush | loot_rain | random_terrain
      mapVariant: 'auto' // auto | 0 | 1 | 2
    };

    this.bestRecord = { clearedStages: 0, reachedStage: 0 };
    this.mapRotIdx = 0;
    this.activeMapName = '보스 레이드 성소';
    this.pvpTerrainStage = 0;
    this.classFever = { cur: 0, need: 4 };
    this.matchQuizStats = new Map();
    this.players = new Map(); // id -> playerObj
    this.seatMemo = new Map(); // 나간 학생의 팀 (이름 -> 팀). 새로 고침해도 같은 팀으로 돌아온다
    this.cardRound = 0; // 지금까지 끝난 경기 수 = 한 사람이 고를 수 있는 강화 카드 수
    this.deckMemo = new Map(); // 이름 -> 모은 강화 카드. 새로 고침해도 그대로 돌려받는다
    this.leftNames = new Set(); // 스스로 나간 학생의 이름 (내보낸 학생은 빼 둔다)
    this.awayMemo = new Map(); // 보스전·팀전 도중 나간 학생의 상태 (이름표 열쇠나 이름 -> { p, stage, vits, dead }). 다시 들어오면 그대로 이어서 한다
    this.vitPicks = 0; // 이번 경기에서 최대 체력 보너스를 고른 횟수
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
    this.igloos = []; // 눈꽃이 세운 이글루
    this.zones = [];
    this.telegraphs = [];
    this.floorAtk = null;
    this.bossMove = null;
    this.pickups = [];
    this.pickupTimer = 9.0;
    this.crateHpMap = new Map();
    this.royaleTotal = 16;
    this.botsOn = true; // 이번 판의 빈자리를 봇으로 채우는지
    this.teamHp = { blue: 1, red: 1 }; // 인원이 적은 팀에 곱하는 최대 체력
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
    this.startStage = 1; // 이번 경기를 시작한 보스 단계
    this.bossStage = 1;
    this.clearedStages = 0;
    this.teamPowerBonus = 0;
    this.superPicks = 0; // 궁극기 보너스를 고른 횟수
    this.teamBuffTimer = 0;
    this.bossShieldBreaks = 0;
    this.bossUltimatesSuffered = 0;
    this.ultFlash = 0;
    this.stormInset = 0;
    this.bossDefeatTimer = 0;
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
    this.roomLocked = false;
    this._kickUntil = new Map();
    this._cratesSync = 3;
    this._bossSpecSync = 3;
    this._floorFreeCache = null;
    this.globalQuizCd = 0;
  }

  isBattleRoyale() {
    return this.settings && this.settings.gameMode === 'battle_royale';
  }

  // 2인 쇼다운인지. 경기를 시작할 때 정해져 도중에 바뀌지 않는다
  isDuo() {
    return !!this.duoOn && this.isBattleRoyale();
  }

  // 2인 쇼다운의 짝들. 봇 없이 할 때 한 명이 남으면 셋이 한 팀이 되어 둘일 수 있다
  _matesOf(p) {
    if (!p.duo || !this.isDuo()) return [];
    return [...this.players.values()].filter((a) => a !== p && a.duo === p.duo);
  }

  // 2인 쇼다운의 짝. 둘이면 버티고 있는 쪽을 고른다. 없으면 undefined
  _mateOf(p) {
    if (!p.duo || !this.isDuo()) return undefined;
    let down;
    for (const a of this.players.values()) {
      if (a === p || a.duo !== p.duo) continue;
      if (!a.eliminated) return a;
      down = down || a;
    }
    return down;
  }

  // 두 팀으로 나누어 싸우는 모드인지 (별 모으기 / 처치 대결)
  isTeamMode() {
    return !!this.settings && TEAM_MATCH_TIME[this.settings.gameMode] > 0;
  }

  // 학생끼리 겨루는 모드인지 (쇼다운 + 팀전)
  isPvp() {
    return this.isBattleRoyale() || this.isTeamMode();
  }

  // owner의 공격이 other에게 통하는지. 팀전에서는 같은 편을 맞히지 않는다
  _isFoe(owner, other) {
    if (!owner) return true;
    if (owner.id === other.id) return false;
    if (this.isDuo()) return !owner.duo || owner.duo !== other.duo;
    return !this.isTeamMode() || owner.team !== other.team;
  }

  _pickMapVariant(list) {
    const v = this.settings && this.settings.mapVariant;
    if (v === '0' || v === '1' || v === '2' || v === 0 || v === 1 || v === 2) {
      return list[Math.max(0, Math.min(list.length - 1, Number(v)))];
    }
    return list[this.mapRotIdx % list.length];
  }

  _parseMap() {
    let layout = LARGE_RAID_LAYOUT;
    this.activeMapName = '보스 레이드 성소';
    this.activeMap = null;
    if (this.isBattleRoyale()) {
      const picked = this.activeMap = this._pickMapVariant(SHOWDOWN_LAYOUTS);
      layout = picked.layout;
      this.activeMapName = picked.name;
    } else if (this.isTeamMode()) {
      const picked = this.activeMap = this._pickMapVariant(TEAM_LAYOUTS);
      layout = picked.layout;
      this.activeMapName = picked.name;
    }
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
      mapName: this.activeMapName || '',
      look: this.activeMap ? this.activeMap.look : undefined,
      land: this.activeMap ? this.activeMap.land : undefined,
      tip: this.activeMap ? this.activeMap.tip : undefined,
      tileSize: TILE_SIZE,
      cols,
      rows,
      worldWidth: this.worldWidth || cols * TILE_SIZE,
      worldHeight: this.worldHeight || rows * TILE_SIZE,
      shot: (TEMPOS[this.settings.tempo] || TEMPOS.calm).bulletMult, // 자동 조준이 앞을 얼마나 겨눌지 셈한다
      gap: Math.round(FIRE_GAP * 1000), // 학생 화면이 쏘는 모습을 먼저 보여 줄 때 쓴다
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
        pick: p.pick, // 고른 패시브 (0 | 1)
        cards: p.deck.lv, // 모은 강화 카드 {카드: 단계}
        shards: p.deck.shards,
        today: p.deck.today, // 지난 판에서 가장 활약한 학생
        cardsLeft: this._cardsLeft(p), // 아직 고르지 않은 카드 수
        title: p.title || '',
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
      roomLocked: this.roomLocked,
      maxPlayers: MAX_HUMAN_PLAYERS,
      isDefaultQuiz: typeof this.quizStore.isDefaultBank === 'function' ? this.quizStore.isDefaultBank() : false,
      settings: this.settings,
      bestRecord: this.bestRecord,
      cardRound: this.cardRound,
      firstBossHp: this._raidBossHp(getBossStageSpec(this.settings.startStage)), // 교사 대기실 안내에 쓴다
      roster: this.getRoster(),
      subjects: this.quizStore.getSubjects(),
      quizCount: this.quizStore.getAll().length
    };
  }

  broadcastLobby() {
    this.cb.broadcast(this.getLobbyPayload());
  }

  _sanitizeName(raw, excludeId = null, isBot = false) {
    let s = String(raw || '')
      .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u3164\u115F\u1160\uFFA0]/g, '')
      .replace(/[<>"'`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 12);
    if (!isBot && s && BAD_NAME_RE.test(s)) s = '별빛학생';
    if (!s) s = `학생${this.players.size + 1}`;
    if (isBot) return s;
    const taken = new Set();
    for (const [id, p] of this.players.entries()) {
      if (id !== excludeId && !p.away) taken.add(p.name);
    }
    if (!taken.has(s)) return s;
    for (let n = 2; n < 99; n++) {
      const suf = String(n);
      const cand = s.slice(0, Math.max(1, 12 - suf.length)) + suf;
      if (!taken.has(cand)) return cand;
    }
    return s;
  }

  toggleRoomLock() {
    this.roomLocked = !this.roomLocked;
    this.broadcastLobby();
  }

  recordKick(key) {
    if (!key) return;
    const now = Date.now();
    for (const [k, until] of this._kickUntil.entries()) {
      if (until <= now) this._kickUntil.delete(k);
    }
    this._kickUntil.set(key, now + KICK_COOLDOWN_MS);
  }

  _hasReturningSession(key, name) {
    const clean = String(name || '').trim().slice(0, 12);
    const same = (p) => (key && p.key === key) || (clean && p.name === clean);
    for (const p of this.players.values()) if (p.away && same(p)) return true;
    for (const m of this.awayMemo.values()) if (m.p && same(m.p)) return true;
    return this.leftNames.has(clean); // 대기실에서 나갔던 학생도 입장 잠금과 상관없이 돌아올 수 있다
  }

  canJoin(key, name) {
    if (this._hasReturningSession(key, name)) return { ok: true };
    const now = Date.now();
    if (key && (this._kickUntil.get(key) || 0) > now) {
      const sec = Math.ceil((this._kickUntil.get(key) - now) / 1000);
      return { ok: false, message: `이름을 바르게 고쳐서 ${sec}초 뒤에 다시 입장해 주세요.` };
    }
    if (this.roomLocked) {
      return { ok: false, message: '🔒 선생님이 방 입장을 잠가 두었어요. 선생님께 말씀드려 주세요.' };
    }
    let humans = 0;
    for (const p of this.players.values()) if (!p.isBot) humans++;
    if (humans >= MAX_HUMAN_PLAYERS) {
      return { ok: false, message: `정원(${MAX_HUMAN_PLAYERS}명)이 가득 찼어요.` };
    }
    return { ok: true };
  }

  _rekeyPlayerRefs(oldId, newId) {
    this.crowns = this.crowns.map((id) => (id === oldId ? newId : id));
    for (const pr of this.projectiles) if (pr.ownerId === oldId) pr.ownerId = newId;
    for (const c of this.castDirty) if (c.to === oldId) c.to = newId;
    for (const a of this.players.values()) if (a.guess === oldId) a.guess = newId;
  }

  _sanitizeTitle(raw) {
    const s = String(raw || '').trim();
    return VALID_TITLES.has(s) ? s : '';
  }

  // 같은 key의 학생이 재접속했을 때 removePlayer 없이 원자적으로 소켓 ID만 교체한다
  swapPlayerSocket(oldId, newId, name, charId, pick, title) {
    const p = this.players.get(oldId);
    if (!p) return null;
    this.players.delete(oldId);
    p.id = newId;
    p.away = false;
    if (title !== undefined) p.title = this._sanitizeTitle(title);
    this.players.set(newId, p);
    this._rekeyPlayerRefs(oldId, newId);
    if (this.state === 'lobby') {
      this.updatePlayerSelection(newId, name, charId, pick, title);
    } else {
      this.broadcastLobby();
    }
    return p;
  }

  // 학생 입장 (경기 중 지각 입장도 자연스럽게 허용!)
  addPlayer(clientId, name, charId, isBot = false, pick = 0, key = '', title = '') {
    const char = CHARACTERS[charId] || CHARACTERS.spark;
    const idx = this.players.size;
    const sp = this.baseMap.spawns[idx % this.baseMap.spawns.length];
    const cleanName = this._sanitizeName(name, clientId, isBot);

    const player = {
      id: clientId,
      key, // 이 학생 화면의 열쇠. 새로 고침하거나 와이파이가 끊겼다 돌아온 같은 학생을 알아본다
      away: false, // 쇼다운에서 연결이 끊긴 동안 (몸은 경기장에 그대로 서 있다)
      name: cleanName,
      title: isBot ? '' : this._sanitizeTitle(title),
      char,
      pick: isBot ? Math.floor(Math.random() * 2) : Passives.clean(pick), // 고른 패시브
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
      duo: 0, // 2인 쇼다운의 팀 번호 (1부터)
      duoWait: 0, // 쓰러진 뒤 짝 옆으로 돌아올 때까지 남은 시간
      emote: 0,
      emoteAt: 0,
      isTempBot: false,
      trapped: false,
      rescueProgress: 0,
      studyBubble: false,
      studyBubbleTimer: 0,
      activePersonalQuiz: null,
      quizCooldown: 4.0,
      quizStreak: 0,
      lastBlastCd: 0,
      critFltCd: 0,
      streakShards: 0,
      wrongLog: [],
      subjectCorrect: {},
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
      beam: null,
      hook: null,
      knockback: null,
      wasRegening: false,
      inBush: false,
      revealTimer: 0,
      stormTick: 0,
      z: 0,
      input: { mx: 0, my: 0, aimAngle: 0, aimDist: 280, fire: false, superReq: false },
      ai: { fireWait: 0.6 + Math.random() * 0.5, strafeDir: Math.random() < 0.5 ? -1 : 1, strafeTimer: 1.5, dodgeDelay: 0.45 + Math.random() * 0.5, alertness: Math.random() },
      stats: { damageDealt: 0, healingDone: 0, rescues: 0, quizzesSolved: 0, distanceMoved: 0, kills: 0, starsCollected: 0 }
    };

    this._seatNewcomer(player);
    player.deck = this._takeDeck(player);
    player.hp = player.maxHp = this._baseHp(player);
    this.players.set(clientId, player);
    if (!isBot && this._inMatch()) {
      player.quizCooldown = QUIZ_WAIT.first;
      if (this.isBattleRoyale() && this.royaleTruce > 0) player.shieldTimer = Math.max(player.shieldTimer, this.royaleTruce);
      if (!this.isPvp() && this.vitPicks > 0) {
        for (let i = 0; i < this.vitPicks; i++) player.maxHp = Math.round(player.maxHp * (1 + UPGRADE.vitality));
        player.hp = player.maxHp;
      }
    }
    if (this.isTeamMode() && !isBot && (this.state === 'playing' || this.state === 'paused')) this._joinTeamMidMatch(player);
    if (this.isBattleRoyale() && !isBot && (this.state === 'playing' || this.state === 'paused')) {
      if (this.startCountdown > 0 || this.royaleTruce > 0) { // 서로 공격할 수 없는 동안에는 함께 시작한다
        const joined = this.isDuo() && this._joinDuo(player); // 있던 팀에 들어갔으면 팀 수는 그대로다
        if (!player.eliminated && !joined) {
          this.royaleTotal += 1;
          this.royaleAlive += 1;
        }
      } else player.eliminated = true; // 싸움이 시작된 뒤에 처음 온 학생은 다음 판까지 구경한다
    }
    this.broadcastLobby();
    return player;
  }

  _inMatch() {
    return ['boss_intro', 'playing', 'paused', 'global_quiz', 'stage_clear'].includes(this.state);
  }

  // 창을 닫았다 온 학생은 열쇠가 새것이다. 이미 낸 답과 투표를 새 열쇠로 옮겨 두 번 내지 못하게 한다
  _moveKey(p, key) {
    if (!key || p.key === key) return;
    for (const m of [this.globalQuiz && this.globalQuiz.answers, this.stageVote && this.stageVote.votes]) {
      if (!m || !p.key || !m.has(p.key)) continue;
      m.set(key, m.get(p.key));
      m.delete(p.key);
    }
    p.key = key;
  }

  // 경기 도중 나갔던 학생이 돌아오면 나갈 때의 상태로 이어 준다. 같은 화면(key)을 먼저 찾고, 창을 닫았다 왔으면 이름으로 찾는다
  resumePlayer(clientId, key, name) {
    const clean = String(name || '').trim().slice(0, 12);
    const matches = (p) => (key && p.key === key) || (clean && p.name === clean);
    let p = null;
    if (this.isBattleRoyale()) {
      const gone = [...this.players.values()].filter((a) => a.away);
      p = gone.find((a) => key && a.key === key) || gone.find(matches);
      if (!p) return null;
      const oldId = p.id;
      this.players.delete(oldId);
      p.away = false;
      this._moveKey(p, key);
      p.id = clientId;
      this.players.set(clientId, p);
      this._rekeyPlayerRefs(oldId, clientId);
    } else {
      if (!this._inMatch()) return null;
      const list = [...this.awayMemo.values()];
      const memo = list.find((m) => key && m.p.key === key) || list.find((m) => matches(m.p));
      if (!memo) return null;
      p = memo.p;
      const oldId = p.id;
      this.awayMemo.delete(oldId);
      this._moveKey(p, key);
      p.id = clientId;
      this.players.set(clientId, p);
      this._rekeyPlayerRefs(oldId, clientId);
      for (let i = memo.vits; i < this.vitPicks; i++) p.maxHp = Math.round(p.maxHp * (1 + UPGRADE.vitality)); // 없는 사이에 반이 받은 체력 보너스
      if (this.isTeamMode()) {
        this._joinTeamMidMatch(p);
        if (memo.dead > 0) { // 쓰러져 있었다면 남은 시간을 마저 기다린다
          p.eliminated = true;
          p.hp = 0;
          p.respawnTimer = memo.dead;
        }
      } else if (memo.stage !== this.bossStage || this.state === 'boss_intro') { // 다음 단계로 넘어갔으면 친구들처럼 새로 시작한다
        const sp = this.baseMap.spawns[Math.floor(Math.random() * this.baseMap.spawns.length)];
        p.x = sp.x;
        p.y = sp.y;
        p.trapped = false;
        p.trapCount = 0;
        p.rescueProgress = 0;
        p.hp = Math.max(p.hp, Math.round(p.maxHp * 0.65));
        p.shieldTimer = 2.6;
      }
    }
    this.broadcastLobby();
    return p;
  }

  // 돌아온 학생의 화면을 지금 경기에 맞춘다
  sendScene(clientId) {
    const p = this.players.get(clientId);
    if (!p) return;
    const pKey = p.key || clientId;
    const tell = (msg) => this.cb.sendToPlayer(clientId, msg);
    if (p.duoWait > 0) this._tellOut(p, null);
    else if (this.isBattleRoyale() && p.eliminated && this._inMatch()) {
      tell({ type: 'royale_eliminated', placement: p.placement, total: this.royaleTotal, killerName: '', alive: this.royaleAlive, back: true });
    }
    if (this.state === 'paused') tell({ type: 'pause_state', paused: true });
    if (this.state === 'global_quiz' && this.globalQuiz && !this.globalQuiz.resolved && !this.globalQuiz.answers.has(pKey)) {
      tell({ ...this.globalQuiz.start, timeLimit: Math.max(1, this.globalQuiz.timeLeft) });
    }
    if (this.state === 'stage_clear' && this.stageVote) tell({ ...this.stageVote.start, timeLeft: Math.max(1, Math.ceil(this.stageVote.timeLeft)) });
  }

  // 경기 도중 연결이 끊긴 학생의 하던 동작을 멈춘다
  _freeze(p) {
    p.input = { ...p.input, mx: 0, my: 0, fire: false, shot: null, superReq: false };
    p.inCt = 0;
    p.studyBubble = false;
    p.activePersonalQuiz = null;
  }

  updatePlayerSelection(clientId, name, charId, pick, title) {
    const p = this.players.get(clientId);
    if (!p) return;
    const oldName = p.name;
    if (name) p.name = this._sanitizeName(name, clientId, p.isBot);
    if (title !== undefined && !p.isBot) p.title = this._sanitizeTitle(title);
    if (p.name !== oldName) this._renameDeck(p, oldName);
    if (charId && CHARACTERS[charId] && this.state === 'lobby') {
      p.char = CHARACTERS[charId];
      p.pick = Passives.clean(pick);
      p.radius = p.char.radius;
      p.maxHp = this._baseHp(p);
      p.hp = p.maxHp;
    }
    this.broadcastLobby();
  }

  // kicked: 선생님이 내보낸 학생은 자리를 남겨 두지 않는다
  removePlayer(clientId, kicked = false) {
    if (!this.players.has(clientId)) return;
    const gone = this.players.get(clientId);
    if (!gone.isBot && !kicked && this.isBattleRoyale() && this._inMatch()) {
      this._freeze(gone);
      gone.away = true; // 새로 고침으로 위험을 피하거나 되살아날 수 없게 몸이 그 자리에 남는다
      this.broadcastLobby();
      return;
    }
    if (this.isBattleRoyale() && this._inMatch() && !gone.eliminated) {
      gone.eliminated = true;
      const mate = this._mateOf(gone);
      if (!mate || mate.eliminated) this._sideOut(gone, null);
    }
    if (!gone.isBot && !kicked && this._inMatch()) {
      this._freeze(gone);
      const dead = gone.eliminated ? Math.max(0.1, gone.respawnTimer) : 0;
      Object.assign(gone, { pendingShots: [], leap: null, dash: null, beam: null, hook: null, knockback: null, z: 0, streak: 0 });
      this.awayMemo.set(gone.id, { p: gone, stage: this.bossStage, vits: this.vitPicks, dead });
    }
    this.players.delete(clientId);
    if (!gone.isBot) this.leftNames[kicked ? 'delete' : 'add'](gone.name);
    this.robots = this.robots.filter((rb) => rb.owner !== gone);
    this.igloos = this.igloos.filter((ig) => ig.owner !== gone);
    if (!gone.isBot && !kicked) {
      if (this.seatMemo.size >= 100) this.seatMemo.delete(this.seatMemo.keys().next().value);
      this.seatMemo.set(gone.name, { seat: gone.seat, lock: gone.seatLock });
    }
    if (this.isTeamMode() && gone.team && (this.state === 'playing' || this.state === 'paused')) this._fillTeamGap(gone);
    this.broadcastLobby();

    // 모든 경기 중 상태에서 인원이 0명이 되면 안전하게 대기실로 복귀 (멈춤 방지)
    if (this._inMatch() && this.players.size === 0) {
      this.returnToLobby();
      return;
    }
    // 보스 레이드에서 마지막 생존자가 이탈해 남은 인원이 전원 갇힘 상태가 되면 즉시 전멸/마지막 찬스 판정
    if (this.state === 'playing' && !this.isPvp() && this.players.size > 0 && this._getAlivePlayers().length === 0 && this.boss && !this.boss.dead && !this.chance) {
      this._raidDown();
    }
    // 협동 퀴즈 중 이탈로 남은 인원이 모두 응답했거나 목표 인원이 초과되면 보정·조기 완료
    if (this.state === 'global_quiz' && this.globalQuiz && !this.globalQuiz.resolved) {
      const gq = this.globalQuiz;
      const aliveCount = Math.max(1, this.players.size);
      gq.target = Math.max(1, Math.min(gq.target, Math.ceil(aliveCount * ((gq.start && gq.start.passRate ? gq.start.passRate : 65) / 100))));
      this._broadcastGlobalQuizProgress();
      if (gq.answers.size >= aliveCount) this._resolveGlobalQuiz();
    }
    // 스테이지 투표 중 이탈로 남은 인원이 모두 투표했으면 즉시 확정
    if (this.state === 'stage_clear' && this.stageVote && this.stageVote.votes.size >= this.players.size) {
      this.finalizeUpgradeVote();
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

  // 학생이 직접 팀을 바꾼다. 두 팀 학생 수 차이가 2명 이상 벌어지지 않게 막는다
  pickSeat(clientId, seat) {
    const p = this.players.get(clientId);
    if (!p || p.isBot || this.state !== 'lobby' || !this.isTeamMode()) return;
    if (seat !== 'blue' && seat !== 'red') return;
    if (p.seat === seat || p.seatLock || !this.settings.teamPick) return;
    if (this._seatCount(seat) >= this._seatCount(p.seat)) return;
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

  // ===== 강화 카드 (목록과 값은 js/power_cards.js) =====
  // 이름으로 모은 카드를 찾는다. 창을 닫았다 다시 들어와도 그대로다. 같은 이름이 동시에 있으면 따로 둔다
  _takeDeck(p) {
    if (p.isBot) {
      const deck = newDeck();
      while (deck.picks < this.cardRound) this._botPick(deck);
      return deck;
    }
    const used = new Set([...this.players.values()].filter((o) => o !== p).map((o) => o.deck));
    for (let i = 1; ; i++) {
      const key = i === 1 ? p.name : `${p.name}#${i}`;
      const old = this.deckMemo.get(key);
      if (old && used.has(old)) continue;
      if (old) return old;
      if (this.deckMemo.size >= 200) {
        for (const [k, d] of this.deckMemo) if (!used.has(d)) { this.deckMemo.delete(k); break; }
      }
      const deck = newDeck();
      this.deckMemo.set(key, deck);
      return deck;
    }
  }

  // 이 사람이 지금까지 고를 수 있는 카드 수: 끝난 경기 수 + 별 조각으로 받은 보너스
  _cardsLeft(p) {
    return this.cardRound + p.deck.bonus - p.deck.picks;
  }

  // 이름을 고치면 카드도 따라간다. 새 이름으로 모아 둔 카드가 있으면 그것을 쓴다
  _renameDeck(p, oldName) {
    const mine = p.deck;
    const next = this._takeDeck(p);
    if (next.picks > 0 || next.shards > 0 || next.bonus > 0) p.deck = next;
    else {
      for (const [k, d] of this.deckMemo) {
        if (d === mine && (k === oldName || k.startsWith(`${oldName}#`))) this.deckMemo.delete(k);
        else if (d === next) this.deckMemo.set(k, mine);
      }
    }
    this._sendCards(p);
  }

  _botPick(deck) {
    const offer = Cards.draw(deck.lv, deck.picks + 1, [], Math.random, this.settings.gameMode);
    const id = offer[Math.floor(Math.random() * offer.length)];
    if (id) deck.lv[id] = (deck.lv[id] || 0) + 1;
    deck.picks += 1;
    deck._syn = null;
  }

  // 경기가 완전히 끝나면 이긴 쪽과 진 쪽 모두 한 장씩 고른다
  _awardCards() {
    const decks = this._allDecks();
    for (const d of decks) d.gain = null;
    if (this.time < Cards.RULE.minSec) return;
    for (const d of decks) d.today = false;
    this.cardRound += 1;
    this._awardShards();
    for (const p of this.players.values()) {
      if (p.isBot) this._botPick(p.deck);
      else if (p.stats.quizzesSolved >= Cards.RULE.quizForRedraw) p.deck.redraw = 1;
    }
  }

  _allDecks() {
    return new Set([...this.deckMemo.values(), ...[...this.players.values()].map((p) => p.deck)]);
  }

  // 별 조각을 받을 수 있는 사람. 봇은 순위에서 뺀다
  _shardStudents() {
    return [...this.players.values()].filter((p) => !p.isBot);
  }

  // 이겼는가: 보스전은 한 단계라도 깼을 때, 팀전은 이긴 팀, 쇼다운은 우승자 한 명
  _wonMatch(p) {
    if (this.isBattleRoyale()) return p.placement === 1;
    if (this.isTeamMode()) return !!this.result && this.result.winner === p.team;
    return this.clearedStages > 0;
  }

  // 잘한 학생에게 별 조각을 준다 (이김, 3등 안, 내 최고 기록, 우승 맞히기 가운데 해당하는 만큼 최대 3개. 이긴 사람은 우승을 맞힐 일이 없다)
  _awardShards() {
    const S = Cards.SHARD;
    const list = this._shardStudents();
    if (!list.length) return;
    const raid = !this.isBattleRoyale() && !this.isTeamMode();
    const third = (p) => (raid ? p.stats.rescues : p.stats.kills) || 0;
    const kinds = {
      damage: (p) => Math.round(p.stats.damageDealt),
      heal: (p) => (p.stats.healingDone >= S.minHeal ? Math.round(p.stats.healingDone) : 0),
      [raid ? 'rescue' : 'kill']: third,
      quiz: (p) => p.stats.quizzesSolved
    };
    const places = Math.min(S.top, Math.max(1, Math.ceil(list.length / 4)));
    const share = new Map(list.map((p) => [p, this._wonMatch(p) ? 0.5 : 0])); // 오늘의 별을 정하는 점수
    const ranked = new Map(); // 학생 -> 가장 높은 순위 하나
    for (const [kind, val] of Object.entries(kinds)) {
      const best = Math.max(...list.map(val));
      if (best <= 0) continue;
      for (const p of list) {
        const v = val(p);
        share.set(p, share.get(p) + v / best);
        const place = 1 + list.filter((o) => val(o) > v).length;
        if (v > 0 && place <= places && (!ranked.has(p) || place < ranked.get(p).place)) ranked.set(p, { kind, place });
      }
    }
    const mode = this.settings.gameMode;
    const minutes = this.time / 60;
    for (const p of list) {
      const d = p.deck;
      const why = [];
      if (this._wonMatch(p)) why.push({ k: 'win' });
      if (ranked.has(p)) why.push({ k: 'rank', kind: ranked.get(p).kind, n: ranked.get(p).place });
      // 1분 동안의 활약 점수를 같은 모드의 내 최고 기록과 견준다. 첫 판은 기록만 남긴다
      const score = Math.round((p.stats.damageDealt + p.stats.healingDone + third(p) * S.finisher + (p.stats.zoneTime || 0) * ZONE.score) / minutes);
      const old = d.best[mode] || 0;
      const goal = Math.ceil((old || score) * S.beat);
      if (old > 0 && score >= goal) why.push({ k: 'best' });
      if (!old || score >= goal) d.best[mode] = score;
      if (p.guess && this.isBattleRoyale() && this.players.get(p.guess)?.placement === 1) why.push({ k: 'guess' });
      if (this.isBattleRoyale() && (p.cheers || 0) >= CHEER.shard) why.push({ k: 'cheer' });
      const stBonus = Math.min(2, p.streakShards || 0);
      for (let i = 0; i < stBonus; i++) why.push({ k: 'streak' });
      const full = d.bonus >= S.maxBonus;
      let card = 0;
      if (!full) {
        d.shards += why.length;
        if (d.shards >= S.need) {
          d.bonus += 1;
          card = 1;
          d.shards = d.bonus >= S.maxBonus ? 0 : d.shards - S.need;
        }
      }
      d.gain = { why, card, full: full ? 1 : 0, score, old, goal };
    }
    // 오늘의 별: 네 가지를 고루 잘한 한 명. 다음 판이 끝날 때까지 머리 위에 별을 단다
    const top = [...list].sort((a, b) => share.get(b) - share.get(a))[0];
    if (share.get(top) > 0) {
      let why = { r: 0 }; // 무엇을 가장 잘했는지: 반에서 1등에 가까운 것
      for (const [kind, val] of Object.entries(kinds)) {
        const r = val(top) / Math.max(1, ...list.map(val));
        if (r > 0 && r >= why.r) why = { r, kind, n: val(top) };
      }
      top.deck.today = true;
      top.deck.gain.today = 1;
      if (this.result) this.result.today = { id: top.id, name: top.name, charId: top.char.id, why: why.kind, n: why.n };
    }
  }

  // 학생에게 모은 카드와 지금 고를 카드 3장을 알려 준다
  _sendCards(p) {
    if (!p || p.isBot) return;
    const d = p.deck;
    const left = this._cardsLeft(p);
    if (left > 0 && !d.offer) d.offer = Cards.draw(d.lv, d.picks + 1, [], Math.random, this.settings.gameMode);
    if (left <= 0) d.offer = null;
    this.cb.sendToPlayer(p.id, { type: 'card_state', lv: d.lv, no: d.picks + 1, left, offer: d.offer, redraw: d.redraw, shards: d.shards, bonus: d.bonus, gain: d.gain });
  }

  _sendAllCards() {
    for (const p of this.players.values()) this._sendCards(p);
  }

  // 쇼다운에서 탈락한 학생이 우승할 것 같은 친구를 한 명 고른다. 맞히면 별 조각 1개
  guessWinner(clientId, id) {
    const p = this.players.get(clientId);
    const friend = this.players.get(id);
    if (!p || !friend || this.state !== 'playing' || !this.isBattleRoyale() || this.endDelay) return;
    if (!p.eliminated || p.guess || !(p.guessLeft > 0) || friend.eliminated) return;
    p.guess = friend.id;
  }

  _canPickCard(p, no) {
    return !!p && !p.isBot && !!p.deck.offer && no === p.deck.picks + 1 && (this.state === 'lobby' || this.state === 'ended');
  }

  pickCard(clientId, id, no) {
    const p = this.players.get(clientId);
    if (!this._canPickCard(p, no) || !p.deck.offer.includes(id)) return;
    p.deck.lv[id] = (p.deck.lv[id] || 0) + 1;
    p.deck.picks += 1;
    p.deck.offer = null;
    p.deck._syn = null;
    if (this.state === 'lobby') p.hp = p.maxHp = this._baseHp(p);
    this._sendCards(p);
    this.broadcastLobby();
  }

  redrawCards(clientId, no) {
    const p = this.players.get(clientId);
    if (!this._canPickCard(p, no) || p.deck.redraw < 1) return;
    p.deck.redraw = 0;
    p.deck.offer = Cards.draw(p.deck.lv, p.deck.picks + 1, p.deck.offer, Math.random, this.settings.gameMode);
    this._sendCards(p);
  }

  // 선생님의 [강화 초기화]: 모두 처음부터 다시 모은다
  resetCards() {
    if (this.state !== 'lobby') return;
    this.cardRound = 0;
    this.deckMemo.clear();
    for (const p of this.players.values()) p.deck = null;
    for (const p of this.players.values()) {
      p.deck = this._takeDeck(p);
      p.hp = p.maxHp = this._baseHp(p);
    }
    this._sendAllCards();
    this.broadcastLobby();
  }

  // 가진 카드의 값. 없으면 0
  _card(p, id) {
    return p && p.deck ? Cards.value(id, p.deck.lv[id] || 0) : 0;
  }

  _synergy(p) {
    if (!p || !p.deck || !Cards.activeSynergies) {
      return { critChance: 0, critMult: 1.3, regenBonus: 0, hpBonus: 0, speedBonus: 0, attackHaste: 0, quizCdCut: 0, teamSuperOnQuiz: 0 };
    }
    if (!p.deck._syn) p.deck._syn = Cards.activeSynergies(p.deck.lv).stats;
    return p.deck._syn;
  }

  _offModeLv(p) {
    if (!p || !p.deck || !Cards.offModeLevels) return 0;
    return Cards.offModeLevels(p.deck.lv, this.settings.gameMode);
  }

  _baseHp(p) {
    return Math.round(p.char.maxHp * (this.isBattleRoyale() ? ROYALE_HP : this.teamHp[p.team] || 1) * (1 + this._card(p, 'tough') + this._synergy(p).hpBonus));
  }

  _maxAmmo(p) {
    return this._card(p, 'fourth') || 3;
  }

  // 한 사람이 평균 몇 장을 모았는지. 보스가 이만큼 강해진다
  _cardAvg() {
    let sum = 0;
    let n = 0;
    for (const p of this.players.values()) {
      n += 1;
      for (const k in p.deck.lv) sum += p.deck.lv[k];
    }
    return n ? Math.min(Cards.RULE.bossCap, sum / n) : 0;
  }

  _gainSuper(p, n, bypassQuizRush = false) {
    if (!p || n <= 0) return;
    if (this.settings.mutator === 'quiz_rush' && this.settings.quizEnabled && !bypassQuizRush) return;
    const stageBoost = !this.isPvp() ? (1 + (this.superPicks || 0) * UPGRADE.supCharge) : 1;
    const mutBoost = this.settings.mutator === 'super_fest' ? 2.0 : 1;
    p.superCharge = Math.min(100, p.superCharge + n * (1 + this._card(p, 'charge')) * stageBoost * mutBoost);
  }

  // 다시 나오거나 구조된 뒤 잠깐 공격력이 오른다
  _rise(p) {
    if (this._card(p, 'comeback')) p.comebackTimer = Cards.RULE.comebackSec;
  }

  // ===== 캐릭터 패시브 (목록과 숫자는 js/passives.js) =====
  _has(p, id) {
    if (!p || !p.char) return false;
    return Passives.idOf(p.char.id, p.pick) === id || (!!this._card(p, 'second') && Passives.idOf(p.char.id, 1 - Passives.clean(p.pick)) === id); // 두 번째 패시브 카드
  }

  _resetPassive(p) {
    p.soakTimer = 0; // 상대의 패시브로 느려진 시간
    p.hasteTimer = 0; // 치고 빠지기, 봄바람, 물감 미끄럼으로 빨라진 시간
    p.haste = 1;
    p.windTimer = 0;
    p.barrierTimer = 0; // 궁극기 보호막 카드
    p.twinCount = 0; // 쌍둥이 공격 카드: 지금까지 공격한 수
    p.readyTimer = 0; // 다음 공격이 세지는 시간 (집중 사격, 월척, 살금살금)
    p.hideTime = 0;
  }

  _haste(p, mult, sec) {
    if (!(p.hasteTimer > 0) || mult >= p.haste) p.haste = mult;
    p.hasteTimer = Math.max(p.hasteTimer || 0, sec);
  }

  // 느리게 하기. 이미 더 느려졌으면(페인트, 늪) 겹치지 않는다
  _soak(t, keep, sec) {
    if (t === this.boss) { t.slowTimer = Math.max(t.slowTimer, sec * 0.5); return; }
    if (!(t.soakTimer > 0) || keep <= t.soak) t.soak = keep;
    t.soakTimer = Math.max(t.soakTimer || 0, sec);
  }

  _tickPassive(p, dt) {
    const R = Passives.RULE;
    if (p.soakTimer > 0) p.soakTimer -= dt;
    if (p.hasteTimer > 0) p.hasteTimer -= dt;
    if (p.windTimer > 0) p.windTimer -= dt;
    if (p.barrierTimer > 0) p.barrierTimer -= dt;
    if (p.readyTimer > 0) p.readyTimer -= dt;
    if (p.trapped || p.eliminated) { p.hideTime = 0; return; }
    if (p.dash && this._has(p, 'wind')) p.windTimer = R.windSec;
    if (this._has(p, 'slide') && this.zones.some((z) => z.kind === 'paint' && z.owner === p && Math.hypot(p.x - z.x, p.y - z.y) <= z.radius)) this._haste(p, R.slide, R.slideSec);
    if (this._has(p, 'sneak')) {
      p.hideTime = p.inBush ? (p.hideTime || 0) + dt : 0;
      if (p.hideTime >= R.sneakHide) p.readyTimer = R.sneakSec;
    }
  }

  // 세진 다음 공격을 쓴다. 준비되지 않았으면 1배
  _useReady(p, mult) {
    p.hideTime = 0;
    if (!(p.readyTimer > 0)) return 1;
    p.readyTimer = 0;
    return mult;
  }

  // 기본 탄이 상대에게 맞았을 때 (로봇이 쏜 탄과 궁극기는 빼고)
  _shotLanded(shot, t) {
    const p = shot.owner;
    const R = Passives.RULE;
    if (!p || shot.rb || shot.cast) return;
    if (shot.grow && shot.distTraveled >= R.moonStepDist && this._has(p, 'moonstep')) {
      this._haste(p, R.moonStepSpd, R.moonStepSec);
      p.ammo = Math.min(this._maxAmmo(p), p.ammo + R.moonStepAmmo);
    }
    if (shot.shape === 'snowball') this._soak(t, Supers.SNOW.keep, this._has(p, 'chill') ? R.chill : Supers.SNOW.sec);
    if (this._has(p, 'soak')) this._soak(t, R.soak, R.soakSec);
    if (this._has(p, 'nimble')) this._haste(p, R.nimble, R.nimbleSec);
    if (this._has(p, 'focus') && shot.volley && !shot.volley.strong) {
      shot.volley.hits += 1;
      if (shot.volley.hits === 3) p.readyTimer = R.focusSec;
    }
  }

  // 덜 받는 피해의 비율
  _guard(p) {
    const R = Passives.RULE;
    const own = (this._has(p, 'armor') && p.hp < p.maxHp * R.armorBelow ? R.armor : 0) || (this._has(p, 'wind') && p.windTimer > 0 && !p.dash ? R.wind : 0);
    return p.barrierTimer > 0 ? 1 - (1 - own) * (1 - this._card(p, 'barrier')) : own;
  }

  // 학생이 다친 뒤에 켜지는 카드 (참을성, 오뚝이, 마지막 불꽃 저체력 충격파)
  _afterHurt(p, dmg) {
    const guts = this._card(p, 'patience');
    if (guts) this._gainSuper(p, (dmg / p.maxHp) * guts);
    const run = this._card(p, 'tumbler');
    if (run && !(p.tumblerCd > 0) && p.hp < p.maxHp * Cards.RULE.low) {
      p.tumblerCd = Cards.RULE.tumblerWait;
      p.speedBuffTimer = Math.max(p.speedBuffTimer || 0, run);
      this.pushFloater(p.x, p.y - 30, '오뚝이!', '#7dd3fc', false, [p.id]);
    }
    // 마지막 불꽃(전설): 체력이 25% 아래로 떨어지면 15초마다 주변을 밀치며 충격파 폭발!
    if (this._card(p, 'lastblast') && !(p.lastBlastCd > 0) && p.hp > 0 && p.hp <= p.maxHp * Cards.RULE.lastBlastLowRatio && !this.endDelay) {
      p.lastBlastCd = Cards.RULE.lastBlastLowCd;
      const rad = Cards.RULE.lastBlastRadius;
      const blastDmg = Math.round(Cards.RULE.lastBlastLowDamage * this._getDamageMult(p));
      this.pushSfx('sup_imp_king', null, p.id);
      this.eventsQueue.push({ k: 'lastblast', pid: p.id, x: Math.round(p.x), y: Math.round(p.y), r: rad });
      this.pushFloater(p.x, p.y - 34, '🔥 마지막 불꽃!', '#fb923c', !p.isBot, [p.id]);
      this._blast(p, p.x, p.y, rad, blastDmg, { fw: 1 });
      // 가까운 적을 밀쳐 생존 기회 확보
      if (this.isPvp() && !this._isRoyaleTruce()) {
        for (const a of this.players.values()) {
          if (!this._isFoe(p, a) || a.eliminated || a.trapped || a.studyBubble || a.leap) continue;
          const d = Math.hypot(a.x - p.x, a.y - p.y);
          if (d <= rad + a.radius) {
            const ang = Math.atan2(a.y - p.y, a.x - p.x);
            const safe = this._findSafeLanding(a.x, a.y, a.x + Math.cos(ang) * 76, a.y + Math.sin(ang) * 76, a.radius);
            a.knockback = { sx: a.x, sy: a.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.24, ah: 16 };
          }
        }
      } else if (!this.isPvp()) {
        for (const m of this.minions) {
          if (m.dead || Math.hypot(m.x - p.x, m.y - p.y) > rad + m.radius) continue;
          const ang = Math.atan2(m.y - p.y, m.x - p.x);
          const safe = this._findSafeLanding(m.x, m.y, m.x + Math.cos(ang) * 84, m.y + Math.sin(ang) * 84, m.radius);
          m.knockback = { sx: m.x, sy: m.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.24, ah: 14 };
        }
      }
    }
  }

  // 나눔 퀴즈: 문제를 맞히면 가까운 친구들도 체력이 찬다
  _shareQuiz(p) {
    const gift = this._card(p, 'share');
    if (!gift || this.isBattleRoyale()) return;
    for (const a of this.players.values()) {
      if (a === p || a.team !== p.team || a.eliminated || a.trapped || Math.hypot(a.x - p.x, a.y - p.y) > Cards.RULE.shareRange) continue;
      this.applyHeal(a, a.maxHp * gift, p, null, false);
    }
  }

  // 꼬마 별: 내 둘레를 도는 별이 닿은 상대를 때린다
  _orbitAngle(p) {
    return this.time * Cards.RULE.orbitTurn + (p.orbitPhase || 0);
  }

  _tickOrbit(p) {
    const power = this._card(p, 'orbit');
    if (!power || p.leap || this._isRoyaleTruce()) return;
    const R = Cards.RULE;
    const a = this._orbitAngle(p);
    const x = p.x + Math.cos(a) * R.orbitRange;
    const y = p.y + Math.sin(a) * R.orbitRange;
    const near = (t) => Math.hypot(t.x - x, t.y - y) <= R.orbitSize + (t.radius || 20);
    if (!p.orbitHits) p.orbitHits = new Map();
    const ready = (t) => this.time - (p.orbitHits.get(t.id) ?? -9) >= R.orbitGap && near(t) && this._isClearShot(p.x, p.y, t.x, t.y);
    let damage = 0;
    const hit = (t, isBossUnit) => {
      p.orbitHits.set(t.id, this.time);
      damage = damage || Math.round(power * this._getDamageMult(p));
      this.applyDamage(t, damage, p, isBossUnit, false, { fw: 1, angle: Math.atan2(t.y - p.y, t.x - p.x) });
    };
    if (this.isPvp()) {
      for (const t of this.players.values()) {
        if (!this._isFoe(p, t) || t.eliminated || t.trapped || t.leap || t.studyBubble || !ready(t)) continue;
        hit(t, false);
        p.revealTimer = Math.max(p.revealTimer || 0, 0.6); // 때리면 수풀에 숨은 자리가 드러난다
      }
      for (const rb of this.robots) {
        if (rb.dead || rb.broken || !this._isRobotFoe(p, rb) || !ready(rb)) continue;
        p.orbitHits.set(rb.id, this.time);
        this._hurtRobot(rb, Math.round(power * this._getDamageMult(p)), p);
      }
    } else {
      for (const m of this.minions) if (!m.dead && ready(m)) hit(m, true);
      const b = this.boss;
      if (b && !b.dead && this.time - (p.orbitHits.get('boss') ?? -9) >= R.orbitGap && near(b)) {
        p.orbitHits.set('boss', this.time);
        this.applyDamage(b, Math.round(power * this._getDamageMult(p)), p, true, false, { fw: 1, angle: Math.atan2(b.y - p.y, b.x - p.x) });
      }
    }
  }

  // 마지막 불꽃: 쓰러진 자리에서 크게 터진다
  _lastBlast(p) {
    const power = this._card(p, 'lastblast');
    if (!power || this.endDelay) return;
    const { x, y } = p;
    const radius = Cards.RULE.lastBlastRadius;
    this.pushSfx('sup_imp_king', null, p.id);
    this.eventsQueue.push({ k: 'lastblast', pid: p.id, x: Math.round(x), y: Math.round(y), r: radius });
    this._blast(p, x, y, radius, Math.round(power * this._getDamageMult(p)), { fw: 1 });
  }

  // 별 폭죽: 공격을 여섯 번 맞힐 때마다 맞은 자리에서 별이 터진다. 한 번에 쏜 여러 발은 한 번으로 친다
  _countFirework(p, t) {
    if (this.time - (p.fwAt || -9) < Cards.RULE.fireworkGap && this.time >= (p.fwAt || 0)) return;
    p.fwAt = this.time;
    p.fwHits = (p.fwHits || 0) + 1;
    if (p.fwHits < Cards.RULE.fireworkHits) return;
    p.fwHits = 0;
    const radius = Cards.RULE.fireworkRadius;
    const damage = Math.round(this._card(p, 'firework') * this._getDamageMult(p));
    const { x, y } = t;
    this.eventsQueue.push({ k: 'firework', pid: p.id, x: Math.round(x), y: Math.round(y), r: radius });
    this._blast(p, x, y, radius, damage, { fw: 1 });
  }

  addTestBots(count = 5) {
    if (this.state !== 'lobby') return;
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
    if (this.state !== 'lobby') return;
    for (const [id, p] of this.players.entries()) {
      if (p.isBot) this.players.delete(id);
    }
    this.broadcastLobby();
  }

  updateSettings(patch) {
    let modeChanged = false;
    if (patch.gameMode && ['boss_raid', 'battle_royale', 'team_star', 'team_kill', 'team_zone'].includes(patch.gameMode) && this.state === 'lobby') {
      if (this.settings.gameMode !== patch.gameMode) {
        this.settings.gameMode = patch.gameMode;
        modeChanged = true;
      }
    }
    if (patch.tempo && TEMPOS[patch.tempo]) this.settings.tempo = patch.tempo;
    if (patch.difficulty && DIFFICULTIES[patch.difficulty]) this.settings.difficulty = patch.difficulty;
    if (patch.startStage !== undefined && this.state === 'lobby') this.settings.startStage = Math.max(1, Math.min(6, Math.round(Number(patch.startStage)) || 1));
    if (typeof patch.royaleDuo === 'boolean') this.settings.royaleDuo = patch.royaleDuo;
    if (typeof patch.emotes === 'boolean') this.settings.emotes = patch.emotes;
    if (typeof patch.fillBots === 'boolean') this.settings.fillBots = patch.fillBots;
    if (typeof patch.teamPick === 'boolean') this.settings.teamPick = patch.teamPick;
    if (typeof patch.quizEnabled === 'boolean') this.settings.quizEnabled = patch.quizEnabled;
    if (typeof patch.quizSubject === 'string') {
      const valid = this.quizStore.getSubjects();
      this.settings.quizSubject = valid.includes(patch.quizSubject) ? patch.quizSubject : '전체';
    }
    if (patch.coopPassRate !== undefined) {
      this.settings.coopPassRate = Math.max(30, Math.min(100, Number(patch.coopPassRate) || 65));
    }
    if (patch.introMode && ['manual', 'auto10', 'auto6'].includes(patch.introMode)) {
      this.settings.introMode = patch.introMode;
      if (this.state === 'boss_intro') {
        this.bossIntroManual = patch.introMode === 'manual';
        this.bossIntroTimer = this.bossIntroManual ? 0 : (patch.introMode === 'auto6' ? 6 : 10);
      }
    }
    if (patch.mutator && MUTATOR_IDS.includes(patch.mutator)) {
      this.settings.mutator = patch.mutator;
    }
    if (patch.mapVariant !== undefined && this.state === 'lobby') {
      const mv = String(patch.mapVariant);
      if (['auto', '0', '1', '2'].includes(mv) && this.settings.mapVariant !== mv) {
        this.settings.mapVariant = mv;
        modeChanged = true;
      }
    }
    if (modeChanged) {
      this.baseMap = this._parseMap();
      this._floorFreeCache = null;
      this._cratesSync = 3;
      this.cb.broadcast({ type: 'map_info', map: this.getStaticMapInfo() });
    }
    this.broadcastLobby();
  }

  setPlayerInput(clientId, data) {
    const p = this.players.get(clientId);
    if (!p || p.isBot || !data) return;
    const rawMx = Number(data.mx);
    const rawMy = Number(data.my);
    const mx = Number.isFinite(rawMx) ? Math.max(-1, Math.min(1, rawMx)) : 0;
    const my = Number.isFinite(rawMy) ? Math.max(-1, Math.min(1, rawMy)) : 0;
    // 학생 화면의 시계(ct)로 방향이 바뀐 때를 기억해 둔다. 스냅샷의 ak는 "학생 시계로 언제까지 반영한 위치인지"이다.
    const rawCt = Number(data.ct);
    const ct = Number.isFinite(rawCt) && rawCt > 0 ? rawCt : 0;
    if (ct > 0) {
      const turned = Math.abs(mx - p.input.mx) + Math.abs(my - p.input.my) > 0.2;
      if (turned || !p.inCt || Math.abs(ct - (p.inCt + p.inAge * 1000)) > 120) { p.inCt = ct; p.inAge = 0; }
    }
    p.input.mx = mx;
    p.input.my = my;
    if (typeof data.aimDeg === 'number' && Number.isFinite(data.aimDeg)) {
      const rad = (data.aimDeg % 360) * (Math.PI / 180);
      if (Number.isFinite(rad)) p.input.aimAngle = rad;
    } else if (typeof data.aimAngle === 'number' && Number.isFinite(data.aimAngle)) {
      p.input.aimAngle = Math.atan2(Math.sin(data.aimAngle), Math.cos(data.aimAngle));
    }
    if (typeof data.aimDist === 'number' && Number.isFinite(data.aimDist)) {
      p.input.aimDist = Math.max(0, Math.min(1000, data.aimDist));
    }
    p.input.fire = !!data.fire;
    // 손을 뗄 때 나가는 한 발 (1: 자동 조준, 2: 직접 겨눔). 뗀 순간의 방향을 기억한다
    if (data.shot) p.input.shot = { angle: p.input.aimAngle, dist: p.input.aimDist, manual: data.shot === 2, until: this.time + SHOT_KEEP };
    if (data.superReq) {
      p.input.superReq = true;
      p.input.superAt = !!data.superAt; // 오른쪽 클릭: 마우스가 가리키는 자리에 쓴다
    }
  }

  // ===== 경기 시작 & 스테이지 생성 =====
  _cleanupTempBots() {
    this.awayMemo.clear();
    for (const [id, p] of this.players.entries()) {
      if (p.isTempBot || p.away) this.players.delete(id);
    }
  }

  // 결과 화면의 [이 단계 다시 도전]: 방금 못 깬 단계부터 한 번만 시작한다. 대기실에서 고른 시작 단계는 그대로 둔다
  retryStage() {
    if (this.state === 'ended' && this.result && this.result.retryStage) this.startMatch(this.result.retryStage);
  }

  // 봇으로 채우지 않는데 사람이 모자라 시작할 수 없으면 까닭을 돌려준다. 시작할 수 있으면 ''
  startBlock() {
    if (this.settings.fillBots || !this.isPvp()) return '';
    const here = [...this.players.values()].filter((p) => !p.isTempBot && !p.away);
    const need = this.isBattleRoyale() && this.settings.royaleDuo ? 4 : 2;
    if (here.length < need) return `봇 없이 하려면 ${need}명 이상 있어야 해요. 지금은 ${here.length}명이에요.`;
    if (this.isTeamMode() && here.every((p) => p.seat === here[0].seat && p.seatLock)) return '모두 한 팀에 고정돼 있어요. 이름을 눌러 상대 팀으로 옮겨 주세요.';
    return '';
  }

  startMatch(fromStage) {
    if (this.state !== 'lobby' && this.state !== 'ended') return;
    if (this.startBlock()) return;
    const from = fromStage || this.settings.startStage;
    this._cleanupTempBots();
    if (this.isPvp() && this.settings.mapVariant === 'auto' && this._pvpMatchesStarted > 0) {
      this.mapRotIdx = (this.mapRotIdx + 1) % 3;
    }
    if (this.isPvp()) this._pvpMatchesStarted = (this._pvpMatchesStarted || 0) + 1;
    this.baseMap = this._parseMap();
    this._floorFreeCache = null;
    this._cratesSync = 3;
    this._bossSpecSync = 3;
    this.eventsQueue = [];
    this.castDirty.clear();
    this.matchQuizStats = new Map();
    this.pvpTerrainStage = 0;
    this.terrain = null;
    this.cb.broadcast({ type: 'map_info', map: this.getStaticMapInfo() });

    this.duoOn = !!this.settings.royaleDuo;
    this.botsOn = this.settings.fillBots; // 경기 도중에 설정을 바꿔도 이번 판은 그대로 간다
    this.teamHp = { blue: 1, red: 1 };
    if (this.isBattleRoyale()) {
      // 16인 미만 접속 시 빈 자리를 스마트 AI 봇으로 자동 보충 (최대 30명 실접속 그대로 지원!)
      const charIds = Object.keys(CHARACTERS);
      while (this.botsOn && (this.players.size < 16 || (this.isDuo() && this.players.size % 2))) {
        const botId = `bot_${this.nextBotNum++}`;
        const bName = BOT_NAMES[(this.nextBotNum - 2) % BOT_NAMES.length] + '(봇)';
        const cid = charIds[this.players.size % charIds.length];
        const bp = this.addPlayer(botId, bName, cid, true);
        bp.isTempBot = true;
      }
    } else if (this.isTeamMode() && !this.botsOn) {
      this._levelSeats();
    } else if (this.isTeamMode()) {
      // 대기실에서 정한 팀 그대로 시작한다. 두 팀이 똑같이 5명 이상이 되도록 적은 쪽에 봇을 더하되 전체 36명 상한 유지
      for (let guard = 0; guard < 36; guard++) {
        const blue = this._seatCount('blue', false);
        const red = this._seatCount('red', false);
        if ((blue === red && blue + red >= TEAM_MIN_PLAYERS) || this.players.size >= MAX_HUMAN_PLAYERS) break;
        this._addTempBot();
      }
    } else if (this.players.size === 0) {
      this.addTestBots(6);
    }

    this.time = 0;
    this.startStage = 1; // 이번 경기를 시작한 보스 단계
    this.bossStage = 1;
    this.clearedStages = 0;
    this.teamPowerBonus = 0;
    this.superPicks = 0; // 궁극기 보너스를 고른 횟수
    this.vitPicks = 0;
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
      p.maxHp = this._baseHp(p);
      p.hp = p.maxHp;
      p.ammo = this._maxAmmo(p);
      p.superCharge = 0;
      this._resetPassive(p);
      p.guardUsed = false; // 수호별은 한 판에 한 번
      p.guardTimer = 0;
      p.comebackTimer = 0;
      p.tumblerCd = 0;
      p.fwHits = 0;
      p.lastReady = true; // 마지막 한 발: 탄을 가득 채우면 다시 준비된다
      p.orbitHits = null;
      p.orbitPhase = Math.random() * Math.PI * 2;
      p.guess = null; // 우승할 것 같은 친구
      p.guessLeft = 0;
      p.comeback = 0; // 쇼다운 퀴즈 부활: 문제가 열릴 때까지 남은 시간
      p.comebackQuiz = false; // 부활 문제를 푸는 중
      p.comebackUsed = false;
      p.duo = 0;
      p.duoWait = 0;
      p.emoteAt = 0;
      p.cheers = 0; // 맞힌 응원 퀴즈 수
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
      p.quizStreak = 0;
      p.lastBlastCd = 0;
      p.critFltCd = 0;
      p.streakShards = 0;
      p.wrongLog = [];
      p.subjectCorrect = {};
      p.stats = { damageDealt: 0, healingDone: 0, rescues: 0, quizzesSolved: 0, distanceMoved: 0, kills: 0, starsCollected: 0 };
    }

    this.cb.broadcast({ type: 'match_started', gameMode: this.settings.gameMode, stage: this.isBattleRoyale() || this.isTeamMode() ? 1 : from, mapName: this.activeMapName, mutator: this.settings.mutator });
    if (this.isBattleRoyale()) {
      this._startBattleRoyale();
    } else if (this.isTeamMode()) {
      this._startTeamMatch();
    } else {
      this.startStage = from;
      this._giveStartBoosts(this.startStage);
      this.spawnBossStage(this.startStage);
    }
    if (this.isPvp()) this._sendIntro();
    this.broadcastLobby();
  }

  // 경기 시작 소개: 누가 누구와 겨루는지 모든 화면에 알린다 (그림은 js/match_scene.js)
  _sendIntro() {
    const row = (p) => ({ id: p.id, n: p.name, ch: p.char.id });
    const all = [...this.players.values()].filter((p) => !p.eliminated);
    const sides = this.isTeamMode() ? ['blue', 'red'].map((t) => all.filter((p) => p.team === t).map(row))
      : this.isDuo() ? Array.from({ length: this.royaleTotal }, (_, i) => all.filter((p) => p.duo === i + 1).map(row))
        : all.map((p) => [row(p)]);
    this.cb.broadcast({ type: 'match_intro', gameMode: this.settings.gameMode, duo: this.isDuo(), map: this.activeMapName, goal: this.teamGoal, sides, hp: this.isTeamMode() ? [this.teamHp.blue, this.teamHp.red] : undefined });
  }

  // 감정 표현: 머리 위에 그림을 잠깐 띄운다. 덤불에 숨은 사람 것은 그 사람과 함께 가려진다
  sendEmote(clientId, kind) {
    const p = this.players.get(clientId);
    if (!p || !this.settings.emotes || this.state !== 'playing' || p.eliminated || p.studyBubble) return;
    if (!Number.isInteger(kind) || kind < 0 || kind >= EMOTE.kinds || Date.now() - p.emoteAt < EMOTE.gap * 1000) return;
    p.emote = kind + 1;
    p.emoteAt = Date.now();
  }

  // 중간 단계부터 시작하면, 앞 단계를 깨며 받았을 투표 보상을 공격력, 체력, 궁극기 차례로 받고 시작한다
  _giveStartBoosts(stage) {
    const all = [...this.players.values()];
    for (let i = 1; i < stage; i++) {
      if (i % 3 === 1) this.teamPowerBonus += UPGRADE.power;
      else if (i % 3 === 2) all.forEach((a) => { a.maxHp = Math.round(a.maxHp * (1 + UPGRADE.vitality)); a.hp = a.maxHp; });
      else {
        this.superPicks += 1;
        if (i === stage - 1) all.forEach((a) => { a.superCharge = 100; }); // 가득 찬 궁극기는 바로 다음 단계에만 쓰인다
      }
    }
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
    for (const p of this.players.values()) p.team = p.seat;
    this._sizeTeams();
    for (const p of this.players.values()) {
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
    const lootRain = this.settings.mutator === 'loot_rain';
    const feverAt = this.isZoneMode() ? ZONE.feverAt : FEVER.at;
    this.fever = { wait: lootRain ? Math.round(feverAt * 0.55) : feverAt, team: null, left: 0, extra: lootRain ? 1 : 0 };
    this._setupZones();
    if (this.settings.mutator === 'random_terrain') {
      this.pvpTerrainStage = PVP_TERRAIN_STAGES[Math.floor(Math.random() * PVP_TERRAIN_STAGES.length)];
      this.terrain = Terrain.get(this.pvpTerrainStage, this.mapCols, this.mapRows);
    } else {
      this.pvpTerrainStage = 0;
      this.terrain = Terrain.ofMap(this.activeMap && this.activeMap.land); // 지도의 장치
    }
    this.teamGoal = this.settings.gameMode === 'team_star'
      ? Math.max(TEAM_STAR_GOAL, Math.min(15, Math.round((this.players.size / 2) * 1.2)))
      : this.isZoneMode() ? 100 : Math.max(10, Math.round(Math.ceil(this.players.size / 2) * TEAM_KILLS_PER_MEMBER));
    this.royaleTruce = 0;
    this.startCountdown = INTRO_SEC + ROYALE_COUNTDOWN_SEC;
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
    p.maxHp = this._baseHp(p);
    p.hp = p.maxHp;
    p.ammo = this._maxAmmo(p);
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
    this._resetPassive(p);
    p.outOfCombatTimer = 0;
    p.pendingShots = [];
    p.leap = null;
    p.dash = null;
    p.beam = null;
    p.hook = null;
    this._stopLuna(p);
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

  // 봇 없이 시작할 때: 두 팀 인원이 둘 이상 다르면 고정되지 않은 사람을 적은 팀으로 옮긴다
  _levelSeats() {
    for (let guard = 0; guard < 36; guard++) {
      const gap = this._seatCount('blue', false) - this._seatCount('red', false);
      if (Math.abs(gap) < 2) return;
      const from = gap > 0 ? 'blue' : 'red';
      const p = [...this.players.values()].reverse().find((a) => a.seat === from && !a.seatLock);
      if (!p) return;
      p.seat = from === 'blue' ? 'red' : 'blue';
    }
  }

  // 봇으로 채우지 않는 팀전: 인원이 적은 팀의 최대 체력을 올려 균형을 맞춘다. 지금 체력도 같은 비율로 바뀐다
  _sizeTeams() {
    if (this.botsOn) return;
    const count = (t) => [...this.players.values()].filter((a) => a.team === t).length;
    const n = { blue: count('blue'), red: count('red') };
    for (const t of ['blue', 'red']) {
      const more = n[t] ? n[t === 'blue' ? 'red' : 'blue'] / n[t] - 1 : 0;
      const next = Math.min(SMALL_TEAM.max, 1 + Math.max(0, more) * SMALL_TEAM[this.settings.gameMode]);
      const by = next / this.teamHp[t];
      this.teamHp[t] = next;
      if (by === 1) continue;
      for (const a of this.players.values()) {
        if (a.team !== t) continue;
        a.maxHp = Math.round(a.maxHp * by);
        a.hp = a.hp > 0 ? Math.max(1, Math.round(a.hp * by)) : a.hp;
      }
    }
  }

  // 두 팀 인원이 다르면 적은 팀에 봇을 넣어 맞춘다
  _evenTeams() {
    if (!this.botsOn) { this._sizeTeams(); return; }
    const count = (t) => [...this.players.values()].filter((a) => a.team === t).length;
    for (let gap = count('blue') - count('red'); gap !== 0; gap += gap > 0 ? -1 : 1) {
      const bot = this._addTempBot();
      bot.team = gap > 0 ? 'red' : 'blue';
      bot.seat = bot.team;
      this._placeAtBase(bot);
    }
  }

  // 경기 중에 나간 학생: 들고 있던 별을 떨어뜨리고, 봇이 대신 들어오거나 남은 친구들의 체력이 오른다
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
  isZoneMode() {
    return this.settings.gameMode === 'team_zone';
  }

  // ===== 거점 점령전 =====
  _setupZones() {
    this.zoneOver = 0; // 연장전 남은 시간(초). 0이면 연장전이 아니다
    this.zoneWin = 0; // 승부가 난 팀 (1 파랑, 2 빨강, 3 무승부). 이긴 장면을 보여 주는 동안만 있다
    this.zoneAway = 0;
    this.captureZones = [];
    if (!this.isZoneMode()) return;
    const spots = (this.activeMap && this.activeMap.zones) || TEAM_LAYOUTS[0].zones;
    const big = this.players.size >= ZONE.big;
    this.captureZones = spots.map(([c, r, small, large], i) => ({
      name: spots.length < 2 ? '거점' : (i ? '아래쪽 거점' : '위쪽 거점'),
      x: Math.round(c * TILE_SIZE), y: Math.round(r * TILE_SIZE), r: big ? large : small,
      cap: 100 / spots.length, blue: 0, red: 0, n: { blue: 0, red: 0 }, state: 0
    }));
    // 봇은 거점마다 반반씩 맡는다
    const turn = { blue: 0, red: 0 };
    for (const p of this.players.values()) if (p.isBot) p.ai.zoneIdx = turn[p.team]++ % spots.length;
  }

  _inZone(p, z) {
    return !p.eliminated && !p.trapped && !p.studyBubble && !p.leap && Math.hypot(p.x - z.x, p.y - z.y) <= z.r;
  }

  _updateZoneRush(dt) {
    const zones = this.captureZones;
    if (!this.finalRush && this.timeLeft <= ZONE.finalSec) {
      this.finalRush = true;
      this.showBanner(`🔥 막판 ${ZONE.finalSec}초! 점령 속도 ${ZONE.finalMult}배!`, '#fb923c', 2.8);
      this.pushSfx('match_start');
    }
    const speed = (zones.length > 1 ? ZONE.speedPair : ZONE.speed) * (this.finalRush ? ZONE.finalMult : 1);
    for (const z of zones) {
      z.n.blue = 0;
      z.n.red = 0;
      const open = z.blue < z.cap || z.red < z.cap;
      for (const p of this.players.values()) {
        if (!p.team || !this._inZone(p, z)) continue;
        z.n[p.team] += 1;
        if (open) p.stats.zoneTime = (p.stats.zoneTime || 0) + dt;
      }
      const alone = z.n.blue && z.n.red ? null : (z.n.blue ? 'blue' : (z.n.red ? 'red' : null));
      if (alone && z[alone] < z.cap) {
        z[alone] = Math.min(z.cap, z[alone] + speed * ZONE.crowd[Math.min(3, z.n[alone])] * dt);
        if (z.cap - z[alone] < 0.03) z[alone] = z.cap;
        if (z[alone] >= z.cap && zones.length > 1) {
          this.showBanner(`🚩 ${TEAM_NAMES[alone]}, ${z.name} 완료!`, TEAM_COLORS[alone], 2.4);
          this.pushSfx('kill_chime');
        }
      }
      const done = (z.blue >= z.cap ? 1 : 0) + (z.red >= z.cap ? 2 : 0);
      if (done === 3) z.state = 6;
      else if (z.n.blue && z.n.red) z.state = 3;
      else if (alone && z[alone] < z.cap) z.state = alone === 'blue' ? 1 : 2;
      else z.state = done ? done + 3 : 0;
    }

    const s = this._getTeamScores();
    this.maxBehind.blue = Math.max(this.maxBehind.blue, s.red - s.blue);
    this.maxBehind.red = Math.max(this.maxBehind.red, s.blue - s.red);
    const winner = s.blue >= 100 ? 'blue' : (s.red >= 100 ? 'red' : null);
    if (winner) {
      this.zoneOver = 0;
      this._showZoneWin(winner, 'goal');
      return;
    }
    if (Math.abs(s.blue - s.red) >= 3) {
      const lead = s.blue > s.red ? 'blue' : 'red';
      if (this.leadTeam && this.leadTeam !== lead && s[lead] >= 40) {
        this.showBanner(`🔥 역전! ${TEAM_NAMES[lead]}이 앞서요!`, TEAM_COLORS[lead], 2.4);
        this.pushSfx('kill_chime');
      }
      this.leadTeam = lead;
    }
  }

  // 뒤진 팀이 아직 덜 채운 거점 안에 서 있는지
  _onOpenZone(team) {
    return this.captureZones.some((z) => z.n[team] > 0 && z[team] < z.cap);
  }

  // 시간이 다 됐을 때: 점수 차가 작고 뒤진 팀이 거점에 있으면 연장전을 한다. 경기를 더 하면 true
  // 누가 몇 대 몇으로 이겼는지 크게 보여 준 뒤 결과 화면으로 넘어간다
  _showZoneWin(winner, why) {
    this.zoneWin = winner === 'blue' ? 1 : (winner === 'red' ? 2 : 3);
    this.banner = null;
    this.pushSfx('kill_chime');
    this._queueEnd(ZONE.winSec, () => this._endTeamMatch(winner, why));
  }

  _zoneOvertime(dt) {
    const s = this._getTeamScores();
    if (!this.zoneOver) {
      if (s.blue === s.red || Math.abs(s.blue - s.red) > ZONE.overGap) return false;
      const behind = s.blue < s.red ? 'blue' : 'red';
      if (!this._onOpenZone(behind)) return false;
      this.zoneOver = ZONE.overSec;
      this.zoneAway = 0;
      this.zoneBehind = behind;
      this.showBanner(`⚡ 연장전! ${TEAM_NAMES[behind]}, 거점을 지켜요!`, '#fde047', 2.8);
      this.pushSfx('match_start');
      return true;
    }
    this.zoneOver -= dt;
    this.zoneAway = this._onOpenZone(this.zoneBehind) ? 0 : this.zoneAway + dt;
    const lead = this.zoneBehind === 'blue' ? 'red' : 'blue';
    return this.zoneOver > 0 && this.zoneAway < ZONE.overLeave && s[this.zoneBehind] <= s[lead];
  }

  // 봇이 맡을 거점: 우리 팀이 다 채운 곳은 두고, 상대가 거의 다 채운 곳이 비었으면 가장 가까운 봇이 막으러 간다
  _botZone(bot) {
    const zones = this.captureZones;
    const foe = bot.team === 'blue' ? 'red' : 'blue';
    let z = zones[(bot.ai.zoneIdx || 0) % zones.length];
    if (z[bot.team] >= z.cap) z = zones.find((o) => o[bot.team] < o.cap) || z;
    const risk = zones.find((o) => o !== z && o[foe] >= o.cap * 0.8 && o[foe] < o.cap && !o.n[bot.team]);
    if (risk) {
      const mine = Math.hypot(bot.x - risk.x, bot.y - risk.y);
      let first = true;
      for (const o of this.players.values()) {
        if (o !== bot && o.isBot && o.team === bot.team && !o.eliminated && Math.hypot(o.x - risk.x, o.y - risk.y) < mine) { first = false; break; }
      }
      if (first) return risk;
    }
    return z;
  }

  _zoneBotGoal(bot, foe, foeD) {
    const z = this._botZone(bot);
    const others = z.n[bot.team] - (this._inZone(bot, z) ? 1 : 0);
    const inside = ZONE_INSIDE.has(bot.char.id) || others < 1; // 안에 우리 편이 없으면 누구든 들어간다
    bot.ai.engaged = !!foe && foeD <= this._engageDist(bot, 305, 360);
    let g;
    if (bot.ai.engaged) g = this._orbitGoal(bot, foe.x, foe.y, this._fightDist(bot) + 45);
    else {
      const a = (bot.ai.zoneAng ??= Math.random() * Math.PI * 2) + this.time * 0.25 * (bot.ai.strafeDir || 1);
      const d = z.r * (inside ? 0.45 : 0.75);
      g = { x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d };
    }
    // 싸우면서도 거점에서 멀어지지 않는다
    const far = z.r * (inside ? 0.6 : 1.1);
    const dx = g.x - z.x;
    const dy = g.y - z.y;
    const d = Math.hypot(dx, dy);
    return d > far ? { x: z.x + (dx / d) * far, y: z.y + (dy / d) * far } : g;
  }

  _getTeamScores() {
    if (this.isZoneMode()) {
      const sum = (team) => {
        const v = this.captureZones.reduce((n, z) => n + z[team], 0);
        return v >= 99.95 ? 100 : Math.floor(v);
      };
      return { blue: sum('blue'), red: sum('red') };
    }
    if (this.settings.gameMode !== 'team_star') return this.teamScore;
    const out = { blue: 0, red: 0 };
    for (const p of this.players.values()) if (p.team) out[p.team] += p.gems || 0;
    return out;
  }

  _tickTeam(dt) {
    const before = this.timeLeft;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (!this.endDelay) {
      const zoneMode = this.isZoneMode();
      if (!zoneMode && before > 30 && this.timeLeft <= 30) this.showBanner('⏰ 30초 남았어요!', '#fde047', 2.4);
      if (this.timeLeft <= 0 && !(zoneMode && this._zoneOvertime(dt))) {
        const why = this.zoneOver ? 'over' : 'time';
        if (zoneMode) this._showZoneWin(this._teamLeader(), why);
        else this._endTeamMatch(this._teamLeader(), why);
        return;
      }
      if (this.settings.gameMode === 'team_star') this._updateStarRush(dt);
      else if (zoneMode) this._updateZoneRush(dt);
      else this._updateKillRush();
    }

    for (const p of this.players.values()) {
      if (p.eliminated) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0 && !this.endDelay) {
          this._placeAtBase(p);
          this._rise(p);
          this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 84, c: TEAM_COLORS[p.team], rs: p.id });
        }
        continue;
      }
      this._updatePlayer(p, dt);
    }
    this._updateProjectiles(dt);
    this._updateLobbed(dt);
    this._updateRobots(dt);
    this._updateIgloos(dt);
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
      this.showBanner(`🔥 막판 ${Math.ceil(this.timeLeft)}초! 한 번에 ${KILL_FINAL_POINTS}점!`, '#fb923c', 2.8);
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
    this.pushFloater(target.x, target.y - target.radius - 24, `+${points}점`, crowned ? '#fde047' : TEAM_COLORS[attacker.team], crowned, [attacker.id]);
    if (crowned) {
      attacker.stats.crowns = (attacker.stats.crowns || 0) + 1;
      this.showBanner(`👑 ${attacker.name}, 왕관 잡음! +${points}점!`, '#fde047', 2.4);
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
      if (tc.team) this.showBanner(`✨ ${TEAM_NAMES[tc.team]} 카운트다운 멈춤!`, '#fde047', 1.8);
      tc.team = null;
      return;
    }
    if (tc.team !== lead) {
      tc.team = lead;
      tc.left = TEAM_STAR_HOLD_SEC;
      tc.beep = TEAM_STAR_HOLD_SEC + 1;
      this.showBanner(`⭐ ${TEAM_NAMES[lead]} 별 ${this.teamGoal}개! ${TEAM_STAR_HOLD_SEC}초 지키면 승리!`, TEAM_COLORS[lead], 2.6);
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
    target.respawnTimer = this.isZoneMode() && this.finalRush ? ZONE.finalRespawn : TEAM_RESPAWN_SEC;
    target.pendingShots = [];
    target.leap = null;
    target.dash = null;
    target.beam = null;
    target.hook = null;
    this._stopLuna(target);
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
    if (this.isZoneMode()) return this._zoneBotGoal(bot, foe, foeD);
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
    const engageD = this._engageDist(bot, 305, 360);
    bot.ai.engaged = !!foe && foeD <= engageD;
    if (bot.ai.engaged) return this._orbitGoal(bot, foe.x, foe.y, this._fightDist(bot) + 45);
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
    const zoneMode = this.isZoneMode();
    if (zoneMode) badge('🚩', '거점 수호자', (a) => Math.round(a.stats.zoneTime || 0), (v) => `거점을 ${v}초 동안 지켜 냈어요!`, 5);
    if (starMode) badge('⭐', '별 수집왕', (a) => a.stats.starsCollected || 0, (v) => `별 ${v}개를 모았어요!`);
    badge('👑', '왕관 사냥꾼', (a) => a.stats.crowns || 0, (v) => `왕관 ${v}번 획득!`);
    badge('💥', '최고의 승부사', (a) => a.stats.kills || 0, (v) => `${v}번 처치!`);
    badge('🎯', '최고의 명사수', (a) => a.stats.damageDealt, (v) => `총 피해량 ${Math.round(v).toLocaleString()}`);
    badge('🌸', '힐링 천사', (a) => a.stats.healingDone, (v) => `팀 회복 +${Math.round(v).toLocaleString()}`, 300);
    badge('📚', '퀴즈 박사', (a) => a.stats.quizzesSolved, (v) => `퀴즈 ${v}문제 정답!`);

    const how = why === 'time' ? '⏰ 시간 종료! ' : (why === 'over' ? '⚡ 연장전 끝! ' : '');
    const unit = starMode ? '별' : (zoneMode ? '점령' : '점수');
    const pct = zoneMode ? '%' : '';
    this.result = {
      victory: true,
      gameMode: this.settings.gameMode,
      winner,
      scores,
      goal: this.teamGoal,
      why, // goal 목표 달성, time 시간 끝, over 연장전, stop 선생님이 마침
      comeback: !starMode && winner !== 'draw' && this.maxBehind[winner] >= this.teamGoal * 0.3, // 크게 뒤지다 이긴 역전승
      members: Object.fromEntries(list.map((p) => [p.id, p.team])),
      subtitle: winner === 'draw'
        ? `${how}두 팀이 끝까지 똑같이 잘 싸웠어요!`
        : ((starMode || zoneMode) && scores.blue === scores.red
          ? `${how}${TEAM_NAMES[winner]} 승리! (${unit} ${scores.blue}${pct}:${scores.red}${pct} 동점 · 처치 수 파랑 ${this.teamScore.blue} : ${this.teamScore.red} 빨강)`
          : `${how}${TEAM_NAMES[winner]} 승리! (${unit} 파랑 ${scores.blue}${pct} : ${scores.red}${pct} 빨강)`),
      playerCount: list.length,
      clearedStages: 0,
      reachedStage: 1,
      bossName: '',
      bossShieldBreaks: 0,
      bestRecord: this.bestRecord,
      badges
    };
    this.result.stats = this._contribution(true);
    this._awardCards();
    this._finalizeMatchReports();
    this.cb.broadcast({ type: 'match_ended', result: this.result });
    this._sendAllCards();
    this.broadcastLobby();
  }

  // 학생끼리 겨루는 모드의 경기장 초기화
  _clearArena() {
    this._resetGrid();
    this._cratesSync = 3;
    this._bossSpecSync = 3;
    this.boss = null;
    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.igloos = []; // 눈꽃이 세운 이글루
    this.zones = [];
    this.telegraphs = [];
    this.floorAtk = null;
    this.bossMove = null;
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
    const pairs = this._pairUp();
    let idx = 0;
    for (const p of this.players.values()) {
      const sp = spawns[(p.duo ? p.duo - 1 : idx) % spawns.length] || { x: this.worldWidth / 2, y: this.worldHeight / 2 };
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
      p.quizCooldown = QUIZ_WAIT.first;
      p.shieldTimer = ROYALE_TRUCE_SEC;
      p.pendingShots = [];
      p.leap = null;
      p.dash = null;
      p.beam = null;
      p.hook = null;
      this._stopLuna(p);
      p.knockback = null;
      p.z = 0;
      p.maxHp = this._baseHp(p);
      p.hp = p.maxHp;
    }

    for (const p of this.players.values()) if (p.duo) this._standBy(p, this._mateOf(p));
    this.royaleTotal = pairs || this.players.size; // 2인 쇼다운에서는 팀 수를 센다
    this.royaleAlive = this.royaleTotal;
    this.royaleGasDelay = 22.0;
    this.gasRush = 0; // 몇 명만 남은 뒤 지난 시간
    this.royaleTruce = ROYALE_TRUCE_SEC;
    this.startCountdown = INTRO_SEC + ROYALE_COUNTDOWN_SEC;
    this.lastStartBeep = 99;
    this.banner = null;
    this.royaleGasWarned = false;
    this.royaleGasAnnounced = false;
    this.royaleTop3Announced = false;
    const lootRain = this.settings.mutator === 'loot_rain';
    this.fever = { wait: lootRain ? Math.round(FEVER.atRoyale * 0.6) : FEVER.atRoyale, team: null, left: 0, extra: lootRain ? 1 : 0 };
    if (this.settings.mutator === 'random_terrain') {
      this.pvpTerrainStage = PVP_TERRAIN_STAGES[Math.floor(Math.random() * PVP_TERRAIN_STAGES.length)];
      this.terrain = Terrain.get(this.pvpTerrainStage, this.mapCols, this.mapRows);
    } else {
      this.pvpTerrainStage = 0;
      this.terrain = Terrain.ofMap(this.activeMap && this.activeMap.land); // 지도의 장치
    }
    this.pickupTimer = lootRain ? 2.0 : 4.0;
    this.stormInset = 0;
    this.timeLeft = 300;
    this.bossDefeatTimer = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.state = 'playing';
  }

  // ===== 2인 쇼다운 =====
  // 판마다 짝을 새로 섞는다. 학생끼리 먼저 짝을 짓고, 한 명이 남으면 봇이 짝이 된다. 봇 없이 하면 마지막 팀이 셋이 된다. 팀 수를 돌려준다
  _pairUp() {
    if (!this.isDuo()) return 0;
    const order = [...this.players.values()]
      .map((p) => ({ p, k: (p.isBot ? 1 : 0) + Math.random() * 0.9 }))
      .sort((a, b) => a.k - b.k);
    const teams = Math.max(1, order.length >> 1); // 봇으로 채우면 언제나 짝수다
    order.forEach(({ p }, i) => { p.duo = Math.min(i >> 1, teams - 1) + 1; });
    return teams;
  }

  // 싸움이 시작되기 전에 늦게 온 학생: 봇과 짝이 되어 함께 시작한다. 봇 없이 하면 인원이 가장 적은 팀에 들어가고 true를 돌려준다
  _joinDuo(p) {
    if (!this.botsOn) {
      const size = new Map();
      for (const a of this.players.values()) if (a.duo && a !== p) size.set(a.duo, (size.get(a.duo) || 0) + 1);
      const least = Math.min(...size.values());
      const open = [...size.keys()].filter((k) => size.get(k) === least);
      p.duo = open[Math.floor(Math.random() * open.length)];
      this._standBy(p, this._mateOf(p));
      return true;
    }
    if (this.players.size >= MAX_HUMAN_PLAYERS) { p.eliminated = true; return; }
    const mate = this._addTempBot();
    p.duo = mate.duo = this.royaleTotal + 1;
    mate.shieldTimer = p.shieldTimer;
    this._standBy(mate, p);
  }

  // 짝 바로 옆, 벽이 아닌 자리에 세운다
  _standBy(p, mate) {
    if (!mate) return;
    let spot = null;
    for (let i = 0; i < 24 && !spot; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 58 + i * 5;
      const x = mate.x + Math.cos(a) * d;
      const y = mate.y + Math.sin(a) * d;
      if (this._isWalkable(x, y, 24) && this._isClearShot(mate.x, mate.y, x, y) && !this._isInStorm({ x, y })) spot = { x, y };
    }
    p.x = spot ? spot.x : mate.x;
    p.y = spot ? spot.y : mate.y;
  }

  // 돌아와도 설 자리가 남아 있는지 (독구름이 거의 닫혔으면 부활이 없다)
  _hasRoom() {
    return Math.min(this.worldWidth || WORLD_WIDTH, this.worldHeight || WORLD_HEIGHT) / 2 - TILE_SIZE - this.stormInset > COMEBACK.room;
  }

  // 한 사람(2인 쇼다운은 짝까지 한 팀)이 완전히 탈락했다. 등수를 매긴다
  _sideOut(target, attacker) {
    const place = this.royaleAlive;
    this.royaleAlive = Math.max(0, this.royaleAlive - 1);
    target.placement = place;
    for (const mate of this._matesOf(target)) {
      mate.placement = place;
      mate.duoWait = 0;
      if (mate.comeback > 0) mate.comeback = 0;
      mate.guessLeft = mate.isBot ? 0 : GUESS_SEC;
      this._tellOut(mate, attacker);
    }
  }

  // 쓰러진 학생의 화면에 알린다. wait: 짝이 버티고 있어 돌아올 때까지 남은 시간
  _tellOut(p, attacker, comeback = false) {
    if (p.isBot) return;
    const mate = this._mateOf(p);
    this.cb.sendToPlayer(p.id, {
      type: 'royale_eliminated',
      placement: p.placement,
      total: this.royaleTotal,
      killerName: attacker ? attacker.name : '독구름',
      comeback,
      duo: this.isDuo() ? 1 : undefined,
      wait: p.duoWait > 0 ? Math.ceil(p.duoWait) : undefined,
      mate: mate ? mate.id : undefined,
      alive: this.royaleAlive
    });
  }

  // 1~30명 인원수 자동 보스 체력 스케일링 (16~30명 집중 사격에서도 40~65초 쫀득한 협동전 유지!)
  _raidBossHp(spec) {
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    return Math.round(spec.baseHp * (0.45 + Math.max(1, this.players.size) * 0.31) * diff.bossHpMult * Passives.RULE.bossHp * (this.settings.quizEnabled ? FloorAttacks.ladderOf(spec.stage).hp : 1) * (1 + this._cardAvg() * Cards.RULE.bossHp));
  }

  spawnBossStage(stageNum) {
    this._resetGrid();
    this._cratesSync = 3;
    this._bossSpecSync = 3;
    this.globalQuizCd = 0;
    const spec = getBossStageSpec(stageNum);
    this.ladder = FloorAttacks.ladderOf(stageNum); // 단계마다 고르게 어려워지게 맞춘 값
    const quizPower = this.settings.quizEnabled ? this.ladder.quiz : this.ladder.off || 1; // 퀴즈를 끄고 하면 역전할 방법이 없으니 그만큼 약하게 둔다
    this.orbPower = FloorAttacks.PACE.orbHit * (this.settings.quizEnabled ? this.ladder.orbQuiz / this.ladder.quiz : 1); // 보스 탄환 한 발의 피해에 곱하는 값
    const cardPower = 1 + this._cardAvg() * Cards.RULE.bossDamage; // 강화 카드를 모은 만큼 보스도 세진다
    spec.baseDamage = Math.round(spec.baseDamage * this.ladder.power * quizPower * cardPower);
    spec.heavyDamage = Math.round(spec.heavyDamage * this.ladder.power * quizPower * cardPower);
    this.bossStage = stageNum;
    const tStage = this.settings.mutator === 'random_terrain'
      ? ((stageNum + Math.floor(Math.random() * 5)) % 6) + 1
      : stageNum;
    this.pvpTerrainStage = this.settings.mutator === 'random_terrain' ? tStage : 0;
    this.terrain = Terrain.get(tStage, this.mapCols, this.mapRows);
    this.ventTimer = undefined;
    this.classFever = { cur: 0, need: Math.max(4, this.players.size) };

    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.igloos = []; // 눈꽃이 세운 이글루
    this.zones = [];
    this.telegraphs = [];
    this.floorAtk = null;
    this.bossMove = null;
    this.pickups = [];
    this.pickupTimer = 9.0;
    this.chance = null; // 열려 있는 역전 찬스
    this.chanceLeft = true; // 이 단계의 역전이 남아 있는지
    this.bossDefeatTimer = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.globalQuiz = null;
    this.stageVote = null;

    const scaledHp = this._raidBossHp(spec);

    this.timeLeft = Math.round(spec.stageTime / COOP_PACE); // 느려진 만큼 시간도 늘린다

    let idx = 0;
    for (const p of this.players.values()) {
      const sp = this.baseMap.spawns[idx % this.baseMap.spawns.length];
      idx++;
      p.x = sp.x + (Math.random() - 0.5) * 26;
      p.y = sp.y + (Math.random() - 0.5) * 26;
      p.trapped = false;
      p.trapCount = 0;
      p.rescueProgress = 0;
      p.studyBubble = false;
      p.studyBubbleTimer = 0;
      p.activePersonalQuiz = null;
      p.quizCooldown = QUIZ_WAIT.first;
      if (p.isBot) p.ai.quizIn = between(BOT_QUIZ.first);
      p.shieldTimer = 2.6;
      p.pendingShots = [];
      p.leap = null;
      p.dash = null;
      p.beam = null;
      p.hook = null;
      this._stopLuna(p);
      p.knockback = null;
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
      move: BossMoves.has(spec.patternStyle) ? spec.patternStyle : '', // 안내 화면에 특별 공격을 보여 준다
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
    this.teamHp = { blue: 1, red: 1 };
    this.state = 'lobby';
    this.time = 0;
    this.globalQuiz = null;
    this.stageVote = null;
    this.endDelay = null;
    this.chance = null;
    this.boss = null;
    this.bossDefeatTimer = 0;
    this.koBannerActive = false;
    this.banner = null;
    this.bossIntroTimer = 0;
    this.bossIntroManual = true;
    this.bossIntroInfo = null;
    this.result = null;
    this.eventsQueue = [];
    this.castDirty.clear();
    for (const p of this.players.values()) {
      this._freeze(p);
      Object.assign(p, { trapped: false, rescueProgress: 0, eliminated: false, leap: null, dash: null, beam: null, hook: null, knockback: null, pendingShots: [], z: 0, guardTimer: 0 });
    }
    this.cb.broadcast({ type: 'return_lobby' });
    this.broadcastLobby();
  }

  finishMatchNow() {
    if (!this._inMatch()) return;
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
        ? `🏆 멋져요! 우리 반 ${this.players.size}명이 힘을 합쳐 ${this.startStage - 1 + this.clearedStages}단계 보스까지 클리어했어요!`
        : `👏 ${this.bossStage}단계 보스에 도전하며 멋진 협동심을 보여줬어요!`
    );
  }

  _isInStorm(p) {
    if (this.stormInset <= 14 || !p) return false;
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    return p.x < TILE_SIZE + this.stormInset || p.x > ww - TILE_SIZE - this.stormInset
      || p.y < TILE_SIZE + this.stormInset || p.y > wh - TILE_SIZE - this.stormInset;
  }

  // ===== A. 평소 전투 중 개인 퀴즈 (📖 공부 보호막 — 전투 계속 진행!) =====
  openPersonalQuiz(clientId, asBot = false) {
    if (this.state !== 'playing' || !this.settings.quizEnabled) return;
    const p = this.players.get(clientId);
    const out = !!p && p.eliminated && this.isBattleRoyale(); // 쇼다운에서 탈락한 학생: 부활 퀴즈나 응원 퀴즈
    if (!p || (p.isBot && !asBot) || (p.eliminated && !out) || p.studyBubble || p.quizCooldown > 0 || p.comeback > 0) return;
    if (out && (this.royaleAlive <= 1 || this.endDelay)) return;
    if (p.leap || p.dash || p.beam || p.hook || p.lunaCast || p.backstep) return; // 궁극기 시전 중 멈춤 악용 방지
    if (!out && this.isBattleRoyale() && (this.royaleAlive <= 2 || this._isInStorm(p))) return; // 독구름 속 무적 버티기 차단
    if (p.gems > 0 || this.crowns.includes(p.id) || this.endDelay) return; // 별·왕관을 든 채 보호막 안에 숨는 것을 막는다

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
      out: out ? (p.comebackQuiz ? 2 : 1) : 0,
      chance: this.chance ? (this.chance.last ? 2 : 1) : 0,
      trappedCount: this._getTrappedPlayers().length
    });
  }

  // ===== 퀴즈 통계 집계 (교사 취약 문항 TOP 3 + 학생 오답 복습 + 별빛 여권) =====
  _recordQuizAttempt(p, q, correct) {
    if (!p || p.isBot || !q) return;
    const key = q.question;
    let rec = this.matchQuizStats.get(key);
    if (!rec) {
      rec = {
        subject: q.subject || '우리반',
        question: q.question,
        correctText: q.choices ? (q.choices[q.answer] || '') : '',
        explain: q.explain || '',
        asked: 0,
        wrong: 0
      };
      this.matchQuizStats.set(key, rec);
    }
    rec.asked += 1;
    if (correct) {
      const subj = q.subject || '기타';
      p.subjectCorrect[subj] = (p.subjectCorrect[subj] || 0) + 1;
    } else {
      rec.wrong += 1;
      if (!p.wrongLog) p.wrongLog = [];
      if (p.wrongLog.length < 5 && !p.wrongLog.some((x) => x.question === q.question)) {
        p.wrongLog.push({
          subject: q.subject || '우리반',
          question: q.question,
          correctText: q.choices ? (q.choices[q.answer] || '') : '',
          explain: q.explain || ''
        });
      }
    }
  }

  // ===== 보스전 학급 별빛 피버 게이지 =====
  _advanceClassFever() {
    if (this.isPvp() || !this.settings.quizEnabled || !this.boss || this.boss.dead) return false;
    const step = this.settings.mutator === 'loot_rain' ? 2 : 1;
    this.classFever.need = Math.max(4, this.players.size);
    this.classFever.cur += step;
    if (this.classFever.cur >= this.classFever.need) {
      this.classFever.cur = 0;
      for (const a of this.players.values()) {
        if (!a.trapped && !a.eliminated) this._startBlitz(a, 5.0, true);
      }
      this.pushSfx('fever_on');
      this.showBanner('🌟 별빛 피버! 5초 동안 모두 난사!', '#fde047', 3.0);
      return true;
    }
    return false;
  }

  _finalizeMatchReports() {
    if (!this.result) return;
    let asked = 0;
    let wrongTotal = 0;
    const weak = [];
    for (const r of this.matchQuizStats.values()) {
      asked += r.asked;
      wrongTotal += r.wrong;
      if (r.wrong > 0) {
        weak.push({
          subject: r.subject,
          question: r.question,
          correctText: r.correctText,
          explain: r.explain,
          asked: r.asked,
          wrong: r.wrong,
          rate: Math.round((r.wrong / Math.max(1, r.asked)) * 100)
        });
      }
    }
    weak.sort((a, b) => (b.wrong - a.wrong) || (b.rate - a.rate));
    this.result.weakQuizzes = weak.slice(0, 3);
    this.result.quizSummary = { asked, correct: Math.max(0, asked - wrongTotal) };
    this.result.mutator = this.settings.mutator;
    this.result.mapName = this.activeMapName;

    // 학생 개별 비공개 오답 복습 카드 + 별빛 여권 경기 요약 전송
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      const wrongItems = (p.wrongLog || []).slice(0, 4);
      this.cb.sendToPlayer(p.id, {
        type: 'wrong_review',
        items: wrongItems,
        matchStats: {
          won: this._wonMatch(p),
          gameMode: this.settings.gameMode,
          charId: p.char.id,
          clearedStages: !this.isPvp() && this.clearedStages > 0 ? this.startStage - 1 + this.clearedStages : 0,
          quizzesCorrect: p.stats.quizzesSolved || 0,
          quizzesWrong: wrongItems.length,
          bySubject: p.subjectCorrect || {},
          rescues: p.stats.rescues || 0,
          kills: p.stats.kills || 0,
          healing: Math.round(p.stats.healingDone || 0),
          damage: Math.round(p.stats.damageDealt || 0)
        }
      });
    }
  }

  _quizWait(p) {
    const base = this.settings.mutator === 'quiz_rush'
      ? 20
      : (this.isBattleRoyale() ? QUIZ_WAIT.royale : this.isTeamMode() ? QUIZ_WAIT.team : QUIZ_WAIT.raid);
    const cut = p ? this._synergy(p).quizCdCut : 0;
    return Math.max(12, base - cut);
  }

  answerPersonalQuiz(clientId, quizId, choiceIdx) {
    if (this.state !== 'playing') return;
    const p = this.players.get(clientId);
    if (!p) return;
    if (!p.studyBubble || !p.activePersonalQuiz) return;
    if (p.activePersonalQuiz.quizId !== quizId) return;

    const q = p.activePersonalQuiz.quiz;
    const correct = choiceIdx === q.answer;
    p.studyBubble = false;
    p.studyBubbleTimer = 0;
    p.activePersonalQuiz = null;
    p.quizCooldown = this._quizWait(p);
    this._recordQuizAttempt(p, q, correct);
    if (p.eliminated && this.isBattleRoyale()) { this._answerOut(p, q, correct, choiceIdx); return; }
    // 틀리거나 시간이 끝나도 잠깐은 다치지 않는다
    if (!p.trapped) p.guardTimer = Math.max(p.guardTimer || 0, correct ? QUIZ_GUARD : QUIZ_MISS_GUARD);
    if (this.isPvp() && correct) {
      p.shieldTimer = Math.max(p.shieldTimer || 0, 2.2);
      p.stormTick = Math.max(p.stormTick || 0, 2.2);
    }

    let feedback = '';
    const longer = 1 + this._card(p, 'quizzer'); // 퀴즈 박사 카드: 받은 힘이 더 오래간다
    const buffSec = Math.round(75 * longer) / 10;
    const lucky = correct && Math.random() < BLITZ.quizChance; // 퀴즈를 맞히면 드물게 별빛 난사가 덤으로 나온다
    if (correct) {
      p.stats.quizzesSolved += 1;
      p.quizStreak = (p.quizStreak || 0) + 1;
      this._shareQuiz(p);
      // 지혜 4세트 시너지: 퀴즈 정답 시 팀원 전체 궁극기 +15% (쇼다운은 내 궁극기 +35%)
      const synSup = this._synergy(p).teamSuperOnQuiz;
      if (synSup > 0) {
        if (this.isBattleRoyale()) {
          p.superCharge = Math.min(100, p.superCharge + 35);
        } else {
          for (const a of this.players.values()) {
            if (a.team === p.team && !a.eliminated) a.superCharge = Math.min(100, a.superCharge + synSup);
          }
        }
      }
      // 개인 퀴즈 3연속 정답 달성 보상: 별 조각 +1 예약 + 카드 다시 뽑기권!
      let streakNote = '';
      if (!p.isBot && p.quizStreak >= 3 && p.quizStreak % 3 === 0) {
        p.streakShards = Math.min(2, (p.streakShards || 0) + 1);
        if (p.deck) p.deck.redraw = 1;
        this.pushFloater(p.x, p.y - 54, `🔥 ${p.quizStreak}연속 정답! 별조각 +1`, '#fde047', true, [p.id]);
        streakNote = ` 🔥 ${p.quizStreak}연속 정답(별조각 +1)!`;
      }
      if (this.isBattleRoyale()) {
        p.powerStars = (p.powerStars || 0) + 1;
        p.stats.starsCollected = (p.stats.starsCollected || 0) + 1;
        p.maxHp += 400;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.4));
        if (this.settings.mutator === 'quiz_rush') p.superCharge = 100;
        const bonusKinds = ['speed_boots', 'golden_shield', 'power_fury'];
        const pickBuff = bonusKinds[Math.floor(Math.random() * bonusKinds.length)];
        let buffLabel = `🛡️ 황금 방패(${buffSec}초)`;
        if (pickBuff === 'speed_boots') {
          p.speedBuffTimer = Math.max(p.speedBuffTimer || 0, buffSec);
          buffLabel = `⚡ 질주 부츠(${buffSec}초)`;
        } else if (pickBuff === 'power_fury') {
          p.furyBuffTimer = Math.max(p.furyBuffTimer || 0, buffSec);
          buffLabel = `🔥 광폭 물약(${buffSec}초)`;
        } else {
          p.shieldTimer = Math.max(p.shieldTimer || 0, buffSec);
        }
        this.pushSfx('power_star', clientId);
        this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 94, c: '#facc15' });
        this.pushFloater(p.x, p.y - 34, `⭐ 퀴즈 파워 Lv.${p.powerStars} + ${buffLabel}!`, '#fef08a', true, [p.id]);
        const exp = q.explain ? ` (💡 ${q.explain})` : '';
        feedback = `⭐ 정답! 파워 스타 +1 + ${buffLabel} 획득!${streakNote}${exp}`;
      } else if (this.isTeamMode()) {
        p.superCharge = 100;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.4));
        p.speedBuffTimer = Math.max(p.speedBuffTimer || 0, buffSec);
        this.pushSfx('quiz_ok', clientId);
        this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 94, c: '#facc15' });
        this.pushFloater(p.x, p.y - 34, '📚 정답! 궁극기 100%!', '#4ade80', true, [p.id]);
        feedback = `🎉 정답! 궁극기 100% + 체력 회복 + ⚡ 질주(${buffSec}초)!${streakNote}${q.explain ? ` (💡 ${q.explain})` : ''}`;
      } else {
        p.superCharge = 100;
        p.buffTimer = 6.0 * longer;
        this.applyHeal(p, Math.round(p.maxHp * 0.2));

        // 본인 혹은 가장 가까운 갇힌 친구 1명 즉시 구출! 역전 찬스면 모두 구한다
        const hero = !!this.chance;
        const saves = hero ? this.players.size : 1;
        let rescued = 0;
        if (p.trapped) {
          p.trapped = false;
          p.hp = Math.round(p.maxHp * 0.65);
          p.shieldTimer = Math.max(p.shieldTimer || 0, RESCUE_SHIELD);
          this._rise(p);
          rescued++;
        }
        const trappedOthers = (rescued && !hero ? [] : this._getTrappedPlayers())
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
          .slice(0, saves);
        for (const t of trappedOthers) {
          t.trapped = false;
          t.rescueProgress = 0;
          t.hp = Math.round(t.maxHp * (hero ? 1 : 0.65));
          t.shieldTimer = Math.max(t.shieldTimer || 0, RESCUE_SHIELD);
          this._rise(t);
          rescued++;
          this.pushFloater(t.x, t.y - 26, `🤝 ${p.name} 퀴즈 구출!`, '#38bdf8', false, [t.id, p.id]);
        }
        p.stats.rescues += rescued;
        if (hero) this._useChance(p);

        // 주변 아군 소폭 버프!
        for (const ally of this.players.values()) {
          if (ally.id !== p.id && !ally.trapped && Math.hypot(ally.x - p.x, ally.y - p.y) <= 280) {
            ally.buffTimer = Math.max(ally.buffTimer, 4.5);
          }
        }

        const feverTriggered = this._advanceClassFever();
        this.pushSfx('quiz_ok', clientId);
        this.pushFloater(p.x, p.y - 34, rescued > 0 ? `🤝 퀴즈 구출 + 궁극기!` : `📚 정답! 궁극기 100%!`, '#4ade80', false, [p.id]);
        const exp = q.explain ? ` (💡 ${q.explain})` : '';
        feedback = hero
          ? `🔥 역전 성공! 모두 구출 + 보스 멈춤!${streakNote}${exp}`
          : feverTriggered
          ? `🌟 우리 반 별빛 피버 발동! 전원 무한 난사!${streakNote}${exp}`
          : rescued > 0
          ? `🎉 정답! 궁극기 100% + 친구 ${rescued}명 구출!${streakNote}${exp}`
          : `🎉 정답! 궁극기 100% + 회복 + 주변 버프!${streakNote}${exp}`;
      }
      if (lucky) {
        this._startBlitz(p, BLITZ.sec + 1.1); // 정답 창이 닫히는 시간(1.1초)만큼 더 준다
        feedback = `💫 대박! 별빛 난사 ${BLITZ.sec}초! ${feedback}`;
      }
    } else {
      // 교실 심리 안전: 보스 회복·부하 소환을 없애 남탓을 막고, 개인 쿨타임 연장·짧은 슬로우만 적용
      p.quizStreak = 0;
      p.slowTimer = Math.max(p.slowTimer, 1.5);
      p.quizCooldown += this.isBattleRoyale() ? 15 : 10;
      this.pushSfx('quiz_no', clientId);
      const exp = q.explain ? ` (💡 ${q.explain})` : '';
      feedback = `💡 아쉬워요! 정답은 "${q.choices[q.answer]}"예요.${exp}`;
    }

    this.cb.sendToPlayer(clientId, {
      type: 'personal_quiz_result',
      correct,
      choiceIdx,
      correctIndex: q.answer,
      feedback,
      streak: p.quizStreak || 0
    });
  }

  // ===== 쇼다운에서 탈락한 뒤의 퀴즈 =====
  // 부활 퀴즈를 맞히면 돌아오고, 응원 퀴즈를 맞히면 모두가 먹을 수 있는 보급품이 떨어진다
  _answerOut(p, q, correct, choiceIdx) {
    const back = p.comebackQuiz;
    p.comebackQuiz = false;
    p.quizCooldown = correct ? CHEER.wait : CHEER.miss;
    const exp = q.explain ? ` (💡 ${q.explain})` : '';
    let feedback;
    let returned = false;
    if (correct) {
      p.stats.quizzesSolved += 1;
      p.quizStreak = (p.quizStreak || 0) + 1;
      this.pushSfx('quiz_ok', p.id);
      returned = back && this.royaleAlive >= 2 && !this.endDelay && (!this.isDuo() || p.duoWait > 0);
      if (returned) {
        this._comeBack(p);
        feedback = `🎉 정답! 다시 싸우러 가요!${exp}`;
      } else {
        p.cheers = (p.cheers || 0) + 1;
        this._dropCheer(p);
        const left = CHEER.shard - p.cheers;
        feedback = `📦 정답! 경기장에 보급품이 떨어졌어요!${left > 0 ? ` ${left}개 더 맞히면 별 조각!` : left === 0 ? ' 별 조각도 받아요!' : ''}${exp}`;
      }
    } else {
      p.quizStreak = 0;
      this.pushSfx('quiz_no', p.id);
      feedback = `💡 아쉬워요! 정답은 "${q.choices[q.answer]}"예요.${exp}`;
    }
    if (p.duoWait > 0) feedback += ` ${Math.ceil(p.duoWait)}초 뒤 짝에게 돌아가요!`;
    else if (back && !returned) p.guessLeft = GUESS_SEC; // 부활하지 못했으면 이제 우승할 친구를 고른다
    this.cb.sendToPlayer(p.id, { type: 'personal_quiz_result', correct, choiceIdx, correctIndex: q.answer, feedback, streak: p.quizStreak });
  }

  // 퀴즈를 맞혀 경기장으로 돌아온다. 독구름 밖에서 상대와 가장 먼 자리에 선다
  _comeBack(p) {
    // 나보다 나중에 탈락한 학생들의 등수를 한 칸씩 민다. 그래야 남은 학생의 등수와 겹치지 않는다
    const mate = this._mateOf(p);
    if (!mate) {
      for (const a of this.players.values()) if (a !== p && a.eliminated && a.placement > 0 && a.placement < p.placement) a.placement += 1;
      this.royaleAlive += 1;
    }
    p.placement = 0;
    p.duoWait = 0;
    p.comeback = 0;
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    const gas = TILE_SIZE + this.stormInset;
    const edge = gas + Math.min(300, (Math.min(ww, wh) / 2 - gas) * 0.6); // 독구름에 바로 쫓기지 않게 안쪽에 선다
    const foes = [...this.players.values()].filter((a) => a !== p && !a.eliminated);
    let spot = null;
    let best = -1;
    for (let i = 0; i < 40; i++) {
      const x = edge + Math.random() * Math.max(1, ww - edge * 2);
      const y = edge + Math.random() * Math.max(1, wh - edge * 2);
      if (!this._isWalkable(x, y, 24)) continue;
      const near = Math.min(...foes.map((a) => Math.hypot(a.x - x, a.y - y)));
      if (near > best) { best = near; spot = { x, y }; }
    }
    if (mate) this._standBy(p, mate);
    else if (spot) { p.x = spot.x; p.y = spot.y; }
    p.eliminated = false;
    p.powerStars = Math.floor((p.powerStars || 0) * COMEBACK.stars);
    p.hp = p.maxHp;
    p.ammo = this._maxAmmo(p);
    p.quizCooldown = this._quizWait(p);
    p.shieldTimer = COMEBACK.shield;
    p.guardTimer = COMEBACK.guard; // 정답 창이 닫히고 자리를 살필 동안 다치지 않는다
    p.stormTick = COMEBACK.guard;
    p.outOfCombatTimer = 0;
    p.slowTimer = 0;
    p.revealTimer = 0;
    p.inBush = false;
    p.knockback = null;
    p.z = 0;
    p.moveVx = 0;
    p.moveVy = 0;
    this._resetPassive(p);
    this._rise(p);
    this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 84, c: '#facc15', rs: p.id });
    this.pushFloater(p.x, p.y - 30, `🔁 ${p.name} 부활!`, '#fef08a', true);
    if (!p.isBot) this.cb.sendToPlayer(p.id, { type: 'royale_back' });
  }

  // 응원 보급품. 세 명만 남으면 회복과 방패는 빼서 승부가 늘어지지 않게 한다
  _dropCheer(p) {
    const items = this.pickups.filter((k) => k.kind !== 'power_star' && k.kind !== 'star' && k.kind !== 'fever_star');
    if (items.length >= CHEER.max) this.pickups.splice(this.pickups.indexOf(items[0]), 1);
    const pad = TILE_SIZE * 2 + this.stormInset;
    const ww = this.worldWidth || WORLD_WIDTH;
    const wh = this.worldHeight || WORLD_HEIGHT;
    for (let i = 0; i < 30; i++) {
      const x = pad + Math.random() * Math.max(80, ww - pad * 2);
      const y = pad + Math.random() * Math.max(80, wh - pad * 2);
      if (!this._isWalkable(x, y, 22)) continue;
      this._spawnRoyaleSupplyItem(x, y, this.royaleAlive <= 3 ? (Math.random() < 0.5 ? 'power_fury' : 'speed_boots') : null);
      this.eventsQueue.push({ k: 'sw', x: Math.round(x), y: Math.round(y), r: 60, c: '#fde047' });
      this.pushFloater(x, y - 26, `📦 ${p.name}의 응원!`, '#fef08a');
      return;
    }
  }

  // ===== 역전 찬스 (보스전) =====
  _openChance(last) {
    this.chance = { last, wait: last ? QUIZ_CHANCE.fall : 0 };
    for (const p of this.players.values()) {
      p.quizCooldown = 0; // 중요한 순간에 누구나 바로 풀 수 있게 한다
      if (p.isBot && !p.studyBubble && Math.random() < BOT_QUIZ.join) p.ai.quizIn = Math.min(p.ai.quizIn, 1 + Math.random() * 3);
    }
    this.pushSfx('chance_open');
    this.showBanner(last ? '🚨 마지막 찬스! 한 명만 맞혀도 일어나요!' : '🚨 역전 찬스! 퀴즈를 맞히면 모두 풀려나요!', '#fb7185', 3.2);
  }

  _useChance(p) {
    if (this.chance.last) {
      // 다 같이 풀던 문제는 닫아서, 보스가 멈춘 동안 모두 바로 공격할 수 있게 한다
      for (const o of this.players.values()) {
        if (o === p || !o.studyBubble) continue;
        o.studyBubble = false;
        o.studyBubbleTimer = 0;
        o.activePersonalQuiz = null;
        o.quizCooldown = QUIZ_WAIT.first;
        this.cb.sendToPlayer(o.id, { type: 'personal_quiz_close', feedback: `🔥 ${p.name} 정답! 모두 다시 일어났어요!` });
      }
    }
    this.chance = null;
    this.chanceLeft = false;
    const b = this.boss;
    if (b && !b.dead) {
      b.stunTimer = Math.max(b.stunTimer, QUIZ_CHANCE.stun);
      b.charge = null;
      b.chargeChainLeft = 0;
      b.delayedPattern = null;
      this.pushFloater(b.x, b.y - 65, `💫 보스 멈춤! ${QUIZ_CHANCE.stun}초`, '#fde047', true);
      this.eventsQueue.push({ k: 'sw', x: Math.round(b.x), y: Math.round(b.y), r: 210, c: '#fde047' });
      this.applyDamage(b, Math.round(b.maxHp * QUIZ_CHANCE.hit), null, true, true);
    }
    // 막 풀려난 친구가 바로 다시 갇히지 않게 날아오던 공격도 사라진다
    this.telegraphs = [];
    this.projectiles = this.projectiles.filter((o) => o.team !== 'red');
    this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 260, c: '#fde047' });
    this.pushSfx('chance_win');
    this.showBanner(`🔥 역전! ${p.name} 정답! 모두 풀려났어요!`, '#fde047', QUIZ_CHANCE.stun);
  }

  _tickChance(dt) {
    if (!this.settings.quizEnabled || !this.boss || this.boss.dead) { this.chance = null; return; }
    const n = this.players.size;
    const down = this._getTrappedPlayers().length;
    const c = this.chance;
    if (c && c.last) {
      if (c.wait > 0) {
        c.wait -= dt;
        if (c.wait <= 0) for (const p of this.players.values()) this.openPersonalQuiz(p.id, p.isBot); // 쓰러지는 모습을 보인 뒤 모두에게 문제가 뜬다
      } else if (down < n) this.chance = null;
      else if (![...this.players.values()].some((p) => p.studyBubble)) { this.chance = null; this.chanceLeft = false; this._raidWipe(); }
    } else if (c) {
      if (down < Math.max(1, n * QUIZ_CHANCE.close)) this.chance = null;
    } else if (this.chanceLeft && down < n && down >= Math.max(2, Math.ceil(n * QUIZ_CHANCE.share))) this._openChance(false);
  }

  _tickBotQuiz(dt) {
    if (!this.settings.quizEnabled || !this.boss || this.boss.dead) return;
    for (const p of this.players.values()) {
      if (!p.isBot) continue;
      if (p.studyBubble) {
        p.ai.quizLeft -= dt;
        if (p.ai.quizLeft > 0) continue;
        const { quizId, quiz } = p.activePersonalQuiz;
        const right = Math.random() < BOT_QUIZ.right;
        p.ai.quizIn = between(BOT_QUIZ.gap);
        this.answerPersonalQuiz(p.id, quizId, right ? quiz.answer : -1);
        continue;
      }
      if (p.trapped && !p.ai.quizStuck) p.ai.quizIn = Math.min(p.ai.quizIn, between(BOT_QUIZ.stuck));
      p.ai.quizStuck = p.trapped;
      p.ai.quizIn -= dt;
      p.ai.quizLeft = between(BOT_QUIZ.solve);
      if (p.ai.quizIn <= 0) this.openPersonalQuiz(p.id, true);
    }
  }

  // 모두 갇혔을 때: 마지막 찬스가 남아 있으면 한 번 더 기회를 준다
  _raidDown() {
    if (this.chanceLeft && this.settings.quizEnabled && !this.boss.dead) this._openChance(true);
    else this._raidWipe();
  }

  _raidWipe() {
    this._queueEnd(1.3, () => {
      if (this._getAlivePlayers().length > 0) return; // 그 사이 풀려났으면 계속한다
      this._endMatch(
        this.clearedStages > 0,
        this.clearedStages > 0
          ? `👏 모두 구름 거품에 갇혔지만 ${this.bossStage}단계 [${this.boss.spec.name}]까지 멋지게 도전했어요!`
          : '💧 모두 구름 거품에 갇혔어요! 보스의 패턴을 피하고 친구를 구출하며 다시 도전해 봐요!'
      );
    });
  }

  // ===== B. 보스 대필살기 / 스테이지 보너스 「전원 동시 학급 협동 퀴즈」 =====
  startGlobalQuiz(kind) {
    const q = this.quizStore.pickRandom(this.settings.quizSubject);
    const total = Math.max(1, this.players.size);
    const rate = kind === 'ultimate' ? this.settings.coopPassRate : Math.min(60, this.settings.coopPassRate);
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

    // 테스트 봇은 2~9초 사이에 75% 정답률로 자연스럽게 응답
    for (const p of this.players.values()) {
      if (p.isBot) {
        this.globalQuiz.botSchedule.push({
          id: p.id,
          delay: 1.8 + Math.random() * 6.8,
          correct: Math.random() < BOT_QUIZ.right
        });
      }
    }

    this.globalQuiz.start = {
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
    };
    this.cb.broadcast(this.globalQuiz.start);
  }

  answerGlobalQuiz(clientId, choiceIdx) {
    if (this.state !== 'global_quiz' || !this.globalQuiz || this.globalQuiz.resolved) return;
    const gq = this.globalQuiz;
    const p = this.players.get(clientId);
    if (!p) return;
    const voterKey = p.key || clientId;
    if (gq.answers.has(voterKey)) return;

    const correct = choiceIdx === gq.quiz.answer;
    gq.answers.set(voterKey, { choiceIdx, correct, pid: clientId });
    this._recordQuizAttempt(p, gq.quiz, correct);
    if (correct) {
      p.stats.quizzesSolved += 1;
      p.quizStreak = (p.quizStreak || 0) + 1;
    } else {
      p.quizStreak = 0;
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
        for (const [voterKey, ans] of gq.answers.entries()) {
          if (!ans.correct) continue;
          let p = this.players.get(ans.pid);
          if (!p) {
            for (const cand of this.players.values()) if ((cand.key || cand.id) === voterKey) { p = cand; break; }
          }
          if (p) {
            p.superCharge = 100;
            if (!p.trapped) this.applyHeal(p, Math.round(p.maxHp * 0.18));
          }
        }
        if (this.state === 'playing' && !(this.boss && this.boss.dead)) {
          this.showBanner(`💥 ${gq.correctCount}/${gq.total}명 정답! 필살기를 막았어요!`, '#10b981', 1.8);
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
    this.stageVote.start = {
      type: 'stage_vote_start',
      clearedStage: this.bossStage,
      nextStage: this.bossStage + 1,
      nextBossName: `${nextSpec.emoji} ${nextSpec.name}`,
      nextBossSub: nextSpec.subtitle,
      timeLeft: 10
    };
    this.cb.broadcast(this.stageVote.start);
  }

  castUpgradeVote(clientId, upgradeId) {
    if (this.state !== 'stage_clear' || !this.stageVote) return;
    if (!['power', 'vitality', 'time_super'].includes(upgradeId)) return;
    const p = this.players.get(clientId);
    if (!p) return;
    this.stageVote.votes.set(p.key || clientId, upgradeId);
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
      this.teamPowerBonus += UPGRADE.power;
      for (const p of this.players.values()) p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.45));
    } else if (winner === 'vitality') {
      this.vitPicks += 1;
      for (const p of this.players.values()) {
        p.maxHp = Math.round(p.maxHp * (1 + UPGRADE.vitality));
        p.hp = p.maxHp;
      }
    } else {
      this.superPicks += 1;
      for (const p of this.players.values()) {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.5));
        p.superCharge = 100;
      }
    }

    const labels = {
      power: '⚔️ 우리 팀 공격력 +35% 선택!',
      vitality: '❤️ 팀 전원 최대체력 +18% & 완치 & 자동회복 강화!',
      time_super: '🌟 궁극기 피해 +50% · 충전 +15% & 전원 궁극기 100%!'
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

    // 🎬 보스 격파 연출: 터지는 때와 크게 터지는 때는 js/boss_finale.js를 따른다
    if (this.bossDefeatTimer > 0) {
      this.bossDefeatTimer -= dt;
      const t = BossFinale.TOTAL - this.bossDefeatTimer;
      const at = { x: Math.round(this.boss.x), y: Math.round(this.boss.y), st: this.boss.spec.patternStyle };
      if (this.bossDefeatStep < BossFinale.BOOMS.length && t >= BossFinale.BOOMS[this.bossDefeatStep]) {
        this.pushSfx(`boss_defeat_${this.bossDefeatStep++}`);
        this.eventsQueue.push({ k: 'shards', ...at, n: 6 });
      } else if (this.bossDefeatStep === BossFinale.BOOMS.length && t >= BossFinale.GATHER) {
        this.bossDefeatStep++;
        this.pushSfx('boss_defeat_gather');
      }
      if (t >= BossFinale.KO_AT && !this.bossDefeatClimaxDone) {
        this.bossDefeatClimaxDone = true;
        this.koBannerActive = true;
        this.pushSfx('boss_defeat_finale');
        this.eventsQueue.push({ k: 'ko', ...at });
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
      if (sec <= ROYALE_COUNTDOWN_SEC && sec < this.lastStartBeep) {
        this.lastStartBeep = sec;
        this.pushSfx('start_count');
      }
      this.startCountdown = Math.max(0, this.startCountdown - dt);
      if (this.startCountdown <= 0) {
        this.pushSfx('match_start');
        if (this.settings.gameMode === 'team_star') {
          this.showBanner(`⭐ 별 ${this.teamGoal}개를 모아 ${TEAM_STAR_HOLD_SEC}초 지키면 승리!`, '#facc15', 3.4);
        } else if (this.isZoneMode()) {
          this.showBanner(this.captureZones.length > 1 ? '🚩 위아래 거점을 100% 채우면 승리!' : '🚩 가운데 거점을 100% 채우면 승리!', '#facc15', 3.4);
        } else if (this.settings.gameMode === 'team_kill') {
          this.showBanner(`💥 쓰러뜨리면 1점! ${this.teamGoal}점이면 막판 시작!`, '#facc15', 3.4);
        } else {
          this.showBanner(`🏆 ${ROYALE_TRUCE_SEC}초 동안 공격 금지! 상자를 깨요!`, '#facc15', 3.4);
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
      if (this.banner.timer <= 0) {
        const next = this.banner.next;
        this.banner = next && this.time - next.at < BANNER_WAIT ? next : null;
      }
    }
    if (this.blitzNews) {
      // 다른 알림이 떠 있으면 끝난 뒤에 알린다. 난사가 거의 끝났으면 알리지 않는다
      const p = this.players.get(this.blitzNews);
      if (!p || !(p.blitzTimer > 1)) this.blitzNews = null;
      else if (!this.banner) {
        this.showBanner(`💫 ${p.name}, 별빛 난사!`, p.team ? TEAM_COLORS[p.team] : '#fde047', 1.6, { who: p.id });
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
        if (this.royaleTruce <= 0) this.showBanner('⚔️ 전투 시작! 이제 공격할 수 있어요!', '#fb7185', 2.2);
      }
      if (this.royaleGasDelay > 0) {
        this.royaleGasDelay = Math.max(0, this.royaleGasDelay - dt);
        if (this.royaleGasDelay <= 10.0 && this.royaleGasDelay > 0 && !this.royaleGasWarned) {
          this.royaleGasWarned = true;
          this.showBanner('⚠️ 10초 뒤 독구름이 다가와요!', '#c084fc', 2.6);
        }
        if (this.royaleGasDelay <= 0 && !this.royaleGasAnnounced) {
          this.royaleGasAnnounced = true;
          this.pushSfx('gas_warn');
          this.showBanner('☠️ 독구름이 와요! 가운데로 가요!', '#a855f7', 2.8, { dodge: true });
        }
      } else {
        const maxInset = Math.min(this.worldWidth || WORLD_WIDTH, this.worldHeight || WORLD_HEIGHT) / 2 - TILE_SIZE + 6; // 안전한 자리가 남지 않게 끝까지 닫힌다
        this.gasRush = this.royaleAlive <= GAS_RUSH.people ? this.gasRush + dt : 0;
        const shrinkRate = GAS_SPEED * (0.9 + (tempo.moveMult || 0.85) * 0.12) * Math.min(GAS_RUSH.max, 1 + this.gasRush / GAS_RUSH.sec);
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
      this._updateIgloos(dt);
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

    if (!(this.chance && this.chance.last)) this.timeLeft = Math.max(0, this.timeLeft - dt); // 마지막 찬스 동안은 시계도 멈춘다
    if (this.timeLeft <= 0) {
      this._endMatch(
        this.clearedStages > 0,
        this.clearedStages > 0
          ? `⏰ 시간 종료! 총 ${this.startStage - 1 + this.clearedStages}단계 클리어 · ${this.bossStage}단계 [${this.boss.spec.name}]까지 도전!`
          : '⏰ 제한 시간이 끝났어요! 보스 패턴을 피하고 협동 퀴즈로 기절시켜 보세요!'
      );
      return;
    }

    this._updateBoss(dt);
    if (this.state !== 'playing') return;
    this._tickChance(dt);
    this._tickBotQuiz(dt);
    this._updateVents(dt);

    for (const p of this.players.values()) {
      this._updatePlayer(p, dt);
    }

    this._updateProjectiles(dt);
    this._updateLobbed(dt);
    this._updateRobots(dt);
    this._updateIgloos(dt);
    this._updateZones(dt);
    this._updateTelegraphs(dt);
    this._updateFloorAttack(dt);
    this._updateBossMove(dt);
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

    // 1. 보스 대필살기: 전원 동시 학급 협동 퀴즈 발동! (연속 프레임 2중 발동 방지 6초 간격)
    if (this.globalQuizCd > 0) this.globalQuizCd = Math.max(0, this.globalQuizCd - dt);
    const ratio = b.hp / b.maxHp;
    if (this.globalQuizCd <= 0 && b.shieldThresholds.length > 0 && ratio <= b.shieldThresholds[0]) {
      b.shieldThresholds.shift();
      this.globalQuizCd = 6.0;
      this.floorAtk = null; // 필살기 전에 남은 박자를 지운다
      this.bossMove = null;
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
      this.showBanner(`⚡ ${spec.name}의 공격이 달라져요!`, spec.strokeColor, 1.8);
    } else if (b.phase === 2 && ratio <= 0.25) {
      b.phase = 3;
      this.pushSfx(`bs_${spec.patternStyle}_phase`);
      this.eventsQueue.push({ k: 'sw', x: Math.round(b.x), y: Math.round(b.y), r: 180, c: '#fb7185' });
      this.showBanner(`🔥 ${spec.name} 격노! 조심해요!`, '#fb7185', 1.8);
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

    this._tickBossOrbs(b, dt, alive, diff, tempo);

    if (b.stunTimer > 0) {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
    } else if (b.charge) {
      this._updateBossCharge(b, dt, alive);
    } else if (alive.length > 0 && !this.floorAtk && !(this.bossMove && (this.bossMove.t < this.bossMove.warn || (this.bossMove.style === 'giant' && BossMoves.busy(this.bossMove))))) {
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

      // 특별 공격이 끝날 때까지는 다음 차례로 넘어가지 않는다. 그동안 겹치는 공격은 _mixWithMove가 낸다
      if (!BossMoves.busy(this.bossMove)) b.attackTimer -= dt * FloorAttacks.rushOf(b.spec.patternStyle, this.players.size) / this.ladder.rest;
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
      if (m.knockback) { this._stepKnock(m, dt); continue; }
      let nearest = null;
      let minD = Infinity;
      for (const a of alive) {
        const d = Math.hypot(a.x - m.x, a.y - m.y);
        if (d < minD) { minD = d; nearest = a; }
      }
      if (nearest) {
        const ang = Math.atan2(nearest.y - m.y, nearest.x - m.x);
        if (m.soakTimer > 0) m.soakTimer -= dt;
        const step = m.speed * (m.soakTimer > 0 ? m.soak : 1) * dt;
        m.x += Math.cos(ang) * step;
        m.y += Math.sin(ang) * step;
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
          if (!rescuer || this._card(ally, 'rescuer') > this._card(rescuer, 'rescuer')) rescuer = ally;
        }
      }
      if (rescuer) {
        trapped.rescueProgress += dt * (1 + this._card(rescuer, 'rescuer'));
        if (trapped.rescueProgress >= (trapped.rescueNeed || RESCUE.sec)) {
          trapped.trapped = false;
          trapped.rescueProgress = 0;
          trapped.hp = Math.round(trapped.maxHp * 0.65);
          // 구출 하이파이브 버프: 구출자와 구조된 친구 모두 1.8초 가속 + 0.5초 보호막
          trapped.shieldTimer = Math.max(trapped.shieldTimer || 0, RESCUE_SHIELD);
          trapped.speedBuffTimer = Math.max(trapped.speedBuffTimer || 0, 1.8);
          rescuer.shieldTimer = Math.max(rescuer.shieldTimer || 0, RESCUE_SHIELD);
          rescuer.speedBuffTimer = Math.max(rescuer.speedBuffTimer || 0, 1.8);
          this._rise(trapped);
          rescuer.stats.rescues += 1;
          this._gainSuper(rescuer, 30, true);
          if (this._has(rescuer, 'hunter')) rescuer.ammo = this._maxAmmo(rescuer);
          this.pushSfx('rescue');
          this.eventsQueue.push({ k: 'sw', x: Math.round(trapped.x), y: Math.round(trapped.y), r: 105, c: '#38bdf8' });
          this.pushFloater(trapped.x, trapped.y - 28, `🙌 ${rescuer.name} 하이파이브 구출!`, '#38bdf8', false, [trapped.id, rescuer.id]);
        }
      } else {
        trapped.rescueProgress = Math.max(0, trapped.rescueProgress - dt * 0.4);
      }
    }
  }

  // 보스마다 길이 다른 돌진 (js/boss_charge.js). again: 이어지는 두 번째 돌진
  _startBossCharge(b, target, spawnHazard, chainLeft = 0, again = false) {
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    b.charge = BossCharge.begin(b, target, {
      w: this.worldWidth || WORLD_WIDTH, h: this.worldHeight || WORLD_HEIGHT, tile: TILE_SIZE,
      wallAt: (c, r) => this._getTile(c, r) === TILE.WALL
    }, {
      again, spawnHazard, damage: b.spec.heavyDamage * diff.bossDmgMult,
      windup: tempo.chargeWindup * (b.phase >= 2 ? (b.spec.phase2TempoMult || 0.9) : 1.0)
    });
    const slow = this.ladder.charge || this.ladder.warn || 1;
    b.charge.timer = b.charge.maxTimer = Math.max(MIN_WARN, b.charge.maxTimer * slow);
    b.chargeChainLeft = chainLeft;
    b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, b.charge.maxTimer);
    b.castAnimTimer = 0;
    this.pushSfx(`charge_warn_${b.spec.patternStyle}`);
    this.showBanner(BossCharge.banner(b.charge), '#facc15', 1.8, { dodge: true });
  }

  // 다음에 쓸 공격. 처음에는 정해진 차례로 쓰고, 체력이 절반 아래면 차례를 섞는다.
  // 한 바퀴에 모든 공격을 한 번씩 쓰고 같은 공격이 이어지지 않으므로 공격별 횟수는 그대로다.
  _nextBossPattern(b) {
    const order = b.spec.patternStyle === 'giant' ? [0, 1, 6, 2, 5, 3, 4] : [0, 1, 6, 2, 3]; // 6: 보스마다 하나씩 있는 특별 공격
    if (b.phase < 2) {
      b.lastPattern = order[b.patternIndex % order.length];
      return b.lastPattern;
    }
    if (!b.patternBag || !b.patternBag.length) {
      const bag = [...order];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag[0] === b.lastPattern) bag.push(bag.shift());
      b.patternBag = bag;
    }
    b.lastPattern = b.patternBag.shift();
    return b.lastPattern;
  }

  // 학생들 자리에 동그라미를 떨어뜨린다. per16: 16명일 때의 수
  _dropOnPlayers(per16, alive, sec, damage) {
    const { patternStyle: style, attackColor } = this.boss.spec;
    const n = Math.max(1, Math.round(per16 * this.players.size / 16));
    const shuffled = [...alive].sort(() => Math.random() - 0.5);
    for (let i = 0; i < n && shuffled.length; i++) {
      const pick = shuffled[i % shuffled.length];
      this.telegraphs.push({
        x: Math.max(90, Math.min(WORLD_WIDTH - 90, pick.x + (Math.random() - 0.5) * 65)),
        y: Math.max(90, Math.min(WORLD_HEIGHT - 90, pick.y + (Math.random() - 0.5) * 65)),
        radius: 70, elapsed: 0, duration: sec, damage, color: attackColor, style,
        icon: style === 'lava' ? '☄️' : (style === 'frost' ? '❄️' : '⚡'), isLightning: style === 'storm' || style === 'dragon' || style === 'giant'
      });
    }
  }

  // 탄환이 오래 끊기지 않게 한다: 마지막 탄환이 나간 뒤 ladder.orbs초가 지나면 다른 공격을 하는 중에도 더 쏜다.
  // 사방으로 퍼지는 고리와, 아무나 한 명을 겨눈 부채꼴을 번갈아 쓴다. 달려드는 동안에는 쏘지 않는다
  _tickBossOrbs(b, dt, alive, diff, tempo) {
    const every = this.ladder.orbs;
    if (!every || b.stunTimer > 0 || !alive.length || (b.charge && b.charge.phase === 'dash') || this.bossMove || this.floorAtk) return; // 특별 공격과 바닥 공격을 피하는 동안에는 더 쏘지 않는다
    b.orbWait = (b.orbWait ?? every + 1) - dt;
    if (b.orbWait > 0) return;
    const { patternStyle: style, baseDamage, attackColor, attackGlow } = b.spec;
    b.orbTurn = (b.orbTurn || 0) + 1;
    const ring = b.orbTurn % 2 === 1;
    const n = ring ? 10 + b.phase * 2 : (b.phase >= 2 ? 5 : 3);
    const target = alive[Math.floor(Math.random() * alive.length)];
    const aim = ring ? (b.spiralAngle += 0.36) : Math.atan2(target.y - b.y, target.x - b.x);
    for (let i = 0; i < n; i++) {
      const ang = ring ? aim + Math.PI * 2 * i / n : aim + (i - (n - 1) / 2) * 0.21;
      this._spawnProjectile({
        owner: null, team: 'red', x: b.x + Math.cos(ang) * (b.radius - 6), y: b.y + Math.sin(ang) * (b.radius - 6),
        angle: ang, speed: ((ring ? 255 : 300) + b.phase * 24) * tempo.bulletMult * FloorAttacks.PACE.orb, range: 650, radius: 12, damage: Math.round(baseDamage * diff.bossDmgMult),
        slowHit: style === 'frost' ? 2.0 : 0, color: attackColor, glow: attackGlow, shape: `boss_${style}`, easing: 'in'
      });
    }
    this.pushSfx(`bs_${style}_barrage`);
  }

  // 특별 공격과 겹쳐 나오는 공격 (값은 js/boss_moves.js의 mix): 떨어지는 동그라미나 탄환 고리
  _mixWithMove(b, mv, diff) {
    const mix = BossMoves.KINDS[mv.style].mix;
    if (!mix || mv.t < (mv.mixAt ?? mv.warn + mix.at) || mv.t > mv.warn + mix.until) return;
    mv.mixAt = mv.t + mix.every;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const { baseDamage, heavyDamage, attackColor, attackGlow } = b.spec;
    if (mix.drops) {
      const sec = Math.max(MIN_WARN, tempo.telegraphTime * FloorAttacks.PACE.drop * (this.ladder.warn || 1));
      this._dropOnPlayers(mix.drops, this._getAlivePlayers(), sec, Math.round(heavyDamage * diff.bossDmgMult));
    }
    b.spiralAngle += 0.4;
    for (let i = 0; i < (mix.ring || 0); i++) {
      const ang = b.spiralAngle + Math.PI * 2 * i / mix.ring;
      this._spawnProjectile({
        owner: null, team: 'red', x: b.x + Math.cos(ang) * (b.radius - 6), y: b.y + Math.sin(ang) * (b.radius - 6),
        angle: ang, speed: (255 + b.phase * 24) * tempo.bulletMult * FloorAttacks.PACE.orb, range: 650, radius: 12, damage: Math.round(baseDamage * diff.bossDmgMult),
        color: attackColor, glow: attackGlow, shape: `boss_${mv.style}`, easing: 'in'
      });
    }
    if (mix.ring) this.pushSfx(`bs_${mv.style}_barrage`);
  }

  _executeBossPattern(b, target, alive) {
    const spec = b.spec;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const style = spec.patternStyle;
    const dmgOrb = Math.round(spec.baseDamage * diff.bossDmgMult);
    const dmgHeavy = Math.round(spec.heavyDamage * diff.bossDmgMult);
    const bSpd = tempo.bulletMult * FloorAttacks.PACE.orb;
    const phaseTempo = (b.phase >= 2 ? (spec.phase2TempoMult || 0.88) : 1.0) * (b.phase >= 3 ? 0.90 : 1.0);
    const slow = this.ladder.warn || 1; // 단계별 예고 시간 배율
    const dropTime = Math.max(MIN_WARN, tempo.telegraphTime * phaseTempo * FloorAttacks.PACE.drop * slow); // 떨어지는 동그라미의 예고 시간
    const nPlayers = this.players.size;
    // 거신은 일곱 가지를 쓴다: 망치 충격파, 천둥 호령, 천둥 탄막(6), 대도약, 교차 번개(5), 벼락과 부하, 회전 번개(4)
    const pat = this._nextBossPattern(b);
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

    // 겹치기: 탄환 고리와 바닥 공격에 동그라미를 함께 떨어뜨린다
    if (this.ladder.overlap && (pat === 0 || pat === 1)) {
      const fewer = !this.settings.quizEnabled && this.bossStage > 1 ? 1 : 0; // 퀴즈를 끄고 하면 하나 적게 떨어뜨린다
      this._dropOnPlayers(this.ladder.overlap - fewer, alive, dropTime, dmgHeavy);
    }

    if (pat === 6) {
      this.bossMove = BossMoves.begin(b, this._moveField());
      this.pushSfx(`boss_warn_${style}`);
      this.showBanner(BossMoves.banner(this.bossMove), spec.strokeColor, 2, { dodge: true });
      if (BossMoves.KINDS[style].lines) this.eventsQueue.push({ k: 'boss_say', st: style, nm: spec.name });
      b.attackTimer = 1.1 * tempo.bossAttackMult * phaseTempo * FloorAttacks.PACE.rest;
    } else if (pat === 0) {
      b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.96);
      this.pushSfx(`bs_${style}_barrage`);
      const count = { slime: 10, storm: 12, lava: b.phase >= 2 ? 16 : 12, frost: 12 }[style] || 16;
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
            fireRing(count, nextOff, 32);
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
            radius: 74, elapsed: 0, duration: dropTime,
            damage: dmgHeavy, color: spec.attackColor, style: 'dragon',
            icon: '⚡', isLightning: true, leaveHazard: b.phase >= 2
          });
        }
      } else if (style === 'giant') { // 망치 충격파: 학생이 많을수록 여러 갈래로 뻗는다
        const lines = Math.min(4, (b.phase >= 2 ? 2 : 1) + Math.floor(nPlayers / 10));
        const shuffled = [target, ...alive.filter((a) => a !== target).sort(() => Math.random() - 0.5)];
        for (let i = 0; i < Math.min(lines, shuffled.length); i++) {
          const aimAt = Math.atan2(shuffled[i].y - b.y, shuffled[i].x - b.x);
          for (const q of FloorAttacks.quakeLine(b, aimAt, WORLD_WIDTH, WORLD_HEIGHT)) {
            this.telegraphs.push({
              x: q.x, y: q.y, radius: q.radius, elapsed: 0, duration: dropTime + q.delay,
              damage: dmgHeavy, color: spec.attackColor, style: 'giant', icon: '🔨'
            });
          }
        }
      }
      b.attackTimer = (2.3 - b.phase * 0.14) * tempo.bossAttackMult * phaseTempo * FloorAttacks.PACE.rest;
    } else if (pat === 1 || pat >= 4) {
      // 보스마다 모양이 다른 바닥 공격 (js/floor_attacks.js). 하는 동안 보스는 제자리에 선다
      this.pushSfx(`boss_warn_${style}`);
      const windup = Math.max(0.95, tempo.beamWindup * (b.phase >= 2 ? phaseTempo : 1.0));
      const beamField = pat === 5 ? {
        w: this.worldWidth || WORLD_WIDTH, h: this.worldHeight || WORLD_HEIGHT, tile: TILE_SIZE,
        crowd: FloorAttacks.crowdOf(this.players.size), near: alive,
        free: this._floorFreeCache,
        walkable: (x, y) => this._isWalkable(x, y, 16)
      } : null;
      this.floorAtk = FloorAttacks.begin(b, windup, dmgHeavy, pat === 4 ? 'spin' : pat === 5 ? 'beams' : '', beamField);
      if (beamField && beamField.free) this._floorFreeCache = beamField.free;
      this.floorAtk.duration = Math.max(MIN_WARN, this.floorAtk.duration * slow); // 아무리 빨라도 옆 칸으로 걸어갈 시간은 남긴다
      if (this.floorAtk.next) this.floorAtk.next = Math.max(MIN_WARN, this.floorAtk.next * slow);
      this.showBanner(FloorAttacks.banner(this.floorAtk), spec.strokeColor, 1.8, { dodge: true });
      b.attackTimer = Math.max(0.6, ((2.6 - b.phase * 0.12) * tempo.bossAttackMult * phaseTempo - windup) * FloorAttacks.PACE.rest);
    } else if (pat === 2) {
      const chainLeft = (b.phase >= 2 && (style === 'frost' || style === 'dragon')) ? 1 : 0;
      const leaveHaz = style !== 'storm';
      this._startBossCharge(b, target, leaveHaz, chainLeft);
    } else {
      b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.96);
      this.pushSfx(`bs_${style}_barrage`);
      const aim = Math.atan2(target.y - b.y, target.x - b.x);
      const half = style === 'dragon' || style === 'giant' || b.phase >= 3 || (style === 'frost' && b.phase >= 2) ? 2 : 1; // 부채꼴 다섯 발 또는 세 발
      for (let k = -half; k <= half; k++) {
        this._spawnProjectile({
          owner: null, team: 'red', x: b.x, y: b.y,
          angle: aim + k * 0.21, speed: (300 + b.phase * 24) * bSpd, range: 650, radius: 12,
          damage: dmgOrb, slowHit: style === 'frost' ? 2.0 : 0,
          color: spec.attackColor, glow: spec.attackGlow, shape: `boss_${style}`, easing: 'in'
        });
      }
      const extra = Math.max(1, Math.min(10, (style === 'dragon' ? 3 : 2) + Math.floor(nPlayers / 4)) + this.ladder.more);
      const shuffled = [...alive].sort(() => Math.random() - 0.5);
      for (let i = 0; i < extra; i++) {
        const pick = shuffled[i % shuffled.length];
        this.telegraphs.push({
          x: Math.max(90, Math.min(WORLD_WIDTH - 90, pick.x + (Math.random() - 0.5) * 65)),
          y: Math.max(90, Math.min(WORLD_HEIGHT - 90, pick.y + (Math.random() - 0.5) * 65)),
          radius: style === 'dragon' ? 74 : 70, elapsed: 0, duration: dropTime,
          damage: dmgHeavy, color: spec.attackColor, style,
          icon: style === 'lava' ? '☄️' : (style === 'frost' ? '❄️' : '⚡'),
          isLightning: style === 'storm' || style === 'dragon' || style === 'giant',
          leaveHazard: style === 'lava' || style === 'frost' || style === 'dragon' || (style === 'giant' && b.phase >= 2)
        });
      }
      if (this.minions.length < this._getMinionCap()) {
        this.spawnBossMinion(Math.min(3, 1 + Math.floor(nPlayers / 8)));
      }
      b.attackTimer = (2.5 - b.phase * 0.12) * tempo.bossAttackMult * phaseTempo * FloorAttacks.PACE.rest;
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
        BossCharge.startDash(ch);
        b.windupAnimTimer = 0;
        b.castAnimTimer = ch.maxTimer + 0.32;
        this.pushSfx(`bs_${style}_charge`);
      }
    } else if (ch.phase === 'dash') {
      const now = BossCharge.move(ch);
      b.x = now.x;
      b.y = now.y;
      this._breakCratesInRadius(b.x, b.y, b.radius + 14);
      if (now.landed) { // 통통 점프의 착지
        this.pushSfx(`bs_${style}_slam`);
        this.eventsQueue.push({ k: 'scorch', x: Math.round(b.x), y: Math.round(b.y), r: Math.round(BossCharge.KINDS[ch.kind].half * 0.72) });
      }
      for (const a of alive) {
        if (ch.hitIds.has(a.id)) continue;
        if (BossCharge.touches(ch, a, b.radius, now.landed)) {
          ch.hitIds.add(a.id);
          this.applyDamage(a, ch.damage, null);
          const ang = Math.atan2(a.y - b.y, a.x - b.x);
          const safe = this._findSafeLanding(a.x, a.y, a.x + Math.cos(ang) * 76, a.y + Math.sin(ang) * 76, a.radius);
          a.knockback = { sx: a.x, sy: a.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.3, ah: 55 };
        }
      }
      for (const rb of this.robots) {
        if (ch.hitIds.has(rb.id) || !BossCharge.touches(ch, rb, b.radius, now.landed)) continue;
        ch.hitIds.add(rb.id);
        this._hurtRobot(rb, ch.damage, null);
      }
      if (ch.timer <= 0) {
        ch.phase = 'recover';
        ch.timer = b.chargeChainLeft > 0 ? 0.38 : 0.52;
        if (!BossCharge.KINDS[ch.kind].hops) {
          this.pushSfx(`bs_${style}_slam`);
          this.eventsQueue.push({ k: 'scorch', x: Math.round(b.x), y: Math.round(b.y), r: 48, sl: 120 });
        }
        if (ch.spawnHazard) this.spawnHazardZone(b.x, b.y, style === 'dragon' ? 98 : 92, 6.4);
        // 3단계 2페이즈+: 착지 화염 방사탄 6발 / 5단계: 착지 별빛 방사탄 8발! / 6단계: 착지 번개 방사탄 8발!
        const burstN = style === 'dragon' || style === 'giant' ? 8 : (style === 'lava' && b.phase >= 2 ? 6 : 0);
        if (burstN > 0) {
          const dmgOrb = Math.round(b.spec.baseDamage * diff.bossDmgMult);
          for (let i = 0; i < burstN; i++) {
            const ang = (Math.PI * 2 * i) / burstN + b.spiralAngle;
            this._spawnProjectile({
              owner: null, team: 'red',
              x: b.x + Math.cos(ang) * (b.radius - 4),
              y: b.y + Math.sin(ang) * (b.radius - 4),
              angle: ang, speed: (275 + b.phase * 22) * tempo.bulletMult * FloorAttacks.PACE.orb, range: 560, radius: 12,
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
        this._startBossCharge(b, nextTarget, ch.spawnHazard, b.chargeChainLeft, true);
      } else {
        b.charge = null;
        b.attackTimer = 1.6 * tempo.bossAttackMult * phaseTempo * FloorAttacks.PACE.rest;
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
    this.showBanner('💥 대폭발! 친구를 구해요!', '#ef4444', 1.8);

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
      icon: style === 'frost' ? '❄️' : (style === 'lava' ? '🔥' : (style === 'slime' ? '💧' : (style === 'dragon' ? '🐉' : '⚡'))),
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
    if (p.lastBlastCd > 0) p.lastBlastCd = Math.max(0, p.lastBlastCd - dt);
    if (p.critFltCd > 0) p.critFltCd = Math.max(0, p.critFltCd - dt);
    if (p.comebackTimer > 0) p.comebackTimer -= dt;
    if (p.tumblerCd > 0) p.tumblerCd -= dt;
    if (p.guardTimer > 0) p.guardTimer -= dt;
    this._tickPassive(p, dt);

    // 2인 쇼다운: 짝이 버티는 동안 돌아올 시간을 센다. 문제를 풀고 있거나 연결이 끊겼으면 끝날 때까지 기다린다
    if (p.duoWait > 0) {
      p.duoWait = Math.max(0.01, p.duoWait - dt);
      if (p.duoWait <= 0.01 && !p.studyBubble && !p.away && !this.endDelay) {
        this._comeBack(p);
        return;
      }
    }

    // 개인 퀴즈 공부 보호막 타임아웃 체크
    if (p.studyBubble) {
      p.studyBubbleTimer -= dt;
      if (p.studyBubbleTimer <= 0) {
        this.answerPersonalQuiz(p.id, p.activePersonalQuiz ? p.activePersonalQuiz.quizId : null, -1);
      }
      return;
    }

    if (p.trapped && p.knockback) this._stepKnock(p, dt); // 빨판에 끌려오는 갇힌 친구
    if (p.eliminated && p.guessLeft > 0) p.guessLeft -= dt;
    if (p.comeback > 0) {
      p.comeback -= dt;
      if (p.comeback <= 0) {
        p.comeback = 0;
        p.quizCooldown = 0;
        p.comebackQuiz = true;
        this.openPersonalQuiz(p.id, p.isBot);
        if (!p.studyBubble) { p.comebackQuiz = false; p.guessLeft = this.isDuo() ? 0 : GUESS_SEC; } // 그 사이 승부가 났다
      }
    }
    if (p.trapped || p.eliminated) return;

    if (p.blitzTimer > 0) {
      p.blitzTimer = Math.max(0, p.blitzTimer - dt);
      p.ammo = this._maxAmmo(p);
      if (p.isBot) p.ai.fireWait = 0;
    }
    const maxAmmo = this._maxAmmo(p);
    if (p.ammo < maxAmmo) {
      const furyReload = (p.furyBuffTimer > 0 ? 1.35 : 1.0) * (1 + this._card(p, 'reload'))
        * (this._has(p, 'garage') && this.robots.some((rb) => rb.owner === p && !rb.dead && !rb.broken && Math.hypot(rb.x - p.x, rb.y - p.y) <= Passives.RULE.garageRange) ? Passives.RULE.garage : 1);
      p.ammo = Math.min(maxAmmo, p.ammo + (dt * furyReload) / (p.char.reloadTime * tempo.reloadMult));
    }
    if (p.ammo >= maxAmmo) p.lastReady = true;
    this._tickOrbit(p);

    const isBR = this.isPvp();
    p.outOfCombatTimer += dt;
    if (p.outOfCombatTimer >= (this._card(p, 'regen') || (isBR ? HEAL_DELAY : HEAL_DELAY_RAID)) && p.hp < p.maxHp) {
      const raidRegenBoost = isBR ? 1 : (1 + (this.vitPicks || 0) * UPGRADE.vitRegen);
      const synRegen = 1 + this._synergy(p).regenBonus;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (isBR ? HEAL_RATE : HEAL_RATE_RAID * (this.settings.quizEnabled ? 1 : NO_QUIZ_HEAL)) * raidRegenBoost * synRegen * dt);
      p.wasRegening = true;
    } else {
      p.wasRegening = false;
    }

    if (p.beam) this._updateBeam(p, dt);

    if (p.hook) this._updateHook(p, dt);

    if (p.lunaCast) this._updateLunaCast(p, dt);

    if (p.knockback) { p.backstep = null; this._stepKnock(p, dt); return; }

    if (this.stormInset > 14) {
      const ww = this.worldWidth || WORLD_WIDTH;
      const wh = this.worldHeight || WORLD_HEIGHT;
      const inStorm = p.x < TILE_SIZE + this.stormInset || p.x > ww - TILE_SIZE - this.stormInset
        || p.y < TILE_SIZE + this.stormInset || p.y > wh - TILE_SIZE - this.stormInset;
      if (inStorm) {
        p.stormTick -= dt;
        if (p.stormTick <= 0) {
          p.stormTick = 0.85;
          // 독구름 피해는 이글루·보호막을 무시해 독구름 속 장기 버티기 악용을 막는다
          this.applyDamage(p, isBR ? 420 : 240, null, false, true);
        }
      }
    }

    if (p.pendingShots.length > 0) {
      for (const s of p.pendingShots) s.delay -= dt;
      const ready = p.pendingShots.filter((s) => s.delay <= 0);
      p.pendingShots = p.pendingShots.filter((s) => s.delay > 0);
      for (const s of ready) s.fn();
    }

    if (p.backstep) {
      if (Supers.backstepMove(p, p.backstep, dt)) { p.backstep = null; this._resolveTileCollision(p); }
      return;
    }

    if (p.leap) {
      const lp = p.leap;
      let steerX = p.input.mx;
      let steerY = p.input.my;
      const steerLen = Math.hypot(steerX, steerY);
      if (steerLen > 1) { steerX /= steerLen; steerY /= steerLen; }
      const [sx, sy] = p.isBot
        ? Supers.leapAim(lp, isBR
          ? [...this.players.values()].filter((o) => this._isFoe(p, o) && !o.eliminated && !o.trapped && !o.studyBubble && !o.leap && this._isVisibleToPlayer(o, p))
          : [this.boss, ...this.minions].filter((o) => o && !o.dead))
        : [steerX * Supers.SPLASH.steer, steerY * Supers.SPLASH.steer];
      if (Supers.leapStep(p, lp, dt, sx, sy, this.worldWidth || WORLD_WIDTH, this.worldHeight || WORLD_HEIGHT, TILE_SIZE)) {
        p.z = 0;
        p.leap = null;
        this._resolveTileCollision(p);
        if (!this._isWalkable(p.x, p.y, 6)) Object.assign(p, this._findSafeLanding(lp.startX, lp.startY, p.x, p.y, p.radius));
        this.lobbed.push({
          id: `lb_${this.nextId++}`, owner: p, kind: 'geyser', isSuper: true, cast: lp.cast,
          startX: p.x, startY: p.y, targetX: p.x, targetY: p.y, elapsed: 0, duration: Supers.SPLASH.geyserDelay, arcHeight: 0,
          radius: Supers.SPLASH.geyserRadius, impactDamage: lp.geyserDamage, color: '#38bdf8'
        });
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
                other.knockback = { sx: other.x, sy: other.y, tx: safe.x, ty: safe.y, el: 0, dur: Supers.SPLASH.liftSec, ah: Supers.SPLASH.lift };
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
      if (ds.wait > 0) {
        ds.wait -= dt;
        if (ds.wait <= 0) this._nextDash(p);
        return;
      }
      if (!ds.total) ds.total = Math.max(0.18, ds.remaining);
      ds.remaining -= dt;
      const prog = 1 - Math.max(0, ds.remaining / ds.total);
      const dashEase = 1.34 * (1 - 0.50 * prog);
      // 빠르게 움직이므로 조금씩 나눠 옮겨 벽을 뚫지 않게 한다
      const steps = Math.ceil(Math.hypot(ds.vx, ds.vy) * dashEase * dt / 12);
      for (let i = 0; i < steps; i++) {
        p.x += ds.vx * dashEase * dt / steps;
        p.y += ds.vy * dashEase * dt / steps;
        this._resolveTileCollision(p);
      }
      if (isBR) {
        for (const other of this.players.values()) {
          if (!this._isFoe(p, other) || other.eliminated || other.trapped || other.studyBubble || other.leap || ds.hitIds.has(other.id) || this._isRoyaleTruce()) continue;
          if (Math.hypot(other.x - p.x, other.y - p.y) <= p.radius + other.radius + Supers.DASH.pad) {
            ds.hitIds.add(other.id);
            this.applyDamage(other, ds.damage, p, false, false, { sup: true, cast: ds.cast });
          }
        }
        for (const rb of this.robots) {
          if (!this._isRobotFoe(p, rb) || this._isRoyaleTruce() || ds.hitIds.has(rb.id) || Math.hypot(rb.x - p.x, rb.y - p.y) > p.radius + rb.radius + Supers.DASH.pad) continue;
          ds.hitIds.add(rb.id);
          this._hurtRobot(rb, ds.damage, p);
        }
      }
      if (this.boss && !this.boss.dead && !ds.hitIds.has('boss')) {
        if (Math.hypot(this.boss.x - p.x, this.boss.y - p.y) <= p.radius + this.boss.radius + Supers.DASH.pad) {
          ds.hitIds.add('boss');
          this.applyDamage(this.boss, ds.damage, p, true, false, { sup: true, cast: ds.cast });
        }
      }
      for (const m of this.minions) {
        if (m.dead || ds.hitIds.has(m.id) || Math.hypot(m.x - p.x, m.y - p.y) > p.radius + m.radius + Supers.DASH.pad) continue;
        ds.hitIds.add(m.id);
        this.applyDamage(m, ds.damage, p, true, false, { sup: true, cast: ds.cast });
      }
      if (ds.remaining <= 0) {
        // 맞혔으면 숨을 고르고 또 돌진한다
        if (ds.hitIds.size > 0 && ds.leg < Supers.DASH.legs) ds.wait = Supers.DASH.wait;
        else p.dash = null;
      }
      return;
    }

    let speed = p.char.speed * tempo.moveMult * (1 + this._card(p, 'swift') + this._synergy(p).speedBonus + this._offModeLv(p) * Cards.RULE.offModeSpd);
    if (p.buffTimer > 0 || this.teamBuffTimer > 0) speed *= 1.15;
    if (p.speedBuffTimer > 0) speed *= 1.35;
    if (p.hasteTimer > 0) speed *= p.haste;
    if (p.slowTimer > 0) speed *= 0.62;
    else if (p.soakTimer > 0) speed *= p.soak;
    if (p.beam) speed *= Supers.BEAM.move; // 레이저를 쏘는 동안은 천천히 걷는다
    if (p.hook && p.hook.phase < 2) speed *= Supers.HOOK.move; // 빨판을 던지는 동안도
    if (p.lunaCast) speed *= Supers.LUNA.windupMove; // 유성을 겨누는 동안도
    p.curSpeed = speed; // 학생 화면은 여기에 지형 배율을 스스로 곱한다
    const land = this.terrain || null;
    speed *= Terrain.speedMult(land, p.x, p.y, p.slowTimer > 0);
    const pad = Terrain.chargeRate(land, p.x, p.y); // 6단계 번개 발판
    if (pad && !p.trapped) this._gainSuper(p, pad * dt);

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
      const accelRate = Terrain.grip(land, p.x, p.y, mag > 0.05);
      const mBlend = 1 - Math.exp(-accelRate * dt);
      p.moveVx = (p.moveVx || 0) + (targetVx - (p.moveVx || 0)) * mBlend;
      p.moveVy = (p.moveVy || 0) + (targetVy - (p.moveVy || 0)) * mBlend;
      if (Math.hypot(p.moveVx, p.moveVy) < 2 && mag < 0.05) { p.moveVx = 0; p.moveVy = 0; }
      p.x += p.moveVx * dt;
      p.y += p.moveVy * dt;
      this._resolveTileCollision(p);

      // 놓는 궁극기는 알맞은 자리를 골라 준다. 오른쪽 클릭으로 쓰면 마우스 자리에 놓는다
      if (p.input.superReq && p.superCharge >= 100 && (p.input.superAt || Supers.PLACED[p.char.id])) {
        p.input.superReq = false;
        const at = p.input.superAt ? null : this._superSpot(p);
        if (at) this._tryCastSuper(p, Math.atan2(at.y - p.y, at.x - p.x), Math.hypot(at.x - p.x, at.y - p.y) || 1, true);
        else this._tryCastSuper(p, p.input.aimAngle, p.input.aimDist, true);
      }
      p.aimAngle = p.input.aimAngle;
      const shot = p.input.shot;
      if (shot) {
        const ready = !(p.fireCooldown > 0);
        if (this.time > shot.until || shot.until - this.time > SHOT_KEEP) p.input.shot = null; // 늦었거나 지난 경기의 것
        else {
          this._tryFireBasic(p, shot.angle, shot.dist);
          if (ready && p.fireCooldown > 0) {
            p.input.shot = null;
            if (shot.manual) p.burstAngle = shot.angle; // 여러 발이 이어 나가도 겨눈 쪽으로만 나간다
          }
        }
      } else if (p.input.fire) this._tryFireBasic(p, p.input.aimAngle, p.input.aimDist);
      if (p.input.superReq) { p.input.superReq = false; this._tryCastSuper(p, p.input.aimAngle, p.input.aimDist, true); }
    }

    const tug = BossMoves.pull(this.bossMove, p.x, p.y); // 블랙홀
    if (tug && !p.trapped && !p.studyBubble) {
      p.x += tug[0] * dt;
      p.y += tug[1] * dt;
      this._resolveTileCollision(p);
    }

    const movedDist = Math.hypot(p.x - prevX, p.y - prevY);
    p.stats.distanceMoved += movedDist;
    const gate = Terrain.portalStep(land, p, dt, this.isBattleRoyale() ? { inset: this.stormInset, w: this.worldWidth, h: this.worldHeight } : null);
    if (gate) this._warp(p, gate);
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
    const icy = this.terrain && this.terrain.go && this.terrain.at(bot.x, bot.y) >= 0;
    const k = 1 - Math.exp(-(icy ? 4 : 10) * dt);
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
      const free = (x, y) => this._isWalkable(x, y, 16);
      const spot = urgent ? null
        : this.floorAtk ? FloorAttacks.botGoal(this.floorAtk, bot, free)
          : this.boss && this.boss.charge ? BossCharge.botGoal(this.boss.charge, bot, free)
            : this.bossMove ? BossMoves.botGoal(this.bossMove, bot, free, this._getAlivePlayers()) : null;
      if (spot) {
        goalX = spot.x;
        goalY = spot.y;
        urgent = true;
        dodging = true;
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
          if (!this._isFoe(bot, a) || a.eliminated || a.trapped || a.studyBubble || this._isRoyaleTruce()) continue;
          if (!this._isVisibleToPlayer(a, bot)) continue;
          const d = Math.hypot(a.x - bot.x, a.y - bot.y);
          // 싸우던 상대를 조금 더 가깝게 쳐서, 비슷한 거리의 두 상대 사이에서 왔다 갔다 하지 않게 한다
          const score = d - (a.id === bot.ai.rivalId ? 45 : 0);
          if (score < nearRivalScore) { nearRivalScore = score; nearRivalD = d; nearRival = a; }
        }
        bot.ai.rivalId = nearRival ? nearRival.id : null;
        const engageD = this._engageDist(bot, 290, 345);
        bot.ai.engaged = !!nearRival && nearRivalD <= engageD;
        const fever = this._feverGoal(bot);
        const mate = this._mateOf(bot);
        const farMate = mate && !mate.eliminated && Math.hypot(mate.x - bot.x, mate.y - bot.y) > DUO.follow ? mate : null;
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
        } else if (!bot.ai.engaged && farMate && isSafePt(farMate.x, farMate.y)) {
          goalX = farMate.x;
          goalY = farMate.y;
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
            const idealD = Math.min(145, this._range(bot) * 0.65);
            const g = this._orbitGoal(bot, bestCrate.x, bestCrate.y, idealD + 20);
            goalX = g.x;
            goalY = g.y;
          } else {
            const angC = Math.atan2(wh / 2 - bot.y, ww / 2 - bot.x) + bot.ai.strafeDir * 0.55;
            goalX = bot.x + Math.cos(angC) * 180;
            goalY = bot.y + Math.sin(angC) * 180;
          }
        } else {
          const ideal = this._fightDist(bot);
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
        const ideal = bot.char.id === 'nabi' ? this.boss.radius + 65 : Math.max(190, this._range(bot) * 0.78);
        const g = this._orbitGoal(bot, this.boss.x, this.boss.y, ideal + 50);
        goalX = g.x;
        goalY = g.y;
      }
    }

    if (!dodging && this.igloos.length) {
      // 싸우는 중이면 우리 편 이글루 안에 머문다
      const den = this.igloos.find((g) => !g.dead && this._iglooOurs(g, bot) && Math.hypot(g.x - bot.x, g.y - bot.y) < 170);
      if (den && this._findSmartAim(bot).target) {
        goalX = den.x + bot.ai.strafeDir * 45;
        goalY = den.y + (bot.ai.alertness - 0.5) * 60;
      }
    }

    this._steerBot(bot, goalX, goalY, speed, dt, dodging ? null : dangerEdge);

    const smart = this._findSmartAim(bot);
    if (smart.target) {
      bot.aimAngle = smart.angle;
      const td = Math.hypot(smart.target.x - bot.x, smart.target.y - bot.y);
      const nabi = bot.char.id === 'nabi';
      const friend = nabi && bot.superCharge >= 100 ? this._hookFriend(bot) : null;
      if (friend) this._tryCastSuper(bot, friend.angle, friend.dist);
      else if (bot.char.id === 'snow' && bot.superCharge >= 100 && !smart.target.isCrate && Supers.wantsIgloo(bot, td, this._mates(bot))) this._tryCastSuper(bot, smart.angle, td);
      else if (bot.superCharge >= 100 && bot.char.id !== 'snow' && (!nabi || this._isClearShot(bot.x, bot.y, smart.target.x, smart.target.y)) && !smart.target.isCrate && !smart.target.isRobot && td <= (bot.char.id === 'dash' && this.isPvp() ? Supers.DASH.botRange : bot.char.id === 'luna' ? 600 : bot.char.superRange + 30)) {
        this._tryCastSuper(bot, smart.angle, td);
      } else if (bot.ai.fireWait <= 0 && td <= this._range(bot) + (nabi ? 400 : 30) && this._rodReach(bot, smart.target) && bot.ammo >= 1) {
        this._tryFireBasic(bot, smart.angle, td);
        bot.ai.fireWait = (this.isPvp() ? 0.55 : 0.65) + Math.random() * 0.45;
      }
    }
  }

  // 같은 편 (나 포함)
  _mates(p) {
    if (this.isDuo()) return [p, ...this._matesOf(p)].filter((a) => !a.eliminated);
    return this.isBattleRoyale() ? [p] : [...this.players.values()].filter((a) => a.team === p.team && !a.eliminated);
  }

  // 쇼다운 시작 직후, 서로 공격할 수 없는 시간인지
  _isRoyaleTruce() {
    return this.royaleTruce > 0 && this.isBattleRoyale();
  }

  _findSmartAim(p) {
    if ((this.isTeamMode() || this.isDuo()) && p.char.id === 'bloom') {
      const hurt = this._findHurtAlly(p, 0.55);
      if (hurt) return hurt;
    }
    if (this.isPvp()) {
      let best = null;
      let minD = Infinity;
      let top = Infinity;
      const truce = this._isRoyaleTruce(); // 공격 금지 시간에는 상대 대신 상자를 겨눈다
      for (const a of this.players.values()) {
        if (truce || !this._isFoe(p, a) || a.eliminated || a.trapped || a.studyBubble || a.leap) continue;
        if (!this._isVisibleToPlayer(a, p)) continue;
        const d = Math.hypot(a.x - p.x, a.y - p.y);
        const score = p.char.id === 'luna' ? Supers.lunaPick(d, a) + (d > this._range(p) ? 1000 : 0) : d;
        if (score < top) { top = score; minD = d; best = a; }
      }
      // 사거리 안에 상대가 없으면 가까이 서 있는 상대 로봇을 겨눈다
      if (!best || minD > this._range(p)) {
        let bot = null;
        let botD = this._range(p) + 10;
        for (const rb of this.robots) {
          if (truce || !this._isRobotFoe(p, rb)) continue;
          const d = Math.hypot(rb.x - p.x, rb.y - p.y);
          if (d < botD) { botD = d; bot = rb; }
        }
        if (bot) return { angle: Math.atan2(bot.y - p.y, bot.x - p.x), dist: Math.min(this._range(p), botD), target: bot };
      }
      if (best && minD <= this._range(p) + 130) {
        if (p.char.id === 'luna') {
          // 조금 앞을 겨눈다
          const vx = best.isBot ? best.ai.vx || 0 : best.moveVx || 0;
          const vy = best.isBot ? best.ai.vy || 0 : best.moveVy || 0;
          return { angle: Math.atan2(best.y + vy * 0.15 - p.y, best.x + vx * 0.15 - p.x), dist: Math.min(this._range(p), minD), target: best };
        }
        return { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.min(this._range(p), minD), target: best };
      }
      let bestCrate = null;
      let bestCrateD = this.isTeamMode() && p.isBot ? 130 : this._range(p) + 55; // 팀전 봇은 길을 막은 상자만 부순다
      for (const key of this.crateHpMap.keys()) {
        const [cs, rs] = key.split(',');
        const cx = (Number(cs) + 0.5) * TILE_SIZE;
        const cy = (Number(rs) + 0.5) * TILE_SIZE;
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < bestCrateD) { bestCrateD = d; bestCrate = { x: cx, y: cy, isCrate: true }; }
      }
      if (bestCrate) {
        return { angle: Math.atan2(bestCrate.y - p.y, bestCrate.x - p.x), dist: Math.min(this._range(p), bestCrateD), target: bestCrate };
      }
      if (best) return { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.min(this._range(p), minD), target: best };
      return { angle: p.aimAngle, dist: this._range(p) * 0.72, target: null };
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
      if (d < minD && d < this._range(p) + 80) { minD = d; best = m; }
    }
    if (this.boss && !this.boss.dead) {
      const d = Math.hypot(this.boss.x - p.x, this.boss.y - p.y);
      if (!best || d < minD + 80) { minD = d; best = this.boss; }
    }
    if (best) return { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.min(this._range(p), minD), target: best };
    return { angle: p.aimAngle, dist: this._range(p) * 0.72, target: null };
  }

  // 블룸이 회복시킬, 사거리 안의 가장 많이 다친 같은 편
  _findHurtAlly(p, lowR) {
    let best = null;
    for (const a of this.players.values()) {
      if (a.id === p.id || a.team !== p.team || (this.isDuo() && a.duo !== p.duo) || a.eliminated || a.trapped || a.studyBubble) continue;
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d <= this._range(p) + 30 && a.hp / a.maxHp < lowR) { lowR = a.hp / a.maxHp; best = a; }
    }
    return best ? { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: Math.hypot(best.x - p.x, best.y - p.y), target: best } : null;
  }

  _getDamageMult(p) {
    let card = 1 + this._card(p, 'power') + this._offModeLv(p) * Cards.RULE.offModeDmg;
    if (p.hp < p.maxHp * Cards.RULE.low) card += this._card(p, 'crisis');
    if (p.hp >= p.maxHp * Cards.RULE.high) card += this._card(p, 'calm');
    if (p.comebackTimer > 0) card += this._card(p, 'comeback');
    return this._modeDamageMult(p) * card;
  }

  _modeDamageMult(p) {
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
    return mult * (RAID_POWER[p.char.id] || 1);
  }

  // twin: 쌍둥이 공격 카드로 한 번 더 나가는 공격 (탄을 쓰지 않는다)
  _tryFireBasic(p, angle, targetDist, twin = false) {
    if ((!twin && (p.fireCooldown > 0 || p.ammo < 1)) || p.leap || p.dash || p.beam || (p.hook && p.hook.phase < 2) || p.lunaCast || p.backstep) return;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const blitz = p.blitzTimer > 0;
    const last = twin ? this._card(p, 'twin') : (!blitz && p.lastReady && p.ammo < 2 ? 1 + this._card(p, 'lastshot') : 1);
    const fullMoon = !twin && !blitz && this._moonReady(p);
    if (!twin) {
      if (p.ammo < 2) p.lastReady = false;
      p.ammo -= 1;
      p.burstAngle = null;
      p.fireCooldown = blitz ? BLITZ.gap[p.char.id] : FIRE_GAP;
      if (blitz) p.ammo = this._maxAmmo(p);
      else if (this._card(p, 'twin') && (p.twinCount = (p.twinCount || 0) + 1) >= Cards.RULE.twinEvery) {
        p.twinCount = 0;
        p.pendingShots.push({ delay: Cards.RULE.twinDelay, fn: () => { if (!p.trapped && !p.studyBubble) this._tryFireBasic(p, p.burstAngle ?? p.aimAngle, targetDist, true); } });
      }
    }
    p.revealTimer = Math.max(p.revealTimer || 0, 1.15);
    p.aimAngle = angle;
    const atkHaste = this._synergy(p).attackHaste;
    if (atkHaste > 0) this._haste(p, 1 + atkHaste, 1.2);

    const full = twin ? last : 1; // 한 번 더 나간 공격은 궁극기도 그만큼만 채운다
    const dmgScale = this._getDamageMult(p) * last;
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
        this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, angle: a, speed: 550 * bSpd, range: this._range(p), radius: 9.5, damage: Math.round(350 * dmgScale), color: '#38bdf8', glow: '#bae6fd', superGain: 7 * full, shape: 'droplet', easing: 'out' });
      }
    } else if (id === 'spark') {
      const strong = !twin && this._has(p, 'focus') ? this._useReady(p, Passives.RULE.focus) : 1;
      const volley = { hits: 0, strong: strong > 1 }; // 집중 사격: 세 발을 다 맞혔는지 센다
      for (let i = 0; i < 3; i++) {
        p.pendingShots.push({
          delay: i * 0.1,
          fn: () => {
            if (p.trapped || p.studyBubble) return;
            const a = (p.burstAngle ?? p.aimAngle) + (Math.random() - 0.5) * 0.04;
            emitMuzzle(a, '#fef08a', 17);
            this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20, angle: a, speed: 760 * bSpd, range: this._range(p), radius: strong > 1 ? 10 : 8, damage: Math.round(370 * dmgScale * strong), volley, color: '#fbbf24', glow: '#fef08a', superGain: 10 * full, shape: 'star', easing: 'out' });
          }
        });
      }
    } else if (id === 'bloom') {
      emitMuzzle(angle, '#fbcfe8', 21);
      const bloomBaseDmg = this.isBattleRoyale() ? 780 : 620;
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 20, y: p.y + Math.sin(angle) * 20, angle, speed: 520 * bSpd, range: this._range(p), radius: 15, damage: Math.round(bloomBaseDmg * dmgScale), healAlly: Math.round((p.isBot ? 380 : 620) * (1 + this._card(p, 'power')) * (twin ? last : 1)), pierceAllies: true, color: '#f472b6', glow: '#fbcfe8', superGain: 16 * full, shape: 'petal', easing: 'out' });
    } else if (id === 'dash') {
      for (let i = 0; i < 2; i++) {
        p.pendingShots.push({
          delay: i * 0.12,
          fn: () => {
            if (p.trapped || p.studyBubble) return;
            const a = p.burstAngle ?? p.aimAngle;
            emitMuzzle(a, '#6ee7b7', 20);
            this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, angle: a, speed: 600 * bSpd, range: this._range(p), radius: 13, damage: Math.round(480 * dmgScale), color: '#34d399', glow: '#a7f3d0', superGain: 14 * full, shape: 'crescent', easing: 'out' });
          }
        });
      }
    } else if (id === 'popo') {
      emitMuzzle(angle, '#c4b5fd', 18);
      const dist = Math.max(85, Math.min(this._range(p), targetDist || this._range(p) * 0.72));
      this.lobbed.push({
        id: `lb_${this.nextId++}`, owner: p, kind: 'paint',
        startX: p.x, startY: p.y, targetX: p.x + Math.cos(angle) * dist, targetY: p.y + Math.sin(angle) * dist,
        elapsed: 0, duration: 0.62, arcHeight: 75, radius: Math.round(78 * (1 + this._card(p, 'bigshot') * 0.5)),
        impactDamage: Math.round(460 * dmgScale), zoneDps: Math.round(145 * dmgScale), zoneDuration: 2.3,
        color: '#a78bfa', superGain: blitz ? 0 : 13 * full
      });
    } else if (id === 'volt') {
      emitMuzzle(angle, '#fdba74', 21);
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 22, y: p.y + Math.sin(angle) * 22, angle, speed: 580 * bSpd, range: this._range(p), radius: 14, damage: Math.round(1000 * dmgScale), color: '#f59e0b', glow: '#fed7aa', superGain: 22 * full, shape: 'gear', easing: 'out' });
    } else if (id === 'snow') {
      const S = Supers.SNOW;
      emitMuzzle(angle, '#e3efff', 20);
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 22, y: p.y + Math.sin(angle) * 22, angle, speed: S.speed * bSpd, range: this._range(p), radius: S.size, damage: Math.round(S.damage * dmgScale), color: '#ffffff', glow: '#a9c8f0', superGain: S.gain * full, shape: 'snowball', easing: 'out' });
    } else if (id === 'luna') {
      const L = Supers.LUNA;
      emitMuzzle(angle, '#e0e7ff', 22);
      this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(angle) * 22, y: p.y + Math.sin(angle) * 22, angle, speed: L.speed * bSpd, range: this._range(p), radius: L.radius, damage: L.minDmg, grow: dmgScale * (fullMoon ? Passives.RULE.fullMoon : 1), least: fullMoon ? Passives.RULE.fullMoonMin : 0, farGain: L.farGain * full, color: '#818cf8', glow: '#fef08a', superGain: L.gain * full, shape: 'crescent_snipe', easing: 'none' });
    } else if (id === 'nabi') {
      if (p.hook) { p.hook.quiet = true; p.superAnimTimer = 0; p.animState = 2; } // 끌어오자마자 휘두른다
      p.pendingShots.push({ delay: Supers.ROD.delay, fn: () => { if (!p.trapped && !p.studyBubble) this._swingRod(p, p.burstAngle ?? p.aimAngle, blitz, last); } });
    }
  }

  // aimed: 학생이 자리를 직접 겨눴는지 (볼트의 로봇만 구분한다)
  // 놓는 궁극기를 놓기 좋은 자리 (규칙은 js/supers.js). 학생 화면은 궁극기가 차면 이 자리를 미리 보여 준다
  _superSpot(p) {
    const foes = [];
    const allies = [];
    const add = (t, w) => foes.push({ x: t.x, y: t.y, w });
    for (const a of this.players.values()) {
      if (a.eliminated || a.studyBubble) continue;
      if (a === p || !this.isPvp() || !this._isFoe(p, a)) {
        if (a === p || !this.isBattleRoyale() || this.isDuo()) allies.push({ x: a.x, y: a.y, need: a.trapped ? 0.1 : 1 - a.hp / a.maxHp });
      } else if (!a.trapped && !a.leap && !this._isRoyaleTruce() && this._isVisibleToPlayer(a, p) && Math.hypot(a.x - p.x, a.y - p.y) < 760) add(a, 1.5 - a.hp / a.maxHp / 2);
    }
    if (!this.isPvp()) {
      for (const m of this.minions) if (!m.dead) add(m, 0.6);
      if (this.boss && !this.boss.dead) add(this.boss, 3);
    }
    const range = p.char.superRange;
    const radius = p.char.superRadius || 155;
    return Supers.spot(p.char.id, p, range, radius, foes, allies, (x, y) => this._isWalkable(x, y, ROBOT.radius), (...q) => this._isClearShot(...q));
  }

  _tryCastSuper(p, angle, targetDist, aimed = false) {
    if (p.superCharge < 100 || p.leap || p.dash || p.beam || p.hook || p.lunaCast || p.backstep) return;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    p.superCharge = this._card(p, 'echo'); // 궁극기 메아리: 조금 돌려받는다
    if (this._card(p, 'barrier')) p.barrierTimer = Cards.RULE.barrierSec;
    const cheer = this._card(p, 'cheer');
    if (cheer && !this.isBattleRoyale()) {
      for (const a of this.players.values()) {
        if (a === p || a.team !== p.team || a.eliminated || a.trapped || Math.hypot(a.x - p.x, a.y - p.y) > Cards.RULE.cheerRange) continue;
        a.superCharge = Math.min(100, a.superCharge + cheer);
      }
    }
    p.revealTimer = Math.max(p.revealTimer || 0, 1.35);
    p.aimAngle = angle;

    const more = 1 + this._card(p, 'superpow');
    const dmgScale = this._getDamageMult(p) * more * (this.isPvp() ? 1 : RAID_SUPER_BOOST * (1 + this.superPicks * UPGRADE.sup));
    const id = p.char.id;
    // 이번 필살기가 준 피해·회복을 모두 더해 쓴 학생에게 보여 준다
    const cast = p.isBot ? null : { id: this.nextId++, to: p.id, dmg: 0, heal: 0, hits: new Set() };
    p.superAnimTimer = Math.max(p.superAnimTimer || 0, id === 'splash' ? 0.96 : (id === 'dash' ? 0.84 : (id === 'spark' ? Supers.BEAM.sec : (id === 'nabi' ? 0.5 : 0.90))));
    p.animState = 3;
    const superNames = { splash: '대형 물폭탄 점프', spark: '슈퍼 별빛 레이저', bloom: '치유의 꽃밭', dash: '질풍 연속 베기', popo: '왕풍선 페인트 폭우', volt: '너트 출동', nabi: '빨판 던지기', snow: '이글루 세우기', luna: '유성 관통탄' };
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

    const clampDist = (fallback) => Math.max(0, Math.min(p.char.superRange, (typeof targetDist === 'number' && Number.isFinite(targetDist) && targetDist > 0) ? targetDist : fallback));
    if (id === 'splash') {
      const dist = clampDist(250);
      const safe = this._findSafeLanding(p.x, p.y, p.x + Math.cos(angle) * dist, p.y + Math.sin(angle) * dist, p.radius);
      p.leap = { startX: p.x, startY: p.y, targetX: safe.x, targetY: safe.y, elapsed: 0, duration: Supers.SPLASH.air, radius: p.char.superRadius, damage: Math.round(Supers.SPLASH.damage * dmgScale), geyserDamage: Math.round(Supers.SPLASH.geyserDamage * dmgScale), cast };
    } else if (id === 'spark') {
      p.beam = { left: Supers.BEAM.sec, angle, len: p.char.superRange, tick: Supers.BEAM.first, damage: Math.round(1620 * dmgScale * Supers.BEAM.mult), hitIds: new Set(), cast };
    } else if (id === 'bloom') {
      const dist = clampDist(120);
      this.lobbed.push({
        id: `lb_${this.nextId++}`, owner: p, kind: 'heal_garden', isSuper: true, cast,
        startX: p.x, startY: p.y,
        targetX: Math.max(80, Math.min((this.worldWidth || WORLD_WIDTH) - 80, p.x + Math.cos(angle) * dist)),
        targetY: Math.max(80, Math.min((this.worldHeight || WORLD_HEIGHT) - 80, p.y + Math.sin(angle) * dist)),
        elapsed: 0, duration: 0.48, arcHeight: 85, radius: 150,
        zoneDuration: this.isPvp() ? 5.5 : RAID_GARDEN_SEC,
        healPerSec: Math.round((p.isBot && this.isPvp() ? 220 : 420) * (1 + this._card(p, 'power')) * more * (this.isPvp() ? 1 : RAID_SUPER_BOOST * RAID_GARDEN_HEAL * (this.settings.quizEnabled ? 1 : NO_QUIZ_HEAL) * (1 + this.superPicks * UPGRADE.garden)) * Supers.GARDEN.slow), color: '#f472b6'
      });
    } else if (id === 'dash') {
      p.dash = { vx: Math.cos(angle) * 900 * tempo.moveMult, vy: Math.sin(angle) * 900 * tempo.moveMult, remaining: Supers.DASH.first / (Supers.DASH.speed * tempo.moveMult), leg: 1, wait: 0, base: 1020 * dmgScale, damage: Math.round(1020 * dmgScale * Supers.DASH.mult[0]), hitIds: new Set(), cast };
      p.buffTimer = Math.max(p.buffTimer, 4.0);
      p.magnetTimer = Math.max(p.magnetTimer || 0, 4.2);
    } else if (id === 'popo') {
      const dist = clampDist(260);
      const cx = p.x + Math.cos(angle) * dist;
      const cy = p.y + Math.sin(angle) * dist;
      const colors = ['#a855f7', '#9333ea', '#9333ea', '#a855f7', '#9333ea']; // 포포 색의 물감 두 가지
      [[0, 0], [-70, -45], [70, -45], [-65, 55], [65, 55]].forEach(([ox, oy], idx) => {
        this.lobbed.push({
          id: `lb_${this.nextId++}`, owner: p, kind: 'paint', isSuper: true, cast,
          startX: p.x, startY: p.y, targetX: cx + ox, targetY: cy + oy,
          elapsed: 0, duration: 0.52 + idx * 0.06, arcHeight: 112, radius: 82,
          impactDamage: Math.round(Supers.KING.small * dmgScale), zoneDps: Math.round(155 * dmgScale), zoneDuration: 3.0,
          color: colors[idx], superGain: 0
        });
      });
      this.lobbed.push({
        id: `lb_${this.nextId++}`, owner: p, kind: 'paint', isSuper: true, king: true, cast,
        startX: p.x, startY: p.y, targetX: cx, targetY: cy,
        elapsed: 0, duration: Supers.KING.delay, arcHeight: 330, radius: Supers.KING.radius,
        impactDamage: Math.round(Supers.KING.damage * dmgScale), zoneDps: Math.round(155 * dmgScale), zoneDuration: Supers.KING.zone,
        color: '#a855f7', superGain: 0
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
        shotDamage: Math.round(ROBOT.damage * dmgScale), boomDamage: Math.round(Supers.NUT.damage * dmgScale), color: p.char.color
      });
    } else if (id === 'luna') {
      p.lunaCast = { wait: Supers.LUNA.windup, angle, damage: Math.round(Supers.LUNA.superDmg * dmgScale), cast };
    } else if (id === 'snow') {
      this._raiseIgloo(p, cast);
    } else if (id === 'nabi') {
      p.hook = { phase: 0, wait: Supers.HOOK.aim, angle, len: 0, x: p.x, y: p.y, d: 0, target: null, friend: null, scale: dmgScale, cast };
    }
  }

  // ===== 루나의 유성 관통탄 (규칙은 js/supers.js) =====
  _stopLuna(p) {
    if (p.backstep) p.z = 0;
    p.lunaCast = null;
    p.backstep = null;
  }

  // 만월 조준: 탄이 가득한지
  _moonReady(p) {
    return p.ammo >= this._maxAmmo(p) - 0.01 && this._has(p, 'fullmoon');
  }

  // 겨누는 동안 조준을 따라가다가, 시간이 되면 유성을 쏘고 뒤로 물러난다
  _updateLunaCast(p, dt) {
    const L = Supers.LUNA;
    const lc = p.lunaCast;
    if (!p.isBot) lc.angle = p.input.aimAngle;
    else {
      const smart = this._findSmartAim(p);
      if (smart.target) lc.angle = Supers.turnTo(lc.angle, smart.angle, 1.2 * dt);
    }
    p.aimAngle = lc.angle;
    p.revealTimer = Math.max(p.revealTimer || 0, 0.4);
    lc.wait -= dt;
    if (lc.wait > 0) return;
    p.lunaCast = null;
    const a = lc.angle;
    const range = p.char.superRange;
    const bSpd = (TEMPOS[this.settings.tempo] || TEMPOS.calm).bulletMult;
    this._spawnProjectile({ owner: p, team: 'blue', x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 26, angle: a, speed: L.superSpeed * bSpd, range, radius: L.superRadius, damage: lc.damage, color: '#6366f1', glow: '#fef08a', superGain: 0, shape: 'meteor_pierce', easing: 'none', pierceEnemies: true, pierceWalls: true, breaksCrates: true, cast: lc.cast });
    this.pushSfx('sup_imp_luna', null, p.id);
    this.eventsQueue.push({ k: 'sup_fx', fk: 'moon_burst', pid: p.id, x: Math.round(p.x + Math.cos(a) * 30), y: Math.round(p.y + Math.sin(a) * 30), r: 80 });
    this.eventsQueue.push({ k: 'mf', pid: p.id, x: Math.round(p.x + Math.cos(a) * 34), y: Math.round(p.y + Math.sin(a) * 34), a: toDeg(a), c: '#fef08a', s: 34 });
    if (this.isPvp() && !this._isRoyaleTruce()) {
      for (const t of this.players.values()) {
        if (!this._isFoe(p, t) || t.eliminated || !Supers.lunaSees(p.x, p.y, a, range, t)) continue;
        t.revealTimer = Math.max(t.revealTimer || 0, L.revealSec);
        if (t.inBush && this.eventsQueue.length < MAX_EVENTS_PER_SNAP) this.eventsQueue.push({ k: 'sw', x: Math.round(t.x), y: Math.round(t.y), r: 44, c: '#e0e7ff' });
      }
    }
    const safe = this._findSafeLanding(p.x, p.y, p.x - Math.cos(a) * L.backstep, p.y - Math.sin(a) * L.backstep, p.radius);
    p.backstep = { sx: p.x, sy: p.y, tx: safe.x, ty: safe.y, el: 0 };
    p.moveVx = 0;
    p.moveVy = 0;
    p.superAnimTimer = Math.max(p.superAnimTimer, L.backstepSec + 0.12);
  }

  // ===== 나비의 낚싯대와 빨판 (규칙은 js/supers.js) =====
  // 봇이 상대와 두고 싸우는 거리
  _fightDist(bot) {
    return bot.char.id === 'nabi' ? 50 : Math.max(150, this._range(bot) * 0.72);
  }

  // 봇이 상대를 보고 싸우기 시작하는 거리. 루나는 멀리서부터 싸운다
  _engageDist(bot, normal, on) {
    return bot.char.id === 'luna' ? this._range(bot) * (bot.ai.engaged ? 1 : 0.9) : (bot.ai.engaged ? on : normal);
  }

  // 기본 공격이 닿는 거리 (팀전의 나비만 다르다)
  _range(p) {
    return Supers.reach(p.char, this.isTeamMode()) * (1 + this._card(p, 'reach'));
  }

  // 나비는 낚싯대가 닿을 때만 자동으로 휘두른다. 다른 캐릭터는 늘 true
  _rodReach(p, t) {
    return p.char.id !== 'nabi' || Math.hypot(t.x - p.x, t.y - p.y) <= this._range(p) + (t.radius || 28) - 6;
  }

  _swingRod(p, angle, blitz, last = 1) {
    const range = this._range(p) * (1 + this._card(p, 'bigshot') * 0.5);
    const spread = p.char.aimSpread;
    const hasCatch = this._has(p, 'catch');
    const hasSneak = this._has(p, 'sneak');
    const ready = (hasCatch && hasSneak) ? 1.45 : (hasCatch ? Passives.RULE.catch : (hasSneak ? Passives.RULE.sneak : 1));
    const damage = Math.round(Supers.ROD.damage * this._getDamageMult(p) * this._useReady(p, ready) * last);
    if (!p.isBot || this.eventsQueue.length < 28) this.eventsQueue.push({ k: 'rod', pid: p.id, x: Math.round(p.x), y: Math.round(p.y), a: toDeg(angle), r: Math.round(range) });
    const reach = (t) => {
      if (!Supers.rodHits(p.x, p.y, angle, range, spread, t)) return false;
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      const k = d > 0 ? Math.max(0, d - t.radius) / d : 0; // 몸 앞쪽까지 벽이 없어야 한다
      return this._isClearShot(p.x, p.y, p.x + (t.x - p.x) * k, p.y + (t.y - p.y) * k);
    };
    let gain = 0;
    const hit = (t, isBossUnit) => this.applyDamage(t, damage, p, isBossUnit, false, { angle: Math.atan2(t.y - p.y, t.x - p.x), charId: 'nabi' });
    if (this.isPvp()) {
      // 앞에 있는 상자는 한 번씩만 맞는다
      const crates = new Set();
      for (let i = 0; i <= 8; i++) {
        Supers.rayLen(p.x, p.y, angle - spread / 2 + (spread * i) / 8, range, TILE_SIZE, (c, r) => {
          const t = this._getTile(c, r);
          if (t === TILE.CRATE) crates.add(`${c},${r}`);
          return t === TILE.WALL || t === TILE.CRATE;
        });
      }
      if (!this._isRoyaleTruce()) {
        for (const a of this.players.values()) {
          if (!this._isFoe(p, a) || a.eliminated || a.trapped || a.leap || a.studyBubble || !reach(a)) continue;
          hit(a, false);
          gain = 1;
        }
        for (const rb of this.robots) {
          if (!this._isRobotFoe(p, rb) || !reach(rb)) continue;
          this._hurtRobot(rb, damage, p);
          gain = Math.max(gain, 0.5);
        }
      }
      for (const key of crates) { const [c, r] = key.split(',').map(Number); this._damageCrateAt(c, r, damage, p); }
    } else {
      for (const m of this.minions) if (!m.dead && reach(m)) { hit(m, true); gain = 1; }
      if (this.boss && !this.boss.dead && reach(this.boss)) { hit(this.boss, true); gain = Math.max(gain, 0.65); }
      // 보스전 나비 근접 생존 보정: 낚싯대 명중 시 자가 회복 +120
      if (gain > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 120);
    }
    if (gain && !blitz) this._gainSuper(p, Supers.ROD.gain * gain * Math.min(1, last));
  }

  // 자동 조준과 봇: 아무도 구하지 않고 있는, 멀리 갇힌 친구가 똑바로 보이면 그 친구에게 던진다
  _hookFriend(p) {
    if (p.char.id !== 'nabi' || this.isPvp()) return null;
    let best = null;
    let bestD = p.char.superRange;
    for (const f of this._getTrappedPlayers()) {
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d < Supers.HOOK.friendMin || d >= bestD || f.knockback || !this._isClearShot(p.x, p.y, f.x, f.y)) continue;
      if (this._getAlivePlayers().some((a) => Math.hypot(a.x - f.x, a.y - f.y) <= 92)) continue;
      best = f; bestD = d;
    }
    return best ? { angle: Math.atan2(best.y - p.y, best.x - p.x), dist: bestD, target: best } : null;
  }

  // 밀려나거나 끌려가는 움직임 한 걸음 (학생, 갇힌 친구, 부하)
  _stepKnock(p, dt) {
    const kb = p.knockback;
    kb.el += dt;
    const t = Math.min(1, kb.el / kb.dur);
    const easeOut = 1 - Math.pow(1 - t, 3);
    p.x = kb.sx + (kb.tx - kb.sx) * easeOut;
    p.y = kb.sy + (kb.ty - kb.sy) * easeOut;
    p.z = Math.sin(t * Math.PI) * kb.ah;
    if (t >= 1) { p.z = 0; p.knockback = null; this._resolveTileCollision(p); }
  }

  _pullTo(p, t) {
    const spot = Supers.hookSpot(p, t);
    if (!spot) return;
    const safe = this._findSafeLanding(t.x, t.y, spot.x, spot.y, t.radius);
    t.dash = null;
    t.knockback = { sx: t.x, sy: t.y, tx: safe.x, ty: safe.y, el: 0, dur: Supers.HOOK.pull, ah: 12 };
  }

  _updateHook(p, dt) {
    const { HOOK } = Supers;
    const h = p.hook;
    const damage = Math.round(HOOK.damage * h.scale);
    const near = (t, x, y) => Math.hypot(t.x - x, t.y - y) <= t.radius + HOOK.radius;
    const info = { sup: true, angle: h.angle, charId: 'nabi', cast: h.cast };
    const done = Supers.hookStep(p, h, dt, {
      len: (angle) => Supers.rayLen(p.x, p.y, angle, p.char.superRange, TILE_SIZE, (c, r) => {
        const t = this._getTile(c, r);
        return t === TILE.WALL || t === TILE.CRATE;
      }),
      thrown: () => this.pushSfx('sup_imp_nabithrow', null, p.id),
      touch: (x, y) => {
        if (this.isPvp()) {
          if (this._isRoyaleTruce()) return null;
          for (const a of this.players.values()) {
            if (!this._isFoe(p, a) || a.eliminated || a.trapped || a.leap || a.studyBubble || !near(a, x, y)) continue;
            this.applyDamage(a, damage, p, false, false, info);
            if (!a.eliminated) this._pullTo(p, a);
            this.pushSfx('sup_imp_nabi', null, p.id);
            return a;
          }
          for (const rb of this.robots) {
            if (!this._isRobotFoe(p, rb) || !near(rb, x, y)) continue;
            this._hurtRobot(rb, damage, p, { angle: h.angle });
            return rb;
          }
          return null;
        }
        // 갇힌 친구는 한 명만 끌어오고, 빨판은 계속 날아간다
        if (!h.friend) {
          const f = this._getTrappedPlayers().find((a) => near(a, x, y) && Supers.hookSpot(p, a));
          if (f) {
            h.friend = f;
            this._pullTo(p, f);
            this.pushSfx('sup_imp_nabi', null, p.id);
          }
        }
        for (const m of this.minions) {
          if (m.dead || !near(m, x, y)) continue;
          this.applyDamage(m, damage, p, true, false, info);
          if (!m.dead) this._pullTo(p, m);
          this.pushSfx('sup_imp_nabi', null, p.id);
          return m;
        }
        if (this.boss && !this.boss.dead && near(this.boss, x, y)) {
          this.applyDamage(this.boss, Math.round(HOOK.boss * h.scale), p, true, false, info);
          this.pushSfx('sup_imp_nabi', null, p.id);
          return { x, y }; // 끌려오지 않으므로 닿은 자리에 붙어 있다
        }
        return null;
      },
      wall: (x, y) => {
        if (!this.isPvp()) return;
        const c = Math.floor(x / TILE_SIZE);
        const r = Math.floor(y / TILE_SIZE);
        if (this._getTile(c, r) === TILE.CRATE) this._damageCrateAt(c, r, damage, p);
      }
    });
    if (h.target && !h.caught) { h.caught = true; if (this._has(p, 'catch')) p.readyTimer = Passives.RULE.catchSec; }
    if (done) p.hook = null;
    else if (!h.quiet) p.superAnimTimer = Math.max(p.superAnimTimer, 0.1);
  }

  // ===== 대시의 연속 돌진 =====
  _nextDash(p) {
    const ds = p.dash;
    const foes = [];
    if (this.isPvp()) {
      for (const a of this.players.values()) {
        if (this._isFoe(p, a) && !a.eliminated && !a.trapped && !a.studyBubble && !a.leap && this._isVisibleToPlayer(a, p)) foes.push(a);
      }
      for (const rb of this.robots) if (this._isRobotFoe(p, rb)) foes.push(rb);
    } else {
      if (this.boss && !this.boss.dead) foes.push({ id: 'boss', x: this.boss.x, y: this.boss.y, radius: this.boss.radius });
      for (const m of this.minions) if (!m.dead) foes.push(m);
    }
    const next = Supers.nextDash(foes, p.x, p.y, ds.hitIds, (x1, y1, x2, y2) => this._isClearShot(x1, y1, x2, y2));
    if (!next) { p.dash = null; return; }
    const speed = Supers.DASH.speed * (TEMPOS[this.settings.tempo] || TEMPOS.calm).moveMult;
    ds.vx = Math.cos(next.angle) * speed;
    ds.vy = Math.sin(next.angle) * speed;
    ds.remaining = ds.total = next.len / speed;
    ds.wait = 0;
    ds.damage = Math.round(ds.base * Supers.DASH.mult[ds.leg]);
    ds.leg += 1;
    ds.hitIds = new Set();
    p.aimAngle = next.angle;
    p.superAnimTimer = Math.max(p.superAnimTimer, 0.6);
    this.eventsQueue.push({ k: 'dash2', pid: p.id, n: ds.leg, x: Math.round(p.x), y: Math.round(p.y), a: toDeg(next.angle) });
    this.pushSfx('super_dash', null, p.id);
  }

  // ===== 스파크의 휘두르는 레이저 =====
  _updateBeam(p, dt) {
    const bm = p.beam;
    const B = Supers.BEAM;
    bm.left -= dt;
    if (bm.left <= 0) { p.beam = null; return; }
    let want = p.input ? p.input.aimAngle : bm.angle;
    if (p.isBot) {
      const smart = this._findSmartAim(p);
      want = smart.target ? smart.angle : bm.angle;
    }
    bm.angle = Supers.turnTo(bm.angle, want, (p.isBot ? B.turnBot : B.turn) * dt);
    p.aimAngle = bm.angle;
    p.revealTimer = Math.max(p.revealTimer || 0, 0.4);
    bm.tick -= dt;
    const hit = bm.tick <= 0;
    if (hit) bm.tick += B.tick;
    const pvp = this.isPvp();
    const range = p.char.superRange;
    bm.len = Supers.rayLen(p.x, p.y, bm.angle, range, TILE_SIZE, (c, r) => {
      const t = this._getTile(c, r);
      if (t === TILE.WALL) return true;
      if (t === TILE.CRATE && hit) {
        if (pvp) {
          const info = this.crateHpMap.get(`${c},${r}`);
          this._damageCrateAt(c, r, Math.ceil((info ? info.maxHp : 2800) * B.crate), p);
        } else {
          this.grid[r][c] = TILE.FLOOR;
          this.eventsQueue.push({ k: 'crate', x: Math.round((c + 0.5) * TILE_SIZE), y: Math.round((r + 0.5) * TILE_SIZE) });
        }
      }
      return false;
    });
    if (!hit || (pvp && this._isRoyaleTruce())) return;
    const strike = (t, id, isBossUnit) => {
      if (!Supers.beamHits(p.x, p.y, bm.angle, bm.len, t)) return;
      const first = !bm.hitIds.has(id); // 처음 닿는 순간만 궁극기 명중처럼 크게 보여 준다
      bm.hitIds.add(id);
      this.applyDamage(t, bm.damage, p, isBossUnit, false, { angle: bm.angle, charId: 'spark', sup: first, cast: bm.cast });
    };
    if (pvp) {
      for (const a of this.players.values()) {
        if (this._isFoe(p, a) && !a.eliminated && !a.trapped && !a.leap && !a.studyBubble) strike(a, a.id, false);
      }
      for (const rb of this.robots) {
        if (this._isRobotFoe(p, rb) && Supers.beamHits(p.x, p.y, bm.angle, bm.len, rb)) this._hurtRobot(rb, bm.damage, p, { angle: bm.angle });
      }
    } else {
      if (this.boss && !this.boss.dead) strike(this.boss, 'boss', true);
      for (const m of this.minions) if (!m.dead) strike(m, m.id, true);
    }
  }

  // ===== 눈꽃의 이글루 (규칙은 js/supers.js) =====
  _raiseIgloo(p, cast) {
    const S = Supers.SNOW;
    const pvp = this.isPvp();
    for (const old of this.igloos) if (old.owner === p) this._endIgloo(old, false); // 한 사람이 1채만 세운다
    if (cast) cast.guard = 1; // 화면에 '막아 준 피해'로 보여 준다
    const hp = Math.round((pvp ? S.hp : S.hpRaid * (1 + this.superPicks * UPGRADE.sup)) * (1 + this._card(p, 'power')) * (1 + this._card(p, 'superpow')));
    const sec = pvp ? S.time : S.timeRaid;
    this.igloos.push({ id: `ig_${this.nextId++}`, owner: p, cast, x: p.x, y: p.y, hp, maxHp: hp, timer: sec, maxTimer: sec, warm: 0.5, dead: false });
    this.eventsQueue.push({ k: 'sup_fx', fk: 'igloo_rise', pid: p.id, x: Math.round(p.x), y: Math.round(p.y), r: S.radius });
    this.pushSfx('sup_imp_snow', null, p.id);
  }

  _iglooOurs(ig, t) {
    return ig.owner === t || !this.isPvp() || !this._isFoe(ig.owner, t);
  }

  // broken: 많이 맞아 부서졌는지 (아니면 녹아 사라진다)
  _endIgloo(ig, broken) {
    if (ig.dead) return;
    ig.dead = true;
    this.eventsQueue.push({ k: 'ig_end', pid: ig.owner.id, x: Math.round(ig.x), y: Math.round(ig.y), b: broken ? 1 : 0 });
    this.pushSfx(broken ? 'igloo_break' : 'igloo_melt', null, ig.owner.id);
  }

  // 이글루가 대신 맞는다. 막아 준 양을 돌려준다. who: 지켜 준 사람
  _hurtIgloo(ig, dmg, attacker, x, y, who) {
    const took = Math.min(ig.hp, dmg);
    ig.hp -= dmg;
    if (who) {
      const kept = Math.round(took);
      ig.owner.stats.healingDone += kept; // 막아 준 피해는 치료량 순위에 함께 넣는다
      if (ig.cast) this._logCast(ig.cast, 0, kept, who);
    }
    if (!ig.hitAt || this.time - ig.hitAt > 0.09) {
      ig.hitAt = this.time;
      if (this.eventsQueue.length < MAX_EVENTS_PER_SNAP) this.eventsQueue.push({ k: 'ig_hit', id: ig.id, x: Math.round(x), y: Math.round(y), pid: ig.owner.id, to: attacker && !attacker.isBot ? attacker.id : undefined });
    }
    if (ig.hp <= 0) this._endIgloo(ig, true);
    return took;
  }

  // 이글루 안에 있으면 이글루가 먼저 맞고, 남은 피해를 돌려준다
  _sheltered(t, dmg, attacker) {
    const ig = Supers.shelter(this.igloos, t, attacker, (g) => this._iglooOurs(g, t));
    if (!ig) return dmg;
    const a = attacker ? Math.atan2(attacker.y - ig.y, attacker.x - ig.x) : Math.random() * Math.PI * 2;
    const R = Supers.SNOW.radius;
    return Math.round(dmg - this._hurtIgloo(ig, dmg, attacker, ig.x + Math.cos(a) * R * 0.9, ig.y + Math.sin(a) * R * 0.8, t));
  }

  _updateIgloos(dt) {
    if (!this.igloos.length) return;
    for (const ig of this.igloos) {
      if (ig.dead) continue;
      ig.timer -= dt;
      if (ig.timer <= 0 || (ig.owner.eliminated && this.isBattleRoyale())) { this._endIgloo(ig, false); continue; }
      ig.warm -= dt;
      if (ig.warm > 0) continue;
      ig.warm += 0.5;
      if (!this._has(ig.owner, 'cozy')) continue;
      for (const a of this.players.values()) {
        if (a.eliminated || a.trapped || a.studyBubble || !this._iglooOurs(ig, a) || Math.hypot(a.x - ig.x, a.y - ig.y) > Supers.SNOW.radius) continue;
        this.applyHeal(a, Passives.RULE.cozy * 0.5, ig.owner, ig.cast, false);
      }
    }
    this.igloos = this.igloos.filter((ig) => !ig.dead);
  }

  // ===== 볼트의 로봇 '너트' =====
  // owner(보스는 null)의 공격이 이 로봇에게 통하는지
  _isRobotFoe(owner, rb) {
    if (rb.dead || rb.broken) return false;
    return owner ? this.isPvp() && this._isFoe(owner, rb.owner) : !this.isPvp();
  }

  _landRobot(lb) {
    const owner = lb.owner;
    if (!owner || this.players.get(owner.id) !== owner || (owner.eliminated && this.isBattleRoyale())) return;
    // 한 사람이 1대만 세운다. 새로 세우면 먼저 있던 로봇은 곧바로 터진다
    for (const old of this.robots) if (old.owner === owner) old.timer = Math.min(old.timer, Supers.NUT.replaced);
    const sec = this.isPvp() ? ROBOT.sec : ROBOT.secRaid;
    const robotHp = Math.round(ROBOT.hp * (this._has(owner, 'sturdy') ? Passives.RULE.sturdy : 1));
    this.robots.push({
      id: `rb_${this.nextId++}`, isRobot: true, owner, cast: lb.cast,
      x: lb.targetX, y: lb.targetY, radius: ROBOT.radius, hp: robotHp, maxHp: robotHp,
      timer: sec, maxTimer: sec, fireCd: 0.3, shots: 0, damage: lb.shotDamage, boomDamage: lb.boomDamage, beep: Supers.NUT.count + 1,
      angle: Math.atan2(lb.targetY - lb.startY, lb.targetX - lb.startX), dead: false
    });
    this.eventsQueue.push({ k: 'sup_fx', fk: 'robot_land', pid: owner.id, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius, c: owner.char.color });
    this.pushSfx('sup_imp_volt', null, owner.id);
  }

  // 쇼다운에서 주인이 탈락하면 터지지 않고 돌아간다
  _endRobot(rb) {
    if (rb.dead) return;
    rb.dead = true;
    this.eventsQueue.push({ k: 'rb_end', pid: rb.owner.id, x: Math.round(rb.x), y: Math.round(rb.y), b: 0 });
    this.pushSfx('robot_leave', null, rb.owner.id);
  }

  // 부서진 너트: 멈춰 서서 잠깐 뒤에 약하게 터진다
  _breakRobot(rb) {
    if (rb.dead || rb.broken) return;
    rb.broken = true;
    rb.hp = 0;
    rb.timer = Math.min(rb.timer, Supers.NUT.fuse);
    rb.boomDamage = Math.round(rb.boomDamage * Supers.NUT.brokenMult);
    this.eventsQueue.push({ k: 'rb_end', pid: rb.owner.id, x: Math.round(rb.x), y: Math.round(rb.y), b: 1 });
    this.pushSfx('robot_break', null, rb.owner.id);
  }

  // 시간이 다 된 너트가 둘레의 상대를 휩쓸며 터진다
  _explodeRobot(rb) {
    rb.dead = true;
    const { radius } = Supers.NUT;
    const p = rb.owner;
    this.eventsQueue.push({ k: 'sup_fx', fk: 'nut_boom', pid: p.id, x: Math.round(rb.x), y: Math.round(rb.y), r: radius });
    this.pushSfx('sup_imp_nut', null, p.id);
    this._breakCratesInRadius(rb.x, rb.y, radius * 0.85);
    this._superBlast(p, rb.x, rb.y, radius, rb.boomDamage, rb.cast);
  }

  // 궁극기 폭발: 둥근 범위 안의 상대 모두에게 피해를 준다
  _superBlast(p, x, y, radius, damage, cast) {
    this._blast(p, x, y, radius, damage, { sup: true, cast });
  }

  _blast(p, x, y, radius, damage, info) {
    this._blastRobots(p, x, y, radius, damage);
    const hit = (t, isBossUnit) => {
      if (Math.hypot(t.x - x, t.y - y) > radius + t.radius) return;
      this.applyDamage(t, damage, p, isBossUnit, false, { ...info, angle: Math.atan2(t.y - y, t.x - x) });
    };
    if (this.isPvp()) {
      for (const a of this.players.values()) if (this._isFoe(p, a) && !a.eliminated && !a.trapped && !a.leap && !a.studyBubble) hit(a, false);
    } else {
      if (this.boss && !this.boss.dead) hit(this.boss, true);
      for (const m of this.minions) if (!m.dead) hit(m, true);
    }
  }

  _hurtRobot(rb, dmg, attacker, info = null) {
    if (rb.dead || rb.broken || dmg <= 0 || (this.endDelay && this.isPvp()) || this._isRoyaleTruce()) return;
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
    if (rb.hp <= 0) this._breakRobot(rb);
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
      if (rb.owner.eliminated && this.isBattleRoyale()) { this._endRobot(rb); continue; }
      if (rb.timer <= 0) { this._explodeRobot(rb); continue; }
      const left = Math.ceil(rb.timer);
      if (left < rb.beep) { rb.beep = left; if (!rb.owner.isBot) this.pushSfx(`robot_tick${left}`, rb.owner.id); }
      if (this.stormInset > 14 && (rb.x < edge || rb.x > ww - edge || rb.y < edge || rb.y > wh - edge)) {
        rb.hp -= rb.maxHp * 0.2 * dt;
        if (rb.hp <= 0) this._breakRobot(rb);
      }
      if (rb.broken) continue;
      if (rb.timer <= Supers.NUT.count) {
        // 터질 때가 되면 가까운 상대에게 다가간다
        const t = this._robotTarget(rb);
        const d = t ? Math.hypot(t.x - rb.x, t.y - rb.y) : 0;
        if (t && d > t.radius + rb.radius + 6) {
          const step = Math.min(Supers.NUT.walk * tempo.moveMult * dt, d - t.radius - rb.radius);
          rb.x += ((t.x - rb.x) / d) * step;
          rb.y += ((t.y - rb.y) / d) * step;
          this._resolveTileCollision(rb);
        }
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
    p.volley = null;
    p.hitIds.clear();
    p.healedIds.clear();
    if (this._projPool.length < MAX_PROJECTILES + 40) this._projPool.push(p);
  }

  _spawnProjectile(opts) {
    const bossOrb = !opts.owner && this.boss && this.ladder;
    if (bossOrb) opts.damage = Math.round(opts.damage * this.orbPower);
    if (bossOrb && this.ladder.orbs) this.boss.orbWait = this.ladder.orbs * (TEMPOS[this.settings.tempo] || TEMPOS.calm).bossAttackMult / TEMPOS.calm.bossAttackMult; // 보스가 탄환을 쏠 때마다 다시 센다
    if (opts.owner && !opts.rb) opts.radius = (opts.radius || 9) * (1 + this._card(opts.owner, 'bigshot')); // 큰 탄환 카드 (로봇이 쏜 탄은 그대로)
    // 30명 난전 투사체 폭주 방지: 보스 탄막은 분리 카운트해 우선 보장, 아군 상한 초과 시 봇 탄환부터 정리
    if (opts.team === 'blue') {
      let allyCount = 0;
      let botIdx = -1;
      let anyIdx = -1;
      for (let i = 0; i < this.projectiles.length; i++) {
        const cur = this.projectiles[i];
        if (cur.team === 'blue') {
          allyCount++;
          if (!cur.pierceEnemies) {
            if (anyIdx === -1) anyIdx = i;
            if (botIdx === -1 && cur.owner && cur.owner.isBot) botIdx = i;
          }
        }
      }
      if (allyCount >= MAX_ALLY_PROJECTILES) {
        const evictIdx = botIdx !== -1 ? botIdx : anyIdx;
        if (evictIdx === -1) return;
        const old = this.projectiles[evictIdx];
        this.projectiles.splice(evictIdx, 1);
        this._releaseProjectile(old);
      }
    } else if (this.projectiles.length >= MAX_PROJECTILES + 50) {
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
      proj.grow = opts.grow || 0; proj.least = opts.least || 0; proj.farGain = gain ? opts.farGain || 0 : 0;
      proj.pierceWalls = !!opts.pierceWalls;
      proj.pierceEnemies = !!opts.pierceEnemies; proj.pierceAllies = !!opts.pierceAllies; proj.breaksCrates = !!opts.breaksCrates;
      proj.color = opts.color; proj.glow = opts.glow; proj.superGain = gain; proj.shape = opts.shape || 'orb';
      proj.easing = opts.easing || 'linear';
      proj.cast = opts.cast || null;
      proj.volley = opts.volley || null;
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
        grow: opts.grow || 0, least: opts.least || 0, farGain: gain ? opts.farGain || 0 : 0, // 멀리 갈수록 세지는 탄 (루나)
        pierceWalls: !!opts.pierceWalls,
        pierceEnemies: !!opts.pierceEnemies, pierceAllies: !!opts.pierceAllies, breaksCrates: !!opts.breaksCrates,
        color: opts.color, glow: opts.glow, superGain: gain, shape: opts.shape || 'orb',
        easing: opts.easing || 'linear',
        cast: opts.cast || null,
        volley: opts.volley || null,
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
    if (!isBossUnit && (target.leap || target.studyBubble || target.guardTimer > 0)) return;

    let dmg = amount;
    if (attacker && attacker !== target && target.hp > attacker.hp) dmg = Math.round(dmg * (1 + this._card(attacker, 'giant')));
    // 화력 시너지(2/4세트): 치명타(1.3배) 확률 적용
    let isCrit = false;
    if (attacker && attacker !== target && attacker.deck && (!hitInfo || !hitInfo.rb)) {
      const syn = this._synergy(attacker);
      if (syn.critChance > 0 && Math.random() < syn.critChance) {
        dmg = Math.round(dmg * syn.critMult);
        isCrit = true;
        if (!attacker.isBot && !(attacker.critFltCd > 0)) {
          attacker.critFltCd = 0.7;
          this.pushFloater(target.x, target.y - (target.radius || 22) - 14, '⚔️ 치명타!', '#fb923c', false, [attacker.id]);
        }
      }
    }
    if (!isBossUnit && !bypassShield) {
      if (target.shieldTimer > 0) dmg = Math.round(dmg * 0.45);
      else if (target.buffTimer > 0 || this.teamBuffTimer > 0) dmg = Math.round(dmg * 0.78);
    }
    if (!isBossUnit && !bypassShield && !this.isBattleRoyale()) {
      const wall = this._card(target, 'together');
      if (wall) {
        for (const a of this.players.values()) {
          if (a === target || a.team !== target.team || a.eliminated || a.trapped || Math.hypot(a.x - target.x, a.y - target.y) > Cards.RULE.togetherRange) continue;
          dmg = Math.round(dmg * (1 - wall));
          break;
        }
      }
    }
    if (!isBossUnit && !bypassShield) dmg = Math.round(dmg * (1 - this._guard(target)));
    if (this.isTeamMode() && target.char && target.char.id === 'nabi' && attacker && attacker !== target && Math.hypot(attacker.x - target.x, attacker.y - target.y) < Supers.ROD_TEAM.near) dmg = Math.round(dmg * Supers.ROD_TEAM.hurt);
    // 보스전 나비 근접 방어 보정: 보스/부하 근처에서 받는 피해 18% 감소
    if (!isBossUnit && !bypassShield && !this.isPvp() && target.char && target.char.id === 'nabi') {
      const nearBoss = this.boss && !this.boss.dead && Math.hypot(this.boss.x - target.x, this.boss.y - target.y) <= this.boss.radius + 175;
      const nearMinion = !nearBoss && this.minions.some((m) => !m.dead && Math.hypot(m.x - target.x, m.y - target.y) <= 190);
      if (nearBoss || nearMinion) dmg = Math.round(dmg * 0.82);
    }
    if (dmg > 0 && !isBossUnit && !bypassShield && attacker !== target && this.igloos.length) dmg = this._sheltered(target, dmg, attacker);
    if (dmg <= 0) return;
    if (!isBossUnit && dmg >= target.hp && !target.guardUsed && this._card(target, 'guardian')) {
      // 수호별: 한 판에 한 번 체력 1로 버티고, 숨 돌릴 틈을 잠깐 준다
      target.guardUsed = true;
      target.guardTimer = Cards.RULE.guardSec;
      dmg = Math.max(0, Math.ceil(target.hp) - 1);
      target.hp = dmg + 1;
      this.eventsQueue.push({ k: 'guard', pid: target.id, x: Math.round(target.x), y: Math.round(target.y) });
      this.pushFloater(target.x, target.y - 34, '수호별이 지켜 줬어요!', '#fde047', !target.isBot, [target.id]);
      if (!target.isBot) this.pushSfx('quiz_ok', target.id);
    }

    // 보스전에서 체력이 가득 찬 학생은 보스 공격 한 번에 갇히지 않고 조금 남는다. 같은 순간에 겹쳐 맞은 것도 한 번으로 본다
    if (!isBossUnit && !attacker && this.boss && this.settings.gameMode === 'boss_raid') {
      const keep = Math.ceil(target.maxHp * LAST_STAND.left);
      const now = this.time;
      if (target.hp >= target.maxHp * LAST_STAND.full) target.lastStandAt = now;
      if (Math.abs(now - (target.lastStandAt ?? -9)) < LAST_STAND.sec) dmg = Math.max(0, Math.min(dmg, Math.floor(target.hp - keep)));
      if (dmg <= 0) return;
    }

    if (hitInfo && hitInfo.cast) this._logCast(hitInfo.cast, dmg, 0, target);
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 0.08;
    if (!isBossUnit) target.outOfCombatTimer = 0;
    if (!isBossUnit && target.hp > 0) this._afterHurt(target, dmg);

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
    const isHeavy = bypassShield || isSuper || isCrit || dmg >= 850;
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
      if (target !== this.boss && attacker !== target && this._has(attacker, 'hunter')) attacker.ammo = this._maxAmmo(attacker);
      if (isBossUnit) {
        target.dead = true;
        if (target === this.boss) {
          this.clearedStages += 1;
          if (this.startStage === 1 && this.clearedStages > this.bestRecord.clearedStages) {
            this.bestRecord.clearedStages = this.clearedStages;
            this.bestRecord.reachedStage = Math.max(this.bestRecord.reachedStage, this.bossStage + 1);
          }
          this.projectiles = this.projectiles.filter((p) => p.team === 'blue');
          this.telegraphs = [];
          this.floorAtk = null;
          this.bossMove = null;
          this.bossDefeatTimer = BossFinale.TOTAL;
          this.bossDefeatStep = 0;
          this.bossDefeatClimaxDone = false;
          this.koBannerActive = false;
          this.banner = null;
          this.eventsQueue.push({ k: 'shards', x: Math.round(target.x), y: Math.round(target.y), st: target.spec.patternStyle, n: 6 });
        } else if (attacker) {
          this._gainSuper(attacker, 16);
        }
      } else if (this.isTeamMode()) {
        this._teamKnockOut(target, attacker);
        this._lastBlast(target);
      } else if (this.isBattleRoyale()) {
        target.eliminated = true;
        target.blitzTimer = 0;
        this._pushFall(target, attacker);
        const mate = this._mateOf(target);
        const held = !!mate && !mate.eliminated; // 짝이 버티고 있다
        target.duoWait = held && this._hasRoom() ? DUO.wait : 0;
        if (!held) this._sideOut(target, attacker);
        const canReturn = !target.isBot && !target.away && this.settings.quizEnabled && (this.isDuo() ? target.duoWait > 0
          : !target.comebackUsed && this.royaleTotal >= COMEBACK.people && this.royaleAlive * 2 >= this.royaleTotal && this._hasRoom());
        target.comeback = canReturn ? COMEBACK.open : 0;
        target.comebackUsed = target.comebackUsed || canReturn;
        target.guessLeft = target.isBot || canReturn || held ? 0 : GUESS_SEC;
        target.quizCooldown = 0; // 탈락하면 응원 퀴즈를 바로 풀 수 있다
        target.pendingShots = [];
        target.leap = null;
        target.dash = null;
        target.beam = null;
        target.hook = null;
        this._stopLuna(target);
        if (attacker && attacker.stats && attacker.id !== target.id) {
          attacker.stats.kills = (attacker.stats.kills || 0) + 1;
          if (!attacker.isBot) this.pushSfx('kill_chime', attacker.id);
        }
        this.pushSfx('knockout', target.id);
        this.eventsQueue.push({ k: 'sw', x: Math.round(target.x), y: Math.round(target.y), r: 78, c: '#facc15' });
        this.pushFloater(target.x, target.y - 24, `💥 ${target.name} ${held ? '쓰러짐' : '탈락'}!`, '#fb7185', false, attacker ? [attacker.id, target.id] : [target.id]);

        // 보유 파워 스타 드롭 (1~5개)
        const dropStars = Math.min(5, 1 + Math.floor((target.powerStars || 0) / 2));
        for (let i = 0; i < dropStars; i++) {
          const a = (Math.PI * 2 * i) / dropStars + Math.random() * 0.4;
          const dist = 28 + Math.random() * 34;
          const safe = this._findSafeLanding(target.x, target.y, target.x + Math.cos(a) * dist, target.y + Math.sin(a) * dist, 16);
          this._spawnPowerStar(safe.x, safe.y);
        }

        this._tellOut(target, attacker, canReturn);
        if (this.royaleAlive === 3 && !this.royaleTop3Announced) {
          this.royaleTop3Announced = true;
          this.pushSfx('top3_sting');
          this.showBanner(`🔥 ${this.isDuo() ? '3팀' : '3명'} 남았어요! 독구름이 빨라져요!`, '#facc15', 2.5);
        }
        if (this.royaleAlive <= 1) this._queueEnd(1.7, () => this._endBattleRoyale(false));
        this._lastBlast(target);
      } else {
        target.trapped = true;
        target.trapCount = (target.trapCount || 0) + 1;
        target.rescueNeed = this.players.size >= RESCUE.crowd ? Math.min(RESCUE.max, ((this.ladder && this.ladder.save) || RESCUE.sec) + RESCUE.more * (target.trapCount - 1)) : RESCUE.sec;
        target.blitzTimer = 0;
        target.rescueProgress = 0;
        target.pendingShots = [];
        target.leap = null;
        target.dash = null;
        target.beam = null;
        target.hook = null;
        this._stopLuna(target);
        this.pushSfx('knockout', target.id);
        this.pushFloater(target.x, target.y - 24, '💧 구해줘!', '#38bdf8', false, [target.id]);
        this._lastBlast(target);
        if (this._getAlivePlayers().length === 0 && !(this.boss && this.boss.dead)) {
          this._raidDown();
        }
      }
    }
    if (attacker && !(hitInfo && (hitInfo.rb || hitInfo.fw)) && this._card(attacker, 'firework')) this._countFirework(attacker, target);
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
    if (this._has(healer, 'breeze')) this._haste(target, Passives.RULE.breeze, Passives.RULE.breezeSec);
    if (healer && healer.stats) {
      healer.stats.healingDone += actual;
      if (!(healer.blitzTimer > 0)) this._gainSuper(healer, (charge ? 10 : (this.isPvp() ? 0 : 2)));
    }
    this.pushFloater(target.x, target.y - target.radius, `+${actual}`, '#4ade80', false, healer ? [target.id, healer.id] : [target.id]);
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
      if (p.grow) {
        p.damage = Math.round(Supers.lunaDamage(p.distTraveled, p.range, p.least) * p.grow);
        if (p.farGain && p.distTraveled >= Supers.LUNA.farDist) { p.superGain += p.farGain; p.farGain = 0; }
      }

      if (this.igloos.length && !this._isRoyaleTruce()) {
        const ig = Supers.wallHit(this.igloos, p.x - sx, p.y - sy, p.x, p.y, (g) => (isBR ? p.owner && this._isFoe(p.owner, g.owner) : p.team !== 'blue'));
        if (ig && p.pierceWalls) {
          if (!p.hitIds.has(ig.id)) { p.hitIds.add(ig.id); this._hurtIgloo(ig, p.damage, p.owner, p.x, p.y, ig.owner); }
        } else if (ig) {
          this._hurtIgloo(ig, p.damage, p.owner, p.x, p.y, ig.owner);
          if (p.owner && p.superGain > 0) this._gainSuper(p.owner, p.superGain * 0.5);
          p.dead = true;
          continue;
        }
      }

      const c = Math.floor(p.x / TILE_SIZE);
      const r = Math.floor(p.y / TILE_SIZE);
      const tile = this._getTile(c, r);
      if ((tile === TILE.WALL && !p.pierceWalls) || tile === TILE.CRATE) {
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

      if ((isTeam || this.isDuo()) && p.healAlly > 0 && p.owner) {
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
            this.applyDamage(a, p.damage, p.owner, false, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: isSuperShot(p.shape), cast: p.cast, rb: p.rb });
            this._shotLanded(p, a);
            // 배틀로얄 밸런스: 힐러 '블룸'은 상대 명중 시 꽃잎 흡수 자가 치유(+220)!
            if (!isTeam && p.owner && p.owner.char && p.owner.char.id === 'bloom' && p.healAlly > 0 && !p.owner.eliminated) {
              this.applyHeal(p.owner, Math.round(220 * (1 + this._card(p.owner, 'power'))), p.owner);
            }
            if (p.owner && p.superGain > 0) this._gainSuper(p.owner, p.superGain);
            if (!p.pierceEnemies) { p.dead = true; break; }
          }
        }
        for (const rb of this.robots) {
          if (p.dead || this._isRoyaleTruce()) break;
          if (!this._isRobotFoe(p.owner, rb) || p.hitIds.has(rb.id) || Math.hypot(rb.x - p.x, rb.y - p.y) > rb.radius + p.radius) continue;
          p.hitIds.add(rb.id);
          this._hurtRobot(rb, p.damage, p.owner, { angle: p.angle });
          if (p.superGain > 0) this._gainSuper(p.owner, p.superGain * 0.5);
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
            this.applyDamage(this.boss, p.damage, p.owner, true, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: isSuperShot(p.shape), cast: p.cast, rb: p.rb });
            this._shotLanded(p, this.boss);
            if (p.owner && p.superGain > 0) this._gainSuper(p.owner, p.superGain * 0.65);
            if (!p.pierceEnemies) { p.dead = true; continue; }
          }
        }
        for (const m of this.minions) {
          if (m.dead || p.hitIds.has(m.id)) continue;
          if (Math.hypot(m.x - p.x, m.y - p.y) <= m.radius + p.radius) {
            p.hitIds.add(m.id);
            this.applyDamage(m, p.damage, p.owner, true, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: isSuperShot(p.shape), cast: p.cast, rb: p.rb });
            this._shotLanded(p, m);
            if (p.owner && p.superGain > 0) this._gainSuper(p.owner, p.superGain);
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
                if (lb.owner && lb.superGain) this._gainSuper(lb.owner, lb.superGain);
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
            if (lb.owner && lb.superGain) this._gainSuper(lb.owner, lb.superGain * 0.6);
          }
          for (const m of this.minions) {
            if (!m.dead && Math.hypot(m.x - lb.targetX, m.y - lb.targetY) <= lb.radius + m.radius) {
              this.applyDamage(m, lb.impactDamage, lb.owner, true, false, { sup: lb.isSuper, cast: lb.cast });
            }
          }
          if (lb.isSuper) {
            this.eventsQueue.push({ k: 'sup_fx', fk: lb.king ? 'king_splat' : 'rainbow_splat', pid: lb.owner ? lb.owner.id : null, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius, c: lb.color });
            if (lb.owner && !lb.owner.isBot) this.pushSfx(lb.king ? 'sup_imp_king' : 'sup_imp_popo', lb.owner.id);
          }
          if (this.zones.length >= MAX_ZONES) {
            const oldIdx = this.zones.findIndex((z) => z.kind === 'paint');
            if (oldIdx >= 0) this.zones.splice(oldIdx, 1);
          }
          const zoneSec = lb.zoneDuration * (this._has(lb.owner, 'thick') ? Passives.RULE.thick : 1);
          this.zones.push({ id: `z_${this.nextId++}`, kind: 'paint', owner: lb.owner, x: lb.targetX, y: lb.targetY, radius: lb.radius, dps: lb.zoneDps, cast: lb.cast, color: lb.color, timer: zoneSec, maxTimer: zoneSec, tick: 0.35 });
        } else if (lb.kind === 'robot') {
          this._landRobot(lb);
        } else if (lb.kind === 'geyser') {
          this.eventsQueue.push({ k: 'sup_fx', fk: 'geyser_burst', pid: lb.owner.id, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius });
          this.pushSfx('sup_imp_geyser', null, lb.owner.id);
          this._superBlast(lb.owner, lb.targetX, lb.targetY, lb.radius, lb.impactDamage, lb.cast);
        } else {
          this.eventsQueue.push({ k: 'sup_fx', fk: 'bloom_mandala', pid: lb.owner ? lb.owner.id : null, x: Math.round(lb.targetX), y: Math.round(lb.targetY), r: lb.radius });
          this.pushSfx('sup_imp_bloom', null, lb.owner ? lb.owner.id : null);
          this.zones.push({ id: `z_${this.nextId++}`, kind: 'heal_garden', owner: lb.owner, x: lb.targetX, y: lb.targetY, radius: lb.radius, healPerSec: lb.healPerSec, cast: lb.cast, color: '#f472b6', timer: lb.zoneDuration, maxTimer: lb.zoneDuration, tick: 0.2 });
        }
      }
    }
    this.lobbed = this.lobbed.filter((l) => !l.done);
  }

  // 꽃밭이 끝날 때 꽃이 활짝 피며 안에 있는 우리 편을 한꺼번에 회복시킨다
  _bloomGarden(z) {
    this.eventsQueue.push({ k: 'sup_fx', fk: 'garden_bloom', pid: z.owner ? z.owner.id : null, x: Math.round(z.x), y: Math.round(z.y), r: z.radius });
    this.pushSfx('sup_imp_garden', null, z.owner ? z.owner.id : null);
    for (const a of this.players.values()) {
      if (a.eliminated || a.trapped || a.studyBubble || (this.isPvp() && z.owner && this._isFoe(z.owner, a))) continue;
      if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius) this.applyHeal(a, z.healPerSec * Supers.GARDEN.burst, z.owner, z.cast, false);
    }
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
      if (z.timer <= 0 && z.kind === 'heal_garden') { this._bloomGarden(z); continue; }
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
          const older = this.isPvp() ? [] : this.zones.slice(0, this.zones.indexOf(z)).filter((o) => o.kind === 'heal_garden' && o.timer > 0);
          for (const a of this.players.values()) {
            if (a.eliminated || a.trapped || a.studyBubble) continue;
            // 보스전에서는 꽃밭이 겹쳐도 먼저 깔린 하나만 회복시킨다
            if (older.some((o) => Math.hypot(a.x - o.x, a.y - o.y) <= o.radius + a.radius * 0.5)) continue;
            if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.5) {
              if (!this.isPvp() || !z.owner || !this._isFoe(z.owner, a)) {
                this.applyHeal(a, z.healPerSec * 0.5, z.owner, z.cast, false);
              } else if (!a.leap) {
                // 겨루는 모드의 블룸 꽃밭: 영역 안 상대에게 꽃가루 지속 피해!
                const thorny = this._has(z.owner, 'thorn');
                this.applyDamage(a, 95 + (thorny ? Passives.RULE.thornDamage : 0), z.owner, false, false, z.cast ? { cast: z.cast } : null);
                if (thorny) this._soak(a, Passives.RULE.thorn, 0.6);
              }
            }
          }
          // 보스전의 가시 꽃밭: 보스와 부하도 느려지고 조금씩 다친다
          if (!this.isPvp() && this._has(z.owner, 'thorn')) {
            for (const t of [this.boss, ...this.minions]) {
              if (!t || t.dead || Math.hypot(t.x - z.x, t.y - z.y) > z.radius + t.radius * 0.7) continue;
              this.applyDamage(t, Math.round((95 + Passives.RULE.thornDamage) * this._getDamageMult(z.owner)), z.owner, true, false, z.cast ? { cast: z.cast } : null);
              this._soak(t, Passives.RULE.thorn, 0.6);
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

  // 3단계 지형: 용암 구멍이 때마다 몇 군데씩 예고 뒤에 솟는다
  _updateVents(dt) {
    if (!this.boss || this.boss.dead || this.globalQuiz) return;
    const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    for (const v of Terrain.ventStep(this.terrain, this, dt, this.telegraphs.length > 0 || !!this.floorAtk || !!this.bossMove)) {
      this.telegraphs.push({
        x: v.x, y: v.y, radius: v.r, elapsed: 0, duration: Math.max(MIN_WARN, Terrain.VENT.warn, tempo.telegraphTime),
        damage: Math.round(this.boss.spec.heavyDamage * diff.bossDmgMult * Terrain.VENT.damageMult),
        color: this.boss.spec.attackColor, style: 'lava', icon: '🌋', leaveHazard: true, hazardSec: Terrain.VENT.lava
      });
    }
  }

  // 5단계 지형: 별빛 문에 들어가면 같은 색 문으로 옮겨 간다
  _warp(p, gate) {
    const safe = this._findSafeLanding(gate.to.x, gate.to.y, gate.to.x, gate.to.y, p.radius);
    p.x = safe.x;
    p.y = safe.y;
    this._resolveTileCollision(p);
    this.pushSfx('power_star', p.id);
    for (const g of [gate.from, gate.to]) this.eventsQueue.push({ k: 'sw', x: Math.round(g.x), y: Math.round(g.y), r: 80, c: '#c4b5fd' });
    if (!p.isBot) this.eventsQueue.push({ k: 'warp', to: p.id, x: Math.round(p.x), y: Math.round(p.y) });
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
        if (tg.leaveHazard) this.spawnHazardZone(tg.x, tg.y, Math.round(tg.radius * 0.9), tg.hazardSec || 5.6);
      }
    }
    this.telegraphs = this.telegraphs.filter((tg) => !tg.done);
  }

  // 특별 공격(js/boss_moves.js)에 넘겨주는 경기장 정보
  _moveField() {
    return {
      w: this.worldWidth || WORLD_WIDTH, h: this.worldHeight || WORLD_HEIGHT, tile: TILE_SIZE,
      wall: (c, r) => this._getTile(c, r) === TILE.WALL,
      solid: (c, r) => { const t = this._getTile(c, r); return t === TILE.WALL || t === TILE.CRATE; },
      walkable: (x, y) => this._isWalkable(x, y, 16),
      open: (x, y) => [[0, 0], [-46, 0], [46, 0], [0, -46], [0, 46]].every(([ox, oy]) => this._getTile(Math.floor((x + ox) / TILE_SIZE), Math.floor((y + oy) / TILE_SIZE)) === TILE.FLOOR),
      people: this._getAlivePlayers().filter((p) => !p.studyBubble), n: this.players.size, slow: this.ladder.warn || 1, least: MIN_WARN
    };
  }

  _updateBossMove(dt) {
    const mv = this.bossMove;
    if (!mv) return;
    const b = this.boss;
    if (!b || b.dead || b.stunTimer > 0) { this.bossMove = null; return; } // 기절시키면 사라진다
    const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
    const style = mv.style;
    const damage = Math.round(b.spec.heavyDamage * diff.bossDmgMult * BossMoves.KINDS[style].power);
    if (mv.t < mv.warn) b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, 0.1);
    this._mixWithMove(b, mv, diff);
    for (const ev of BossMoves.step(mv, dt, b, this._moveField())) {
      if (ev.k === 'go') {
        b.windupAnimTimer = 0;
        b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.6);
        this.pushSfx(`bs_${style}_barrage`);
      } else if (ev.k === 'warn') this.pushSfx(`boss_warn_${style}`);
      else if (ev.k === 'lock') { // 비구름이 멈춘 자리에 곧 번개가 친다
        this.telegraphs.push({ x: ev.x, y: ev.y, radius: ev.r, elapsed: 0, duration: ev.sec, damage, color: b.spec.attackColor, style, icon: '⚡', isLightning: true });
      } else {
        this.pushSfx(`bs_${style}_slam`);
        this.eventsQueue.push({ k: 'scorch', x: Math.round(ev.x), y: Math.round(ev.y), r: Math.round(ev.r * 0.72) });
        if (!ev.hurt) continue;
        this.eventsQueue.push({ k: 'sw', x: Math.round(ev.x), y: Math.round(ev.y), r: Math.round(ev.r * 1.15), c: BossMoves.KINDS[style].color });
        for (const a of this.players.values()) {
          if (!a.trapped && !a.leap && !a.studyBubble && Math.hypot(a.x - ev.x, a.y - ev.y) <= ev.r + a.radius * 0.65) this.applyDamage(a, damage, null);
        }
        this._blastRobots(null, ev.x, ev.y, ev.r, damage);
      }
    }
    for (const a of this.players.values()) {
      if (a.trapped || a.leap || a.studyBubble) continue;
      const from = BossMoves.strike(mv, a.id, a);
      if (!from) continue;
      this.applyDamage(a, damage, null);
      if (style === 'lava' || style === 'giant' || a.trapped) continue; // 탄막은 밀쳐 내지 않는다. 계속 피할 수 있어야 한다
      if (style === 'frost') a.slowTimer = Math.max(a.slowTimer, 1.0);
      const ang = Math.atan2(a.y - from.y, a.x - from.x);
      const far = style === 'frost' ? 84 : 56;
      const safe = this._findSafeLanding(a.x, a.y, a.x + Math.cos(ang) * far, a.y + Math.sin(ang) * far, a.radius);
      a.knockback = { sx: a.x, sy: a.y, tx: safe.x, ty: safe.y, el: 0, dur: 0.3, ah: 45 };
    }
    for (const rb of [...this.robots]) if (BossMoves.strike(mv, rb.id, rb)) this._hurtRobot(rb, damage, null);
    if (mv.done) this.bossMove = null;
  }

  _updateFloorAttack(dt) {
    const atk = this.floorAtk;
    if (!atk) return;
    const b = this.boss;
    if (!b || b.dead || b.stunTimer > 0) { this.floorAtk = null; return; } // 기절시키면 남은 박자가 사라진다
    const now = FloorAttacks.step(atk, dt);
    if (now === 'end') { this.floorAtk = null; return; }
    if (now === 'next' && FloorAttacks.speaks(atk)) {
      this.pushSfx(`boss_warn_${atk.style}`);
      this.showBanner(FloorAttacks.banner(atk), b.spec.strokeColor, 1.8, { dodge: true });
    }
    if (!atk.fired) { b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, 0.1); return; }
    if (now !== 'fire' && !atk.arms) return;
    b.windupAnimTimer = 0;
    b.castAnimTimer = Math.max(b.castAnimTimer || 0, FloorAttacks.FLASH);
    if (now !== 'spin') this.pushSfx(`bs_${atk.style}_beam`);
    if (now === 'buzz' && b.phase >= 2) { // 체력이 줄면 도는 동안 학생이 있던 자리에 벼락도 떨어진다. 계속 달리면 맞지 않는다
      const run = this._getAlivePlayers().sort(() => Math.random() - 0.5).slice(0, 2 + Math.max(0, Math.floor((this.players.size - 8) / 2)));
      for (const a of run) this.telegraphs.push({ x: a.x, y: a.y, radius: 62, elapsed: 0, duration: 1.1, damage: atk.damage, color: b.spec.attackColor, style: 'giant', icon: '⚡', isLightning: true });
    }
    if (now === 'fire' && atk.ring) { // 사람이 많으면 교차 번개가 칠 때마다 보스에게서 탄환도 사방으로 나간다
      const tempo = TEMPOS[this.settings.tempo] || TEMPOS.calm;
      const diff = DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES.normal;
      b.spiralAngle += 0.2;
      for (let i = 0; i < atk.ring; i++) {
        const ang = b.spiralAngle + Math.PI * 2 * i / atk.ring;
        this._spawnProjectile({
          owner: null, team: 'red', x: b.x + Math.cos(ang) * (b.radius - 6), y: b.y + Math.sin(ang) * (b.radius - 6),
          angle: ang, speed: (255 + b.phase * 24) * tempo.bulletMult * FloorAttacks.PACE.orb, range: 650, radius: 12, damage: Math.round(b.spec.baseDamage * diff.bossDmgMult),
          color: b.spec.attackColor, glow: b.spec.attackGlow, shape: 'boss_giant', easing: 'in'
        });
      }
    }
    if (now === 'fire') this.eventsQueue.push({ k: 'floor', x: Math.round(atk.x), y: Math.round(atk.y), st: atk.style, ax: atk.axis, tn: atk.turn, bs: atk.base, ar: atk.arms, bm: atk.beams });
    for (const a of this.players.values()) {
      if (!a.trapped && !a.leap && !a.studyBubble && FloorAttacks.strikes(atk, a.id, a)) this.applyDamage(a, atk.damage, null);
    }
    for (const rb of this.robots) if (FloorAttacks.strikes(atk, rb.id, rb)) this._hurtRobot(rb, atk.damage, null);
  }

  // 별빛 난사를 시작한다. quiet: 피버처럼 여러 명이 한꺼번에 받아 따로 알리지 않을 때
  _startBlitz(p, sec = BLITZ.sec, quiet = false) {
    p.blitzTimer = Math.max(p.blitzTimer || 0, sec);
    p.fireCooldown = 0;
    this.eventsQueue.push({ k: 'sw', x: Math.round(p.x), y: Math.round(p.y), r: 104, c: '#fde047', gp: p.id });
    if (quiet) return;
    this.pushFloater(p.x, p.y - 34, `💫 ${p.name} 별빛 난사!`, '#fef08a', true, [p.id]);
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
      f.x = Math.round((this.worldWidth || WORLD_WIDTH) / 2 + side * (this.isZoneMode() ? ZONE.feverShift : FEVER.shift));
      f.y = Math.round((this.worldHeight || WORLD_HEIGHT) / 2);
      const where = side ? `${TEAM_NAMES[side > 0 ? 'red' : 'blue']} 쪽에` : '가운데에';
      this.showBanner(`🌟 ${FEVER.warn}초 뒤 ${where} 피버 별!`, '#fde047', 2.6);
      this.pushSfx('fever_warn');
      this._pickFeverRunners();
    }
    if (f.wait <= 0) {
      f.wait = (f.extra && f.extra > 0) ? (this.isTeamMode() ? 42 : 30) : null;
      if (f.extra && f.extra > 0) f.extra -= 1;
      const { x, y } = f;
      this.pickups.push({ id: `pk_${this.nextId++}`, x, y, kind: 'fever_star', life: FEVER.life });
      this.eventsQueue.push({ k: 'sw', x, y, r: 150, c: '#fde047' });
      this.pushSfx('fever_drop');
      this.showBanner(this.isTeamMode() ? '🌟 피버 별! 먼저 잡으면 팀 모두 난사!' : '🌟 피버 별! 먼저 잡으면 별빛 난사!', '#fde047', 2.4);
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
      this.pushFloater(p.x, p.y - 34, `🌟 ${p.name} 피버!`, '#fef08a', true, [p.id]);
      this.showBanner(`🌟 ${p.name}, 피버 별빛 난사!`, '#fde047', 2.4);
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
    this.showBanner(`🌟 ${TEAM_NAMES[p.team]} ${behind ? '역전 피버' : '피버'}! 모두 난사!`, TEAM_COLORS[p.team], 2.6);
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
    if (attacker && this.isBattleRoyale()) dmg = Math.round(dmg * (ROYALE_CRATE[attacker.char.id] || 1) * (1 + this._card(attacker, 'crate')));
    const key = `${c},${r}`;
    let info = this.crateHpMap.get(key);
    if (!info) {
      info = { hp: 2800, maxHp: 2800 };
      this.crateHpMap.set(key, info);
    }
    const cx = Math.round((c + 0.5) * TILE_SIZE);
    const cy = Math.round((r + 0.5) * TILE_SIZE);
    info.hp = Math.max(0, info.hp - dmg);
    this._cratesSync = Math.max(this._cratesSync, 2);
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
    const lootRain = this.settings.mutator === 'loot_rain';
    const hasBloom = !isBR && [...this.players.values()].some((a) => a.char && a.char.id === 'bloom');
    const cap = (this.isTeamMode() ? 4 : (isBR ? 6 : 3)) * (lootRain ? 2 : 1);
    if (this.pickupTimer <= 0 && nonStarCount < cap) {
      let nextCd = isBR ? (7.5 + Math.random() * 2.5) : (10.5 + Math.random() * 3.5);
      if (!isBR && !hasBloom) nextCd *= 0.75; // 블룸 없는 조합 회복 열매 보정 (등장 주기 25% 단축)
      if (lootRain) nextCd *= 0.5;
      this.pickupTimer = nextCd;
      const pad = TILE_SIZE * 2.4 + this.stormInset;
      for (let tries = 0; tries < 14; tries++) {
        const px = pad + Math.random() * Math.max(80, ww - pad * 2);
        const py = pad + Math.random() * Math.max(80, wh - pad * 2);
        if (!this._isWalkable(px, py, 22)) continue;
        if (this.boss && !this.boss.dead && Math.hypot(px - this.boss.x, py - this.boss.y) < 190) continue;
        if (isBR) {
          this._spawnRoyaleSupplyItem(px, py);
        } else {
          const healChance = hasBloom ? 0.55 : 0.72;
          const kind = Math.random() < BLITZ.chance ? 'star_blitz' : (Math.random() < healChance ? 'heal_berry' : 'super_star');
          this.pickups.push({ id: `pk_${this.nextId++}`, x: Math.round(px), y: Math.round(py), kind, life: 20.0 });
          this.pushFloater(px, py - 24, { heal_berry: '❤️ 회복 열매!', super_star: '⚡ 궁극기 별!', star_blitz: '💫 별빛 난사!' }[kind], kind === 'heal_berry' ? '#86efac' : '#fef08a', false, []);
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
        const magnet = pk.kind === 'fever_star' || pk.kind === 'power_star' || pk.kind === 'star' ? 0 : this._card(a, 'magnet'); // 승부를 가르는 별은 직접 가서 줍는다
        if (dist < magnet && dist > 1) {
          pk.x = Math.round(pk.x + (dx / dist) * 300 * dt);
          pk.y = Math.round(pk.y + (dy / dist) * 300 * dt);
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
            this.pushFloater(pk.x, pk.y - 26, `⭐ ${a.name} 파워 UP! (Lv.${a.powerStars})`, '#fef08a', !a.isBot, [a.id]);
            this.pushSfx('power_star', a.id, a.id);
          } else if (pk.kind === 'star_blitz') {
            this._startBlitz(a);
          } else if (pk.kind === 'fever_star') {
            this._takeFeverStar(a);
          } else if (pk.kind === 'speed_boots') {
            a.speedBuffTimer = Math.max(a.speedBuffTimer || 0, 7.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 80, c: '#38bdf8', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `⚡ ${a.name} 질주 부츠!`, '#7dd3fc', !a.isBot, [a.id]);
            this.pushSfx('buff_speed_boots', a.id, a.id);
          } else if (pk.kind === 'golden_shield') {
            a.shieldTimer = Math.max(a.shieldTimer || 0, 7.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 82, c: '#facc15', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `🛡️ ${a.name} 황금 방패!`, '#fef08a', !a.isBot, [a.id]);
            this.pushSfx('buff_golden_shield', a.id, a.id);
          } else if (pk.kind === 'power_fury') {
            a.furyBuffTimer = Math.max(a.furyBuffTimer || 0, 7.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 84, c: '#fb7185', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `🔥 ${a.name} 광폭 물약!`, '#fda4af', !a.isBot, [a.id]);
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
            this.pushFloater(pk.x, pk.y - 26, `❤️ ${a.name} 회복 열매!`, '#86efac', false, [a.id]);
            this.pushSfx(`pickup_${pk.kind}`, isBR ? a.id : null, a.id);
          } else {
            this._gainSuper(a, 65, true);
            a.buffTimer = Math.max(a.buffTimer, 4.5);
            this.eventsQueue.push({ k: 'sw', x: pk.x, y: pk.y, r: 110, c: '#facc15', gp: a.id });
            this.pushFloater(pk.x, pk.y - 26, `⚡ ${a.name} 궁극기 별!`, '#fef08a', false, [a.id]);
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
          this._cratesSync = Math.max(this._cratesSync, 2);
          const cx = Math.round((c + 0.5) * TILE_SIZE);
          const cy = Math.round((r + 0.5) * TILE_SIZE);
          this.eventsQueue.push({ k: 'crate', x: cx, y: cy });
          if (this.isBattleRoyale()) this._spawnPowerStar(cx, cy);
        }
      }
    }
  }

  // dodge: 피하라는 알림. 떠 있는 동안에는 다른 알림이 덮지 못하고 끝난 뒤에 나온다
  // who: 이 학생과 교사에게만 보이는 알림의 id
  showBanner(text, color = '#f59e0b', dur = 2.3, { dodge = false, who } = {}) {
    const next = { text, color, timer: dur, dodge, who, at: this.time };
    if (this.banner && this.banner.dodge && !dodge) this.banner.next = next;
    else this.banner = next;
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

  // who: 이 글자를 볼 학생들의 id. 없으면 모두에게 보이고, 교사 화면에는 늘 보인다
  pushFloater(x, y, text, color, isBig = false, who = undefined) {
    if (this.eventsQueue.length < 44) {
      this.eventsQueue.push({ k: 'flt', x: Math.round(x), y: Math.round(y), t: text, c: color, bg: isBig ? 1 : 0, o: who });
    }
  }

  _endBattleRoyale(byTimeout = false) {
    this.state = 'ended';
    this.globalQuiz = null;
    this.stageVote = null;
    this.endDelay = null;
    for (const p of this.players.values()) { p.studyBubble = false; p.activePersonalQuiz = null; }
    const list = Array.from(this.players.values());
    // 남은 사람들의 순서를 정한다: 스타가 많은 쪽, 같으면 체력이 많은 쪽. 2인 쇼다운은 짝의 것을 더한다
    const duo = this.isDuo();
    const sides = new Map();
    for (const p of list) {
      if (p.placement > 0 || (duo && !p.duo) || (!duo && p.eliminated)) continue;
      const key = duo ? p.duo : p.id;
      if (!sides.has(key)) sides.set(key, []);
      sides.get(key).push(p);
    }
    const sum = (side, fn) => side.reduce((n, p) => n + (fn(p) || 0), 0);
    const left = [...sides.values()].sort((a, b) => sum(b, (p) => p.powerStars) - sum(a, (p) => p.powerStars) || sum(b, (p) => (p.eliminated ? 0 : p.hp)) - sum(a, (p) => (p.eliminated ? 0 : p.hp)));
    left.forEach((side, i) => side.forEach((p) => { p.placement = i + 1; }));
    if (!left.length) { // 마지막에 함께 쓰러졌다
      const top = Math.min(...list.map((p) => p.placement || 99));
      list.filter((p) => p.placement === top).forEach((p) => { p.placement = 1; });
    }
    const champions = list.filter((p) => p.placement === 1).sort((a, b) => a.isBot - b.isBot);
    const champion = champions[0];
    const champNames = champions.map((p) => p.name).join(' · ');
    const champStars = sum(champions, (p) => p.powerStars);

    const topBy = (fn) => {
      let best = null, val = 0;
      for (const a of list) { const v = fn(a); if (v > val) { val = v; best = a; } }
      return best ? { actor: best, value: val } : null;
    };

    const badges = [];
    if (champion) {
      badges.push({
        icon: '🏆', title: '별빛 쇼다운 챔피언',
        winner: champNames, charEmoji: champion.char.emoji,
        detail: `${duo ? '최후의 한 팀' : '최후의 1인'} · 파워 스타 ⭐ ${champStars}개!`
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
        ? (byTimeout ? `⏰ 시간 종료! [${champNames}] ${duo ? '팀이' : '학생이'} 최다 파워 스타로 우승했어요!` : `🏆 대단해요! [${champNames}] ${duo ? `팀이 ${this.royaleTotal}팀 중 마지막까지 남았어요!` : `학생이 ${list.length}명 중 최후의 1인에 올랐어요!`}`)
        : '🏆 별빛 쇼다운 경기가 종료되었습니다!',
      playerCount: list.length,
      duo,
      teamCount: duo ? this.royaleTotal : undefined,
      places: Object.fromEntries(list.filter((p) => p.placement > 0).map((p) => [p.id, p.placement])),
      championName: champNames,
      champions: champions.map((p) => ({ id: p.id, name: p.name, charId: p.char.id })),
      championEmoji: champion ? champion.char.emoji : '🏆',
      championStars: champStars,
      clearedStages: 0,
      reachedStage: 1,
      bossName: '',
      bossShieldBreaks: 0,
      bestRecord: this.bestRecord,
      badges
    };
    this.result.stats = this._contribution(true);
    this._awardCards();
    this._finalizeMatchReports();
    this.cb.broadcast({ type: 'match_ended', result: this.result });
    this._sendAllCards();
    this.broadcastLobby();
  }

  _endMatch(victory, subtitle) {
    this.state = 'ended';
    this.globalQuiz = null;
    this.stageVote = null;
    this.endDelay = null;
    this.chance = null;
    this.bossIntroTimer = 0;
    this.bossIntroManual = true;
    this.bossIntroInfo = null;
    for (const p of this.players.values()) { p.studyBubble = false; p.activePersonalQuiz = null; }
    if (this.startStage === 1 && (this.clearedStages > this.bestRecord.clearedStages || (this.clearedStages === this.bestRecord.clearedStages && this.bossStage > this.bestRecord.reachedStage))) { // 중간 단계부터 시작한 경기는 기록에 넣지 않는다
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
      clearedStages: this.clearedStages > 0 ? this.startStage - 1 + this.clearedStages : 0,
      reachedStage: this.bossStage,
      retryStage: Math.min(6, this.startStage + this.clearedStages), // 다음에 도전할 단계
      bossName: this.boss ? this.boss.spec.name : '',
      bossShieldBreaks: this.bossShieldBreaks,
      bestRecord: this.bestRecord,
      badges
    };
    this.result.stats = this._contribution(true);
    this._awardCards();
    this._finalizeMatchReports();
    this.cb.broadcast({ type: 'match_ended', result: this.result });
    this._sendAllCards();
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

  drainIdleQueues() {
    if (this.eventsQueue.length > 0) this.eventsQueue = [];
    if (this.castDirty.size > 0) this.castDirty.clear();
  }

  // 16.7Hz 초경량 스냅샷 번들 생성 (학생 30명 Wi-Fi + Render 월 100GB 절감 + PvP 수풀 은신 서버 필터링!)
  getSnapshotBundle() {
    const isBR = this.isBattleRoyale();
    const isTeam = this.isTeamMode();
    const isPvp = isBR || isTeam;
    const snapSeq = this.snapCount++;
    const includeCrates = this._cratesSync > 0 || snapSeq % 15 === 0;
    const includeBossSpec = this._bossSpecSync > 0 || snapSeq % 15 === 0;

    const buildCrates = () => {
      const crates = [];
      if (isBR || isTeam) {
        for (const [k, info] of this.crateHpMap.entries()) {
          const [c, r] = k.split(',').map(Number);
          crates.push([c, r, Math.ceil(info.hp), info.maxHp]);
        }
      } else {
        const snapRows = this.mapRows || MAP_ROWS;
        const snapCols = this.mapCols || MAP_COLS;
        for (let r = 0; r < snapRows; r++) {
          for (let c = 0; c < snapCols; c++) {
            if (this.grid[r] && this.grid[r][c] === TILE.CRATE) crates.push([c, r]);
          }
        }
      }
      return crates;
    };
    const cratesNow = includeCrates ? buildCrates() : undefined;
    let cratesFullCache = cratesNow;
    const getCratesFull = () => {
      if (!cratesFullCache) cratesFullCache = buildCrates();
      return cratesFullCache;
    };
    if (this._cratesSync > 0) this._cratesSync -= 1;

    const recalcSpot = snapSeq % 4 === 0; // _superSpot 레이캐스트를 4Hz로 완화해 Render 0.1 vCPU 부하 75% 절감
    const players = [];
    const playerEntries = [];
    for (const p of this.players.values()) {
      const row = {
        id: p.id, n: p.name, ch: p.char.id,
        x: Math.round(p.x), y: Math.round(p.y),
        a: toDeg(p.aimAngle),
        hp: Math.ceil(p.hp), mhp: p.maxHp,
        am: Math.round(p.ammo * 100), sp: Math.floor(p.superCharge)
      };
      // 값이 0/거짓인 필드는 생략해 스냅샷 JSON 크기를 대폭 줄인다 (클라이언트 hydrateSnap이 복원)
      const zInt = Math.round(p.z);
      if (zInt) row.z = zInt;
      if (p.trapped) {
        row.tr = 1;
        const rp = Math.round(p.rescueProgress * 100);
        if (rp) row.rp = rp;
        if (p.rescueNeed > RESCUE.sec) row.rn = p.rescueNeed;
      }
      if (p.studyBubble) row.sb = 1;
      const qc = Math.ceil(p.quizCooldown);
      if (qc > 0) row.qc = qc;
      if (p.shieldTimer > 0) row.sh = Math.ceil(p.shieldTimer * 10);
      if (p.buffTimer > 0 || this.teamBuffTimer > 0) row.bf = 1;
      if (p.speedBuffTimer > 0) row.spb = Math.ceil(p.speedBuffTimer * 10);
      if (p.furyBuffTimer > 0) row.frb = Math.ceil(p.furyBuffTimer * 10);
      if (p.blitzTimer > 0) row.bz = Math.ceil(p.blitzTimer * 10);
      if (p.wasRegening) row.rg = 1;
      if (p.isBot) row.bot = 1;
      if (p.inBush) row.ib = 1;
      if ((p.revealTimer || 0) > 0) row.rv = 1;
      if (p.animState) row.an = p.animState;
      if (p.powerStars) row.ps = p.powerStars;
      if (p.eliminated) {
        row.el = 1;
        if (isBR && p.placement) row.pc = p.placement;
        if (isBR && (p.comeback > 0 || p.comebackQuiz)) row.cb = 1;
        if (p.duoWait > 0) row.dw = Math.ceil(p.duoWait);
      }
      if (p.stats.kills) row.kl = p.stats.kills;
      if (p.duo && isBR) row.du = p.duo;
      if (p.emoteAt && !p.eliminated && Date.now() - p.emoteAt < EMOTE.show * 1000) row.em = p.emote;

      const pf = (p.hasteTimer > 0 ? 1 : 0) | (this._guard(p) ? 2 : 0) | (p.soakTimer > 0 ? 4 : 0) | (p.readyTimer > 0 || (p.lastReady && p.ammo >= 1 && p.ammo < 2 && this._card(p, 'lastshot')) || (p.twinCount === Cards.RULE.twinEvery - 1 && this._card(p, 'twin')) || this._moonReady(p) ? 8 : 0);
      if (pf && !p.trapped && !p.eliminated) row.pf = pf;
      if (this._maxAmmo(p) > 3) row.am4 = 1;
      if (p.deck.today) row.td = 1;
      if (p.title) row.tl = p.title;
      if ((p.quizStreak || 0) >= 2) row.qk = p.quizStreak;
      if (this._card(p, 'orbit') && !p.trapped && !p.eliminated && !p.studyBubble && !p.leap) row.ob = ((toDeg(this._orbitAngle(p)) % 360) + 360) % 360;
      if (p.guessLeft > 0 && !p.guess) row.gq = Math.ceil(p.guessLeft);
      if (p.guess) row.gu = p.guess;
      if (p.guardTimer > 0) row.gt = 1;
      if (p.hook && !p.studyBubble) row.hk = [p.hook.phase, toDeg(p.hook.angle), Math.round(p.hook.x), Math.round(p.hook.y), p.hook.friend && p.hook.friend.knockback ? p.hook.friend.id : 0];
      if (p.lunaCast) row.ln = toDeg(p.lunaCast.angle); // 유성이 날아갈 길
      if (p.beam) row.bm = [toDeg(p.beam.angle), Math.round(p.beam.len)];
      if (isTeam) {
        row.tm = p.team === 'red' ? 2 : 1;
        if (p.gems) row.gs = p.gems;
        if (this.crowns.includes(p.id)) row.kg = this._crownBounty();
        if (p.eliminated) row.rs = Math.max(1, Math.ceil(p.respawnTimer));
      }
      if (p.leap) row.lt = [Math.round(p.leap.targetX), Math.round(p.leap.targetY)];
      if (!p.isBot) {
        const far = this._card(p, 'reach');
        if (far) row.rx = Math.round(far * 100);
        if (p.inCt) row.ak = Math.round(p.inCt + p.inAge * 1000);
        if (p.curSpeed) row.sv = Math.round(p.curSpeed);
        if (this.boss && p.slowTimer > 0) row.sl = 1;
        if (p.superCharge >= 100 && Supers.PLACED[p.char.id] && !p.trapped && !p.eliminated && !p.studyBubble) {
          if (recalcSpot || !p._lastSuperSpot) p._lastSuperSpot = this._superSpot(p);
          const at = p._lastSuperSpot;
          row.ss = [Math.round(at.x - p.x), Math.round(at.y - p.y)];
        } else {
          p._lastSuperSpot = null;
        }
        if (p.leap || p.dash || p.knockback || p.backstep) row.fm = 1;
      }
      players.push(row);
      if (isPvp) playerEntries.push({ p, json: JSON.stringify(row) });
    }

    const bossSpecObj = this.boss ? {
      patternStyle: this.boss.spec.patternStyle, id: this.boss.spec.id,
      name: this.boss.spec.name, emoji: this.boss.spec.emoji,
      bodyColor: this.boss.spec.bodyColor, strokeColor: this.boss.spec.strokeColor,
      phase2Aura: this.boss.spec.phase2Aura || null
    } : null;
    const makeBoss = (withSpec) => (this.boss ? {
      x: Math.round(this.boss.x), y: Math.round(this.boss.y), r: Math.round(this.boss.radius),
      hp: Math.ceil(this.boss.hp), mhp: this.boss.maxHp, ph: this.boss.phase,
      st: Math.round(this.boss.stunTimer * 10),
      an: this.boss.animState || 0,
      dead: this.boss.dead ? 1 : 0, bob: Math.round(this.boss.bobPhase * 100),
      spec: withSpec ? bossSpecObj : undefined,
      chg: this.boss.charge ? BossCharge.pack(this.boss.charge) : null
    } : null);
    if (this._bossSpecSync > 0) this._bossSpecSync -= 1;

    for (const c of this.castDirty) this.eventsQueue.push({ k: 'cast', to: c.to, id: c.id, d: c.dmg, h: c.heal, n: c.hits.size, g: c.guard });
    this.castDirty.clear();
    const events = this.eventsQueue.length > 56 ? this.eventsQueue.slice(0, 56) : this.eventsQueue;
    this.eventsQueue = [];
    this._tickHitByAttacker.clear();
    this._tickBotBossSw = null;

    // 교사 전자칠판 실시간 중계 보드용 초경량 TOP 순위 요약 (교사에게만 전송!)
    const pArr = Array.from(this.players.values());
    const topList = (fn, lim) => pArr
      .map((p) => ({ n: p.name, ch: p.char.id, v: fn(p), tm: isTeam ? (p.team === 'red' ? 2 : 1) : undefined }))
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
      team: this.settings.gameMode === 'team_star' ? 'star' : (this.isZoneMode() ? 'zone' : 'kill'),
      zones: this.isZoneMode() ? topList((p) => Math.round(p.stats.zoneTime || 0), 3) : undefined,
      stars: topList((p) => p.stats.starsCollected || 0, 3),
      kills: topList((p) => p.stats.kills || 0, 3),
      dmg: topList((p) => p.stats.damageDealt, 3),
      heal: topList((p) => p.stats.healingDone, 2),
      tr: 0,
      sb: pArr.filter((p) => p.studyBubble).length
    } : {
      dmg: topList((p) => p.stats.damageDealt, 3),
      heal: topList((p) => p.stats.healingDone, 3),
      rsc: topList((p) => p.stats.rescues, 2),
      qz: topList((p) => p.stats.quizzesSolved, 2),
      tr: pArr.filter((p) => p.trapped).length,
      sb: pArr.filter((p) => p.studyBubble).length
    };

    const ranks = !isBR && snapSeq % 8 === 0 ? this._contribution() : undefined;
    const scores = isTeam ? this._getTeamScores() : null;
    const ownerTeam = (o) => (isTeam && o ? (o.team === 'red' ? 2 : 1) : undefined);

    // 투사체 팔레트 압축: 반복되는 색상·모양 문자열을 인덱스 1바이트로 치환 (투사체 패킷 65%+ 절감!)
    const pal = [];
    const palMap = new Map();
    const palIdx = (val) => {
      const s = val || '';
      let i = palMap.get(s);
      if (i === undefined) { i = pal.length; pal.push(s); palMap.set(s, i); }
      return i;
    };
    const prTuples = this.projectiles.map((p) => [
      p.id, Math.round(p.x), Math.round(p.y), toDeg(p.angle), Math.round(p.radius),
      palIdx(p.color), palIdx(p.glow), palIdx(p.shape),
      ownerTeam(p.owner) || (p.team === 'blue' ? 1 : 0),
      p.ownerId || 0,
      Math.round(Math.min(1, p.distTraveled / Math.max(1, p.range)) * 100)
    ]);

    const common = {
      type: 'snap',
      angDeg: 1,
      gm: isBR ? 'br' : (isTeam ? 'team' : 'raid'),
      rk: ranks,
      tw: isTeam ? {
        k: this.settings.gameMode === 'team_star' ? 'star' : (this.isZoneMode() ? 'zone' : 'kill'),
        b: scores.blue, r: scores.red, g: this.teamGoal,
        ct: this.teamCount.team ? (this.teamCount.team === 'red' ? 2 : 1) : 0,
        cs: Math.ceil(this.teamCount.left),
        fp: this.finalRush ? (this.isZoneMode() ? ZONE.finalMult * 10 : KILL_FINAL_POINTS) : 0,
        ot: this.zoneOver > 0 ? Math.ceil(this.zoneOver) : undefined, // 거점 점령전의 연장전
        w: this.isZoneMode() && this.zoneWin ? this.zoneWin : undefined,
        zn: this.isZoneMode() ? this.captureZones.map((z) => [z.x, z.y, z.r, Math.floor(z.blue / z.cap * 100), Math.floor(z.red / z.cap * 100), z.state]) : undefined,
        mp: Math.round((1 - Math.max(0, this.starTimer) / this._starInterval()) * 100)
      } : undefined,
      du: this.isDuo() ? 1 : undefined,
      ra: isBR ? this.royaleAlive : undefined,
      rt: isBR ? this.royaleTotal : undefined,
      gd: isBR ? Math.ceil(this.royaleGasDelay) : undefined,
      cd: this.startCountdown > 0 ? Math.round(this.startCountdown * 100) : undefined,
      tc: this.royaleTruce > 0 ? Math.ceil(this.royaleTruce) : undefined,
      st: this.state,
      t: Math.round(this.time * 100),
      tl: Math.ceil(this.timeLeft),
      stg: this.bossStage,
      trm: this.pvpTerrainStage || undefined,
      mut: this.settings.mutator && this.settings.mutator !== 'none' ? this.settings.mutator : undefined,
      cf: !isPvp && this.settings.quizEnabled && this.classFever ? [this.classFever.cur, this.classFever.need] : undefined,
      rq: !isBR && !isTeam && this.chance ? (this.chance.last ? 2 : 1) : undefined,
      pb: this.teamPowerBonus ? Math.round(this.teamPowerBonus * 100) : undefined,
      tb: this.teamBuffTimer > 0 ? Math.ceil(this.teamBuffTimer) : undefined,
      uf: this.ultFlash > 0 ? Math.round(this.ultFlash * 100) : undefined,
      si: this.stormInset > 0 ? Math.round(this.stormInset) : undefined,
      df: this.bossDefeatTimer > 0 ? Math.round(this.bossDefeatTimer * 100) : undefined,
      dc: this.bossDefeatClimaxDone ? 1 : undefined,
      ko: this.koBannerActive ? 1 : undefined,
      bn: this.banner ? { t: this.banner.text, c: this.banner.color, o: this.banner.who } : undefined,
      fw: this.fever && this.fever.wait !== null && this.fever.wait <= FEVER.warn ? [Math.round(this.fever.wait * 10), this.fever.x, this.fever.y] : undefined,
      pal: pal.length ? pal : undefined,
      prT: prTuples.length ? prTuples : undefined,
      mn: this.minions.length ? this.minions.map((m) => ({ id: m.id, x: Math.round(m.x), y: Math.round(m.y), r: Math.round(m.radius), hp: Math.ceil(m.hp), mhp: m.maxHp, c: m.color, s: m.stroke })) : undefined,
      lb: this.lobbed.length ? this.lobbed.map((l) => ({ sx: Math.round(l.startX), sy: Math.round(l.startY), tx: Math.round(l.targetX), ty: Math.round(l.targetY), p: Math.round(Math.min(1, l.elapsed / l.duration) * 100), ah: Math.round(l.arcHeight), r: Math.round(l.radius), c: l.color, k: l.kind, kg: l.king ? 1 : undefined, ow: l.owner ? l.owner.id : null, tm: ownerTeam(l.owner) })) : undefined,
      rb: this.robots.length ? this.robots.map((r) => ({
        id: r.id, x: Math.round(r.x), y: Math.round(r.y), a: toDeg(r.angle), n: r.shots,
        h: r.broken ? 0 : Math.max(1, Math.round((r.hp / r.maxHp) * 100)), l: Math.round((r.timer / r.maxTimer) * 100), t: r.timer <= Supers.NUT.count ? Math.ceil(r.timer * 10) : undefined, ow: r.owner.id, tm: ownerTeam(r.owner)
      })) : undefined,
      ig: this.igloos.length ? this.igloos.map((g) => ({ id: g.id, x: Math.round(g.x), y: Math.round(g.y), h: Math.max(1, Math.round((g.hp / g.maxHp) * 100)), l: Math.round(g.timer * 10), ow: g.owner.id, tm: ownerTeam(g.owner) })) : undefined,
      zn: this.zones.length ? this.zones.map((z) => ({ x: Math.round(z.x), y: Math.round(z.y), r: Math.round(z.radius), c: z.color, k: z.kind, st: z.style || '', ic: z.icon || '', a: z.kind === 'heal_garden' ? 100 : Math.round(Math.min(1, z.timer / 0.6) * 100), bd: z.kind === 'heal_garden' && z.timer < Supers.GARDEN.warn ? Math.round((1 - z.timer / Supers.GARDEN.warn) * 100) : undefined, ow: z.owner ? z.owner.id : null, tm: ownerTeam(z.owner) })) : undefined,
      tg: this.telegraphs.length ? this.telegraphs.map((tg) => ({ x: Math.round(tg.x), y: Math.round(tg.y), r: Math.round(tg.radius), p: Math.round(Math.min(1, tg.elapsed / tg.duration) * 100), ic: tg.icon })) : undefined,
      mv: this.bossMove ? BossMoves.pack(this.bossMove) : undefined,
      fa: this.floorAtk ? {
        x: Math.round(this.floorAtk.x), y: Math.round(this.floorAtk.y), st: this.floorAtk.style, ax: this.floorAtk.axis, tn: this.floorAtk.turn,
        p: Math.round(Math.min(1, this.floorAtk.elapsed / this.floorAtk.duration) * 100), f: this.floorAtk.fired ? 1 : 0, ft: Math.round(this.floorAtk.flash * 100),
        bm: this.floorAtk.beams,
        bs: this.floorAtk.base, ar: this.floorAtk.arms, sp: this.floorAtk.fired && this.floorAtk.arms ? Math.round(this.floorAtk.spun * 100) : undefined
      } : undefined,
      pk: this.pickups.length ? this.pickups.map((pk) => ({ x: Math.round(pk.x), y: Math.round(pk.y), k: pk.kind, l: Math.round(pk.life) })) : undefined,
      ev: events.length ? events : undefined
    };

    const buildStudentBase = (full) => ({
      ...common,
      cr: full ? getCratesFull() : cratesNow,
      b: makeBoss(full || includeBossSpec)
    });

    return {
      isPvp,
      playerEntries,
      allPlayerJson: isPvp ? ('[' + playerEntries.map((e) => e.json).join(',') + ']') : '',
      buildStudentBase,
      buildStudent: (full) => ({ ...buildStudentBase(full), pl: players }),
      buildTeacher: (full) => ({ ...buildStudentBase(full), pl: players, bd: board })
    };
  }

  getSnapshot() {
    return this.getSnapshotBundle().buildTeacher(true);
  }
}

module.exports = { ClassroomRaidSim };
