// 별빛 아레나 — 핵심 게임 시뮬레이션 엔진 v3
// (보스 시그니처 패턴: 돌진·보스별 바닥 공격·바닥 위험지대 / 대필살기 퀴즈 저지 / 오답 보스 분노 / 협동 구출 활성화)
window.Starlight = window.Starlight || {};

window.Starlight.Engine = class GameEngine {
  constructor() {
    this.state = 'idle'; // idle | boss_intro | playing | paused | quiz | stage_clear | ended
    this.mode = window.Starlight.CONFIG.MODES.BOSS_RAID;
    this.settings = { ...window.Starlight.CONFIG.DEFAULT_SETTINGS };
    this.diff = window.Starlight.CONFIG.DIFFICULTIES.normal;
    this.tempo = window.Starlight.CONFIG.TEMPOS.calm;
    this.map = null;

    this.actors = [];
    this.player = null;
    this.boss = null;
    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.igloos = []; // 눈꽃이 세운 이글루
    this.zones = [];
    this.telegraphs = [];
    this.floorAtk = null;
    this.gems = [];
    this.pickups = [];     // 전장 보급품 (❤️ 회복 열매 / ⚡ 궁극기 별 / ⭐ 쇼다운 파워 스타)
    this.pickupTimer = 9.0;
    this.crateHpMap = new Map(); // 배틀로얄 파워 상자 내구도 ("c,r" -> { hp, maxHp, hitFlash })
    this.royaleTotal = 16;
    this.royaleAlive = 16;
    this.royaleGasDelay = 10.0;
    this.royaleTruce = 0; // 쇼다운 시작 직후 서로 공격할 수 없는 남은 시간
    this.startCountdown = 0;   // 쇼다운 시작 전 카운트다운 남은 시간
    this.lastStartBeep = 99;
    this.goTimer = 0;          // "시작!" 글자가 떠 있는 남은 시간
    this.fallen = [];          // 쓰러지는 캐릭터들
    this.pendingEnd = null;    // 쓰러지는 모습을 보여 준 뒤 경기를 끝내기 위한 대기
    this.superDim = 0;         // 궁극기를 쓰는 순간 배경을 어둡게 하는 남은 시간
    this.superHitFlash = 0;    // 궁극기 명중 순간 화면 번쩍임
    this.superHitCd = 0;
    this.royaleGasAnnounced = false;
    this.royaleTop3Announced = false;
    this.particles = [];
    this._particlePool = [];
    this.floaters = [];
    this._floaterPool = [];
    this._projPool = [];
    this.MAX_PARTICLES = 100;
    this.MAX_FLOATERS = 25;
    this.MAX_PROJECTILES = 140;
    this._allyBossDmg = { sum: 0, timer: 0, x: 0, y: 0 };
    this.debris = [];      // 파괴된 상자·벽 파편 (회전 + 2.5D 바운스)
    this.decals = [];      // 바닥 폭발 흔적·상자 잔해·페인트 데칼
    this.hitMarkers = [];  // 수풀 속 적 명중까지 알려주는 히트 마커 X
    this.shockwaves = [];  // 총알 명중·폭발 순간 퍼지는 쇼크웨이브 링!
    this.muzzleFlashes = []; // 발사 반동 + 총구 섬광!
    this.impactSparks = [];  // vfx_sheet 타격 스파크 (0.2초 랜덤 각도 확대·페이드아웃!)
    this.lightningFx = [];   // vfx_sheet 번개 이펙트!
    this.superFx = [];     // 궁극기 5종 대형 이펙트 & 보스 K.O. 초신성!
    this.afterimages = []; // 대시 궁극기 잔상 클론!
    this.bushWobble = new Map(); // 부쉬 러슬 흔들림 맵 ("c,r" -> { amp, phase })
    this.stormInset = 0;   // 외곽 독구름/폭풍 안전구역 축소 거리
    this.stormVignette = 0;
    this.playerHitVignette = 0;
    this.superFlash = 0;
    this.koWhiteFlash = 0;
    this.superCallout = null;
    this.superTotal = null; // 방금 쓴 내 필살기의 피해·회복 합계
    this.superBest = 0;
    this.bossDefeatTimer = 0; // 보스를 쓰러뜨린 뒤 연출이 남은 시간 (길이와 순서는 js/boss_finale.js)
    this.bossDefeatStep = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.pendingStageClearInfo = null;
    this.cameraZoom = 1.0;
    this.cameraKickX = 0;
    this.cameraKickY = 0;
    this.hitstopTimer = 0;
    this.bossHpJoltTimer = 0;
    this.hitCombo = 0;
    this.hitComboTimer = 0;
    this.killStreak = 0;
    this.killStreakTimer = 0;

    this.time = 0;
    this.timeLeft = 120;
    this.mineTimer = 2.5;
    this.countdownTeam = null;
    this.countdownTimer = 0;
    this.lastCountdownSec = 11;

    // 협력모드 상태
    this.startStage = 1; // 이번 경기를 시작한 보스 단계
    this.bossStage = 1;
    this.clearedStages = 0;
    this.teamPowerBonus = 0;
    this.teamTimeBonus = 0;
    this.teamBuffTimer = 0;
    this.quizStreak = 0;
    this.maxQuizStreak = 0;
    this.bossShieldBreaks = 0;
    this.bossUltimatesSuffered = 0;
    this.ultFlash = 0;

    this.quizTimer = 4.0;
    this.quizReady = false;

    this.banner = null;
    this.shake = 0;
    this.result = null;
    this.stageClearInfo = null;
    this.bossIntroTimer = 0;
    this.bossIntroDuration = 0;
    this.bossIntroManual = true;
    this.bossIntroInfo = null;
    this.camera = { x: 0, y: 0 };
    this.nextId = 1;
  }

  startMatch(options) {
    const { CONFIG, CHARACTERS, getCharacterById, parseMap } = window.Starlight;
    this.mode = options.mode || CONFIG.MODES.BOSS_RAID;
    this.settings = { ...CONFIG.DEFAULT_SETTINGS, ...(options.settings || {}) };
    this.diff = CONFIG.DIFFICULTIES[this.settings.difficulty] || CONFIG.DIFFICULTIES.normal;
    this.tempo = CONFIG.TEMPOS[this.settings.tempo] || CONFIG.TEMPOS.calm;

    this.map = parseMap(this.mode);
    this.actors = [];
    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.igloos = []; // 눈꽃이 세운 이글루
    this.zones = [];
    this.telegraphs = [];
    this.floorAtk = null;
    this.gems = [];
    this.pickups = [];     // 전장 보급품 (❤️ 회복 열매 / ⚡ 궁극기 별 / ⭐ 쇼다운 파워 스타)
    this.pickupTimer = 9.0;
    this.crateHpMap = new Map(); // 배틀로얄 파워 상자 내구도 ("c,r" -> { hp, maxHp, hitFlash })
    this.royaleTotal = 16;
    this.royaleAlive = 16;
    this.royaleGasDelay = 10.0;
    this.royaleTruce = 0; // 쇼다운 시작 직후 서로 공격할 수 없는 남은 시간
    this.startCountdown = 0;   // 쇼다운 시작 전 카운트다운 남은 시간
    this.lastStartBeep = 99;
    this.goTimer = 0;          // "시작!" 글자가 떠 있는 남은 시간
    this.fallen = [];          // 쓰러지는 캐릭터들
    this.pendingEnd = null;    // 쓰러지는 모습을 보여 준 뒤 경기를 끝내기 위한 대기
    this.superDim = 0;         // 궁극기를 쓰는 순간 배경을 어둡게 하는 남은 시간
    this.superHitFlash = 0;    // 궁극기 명중 순간 화면 번쩍임
    this.superHitCd = 0;
    this.royaleGasAnnounced = false;
    this.royaleTop3Announced = false;
    this.particles = [];
    this._particlePool = [];
    this.floaters = [];
    this._floaterPool = [];
    this._projPool = [];
    this.MAX_PARTICLES = 100;
    this.MAX_FLOATERS = 25;
    this.MAX_PROJECTILES = 140;
    this._allyBossDmg = { sum: 0, timer: 0, x: 0, y: 0 };
    this.debris = [];      // 파괴된 상자·벽 파편 (회전 + 2.5D 바운스)
    this.decals = [];      // 바닥 폭발 흔적·상자 잔해·페인트 데칼
    this.hitMarkers = [];  // 수풀 속 적 명중까지 알려주는 히트 마커 X
    this.shockwaves = [];  // 총알 명중·폭발 순간 퍼지는 쇼크웨이브 링!
    this.muzzleFlashes = []; // 발사 반동 + 총구 섬광!
    this.impactSparks = [];  // vfx_sheet 타격 스파크 (0.2초 랜덤 각도 확대·페이드아웃!)
    this.lightningFx = [];   // vfx_sheet 번개 이펙트!
    this.superFx = [];     // 궁극기 5종 대형 이펙트 & 보스 K.O. 초신성!
    this.afterimages = []; // 대시 궁극기 잔상 클론!
    this.bushWobble = new Map(); // 부쉬 러슬 흔들림 맵 ("c,r" -> { amp, phase })
    this.stormInset = 0;   // 외곽 독구름/폭풍 안전구역 축소 거리
    this.stormVignette = 0;
    this.playerHitVignette = 0;
    this.superFlash = 0;
    this.koWhiteFlash = 0;
    this.superCallout = null;
    this.superTotal = null; // 방금 쓴 내 필살기의 피해·회복 합계
    this.superBest = 0;
    this.bossDefeatTimer = 0; // 보스를 쓰러뜨린 뒤 연출이 남은 시간 (길이와 순서는 js/boss_finale.js)
    this.bossDefeatStep = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.pendingStageClearInfo = null;
    this.cameraZoom = 1.0;
    this.cameraKickX = 0;
    this.cameraKickY = 0;
    this.hitstopTimer = 0;
    this.bossHpJoltTimer = 0;
    this.hitCombo = 0;
    this.hitComboTimer = 0;
    this.killStreak = 0;
    this.killStreakTimer = 0;
    this.boss = null;
    this.nextId = 1;

    this.time = 0;
    this.mineTimer = 2.8;
    this.countdownTeam = null;
    this.countdownTimer = 0;
    this.lastCountdownSec = 11;

    this.startStage = 1; // 이번 경기를 시작한 보스 단계
    this.bossStage = 1;
    this.clearedStages = 0;
    this.teamPowerBonus = 0;
    this.teamTimeBonus = 0;
    this.teamBuffTimer = 0;
    this.quizStreak = 0;
    this.maxQuizStreak = 0;
    this.bossShieldBreaks = 0;
    this.bossUltimatesSuffered = 0;
    this.ultFlash = 0;
    this.stageClearInfo = null;
    this.bossIntroTimer = 0;
    this.bossIntroInfo = null;

    this.quizTimer = this.isBattleRoyale() ? CONFIG.COMBAT.QUIZ_FIRST_WAIT : CONFIG.COMBAT.QUIZ_INITIAL_WAIT;
    this.quizReady = false;
    this.banner = null;
    this.fever = null; // 피버 별 (경기 시작 때 정한다)
    this.shake = 0;
    this.result = null;
    this.state = 'playing';

    const playerChar = getCharacterById(options.characterId || 'spark');
    const blueSpawns = this.map.blueSpawns;
    const redSpawns = this.map.redSpawns;

    if (this.mode === CONFIG.MODES.BATTLE_ROYALE) {
      // 🏆 16인 배틀로얄 (별빛 쇼다운): 32×24 아레나, 파워 상자 → 파워 스타 업그레이드, 독구름 수축!
      this.timeLeft = 240;
      const spawns = [...blueSpawns].sort(() => Math.random() - 0.5);
      const pSpawn = spawns[0] || { x: 220, y: 220 };
      this.player = this.createActor({
        name: this.settings.playerName || '우리반 영웅',
        team: 'ffa_player',
        char: playerChar,
        x: pSpawn.x,
        y: pSpawn.y,
        isPlayer: true
      });
      this.player.shieldTimer = CONFIG.COMBAT.ROYALE_TRUCE_SEC;
      this.actors.push(this.player);

      const royaleNames = [
        ...CONFIG.BOT_NAMES.ALLY,
        ...CONFIG.BOT_NAMES.ENEMY,
        '은하수', '초코별', '태양검', '소다팝', '별빛냥', '구름곰'
      ].sort(() => Math.random() - 0.5);

      const botCount = 15;
      for (let i = 0; i < botCount; i++) {
        const sp = spawns[(i + 1) % spawns.length] || { x: 400 + i * 60, y: 400 };
        const bChar = CHARACTERS[(i + Math.floor(Math.random() * CHARACTERS.length)) % CHARACTERS.length];
        const bot = this.createActor({
          name: royaleNames[i % royaleNames.length],
          team: `ffa_bot_${i + 1}`,
          char: bChar,
          x: sp.x,
          y: sp.y,
          isPlayer: false
        });
        bot.shieldTimer = CONFIG.COMBAT.ROYALE_TRUCE_SEC;
        this.actors.push(bot);
      }

      this.royaleTotal = this.actors.length;
      this.royaleAlive = this.actors.length;
      this.royaleGasDelay = 22.0;
      this.royaleTruce = CONFIG.COMBAT.ROYALE_TRUCE_SEC;
      this.startCountdown = CONFIG.COMBAT.ROYALE_COUNTDOWN_SEC;
      this.royaleGasWarned = false;
      this.royaleGasAnnounced = false;
      this.royaleTop3Announced = false;
      this.royaleQuizHintShown = false;
      this.fever = { wait: CONFIG.COMBAT.FEVER.atRoyale, team: null, left: 0 };
      this.pickupTimer = 4.0;
      this.timeLeft = 300;

      // 모든 나무 상자를 파워 상자(HP 2800)로 등록!
      for (let r = 0; r < this.map.rows; r++) {
        for (let c = 0; c < this.map.cols; c++) {
          if (this.map.grid[r][c] === CONFIG.TILE.CRATE) {
            this.crateHpMap.set(`${c},${r}`, { hp: 2800, maxHp: 2800, hitFlash: 0 });
          }
        }
      }

    } else {
      const pSpawn = blueSpawns[0] || { x: 180, y: 500 };
      this.player = this.createActor({
        name: this.settings.playerName || '우리반 영웅',
        team: CONFIG.TEAM.BLUE,
        char: playerChar,
        x: pSpawn.x,
        y: pSpawn.y,
        isPlayer: true
      });
      this.actors.push(this.player);

      const otherChars = CHARACTERS.filter((c) => c.id !== playerChar.id);
      const shuffledAllies = [...CONFIG.BOT_NAMES.ALLY].sort(() => Math.random() - 0.5);
      const shuffledEnemies = [...CONFIG.BOT_NAMES.ENEMY].sort(() => Math.random() - 0.5);

      if (this.mode === CONFIG.MODES.STAR_GRAB) {
        this.timeLeft = this.settings.matchDuration;
        const allyPool = [...otherChars].sort(() => Math.random() - 0.5);
        for (let i = 0; i < 2; i++) {
          const sp = blueSpawns[(i + 1) % blueSpawns.length];
          this.actors.push(this.createActor({
            name: shuffledAllies[i],
            team: CONFIG.TEAM.BLUE,
            char: allyPool[i % allyPool.length],
            x: sp.x,
            y: sp.y,
            isPlayer: false
          }));
        }
        const enemyPool = [...CHARACTERS].sort(() => Math.random() - 0.5);
        for (let i = 0; i < 3; i++) {
          const sp = redSpawns[i % redSpawns.length];
          this.actors.push(this.createActor({
            name: shuffledEnemies[i],
            team: CONFIG.TEAM.RED,
            char: enemyPool[i % enemyPool.length],
            x: sp.x,
            y: sp.y,
            isPlayer: false
          }));
        }
        this.fever = { wait: CONFIG.COMBAT.FEVER.at, team: null, left: 0 };
        this.showBanner('⭐ 별빛 보석 10개를 먼저 모으세요!', '#f59e0b', 2.4);
      } else {
        const raidPool = [];
        if (playerChar.id !== 'bloom') raidPool.push(getCharacterById('bloom'));
        const rest = otherChars.filter((c) => c.id !== 'bloom').sort(() => Math.random() - 0.5);
        raidPool.push(...rest, ...CHARACTERS);
        for (let i = 0; i < 5; i++) {
          const sp = blueSpawns[(i + 1) % blueSpawns.length];
          this.actors.push(this.createActor({
            name: shuffledAllies[i % shuffledAllies.length],
            team: CONFIG.TEAM.BLUE,
            char: raidPool[i],
            x: sp.x,
            y: sp.y,
            isPlayer: false
          }));
        }
        this.startStage = Math.max(1, Math.min(6, options.startStage || 1));
        this.giveStartBoosts(this.startStage);
        this.spawnBossStage(this.startStage);
      }
    }

    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
  }

  // 중간 단계부터 시작하면, 앞 단계를 깨며 받았을 투표 보상을 공격력, 체력, 시간 차례로 받고 시작한다
  giveStartBoosts(stage) {
    const all = this.actors;
    for (let i = 1; i < stage; i++) {
      if (i % 3 === 1) this.teamPowerBonus += 0.16;
      else if (i % 3 === 2) all.forEach((a) => { a.maxHp = Math.round(a.maxHp * 1.14); a.hp = a.maxHp; });
      else if (i === stage - 1) { // 시간과 궁극기 보상은 바로 다음 단계에만 쓰인다
        this.teamTimeBonus = 30;
        all.forEach((a) => { a.superCharge = 100; });
      }
    }
  }

  spawnBossStage(stageNum) {
    const spec = window.Starlight.getBossStageSpec(stageNum);
    this.bossStage = stageNum;
    this.terrain = window.Starlight.Terrain.get(stageNum, this.map.cols, this.map.rows);
    this.ventTimer = undefined;
    this.minions = [];
    this.projectiles = [];
    this.lobbed = [];
    this.robots = []; // 볼트가 세운 로봇
    this.igloos = []; // 눈꽃이 세운 이글루
    this.zones = [];
    this.telegraphs = [];
    this.floorAtk = null;
    this.pickups = [];
    this.pickupTimer = 9.0;
    this.superFx = [];
    this.afterimages = [];
    this.muzzleFlashes = [];
    this.impactSparks = [];
    this.lightningFx = [];
    this.superCallout = null;
    this.superTotal = null; // 방금 쓴 내 필살기의 피해·회복 합계
    this.superBest = 0;
    this.bossDefeatTimer = 0;
    this.bossDefeatClimaxDone = false;
    this.koBannerActive = false;
    this.pendingStageClearInfo = null;
    this.cameraZoom = 1.0;
    this.cameraKickX = 0;
    this.cameraKickY = 0;
    this.hitstopTimer = 0;
    this.bossHpJoltTimer = 0;

    const scaledHp = Math.round(spec.baseHp * this.diff.bossHpMult);
    this.timeLeft = spec.stageTime + this.teamTimeBonus;
    this.teamTimeBonus = 0;

    const blueSpawns = this.map.blueSpawns;
    this.actors.forEach((a, idx) => {
      const sp = blueSpawns[idx % blueSpawns.length];
      a.x = sp.x;
      a.y = sp.y;
      a.trapped = false;
      a.dead = false;
      a.rescueProgress = 0;
      a.pendingShots = [];
      a.leap = null;
      a.dash = null;
      a.beam = null;
      a.hook = null;
      this.stopLuna(a);
      a.shieldTimer = 2.4;
      a.hp = Math.max(a.hp, Math.round(a.maxHp * 0.6));
    });

    this.boss = {
      id: this.nextId++,
      spec,
      name: spec.name,
      team: window.Starlight.CONFIG.TEAM.RED,
      x: this.map.bossSpawn.x,
      y: this.map.bossSpawn.y,
      vx: 0,
      vy: 0,
      radius: spec.radius,
      hp: scaledHp,
      displayHp: scaledHp,
      maxHp: scaledHp,
      phase: 1,
      attackTimer: 3.0,
      patternIndex: 0,
      spiralAngle: 0,
      hitFlash: 0,
      hitSquashTimer: 0,
      hitSquash: 0,
      flinchX: 0,
      flinchY: 0,
      facingLeft: true,
      walkPhase: 0,
      walkBlend: 0,
      animState: 0,
      windupAnimTimer: 0,
      castAnimTimer: 0,
      lungeTimer: 0,
      lungeDur: 0.16,
      lungeDx: -1,
      lungeDy: 0,
      lungeAmp: 0,
      lungeX: 0,
      lungeY: 0,
      slowTimer: 0,
      stunTimer: 0,
      charge: null, // 돌진 패턴 상태
      chargeChainLeft: 0,
      delayedPattern: null,
      quizShieldActive: false,
      ultimateTimer: 0,
      ultimateMaxTimer: spec.ultimateChargeSec,
      lastUltSec: 99,
      shieldThresholds: [...spec.shieldThresholds],
      shieldHintCooldown: 0,
      dead: false,
      bobPhase: 0
    };

    this.quizReady = false;
    this.quizTimer = window.Starlight.CONFIG.COMBAT.QUIZ_FIRST_WAIT;
    this.bossIntroManual = true;
    this.bossIntroDuration = 0;
    this.bossIntroTimer = 0;
    this.bossIntroInfo = {
      stage: stageNum,
      bossId: spec.id,
      bossName: spec.name,
      subtitle: spec.subtitle,
      ultimateName: spec.ultimateName,
      maxHp: scaledHp,
      duration: 0,
      manualHold: true,
      allowSkip: true
    };
    this.state = 'boss_intro';
  }

  updateBossIntro(dt) {
    if (this.state !== 'boss_intro') return;
    if (this.bossIntroManual) return;
    this.bossIntroTimer -= dt;
    if (this.bossIntroTimer <= 0) {
      this.skipBossIntro();
    }
  }

  skipBossIntro() {
    if (this.state !== 'boss_intro') return;
    this.state = 'playing';
    this.bossIntroTimer = 0;
    this.bossIntroInfo = null;
    if (this.boss && this.boss.spec) {
      const spec = this.boss.spec;
      this.showBanner(`${spec.emoji} ${this.bossStage}단계 [${spec.name}] 출현!`, spec.strokeColor, 2.3);
    }
  }

  advanceToNextStage(upgradeId = 'heal', bonusSolved = false) {
    if (bonusSolved && this.player) {
      this.player.stats.quizzesSolved += 1;
      this.quizStreak += 1;
      this.maxQuizStreak = Math.max(this.maxQuizStreak, this.quizStreak);
    }

    if (upgradeId === 'power') {
      this.teamPowerBonus += 0.16;
      this.actors.forEach((a) => { a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.45)); });
    } else if (upgradeId === 'vitality') {
      this.actors.forEach((a) => {
        a.maxHp = Math.round(a.maxHp * 1.14);
        a.hp = a.maxHp;
      });
    } else if (upgradeId === 'time_super') {
      this.teamTimeBonus = 30;
      this.actors.forEach((a) => {
        a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.5));
        a.superCharge = 100;
      });
    } else {
      // 오답 시 기본 회복은 소폭(35%)으로 조절해 보너스 퀴즈의 가치를 높임
      this.actors.forEach((a) => {
        a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.35));
      });
      this.teamTimeBonus = 5;
    }

    this.stageClearInfo = null;
    this.spawnBossStage(this.bossStage + 1);
  }

  finishRaidNow() {
    this.stageClearInfo = null;
    this.endMatch(
      true,
      `🏆 대단해요! ${this.startStage - 1 + this.clearedStages}단계 보스까지 모두 물리치고 도전을 마쳤어요!`
    );
  }

  getQuizContext() {
    if (this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID) {
      if (this.boss && !this.boss.dead && this.boss.quizShieldActive) {
        return {
          purpose: 'shield_break',
          urgent: true,
          buttonLabel: `🚨 필살기 저지! (${Math.ceil(this.boss.ultimateTimer)}초)`,
          rewardText: `정답: 💥 [${this.boss.spec.ultimateName}] 저지 + 기절! | 오답: 😡 보스 분노·부하 소환!`
        };
      }
      const trappedCount = this.actors.filter((a) => a.team === 'blue' && a.trapped).length;
      if (trappedCount > 0) {
        return {
          purpose: 'rescue',
          urgent: true,
          buttonLabel: `🆘 퀴즈로 친구 ${trappedCount}명 구출!`,
          rewardText: '정답: 🤝 갇힌 친구 전원 구출 + 궁극기 100%! | 오답: 😡 보스 반격!'
        };
      }
      return {
        purpose: 'powerup',
        urgent: false,
        buttonLabel: '📚 협동 퀴즈 파워업',
        rewardText: '정답: ⚡ 궁극기 100% + 팀 화력 UP! | 오답: 😡 보스 체력 회복 & 부하 소환!'
      };
    }

    if (this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) {
      return {
        purpose: 'royale_power',
        urgent: false,
        buttonLabel: '📚 퀴즈 파워업',
        rewardText: '정답 시: ⭐ 파워 스타 +1 + 랜덤 버프 (⚡질주 · 🛡️방패 · 🔥광폭)!'
      };
    }

    return {
      purpose: 'powerup',
      urgent: false,
      buttonLabel: '📚 퀴즈 부스트',
      rewardText: '정답 시: ⚡ 궁극기 100% + 🛡️ 황금 보호막 + 💨 스피드 업!'
    };
  }

  createActor({ name, team, char, x, y, isPlayer }) {
    return {
      id: this.nextId++,
      name,
      team,
      char,
      isPlayer,
      spawnX: x,
      spawnY: y,
      x,
      y,
      vx: 0,
      vy: 0,
      aimAngle: team === 'blue' ? 0 : Math.PI,
      radius: char.radius,
      hp: char.maxHp,
      displayHp: char.maxHp,
      maxHp: char.maxHp,
      ammo: window.Starlight.CONFIG.COMBAT.MAX_AMMO,
      superCharge: 0,
      gems: 0,
      powerStars: 0,
      eliminated: false,
      placement: 0,
      dead: false,
      respawnTimer: 0,
      trapped: false,
      rescueProgress: 0,
      shieldTimer: window.Starlight.CONFIG.COMBAT.SPAWN_SHIELD_TIME,
      quizBuffTimer: 0,
      speedBuffTimer: 0,
      furyBuffTimer: 0,
      blitzTimer: 0, // 별빛 난사 남은 시간
      magnetTimer: 0,
      slowTimer: 0,
      outOfCombatTimer: 0,
      regenTickTimer: 0,
      wasRegening: false,
      revealTimer: 0,
      bossContactCd: 0,
      inBush: false,
      bushFade: 1,
      hitFlash: 0,
      hitSquashTimer: 0,
      hitSquash: 0,
      flinchX: 0,
      flinchY: 0,
      recoilX: 0,
      recoilY: 0,
      facingLeft: team === 'red',
      walkPhase: 0,
      walkBlend: 0,
      animState: 0,
      attackAnimTimer: 0,
      superAnimTimer: 0,
      lungeTimer: 0,
      lungeDur: 0.16,
      lungeDx: team === 'red' ? -1 : 1,
      lungeDy: 0,
      lungeAmp: 0,
      lungeX: 0,
      lungeY: 0,
      fireCooldown: 0,
      pendingShots: [],
      leap: null,
      dash: null,
      knockback: null, // 넉백 에어본 아크 (포물선 + 그림자 분리!)
      stepTimer: 0,
      lastMoveAngle: 0,
      stormTick: 0,
      z: 0,
      ai: {
        fireWait: 0.5 + Math.random() * 0.4,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        strafeTimer: 1.4 + Math.random() * 1.6,
        dodgeDelay: 0.45 + Math.random() * 0.55, // 인간적인 반응 지연 (실제로 맞고 거품에 갇히기도 함!)
        alertness: Math.random()
      },
      stats: {
        damageDealt: 0,
        healingDone: 0,
        gemsCollected: 0,
        starsCollected: 0,
        knockouts: 0,
        rescues: 0,
        quizzesSolved: 0,
        distanceMoved: 0
      }
    };
  }

  showBanner(text, color = '#f59e0b', duration = 2.3) {
    this.banner = { text, color, timer: duration, maxTimer: duration };
  }

  addShake(amount) {
    this.shake = Math.min(20, Math.max(this.shake, amount));
  }

  addFloater(x, y, text, color = '#ffffff', size = 16, isCrit = false, alphaMult = 1) {
    const isDmg = typeof text === 'string' && text.startsWith('-');
    let f;
    if (this.floaters.length >= this.MAX_FLOATERS) {
      let idx = 0;
      for (let i = 0; i < this.floaters.length; i++) {
        if (!this.floaters[i].isCrit) { idx = i; break; }
      }
      f = this.floaters[idx];
    } else {
      f = this._floaterPool.pop() || {};
      this.floaters.push(f);
    }
    f.x = x + (Math.random() - 0.5) * 20;
    f.y = y - 14;
    f.vx = isDmg ? (Math.random() - 0.5) * 78 : (Math.random() - 0.5) * 14;
    f.vy = isDmg ? (isCrit ? -148 : -110) : -38;
    f.gravity = isDmg ? 275 : 0;
    f.text = text;
    f.color = color;
    f.size = size;
    f.isCrit = !!isCrit;
    f.alphaMult = alphaMult;
    f.life = isCrit ? 1.05 : 0.9;
    f.maxLife = f.life;
    f.healOf = null;
    return f;
  }

  _pushParticle(x, y, vx, vy, color, radius, life, kind = 'dot') {
    let p;
    if (this.particles.length >= this.MAX_PARTICLES) {
      p = this.particles[0];
    } else {
      p = this._particlePool.pop() || {};
      this.particles.push(p);
    }
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.color = color; p.radius = radius; p.life = life; p.maxLife = life; p.kind = kind;
  }

  triggerAttackLunge(entity, angle, amp = 9.5) {
    if (!entity) return;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    entity.lungeTimer = 0.28;
    entity.lungeDur = 0.28;
    entity.lungeDx = dx;
    entity.lungeDy = dy;
    entity.lungeAmp = amp;
    entity.lungeX = dx * amp;
    entity.lungeY = dy * amp;
    // 정지 상태에서 공격할 때만 조준 방향으로 자연스럽게 시선 맞춤 (이동 중엔 이동 방향 우선!)
    if ((entity.walkBlend || 0) < 0.25) {
      if (dx < -0.15) entity.facingLeft = true;
      else if (dx > 0.15) entity.facingLeft = false;
    }
  }

  triggerFireRecoil(actor, angle, color = '#fef08a', size = 18) {
    if (!actor) return;
    const amp = size >= 26 ? 10 : 9.5;
    this.triggerAttackLunge(actor, angle, amp);
    actor.recoilX = actor.lungeX;
    actor.recoilY = actor.lungeY;
    const isAllyOther = !actor.isPlayer && actor.team === 'blue';
    this.muzzleFlashes.push({
      x: actor.x + Math.cos(angle) * (actor.radius + 9),
      y: actor.y + Math.sin(angle) * (actor.radius + 9),
      angle,
      color,
      size: size * 1.18,
      alphaMult: isAllyOther ? 0.35 : 1,
      life: 0.145,
      maxLife: 0.145
    });
    if (this.muzzleFlashes.length > 24) this.muzzleFlashes.shift();
  }

  spawnParticles(x, y, color, count = 10, speed = 140, radius = 5, life = 0.45) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      this._pushParticle(
        x, y,
        Math.cos(a) * sp, Math.sin(a) * sp,
        color,
        radius * (0.6 + Math.random() * 0.7),
        life * (0.6 + Math.random() * 0.5),
        'dot'
      );
    }
  }

  getWorldWidth() {
    const { TILE_SIZE, WORLD_WIDTH } = window.Starlight.CONFIG;
    return this.map ? this.map.cols * TILE_SIZE : WORLD_WIDTH;
  }

  getWorldHeight() {
    const { TILE_SIZE, WORLD_HEIGHT } = window.Starlight.CONFIG;
    return this.map ? this.map.rows * TILE_SIZE : WORLD_HEIGHT;
  }

  isBattleRoyale() {
    return this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE;
  }

  getTile(col, row) {
    const { TILE } = window.Starlight.CONFIG;
    if (!this.map) return TILE.WALL;
    if (row < 0 || row >= this.map.rows || col < 0 || col >= this.map.cols) return TILE.WALL;
    return this.map.grid[row][col];
  }

  isSolidForWalk(tile) {
    const { TILE } = window.Starlight.CONFIG;
    return tile === TILE.WALL || tile === TILE.CRATE || tile === TILE.WATER;
  }

  isSolidForBullet(tile) {
    const { TILE } = window.Starlight.CONFIG;
    return tile === TILE.WALL || tile === TILE.CRATE;
  }

  isInBush(x, y) {
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    return this.getTile(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)) === TILE.BUSH;
  }

  isPointWalkable(x, y, radius = 16) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const minC = Math.floor((x - radius) / TILE_SIZE);
    const maxC = Math.floor((x + radius) / TILE_SIZE);
    const minR = Math.floor((y - radius) / TILE_SIZE);
    const maxR = Math.floor((y + radius) / TILE_SIZE);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (this.isSolidForWalk(this.getTile(c, r))) return false;
      }
    }
    return true;
  }

  findSafeLanding(startX, startY, targetX, targetY, radius) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const worldW = this.getWorldWidth();
    const worldH = this.getWorldHeight();
    const tx = Math.max(TILE_SIZE + radius, Math.min(worldW - TILE_SIZE - radius, targetX));
    const ty = Math.max(TILE_SIZE + radius, Math.min(worldH - TILE_SIZE - radius, targetY));
    for (let step = 0; step <= 14; step++) {
      const t = 1 - step / 14;
      const cx = startX + (tx - startX) * t;
      const cy = startY + (ty - startY) * t;
      if (this.isPointWalkable(cx, cy, radius)) return { x: cx, y: cy };
    }
    return { x: startX, y: startY };
  }

  resolveTileCollision(entity) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const worldW = this.getWorldWidth();
    const worldH = this.getWorldHeight();
    const r = entity.radius;
    entity.x = Math.max(TILE_SIZE + r, Math.min(worldW - TILE_SIZE - r, entity.x));
    entity.y = Math.max(TILE_SIZE + r, Math.min(worldH - TILE_SIZE - r, entity.y));

    const minC = Math.floor((entity.x - r) / TILE_SIZE) - 1;
    const maxC = Math.floor((entity.x + r) / TILE_SIZE) + 1;
    const minR = Math.floor((entity.y - r) / TILE_SIZE) - 1;
    const maxR = Math.floor((entity.y + r) / TILE_SIZE) + 1;

    for (let row = minR; row <= maxR; row++) {
      for (let col = minC; col <= maxC; col++) {
        if (!this.isSolidForWalk(this.getTile(col, row))) continue;
        const rx = col * TILE_SIZE;
        const ry = row * TILE_SIZE;
        const closestX = Math.max(rx, Math.min(entity.x, rx + TILE_SIZE));
        const closestY = Math.max(ry, Math.min(entity.y, ry + TILE_SIZE));
        const dx = entity.x - closestX;
        const dy = entity.y - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = r - dist;
            entity.x += (dx / dist) * overlap;
            entity.y += (dy / dist) * overlap;
          } else {
            entity.y -= r;
          }
        }
      }
    }
  }

  addShockwave(x, y, maxR = 40, color = '#fef08a', life = 0.24, lineWidth = 4.5, alphaMult = 1) {
    this.shockwaves.push({ x, y, maxR, color, life, maxLife: life, lineWidth, alphaMult });
    if (this.shockwaves.length > 48) this.shockwaves.shift();
  }

  addLightningFx(x, y, size = 86, alphaMult = 1) {
    this.lightningFx.push({
      x,
      y,
      size,
      angle: Math.random() * Math.PI * 2,
      alphaMult,
      life: 0.26,
      maxLife: 0.26
    });
    if (this.lightningFx.length > 20) this.lightningFx.shift();
  }

  // 아이템을 먹은 순간. 범위가 넓은 것은 고리도 함께 보여 준다
  addPickupFx(a, x, y, maxR, color, life, lineWidth, alphaMult = 1) {
    const FX = window.Starlight.FX;
    if (!FX || !FX.pixelFxSheet('pick')) {
      this.addShockwave(x, y, maxR, color, life, lineWidth, alphaMult);
      return;
    }
    this.superFx.push(FX.makePickBurst(x, y, color, a.isPlayer ? 1 : 0.5));
    if (maxR > 100) this.addShockwave(x, y, maxR, color, life, lineWidth * 0.7, alphaMult);
  }

  // 보스 공격이 바닥에 닿은 자리: 보스마다 다른 효과가 나온다 (js/boss_impact.js)
  addSlamFx(x, y, radius) {
    const life = window.Starlight.BossImpact.SEC;
    this.decals.push({ x, y, slam: radius, boss: this.boss.spec.id, life, maxLife: life });
  }

  addDecal(x, y, radius, color, kind = 'scorch', life = 7.5) {
    this.decals.push({ x, y, radius, color, kind, life, maxLife: life, rot: Math.random() * Math.PI * 2 });
    if (this.decals.length > 36) this.decals.shift();
  }

  spawnDebris(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 145;
      this.debris.push({
        x, y, z: 8 + Math.random() * 14,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 130 + Math.random() * 110,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color,
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.1
      });
    }
  }

  spawnWallSparks(x, y, angle, color = '#fef08a') {
    const rev = angle + Math.PI;
    for (let i = 0; i < 7; i++) {
      const a = rev + (Math.random() - 0.5) * 1.5;
      const sp = 110 + Math.random() * 150;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color: i % 2 === 0 ? '#ffffff' : color,
        radius: 2.5 + Math.random() * 2.5,
        life: 0.22 + Math.random() * 0.12,
        maxLife: 0.34,
        kind: 'spark'
      });
    }
  }

  spawnFootstepDust(x, y, burst = false) {
    const cnt = burst ? 4 : 1;
    for (let i = 0; i < cnt; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = burst ? 35 + Math.random() * 45 : 14 + Math.random() * 18;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + 14 + (Math.random() - 0.5) * 5,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color: 'rgba(248, 250, 252, 0.85)',
        radius: burst ? 5.5 + Math.random() * 3 : 4.2 + Math.random() * 2,
        life: 0.32 + Math.random() * 0.12,
        maxLife: 0.44,
        kind: 'dust'
      });
    }
  }

  applyKnockback(actor, angle, dist = 56, arcHeight = 46, duration = 0.36) {
    if (!actor || actor.dead || actor.trapped || actor.leap) return;
    const safe = this.findSafeLanding(actor.x, actor.y, actor.x + Math.cos(angle) * dist, actor.y + Math.sin(angle) * dist, actor.radius);
    actor.knockback = {
      startX: actor.x,
      startY: actor.y,
      targetX: safe.x,
      targetY: safe.y,
      elapsed: 0,
      duration,
      arcHeight
    };
  }

  triggerBushRustle(x, y, isPlayer = false) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const c = Math.floor(x / TILE_SIZE);
    const r = Math.floor(y / TILE_SIZE);
    const key = `${c},${r}`;
    const existing = this.bushWobble.get(key);
    if (!existing || existing.amp < 0.4) {
      this.bushWobble.set(key, { amp: 1.0, phase: 0 });
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 12,
          vx: Math.cos(a) * 55,
          vy: -30 - Math.random() * 45,
          color: i % 2 === 0 ? '#4ade80' : '#86efac',
          radius: 4.5,
          life: 0.48,
          maxLife: 0.48,
          kind: 'leaf'
        });
      }
      if (isPlayer) window.Starlight.Audio.playBushRustle();
    }
  }

  spawnPowerStar(x, y) {
    this.pickups.push({
      id: this.nextId++,
      x,
      y,
      kind: 'power_star',
      life: 90.0,
      bob: Math.random() * 6
    });
    this.spawnParticles(x, y, '#facc15', 10, 125, 5, 0.45);
  }

  spawnRoyaleSupplyItem(x, y, forcedKind = null) {
    const pool = ['speed_boots', 'golden_shield', 'power_fury', 'heal_berry'];
    const lucky = Math.random() < window.Starlight.CONFIG.COMBAT.BLITZ.chance;
    const kind = forcedKind || (lucky ? 'star_blitz' : pool[Math.floor(Math.random() * pool.length)]);
    const colMap = { star_blitz: '#fde047', speed_boots: '#38bdf8', golden_shield: '#facc15', power_fury: '#fb7185', heal_berry: '#4ade80' };
    this.pickups.push({
      id: this.nextId++,
      x,
      y,
      kind,
      life: 32.0,
      bob: Math.random() * 6
    });
    this.spawnParticles(x, y, colMap[kind] || '#38bdf8', 10, 115, 4.8, 0.45);
  }

  damageCrateAt(col, row, dmg, attacker = null) {
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    if (this.getTile(col, row) !== TILE.CRATE) return false;
    const key = `${col},${row}`;
    let info = this.crateHpMap.get(key);
    if (!info) {
      info = { hp: 2800, maxHp: 2800, hitFlash: 0 };
      this.crateHpMap.set(key, info);
    }
    const cx = (col + 0.5) * TILE_SIZE;
    const cy = (row + 0.5) * TILE_SIZE;
    info.hp = Math.max(0, info.hp - dmg);
    info.hitFlash = 0.09;
    this.spawnParticles(cx, cy, '#f59e0b', 4, 110, 3.8, 0.25);
    if (attacker && attacker.isPlayer) {
      window.Starlight.Audio.playHit(1, attacker.char ? attacker.char.id : '');
      this.addFloater(cx, cy - 16, `-${dmg}`, '#fde047', 15, false);
      this.addShockwave(cx, cy, 32, '#fde047', 0.18, 3.5);
    }
    if (info.hp <= 0) {
      this.destroyCrateAt(col, row);
    }
    return true;
  }

  destroyCrateAt(col, row) {
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    if (this.getTile(col, row) === TILE.CRATE) {
      this.map.grid[row][col] = TILE.FLOOR;
      this.crateHpMap.delete(`${col},${row}`);
      const cx = (col + 0.5) * TILE_SIZE;
      const cy = (row + 0.5) * TILE_SIZE;
      this.spawnDebris(cx, cy, '#d97706', 8);
      this.spawnDebris(cx, cy, '#fde68a', 4);
      this.addDecal(cx, cy, 24, 'rgba(120, 53, 15, 0.42)', 'splinter', 10.0);
      if (!this.isBattleRoyale() || !this.player || Math.hypot(cx - this.player.x, cy - this.player.y) < 560) {
        window.Starlight.Audio.playCrateBreak();
      }
      if (this.isBattleRoyale()) {
        this.spawnPowerStar(cx, cy);
        // 45% 확률로 상자 옆에 단발/지속 버프 아이템 추가 드롭!
        if (Math.random() < 0.45) {
          const ang = Math.random() * Math.PI * 2;
          const safe = this.findSafeLanding(cx, cy, cx + Math.cos(ang) * 38, cy + Math.sin(ang) * 38, 16);
          this.spawnRoyaleSupplyItem(safe.x, safe.y);
        }
      }
      return true;
    }
    return false;
  }

  breakCratesInRadius(x, y, radius) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const minC = Math.floor((x - radius) / TILE_SIZE);
    const maxC = Math.floor((x + radius) / TILE_SIZE);
    const minR = Math.floor((y - radius) / TILE_SIZE);
    const maxR = Math.floor((y + radius) / TILE_SIZE);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const cx = (c + 0.5) * TILE_SIZE;
        const cy = (r + 0.5) * TILE_SIZE;
        if (Math.hypot(cx - x, cy - y) <= radius) this.destroyCrateAt(c, r);
      }
    }
  }

  isVisibleToTeam(target, viewerTeam) {
    if (target.team === viewerTeam) return true;
    if (target.dead) return false;
    if (!target.inBush) return true;
    if (target.revealTimer > 0) return true;
    const revealDist = window.Starlight.CONFIG.COMBAT.BUSH_REVEAL_DIST;
    for (const a of this.actors) {
      if (a.team === viewerTeam && !a.dead && !a.trapped) {
        if (Math.hypot(a.x - target.x, a.y - target.y) <= revealDist) return true;
      }
    }
    return false;
  }

  // 쇼다운 시작 직후, 서로 공격할 수 없는 시간인지
  isRoyaleTruce() {
    return this.royaleTruce > 0 && this.isBattleRoyale();
  }

  findSmartAim(actor) {
    const range = actor.char.attackRange + 110;
    if (actor.char.id === 'bloom') {
      let bestAlly = null;
      let lowestRatio = 0.65;
      for (const a of this.actors) {
        if (a.id === actor.id || a.team !== actor.team || a.dead || a.trapped) continue;
        const d = Math.hypot(a.x - actor.x, a.y - actor.y);
        const ratio = a.hp / a.maxHp;
        if (d <= actor.char.attackRange + 30 && ratio < lowestRatio) {
          lowestRatio = ratio;
          bestAlly = a;
        }
      }
      if (bestAlly) {
        return {
          angle: Math.atan2(bestAlly.y - actor.y, bestAlly.x - actor.x),
          dist: Math.hypot(bestAlly.x - actor.x, bestAlly.y - actor.y),
          target: bestAlly
        };
      }
    }

    let best = null;
    let bestDist = Infinity;
    let top = Infinity;
    const luna = actor.char.id === 'luna';

    const truce = this.isRoyaleTruce(); // 공격 금지 시간에는 상대 대신 상자를 겨눈다
    for (const other of this.actors) {
      if (truce || other.team === actor.team || other.dead || other.trapped || other.leap) continue;
      if (!this.isVisibleToTeam(other, actor.team)) continue;
      const d = Math.hypot(other.x - actor.x, other.y - actor.y);
      const score = luna ? window.Starlight.Supers.lunaPick(d, other) + (d > actor.char.attackRange ? 1000 : 0) : d;
      if (score < top) { top = score; bestDist = d; best = other; }
    }

    for (const m of this.minions) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - actor.x, m.y - actor.y);
      if (d < bestDist && d < range) { bestDist = d; best = m; }
    }

    if (this.boss && !this.boss.dead && actor.team === 'blue') {
      const d = Math.hypot(this.boss.x - actor.x, this.boss.y - actor.y);
      if (!best || d < bestDist + 65) { bestDist = d; best = this.boss; }
    }

    // 사거리 안에 상대가 없으면 가까이 서 있는 상대 로봇을 겨눈다
    if (!best || bestDist > actor.char.attackRange) {
      let nearD = actor.char.attackRange + 10;
      for (const rb of this.robots) {
        if (truce || rb.dead || rb.broken || rb.team === actor.team) continue;
        const d = Math.hypot(rb.x - actor.x, rb.y - actor.y);
        if (d < nearD) { nearD = d; bestDist = d; best = rb; }
      }
    }

    if (best) {
      return {
        angle: Math.atan2(best.y - actor.y, best.x - actor.x),
        dist: Math.min(actor.char.attackRange, bestDist),
        target: best
      };
    }

    // 배틀로얄: 사거리 안 적이 없으면 가장 가까운 파워 상자를 자동 조준!
    if (this.isBattleRoyale() && this.crateHpMap.size > 0) {
      const { TILE_SIZE } = window.Starlight.CONFIG;
      let bestCrate = null;
      let bestCrateD = actor.char.attackRange + 55;
      for (const key of this.crateHpMap.keys()) {
        const [cs, rs] = key.split(',');
        const cx = (Number(cs) + 0.5) * TILE_SIZE;
        const cy = (Number(rs) + 0.5) * TILE_SIZE;
        const d = Math.hypot(cx - actor.x, cy - actor.y);
        if (d < bestCrateD) { bestCrateD = d; bestCrate = { x: cx, y: cy, isCrate: true }; }
      }
      if (bestCrate) {
        return {
          angle: Math.atan2(bestCrate.y - actor.y, bestCrate.x - actor.x),
          dist: Math.min(actor.char.attackRange, bestCrateD),
          target: bestCrate
        };
      }
    }

    return { angle: actor.aimAngle, dist: actor.char.attackRange * 0.72, target: null };
  }

  getActorDamageScale(actor) {
    if (this.isBattleRoyale()) {
      let mult = 1.0 + (actor.powerStars || 0) * 0.10;
      if (actor.quizBuffTimer > 0) mult += 0.15;
      if (actor.furyBuffTimer > 0) mult += 0.35;
      if (!actor.isPlayer) mult *= this.diff.enemyDmgMult;
      return mult * (window.Starlight.CONFIG.COMBAT.ROYALE_POWER[actor.char.id] || 1);
    }
    if (actor.team === 'red') return this.diff.enemyDmgMult;
    let mult = 1.0 + this.teamPowerBonus;
    if (this.teamBuffTimer > 0) mult += 0.22;
    if (this.quizStreak >= 2) mult += Math.min(0.28, (this.quizStreak - 1) * 0.07);
    if (this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID && !actor.isPlayer) {
      mult *= 0.56; // 플레이어와 퀴즈 기믹이 승부의 중심이 되도록 AI 화력 조절
    }
    if (this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID) mult *= window.Starlight.CONFIG.COMBAT.RAID_POWER[actor.char.id] || 1;
    return mult;
  }

  tryFireBasic(actor, angle, targetDist = null) {
    if (actor.dead || actor.trapped || actor.leap || actor.dash || actor.beam || (actor.hook && actor.hook.phase < 2) || actor.lunaCast || actor.backstep) return false;
    if (actor.fireCooldown > 0 || actor.ammo < 1) return false;

    actor.ammo -= 1;
    actor.burstAngle = null;
    const { BLITZ } = window.Starlight.CONFIG.COMBAT;
    const blitz = actor.blitzTimer > 0;
    actor.fireCooldown = blitz ? BLITZ.gap[actor.char.id] : 0.54;
    if (blitz) actor.ammo = window.Starlight.CONFIG.COMBAT.MAX_AMMO;
    actor.revealTimer = window.Starlight.CONFIG.COMBAT.BUSH_SHOOT_REVEAL;
    actor.aimAngle = angle;

    const dmgScale = this.getActorDamageScale(actor);
    const bSpd = this.tempo.bulletMult;
    const id = actor.char.id;
    const isRaidBot = this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID && !actor.isPlayer;

    // 묵직하고 또렷한 공격 모션 유지 (2: ATTACK 포즈 충분히 보여주기 + 조준 방향 시선 고정!)
    actor.attackAnimTimer = Math.max(actor.attackAnimTimer || 0, id === 'spark' ? 0.66 : (id === 'dash' ? 0.60 : 0.54));
    actor.animState = (actor.superAnimTimer > 0) ? 3 : 2;
    const aimCos = Math.cos(angle);
    if (aimCos < -0.1) actor.facingLeft = true;
    else if (aimCos > 0.1) actor.facingLeft = false;

    if (actor.isPlayer) window.Starlight.Audio.playShoot(id);

    if (id === 'splash') {
      this.triggerFireRecoil(actor, angle, '#7dd3fc', 24);
      const pellets = 5;
      const spread = actor.char.aimSpread;
      for (let i = 0; i < pellets; i++) {
        const a = angle - spread / 2 + (spread * i) / (pellets - 1);
        this.spawnProjectile({
          owner: actor,
          x: actor.x + Math.cos(a) * 18,
          y: actor.y + Math.sin(a) * 18,
          angle: a,
          speed: 550 * bSpd,
          range: actor.char.attackRange,
          radius: 9.5,
          damage: Math.round(350 * dmgScale),
          color: '#38bdf8',
          glow: '#bae6fd',
          superGain: 7,
          shape: 'droplet',
          easing: 'out'
        });
      }
    } else if (id === 'spark') {
      for (let i = 0; i < 3; i++) {
        actor.pendingShots.push({
          delay: i * 0.145,
          fn: () => {
            if (actor.dead || actor.trapped) return;
            const a = (actor.burstAngle ?? actor.aimAngle) + (Math.random() - 0.5) * 0.04;
            this.triggerFireRecoil(actor, a, '#fef08a', 17);
            this.spawnProjectile({
              owner: actor,
              x: actor.x + Math.cos(a) * 20,
              y: actor.y + Math.sin(a) * 20,
              angle: a,
              speed: 760 * bSpd,
              range: actor.char.attackRange,
              radius: 8,
              damage: Math.round(370 * dmgScale),
              color: '#fbbf24',
              glow: '#fef08a',
              superGain: 10,
              shape: 'star',
              easing: 'out'
            });
          }
        });
      }
    } else if (id === 'bloom') {
      this.triggerFireRecoil(actor, angle, '#fbcfe8', 21);
      this.spawnProjectile({
        owner: actor,
        x: actor.x + Math.cos(angle) * 20,
        y: actor.y + Math.sin(angle) * 20,
        angle,
        speed: 520 * bSpd,
        range: actor.char.attackRange,
        radius: 15,
        damage: Math.round((this.isBattleRoyale() ? 780 : 620) * dmgScale),
        healAlly: isRaidBot ? 380 : 680, // AI 힐러가 무한 불사로 만들지 않도록 절제!
        pierceAllies: true,
        color: '#f472b6',
        glow: '#fbcfe8',
        superGain: 16,
        shape: 'petal',
        easing: 'out'
      });
    } else if (id === 'dash') {
      for (let i = 0; i < 2; i++) {
        actor.pendingShots.push({
          delay: i * 0.175,
          fn: () => {
            if (actor.dead || actor.trapped) return;
            const a = actor.burstAngle ?? actor.aimAngle;
            actor.x += Math.cos(a) * 6;
            actor.y += Math.sin(a) * 6;
            this.resolveTileCollision(actor);
            this.triggerFireRecoil(actor, a, '#6ee7b7', 20);
            this.spawnProjectile({
              owner: actor,
              x: actor.x + Math.cos(a) * 18,
              y: actor.y + Math.sin(a) * 18,
              angle: a,
              speed: 600 * bSpd,
              range: actor.char.attackRange,
              radius: 13,
              damage: Math.round(480 * dmgScale),
              color: '#34d399',
              glow: '#a7f3d0',
              superGain: 14,
              shape: 'crescent',
              easing: 'out'
            });
          }
        });
      }
    } else if (id === 'popo') {
      this.triggerFireRecoil(actor, angle, '#c4b5fd', 18);
      const dist = Math.max(85, Math.min(actor.char.attackRange, targetDist || actor.char.attackRange * 0.72));
      const tx = actor.x + Math.cos(angle) * dist;
      const ty = actor.y + Math.sin(angle) * dist;
      this.lobbed.push({
        owner: actor,
        kind: 'paint',
        startX: actor.x,
        startY: actor.y,
        targetX: tx,
        targetY: ty,
        elapsed: 0,
        duration: (0.55 + (dist / actor.char.attackRange) * 0.2) / Math.max(0.75, bSpd),
        arcHeight: 75,
        radius: actor.char.aimRadius,
        impactDamage: Math.round(460 * dmgScale),
        zoneDps: Math.round(145 * dmgScale),
        zoneDuration: 2.3,
        color: '#a78bfa',
        superGain: blitz ? 0 : 13
      });
    } else if (id === 'volt') {
      this.triggerFireRecoil(actor, angle, '#fdba74', 21);
      this.spawnProjectile({
        owner: actor,
        x: actor.x + Math.cos(angle) * 22,
        y: actor.y + Math.sin(angle) * 22,
        angle,
        speed: 580 * bSpd,
        range: actor.char.attackRange,
        radius: 14,
        damage: Math.round(1000 * dmgScale),
        color: '#f59e0b',
        glow: '#fed7aa',
        superGain: 22,
        shape: 'gear',
        easing: 'out'
      });
    } else if (id === 'snow') {
      const S = window.Starlight.Supers.SNOW;
      this.triggerFireRecoil(actor, angle, '#e3efff', 20);
      this.spawnProjectile({
        owner: actor,
        x: actor.x + Math.cos(angle) * 22,
        y: actor.y + Math.sin(angle) * 22,
        angle,
        speed: S.speed * bSpd,
        range: actor.char.attackRange,
        radius: S.size,
        damage: Math.round(S.damage * dmgScale),
        color: '#ffffff',
        glow: '#a9c8f0',
        superGain: S.gain,
        slowHit: S.sec,
        shape: 'snowball',
        easing: 'out'
      });
    } else if (id === 'luna') {
      const L = window.Starlight.Supers.LUNA;
      this.triggerFireRecoil(actor, angle, '#e0e7ff', 22);
      this.spawnProjectile({
        owner: actor,
        x: actor.x + Math.cos(angle) * 22,
        y: actor.y + Math.sin(angle) * 22,
        angle,
        speed: L.speed * bSpd,
        range: actor.char.attackRange,
        radius: L.radius,
        damage: L.minDmg,
        grow: dmgScale,
        farGain: L.farGain,
        color: '#818cf8',
        glow: '#fef08a',
        superGain: L.gain,
        shape: 'crescent_snipe',
        easing: 'none'
      });
    } else if (id === 'nabi') {
      this.triggerAttackLunge(actor, angle, 9.5);
      if (actor.hook) { actor.hook.quiet = true; actor.superAnimTimer = 0; actor.animState = 2; } // 끌어오자마자 휘두른다
      actor.pendingShots.push({ delay: window.Starlight.Supers.ROD.delay, fn: () => { if (!actor.dead && !actor.trapped) this.swingRod(actor, actor.burstAngle ?? actor.aimAngle, blitz); } });
    }

    return true;
  }

  // ===== 나비의 낚싯대와 빨판 (규칙은 js/supers.js, 함께하기는 server/raid_sim.js) =====
  // 봇이 상대와 두고 싸우는 거리
  fightDist(bot) {
    return bot.char.id === 'nabi' ? 50 : Math.max(150, bot.char.attackRange * 0.72);
  }

  // 봇이 상대를 보고 싸우기 시작하는 거리. 루나는 멀리서부터 싸운다
  engageDist(bot) {
    if (bot.char.id === 'luna') return bot.char.attackRange * (bot.ai.engaged ? 1 : 0.9);
    return bot.ai.engaged ? 345 : 290;
  }

  // 나비는 낚싯대가 닿을 때만 자동으로 휘두른다. 다른 캐릭터는 늘 true
  rodReach(actor, t) {
    return actor.char.id !== 'nabi' || Math.hypot(t.x - actor.x, t.y - actor.y) <= actor.char.attackRange + (t.radius || 28) - 6;
  }

  swingRod(actor, angle, blitz) {
    const { ROD, rodHits, rayLen } = window.Starlight.Supers;
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    const range = actor.char.attackRange;
    const spread = actor.char.aimSpread;
    const damage = Math.round(ROD.damage * this.getActorDamageScale(actor));
    actor.rodAt = this.time;
    this.addSuperFx({ kind: 'rod_swing', x: actor.x, y: actor.y, angle, radius: range, maxLife: 0.26, alphaMult: !actor.isPlayer && actor.team === 'blue' ? 0.45 : 1 });
    const reach = (t) => {
      if (!rodHits(actor.x, actor.y, angle, range, spread, t)) return false;
      const d = Math.hypot(t.x - actor.x, t.y - actor.y);
      const k = d > 0 ? Math.max(0, d - t.radius) / d : 0; // 몸 앞쪽까지 벽이 없어야 한다
      return this.isClearShot(actor.x, actor.y, actor.x + (t.x - actor.x) * k, actor.y + (t.y - actor.y) * k);
    };
    let gain = 0;
    const hit = (t, isBossUnit) => this.applyDamage(t, damage, actor, isBossUnit, false, { angle: Math.atan2(t.y - actor.y, t.x - actor.x), charId: 'nabi' });
    // 앞에 있는 상자는 한 번씩만 맞는다
    const crates = new Set();
    if (this.isBattleRoyale()) {
      for (let i = 0; i <= 8; i++) {
        rayLen(actor.x, actor.y, angle - spread / 2 + (spread * i) / 8, range, TILE_SIZE, (c, r) => {
          const t = this.getTile(c, r);
          if (t === TILE.CRATE) crates.add(`${c},${r}`);
          return this.isSolidForBullet(t);
        });
      }
    }
    if (!this.isRoyaleTruce()) {
      for (const a of this.actors) {
        if (a.team === actor.team || a.dead || a.trapped || a.leap || !reach(a)) continue;
        hit(a, false);
        gain = 1;
      }
      for (const rb of this.robots) {
        if (rb.dead || rb.broken || rb.team === actor.team || !reach(rb)) continue;
        this.hurtRobot(rb, damage, actor);
        gain = Math.max(gain, 0.5);
      }
    }
    for (const key of crates) { const [c, r] = key.split(',').map(Number); this.damageCrateAt(c, r, damage, actor); }
    if (actor.team === 'blue') {
      for (const m of this.minions) if (!m.dead && reach(m)) { hit(m, true); gain = 1; }
      if (this.boss && !this.boss.dead && reach(this.boss)) { hit(this.boss, true); gain = Math.max(gain, 0.65); }
    }
    if (gain && !blitz) this.addSuperCharge(actor, ROD.gain * gain);
  }

  // 자동 조준과 봇: 아무도 구하지 않고 있는, 멀리 갇힌 친구가 똑바로 보이면 그 친구에게 던진다
  hookFriend(actor) {
    if (actor.char.id !== 'nabi' || !this.boss) return null;
    let best = null;
    let bestD = actor.char.superRange;
    for (const f of this.actors) {
      if (!f.trapped || f.team !== actor.team || f.knockback) continue;
      const d = Math.hypot(f.x - actor.x, f.y - actor.y);
      if (d < window.Starlight.Supers.HOOK.friendMin || d >= bestD || !this.isClearShot(actor.x, actor.y, f.x, f.y)) continue;
      if (this.actors.some((a) => a.team === f.team && !a.dead && !a.trapped && Math.hypot(a.x - f.x, a.y - f.y) <= 92)) continue;
      best = f; bestD = d;
    }
    return best ? { angle: Math.atan2(best.y - actor.y, best.x - actor.x), dist: bestD, target: best } : null;
  }

  // 밀려나거나 끌려가는 움직임 한 걸음. 다 끝나면 true
  stepKnock(e, dt) {
    const kb = e.knockback;
    kb.elapsed += dt;
    const t = Math.min(1, kb.elapsed / kb.duration);
    const easeOut = 1 - Math.pow(1 - t, 3);
    e.x = kb.startX + (kb.targetX - kb.startX) * easeOut;
    e.y = kb.startY + (kb.targetY - kb.startY) * easeOut;
    e.z = Math.sin(t * Math.PI) * kb.arcHeight;
    if (t < 1) return false;
    e.z = 0;
    e.knockback = null;
    this.resolveTileCollision(e);
    return true;
  }

  pullTo(actor, t) {
    const { HOOK, hookSpot } = window.Starlight.Supers;
    const spot = hookSpot(actor, t);
    if (!spot) return;
    const safe = this.findSafeLanding(t.x, t.y, spot.x, spot.y, t.radius);
    t.dash = null;
    t.knockback = { startX: t.x, startY: t.y, targetX: safe.x, targetY: safe.y, elapsed: 0, duration: HOOK.pull, arcHeight: 12 };
  }

  updateHook(actor, dt) {
    const { HOOK, hookStep, hookSpot, rayLen } = window.Starlight.Supers;
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    const h = actor.hook;
    const damage = Math.round(HOOK.damage * h.scale);
    const near = (t, x, y) => Math.hypot(t.x - x, t.y - y) <= t.radius + HOOK.radius;
    const info = { sup: true, angle: h.angle, charId: 'nabi', cast: h.cast };
    const loud = actor.isPlayer || (this.player && Math.hypot(actor.x - this.player.x, actor.y - this.player.y) < 420);
    const stick = () => { if (loud) window.Starlight.Audio.playSuperImpact('nabi'); };
    const done = hookStep(actor, h, dt, {
      len: (angle) => rayLen(actor.x, actor.y, angle, actor.char.superRange, TILE_SIZE, (c, r) => this.isSolidForBullet(this.getTile(c, r))),
      thrown: () => { if (loud) window.Starlight.Audio.playSuperImpact('nabithrow'); },
      touch: (x, y) => {
        if (this.isRoyaleTruce()) return null;
        for (const a of this.actors) {
          if (a.team === actor.team || a.dead || a.trapped || a.leap || !near(a, x, y)) continue;
          this.applyDamage(a, damage, actor, false, false, info);
          if (!a.dead) this.pullTo(actor, a);
          stick();
          return a;
        }
        for (const rb of this.robots) {
          if (rb.dead || rb.broken || rb.team === actor.team || !near(rb, x, y)) continue;
          this.hurtRobot(rb, damage, actor, h.angle);
          return rb;
        }
        if (actor.team !== 'blue') return null;
        // 갇힌 친구는 한 명만 끌어오고, 빨판은 계속 날아간다
        if (!h.friend) {
          const f = this.actors.find((a) => a.trapped && a.team === actor.team && near(a, x, y) && hookSpot(actor, a));
          if (f) { h.friend = f; this.pullTo(actor, f); stick(); }
        }
        for (const m of this.minions) {
          if (m.dead || !near(m, x, y)) continue;
          this.applyDamage(m, damage, actor, true, false, info);
          if (!m.dead) this.pullTo(actor, m);
          stick();
          return m;
        }
        if (this.boss && !this.boss.dead && near(this.boss, x, y)) {
          this.applyDamage(this.boss, Math.round(HOOK.boss * h.scale), actor, true, false, info);
          stick();
          return { x, y }; // 끌려오지 않으므로 닿은 자리에 붙어 있다
        }
        return null;
      },
      wall: (x, y) => {
        const c = Math.floor(x / TILE_SIZE);
        const r = Math.floor(y / TILE_SIZE);
        if (this.isBattleRoyale() && this.getTile(c, r) === TILE.CRATE) this.damageCrateAt(c, r, damage, actor);
      }
    });
    if (done) actor.hook = null;
    else if (!h.quiet) actor.superAnimTimer = Math.max(actor.superAnimTimer, 0.1);
  }

  // 놓는 궁극기를 놓기 좋은 자리 (규칙은 js/supers.js)
  superSpot(actor) {
    const foes = [];
    const allies = [];
    for (const a of this.actors) {
      if (a.dead) continue;
      if (a.team === actor.team) allies.push({ x: a.x, y: a.y, need: a.trapped ? 0.1 : 1 - a.hp / a.maxHp });
      else if (!a.trapped && !a.leap && !this.isRoyaleTruce() && this.isVisibleToTeam(a, actor.team) && Math.hypot(a.x - actor.x, a.y - actor.y) < 760) foes.push({ x: a.x, y: a.y, w: 1.5 - a.hp / a.maxHp / 2 });
    }
    for (const m of this.minions) if (!m.dead) foes.push({ x: m.x, y: m.y, w: 0.6 });
    if (this.boss && !this.boss.dead) foes.push({ x: this.boss.x, y: this.boss.y, w: 3 });
    const size = window.Starlight.CONFIG.COMBAT.ROBOT.radius;
    return window.Starlight.Supers.spot(actor.char.id, actor, actor.char.superRange, actor.char.superRadius, foes, allies, (x, y) => this.isPointWalkable(x, y, size), (...q) => this.isClearShot(...q));
  }

  // aimed: 자리를 직접 겨눴는지 (볼트의 로봇만 구분한다)
  tryCastSuper(actor, angle, targetDist = null, aimed = false) {
    if (actor.dead || actor.trapped || actor.leap || actor.dash || actor.beam || actor.hook || actor.lunaCast || actor.backstep) return false;
    if (actor.superCharge < 100) return false;

    actor.superCharge = 0;
    actor.revealTimer = window.Starlight.CONFIG.COMBAT.BUSH_SHOOT_REVEAL;
    actor.aimAngle = angle;

    const isRaid = this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID;
    const superBoost = isRaid ? window.Starlight.CONFIG.COMBAT.RAID_SUPER_BOOST : 1;
    const dmgScale = this.getActorDamageScale(actor) * superBoost;
    const id = actor.char.id;
    const isRaidBot = isRaid && !actor.isPlayer;
    // 이번 필살기가 준 피해·회복을 모두 더해 보여 준다
    const cast = actor.isPlayer ? { id: this.nextId++, dmg: 0, heal: 0, hits: new Set(), best: this.superBest } : null;

    // 묵직한 필살기 모션 상태 동기화 (3: SUPER 포즈 충분히 유지 + 시전 방향 시선 고정!)
    actor.superAnimTimer = Math.max(actor.superAnimTimer || 0, id === 'splash' ? 0.96 : (id === 'dash' ? 0.84 : (id === 'spark' ? window.Starlight.Supers.BEAM.sec : (id === 'nabi' ? 0.5 : (id === 'luna' ? 0.44 : 0.90)))));
    actor.animState = 3;
    const supCos = Math.cos(angle);
    if (supCos < -0.1) actor.facingLeft = true;
    else if (supCos > 0.1) actor.facingLeft = false;

    if (!this.isBattleRoyale() || actor.isPlayer || (this.player && Math.hypot(actor.x - this.player.x, actor.y - this.player.y) < 520)) {
      window.Starlight.Audio.playSuperCast(id);
    }
    this.triggerFireRecoil(actor, angle, '#fde047', 28);
    // ⚡ 모든 궁극기 공통 대형 발동 버스트 + 컷인 배너 + 화면 골든 플래시! (동료 AI 이펙트는 투명도 0.45로 조연 분리!)
    const superAlpha = (!actor.isPlayer && actor.team === 'blue') ? 0.45 : 1;
    this.addSuperFx({ kind: 'cast_burst', x: actor.x, y: actor.y, color: actor.char.color, accent: actor.char.accent, maxLife: 0.48, alphaMult: superAlpha });
    this.spawnParticles(actor.x, actor.y, '#fde047', 18, 220, 6, 0.55);
    if (actor.isPlayer) {
      this.superFlash = 0.28;
      this.addShake(11);
      // 쓰는 순간: 아주 짧게 멈추고, 배경이 어두워지며 화면이 다가간다
      this.superDim = 0.5;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
      this.cameraZoom = Math.max(this.cameraZoom, 1.1);
      this.superCallout = {
        text: `${actor.char.emoji} ${actor.char.name} — ${actor.char.superName}!!`,
        charId: id,
        color: actor.char.color,
        big: true, name: actor.char.name, title: actor.char.superName, // 얼굴이 크게 등장한다 (js/fx_shapes.js)
        timer: 1.25,
        maxTimer: 1.25
      };
    }

    if (id === 'splash') {
      const dist = Math.min(actor.char.superRange, targetDist || actor.char.superRange * 0.8);
      const safe = this.findSafeLanding(
        actor.x, actor.y,
        actor.x + Math.cos(angle) * dist,
        actor.y + Math.sin(angle) * dist,
        actor.radius
      );
      this.spawnParticles(actor.x, actor.y, '#38bdf8', 18, 190, 6, 0.48);
      actor.leap = {
        startX: actor.x, startY: actor.y,
        targetX: safe.x, targetY: safe.y,
        elapsed: 0, duration: window.Starlight.Supers.SPLASH.air,
        radius: actor.char.superRadius,
        damage: Math.round(window.Starlight.Supers.SPLASH.damage * dmgScale),
        geyserDamage: Math.round(window.Starlight.Supers.SPLASH.geyserDamage * dmgScale),
        cast
      };
    } else if (id === 'spark') {
      const { BEAM } = window.Starlight.Supers;
      actor.beam = { left: BEAM.sec, age: 0, angle, len: actor.char.superRange, tick: BEAM.first, damage: Math.round(1580 * dmgScale * BEAM.mult), hitIds: new Set(), cast };
      this.addSuperFx({ kind: 'mega_cannon_muzzle', x: actor.x + Math.cos(angle) * 20, y: actor.y + Math.sin(angle) * 20, angle, maxLife: 0.44, alphaMult: superAlpha });
      this.spawnParticles(actor.x, actor.y, '#fef08a', 24, 260, 6.5, 0.55);
      this.addShake(14);
    } else if (id === 'bloom') {
      const dist = Math.min(actor.char.superRange, targetDist || 120);
      const tx = Math.max(70, Math.min(this.getWorldWidth() - 70, actor.x + Math.cos(angle) * dist));
      const ty = Math.max(70, Math.min(this.getWorldHeight() - 70, actor.y + Math.sin(angle) * dist));
      this.spawnParticles(actor.x, actor.y, '#fbcfe8', 22, 190, 6, 0.55);
      this.lobbed.push({
        owner: actor,
        kind: 'heal_garden',
        isSuper: true,
        cast,
        startX: actor.x, startY: actor.y,
        targetX: tx, targetY: ty,
        elapsed: 0, duration: 0.48, arcHeight: 85,
        radius: actor.char.superRadius,
        zoneDuration: isRaid ? window.Starlight.CONFIG.COMBAT.RAID_GARDEN_SEC : 5.5,
        healPerSec: Math.round((isRaidBot ? 240 : 440) * superBoost * (isRaid ? window.Starlight.CONFIG.COMBAT.RAID_GARDEN_HEAL : 1) * window.Starlight.Supers.GARDEN.slow),
        color: '#f472b6'
      });
    } else if (id === 'dash') {
      actor.dash = {
        vx: Math.cos(angle) * 900 * this.tempo.moveMult,
        vy: Math.sin(angle) * 900 * this.tempo.moveMult,
        remaining: window.Starlight.Supers.DASH.first / (900 * this.tempo.moveMult),
        leg: 1,
        wait: 0,
        base: 980 * dmgScale,
        damage: Math.round(980 * dmgScale * window.Starlight.Supers.DASH.mult[0]),
        cast,
        hitIds: new Set(),
        afterTimer: 0
      };
      this.addSuperFx({ kind: 'wind_slashes', x: actor.x, y: actor.y, angle, maxLife: 0.46, alphaMult: superAlpha });
      this.addShake(11);
      actor.magnetTimer = 4.2;
      this.addFloater(actor.x, actor.y - 24, '💨 질풍 연속 베기!', '#34d399', 17);
    } else if (id === 'popo') {
      const dist = Math.min(actor.char.superRange, targetDist || 260);
      const cx = actor.x + Math.cos(angle) * dist;
      const cy = actor.y + Math.sin(angle) * dist;
      const colors = ['#a855f7', '#9333ea', '#9333ea', '#a855f7', '#9333ea']; // 포포 색의 물감 두 가지
      const offsets = [[0, 0], [-70, -45], [70, -45], [-65, 55], [65, 55]];
      offsets.forEach(([ox, oy], idx) => {
        this.lobbed.push({
          owner: actor,
          kind: 'paint',
          isSuper: true,
          cast,
          startX: actor.x, startY: actor.y,
          targetX: cx + ox, targetY: cy + oy,
          elapsed: 0, duration: 0.52 + idx * 0.07, arcHeight: 112,
          radius: 82,
          impactDamage: Math.round(window.Starlight.Supers.KING.small * dmgScale),
          zoneDps: Math.round(155 * dmgScale),
          zoneDuration: 3.0,
          color: colors[idx],
          superGain: 0
        });
      });
      const king = window.Starlight.Supers.KING;
      this.lobbed.push({
        owner: actor, kind: 'paint', isSuper: true, king: true, cast,
        startX: actor.x, startY: actor.y, targetX: cx, targetY: cy,
        elapsed: 0, duration: king.delay, arcHeight: 330, radius: king.radius,
        impactDamage: Math.round(king.damage * dmgScale), zoneDps: Math.round(155 * dmgScale), zoneDuration: king.zone,
        color: '#a855f7', superGain: 0
      });
    } else if (id === 'volt') {
      const robot = window.Starlight.CONFIG.COMBAT.ROBOT;
      // 직접 겨눴으면 그 자리에, 자동 조준이면 상대에게 붙지 않게 나와 상대 사이에 세운다
      const want = aimed ? (targetDist || 160) : (targetDist || 230) - 130;
      const dist = Math.max(56, Math.min(actor.char.superRange, want));
      const safe = this.findSafeLanding(actor.x, actor.y, actor.x + Math.cos(angle) * dist, actor.y + Math.sin(angle) * dist, robot.radius);
      this.spawnParticles(actor.x, actor.y, '#fdba74', 16, 180, 5.5, 0.45);
      this.lobbed.push({
        owner: actor,
        kind: 'robot',
        isSuper: true,
        cast,
        startX: actor.x, startY: actor.y,
        targetX: safe.x, targetY: safe.y,
        elapsed: 0, duration: 0.46, arcHeight: 92,
        radius: actor.char.superRadius,
        shotDamage: Math.round(robot.damage * dmgScale),
        boomDamage: Math.round(window.Starlight.Supers.NUT.damage * dmgScale),
        color: actor.char.color
      });
    } else if (id === 'luna') {
      actor.lunaCast = { wait: window.Starlight.Supers.LUNA.windup, angle, damage: Math.round(window.Starlight.Supers.LUNA.superDmg * dmgScale), cast, aimed };
    } else if (id === 'snow') {
      this.raiseIgloo(actor, cast);
    } else if (id === 'nabi') {
      actor.hook = { phase: 0, wait: window.Starlight.Supers.HOOK.aim, angle, len: 0, x: actor.x, y: actor.y, d: 0, target: null, friend: null, scale: dmgScale, cast };
    }
    return true;
  }

  // ===== 루나의 유성 관통탄 (규칙은 js/supers.js, 함께하기는 server/raid_sim.js) =====
  stopLuna(actor) {
    if (actor.backstep) actor.z = 0;
    actor.lunaCast = null;
    actor.backstep = null;
  }

  // 겨누는 동안 조준을 따라가다가, 시간이 되면 유성을 쏘고 뒤로 물러난다
  updateLunaCast(actor, dt, input) {
    const { LUNA, lunaSees, turnTo } = window.Starlight.Supers;
    const lc = actor.lunaCast;
    if (actor.isPlayer && lc.aimed && input) lc.angle = Math.atan2(input.aimWorldY - actor.y, input.aimWorldX - actor.x);
    else {
      const smart = this.findSmartAim(actor);
      if (smart.target) lc.angle = turnTo(lc.angle, smart.angle, (actor.isPlayer ? 3 : 1.2) * dt);
    }
    actor.aimAngle = lc.angle;
    actor.revealTimer = Math.max(actor.revealTimer || 0, 0.4);
    lc.wait -= dt;
    if (lc.wait > 0) return;
    actor.lunaCast = null;
    const a = lc.angle;
    const range = actor.char.superRange;
    const mx = actor.x + Math.cos(a) * 30;
    const my = actor.y + Math.sin(a) * 30;
    this.spawnProjectile({
      owner: actor, x: mx, y: my, angle: a, speed: LUNA.superSpeed * this.tempo.bulletMult, range, radius: LUNA.superRadius,
      damage: lc.damage, color: '#6366f1', glow: '#fef08a', superGain: 0, shape: 'meteor_pierce', easing: 'none',
      pierceEnemies: true, pierceWalls: true, breaksCrates: true, cast: lc.cast
    });
    this.triggerFireRecoil(actor, a, '#fef08a', 34);
    this.addSuperFx({ kind: 'moon_burst', x: mx, y: my, radius: 80, maxLife: 0.62, alphaMult: !actor.isPlayer && actor.team === 'blue' ? 0.45 : 1 });
    if (actor.isPlayer) this.addShake(10);
    if (actor.isPlayer || (this.player && Math.hypot(actor.x - this.player.x, actor.y - this.player.y) < 420)) window.Starlight.Audio.playSuperImpact('luna');
    if (!this.isRoyaleTruce()) {
      for (const t of this.actors) {
        if (t.team === actor.team || t.dead || !lunaSees(actor.x, actor.y, a, range, t)) continue;
        t.revealTimer = Math.max(t.revealTimer || 0, LUNA.revealSec);
        if (t.inBush) this.addShockwave(t.x, t.y, 44, '#e0e7ff', 0.3, 5);
      }
    }
    const safe = this.findSafeLanding(actor.x, actor.y, actor.x - Math.cos(a) * LUNA.backstep, actor.y - Math.sin(a) * LUNA.backstep, actor.radius);
    actor.backstep = { sx: actor.x, sy: actor.y, tx: safe.x, ty: safe.y, el: 0 };
    actor.moveVx = 0;
    actor.moveVy = 0;
    actor.superAnimTimer = Math.max(actor.superAnimTimer || 0, LUNA.backstepSec + 0.12);
  }

  // ===== 눈꽃의 이글루 (규칙은 js/supers.js, 함께하기는 server/raid_sim.js) =====
  raiseIgloo(actor, cast) {
    const S = window.Starlight.Supers.SNOW;
    const raid = this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID;
    for (const old of this.igloos) if (old.owner === actor) this.endIgloo(old, false); // 한 사람이 1채만 세운다
    if (cast) cast.guard = true;
    const hp = raid ? S.hpRaid : S.hp;
    const sec = raid ? S.timeRaid : S.time;
    this.igloos.push({ owner: actor, team: actor.team, cast, x: actor.x, y: actor.y, hp, maxHp: hp, timer: sec, age: 0, flash: 0, dead: false });
    this.addSuperFx({ kind: 'igloo_rise', x: actor.x, y: actor.y, radius: S.radius, maxLife: 0.62, alphaMult: !actor.isPlayer && actor.team === 'blue' ? 0.6 : 1 });
    if (actor.isPlayer) {
      window.Starlight.Audio.playSuperImpact('snow');
      this.addShake(8);
    }
  }

  iglooOurs(ig, t) {
    return ig.owner === t || (!this.isBattleRoyale() && ig.team === t.team);
  }

  // broken: 많이 맞아 부서졌는지 (아니면 녹아 사라진다)
  endIgloo(ig, broken) {
    if (ig.dead) return;
    ig.dead = true;
    if (broken) this.addSuperFx({ kind: 'igloo_break', x: ig.x, y: ig.y, radius: window.Starlight.Supers.SNOW.radius, maxLife: 0.7 });
    this.spawnParticles(ig.x, ig.y, '#ffffff', 12, 150, 6, 0.6);
    this.spawnParticles(ig.x, ig.y, '#a9c8f0', 8, 120, 5, 0.6);
    if (ig.owner.isPlayer) {
      window.Starlight.Audio.playIglooEnd(broken);
      if (broken) this.addShake(9);
    }
  }

  // 이글루가 대신 맞는다. 막아 준 양을 돌려준다. who: 지켜 준 사람
  hurtIgloo(ig, dmg, attacker, x, y, who) {
    const took = Math.min(ig.hp, dmg);
    ig.hp -= dmg;
    ig.owner.stats.healingDone += Math.round(took);
    if (ig.cast) this.logCast(ig.cast, 0, Math.round(took), who);
    if (ig.flash <= 0) {
      this.spawnParticles(x, y, '#ffffff', 4, 120, 4.5, 0.35);
      if (ig.owner.isPlayer || (attacker && attacker.isPlayer)) window.Starlight.Audio.playIglooHit();
    }
    ig.flash = 0.12;
    if (ig.hp <= 0) this.endIgloo(ig, true);
    return took;
  }

  // 이글루 안에 있으면 이글루가 먼저 맞고, 남은 피해를 돌려준다
  sheltered(t, dmg, attacker) {
    const { SNOW, shelter } = window.Starlight.Supers;
    const ig = shelter(this.igloos, t, attacker, (g) => this.iglooOurs(g, t));
    if (!ig) return dmg;
    const a = attacker ? Math.atan2(attacker.y - ig.y, attacker.x - ig.x) : Math.random() * Math.PI * 2;
    return Math.round(dmg - this.hurtIgloo(ig, dmg, attacker, ig.x + Math.cos(a) * SNOW.radius * 0.9, ig.y + Math.sin(a) * SNOW.radius * 0.8, t));
  }

  updateIgloos(dt) {
    if (!this.igloos.length) return;
    for (const ig of this.igloos) {
      ig.age += dt;
      ig.timer -= dt;
      if (ig.flash > 0) ig.flash -= dt;
      if (ig.timer <= 0 || (ig.owner.dead && this.isBattleRoyale())) this.endIgloo(ig, false);
    }
    this.igloos = this.igloos.filter((ig) => !ig.dead);
  }

  // ===== 볼트의 로봇 '너트' =====
  landRobot(lb) {
    const owner = lb.owner;
    if (owner.dead && this.isBattleRoyale()) return;
    const cfg = window.Starlight.CONFIG.COMBAT.ROBOT;
    // 한 사람이 1대만 세운다. 새로 세우면 먼저 있던 로봇은 곧바로 터진다
    const { NUT } = window.Starlight.Supers;
    for (const old of this.robots) if (old.owner === owner) old.timer = Math.min(old.timer, NUT.replaced);
    const sec = this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID ? cfg.secRaid : cfg.sec;
    this.robots.push({
      id: this.nextId++, isRobot: true, owner, team: owner.team, cast: lb.cast,
      x: lb.targetX, y: lb.targetY, radius: cfg.radius, hp: cfg.hp, maxHp: cfg.hp,
      timer: sec, maxTimer: sec, fireCd: 0.3, damage: lb.shotDamage, boomDamage: lb.boomDamage, beep: NUT.count + 1,
      left: lb.targetX < lb.startX, fire: 0, flash: 0, age: 0, dead: false
    });
    const alphaMult = !owner.isPlayer && owner.team === 'blue' ? 0.45 : 1;
    this.addSuperFx({ kind: 'robot_land', x: lb.targetX, y: lb.targetY, radius: lb.radius, color: owner.char.color, maxLife: 0.55, alphaMult });
    if (owner.isPlayer) {
      window.Starlight.Audio.playSuperImpact('volt');
      this.addShake(8);
    }
  }

  // 쇼다운에서 주인이 탈락하면 터지지 않고 돌아간다
  endRobot(rb) {
    if (rb.dead) return;
    rb.dead = true;
    this.spawnParticles(rb.x, rb.y, '#a5f3fc', 12, 110, 5, 0.5);
    if (rb.owner.isPlayer) window.Starlight.Audio.playRobotEnd(false);
  }

  // 부서진 너트: 멈춰 서서 잠깐 뒤에 약하게 터진다
  breakRobot(rb) {
    if (rb.dead || rb.broken) return;
    const { NUT } = window.Starlight.Supers;
    rb.broken = true;
    rb.hp = 0;
    rb.timer = Math.min(rb.timer, NUT.fuse);
    rb.boomDamage = Math.round(rb.boomDamage * NUT.brokenMult);
    this.addShockwave(rb.x, rb.y, 62, '#fdba74', 0.3, 5.5);
    this.spawnParticles(rb.x, rb.y, '#f59e0b', 14, 210, 5.5, 0.5);
    if (rb.owner.isPlayer) window.Starlight.Audio.playRobotEnd(true);
  }

  // 시간이 다 된 너트가 둘레의 상대를 휩쓸며 터진다
  explodeRobot(rb) {
    rb.dead = true;
    const { radius } = window.Starlight.Supers.NUT;
    const p = rb.owner;
    this.addSuperFx({ kind: 'nut_boom', x: rb.x, y: rb.y, radius, maxLife: 0.62, alphaMult: !p.isPlayer && p.team === 'blue' ? 0.45 : 1 });
    this.spawnParticles(rb.x, rb.y, '#f97316', 24, 320, 7.5, 0.6);
    this.spawnParticles(rb.x, rb.y, '#94a3b8', 14, 260, 5.5, 0.7);
    const near = p.isPlayer || (this.player && Math.hypot(rb.x - this.player.x, rb.y - this.player.y) < 420);
    if (near) {
      window.Starlight.Audio.playSuperImpact('nut');
      this.addShake(p.isPlayer ? 16 : 9);
    }
    this.breakCratesInRadius(rb.x, rb.y, radius * 0.85);
    this.superBlast(p, rb.x, rb.y, radius, rb.boomDamage, rb.cast);
  }

  // 궁극기 폭발: 둥근 범위 안의 상대 모두에게 피해를 준다
  superBlast(p, x, y, radius, damage, cast) {
    this.blastRobots(p, x, y, radius, damage);
    if (this.isRoyaleTruce()) return;
    const hit = (t, isBossUnit) => {
      if (Math.hypot(t.x - x, t.y - y) > radius + t.radius) return;
      this.applyDamage(t, damage, p, isBossUnit, false, { sup: true, angle: Math.atan2(t.y - y, t.x - x), cast });
    };
    for (const a of this.actors) if (a.team !== p.team && !a.dead && !a.trapped && !a.leap) hit(a, false);
    if (p.team === 'blue') {
      if (this.boss && !this.boss.dead) hit(this.boss, true);
      for (const m of this.minions) if (!m.dead) hit(m, true);
    }
  }

  hurtRobot(rb, dmg, attacker, angle = null) {
    if (rb.dead || rb.broken || dmg <= 0 || this.isRoyaleTruce()) return;
    rb.hp -= dmg;
    rb.flash = 0.08;
    const ang = angle ?? (attacker ? Math.atan2(rb.y - attacker.y, rb.x - attacker.x) : 0);
    const hx = rb.x - Math.cos(ang) * rb.radius * 0.55;
    const hy = rb.y - Math.sin(ang) * rb.radius * 0.55;
    const mine = !!(attacker && attacker.isPlayer);
    const color = attacker ? attacker.char.accent : '#fb7185';
    const FX = window.Starlight.FX;
    this.impactSparks.push(FX && FX.pixelFxSheet('hit')
      ? FX.makeHitSpark({ x: hx, y: hy, dir: ang, ch: attacker ? attacker.char.id : 'volt', color, size: 28, alphaMult: mine ? 1 : 0.6 })
      : { x: hx, y: hy, angle: Math.random() * Math.PI * 2, color, size: 28, alphaMult: mine ? 1 : 0.6, life: 0.2, maxLife: 0.2 });
    if (this.impactSparks.length > 36) this.impactSparks.shift();
    this.spawnParticles(hx, hy, '#fdba74', 4, 120, 3.6, 0.3);
    if (mine) {
      window.Starlight.Audio.playHit(0, attacker.char.id);
      this.addShockwave(hx, hy, 44, color, 0.27, 4.6);
      this.addShake(4);
      this.hitMarkers.push({ x: hx, y: hy, life: 0.26, maxLife: 0.26, isBushHit: false });
    }
    if (mine || rb.owner.isPlayer) this.addFloater(hx, hy - 12, `-${dmg}`, mine ? '#fde047' : '#fb7185', 15);
    if (rb.hp <= 0) this.breakRobot(rb);
  }

  // 둥근 범위 공격이 로봇에게 주는 피해. attacker가 없으면 보스의 공격이다
  blastRobots(attacker, x, y, radius, dmg) {
    for (const rb of this.robots) {
      if (rb.team === (attacker ? attacker.team : 'red') || Math.hypot(rb.x - x, rb.y - y) > radius + rb.radius) continue;
      this.hurtRobot(rb, dmg, attacker);
    }
  }

  // 대시의 연속 돌진: 가까운 상대에게 이어서 돌진한다
  nextDash(actor) {
    const { DASH, nextDash } = window.Starlight.Supers;
    const ds = actor.dash;
    const foes = this.actors.filter((a) => a.team !== actor.team && !a.dead && !a.trapped && !a.leap && this.isVisibleToTeam(a, actor.team));
    for (const rb of this.robots) if (!rb.dead && !rb.broken && rb.team !== actor.team) foes.push(rb);
    if (actor.team === 'blue') {
      if (this.boss && !this.boss.dead) foes.push(this.boss);
      for (const m of this.minions) if (!m.dead) foes.push(m);
    }
    const next = nextDash(foes, actor.x, actor.y, ds.hitIds, (x1, y1, x2, y2) => this.isClearShot(x1, y1, x2, y2));
    if (!next) { actor.dash = null; return; }
    const speed = DASH.speed * this.tempo.moveMult;
    ds.vx = Math.cos(next.angle) * speed;
    ds.vy = Math.sin(next.angle) * speed;
    ds.remaining = ds.total = next.len / speed;
    ds.wait = 0;
    ds.damage = Math.round(ds.base * DASH.mult[ds.leg]);
    ds.leg += 1;
    ds.hitIds = new Set();
    actor.aimAngle = next.angle;
    actor.superAnimTimer = Math.max(actor.superAnimTimer, 0.6);
    actor.facingLeft = Math.cos(next.angle) < 0;
    const near = actor.isPlayer || (this.player && Math.hypot(actor.x - this.player.x, actor.y - this.player.y) < 520);
    this.addSuperFx({ kind: 'wind_slashes', x: actor.x, y: actor.y, angle: next.angle, maxLife: 0.46, alphaMult: !actor.isPlayer && actor.team === 'blue' ? 0.45 : 1 });
    if (near) window.Starlight.Audio.playSuperCast('dash');
    if (actor.isPlayer) {
      this.addShake(9);
      this.addFloater(actor.x, actor.y - 34, `💨 ${ds.leg}연속!`, '#6ee7b7', 18 + ds.leg * 3);
    }
  }

  // 스파크의 휘두르는 레이저: 겨누는 쪽으로 돌아가며 닿는 상대를 계속 다치게 한다
  updateBeam(actor, dt, input) {
    const { BEAM, turnTo, rayLen, beamHits } = window.Starlight.Supers;
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    const bm = actor.beam;
    bm.left -= dt;
    if (bm.left <= 0) { actor.beam = null; return; }
    let want = bm.angle;
    if (actor.isPlayer && input && !this.settings.autoAimMode && !input.usingTouch) {
      want = Math.atan2(input.aimWorldY - actor.y, input.aimWorldX - actor.x);
    } else {
      const smart = this.findSmartAim(actor);
      if (smart.target) want = smart.angle;
    }
    bm.age += dt;
    bm.angle = turnTo(bm.angle, want, (actor.isPlayer ? BEAM.turn : BEAM.turnBot) * dt);
    actor.aimAngle = bm.angle;
    if (Math.abs(Math.cos(bm.angle)) > 0.1) actor.facingLeft = Math.cos(bm.angle) < 0;
    actor.revealTimer = Math.max(actor.revealTimer, 0.4);
    bm.tick -= dt;
    const hit = bm.tick <= 0;
    if (hit) bm.tick += BEAM.tick;
    bm.len = rayLen(actor.x, actor.y, bm.angle, actor.char.superRange, TILE_SIZE, (c, r) => {
      const t = this.getTile(c, r);
      if (t === TILE.WALL) return true;
      if (t === TILE.CRATE && hit) {
        if (this.isBattleRoyale()) {
          const info = this.crateHpMap.get(`${c},${r}`);
          this.damageCrateAt(c, r, Math.ceil((info ? info.maxHp : 2800) * BEAM.crate), actor);
        } else this.destroyCrateAt(c, r);
      }
      return false;
    });
    if (actor.isPlayer) this.addShake(3);
    if (!hit || this.isRoyaleTruce()) return;
    const strike = (t, isBossUnit) => {
      if (!beamHits(actor.x, actor.y, bm.angle, bm.len, t)) return;
      const first = !bm.hitIds.has(t.id); // 처음 닿는 순간만 궁극기 명중처럼 크게 보여 준다
      bm.hitIds.add(t.id);
      this.applyDamage(t, bm.damage, actor, isBossUnit, false, { angle: bm.angle, charId: 'spark', sup: first, cast: bm.cast });
    };
    for (const a of this.actors) if (a.team !== actor.team && !a.dead && !a.trapped && !a.leap) strike(a, false);
    for (const rb of this.robots) {
      if (!rb.dead && rb.team !== actor.team && beamHits(actor.x, actor.y, bm.angle, bm.len, rb)) this.hurtRobot(rb, bm.damage, actor, bm.angle);
    }
    if (actor.team === 'blue') {
      if (this.boss && !this.boss.dead) strike(this.boss, true);
      for (const m of this.minions) if (!m.dead) strike(m, true);
    }
  }

  // 두 자리 사이에 탄을 막는 벽이나 상자가 없는지
  isClearShot(x1, y1, x2, y2) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 16);
    for (let i = 1; i < n; i++) {
      if (this.isSolidForBullet(this.getTile(Math.floor((x1 + (x2 - x1) * i / n) / TILE_SIZE), Math.floor((y1 + (y2 - y1) * i / n) / TILE_SIZE)))) return false;
    }
    return true;
  }

  // 로봇이 쏠 상대: 사거리 안에서 가장 가깝고, 사이에 벽이 없는 상대
  robotTarget(rb) {
    if (this.isRoyaleTruce()) return null;
    let best = null;
    let bestD = window.Starlight.CONFIG.COMBAT.ROBOT.range;
    const look = (t) => {
      const d = Math.hypot(t.x - rb.x, t.y - rb.y) - (t.radius || 0);
      if (d < bestD && this.isClearShot(rb.x, rb.y, t.x, t.y)) { bestD = d; best = t; }
    };
    for (const a of this.actors) {
      if (a.team === rb.team || a.dead || a.trapped || a.leap) continue;
      // 수풀에 숨은 상대는 우리 편이나 로봇 가까이에 있을 때만 알아본다
      if (this.isVisibleToTeam(a, rb.team) || Math.hypot(a.x - rb.x, a.y - rb.y) <= window.Starlight.CONFIG.COMBAT.BUSH_REVEAL_DIST) look(a);
    }
    for (const o of this.robots) if (!o.dead && !o.broken && o.team !== rb.team) look(o);
    if (rb.team === 'blue') {
      for (const m of this.minions) if (!m.dead) look(m);
      if (this.boss && !this.boss.dead) look(this.boss);
    }
    return best;
  }

  updateRobots(dt) {
    if (!this.robots.length) return;
    const cfg = window.Starlight.CONFIG.COMBAT.ROBOT;
    const edge = window.Starlight.CONFIG.TILE_SIZE + this.stormInset;
    for (const rb of this.robots) {
      if (rb.dead) continue;
      rb.age += dt;
      rb.timer -= dt;
      if (rb.fire > 0) rb.fire -= dt;
      if (rb.flash > 0) rb.flash -= dt;
      if (rb.owner.dead && this.isBattleRoyale()) { this.endRobot(rb); continue; }
      if (rb.timer <= 0) { this.explodeRobot(rb); continue; }
      const left = Math.ceil(rb.timer);
      if (left < rb.beep) {
        rb.beep = left;
        if (rb.owner.isPlayer) window.Starlight.Audio.playRobotTick(left);
      }
      if (this.stormInset > 14 && (rb.x < edge || rb.x > this.getWorldWidth() - edge || rb.y < edge || rb.y > this.getWorldHeight() - edge)) {
        rb.hp -= rb.maxHp * 0.2 * dt;
        if (rb.hp <= 0) this.breakRobot(rb);
      }
      if (rb.broken) continue;
      const { NUT } = window.Starlight.Supers;
      if (rb.timer <= NUT.count) {
        // 터질 때가 되면 가까운 상대에게 다가간다
        const t = this.robotTarget(rb);
        const d = t ? Math.hypot(t.x - rb.x, t.y - rb.y) : 0;
        if (t && d > t.radius + rb.radius + 6) {
          const step = Math.min(NUT.walk * this.tempo.moveMult * dt, d - t.radius - rb.radius);
          rb.x += ((t.x - rb.x) / d) * step;
          rb.y += ((t.y - rb.y) / d) * step;
          this.resolveTileCollision(rb);
        }
      }
      rb.fireCd -= dt;
      if (rb.fireCd > 0) continue;
      const target = this.robotTarget(rb);
      if (!target) { rb.fireCd = 0.12; continue; }
      rb.fireCd = cfg.fireSec * this.tempo.reloadMult;
      rb.fire = 0.16;
      const angle = Math.atan2(target.y - rb.y, target.x - rb.x);
      if (Math.abs(Math.cos(angle)) > 0.1) rb.left = Math.cos(angle) < 0;
      if (rb.owner.isPlayer) window.Starlight.Audio.playRobotShot();
      this.spawnProjectile({
        owner: rb.owner,
        x: rb.x + Math.cos(angle) * 20,
        y: rb.y + Math.sin(angle) * 20,
        angle,
        speed: 600 * this.tempo.bulletMult,
        range: cfg.range + 40,
        radius: 9,
        damage: rb.damage,
        color: '#22d3ee',
        glow: '#cffafe',
        superGain: 0,
        shape: 'bolt',
        cast: rb.cast,
        rb: true
      });
    }
    this.robots = this.robots.filter((rb) => !rb.dead);
  }

  spawnProjectile(opts) {
    const team = opts.owner ? opts.owner.team : 'red';
    if ((team === 'blue' || this.isBattleRoyale()) && this.projectiles.length >= this.MAX_PROJECTILES - 24) {
      let evict = -1;
      for (let i = 0; i < this.projectiles.length; i++) {
        if ((this.isBattleRoyale() || this.projectiles[i].team === 'blue') && !this.projectiles[i].pierceEnemies) { evict = i; break; }
      }
      if (evict === -1) return;
      const old = this.projectiles.splice(evict, 1)[0];
      old.owner = null; old.hitIds.clear(); old.healedIds.clear();
      if (this._projPool.length < this.MAX_PROJECTILES) this._projPool.push(old);
    }
    // 별빛 난사로 쏜 탄은 궁극기를 채우지 않는다. 난사가 궁극기로 끝없이 이어지는 것을 막는다
    const gain = opts.owner && opts.owner.blitzTimer > 0 ? 0 : (opts.superGain ?? 10);
    let p = this._projPool.pop();
    if (p) {
      p.id = this.nextId++; p.owner = opts.owner; p.team = team;
      p.x = opts.x; p.y = opts.y;
      p.vx = Math.cos(opts.angle) * opts.speed; p.vy = Math.sin(opts.angle) * opts.speed;
      p.angle = opts.angle; p.speed = opts.speed; p.distTraveled = 0; p.range = opts.range;
      p.radius = opts.radius || 9; p.damage = opts.damage || 300;
      p.healAlly = opts.healAlly || 0; p.slowHit = opts.slowHit || 0;
      p.grow = opts.grow || 0; p.farGain = gain ? opts.farGain || 0 : 0; p.pierceWalls = !!opts.pierceWalls;
      p.pierceEnemies = !!opts.pierceEnemies; p.pierceAllies = !!opts.pierceAllies; p.breaksCrates = !!opts.breaksCrates;
      p.color = opts.color || '#ffffff'; p.glow = opts.glow || '#ffffff'; p.superGain = gain;
      p.shape = opts.shape || 'orb'; p.easing = opts.easing || 'linear'; p.age = 0;
      p.trail.length = 1; p.trail[0] = { x: opts.x, y: opts.y };
      p.cast = opts.cast || null;
      p.rb = !!opts.rb; // 로봇이 쏜 탄
      p.hitIds.clear(); p.healedIds.clear(); p.dead = false;
    } else {
      p = {
        id: this.nextId++, owner: opts.owner, team,
        x: opts.x, y: opts.y,
        vx: Math.cos(opts.angle) * opts.speed, vy: Math.sin(opts.angle) * opts.speed,
        angle: opts.angle, speed: opts.speed, distTraveled: 0, range: opts.range,
        radius: opts.radius || 9, damage: opts.damage || 300,
        healAlly: opts.healAlly || 0, slowHit: opts.slowHit || 0,
        grow: opts.grow || 0, farGain: gain ? opts.farGain || 0 : 0, pierceWalls: !!opts.pierceWalls, // 멀리 갈수록 세지는 탄 (루나)
        pierceEnemies: !!opts.pierceEnemies, pierceAllies: !!opts.pierceAllies, breaksCrates: !!opts.breaksCrates,
        color: opts.color || '#ffffff', glow: opts.glow || '#ffffff', superGain: gain,
        shape: opts.shape || 'orb', easing: opts.easing || 'linear', age: 0,
        trail: [{ x: opts.x, y: opts.y }],
        cast: opts.cast || null,
        rb: !!opts.rb,
        hitIds: new Set(), healedIds: new Set(), dead: false
      };
    }
    this.projectiles.push(p);
  }

  spawnBossMinion(count = 1) {
    if (!this.boss || this.boss.dead) return;
    const b = this.boss;
    const spec = b.spec;
    window.Starlight.Audio.playBossSkill(spec.patternStyle, 'minion');
    for (let i = 0; i < count; i++) {
      if (this.minions.filter((m) => !m.dead).length >= spec.minionMax + 2) break;
      const a = Math.random() * Math.PI * 2;
      const safe = this.findSafeLanding(b.x, b.y, b.x + Math.cos(a) * (b.radius + 38), b.y + Math.sin(a) * (b.radius + 38), 18);
      this.minions.push({
        id: this.nextId++,
        x: safe.x,
        y: safe.y,
        radius: 17,
        hp: 1300 + this.bossStage * 280,
        maxHp: 1300 + this.bossStage * 280,
        speed: (138 + this.bossStage * 7) * this.tempo.moveMult,
        color: spec.bodyColor,
        stroke: spec.strokeColor,
        hitCooldown: 0.4,
        hitFlash: 0,
        hitSquashTimer: 0,
        hitSquash: 0,
        flinchX: 0,
        flinchY: 0,
        facingLeft: true,
        walkPhase: 0,
        walkBlend: 0,
        dead: false
      });
    }
  }

  applyDamage(target, amount, attacker, isBossUnit = false, bypassShield = false, hitInfo = null) {
    if (!target || target.dead || target.trapped) return;
    if (!isBossUnit && target.leap) return;
    if (attacker && attacker !== target && this.isRoyaleTruce()) return;
    if (this.pendingEnd && target.isPlayer) return; // 이긴 뒤에는 더 다치지 않는다
    const isSuper = !!(hitInfo && hitInfo.sup); // 궁극기 직격

    let dmg = amount;
    if (!isBossUnit && !bypassShield) {
      if (target.shieldTimer > 0) dmg = Math.round(dmg * 0.45);
      else if (target.quizBuffTimer > 0 || (target.team === 'blue' && this.teamBuffTimer > 0)) {
        dmg = Math.round(dmg * 0.75); // 과잉 무적 방지를 위해 25% 경감으로 밸런스 조정
      }
    }

    let shieldedHit = false;
    if (target === this.boss && target.quizShieldActive && !bypassShield) {
      dmg = Math.max(10, Math.round(dmg * window.Starlight.CONFIG.COMBAT.SHIELD_DAMAGE_REDUCTION));
      shieldedHit = true;
      if (target.shieldHintCooldown <= 0) {
        target.shieldHintCooldown = 1.9;
        this.addFloater(target.x, target.y - target.radius - 20, '🚨 [Q] 퀴즈로 필살기 저지!', '#fde047', 16);
      }
    }

    if (dmg > 0 && !isBossUnit && !bypassShield && attacker !== target && this.igloos.length) dmg = this.sheltered(target, dmg, attacker);
    if (dmg <= 0) return;
    if (hitInfo && hitInfo.cast) this.logCast(hitInfo.cast, dmg, 0, target);
    target.hp = Math.max(0, target.hp - dmg);
    // 피격(Hit): 0.08초 흰색 플래시 + 순간 찌그러짐 (scaleX: 1.15, scaleY: 0.85)!
    target.hitFlash = isSuper ? 0.14 : 0.08;
    target.hitSquashTimer = 0.08;
    target.hitSquash = 1.0;
    if (!isBossUnit) {
      target.outOfCombatTimer = 0;
      target.revealTimer = Math.max(target.revealTimer, 0.9);
    }

    // 정확한 접촉 지점 + 입사각 + 무기 ID 계산 (6종 타격감 핵심!)
    const hAng = (hitInfo && typeof hitInfo.angle === 'number')
      ? hitInfo.angle
      : (attacker ? Math.atan2(target.y - attacker.y, target.x - attacker.x) : 0);
    const hx = (hitInfo && !isSuper && typeof hitInfo.x === 'number') // 궁극기는 맞은 상대의 몸에서 터진다
      ? hitInfo.x
      : (target.x - Math.cos(hAng) * (target.radius || 20) * 0.55);
    const hy = (hitInfo && !isSuper && typeof hitInfo.y === 'number') // 궁극기는 맞은 상대의 몸에서 터진다
      ? hitInfo.y
      : (target.y - Math.sin(hAng) * (target.radius || 20) * 0.55);
    const weaponId = (hitInfo && hitInfo.charId) || (attacker && attacker.char ? attacker.char.id : '');
    const isHeavy = bypassShield || isSuper || dmg >= 850;
    const isAllyAiFx = !!(attacker && !attacker.isPlayer && attacker.team === 'blue' && !bypassShield);
    const isDistantBrAi = this.isBattleRoyale() && !(attacker && attacker.isPlayer) && !target.isPlayer;
    const fxAlpha = isAllyAiFx ? 0.35 : (isDistantBrAi ? 0.45 : 1);

    // 1. 묵직한 피격 입사 방향 튕김(Flinch) + 보스 HP 바 흔들림!
    const flinchMag = isSuper ? 26 : isBossUnit ? (isHeavy ? 15.5 : 10.5) : (isHeavy ? 11.5 : 8.0);
    target.flinchX = Math.cos(hAng) * flinchMag;
    target.flinchY = Math.sin(hAng) * flinchMag;
    if (target === this.boss) this.bossHpJoltTimer = 0.22;

    if (attacker && attacker.stats) attacker.stats.damageDealt += dmg;
    if (attacker && attacker.isPlayer && !(hitInfo && hitInfo.rb)) {
      this.hitCombo = Math.min(8, this.hitCombo + 1);
      this.hitComboTimer = 1.6;
      window.Starlight.Audio.playHit(this.hitCombo, weaponId);
      // 4. 묵직한 카메라 킥 + 26~72ms 타격 히트스톱으로 확실한 손맛!
      const kickMag = isHeavy ? 8.8 : 5.2;
      this.cameraKickX = Math.max(-13, Math.min(13, this.cameraKickX + Math.cos(hAng) * kickMag));
      this.cameraKickY = Math.max(-13, Math.min(13, this.cameraKickY + Math.sin(hAng) * kickMag));
      this.addShake(isHeavy ? 9.8 : 4.5);
      if (bypassShield) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.072);
      } else if (dmg >= 900) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.052);
      } else if (isBossUnit || dmg >= 320) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.026);
      }
      this.hitMarkers.push({
        x: hx,
        y: hy,
        life: 0.26,
        maxLife: 0.26,
        isBushHit: !isBossUnit && target.inBush
      });
    } else if (target.isPlayer) {
      this.playerHitVignette = Math.min(1, this.playerHitVignette + 0.85);
      window.Starlight.Audio.playPlayerHurt();
    }

    // 5. 팝-바운스 포물선 데미지 숫자! (내 공격은 강조, AI 동료의 보스 공격은 150ms 단위로 합산!)
    const floaterCol = bypassShield ? '#4ade80' : (shieldedHit ? '#94a3b8' : (isBossUnit || (isSuper && attacker && attacker.isPlayer) ? '#fde047' : '#fb7185'));
    const isAllyAiBossHit = (target === this.boss) && attacker && !attacker.isPlayer && !bypassShield;
    if (isAllyAiBossHit) {
      if (this._allyBossDmg.sum === 0) this._allyBossDmg.timer = 0.15;
      this._allyBossDmg.sum += dmg;
      this._allyBossDmg.x = hx;
      this._allyBossDmg.y = hy;
    } else if (!isDistantBrAi || (this.player && Math.hypot(hx - this.player.x, hy - this.player.y) < 420)) {
      this.addFloater(
        hx,
        hy - 12,
        isSuper ? `💥 -${dmg}` : `-${dmg}`,
        floaterCol,
        isSuper && attacker && attacker.isPlayer ? 32 : bypassShield ? 24 : (isHeavy ? 21 : (isBossUnit ? 18 : 15)),
        isHeavy || (attacker && attacker.isPlayer && target === this.boss),
        isDistantBrAi ? 0.65 : 1
      );
    }

    // 3. 접촉면 방향성 스파크 분사 + 4각 임팩트 플래시 스타 + 쇼크웨이브 링!
    const swColor = bypassShield ? '#4ade80' : (shieldedHit ? '#cbd5e1' : (attacker && attacker.char ? attacker.char.accent : '#fde047'));
    const FX = window.Starlight.FX;
    const pixelHit = !!(FX && FX.pixelFxSheet('hit')); // 픽셀 불꽃이 주인공이라 고리와 선은 줄인다
    const sparkCount = pixelHit ? 2 : isHeavy ? 8 : 5;
    for (let i = 0; i < sparkCount; i++) {
      const spread = (Math.random() - 0.5) * 1.9;
      const sa = hAng + Math.PI + spread;
      const sp = (isHeavy ? 190 : 140) + Math.random() * 145;
      this._pushParticle(
        hx, hy,
        Math.cos(sa) * sp, Math.sin(sa) * sp,
        i % 2 === 0 ? '#ffffff' : swColor,
        isHeavy ? 3.5 : 2.6,
        0.19 + Math.random() * 0.1,
        'spark'
      );
    }
    const sparkSize = bypassShield ? 48 : (isHeavy ? 38 : 26);
    this.impactSparks.push(pixelHit
      ? FX.makeHitSpark({ x: hx, y: hy, dir: hAng, ch: attacker && attacker.char ? attacker.char.id : '', color: swColor, size: sparkSize, alphaMult: fxAlpha })
      : { x: hx, y: hy, angle: Math.random() * Math.PI * 2, color: swColor, size: sparkSize, alphaMult: fxAlpha, life: 0.20, maxLife: 0.20 });
    if (this.impactSparks.length > 36) this.impactSparks.shift();

    // 번개 계열 공격(스파크 일반·궁극기) 적중 시 vfx_sheet 우상 번개 이펙트 출력!
    if (weaponId === 'spark') {
      this.addLightningFx(hx, hy, isHeavy ? 116 : 72, fxAlpha);
    }

    this.spawnParticles(hx, hy, shieldedHit ? '#cbd5e1' : (isBossUnit ? '#c084fc' : (target.char ? target.char.color : '#f43f5e')), isAllyAiFx ? 2 : 5, 115, 4.2, 0.34);
    const swRadius = bypassShield ? 102 : (dmg >= 900 ? 60 : 44);
    this.addShockwave(hx, hy, swRadius, swColor, bypassShield ? 0.38 : 0.27, (dmg >= 900 ? 6.2 : 4.6) * (pixelHit ? 0.65 : 1), fxAlpha);

    if (isSuper) this.onSuperHit(target, attacker, hx, hy, hAng, swColor, fxAlpha);

    if (target.hp <= 0) {
      if (isBossUnit) this.handleBossOrMinionDefeat(target, attacker);
      else this.handleActorKnockout(target, attacker);
    }
  }

  // 궁극기가 꽂히는 순간: 멈칫 + 화면 당김 + 큰 폭발. 여러 명을 한꺼번에 맞히면 멈칫은 한 번만 한다.
  onSuperHit(target, attacker, x, y, angle, color, alpha) {
    const mine = !!(attacker && attacker.isPlayer);
    const onMe = !!target.isPlayer;
    this.addSuperFx({ kind: 'super_impact', x, y, angle, color, radius: mine || onMe ? 128 : 84, maxLife: window.Starlight.FX ? window.Starlight.FX.fxLife('crit', 0.4) : 0.4, alphaMult: mine || onMe ? 1 : alpha });
    if (!mine && !onMe) return;
    this.spawnParticles(x, y, color, 14, 300, 6.5, 0.5);
    if (this.superHitCd > 0) return;
    this.superHitCd = 0.3; // 이어지는 돌진마다 한 번씩 멈칫한다
    this.addShake(mine ? 18 : 13);
    this.hitstopTimer = Math.max(this.hitstopTimer, mine ? 0.12 : 0.06);
    if (mine) {
      this.superHitFlash = 0.12;
      this.cameraZoom = Math.max(this.cameraZoom, 1.14);
      this.cameraKickX = Math.cos(angle) * 13;
      this.cameraKickY = Math.sin(angle) * 13;
    }
    window.Starlight.Audio.playSuperHit();
  }

  // 쓰러지는 모습을 바닥에 남긴다. 맞은 방향으로 밀려나며 넘어간다.
  addFallen(actor, attacker) {
    const pushed = !!(attacker && attacker !== actor);
    const ang = pushed ? Math.atan2(actor.y - attacker.y, actor.x - attacker.x) : 0;
    const end = pushed
      ? this.findSafeLanding(actor.x, actor.y, actor.x + Math.cos(ang) * 46, actor.y + Math.sin(ang) * 46, actor.radius)
      : { x: actor.x, y: actor.y };
    this.fallen.push({
      x: actor.x, y: actor.y, tx: end.x, ty: end.y,
      charId: actor.char.id, radius: actor.radius,
      dir: actor.fallDir, facingLeft: !!actor.facingLeft,
      isPlayer: !!actor.isPlayer, t: 0, dur: window.Starlight.FX ? window.Starlight.FX.fallDur() : 1.7, landed: false
    });
    if (this.fallen.length > 12) this.fallen.shift();
  }

  // 쓰러지는 모습이 끝날 때까지 기다렸다가 경기를 끝낸다
  queueEnd(delay, fn, slow = false) {
    if (this.pendingEnd) return;
    this.pendingEnd = { timer: delay, slowUntil: slow ? delay - 0.6 : Infinity, fn };
  }

  // 필살기 한 번의 합계를 쌓고 화면의 숫자를 고친다
  logCast(cast, dmg, heal, target) {
    cast.dmg += dmg;
    cast.heal += heal;
    cast.hits.add(target);
    this.superTotal = window.Starlight.FX.feedSuperTotal(this.superTotal, cast.id, cast.dmg, cast.heal, cast.hits.size, cast.best, cast.guard);
    this.superBest = Math.max(this.superBest, cast.dmg, cast.heal);
  }

  // charge가 false면(꽃밭) 궁극기를 거의 채우지 않는다. 꽃밭이 다음 꽃밭을 바로 채워 끝없이 나오는 것을 막는다
  applyHeal(target, amount, healer = null, cast = null, charge = true) {
    if (!target || target.dead || target.trapped || target.hp >= target.maxHp) return 0;
    // 자동 회복 때문에 체력에 소수점이 있다. 회복량은 늘 정수로 세고 보여 준다
    const actual = Math.min(Math.ceil(target.maxHp - target.hp), Math.round(amount));
    if (actual <= 0) return 0;
    target.hp = Math.min(target.maxHp, target.hp + actual);
    if (cast) this.logCast(cast, 0, actual, target);
    if (healer && healer.stats) {
      healer.stats.healingDone += actual;
      if (!(healer.blitzTimer > 0)) this.addSuperCharge(healer, charge ? 12 : (this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID ? 4 : 0));
    }
    if (target.isPlayer || (healer && healer.isPlayer)) window.Starlight.Audio.playHeal();
    // 회복 숫자는 사람마다 하나만 띄우고, 잇달아 회복하면 그 숫자가 커진다
    let hf = this.floaters.find((o) => o.healOf === target && o.life > 0);
    if (!hf) {
      hf = this.addFloater(target.x, target.y, '', '#4ade80', target.isPlayer ? 17 : 12, false, target.isPlayer ? 1 : 0.5);
      hf.healOf = target;
      hf.heal = 0;
    }
    hf.heal += actual;
    hf.text = `+${hf.heal.toLocaleString()}`;
    hf.life = hf.maxLife = 1;
    this.spawnParticles(target.x, target.y, '#86efac', 4, 80, 4, 0.38);
    return actual;
  }

  addSuperCharge(actor, amount) {
    if (!actor || amount <= 0) return;
    const prev = actor.superCharge;
    actor.superCharge = Math.min(100, actor.superCharge + amount);
    if (prev < 100 && actor.superCharge >= 100 && actor.isPlayer) {
      window.Starlight.Audio.playSuperReady();
      this.addFloater(actor.x, actor.y - 34, '⚡ 궁극기 준비 완료!', '#fde047', 16);
    }
  }

  handleActorKnockout(actor, attacker) {
    if (attacker && attacker.stats) attacker.stats.knockouts += 1;
    if (attacker && attacker.isPlayer) {
      this.killStreak += 1;
      this.killStreakTimer = 5.0;
      window.Starlight.Audio.playKillChime(this.killStreak);
      // 쓰러뜨린 순간은 일반 명중보다 확실히 크게
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
      this.cameraZoom = Math.max(this.cameraZoom, 1.07);
      this.addShake(9);
    }
    // 맞은 방향으로 넘어간다. 독구름처럼 때린 상대가 없으면 뒤로 넘어간다.
    const fromX = attacker && attacker !== actor ? actor.x - attacker.x : 0;
    actor.fallDir = Math.abs(fromX) > 4 ? Math.sign(fromX) : (actor.facingLeft ? 1 : -1);
    actor.downAt = this.time;
    actor.blitzTimer = 0; // 쓰러지면 별빛 난사도 끝난다
    this.spawnParticles(actor.x, actor.y, actor.char.color, 18, 190, 6, 0.6);
    if (actor.isPlayer) {
      window.Starlight.Audio.playKnockout();
      this.addShake(9);
    }

    if (this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) {
      actor.dead = true;
      actor.eliminated = true;
      actor.placement = this.royaleAlive;
      this.royaleAlive = Math.max(0, this.royaleAlive - 1);
      actor.pendingShots = [];
      actor.leap = null;
      actor.dash = null;
      actor.beam = null;
      actor.hook = null;
      this.stopLuna(actor);
      this.addFallen(actor, attacker);
      this.addShockwave(actor.x, actor.y, 76, '#facc15', 0.34, 5.5);
      this.addFloater(actor.x, actor.y - 24, `💥 ${actor.name} 탈락!`, '#fb7185', 16);

      // 보유 파워 스타 드롭 (최소 1개 ~ 최대 5개)
      const dropStars = Math.min(5, 1 + Math.floor((actor.powerStars || 0) / 2));
      for (let i = 0; i < dropStars; i++) {
        const a = (Math.PI * 2 * i) / dropStars + Math.random() * 0.4;
        const dist = 28 + Math.random() * 34;
        const safe = this.findSafeLanding(actor.x, actor.y, actor.x + Math.cos(a) * dist, actor.y + Math.sin(a) * dist, 16);
        this.spawnPowerStar(safe.x, safe.y);
      }

      if (attacker && attacker.isPlayer && !actor.isPlayer) {
        this.showBanner(`💥 ${actor.name} 처치! 남은 생존자 ${this.royaleAlive}명!`, '#38bdf8', 2.2);
      } else if (this.royaleAlive === 3 && !this.royaleTop3Announced) {
        this.royaleTop3Announced = true;
        if (window.Starlight.Audio.playTop3Sting) window.Starlight.Audio.playTop3Sting();
        this.showBanner('🔥 최후의 결전! 생존자 단 3명!', '#facc15', 2.5);
      }

      if (actor.isPlayer) {
        const won = actor.placement <= 3;
        const sub = actor.placement === 1
          ? '🏆 최후의 1인! 16인 별빛 쇼다운 완벽 우승!!'
          : (actor.placement <= 3
            ? `🏅 멋져요! 16명 중 ${actor.placement}위로 입상했어요!`
            : `💥 ${actor.placement}위로 마무리했어요! 파워 상자를 먼저 부수고 독구름을 피해 보세요!`);
        this.queueEnd(1.9, () => this.endMatch(won, sub), true);
      } else if (this.royaleAlive <= 1 && this.player && !this.player.dead) {
        this.player.placement = 1;
        this.queueEnd(1.6, () => this.endMatch(true, '🏆 최후의 1인! 16인 별빛 쇼다운 완벽 우승!!'));
      }
      return;
    }

    if (this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID) {
      actor.trapped = true;
      actor.rescueProgress = 0;
      actor.hp = 0;
      actor.pendingShots = [];
      actor.leap = null;
      actor.dash = null;
      actor.beam = null;
      actor.hook = null;
      this.stopLuna(actor);
      this.addFloater(actor.x, actor.y - 24, '💧 구해줘!', '#38bdf8', 18);

      const trappedCount = this.actors.filter((a) => a.team === 'blue' && a.trapped).length;
      if (actor.isPlayer) {
        this.showBanner('💧 구름에 갇힘! [Q] 퀴즈로 탈출!', '#38bdf8', 1.8);
      } else if (trappedCount >= 2 && (!this.boss || !this.boss.quizShieldActive)) {
        this.showBanner(`🆘 동료 ${trappedCount}명 갇힘! 구출하세요!`, '#38bdf8', 1.8);
      }

      if (this.settings.quizEnabled && (actor.isPlayer || trappedCount >= 2)) {
        this.quizReady = true;
        this.quizTimer = 0;
      }

      const anyAlive = this.actors.some((a) => a.team === 'blue' && !a.trapped && !a.dead);
      if (!anyAlive) {
        this.queueEnd(1.3, () => {
          if (this.actors.some((a) => a.team === 'blue' && !a.trapped && !a.dead)) return; // 그 사이 풀려났으면 계속한다
          this.endMatch(
            this.clearedStages > 0,
            this.clearedStages > 0
              ? `👏 모두 구름 거품에 갇혔지만, ${this.bossStage}단계 [${this.boss.spec.name}]까지 멋지게 도전했어요!`
              : `💧 모두 구름 거품에 갇혔어요! 보스의 돌진과 바닥 공격을 피하고 필살기를 퀴즈로 막아 보세요!`
          );
        });
      }
    } else {
      if (actor.gems > 0) {
        const dropCount = actor.gems;
        actor.gems = 0;
        for (let i = 0; i < dropCount; i++) {
          const a = (Math.PI * 2 * i) / dropCount + Math.random() * 0.4;
          const dist = 36 + Math.random() * 44;
          const safe = this.findSafeLanding(actor.x, actor.y, actor.x + Math.cos(a) * dist, actor.y + Math.sin(a) * dist, 14);
          this.spawnGem(actor.x, actor.y, safe.x, safe.y);
        }
      }
      this.addFallen(actor, attacker);
      actor.dead = true;
      actor.respawnTimer = window.Starlight.CONFIG.COMBAT.RESPAWN_TIME;
      actor.pendingShots = [];
      actor.leap = null;
      actor.dash = null;
      actor.beam = null;
      actor.hook = null;
      this.stopLuna(actor);
      this.addFloater(actor.x, actor.y - 22, '💫 잠시 휴식!', '#fde68a', 15);
    }
  }

  handleBossOrMinionDefeat(target, attacker) {
    target.dead = true;
    if (target === this.boss) {
      this.clearedStages += 1;
      // 남은 보스 위협을 치우고 격파 연출을 시작한다 (js/boss_finale.js)
      this.projectiles = this.projectiles.filter((p) => p.team === 'blue');
      this.telegraphs = [];
      this.floorAtk = null;
      this.bossDefeatTimer = window.Starlight.BossFinale.TOTAL;
      this.bossDefeatStep = 0;
      this.bossDefeatClimaxDone = false;
      this.koBannerActive = false;
      this.hitstopTimer = 0;
      this.addShake(22);
      this.banner = null;
      this.spawnBossShards(target.x, target.y, target.spec.patternStyle, 6);

      const nextSpec = window.Starlight.getBossStageSpec(this.bossStage + 1);
      this.pendingStageClearInfo = {
        clearedStage: this.bossStage,
        clearedBoss: target.spec,
        nextStage: this.bossStage + 1,
        nextBoss: nextSpec,
        timeRemaining: Math.ceil(this.timeLeft)
      };
    } else {
      this.spawnParticles(target.x, target.y, '#94a3b8', 12, 145, 6, 0.45);
      if (attacker) {
        this.addSuperCharge(attacker, 16);
        if (attacker.isPlayer) {
          this.killStreak += 1;
          this.killStreakTimer = 5.0;
          window.Starlight.Audio.playKillChime(this.killStreak);
        }
      }
    }
  }

  // 💥 보스 대필살기 폭발 (제한시간 내 퀴즈 저지 실패 시!)
  triggerBossUltimate() {
    if (!this.boss || this.boss.dead) return;
    const b = this.boss;
    const spec = b.spec;
    b.quizShieldActive = false;
    b.ultimateTimer = 0;
    this.bossUltimatesSuffered += 1;
    this.ultFlash = 0.7;

    window.Starlight.Audio.playUltimateBoom();
    this.addShake(20);
    this.spawnParticles(b.x, b.y, '#f43f5e', 48, 340, 8, 0.9);
    this.spawnParticles(b.x, b.y, '#fde047', 36, 290, 7, 0.85);
    this.showBanner(`💥 [${spec.ultimateName}] 대폭발! 친구를 구출하세요!`, '#ef4444', 1.8);

    // 아레나 전역 충격파 피해 (최대 체력의 50%, 방어 무시) + 넉백
    const aliveAllies = this.actors.filter((a) => a.team === 'blue' && !a.dead && !a.trapped);
    for (const a of aliveAllies) {
      const ultDmg = Math.round(a.maxHp * (0.46 + Math.min(0.16, this.bossStage * 0.03)) * this.diff.bossDmgMult);
      this.applyDamage(a, ultDmg, null, false, true);
      if (!a.trapped && !a.dead) {
        const ang = Math.atan2(a.y - b.y, a.x - b.x);
        this.applyKnockback(a, ang, 82, 62);
      }
    }

    // 추가 위협: 꼬마 부하 2마리 + 바닥 위험 지대 3곳 생성!
    if (this.state === 'playing') {
      this.spawnBossMinion(2);
      const worldW = this.getWorldWidth();
      const worldH = this.getWorldHeight();
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI * 2 * i) / 3 + Math.random() * 0.6;
        const hx = Math.max(120, Math.min(worldW - 120, b.x + Math.cos(a) * 195));
        const hy = Math.max(120, Math.min(worldH - 120, b.y + Math.sin(a) * 165));
        this.spawnHazardZone(hx, hy, 82, 5.5);
      }
    }
  }

  spawnHazardZone(x, y, radius = 78, duration = 6.0) {
    if (!this.boss) return;
    const spec = this.boss.spec;
    const style = spec.patternStyle;
    const dps = Math.round((style === 'lava' ? 380 : (style === 'dragon' ? 400 : 280)) * this.diff.bossDmgMult);
    this.zones.push({
      kind: 'hazard',
      style,
      owner: null,
      team: 'red',
      x, y, radius,
      dps,
      slow: style === 'frost' || style === 'slime',
      color: spec.hazardColor || '#ef4444',
      icon: style === 'frost' ? '❄️' : (style === 'lava' ? '🔥' : (style === 'slime' ? '💧' : (style === 'dragon' ? '🐉' : '⚡'))),
      timer: duration,
      maxTimer: duration,
      tick: 0.4
    });
  }

  spawnGem(startX, startY, targetX, targetY) {
    this.gems.push({
      id: this.nextId++,
      startX, startY, targetX, targetY,
      x: startX, y: startY,
      elapsed: 0, flightDur: 0.45,
      bobPhase: Math.random() * Math.PI * 2,
      collected: false
    });
  }

  // 퀴즈를 맞히면 드물게 별빛 난사가 덤으로 나온다
  applyQuizResult(correct, purpose = 'powerup') {
    this.applyQuizReward(correct, purpose);
    const p = this.player;
    if (correct && p && !p.dead && !p.trapped && Math.random() < window.Starlight.CONFIG.COMBAT.BLITZ.quizChance) this.startBlitz(p);
  }

  // 퀴즈 정답/오답 보상 & 리스크 처리
  applyQuizReward(correct, purpose) {
    const { COMBAT, MODES } = window.Starlight.CONFIG;
    this.state = 'playing';
    this.quizReady = false;
    const baseCd = this.mode === MODES.BOSS_RAID ? COMBAT.QUIZ_COOLDOWN_RAID : this.isBattleRoyale() ? COMBAT.QUIZ_COOLDOWN_ROYALE : COMBAT.QUIZ_COOLDOWN_STAR;
    this.quizTimer = baseCd;

    if (!this.player) return;

    if (correct) {
      window.Starlight.Audio.playQuizCorrect();
      this.player.stats.quizzesSolved += 1;
      this.quizStreak += 1;
      this.maxQuizStreak = Math.max(this.maxQuizStreak, this.quizStreak);

      this.player.superCharge = 100;
      this.player.quizBuffTimer = COMBAT.QUIZ_BUFF_DURATION;
      this.teamBuffTimer = COMBAT.QUIZ_BUFF_DURATION;

      let rescuedNow = 0;
      if (this.mode === MODES.BOSS_RAID) {
        this.actors.forEach((a) => {
          if (a.team !== 'blue') return;
          if (a.trapped) {
            a.trapped = false;
            a.rescueProgress = 0;
            a.hp = Math.round(a.maxHp * 0.65);
            rescuedNow += 1;
            this.spawnParticles(a.x, a.y, '#38bdf8', 18, 170, 5, 0.5);
          } else if (!a.dead) {
            this.applyHeal(a, Math.round(a.maxHp * 0.15));
          }
        });
        if (rescuedNow > 0) {
          this.player.stats.rescues += rescuedNow;
          window.Starlight.Audio.playRescue();
        }
      } else if (this.mode === MODES.BATTLE_ROYALE) {
        this.player.powerStars = (this.player.powerStars || 0) + 1;
        this.player.stats.starsCollected = (this.player.stats.starsCollected || 0) + 1;
        this.player.maxHp += 400;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.4));
        const bonusKinds = ['speed_boots', 'golden_shield', 'power_fury'];
        const pickBuff = bonusKinds[Math.floor(Math.random() * bonusKinds.length)];
        let buffLabel = '🛡️ 황금 방패(7.5초)';
        if (pickBuff === 'speed_boots') {
          this.player.speedBuffTimer = Math.max(this.player.speedBuffTimer || 0, 7.5);
          buffLabel = '⚡ 질주 부츠(7.5초)';
        } else if (pickBuff === 'power_fury') {
          this.player.furyBuffTimer = Math.max(this.player.furyBuffTimer || 0, 7.5);
          buffLabel = '🔥 광폭 물약(7.5초)';
        } else {
          this.player.shieldTimer = Math.max(this.player.shieldTimer || 0, 7.5);
        }
        window.Starlight.Audio.playPowerStar(this.player.powerStars);
        this.addShockwave(this.player.x, this.player.y, 96, '#facc15', 0.36, 6.5);
        this.addFloater(this.player.x, this.player.y - 34, `⭐ 파워 Lv.${this.player.powerStars} + ${buffLabel}!`, '#fef08a', 17, true);
        this.showBanner(`⭐ 퀴즈 정답! 파워 스타 Lv.${this.player.powerStars} + ${buffLabel}!`, '#facc15', 2.6);
        this.spawnParticles(this.player.x, this.player.y, '#fde047', 22, 190, 6, 0.6);
        return;
      } else {
        this.applyHeal(this.player, Math.round(this.player.maxHp * 0.22));
      }

      // 보스 대필살기 저지 & 보호막 파괴!
      if (this.boss && !this.boss.dead && this.boss.quizShieldActive) {
        this.boss.quizShieldActive = false;
        this.boss.ultimateTimer = 0;
        this.boss.stunTimer = COMBAT.SHIELD_BREAK_STUN;
        this.boss.charge = null;
        this.boss.chargeChainLeft = 0;
        this.boss.delayedPattern = null;
        this.bossShieldBreaks += 1;
        const burstDmg = Math.round(this.boss.maxHp * COMBAT.SHIELD_BREAK_BONUS_HP);
        window.Starlight.Audio.playShieldBreak();
        this.addShake(14);
        this.spawnParticles(this.boss.x, this.boss.y, '#fde047', 36, 260, 7, 0.75);
        this.addFloater(this.boss.x, this.boss.y - 60, '💥 필살기 저지 성공! 보스 기절!', '#4ade80', 20);
        this.applyDamage(this.boss, burstDmg, this.player, true, true);
        if (this.state === 'playing') {
          this.showBanner('💥 필살기 저지 성공! 보스 기절!', '#10b981', 1.8);
        }
        return;
      }

      const streakText = this.quizStreak >= 2 ? ` 🔥${this.quizStreak}연속!` : '';
      if (rescuedNow > 0) {
        this.showBanner(`🤝 친구 ${rescuedNow}명 구출 + 궁극기 100%!${streakText}`, '#38bdf8', 1.8);
      } else {
        this.showBanner(`⭐ 정답! 궁극기 100% + 화력 UP!${streakText}`, '#10b981', 1.8);
      }
      this.spawnParticles(this.player.x, this.player.y, '#fde047', 22, 190, 6, 0.6);
    } else {
      // 오답 시 진짜 긴장감(보스 분노 & 부하 소환 & 반격 탄막!)
      this.quizStreak = 0;
      if (this.mode === MODES.BOSS_RAID && this.boss && !this.boss.dead) {
        window.Starlight.Audio.playBossEnrage();
        this.addShake(10);
        const healAmt = Math.round(this.boss.maxHp * 0.04);
        this.boss.hp = Math.min(this.boss.maxHp, this.boss.hp + healAmt);
        this.addFloater(this.boss.x, this.boss.y - 52, `😡 오답 분노! +${healAmt.toLocaleString()} HP`, '#fb7185', 18);
        this.spawnBossMinion(1);

        // 반격 8방향 탄막
        const bSpd = this.tempo.bulletMult;
        for (let i = 0; i < 8; i++) {
          const ang = (Math.PI * 2 * i) / 8;
          this.spawnProjectile({
            owner: null,
            x: this.boss.x + Math.cos(ang) * this.boss.radius,
            y: this.boss.y + Math.sin(ang) * this.boss.radius,
            angle: ang,
            speed: 245 * bSpd,
            range: 520,
            radius: 11,
            damage: Math.round(this.boss.spec.baseDamage * this.diff.bossDmgMult),
            color: '#f43f5e',
            glow: '#fecdd3',
            shape: `boss_${this.boss.spec.patternStyle || 'storm'}`,
            easing: 'in'
          });
        }

        if (this.boss.quizShieldActive) {
          this.boss.ultimateTimer = Math.max(2.8, this.boss.ultimateTimer - 2.0);
          this.quizTimer = 3.2; // 3.2초 뒤 다시 저지 도전 가능
          this.showBanner('😡 오답! 보스 분노! 다시 저지하세요!', '#f43f5e', 1.8);
        } else {
          this.showBanner('😡 오답! 보스 회복 & 부하 소환!', '#f43f5e', 1.8);
        }
      } else {
        window.Starlight.Audio.playQuizWrong();
        this.player.slowTimer = Math.max(this.player.slowTimer, 1.5);
        this.showBanner('💡 아쉬워요! 다음 기회에 도전해요!', '#3b82f6', 1.8);
      }
    }
  }

  update(dt, input) {
    if (this.state !== 'playing') return;
    const rawStep = Math.min(dt, 0.05);
    const { COMBAT } = window.Starlight.CONFIG;

    // 쇼다운 시작 전 3·2·1: 모두 제자리에서 기다린다
    if (this.startCountdown > 0) {
      const sec = Math.ceil(this.startCountdown);
      if (sec < this.lastStartBeep) {
        this.lastStartBeep = sec;
        window.Starlight.Audio.playCountdown(false);
      }
      this.time += rawStep;
      this.startCountdown = Math.max(0, this.startCountdown - rawStep);
      if (this.startCountdown <= 0) {
        this.goTimer = 0.9;
        window.Starlight.Audio.playMatchStart();
        this.showBanner(`🏆 ${COMBAT.ROYALE_TRUCE_SEC}초 동안 공격 금지! 상자를 깨 ⭐를 모으세요!`, '#facc15', 3.4);
      }
      return;
    }
    if (this.goTimer > 0) this.goTimer = Math.max(0, this.goTimer - rawStep);
    if (this.superHitCd > 0) this.superHitCd -= rawStep;
    if (this.superHitFlash > 0) this.superHitFlash = Math.max(0, this.superHitFlash - rawStep);

    // 마지막 캐릭터가 쓰러지는 모습을 보여 준 뒤 경기를 끝낸다
    if (this.pendingEnd) {
      this.pendingEnd.timer -= rawStep;
      if (this.pendingEnd.timer <= 0) {
        const { fn } = this.pendingEnd;
        this.pendingEnd = null;
        fn();
        if (this.state !== 'playing') return;
      }
    }

    // 🎬 보스 격파 연출: 멈칫 → 느리게 퍼, 퍼, 퍼펑 → 빛이 모임 → 대폭발과 불꽃놀이 (js/boss_finale.js)
    if (this.bossDefeatTimer > 0) {
      const BF = window.Starlight.BossFinale;
      const Audio = window.Starlight.Audio;
      this.bossDefeatTimer -= rawStep;
      const t = BF.TOTAL - this.bossDefeatTimer;
      const slow = t < BF.HIT ? 0.05 : (t < BF.KO_AT ? 0.22 : 0.40);
      this.time += rawStep * slow;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - rawStep * 26);
      if (this.koWhiteFlash > 0) this.koWhiteFlash = Math.max(0, this.koWhiteFlash - rawStep * 1.15);
      if (this.superFlash > 0) this.superFlash = Math.max(0, this.superFlash - rawStep * 2.2);
      this.cameraKickX *= Math.pow(0.001, rawStep);
      this.cameraKickY *= Math.pow(0.001, rawStep);
      this.camera.x += (this.boss.x - this.camera.x) * Math.min(1, rawStep * 4.2);
      this.camera.y += (this.boss.y - this.camera.y) * Math.min(1, rawStep * 4.2);
      this.cameraZoom += (BF.zoom(t) - this.cameraZoom) * Math.min(1, rawStep * (t < BF.KO_AT ? 6.5 : 2.6));

      const style = this.boss.spec.patternStyle;
      if (this.bossDefeatStep < BF.BOOMS.length && t >= BF.BOOMS[this.bossDefeatStep]) {
        this.addShake(8 + this.bossDefeatStep * 1.6);
        this.spawnBossShards(this.boss.x, this.boss.y, style, 6);
        Audio.playBossDefeatBoom(this.bossDefeatStep++);
      } else if (this.bossDefeatStep === BF.BOOMS.length && t >= BF.GATHER) {
        this.bossDefeatStep++;
        Audio.playBossDefeatGather(BF.KO_AT - BF.GATHER);
      }
      if (t >= BF.KO_AT && !this.bossDefeatClimaxDone) {
        this.bossDefeatClimaxDone = true;
        this.koBannerActive = true;
        this.cameraZoom = 1.5;
        Audio.hushBgm();
        Audio.playBossDefeatFinale();
        this.koWhiteFlash = 0.42;
        this.addShake(26);
        this.spawnBossShards(this.boss.x, this.boss.y, style, 24);
        this.spawnVictoryConfetti(this.boss.x, this.boss.y, 40);
      }

      this.updateParticlesAndFloaters(rawStep * (t < BF.HIT ? 0.12 : (t < BF.KO_AT ? 0.48 : 0.88)));
      if (this.bossDefeatTimer <= 0) {
        this.bossDefeatTimer = 0;
        this.koBannerActive = false;
        this.cameraZoom = 1.0;
        this.state = 'stage_clear';
        this.stageClearInfo = this.pendingStageClearInfo;
        this.pendingStageClearInfo = null;
        Audio.playStageClear();
      }
      return;
    }

    // 강타·궁극기·보호막 파괴 순간 32ms 히트스톱(짧은 정지로 손맛 극대화!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawStep);
      const kickDecay = Math.pow(0.01, rawStep);
      this.cameraKickX *= kickDecay;
      this.cameraKickY *= kickDecay;
      return;
    }

    // 내가 쓰러지는 첫 순간은 느린 화면으로 보여 준다
    const step = rawStep * (this.pendingEnd && this.pendingEnd.slowUntil < this.pendingEnd.timer ? 0.4 : 1);
    this.time += step;
    if (this.superDim > 0) this.superDim = Math.max(0, this.superDim - step);
    this.cameraZoom += (1.0 - this.cameraZoom) * Math.min(1, step * 4.5);
    const kickDecay = Math.pow(0.0005, step);
    this.cameraKickX *= kickDecay;
    this.cameraKickY *= kickDecay;
    if (this.bossHpJoltTimer > 0) this.bossHpJoltTimer = Math.max(0, this.bossHpJoltTimer - step);

    if (this.shake > 0) this.shake = Math.max(0, this.shake - step * 30);
    if (this.ultFlash > 0) this.ultFlash = Math.max(0, this.ultFlash - step);
    if (this.superFlash > 0) this.superFlash = Math.max(0, this.superFlash - step);
    if (this.koWhiteFlash > 0) this.koWhiteFlash = Math.max(0, this.koWhiteFlash - step * 1.4);
    this.superTotal = window.Starlight.FX.tickSuperTotal(this.superTotal, step);
    if (this.superCallout) {
      this.superCallout.timer -= step;
      if (this.superCallout.timer <= 0) this.superCallout = null;
    }
    if (this.playerHitVignette > 0) this.playerHitVignette = Math.max(0, this.playerHitVignette - step * 2.6);
    if (this.teamBuffTimer > 0) this.teamBuffTimer = Math.max(0, this.teamBuffTimer - step);
    if (this.hitComboTimer > 0) {
      this.hitComboTimer -= step;
      if (this.hitComboTimer <= 0) this.hitCombo = 0;
    }
    if (this.killStreakTimer > 0) {
      this.killStreakTimer -= step;
      if (this.killStreakTimer <= 0) this.killStreak = 0;
    }
    // 안전구역 / 외곽 독구름 경계 (배틀로얄은 updateBattleRoyale에서 점진 수축, 보스/스타그랩은 막판 수축!)
    if (!this.isBattleRoyale()) {
      const stormActive = (this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID && this.boss
          && (this.boss.phase >= 3 || (this.boss.spec.patternStyle === 'dragon' && this.boss.phase >= 2)))
        || (this.mode === window.Starlight.CONFIG.MODES.STAR_GRAB && this.timeLeft <= 30);
      const targetInset = stormActive ? 128 : 0;
      this.stormInset += (targetInset - this.stormInset) * Math.min(1, step * 0.45);
    }
    if (this.boss && !this.boss.dead) {
      this.boss.displayHp += (this.boss.hp - this.boss.displayHp) * Math.min(1, step * 6);
    }
    if (this.banner) {
      this.banner.timer -= step;
      if (this.banner.timer <= 0) this.banner = null;
    }

    if (this.settings.quizEnabled && !this.quizReady) {
      this.quizTimer -= step;
      if (this.quizTimer <= 0) {
        this.quizReady = true;
        this.quizTimer = 0;
        if (this.isBattleRoyale() && !this.royaleQuizHintShown) {
          this.royaleQuizHintShown = true;
          this.showBanner('📚 [Q] 퀴즈 파워업 준비 완료! 맞히면 ⭐ 파워 스타 + 랜덤 버프!', '#38bdf8', 3.0);
        }
      }
    }

    this.timeLeft = Math.max(0, this.timeLeft - step);
    if (this.timeLeft <= 0) {
      this.finishByTimeout();
      return;
    }

    if (this.mode === window.Starlight.CONFIG.MODES.STAR_GRAB) {
      this.updateStarGrab(step);
    } else if (this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) {
      this.updateBattleRoyale(step);
    } else {
      this.updateBossRaid(step);
      if (this.state === 'playing') this.updateVents(step);
    }
    if (this.state !== 'playing') return;

    for (const actor of this.actors) {
      this.updateActor(actor, step, actor.isPlayer ? input : null);
    }

    // 액터 겹침 완화
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.dead || a.leap) continue;
      for (let j = i + 1; j < this.actors.length; j++) {
        const b = this.actors[j];
        if (b.dead || b.leap) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius - 2;
        if (dist > 0.01 && dist < minDist) {
          const push = (minDist - dist) * 0.35;
          const nx = dx / dist;
          const ny = dy / dist;
          if (!a.trapped) { a.x -= nx * push; a.y -= ny * push; }
          if (!b.trapped) { b.x += nx * push; b.y += ny * push; }
        }
      }
    }

    this.updateProjectiles(step);
    this.updateLobbed(step);
    this.updateRobots(step);
    this.updateIgloos(step);
    this.updateZones(step);
    this.updateTelegraphs(step);
    this.updateFloorAttack(step);
    this.updateGems(step);
    this.updateFever(step);
    this.updatePickups(step);
    this.updateParticlesAndFloaters(step);

    if (this.player) {
      // 룩어헤드(Look-Ahead) + 부드러운 스무스 댐핑 카메라 이징!
      const lookX = Math.cos(this.player.aimAngle) * 48 + (input ? input.moveX * 26 : 0);
      const lookY = Math.sin(this.player.aimAngle) * 36 + (input ? input.moveY * 20 : 0);
      const targetCamX = this.player.x + lookX;
      const targetCamY = this.player.y + lookY;
      const camEase = 1 - Math.exp(-4.4 * step);
      this.camera.x += (targetCamX - this.camera.x) * camEase;
      this.camera.y += (targetCamY - this.camera.y) * camEase;
    }
  }

  getTeamGemCounts() {
    let blue = 0;
    let red = 0;
    for (const a of this.actors) {
      if (a.team === 'blue') blue += a.gems;
      else red += a.gems;
    }
    return { blue, red };
  }

  updateStarGrab(dt) {
    const { COMBAT } = window.Starlight.CONFIG;
    this.mineTimer -= dt;
    if (this.mineTimer <= 0) {
      this.mineTimer = COMBAT.GEM_SPAWN_INTERVAL;
      const a = Math.random() * Math.PI * 2;
      const dist = 34 + Math.random() * 44;
      const mp = this.map.minePos;
      const safe = this.findSafeLanding(mp.x, mp.y, mp.x + Math.cos(a) * dist, mp.y + Math.sin(a) * dist, 14);
      this.spawnGem(mp.x, mp.y, safe.x, safe.y);
      this.spawnParticles(mp.x, mp.y, '#c084fc', 10, 110, 5, 0.45);
    }

    const { blue, red } = this.getTeamGemCounts();
    let leader = null;
    if (blue >= COMBAT.GEM_WIN_TARGET && blue > red) leader = 'blue';
    else if (red >= COMBAT.GEM_WIN_TARGET && red > blue) leader = 'red';

    if (leader) {
      if (this.countdownTeam !== leader) {
        this.countdownTeam = leader;
        this.countdownTimer = COMBAT.GEM_COUNTDOWN;
        this.lastCountdownSec = Math.ceil(COMBAT.GEM_COUNTDOWN) + 1;
        this.showBanner(
          leader === 'blue' ? '⭐ 우리 팀 10개 달성! 10초만 버티면 승리!' : '🚨 상대 팀 카운트다운! 보석을 되찾으세요!',
          leader === 'blue' ? '#38bdf8' : '#fb7185', 2.6
        );
      } else {
        this.countdownTimer -= dt;
        const sec = Math.ceil(this.countdownTimer);
        if (sec < this.lastCountdownSec && sec > 0) {
          this.lastCountdownSec = sec;
          window.Starlight.Audio.playCountdown(sec <= 3);
        }
        if (this.countdownTimer <= 0) {
          const won = leader === 'blue';
          this.endMatch(won, won ? '🏆 우리 팀이 별빛 보석을 끝까지 지켜냈어요!' : '아쉬워요! 조금만 더 힘을 합치면 다음 판은 이길 수 있어요!');
        }
      }
    } else {
      this.countdownTeam = null;
      this.countdownTimer = 0;
    }
  }

  // 🏆 16인 별빛 쇼다운 (배틀로얄): 독구름 점진 수축 + 파워 상자 플래시 감쇠 + 우승 체크!
  updateBattleRoyale(dt) {
    for (const info of this.crateHpMap.values()) {
      if (info.hitFlash > 0) info.hitFlash = Math.max(0, info.hitFlash - dt);
    }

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
        if (window.Starlight.Audio.playGasWarn) window.Starlight.Audio.playGasWarn();
        this.showBanner('☠️ 독구름이 천천히 좁혀옵니다! 중앙으로 이동하세요!', '#a855f7', 2.8);
      }
    } else {
      const worldW = this.getWorldWidth();
      const worldH = this.getWorldHeight();
      const maxInset = Math.min(worldW, worldH) * 0.44;
      const shrinkRate = 10.2 * (0.9 + (this.tempo.moveMult || 0.85) * 0.12);
      this.stormInset = Math.min(maxInset, this.stormInset + shrinkRate * dt);
    }

    if (this.royaleAlive <= 1 && this.player && !this.player.dead && !this.pendingEnd) {
      this.player.placement = 1;
      this.endMatch(true, '🏆 최후의 1인! 16인 별빛 쇼다운 완벽 우승!!');
    }
  }

  updateBossRaid(dt) {
    if (!this.boss || this.boss.dead) return;
    const b = this.boss;
    const spec = b.spec;
    b.bobPhase += dt * 2.8;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.windupAnimTimer > 0) b.windupAnimTimer = Math.max(0, b.windupAnimTimer - dt);
    if (b.castAnimTimer > 0) b.castAnimTimer = Math.max(0, b.castAnimTimer - dt);
    if (b.hitSquashTimer > 0) {
      b.hitSquashTimer = Math.max(0, b.hitSquashTimer - dt);
      b.hitSquash = b.hitSquashTimer / 0.08;
    } else {
      b.hitSquash = 0;
    }
    if (b.lungeTimer > 0) {
      b.lungeTimer = Math.max(0, b.lungeTimer - dt);
      const lo = window.Starlight.FX
        ? window.Starlight.FX.computeLungeOffset(b.lungeTimer, b.lungeDur, b.lungeDx, b.lungeDy, b.lungeAmp)
        : { x: 0, y: 0 };
      b.lungeX = lo.x;
      b.lungeY = lo.y;
    } else {
      b.lungeX = 0;
      b.lungeY = 0;
    }
    const bDecay = Math.pow(0.012, dt);
    b.flinchX = (b.flinchX || 0) * bDecay;
    b.flinchY = (b.flinchY || 0) * bDecay;
    const prevBossX = b.x;
    const prevBossY = b.y;
    if (b.slowTimer > 0) b.slowTimer -= dt;
    if (b.shieldHintCooldown > 0) b.shieldHintCooldown -= dt;

    // 1. 보스 대필살기 & 퀴즈 보호막 발동 체크!
    const ratio = b.hp / b.maxHp;
    if (!b.quizShieldActive && b.shieldThresholds.length > 0 && ratio <= b.shieldThresholds[0]) {
      b.shieldThresholds.shift();
      b.quizShieldActive = true;
      b.ultimateTimer = spec.ultimateChargeSec;
      b.ultimateMaxTimer = spec.ultimateChargeSec;
      b.lastUltSec = spec.ultimateChargeSec + 1;
      b.charge = null;
      this.floorAtk = null;
      b.chargeChainLeft = 0;
      b.delayedPattern = null;
      if (this.settings.quizEnabled) {
        this.quizReady = true;
        this.quizTimer = 0;
      }
      window.Starlight.Audio.playShieldUp();
      this.addShake(9);
      this.spawnParticles(b.x, b.y, '#fde047', 24, 190, 6, 0.55);
      this.showBanner(
        this.settings.quizEnabled
          ? `🚨 [${spec.ultimateName}] [Q] 퀴즈로 저지!`
          : `🚨 [${spec.ultimateName}] 대필살기 주의!`,
        '#ef4444', 1.8
      );
    }

    // 대필살기 카운트다운 진행!
    if (b.quizShieldActive) {
      b.ultimateTimer -= dt;
      const sec = Math.ceil(b.ultimateTimer);
      if (sec <= 4 && sec > 0 && sec < b.lastUltSec) {
        b.lastUltSec = sec;
        window.Starlight.Audio.playCountdown(true);
      }
      if (b.ultimateTimer <= 0) {
        this.triggerBossUltimate();
        if (this.state !== 'playing') return;
      }
    }

    // 페이즈 전환 (HP 50% 이하 2페이즈 오라 각성 + 공격 템포 상승, 25% 이하 3페이즈 격노!)
    if (b.phase === 1 && ratio <= 0.50) {
      b.phase = 2;
      window.Starlight.Audio.playBossSkill(spec.patternStyle, 'phase');
      this.addShockwave(b.x, b.y, 155, spec.strokeColor, 0.44, 7.5);
      this.addShake(10);
      const auraMsg = spec.phase2Aura ? '오라 각성 · 속도 UP!' : '패턴 강화!';
      this.showBanner(`⚡ ${spec.name} 2페이즈! ${auraMsg}`, spec.strokeColor, 1.8);
    } else if (b.phase === 2 && ratio <= 0.25) {
      b.phase = 3;
      window.Starlight.Audio.playBossSkill(spec.patternStyle, 'phase');
      this.addShockwave(b.x, b.y, 180, '#fb7185', 0.48, 8);
      this.addShake(12);
      this.showBanner(`🔥 ${spec.name} 격노 페이즈 주의!`, '#fb7185', 1.8);
    }

    const aliveAllies = this.actors.filter((a) => a.team === 'blue' && !a.dead && !a.trapped);

    // 4·5단계 보스 후속 연쇄 패턴 타이머 처리
    if (b.delayedPattern && b.stunTimer <= 0) {
      b.delayedPattern.timer -= dt;
      if (b.delayedPattern.timer <= 0) {
        const fn = b.delayedPattern.fn;
        b.delayedPattern = null;
        fn();
      }
    }

    // 2. 보스 기절 중 정지
    if (b.stunTimer > 0) {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
    } else if (b.charge) {
      // 3. 시그니처 패턴: 예고 돌진 처리!
      this.updateBossCharge(b, dt, aliveAllies);
    } else if (aliveAllies.length > 0 && !this.floorAtk) {
      let target = aliveAllies[0];
      let minD = Infinity;
      for (const a of aliveAllies) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < minD) { minD = d; target = a; }
      }

      const speed = (spec.speed + (b.phase - 1) * 12) * this.diff.bossSpeedMult * this.tempo.moveMult * (b.slowTimer > 0 ? 0.72 : 1);
      if (minD > 125) {
        const ang = Math.atan2(target.y - b.y, target.x - b.x);
        b.x += Math.cos(ang) * speed * dt;
        b.y += Math.sin(ang) * speed * dt;
        this.resolveTileCollision(b);
      }

      // 근접 접촉 밀어내기 (보스 바로 앞 말뚝딜 방지!)
      for (const a of aliveAllies) {
        if (a.bossContactCd <= 0 && Math.hypot(a.x - b.x, a.y - b.y) < b.radius + a.radius + 4) {
          a.bossContactCd = 1.1;
          this.applyDamage(a, Math.round(spec.baseDamage * 0.55 * this.diff.bossDmgMult), null);
          const pushAng = Math.atan2(a.y - b.y, a.x - b.x);
          a.x += Math.cos(pushAng) * 44;
          a.y += Math.sin(pushAng) * 44;
          this.resolveTileCollision(a);
        }
      }

      // 4. 보스별 고유 시그니처 패턴 실행!
      b.attackTimer -= dt;
      if (b.attackTimer <= 0) {
        this.executeBossPattern(b, target, aliveAllies);
      }
    }

    // 보스 이동 방향 좌우 반전 & 걷기 바운스·기울기 상태 갱신!
    const bDx = b.x - prevBossX;
    const bDy = b.y - prevBossY;
    const bMoved = Math.hypot(bDx, bDy);
    if (Math.abs(bDx) > 0.25) b.facingLeft = bDx < 0;
    if (bMoved > 0.25 && b.stunTimer <= 0) {
      b.walkPhase = (b.walkPhase || 0) + dt * 8.5;
      b.walkBlend = Math.min(1, (b.walkBlend || 0) + dt * 10);
    } else {
      b.walkBlend = Math.max(0, (b.walkBlend || 0) - dt * 10);
    }
    b.animState = b.stunTimer > 0
      ? 0
      : ((b.castAnimTimer > 0 || (b.charge && b.charge.phase === 'dash'))
        ? 3
        : ((b.windupAnimTimer > 0 || (b.charge && b.charge.phase === 'windup') || b.quizShieldActive)
          ? 2
          : (b.walkBlend > 0.14 ? 1 : 0)));

    // 꼬마 부하 업데이트
    for (const m of this.minions) {
      if (m.dead) continue;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      if (m.hitSquashTimer > 0) {
        m.hitSquashTimer = Math.max(0, m.hitSquashTimer - dt);
        m.hitSquash = m.hitSquashTimer / 0.08;
      } else {
        m.hitSquash = 0;
      }
      const mDecay = Math.pow(0.00025, dt);
      m.flinchX = (m.flinchX || 0) * mDecay;
      m.flinchY = (m.flinchY || 0) * mDecay;
      if (m.hitCooldown > 0) m.hitCooldown -= dt;
      if (m.knockback) { this.stepKnock(m, dt); continue; }
      let nearest = null;
      let minD = Infinity;
      for (const a of aliveAllies) {
        const d = Math.hypot(a.x - m.x, a.y - m.y);
        if (d < minD) { minD = d; nearest = a; }
      }
      if (nearest) {
        const prevMx = m.x;
        const ang = Math.atan2(nearest.y - m.y, nearest.x - m.x);
        m.x += Math.cos(ang) * m.speed * dt;
        m.y += Math.sin(ang) * m.speed * dt;
        this.resolveTileCollision(m);
        if (Math.abs(m.x - prevMx) > 0.2) m.facingLeft = (m.x - prevMx) < 0;
        m.walkPhase = (m.walkPhase || 0) + dt * 12;
        m.walkBlend = Math.min(1, (m.walkBlend || 0) + dt * 10);
        if (minD < m.radius + nearest.radius + 6 && m.hitCooldown <= 0) {
          m.hitCooldown = 1.1;
          this.applyDamage(nearest, Math.round(440 * this.diff.bossDmgMult), null);
        }
      }
    }
    this.minions = this.minions.filter((m) => !m.dead);

    // 동료 구출 판정
    const { RESCUE_RADIUS, RESCUE_TIME } = window.Starlight.CONFIG.COMBAT;
    for (const trapped of this.actors) {
      if (!trapped.trapped) continue;
      let rescuer = null;
      for (const ally of aliveAllies) {
        if (Math.hypot(ally.x - trapped.x, ally.y - trapped.y) <= RESCUE_RADIUS) {
          rescuer = ally;
          break;
        }
      }
      if (rescuer) {
        trapped.rescueProgress += dt;
        if (trapped.rescueProgress >= RESCUE_TIME) {
          trapped.trapped = false;
          trapped.rescueProgress = 0;
          trapped.hp = Math.round(trapped.maxHp * 0.65);
          rescuer.stats.rescues += 1;
          this.addSuperCharge(rescuer, 30);
          window.Starlight.Audio.playRescue();
          this.spawnParticles(trapped.x, trapped.y, '#38bdf8', 20, 175, 6, 0.55);
          this.addFloater(trapped.x, trapped.y - 28, '🤝 구출 성공!', '#38bdf8', 17);
        }
      } else {
        trapped.rescueProgress = Math.max(0, trapped.rescueProgress - dt * 0.4);
      }
    }
  }

  // 보스마다 길이 다른 돌진 (js/boss_charge.js). again: 이어지는 두 번째 돌진
  startBossCharge(b, target, spawnHazard = false, chainLeft = 0, again = false) {
    const Charge = window.Starlight.BossCharge;
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    b.charge = Charge.begin(b, target, {
      w: this.getWorldWidth(), h: this.getWorldHeight(), tile: TILE_SIZE,
      wallAt: (c, r) => { const t = this.getTile(c, r); return t === TILE.WALL || t === TILE.WATER; }
    }, {
      again, spawnHazard, damage: b.spec.heavyDamage * this.diff.bossDmgMult,
      windup: this.tempo.chargeWindup * (b.phase >= 2 ? (b.spec.phase2TempoMult || 0.9) : 1.0)
    });
    b.chargeChainLeft = chainLeft;
    b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, b.charge.maxTimer);
    b.castAnimTimer = 0;
    const ahead = b.charge.pts[1][0] - b.x;
    if (Math.abs(ahead) > 2) b.facingLeft = ahead < 0;
    window.Starlight.Audio.playChargeWarn(b.spec.patternStyle);
    this.showBanner(Charge.banner(b.charge), '#facc15', 1.8);
  }

  updateBossCharge(b, dt, aliveAllies) {
    const ch = b.charge;
    const Charge = window.Starlight.BossCharge;
    const style = b.spec.patternStyle;
    const phaseTempo = (b.phase >= 2 ? (b.spec.phase2TempoMult || 0.88) : 1.0) * (b.phase >= 3 ? 0.90 : 1.0);
    ch.timer -= dt;

    if (ch.phase === 'windup') {
      if (ch.timer <= 0) {
        Charge.startDash(ch);
        b.windupAnimTimer = 0;
        b.castAnimTimer = ch.maxTimer + 0.32;
        window.Starlight.Audio.playBossSkill(style, 'charge');
      }
    } else if (ch.phase === 'dash') {
      const now = Charge.move(ch);
      const { half, hops } = Charge.KINDS[ch.kind];
      b.x = now.x;
      b.y = now.y;
      this.breakCratesInRadius(b.x, b.y, b.radius + 14);
      this.spawnParticles(b.x, b.y, b.spec.attackColor, 2, 95, 6, 0.3);
      if (now.landed) { // 통통 점프의 착지
        window.Starlight.Audio.playBossSkill(style, 'slam');
        this.addShake(half > 120 ? 14 : 7);
        this.addSlamFx(b.x, b.y, half);
      }

      for (const a of aliveAllies) {
        if (ch.hitIds.has(a.id)) continue;
        if (Charge.touches(ch, a, b.radius, now.landed)) {
          ch.hitIds.add(a.id);
          this.applyDamage(a, ch.damage, null);
          const pushAng = Math.atan2(a.y - b.y, a.x - b.x);
          this.applyKnockback(a, pushAng, 78, 56);
          this.addShake(11);
        }
      }
      for (const rb of this.robots) {
        if (ch.hitIds.has(rb.id) || !Charge.touches(ch, rb, b.radius, now.landed)) continue;
        ch.hitIds.add(rb.id);
        this.hurtRobot(rb, ch.damage, null);
      }

      if (ch.timer <= 0) {
        ch.phase = 'recover';
        ch.timer = b.chargeChainLeft > 0 ? 0.36 : 0.52;
        if (!hops) window.Starlight.Audio.playBossSkill(style, 'slam');
        this.addShockwave(b.x, b.y, 118, b.spec.attackColor, 0.34, 6.5);
        this.addShake(9);
        this.spawnParticles(b.x, b.y, b.spec.attackColor, 18, 190, 6, 0.45);
        if (window.Starlight.BossImpact.leavesSoot(b.spec.id)) this.addDecal(b.x, b.y, 46, 'rgba(15, 23, 42, 0.42)', 'scorch', 8.0);
        if (!hops) this.addSlamFx(b.x, b.y + window.Starlight.BossImpact.LANDING.foot, window.Starlight.BossImpact.LANDING.size);
        if (ch.spawnHazard) {
          this.spawnHazardZone(b.x, b.y, style === 'dragon' ? 96 : 88, 6.4);
        }
        // 3단계 2페이즈+: 착지 화염 방사탄 6발 / 5단계: 착지 별빛 방사탄 8발! / 6단계: 착지 번개 방사탄 8발!
        const burstN = style === 'dragon' || style === 'giant' ? 8 : (style === 'lava' && b.phase >= 2 ? 6 : 0);
        if (burstN > 0) {
          const bSpd = this.tempo.bulletMult * window.Starlight.FloorAttacks.PACE.orb;
          const dmgOrb = Math.round(b.spec.baseDamage * this.diff.bossDmgMult);
          for (let i = 0; i < burstN; i++) {
            const ang = (Math.PI * 2 * i) / burstN + b.spiralAngle;
            this.spawnProjectile({
              owner: null,
              x: b.x + Math.cos(ang) * (b.radius - 4),
              y: b.y + Math.sin(ang) * (b.radius - 4),
              angle: ang,
              speed: (270 + b.phase * 22) * bSpd,
              range: 520,
              radius: 12,
              damage: dmgOrb,
              color: b.spec.attackColor,
              glow: b.spec.attackGlow,
              shape: `boss_${style}`,
              easing: 'in'
            });
          }
        }
      }
    } else {
      if (ch.timer <= 0) {
        if (b.chargeChainLeft > 0 && aliveAllies.length > 0) {
          b.chargeChainLeft -= 1;
          let nextTarget = aliveAllies[0];
          let minD = Infinity;
          for (const a of aliveAllies) {
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < minD) { minD = d; nextTarget = a; }
          }
          this.startBossCharge(b, nextTarget, ch.spawnHazard, b.chargeChainLeft, true);
        } else {
          b.charge = null;
          b.attackTimer = 1.6 * this.tempo.bossAttackMult * phaseTempo * window.Starlight.FloorAttacks.PACE.rest;
        }
      }
    }
  }

  executeBossPattern(b, target, aliveAllies) {
    const spec = b.spec;
    const style = spec.patternStyle;
    const dmgOrb = Math.round(spec.baseDamage * this.diff.bossDmgMult);
    const dmgHeavy = Math.round(spec.heavyDamage * this.diff.bossDmgMult);
    const bSpd = this.tempo.bulletMult * window.Starlight.FloorAttacks.PACE.orb;
    const phaseTempo = (b.phase >= 2 ? (spec.phase2TempoMult || 0.88) : 1.0) * (b.phase >= 3 ? 0.90 : 1.0);
    // 거신은 여섯 가지를 쓴다: 망치 충격파, 천둥 호령, 대도약, 교차 번개(5), 벼락과 부하, 회전 번개(4)
    const pat = style === 'giant' ? [0, 1, 2, 5, 3, 4][b.patternIndex % 6] : b.patternIndex % 4;
    b.patternIndex += 1;
    // 보스 공격 발동 시 타겟 방향으로 9px 짧은 런지 모션!
    if (target) {
      this.triggerAttackLunge(b, Math.atan2(target.y - b.y, target.x - b.x), 9);
    }

    const fireRing = (count, offset, speedAdd = 0) => {
      for (let i = 0; i < count; i++) {
        const ang = offset + (Math.PI * 2 * i) / count;
        this.spawnProjectile({
          owner: null,
          x: b.x + Math.cos(ang) * (b.radius - 6),
          y: b.y + Math.sin(ang) * (b.radius - 6),
          angle: ang,
          speed: (248 + b.phase * 24 + speedAdd) * bSpd,
          range: 590,
          radius: 12,
          damage: dmgOrb,
          slowHit: style === 'frost' ? 2.0 : 0,
          color: spec.attackColor,
          glow: spec.attackGlow,
          shape: `boss_${style}`,
          easing: 'in'
        });
      }
    };

    if (pat === 0) {
      // 패턴 A: 단계별 강화 회전 나선 탄막! (일상 탄막은 상단 배너 남발 제거로 시야·전환 호흡 안정화!)
      b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.96);
      window.Starlight.Audio.playBossSkill(style, 'barrage');
      const count = style === 'slime' ? 9
        : (style === 'storm' ? 11
          : (style === 'lava' ? (b.phase >= 2 ? 16 : 12)
            : (style === 'frost' ? 12 : 14)));
      const offset = b.spiralAngle;
      b.spiralAngle += 0.36;
      fireRing(count, offset, (this.bossStage >= 3 && b.phase >= 2) ? 28 : 0);

      if (style === 'frost' && b.phase >= 2) {
        const nextOff = offset + Math.PI / count;
        b.delayedPattern = {
          timer: 0.55,
          fn: () => {
            if (!this.boss || this.boss.dead || this.boss.stunTimer > 0) return;
            window.Starlight.Audio.playBossSkill('frost', 'barrage');
            fireRing(12, nextOff, 32);
          }
        };
      } else if (style === 'dragon') {
        const strikes = b.phase >= 2 ? 3 : 2;
        const worldW = this.getWorldWidth();
        const worldH = this.getWorldHeight();
        for (let i = 0; i < strikes; i++) {
          const pick = aliveAllies[i % aliveAllies.length];
          this.telegraphs.push({
            x: Math.max(85, Math.min(worldW - 85, pick.x + (Math.random() - 0.5) * 60)),
            y: Math.max(85, Math.min(worldH - 85, pick.y + (Math.random() - 0.5) * 60)),
            radius: 72,
            elapsed: 0,
            duration: Math.max(window.Starlight.FloorAttacks.PACE.dropMin, this.tempo.telegraphTime * phaseTempo * window.Starlight.FloorAttacks.PACE.drop),
            damage: dmgHeavy,
            color: spec.attackColor,
            style: 'dragon',
            icon: '⚡',
            isLightning: true,
            leaveHazard: b.phase >= 2
          });
        }
      } else if (style === 'giant') { // 망치 충격파: 겨눈 쪽으로 동그라미가 차례로 뻗는다
        const others = aliveAllies.filter((a) => a !== target);
        const aims = b.phase >= 2 && others.length ? [target, others[Math.floor(Math.random() * others.length)]] : [target];
        for (const who of aims) {
          for (const q of window.Starlight.FloorAttacks.quakeLine(b, Math.atan2(who.y - b.y, who.x - b.x), this.getWorldWidth(), this.getWorldHeight())) {
            this.telegraphs.push({
              x: q.x, y: q.y, radius: q.radius, elapsed: 0, duration: Math.max(window.Starlight.FloorAttacks.PACE.dropMin, this.tempo.telegraphTime * phaseTempo * window.Starlight.FloorAttacks.PACE.drop) + q.delay,
              damage: dmgHeavy, color: spec.attackColor, style: 'giant', icon: '🔨'
            });
          }
        }
      }
      b.attackTimer = (2.35 - b.phase * 0.14) * this.tempo.bossAttackMult * phaseTempo * window.Starlight.FloorAttacks.PACE.rest;
    } else if (pat === 1 || pat >= 4) {
      // 패턴 B: 보스마다 모양이 다른 바닥 공격 (js/floor_attacks.js). 하는 동안 보스는 제자리에 선다
      const Floor = window.Starlight.FloorAttacks;
      window.Starlight.Audio.playBossWarning(style);
      const windup = Math.max(0.95, this.tempo.beamWindup * (b.phase >= 2 ? phaseTempo : 1.0));
      this.floorAtk = Floor.begin(b, windup, dmgHeavy, pat === 4 ? 'spin' : pat === 5 ? 'beams' : '', pat === 5 ? {
        w: this.getWorldWidth(), h: this.getWorldHeight(), tile: window.Starlight.CONFIG.TILE_SIZE, near: aliveAllies, walkable: (x, y) => this.isPointWalkable(x, y, 16)
      } : null);
      this.showBanner(Floor.banner(this.floorAtk), spec.strokeColor, 1.8);
      b.attackTimer = Math.max(0.6, ((2.6 - b.phase * 0.12) * this.tempo.bossAttackMult * phaseTempo - windup) * window.Starlight.FloorAttacks.PACE.rest);
    } else if (pat === 2) {
      const chainLeft = (b.phase >= 2 && (style === 'frost' || style === 'dragon')) ? 1 : 0;
      const leaveHaz = style !== 'storm';
      this.startBossCharge(b, target, leaveHaz, chainLeft);
    } else {
      b.castAnimTimer = Math.max(b.castAnimTimer || 0, 0.96);
      window.Starlight.Audio.playBossSkill(style, 'barrage');
      const aim = Math.atan2(target.y - b.y, target.x - b.x);
      const fan = (style === 'dragon' || style === 'giant' || b.phase >= 3 || (style === 'frost' && b.phase >= 2)) ? 5 : 3;
      const half = (fan - 1) / 2;
      for (let k = -half; k <= half; k++) {
        this.spawnProjectile({
          owner: null,
          x: b.x, y: b.y,
          angle: aim + k * 0.21,
          speed: (298 + b.phase * 24) * bSpd,
          range: 600,
          radius: 12,
          damage: dmgOrb,
          slowHit: style === 'frost' ? 2.0 : 0,
          color: spec.attackColor,
          glow: spec.attackGlow,
          shape: `boss_${style}`,
          easing: 'in'
        });
      }
      const extra = style === 'dragon' ? 4 : (b.phase >= 2 ? 3 : 2);
      const worldW2 = this.getWorldWidth();
      const worldH2 = this.getWorldHeight();
      for (let i = 0; i < extra; i++) {
        const pick = aliveAllies[(i + 1) % aliveAllies.length];
        this.telegraphs.push({
          x: Math.max(85, Math.min(worldW2 - 85, pick.x + (Math.random() - 0.5) * 60)),
          y: Math.max(85, Math.min(worldH2 - 85, pick.y + (Math.random() - 0.5) * 60)),
          radius: style === 'dragon' ? 74 : 68,
          elapsed: 0,
          duration: Math.max(window.Starlight.FloorAttacks.PACE.dropMin, this.tempo.telegraphTime * phaseTempo * window.Starlight.FloorAttacks.PACE.drop),
          damage: dmgHeavy,
          color: spec.attackColor,
          style,
          icon: style === 'lava' ? '☄️' : (style === 'frost' ? '❄️' : '⚡'),
          isLightning: style === 'storm' || style === 'dragon' || style === 'giant',
          leaveHazard: style === 'lava' || style === 'frost' || style === 'dragon' || (style === 'giant' && b.phase >= 2)
        });
      }
      if (this.minions.filter((m) => !m.dead).length < spec.minionMax) {
        this.spawnBossMinion(b.phase >= 3 ? 2 : 1);
      }
      b.attackTimer = (2.5 - b.phase * 0.12) * this.tempo.bossAttackMult * phaseTempo * window.Starlight.FloorAttacks.PACE.rest;
    }
  }

  updateActor(actor, dt, input) {
    const { COMBAT, MODES } = window.Starlight.CONFIG;
    if (actor.hitFlash > 0) actor.hitFlash = Math.max(0, actor.hitFlash - dt);
    if (actor.attackAnimTimer > 0) actor.attackAnimTimer = Math.max(0, actor.attackAnimTimer - dt);
    if (actor.superAnimTimer > 0) actor.superAnimTimer = Math.max(0, actor.superAnimTimer - dt);
    if (actor.hitSquashTimer > 0) {
      actor.hitSquashTimer = Math.max(0, actor.hitSquashTimer - dt);
      actor.hitSquash = actor.hitSquashTimer / 0.08;
    } else {
      actor.hitSquash = 0;
    }
    if (actor.lungeTimer > 0) {
      actor.lungeTimer = Math.max(0, actor.lungeTimer - dt);
      const lo = window.Starlight.FX
        ? window.Starlight.FX.computeLungeOffset(actor.lungeTimer, actor.lungeDur, actor.lungeDx, actor.lungeDy, actor.lungeAmp)
        : { x: 0, y: 0 };
      actor.lungeX = lo.x;
      actor.lungeY = lo.y;
      actor.recoilX = lo.x;
      actor.recoilY = lo.y;
    } else {
      actor.lungeX = 0;
      actor.lungeY = 0;
      actor.recoilX = 0;
      actor.recoilY = 0;
    }
    const aDecay = Math.pow(0.012, dt);
    actor.flinchX = (actor.flinchX || 0) * aDecay;
    actor.flinchY = (actor.flinchY || 0) * aDecay;
    if (actor.shieldTimer > 0) actor.shieldTimer -= dt;
    if (actor.quizBuffTimer > 0) actor.quizBuffTimer -= dt;
    if (actor.speedBuffTimer > 0) actor.speedBuffTimer = Math.max(0, actor.speedBuffTimer - dt);
    if (actor.furyBuffTimer > 0) actor.furyBuffTimer = Math.max(0, actor.furyBuffTimer - dt);
    if (actor.magnetTimer > 0) actor.magnetTimer -= dt;
    if (actor.slowTimer > 0) actor.slowTimer -= dt;
    if (actor.revealTimer > 0) actor.revealTimer -= dt;
    if (actor.fireCooldown > 0) actor.fireCooldown -= dt;
    if (actor.bossContactCd > 0) actor.bossContactCd -= dt;

    if (actor.dead) {
      if (actor.eliminated) return;
      actor.respawnTimer -= dt;
      if (actor.respawnTimer <= 0) {
        actor.dead = false;
        actor.spawnT = 0; // 빛기둥 속에서 나타난다
        actor.hp = actor.maxHp;
        actor.ammo = COMBAT.MAX_AMMO;
        actor.x = actor.spawnX;
        actor.y = actor.spawnY;
        actor.shieldTimer = COMBAT.SPAWN_SHIELD_TIME;
        actor.blitzTimer = this.fever && this.fever.team === actor.team ? this.fever.left : 0; // 피버 중에 다시 나오면 남은 시간만큼
        actor.outOfCombatTimer = 0;
        this.spawnParticles(actor.x, actor.y, '#38bdf8', 14, 140, 5, 0.45);
      }
      return;
    }

    if (actor.spawnT !== undefined) {
      actor.spawnT += dt;
      if (actor.spawnT >= 0.8) actor.spawnT = undefined;
    }

    if (actor.trapped && actor.knockback) this.stepKnock(actor, dt); // 빨판에 끌려오는 갇힌 친구
    if (actor.trapped) return;

    if (actor.blitzTimer > 0) {
      actor.blitzTimer = Math.max(0, actor.blitzTimer - dt);
      actor.ammo = COMBAT.MAX_AMMO;
      if (!actor.isPlayer) actor.ai.fireWait = 0;
    }
    if (actor.ammo < COMBAT.MAX_AMMO) {
      const furyReload = actor.furyBuffTimer > 0 ? 1.35 : 1.0;
      actor.ammo = Math.min(COMBAT.MAX_AMMO, actor.ammo + (dt * furyReload) / (actor.char.reloadTime * this.tempo.reloadMult));
    }

    // 협력모드는 자동회복을 절제해 회피·힐러·구출의 의미를 살림 + 회복 펄스 연출!
    actor.displayHp += (actor.hp - actor.displayHp) * Math.min(1, dt * 7);
    const isRaid = this.mode === MODES.BOSS_RAID;
    const healDelay = isRaid ? COMBAT.AUTO_HEAL_DELAY_RAID : COMBAT.AUTO_HEAL_DELAY;
    const healRate = isRaid ? COMBAT.AUTO_HEAL_RATE_RAID : COMBAT.AUTO_HEAL_RATE;
    actor.outOfCombatTimer += dt;
    if (actor.outOfCombatTimer >= healDelay && actor.hp < actor.maxHp) {
      actor.hp = Math.min(actor.maxHp, actor.hp + actor.maxHp * healRate * dt);
      actor.regenTickTimer -= dt;
      if (!actor.wasRegening) {
        actor.wasRegening = true;
        actor.regenTickTimer = 0;
        if (actor.isPlayer) window.Starlight.Audio.playRegenPulse();
      }
      if (actor.regenTickTimer <= 0) {
        actor.regenTickTimer = 0.55;
        const viewerTeam = this.player ? this.player.team : 'blue';
        if (this.isVisibleToTeam(actor, viewerTeam)) {
          this.particles.push({
            x: actor.x + (Math.random() - 0.5) * 26,
            y: actor.y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 15,
            vy: -48 - Math.random() * 20,
            color: '#4ade80',
            radius: 5,
            life: 0.65,
            maxLife: 0.65,
            kind: 'plus'
          });
        }
      }
    } else {
      actor.wasRegening = false;
    }

    if (actor.beam) this.updateBeam(actor, dt, input);
    if (actor.hook) this.updateHook(actor, dt);
    if (actor.lunaCast) this.updateLunaCast(actor, dt, input);

    // 넉백 에어본 아크 (Ease-Out Cubic 감속 + 포물선 체공!)
    if (actor.knockback) {
      actor.backstep = null;
      if (this.stepKnock(actor, dt)) this.spawnFootstepDust(actor.x, actor.y, true);
      actor.inBush = this.isInBush(actor.x, actor.y);
      return;
    }

    if (actor.pendingShots.length > 0) {
      for (const s of actor.pendingShots) s.delay -= dt;
      const ready = actor.pendingShots.filter((s) => s.delay <= 0);
      actor.pendingShots = actor.pendingShots.filter((s) => s.delay > 0);
      for (const s of ready) s.fn();
    }

    if (actor.backstep) {
      if (window.Starlight.Supers.backstepMove(actor, actor.backstep, dt)) {
        actor.backstep = null;
        this.resolveTileCollision(actor);
        this.spawnFootstepDust(actor.x, actor.y, true);
      }
      actor.inBush = this.isInBush(actor.x, actor.y);
      return;
    }

    if (actor.leap) {
      const lp = actor.leap;
      const { SPLASH, leapStep, leapAim } = window.Starlight.Supers;
      const [sx, sy] = actor.isPlayer
        ? [(input ? input.moveX : 0) * SPLASH.steer, (input ? input.moveY : 0) * SPLASH.steer]
        : leapAim(lp, [...this.actors.filter((o) => o.team !== actor.team && !o.dead && !o.trapped && !o.leap && this.isVisibleToTeam(o, actor.team)), ...(actor.team === 'blue' ? [this.boss, ...this.minions].filter((o) => o && !o.dead) : [])]);
      if (leapStep(actor, lp, dt, sx, sy, this.getWorldWidth(), this.getWorldHeight(), window.Starlight.CONFIG.TILE_SIZE)) {
        actor.z = 0;
        actor.leap = null;
        this.resolveTileCollision(actor);
        if (!this.isPointWalkable(actor.x, actor.y, 6)) Object.assign(actor, this.findSafeLanding(lp.startX, lp.startY, actor.x, actor.y, actor.radius));
        this.lobbed.push({
          owner: actor, kind: 'geyser', isSuper: true, cast: lp.cast,
          startX: actor.x, startY: actor.y, targetX: actor.x, targetY: actor.y, elapsed: 0, duration: SPLASH.geyserDelay, arcHeight: 0,
          radius: SPLASH.geyserRadius, impactDamage: lp.geyserDamage, color: '#38bdf8'
        });
        this.breakCratesInRadius(actor.x, actor.y, lp.radius * 0.85);
        window.Starlight.Audio.playSuperImpact('splash');
        this.addSuperFx({ kind: 'tsunami_crown', x: actor.x, y: actor.y, radius: lp.radius, maxLife: 0.58, alphaMult: (!actor.isPlayer && actor.team === 'blue') ? 0.45 : 1 });
        this.spawnParticles(actor.x, actor.y, '#38bdf8', 32, 260, 7.5, 0.65);
        this.spawnParticles(actor.x, actor.y, '#e0f2fe', 18, 220, 5.5, 0.55);
        this.addShockwave(actor.x, actor.y, lp.radius * 1.15, '#7dd3fc', 0.38, 8);
        this.addDecal(actor.x, actor.y, 58, 'rgba(14, 165, 233, 0.38)', 'scorch', 7.5);
        this.addShake(16);
        this.blastRobots(actor, actor.x, actor.y, lp.radius, lp.damage);
        for (const other of this.actors) {
          if (other.team === actor.team || other.dead || other.trapped || this.isRoyaleTruce()) continue;
          if (Math.hypot(other.x - actor.x, other.y - actor.y) <= lp.radius + other.radius) {
            this.applyDamage(other, lp.damage, actor, false, false, { sup: true, cast: lp.cast });
            const ang = Math.atan2(other.y - actor.y, other.x - actor.x);
            this.applyKnockback(other, ang, 60, SPLASH.lift, SPLASH.liftSec);
          }
        }
        if (this.boss && !this.boss.dead && actor.team === 'blue') {
          if (Math.hypot(this.boss.x - actor.x, this.boss.y - actor.y) <= lp.radius + this.boss.radius) {
            this.applyDamage(this.boss, lp.damage, actor, true, false, { sup: true, cast: lp.cast });
          }
        }
        for (const m of this.minions) {
          if (!m.dead && Math.hypot(m.x - actor.x, m.y - actor.y) <= lp.radius + m.radius) {
            this.applyDamage(m, lp.damage, actor, true, false, { sup: true, cast: lp.cast });
          }
        }
      }
      actor.inBush = this.isInBush(actor.x, actor.y);
      return;
    }

    if (actor.dash) {
      const ds = actor.dash;
      if (ds.wait > 0) {
        ds.wait -= dt;
        if (ds.wait <= 0) this.nextDash(actor);
        return;
      }
      if (!ds.total) ds.total = Math.max(0.18, ds.remaining);
      ds.remaining -= dt;
      const prog = 1 - Math.max(0, ds.remaining / ds.total);
      // Ease-Out 감속 대시 (초반 폭발 가속 → 끝부분 매끄러운 제동!)
      const dashEase = 1.34 * (1 - 0.50 * prog);
      // 빠르게 움직이므로 조금씩 나눠 옮겨 벽을 뚫지 않게 한다
      const steps = Math.max(1, Math.ceil(Math.hypot(ds.vx, ds.vy) * dashEase * dt / 12));
      for (let i = 0; i < steps; i++) {
        actor.x += ds.vx * dashEase * dt / steps;
        actor.y += ds.vy * dashEase * dt / steps;
        this.resolveTileCollision(actor);
      }
      this.spawnParticles(actor.x, actor.y, '#34d399', 4, 95, 5.5, 0.3);
      ds.afterTimer = (ds.afterTimer || 0) - dt;
      if (ds.afterTimer <= 0) {
        ds.afterTimer = 0.055;
        this.afterimages.push({
          x: actor.x, y: actor.y, charId: actor.char.id,
          facingLeft: Math.cos(actor.aimAngle) < -0.1,
          life: 0.28, maxLife: 0.28
        });
      }

      for (const other of this.actors) {
        if (other.team === actor.team || other.dead || other.trapped || other.leap || ds.hitIds.has(other.id) || this.isRoyaleTruce()) continue;
        if (Math.hypot(other.x - actor.x, other.y - actor.y) <= actor.radius + other.radius + window.Starlight.Supers.DASH.pad) {
          ds.hitIds.add(other.id);
          this.applyDamage(other, ds.damage, actor, false, false, { sup: true, cast: ds.cast });
        }
      }
      for (const rb of this.robots) {
        if (rb.team === actor.team || this.isRoyaleTruce() || ds.hitIds.has(rb.id) || Math.hypot(rb.x - actor.x, rb.y - actor.y) > actor.radius + rb.radius + window.Starlight.Supers.DASH.pad) continue;
        ds.hitIds.add(rb.id);
        this.hurtRobot(rb, ds.damage, actor);
      }
      if (this.boss && !this.boss.dead && actor.team === 'blue' && !ds.hitIds.has(this.boss.id)) {
        if (Math.hypot(this.boss.x - actor.x, this.boss.y - actor.y) <= actor.radius + this.boss.radius + window.Starlight.Supers.DASH.pad) {
          ds.hitIds.add(this.boss.id);
          this.applyDamage(this.boss, ds.damage, actor, true, false, { sup: true, cast: ds.cast });
        }
      }
      if (actor.team === 'blue') {
        for (const m of this.minions) {
          if (m.dead || ds.hitIds.has(m.id) || Math.hypot(m.x - actor.x, m.y - actor.y) > actor.radius + m.radius + window.Starlight.Supers.DASH.pad) continue;
          ds.hitIds.add(m.id);
          this.applyDamage(m, ds.damage, actor, true, false, { sup: true, cast: ds.cast });
        }
      }
      if (ds.remaining <= 0) {
        // 맞혔으면 숨을 고르고 또 돌진한다
        if (ds.hitIds.size > 0 && ds.leg < window.Starlight.Supers.DASH.legs) ds.wait = window.Starlight.Supers.DASH.wait;
        else actor.dash = null;
      }
      actor.inBush = this.isInBush(actor.x, actor.y);
      return;
    }

    let speed = actor.char.speed * this.tempo.moveMult;
    if (actor.quizBuffTimer > 0 || (actor.team === 'blue' && this.teamBuffTimer > 0)) speed *= 1.15;
    if (actor.speedBuffTimer > 0) speed *= 1.35;
    if (actor.magnetTimer > 0) speed *= 1.22;
    if (actor.slowTimer > 0) speed *= 0.62;
    if (actor.beam) speed *= window.Starlight.Supers.BEAM.move; // 레이저를 쏘는 동안은 천천히 걷는다
    if (actor.hook && actor.hook.phase < 2) speed *= window.Starlight.Supers.HOOK.move; // 빨판을 던지는 동안도
    if (actor.lunaCast) speed *= window.Starlight.Supers.LUNA.windupMove; // 유성을 겨누는 동안도
    const Terrain = window.Starlight.Terrain;
    const land = this.boss ? this.terrain : null;
    speed *= Terrain.speedMult(land, actor.x, actor.y, actor.slowTimer > 0);
    if (actor.team === 'blue' && !actor.trapped) this.addSuperCharge(actor, Terrain.chargeRate(land, actor.x, actor.y) * dt); // 6단계 번개 발판

    const prevX = actor.x;
    const prevY = actor.y;

    if (actor.isPlayer && input) {
      let mx = input.moveX;
      let my = input.moveY;
      const mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; }
      // 누르면 바로 출발하고 떼면 바로 멈추는 가벼운 조작감 (숫자가 클수록 관성이 적다. server/raid_sim.js와 같은 값을 쓴다)
      const targetVx = mx * speed;
      const targetVy = my * speed;
      const accelRate = Terrain.grip(land, actor.x, actor.y, mag > 0.05);
      const mBlend = 1 - Math.exp(-accelRate * dt);
      actor.moveVx = (actor.moveVx || 0) + (targetVx - (actor.moveVx || 0)) * mBlend;
      actor.moveVy = (actor.moveVy || 0) + (targetVy - (actor.moveVy || 0)) * mBlend;
      if (Math.hypot(actor.moveVx, actor.moveVy) < 2 && mag < 0.05) {
        actor.moveVx = 0;
        actor.moveVy = 0;
      }
      actor.x += actor.moveVx * dt;
      actor.y += actor.moveVy * dt;
      this.resolveTileCollision(actor);

      if (this.settings.autoAimMode || input.usingTouch) {
        const smart = this.findSmartAim(actor);
        actor.aimAngle = smart.target ? smart.angle : (mag > 0.15 ? Math.atan2(my, mx) : actor.aimAngle);
      } else {
        actor.aimAngle = Math.atan2(input.aimWorldY - actor.y, input.aimWorldX - actor.x);
      }

      if (input.autoFirePressed) {
        const smart = this.findSmartAim(actor);
        this.tryFireBasic(actor, smart.angle, smart.dist);
      } else if (input.fireHeld) {
        if (this.settings.autoAimMode || input.usingTouch) {
          const smart = this.findSmartAim(actor);
          this.tryFireBasic(actor, smart.angle, smart.dist);
        } else {
          const dist = Math.hypot(input.aimWorldX - actor.x, input.aimWorldY - actor.y);
          this.tryFireBasic(actor, actor.aimAngle, dist);
        }
      } else if (this.settings.autoFireMode && actor.ammo >= 1 && actor.fireCooldown <= 0) {
        // 크롬북 저학년 친화 자동 공격 모드: 이동·회피만 해도 사거리 안 적을 자동 사격!
        const smart = this.findSmartAim(actor);
        if (smart.target && smart.dist <= actor.char.attackRange + 35 && this.rodReach(actor, smart.target)) {
          actor.aimAngle = smart.angle;
          // 연사의 남은 탄도 마우스 쪽이 아니라 자동으로 겨눈 적 쪽으로 나가게 한다
          if (this.tryFireBasic(actor, smart.angle, smart.dist)) actor.burstAngle = smart.angle;
        }
      }

      const placed = window.Starlight.Supers.PLACED[actor.char.id];
      this.superSpotAt = placed && actor.superCharge >= 100 && !actor.leap ? this.superSpot(actor) : null; // 화면에 미리 보여 줄 자리
      if (input.superPressed && this.superSpotAt && !input.superAt) {
        const at = this.superSpotAt;
        this.tryCastSuper(actor, Math.atan2(at.y - actor.y, at.x - actor.x), Math.hypot(at.x - actor.x, at.y - actor.y) || 1, true);
        this.superSpotAt = null;
      } else if (input.superPressed) {
        if (!input.superAt && this.settings.autoAimMode || input.usingTouch) {
          const smart = this.findSmartAim(actor);
          this.tryCastSuper(actor, (this.hookFriend(actor) || smart).angle, smart.dist);
        } else {
          const dist = Math.hypot(input.aimWorldX - actor.x, input.aimWorldY - actor.y);
          this.tryCastSuper(actor, Math.atan2(input.aimWorldY - actor.y, input.aimWorldX - actor.x), dist, true);
        }
      }
    } else {
      this.updateBotAI(actor, dt, speed);
    }

    const movedDx = actor.x - prevX;
    const movedDy = actor.y - prevY;
    const moved = Math.hypot(movedDx, movedDy);
    actor.stats.distanceMoved += moved;
    const gate = Terrain.portalStep(land, actor, dt);
    if (gate) this.warp(actor, gate);

    // 몸 방향: 쏘는 동안과 쏜 직후에는 쏜 방향(발사할 때 정해진 facingLeft)을 유지하고, 그 밖에는 이동 방향을 본다.
    // 봇은 잠깐씩 방향이 바뀌어도 바로 뒤집히지 않도록 0.12초 이상 이어질 때만 돌아선다.
    if (actor.attackAnimTimer > 0 || actor.superAnimTimer > 0) {
      actor.aimFaceTimer = actor.isPlayer ? 0.15 : 0.5;
      actor.turnTimer = 0;
    } else if (actor.aimFaceTimer > 0) {
      actor.aimFaceTimer -= dt;
    } else if (Math.abs(movedDx) > 0.25) {
      const left = movedDx < 0;
      if (left === actor.facingLeft) {
        actor.turnTimer = 0;
      } else {
        actor.turnTimer = (actor.turnTimer || 0) + dt;
        if (actor.isPlayer || actor.turnTimer >= 0.12) {
          actor.facingLeft = left;
          actor.turnTimer = 0;
        }
      }
    }
    const moving = moved > 0.35 && !actor.trapped;
    // 달리며 쏘기 그림용: 잠깐 멈칫하거나 살짝 밀린 정도로는 다리 그림을 바꾸지 않는다
    actor.legT = Math.max(0, Math.min(0.14, (actor.legT || 0) + (moving ? dt : -dt)));
    if (actor.legT >= 0.07) actor.legsRun = true;
    else if (actor.legT === 0) actor.legsRun = false;
    if (moving) {
      // 보는 쪽과 반대로 움직이면 다리를 거꾸로 돌려 뒷걸음질로 보이게 한다
      const backpedal = Math.abs(movedDx) > moved * 0.4 && (movedDx < 0) !== !!actor.facingLeft;
      actor.walkPhase = (actor.walkPhase || 0) + dt * (backpedal ? -13.5 : 13.5);
      actor.walkBlend = Math.min(1, (actor.walkBlend || 0) + dt * 12);
    } else {
      actor.walkBlend = Math.max(0, (actor.walkBlend || 0) - dt * 12);
    }
    actor.animState = actor.trapped
      ? 0
      : ((actor.superAnimTimer > 0 || actor.leap || actor.dash)
        ? 3
        : (actor.attackAnimTimer > 0 ? 2 : (actor.walkBlend > 0.16 ? 1 : 0)));

    // 부쉬 러슬 & 부드러운 프록시미티 페이드 (수풀 은신 중인 적의 발자국 먼지·흔들림 완전 비노출!)
    const wasInBush = actor.inBush;
    actor.inBush = this.isInBush(actor.x, actor.y);
    const viewerTeam = this.player ? this.player.team : 'blue';
    const visToViewer = this.isVisibleToTeam(actor, viewerTeam);

    // 풋스텝 먼지 & 방향 전환 버스트!
    if (moved > 0.6) {
      const mAng = Math.atan2(actor.y - prevY, actor.x - prevX);
      let dAng = Math.abs(mAng - actor.lastMoveAngle);
      if (dAng > Math.PI) dAng = Math.PI * 2 - dAng;
      actor.stepTimer -= dt;
      if (visToViewer && !actor.inBush) {
        if (dAng > 1.45 && actor.stepTimer < 0.14) {
          this.spawnFootstepDust(actor.x, actor.y, true);
          actor.stepTimer = 0.22;
        } else if (actor.stepTimer <= 0) {
          this.spawnFootstepDust(actor.x, actor.y, false);
          actor.stepTimer = 0.22;
        }
      }
      actor.lastMoveAngle = mAng;
    }

    if (actor.inBush && visToViewer && (!wasInBush || moved > 2.2)) {
      this.triggerBushRustle(actor.x, actor.y, actor.isPlayer);
    }
    const targetFade = (actor.inBush && actor.revealTimer <= 0 && !actor.trapped) ? 0.52 : 1.0;
    actor.bushFade += (targetFade - actor.bushFade) * Math.min(1, dt * 8);

    // 외곽 독구름/폭풍 경계 피해 & 화면 비네팅 경고
    if (this.stormInset > 14) {
      const { TILE_SIZE } = window.Starlight.CONFIG;
      const worldW = this.getWorldWidth();
      const worldH = this.getWorldHeight();
      const minX = TILE_SIZE + this.stormInset;
      const maxX = worldW - TILE_SIZE - this.stormInset;
      const minY = TILE_SIZE + this.stormInset;
      const maxY = worldH - TILE_SIZE - this.stormInset;
      const inStorm = actor.x < minX || actor.x > maxX || actor.y < minY || actor.y > maxY;
      if (actor.isPlayer) {
        this.stormVignette += ((inStorm ? 1 : 0) - this.stormVignette) * Math.min(1, dt * 6);
      }
      if (inStorm) {
        actor.stormTick -= dt;
        if (actor.stormTick <= 0) {
          actor.stormTick = 0.85;
          const gasDmg = this.isBattleRoyale() ? 420 : 240;
          this.applyDamage(actor, gasDmg, null);
          if (actor.isPlayer) this.addFloater(actor.x, actor.y - 36, '☠️ 독구름 피해! 안쪽으로!', '#a855f7', 15);
        }
      }
    } else if (actor.isPlayer) {
      this.stormVignette = Math.max(0, this.stormVignette - dt * 4);
    }
  }

  // 봇이 대상(보스·라이벌·상자) 둘레를 알맞은 거리로 도는 목표 지점.
  // 거리에 따라 방향이 끊김 없이 이어져서, 경계선에서 앞뒤로 떨리지 않는다.
  orbitGoal(bot, tx, ty, ideal) {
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
  steerBot(bot, goalX, goalY, speed, dt, edge) {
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
    const icy = this.boss && this.terrain && this.terrain.go && this.terrain.at(bot.x, bot.y) >= 0;
    const k = 1 - Math.exp(-(icy ? 4 : 10) * dt);
    ai.vx = (ai.vx || 0) + (wx - (ai.vx || 0)) * k;
    ai.vy = (ai.vy || 0) + (wy - (ai.vy || 0)) * k;
    const oldX = bot.x;
    const oldY = bot.y;
    const push = Math.hypot(ai.vx, ai.vy) * dt;
    bot.x += ai.vx * dt;
    bot.y += ai.vy * dt;
    this.resolveTileCollision(bot);
    // 벽에 막히면 옆으로 비켜 가고, 오래 막히면 도는 방향을 바꾼다
    if (push > speed * dt * 0.3 && Math.hypot(bot.x - oldX, bot.y - oldY) < push * 0.35) {
      ai.blocked = (ai.blocked || 0) + dt;
      if (ai.blocked > 0.35) { ai.blocked = 0; ai.strafeDir *= -1; ai.strafeTimer = 1.5; }
      const sidestep = Math.atan2(ai.vy, ai.vx) + ai.strafeDir * 1.35;
      bot.x += Math.cos(sidestep) * speed * 0.85 * dt;
      bot.y += Math.sin(sidestep) * speed * 0.85 * dt;
      this.resolveTileCollision(bot);
    } else {
      ai.blocked = 0;
    }
  }

  updateBotAI(bot, dt, speed) {
    bot.ai.strafeTimer -= dt;
    if (bot.ai.strafeTimer <= 0) {
      bot.ai.strafeDir *= -1;
      bot.ai.strafeTimer = 1.4 + Math.random() * 1.6;
      bot.ai.alertness = Math.random(); // 매 주기마다 약간씩 집중도 변화 (인간적인 실수 유도)
    }
    if (bot.ai.fireWait > 0) bot.ai.fireWait -= dt;

    let goalX = this.map.minePos.x;
    let goalY = this.map.minePos.y;
    let urgentDodge = false;
    let dangerEdge = null;

    // 인간적인 회피 반응: 기계처럼 100% 피하지 않고, 반응 지연 이후 회피 시도!
    const canReact = bot.ai.alertness < this.diff.allySmartness;
    if (canReact) {
      for (const tg of this.telegraphs) {
        if (tg.elapsed < bot.ai.dodgeDelay) continue;
        const dx = bot.x - tg.x;
        const dy = bot.y - tg.y;
        const d = Math.hypot(dx, dy);
        if (d < tg.radius + 20) {
          const ang = d > 1 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
          goalX = bot.x + Math.cos(ang) * 130;
          goalY = bot.y + Math.sin(ang) * 130;
          urgentDodge = true;
          break;
        }
        if (d < tg.radius + 75) dangerEdge = tg;
      }
      const free = (x, y) => this.isPointWalkable(x, y, 16);
      const spot = urgentDodge ? null
        : this.floorAtk ? window.Starlight.FloorAttacks.botGoal(this.floorAtk, bot, free)
          : this.boss && this.boss.charge ? window.Starlight.BossCharge.botGoal(this.boss.charge, bot, free) : null;
      if (spot) {
        goalX = spot.x;
        goalY = spot.y;
        urgentDodge = true;
      }
    }

    if (!urgentDodge && this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID) {
      let trappedFriend = null;
      let minTrappedD = Infinity;
      for (const a of this.actors) {
        if (a.team === 'blue' && a.trapped) {
          const d = Math.hypot(a.x - bot.x, a.y - bot.y);
          if (d < minTrappedD) { minTrappedD = d; trappedFriend = a; }
        }
      }
      if (trappedFriend) {
        goalX = trappedFriend.x;
        goalY = trappedFriend.y;
      } else if (bot.hp / bot.maxHp < 0.34 && this.boss) {
        const ang = Math.atan2(bot.y - this.boss.y, bot.x - this.boss.x);
        goalX = bot.x + Math.cos(ang) * 180;
        goalY = bot.y + Math.sin(ang) * 180;
      } else if (this.boss && !this.boss.dead) {
        const ideal = bot.char.id === 'nabi' ? this.boss.radius + 65 : Math.max(170, bot.char.attackRange * 0.78);
        const g = this.orbitGoal(bot, this.boss.x, this.boss.y, ideal + 50);
        goalX = g.x;
        goalY = g.y;
      }
    }

    if (!urgentDodge && this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) {
      const { TILE_SIZE } = window.Starlight.CONFIG;
      const worldW = this.getWorldWidth();
      const worldH = this.getWorldHeight();
      const safeMargin = TILE_SIZE + this.stormInset + 95;
      // 독구름에서 한번 나오기 시작하면 조금 더 안쪽까지 나온 뒤에 다른 행동을 한다
      const gasMargin = safeMargin + (bot.ai.leavingGas ? 50 : 0);
      const nearGas = bot.x < gasMargin || bot.x > worldW - gasMargin || bot.y < gasMargin || bot.y > worldH - gasMargin;
      bot.ai.leavingGas = nearGas;
      const isSafePoint = (px, py) => px >= safeMargin - 35 && px <= worldW - safeMargin + 35 && py >= safeMargin - 35 && py <= worldH - safeMargin + 35;

      if (nearGas) {
        goalX = worldW / 2 + bot.ai.strafeDir * 70;
        goalY = worldH / 2;
      } else {
        // 1) 가장 가까운 파워 스타 줍기!
        let bestStar = null;
        let bestStarD = 360;
        for (const pk of this.pickups) {
          if (pk.kind !== 'power_star' || pk.collected || !isSafePoint(pk.x, pk.y)) continue;
          const d = Math.hypot(pk.x - bot.x, pk.y - bot.y);
          if (d < bestStarD) { bestStarD = d; bestStar = pk; }
        }

        // 2) 가장 가까운 가시 라이벌 확인
        let nearRival = null;
        let nearRivalD = Infinity;
        let nearRivalScore = Infinity;
        for (const other of this.actors) {
          if (other.id === bot.id || other.dead || other.eliminated || this.isRoyaleTruce()) continue;
          if (!this.isVisibleToTeam(other, bot.team)) continue;
          const d = Math.hypot(other.x - bot.x, other.y - bot.y);
          // 싸우던 상대를 조금 더 가깝게 쳐서, 비슷한 거리의 두 상대 사이에서 왔다 갔다 하지 않게 한다
          const score = d - (other.id === bot.ai.rivalId ? 45 : 0);
          if (score < nearRivalScore) { nearRivalScore = score; nearRivalD = d; nearRival = other; }
        }
        bot.ai.rivalId = nearRival ? nearRival.id : null;
        const engageD = this.engageDist(bot);
        bot.ai.engaged = !!nearRival && nearRivalD <= engageD;

        const fever = this.feverGoal(bot);
        if (fever && bot.hp / bot.maxHp > 0.4) {
          goalX = fever.x;
          goalY = fever.y;
        } else if (bestStar && (!nearRival || nearRivalD > 190)) {
          goalX = bestStar.x;
          goalY = bestStar.y;
        } else if (nearRival && bot.hp / bot.maxHp < 0.32 && nearRivalD < 320) {
          // 저체력 이탈 회피
          const away = Math.atan2(bot.y - nearRival.y, bot.x - nearRival.x);
          goalX = Math.max(safeMargin, Math.min(worldW - safeMargin, bot.x + Math.cos(away) * 190));
          goalY = Math.max(safeMargin, Math.min(worldH - safeMargin, bot.y + Math.sin(away) * 190));
        } else if (!bot.ai.engaged) {
          // 3) 안전 구역 안 가까운 파워 상자 파밍!
          let bestCrate = null;
          let bestCrateD = 480;
          for (const key of this.crateHpMap.keys()) {
            const [cs, rs] = key.split(',');
            const cx = (Number(cs) + 0.5) * TILE_SIZE;
            const cy = (Number(rs) + 0.5) * TILE_SIZE;
            if (!isSafePoint(cx, cy)) continue;
            const d = Math.hypot(cx - bot.x, cy - bot.y);
            if (d < bestCrateD) { bestCrateD = d; bestCrate = { x: cx, y: cy }; }
          }
          if (bestCrate) {
            const idealD = Math.min(145, bot.char.attackRange * 0.65);
            const g = this.orbitGoal(bot, bestCrate.x, bestCrate.y, idealD + 20);
            goalX = g.x;
            goalY = g.y;
          } else {
            // 중앙 쪽으로 천천히 수렴하며 탐색
            const angC = Math.atan2(worldH / 2 - bot.y, worldW / 2 - bot.x) + bot.ai.strafeDir * 0.55;
            goalX = bot.x + Math.cos(angC) * 180;
            goalY = bot.y + Math.sin(angC) * 180;
          }
        } else {
          // 4) 라이벌과 사거리 유지 교전!
          const ideal = this.fightDist(bot);
          const g = this.orbitGoal(bot, nearRival.x, nearRival.y, ideal + 45);
          goalX = g.x;
          goalY = g.y;
        }
      }
    }

    if (!urgentDodge && this.mode === window.Starlight.CONFIG.MODES.STAR_GRAB) {
      const lowHp = bot.hp / bot.maxHp < 0.35;
      const holdRetreat = bot.gems >= 5 || (this.countdownTeam === bot.team && bot.gems >= 2);
      if (lowHp || holdRetreat) {
        goalX = bot.spawnX + (bot.team === 'blue' ? 90 : -90);
        goalY = bot.spawnY;
      } else if (this.feverGoal(bot)) {
        const fever = this.feverGoal(bot);
        goalX = fever.x;
        goalY = fever.y;
      } else {
        let bestGem = null;
        let bestGemD = 360;
        for (const g of this.gems) {
          if (g.collected) continue;
          const d = Math.hypot(g.x - bot.x, g.y - bot.y);
          if (d < bestGemD) { bestGemD = d; bestGem = g; }
        }
        if (bestGem) {
          goalX = bestGem.x;
          goalY = bestGem.y;
        } else if (this.countdownTeam && this.countdownTeam !== bot.team) {
          let carrier = null;
          let maxG = 0;
          for (const e of this.actors) {
            if (e.team !== bot.team && !e.dead && e.gems > maxG && this.isVisibleToTeam(e, bot.team)) {
              maxG = e.gems;
              carrier = e;
            }
          }
          if (carrier) { goalX = carrier.x; goalY = carrier.y; }
        } else {
          const offsetX = bot.team === 'blue' ? -135 : 135;
          goalX = this.map.minePos.x + offsetX;
          goalY = this.map.minePos.y + bot.ai.strafeDir * 150;
        }
      }
    }

    if (!urgentDodge && this.igloos.length) {
      // 싸우는 중이면 우리 편 이글루 안에 머문다
      const den = this.igloos.find((g) => !g.dead && this.iglooOurs(g, bot) && Math.hypot(g.x - bot.x, g.y - bot.y) < 170);
      if (den && this.findSmartAim(bot).target) {
        goalX = den.x + bot.ai.strafeDir * 45;
        goalY = den.y;
      }
    }

    this.steerBot(bot, goalX, goalY, speed, dt, urgentDodge ? null : dangerEdge);

    const smart = this.findSmartAim(bot);
    if (smart.target) {
      const jitter = bot.team === 'red' ? this.diff.enemyAimJitter : 0.12;
      const aimAngle = smart.angle + (Math.random() - 0.5) * jitter;
      bot.aimAngle = aimAngle;
      const targetDist = Math.hypot(smart.target.x - bot.x, smart.target.y - bot.y);

      const nabi = bot.char.id === 'nabi';
      const friend = nabi && bot.superCharge >= 100 ? this.hookFriend(bot) : null;
      if (friend) this.tryCastSuper(bot, friend.angle, friend.dist);
      else if (bot.char.id === 'snow' && bot.superCharge >= 100 && !smart.target.isCrate && window.Starlight.Supers.wantsIgloo(bot, targetDist, this.isBattleRoyale() ? [] : this.actors.filter((a) => a.team === bot.team && !a.dead))) this.tryCastSuper(bot, aimAngle, targetDist);
      else if (bot.superCharge >= 100 && bot.char.id !== 'snow' && (!nabi || this.isClearShot(bot.x, bot.y, smart.target.x, smart.target.y)) && !smart.target.isCrate && !smart.target.isRobot && targetDist <= (bot.char.id === 'dash' && !this.boss ? window.Starlight.Supers.DASH.botRange : bot.char.id === 'luna' ? 600 : bot.char.superRange + 30)) {
        if (bot.char.id === 'bloom') this.tryCastSuper(bot, smart.angle, Math.min(110, targetDist));
        else this.tryCastSuper(bot, aimAngle, targetDist);
      } else if (bot.ai.fireWait <= 0 && targetDist <= bot.char.attackRange + (nabi ? 400 : 25) && this.rodReach(bot, smart.target) && bot.ammo >= 1) {
        this.tryFireBasic(bot, aimAngle, targetDist);
        const baseWait = (bot.team === 'red' || this.isBattleRoyale())
          ? (0.42 + this.diff.enemyFireDelay + Math.random() * 0.35)
          : (0.55 + Math.random() * 0.35);
        bot.ai.fireWait = baseWait * this.tempo.aiFireMult;
      }
    }
  }

  updateProjectiles(dt) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.age = (p.age || 0) + dt;
      const prog = Math.min(1, p.distTraveled / Math.max(1, p.range));
      // 탄환 비행 속도 이징: 매끄럽고 경쾌한 유선형 비행 (out: 쾌속 출발→자연스러운 감속 / in: 부드러운 가속)
      const easeMult = p.easing === 'out'
        ? (1.28 - 0.56 * (1 - Math.pow(1 - prog, 1.8)))
        : (p.easing === 'in' ? (0.68 + 0.64 * Math.pow(prog, 1.8)) : 1.0);
      const stepX = p.vx * easeMult * dt;
      const stepY = p.vy * easeMult * dt;
      p.x += stepX;
      p.y += stepY;
      p.distTraveled += Math.hypot(stepX, stepY);
      if (p.trail) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 8) p.trail.shift();
      }

      if (p.distTraveled >= p.range) { p.dead = true; continue; }
      if (p.grow) {
        const { lunaDamage, LUNA } = window.Starlight.Supers;
        p.damage = Math.round(lunaDamage(p.distTraveled, p.range, 0) * p.grow);
        if (p.farGain && p.distTraveled >= LUNA.farDist) { p.superGain += p.farGain; p.farGain = 0; }
      }

      if (this.igloos.length && !this.isRoyaleTruce()) {
        const ig = window.Starlight.Supers.wallHit(this.igloos, p.x - stepX, p.y - stepY, p.x, p.y, (g) => g.team !== p.team);
        if (ig && p.pierceWalls) {
          if (!p.hitIds.has(ig)) { p.hitIds.add(ig); this.hurtIgloo(ig, p.damage, p.owner, p.x, p.y, ig.owner); }
        } else if (ig) {
          this.hurtIgloo(ig, p.damage, p.owner, p.x, p.y, ig.owner);
          if (p.owner && p.superGain > 0) this.addSuperCharge(p.owner, p.superGain * 0.5);
          p.dead = true;
          continue;
        }
      }

      const c = Math.floor(p.x / TILE_SIZE);
      const r = Math.floor(p.y / TILE_SIZE);
      const tile = this.getTile(c, r);
      if (this.isSolidForBullet(tile) && !(p.pierceWalls && tile === window.Starlight.CONFIG.TILE.WALL)) {
        if (tile === window.Starlight.CONFIG.TILE.CRATE && this.isBattleRoyale()) {
          const crateDmg = p.breaksCrates ? 9999 : p.damage;
          this.damageCrateAt(c, r, crateDmg, p.owner);
          if (!p.breaksCrates) {
            p.dead = true;
            continue;
          }
        } else if (p.breaksCrates && tile === window.Starlight.CONFIG.TILE.CRATE) {
          this.destroyCrateAt(c, r);
        } else {
          // 벽 충돌 도탄 스파크 + 효과음!
          this.spawnWallSparks(p.x, p.y, p.angle, p.color);
          if (p.owner && p.owner.isPlayer) window.Starlight.Audio.playWallImpact();
          p.dead = true;
          continue;
        }
      }

      for (const a of this.actors) {
        if (a.dead || a.trapped || a.leap) continue;
        if (p.owner && a.id === p.owner.id) continue;
        if (this.isRoyaleTruce()) continue; // 공격 금지 시간에는 상대를 그냥 지나간다
        if (Math.hypot(a.x - p.x, a.y - p.y) > a.radius + p.radius) continue;

        if (a.team === p.team) {
          if (p.healAlly > 0 && !p.healedIds.has(a.id) && a.hp < a.maxHp) {
            p.healedIds.add(a.id);
            this.applyHeal(a, p.healAlly, p.owner);
          }
          continue;
        }

        if (p.hitIds.has(a.id)) continue;
        p.hitIds.add(a.id);
        this.applyDamage(a, p.damage, p.owner, false, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: p.shape === 'laser' || p.shape === 'meteor_pierce', cast: p.cast, rb: p.rb });
        // 배틀로얄 밸런스: 힐러 '블룸'은 상대 명중 시 꽃잎 흡수 자가 치유(+220)!
        if (this.isBattleRoyale() && p.owner && p.owner.char && p.owner.char.id === 'bloom' && p.healAlly > 0 && !p.owner.dead) {
          this.applyHeal(p.owner, 220, p.owner);
        }
        if (p.slowHit > 0) a.slowTimer = Math.max(a.slowTimer, p.slowHit);
        if (p.owner && p.superGain > 0) this.addSuperCharge(p.owner, p.superGain);
        if (!p.pierceEnemies) { p.dead = true; break; }
      }
      if (p.dead) continue;

      for (const rb of this.robots) {
        if (rb.dead || rb.broken || rb.team === p.team || p.hitIds.has(rb.id) || this.isRoyaleTruce()) continue;
        if (Math.hypot(rb.x - p.x, rb.y - p.y) > rb.radius + p.radius) continue;
        p.hitIds.add(rb.id);
        this.hurtRobot(rb, p.damage, p.owner, p.angle);
        if (p.owner && p.superGain > 0) this.addSuperCharge(p.owner, p.superGain * 0.5);
        if (!p.pierceEnemies) { p.dead = true; break; }
      }
      if (p.dead) continue;

      if (p.team === 'blue') {
        if (this.boss && !this.boss.dead && !p.hitIds.has(this.boss.id)) {
          if (Math.hypot(this.boss.x - p.x, this.boss.y - p.y) <= this.boss.radius + p.radius) {
            p.hitIds.add(this.boss.id);
            this.applyDamage(this.boss, p.damage, p.owner, true, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: p.shape === 'laser' || p.shape === 'meteor_pierce', cast: p.cast, rb: p.rb });
            if (p.shape === 'snowball') this.boss.slowTimer = Math.max(this.boss.slowTimer, p.slowHit * 0.5);
            if (p.owner && p.superGain > 0) this.addSuperCharge(p.owner, p.superGain * 0.65);
            if (!p.pierceEnemies) { p.dead = true; continue; }
          }
        }
        for (const m of this.minions) {
          if (m.dead || p.hitIds.has(m.id)) continue;
          if (Math.hypot(m.x - p.x, m.y - p.y) <= m.radius + p.radius) {
            p.hitIds.add(m.id);
            this.applyDamage(m, p.damage, p.owner, true, false, { x: p.x, y: p.y, angle: p.angle, charId: p.owner && p.owner.char ? p.owner.char.id : '', sup: p.shape === 'laser' || p.shape === 'meteor_pierce', cast: p.cast, rb: p.rb });
            if (p.owner && p.superGain > 0) this.addSuperCharge(p.owner, p.superGain);
            if (!p.pierceEnemies) { p.dead = true; break; }
          }
        }
      }
    }
    let pw = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.dead) {
        p.owner = null; p.hitIds.clear(); p.healedIds.clear();
        if (this._projPool.length < this.MAX_PROJECTILES) this._projPool.push(p);
      } else {
        this.projectiles[pw++] = p;
      }
    }
    this.projectiles.length = pw;
  }

  updateLobbed(dt) {
    for (const lb of this.lobbed) {
      lb.elapsed += dt;
      if (lb.elapsed >= lb.duration) {
        lb.done = true;
        if (lb.kind === 'paint') {
          this.spawnParticles(lb.targetX, lb.targetY, lb.color, lb.isSuper ? 22 : 15, lb.isSuper ? 210 : 150, 6.5, 0.5);
          if (lb.king) for (const c of ['#a855f7', '#7c3aed', '#ddd6fe']) this.spawnParticles(lb.targetX, lb.targetY, c, 12, 330, 7.5, 0.7);
          if (lb.isSuper) {
            this.addSuperFx({ kind: lb.king ? 'king_splat' : 'rainbow_splat', x: lb.targetX, y: lb.targetY, radius: lb.radius, color: lb.color, maxLife: lb.king ? 0.7 : 0.48, alphaMult: (lb.owner && !lb.owner.isPlayer && lb.owner.team === 'blue') ? 0.45 : 1 });
            if (lb.owner && lb.owner.isPlayer) {
              window.Starlight.Audio.playSuperImpact(lb.king ? 'king' : 'popo');
              this.addShake(lb.king ? 16 : 6);
            }
          }
          for (const a of this.actors) {
            if (a.team === lb.owner.team || a.dead || a.trapped || a.leap || this.isRoyaleTruce()) continue;
            if (Math.hypot(a.x - lb.targetX, a.y - lb.targetY) <= lb.radius + a.radius) {
              this.applyDamage(a, lb.impactDamage, lb.owner, false, false, { sup: lb.isSuper, cast: lb.cast });
              if (lb.superGain) this.addSuperCharge(lb.owner, lb.superGain);
            }
          }
          this.blastRobots(lb.owner, lb.targetX, lb.targetY, lb.radius, lb.impactDamage);
          // 배틀로얄: 투척 페인트 폭발도 반경 내 파워 상자에 피해!
          if (this.isBattleRoyale()) {
            const { TILE_SIZE, TILE } = window.Starlight.CONFIG;
            const minC = Math.floor((lb.targetX - lb.radius) / TILE_SIZE);
            const maxC = Math.floor((lb.targetX + lb.radius) / TILE_SIZE);
            const minR = Math.floor((lb.targetY - lb.radius) / TILE_SIZE);
            const maxR = Math.floor((lb.targetY + lb.radius) / TILE_SIZE);
            for (let cr = minR; cr <= maxR; cr++) {
              for (let cc = minC; cc <= maxC; cc++) {
                if (this.getTile(cc, cr) !== TILE.CRATE) continue;
                const cx = (cc + 0.5) * TILE_SIZE;
                const cy = (cr + 0.5) * TILE_SIZE;
                if (Math.hypot(cx - lb.targetX, cy - lb.targetY) <= lb.radius + 24) {
                  this.damageCrateAt(cc, cr, lb.impactDamage, lb.owner);
                }
              }
            }
          }
          if (this.boss && !this.boss.dead && lb.owner.team === 'blue') {
            if (Math.hypot(this.boss.x - lb.targetX, this.boss.y - lb.targetY) <= lb.radius + this.boss.radius) {
              this.applyDamage(this.boss, lb.impactDamage, lb.owner, true, false, { sup: lb.isSuper, cast: lb.cast });
              if (lb.superGain) this.addSuperCharge(lb.owner, lb.superGain * 0.6);
            }
          }
          for (const m of this.minions) {
            if (!m.dead && Math.hypot(m.x - lb.targetX, m.y - lb.targetY) <= lb.radius + m.radius) {
              this.applyDamage(m, lb.impactDamage, lb.owner, true, false, { sup: lb.isSuper, cast: lb.cast });
            }
          }
          this.zones.push({
            kind: 'paint',
            owner: lb.owner,
            team: lb.owner.team,
            x: lb.targetX, y: lb.targetY, radius: lb.radius,
            dps: lb.zoneDps, cast: lb.cast, color: lb.color,
            timer: lb.zoneDuration, maxTimer: lb.zoneDuration, tick: 0.35
          });
        } else if (lb.kind === 'robot') {
          this.landRobot(lb);
        } else if (lb.kind === 'geyser') {
          const own = lb.owner;
          this.addSuperFx({ kind: 'geyser_burst', x: lb.targetX, y: lb.targetY, radius: lb.radius, maxLife: 0.6, alphaMult: !own.isPlayer && own.team === 'blue' ? 0.45 : 1 });
          this.spawnParticles(lb.targetX, lb.targetY, '#7dd3fc', 26, 330, 7, 0.6);
          if (own.isPlayer) {
            window.Starlight.Audio.playSuperImpact('geyser');
            this.addShake(12);
          }
          this.superBlast(own, lb.targetX, lb.targetY, lb.radius, lb.impactDamage, lb.cast);
        } else if (lb.kind === 'heal_garden') {
          this.spawnParticles(lb.targetX, lb.targetY, '#fbcfe8', 28, 210, 7, 0.65);
          this.spawnParticles(lb.targetX, lb.targetY, '#4ade80', 20, 180, 6, 0.6);
          this.addSuperFx({ kind: 'bloom_mandala', x: lb.targetX, y: lb.targetY, radius: lb.radius, maxLife: window.Starlight.FX ? window.Starlight.FX.fxLife('bloom', 0.68) : 0.68, alphaMult: (lb.owner && !lb.owner.isPlayer && lb.owner.team === 'blue') ? 0.45 : 1 });
          if (lb.owner && lb.owner.isPlayer) window.Starlight.Audio.playSuperImpact('bloom');
          this.zones.push({
            kind: 'heal_garden',
            owner: lb.owner,
            team: lb.owner.team,
            x: lb.targetX, y: lb.targetY, radius: lb.radius,
            healPerSec: lb.healPerSec, cast: lb.cast, color: '#f472b6',
            timer: lb.zoneDuration, maxTimer: lb.zoneDuration, tick: 0.2
          });
        }
      }
    }
    this.lobbed = this.lobbed.filter((l) => !l.done);
  }

  // 꽃밭이 끝날 때 꽃이 활짝 피며 안에 있는 우리 편을 한꺼번에 회복시킨다
  bloomGarden(z) {
    const own = z.owner;
    this.addSuperFx({ kind: 'garden_bloom', x: z.x, y: z.y, radius: z.radius, maxLife: 0.85, alphaMult: own && !own.isPlayer && own.team === 'blue' ? 0.6 : 1 });
    this.spawnParticles(z.x, z.y, '#fbcfe8', 24, 250, 7, 0.8);
    if (own && own.isPlayer) window.Starlight.Audio.playSuperImpact('garden');
    for (const a of this.actors) {
      if (a.dead || a.trapped || a.team !== z.team) continue;
      if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius) this.applyHeal(a, z.healPerSec * window.Starlight.Supers.GARDEN.burst, own, z.cast, false);
    }
  }

  updateZones(dt) {
    // 겹친 페인트 장판 중복 폭딜 방지용 쿨다운 감소
    for (const a of this.actors) {
      if (a.paintZoneCd > 0) a.paintZoneCd = Math.max(0, a.paintZoneCd - dt);
    }
    if (this.boss && this.boss.paintZoneCd > 0) this.boss.paintZoneCd = Math.max(0, this.boss.paintZoneCd - dt);

    for (const z of this.zones) {
      z.timer -= dt;
      z.tick -= dt;
      if (z.timer <= 0 && z.kind === 'heal_garden') { this.bloomGarden(z); continue; }
      if (z.tick <= 0) {
        z.tick = 0.5;
        if (z.kind === 'paint') {
          for (const a of this.actors) {
            if (a.team === z.team || a.dead || a.trapped || a.leap) continue;
            if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.6) {
              if ((a.paintZoneCd || 0) <= 0) {
                a.paintZoneCd = 0.42;
                this.applyDamage(a, Math.round(z.dps * 0.5), z.owner, false, false, z.cast ? { cast: z.cast } : null);
              }
              a.slowTimer = Math.max(a.slowTimer, 0.55);
            }
          }
          if (this.boss && !this.boss.dead && z.team === 'blue') {
            if (Math.hypot(this.boss.x - z.x, this.boss.y - z.y) <= z.radius + this.boss.radius * 0.7) {
              if ((this.boss.paintZoneCd || 0) <= 0) {
                this.boss.paintZoneCd = 0.42;
                this.applyDamage(this.boss, Math.round(z.dps * 0.5), z.owner, true, false, z.cast ? { cast: z.cast } : null);
              }
              this.boss.slowTimer = Math.max(this.boss.slowTimer, 0.55);
            }
          }
        } else if (z.kind === 'heal_garden') {
          const isBR = this.isBattleRoyale();
          for (const a of this.actors) {
            if (a.dead || a.trapped) continue;
            if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.5) {
              if (a.team === z.team) {
                this.applyHeal(a, z.healPerSec * 0.5, z.owner, z.cast, false);
              } else if (isBR && !a.leap) {
                // 배틀로얄 블룸 꽃밭: 영역 안 라이벌에게 꽃가루 지속 피해!
                this.applyDamage(a, 95, z.owner, false, false, z.cast ? { cast: z.cast } : null);
              }
            }
          }
        } else if (z.kind === 'hazard') {
          for (const a of this.actors) {
            if (a.team !== 'blue' || a.dead || a.trapped || a.leap) continue;
            if (Math.hypot(a.x - z.x, a.y - z.y) <= z.radius + a.radius * 0.55) {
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
  updateVents(dt) {
    if (!this.boss || this.boss.dead) return;
    const T = window.Starlight.Terrain;
    for (const v of T.ventStep(this.terrain, this, dt, this.telegraphs.length > 0 || !!this.floorAtk)) {
      this.telegraphs.push({
        x: v.x, y: v.y, radius: v.r, elapsed: 0, duration: Math.max(T.VENT.warn, this.tempo.telegraphTime),
        damage: Math.round(this.boss.spec.heavyDamage * this.diff.bossDmgMult * T.VENT.damageMult),
        color: this.boss.spec.attackColor, style: 'lava', icon: '🌋', leaveHazard: true, hazardSec: T.VENT.lava
      });
    }
  }

  // 5단계 지형: 별빛 문에 들어가면 같은 색 문으로 옮겨 간다
  warp(actor, gate) {
    actor.x = gate.to.x;
    actor.y = gate.to.y;
    for (const g of [gate.from, gate.to]) this.addShockwave(g.x, g.y, 80, '#c4b5fd', 0.4, 6);
    if (!actor.isPlayer) return;
    window.Starlight.Audio.playPickup('power_star');
    this.camera.x = actor.x;
    this.camera.y = actor.y;
  }

  updateTelegraphs(dt) {
    for (const tg of this.telegraphs) {
      tg.elapsed += dt;
      if (tg.elapsed >= tg.duration) {
        tg.done = true;
        window.Starlight.Audio.playBossSkill(tg.style || 'slime', 'slam');
        this.addShake(8);
        this.spawnParticles(tg.x, tg.y, '#fde047', 16, 195, 6, 0.45);
        this.spawnParticles(tg.x, tg.y, tg.color || '#a855f7', 14, 165, 7, 0.5);
        this.addShockwave(tg.x, tg.y, tg.radius * 1.15, '#fde047', 0.32, 6.5);
        if (this.boss && window.Starlight.BossImpact.leavesSoot(this.boss.spec.id)) this.addDecal(tg.x, tg.y, tg.radius * 0.72, 'rgba(15, 23, 42, 0.36)', 'scorch', 7.5);
        if (this.boss) this.addSlamFx(tg.x, tg.y, tg.radius);
        if (tg.isLightning || tg.style === 'storm' || tg.style === 'dragon' || tg.icon === '⚡') {
          this.addLightningFx(tg.x, tg.y, tg.radius * 2.1);
        }
        for (const a of this.actors) {
          if (a.team !== 'blue' || a.dead || a.trapped || a.leap) continue;
          if (Math.hypot(a.x - tg.x, a.y - tg.y) <= tg.radius + a.radius * 0.65) {
            this.applyDamage(a, tg.damage, null);
          }
        }
        this.blastRobots(null, tg.x, tg.y, tg.radius, tg.damage);
        if (tg.leaveHazard) {
          this.spawnHazardZone(tg.x, tg.y, Math.round(tg.radius * 0.92), tg.hazardSec || 5.6);
        }
      }
    }
    this.telegraphs = this.telegraphs.filter((tg) => !tg.done);
  }

  updateFloorAttack(dt) {
    const atk = this.floorAtk;
    if (!atk) return;
    const Floor = window.Starlight.FloorAttacks;
    const b = this.boss;
    if (!b || b.dead || b.stunTimer > 0) { this.floorAtk = null; return; } // 기절시키면 남은 박자가 사라진다
    const now = Floor.step(atk, dt);
    if (now === 'end') { this.floorAtk = null; return; }
    if (now === 'next' && Floor.speaks(atk)) {
      window.Starlight.Audio.playBossWarning(atk.style);
      this.showBanner(Floor.banner(atk), b.spec.strokeColor, 1.8);
    }
    if (!atk.fired) { b.windupAnimTimer = Math.max(b.windupAnimTimer || 0, 0.1); return; }
    const spin = atk.arms;
    if (now !== 'fire' && !spin) return;
    b.windupAnimTimer = 0;
    b.castAnimTimer = Math.max(b.castAnimTimer || 0, Floor.FLASH);
    if (now !== 'spin') {
      window.Starlight.Audio.playBossSkill(atk.style, 'beam');
      this.addShake(spin ? 6 : 11);
    }
    if (now === 'buzz' && b.phase >= 2) { // 체력이 줄면 도는 동안 학생이 있던 자리에 벼락도 떨어진다. 계속 달리면 맞지 않는다
      const run = this.actors.filter((a) => a.team === 'blue' && !a.dead && !a.trapped).sort(() => Math.random() - 0.5).slice(0, 2);
      for (const a of run) this.telegraphs.push({ x: a.x, y: a.y, radius: 62, elapsed: 0, duration: 1.1, damage: atk.damage, color: b.spec.attackColor, style: 'giant', icon: '⚡', isLightning: true });
    }
    const area = Floor.areaOf(window.Starlight.CONFIG.TILE_SIZE, this.getWorldWidth(), this.getWorldHeight());
    if (now === 'fire') for (const spot of Floor.burstSpots(atk, area)) this.addSlamFx(spot.x, spot.y, 62);
    for (const a of this.actors) {
      if (a.team === 'blue' && !a.dead && !a.trapped && !a.leap && Floor.strikes(atk, a, a)) this.applyDamage(a, atk.damage, null);
    }
    for (const rb of this.robots) if (rb.team === 'blue' && Floor.strikes(atk, rb, rb)) this.hurtRobot(rb, atk.damage, null);
  }

  updateGems(dt) {
    for (const g of this.gems) {
      if (g.collected) continue;
      g.bobPhase += dt * 4.0;
      if (g.elapsed < g.flightDur) {
        g.elapsed += dt;
        const t = Math.min(1, g.elapsed / g.flightDur);
        g.x = g.startX + (g.targetX - g.startX) * t;
        g.y = g.startY + (g.targetY - g.startY) * t;
        continue;
      }

      for (const a of this.actors) {
        if (a.dead || a.trapped || a.leap) continue;
        const dx = a.x - g.x;
        const dy = a.y - g.y;
        const d = Math.hypot(dx, dy);
        if (a.magnetTimer > 0 && d < 210 && d > 1) {
          g.x += (dx / d) * 420 * dt;
          g.y += (dy / d) * 420 * dt;
        }
        if (d <= a.radius + 17) {
          g.collected = true;
          a.gems += 1;
          a.stats.gemsCollected += 1;
          this.spawnParticles(g.x, g.y, '#e879f9', 9, 130, 4.5, 0.4);
          this.addFloater(a.x, a.y - 28, '+1 ⭐', '#e879f9', 15);
          if (a.isPlayer) window.Starlight.Audio.playGem();
          break;
        }
      }
    }
    this.gems = this.gems.filter((g) => !g.collected);
  }

  // 별빛 난사를 시작한다. quiet: 피버처럼 여러 명이 한꺼번에 받아 따로 알리지 않을 때
  startBlitz(a, sec = window.Starlight.CONFIG.COMBAT.BLITZ.sec, quiet = false) {
    a.blitzTimer = Math.max(a.blitzTimer || 0, sec);
    a.fireCooldown = 0;
    this.addPickupFx(a, a.x, a.y, 104, '#fde047', 0.36, 7, a.isPlayer ? 1 : 0.6);
    this.spawnParticles(a.x, a.y, '#fde047', a.isPlayer ? 22 : 10, 200, 6, 0.55);
    if (quiet) return;
    this.addFloater(a.x, a.y - 34, a.isPlayer ? `💫 별빛 난사! (${sec}초)` : `💫 ${a.name} 별빛 난사!`, '#fef08a', 17, true);
    if (a.isPlayer) window.Starlight.Audio.playBuffPickup('star_blitz');
    if (a.isPlayer || !this.banner) this.showBanner(`💫 ${a.isPlayer ? '' : `${a.name}, `}별빛 난사!`, '#fde047', 1.6);
  }

  // 피버 별이 떨어질 자리. 별 모으기에서는 보석샘에서 뒤진 팀 쪽으로 조금 옮긴다
  pickFeverSpot() {
    if (this.isBattleRoyale()) return { x: this.getWorldWidth() / 2, y: this.getWorldHeight() / 2, side: 0 };
    const { blue, red } = this.getTeamGemCounts();
    const side = blue === red ? 0 : (blue > red ? 1 : -1); // 우리(파랑) 팀 진영이 왼쪽
    const mp = this.map.minePos;
    const spot = this.findSafeLanding(mp.x, mp.y, mp.x + side * window.Starlight.CONFIG.COMBAT.FEVER.shift, mp.y, 22);
    return { x: spot.x, y: spot.y, side };
  }

  // 피버 별: 자리를 정해 미리 알리고, 떨어뜨리고, 피버 시간을 센다
  updateFever(dt) {
    const f = this.fever;
    if (!f) return;
    const { FEVER } = window.Starlight.CONFIG.COMBAT;
    const { Audio } = window.Starlight;
    if (f.team) {
      f.left -= dt;
      if (f.left <= 0) f.team = null;
    }
    if (f.wait === null || this.pendingEnd) return;
    const before = f.wait;
    f.wait -= dt;
    if (before > FEVER.warn && f.wait <= FEVER.warn) {
      f.spot = this.pickFeverSpot();
      const where = f.spot.side ? (f.spot.side < 0 ? '우리 팀 쪽에' : '상대 팀 쪽에') : '가운데에';
      this.showBanner(`🌟 ${FEVER.warn}초 뒤 ${where} 피버 별이 떨어져요!`, '#fde047', 2.6);
      Audio.playFever('warn');
      const { spot } = f;
      // 가까운 봇 몇 명만 잡으러 간다
      const groups = new Map();
      for (const a of this.actors) {
        a.ai.fever = false;
        if (a.isPlayer || a.dead) continue;
        const key = this.isBattleRoyale() ? 'all' : a.team;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(a);
      }
      for (const list of groups.values()) {
        list.sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y));
        list.slice(0, Math.max(1, Math.round(list.length * 0.35))).forEach((a) => { a.ai.fever = true; });
      }
    }
    if (f.wait <= 0) {
      f.wait = null;
      const { spot } = f;
      this.pickups.push({ id: this.nextId++, x: spot.x, y: spot.y, kind: 'fever_star', life: FEVER.life, bob: 0 });
      this.addShockwave(spot.x, spot.y, 150, '#fde047', 0.45, 9);
      this.spawnParticles(spot.x, spot.y, '#fde047', 26, 230, 6.5, 0.7);
      Audio.playFever('drop');
      this.showBanner(this.isBattleRoyale() ? '🌟 피버 별! 먼저 잡으면 별빛 난사!' : '🌟 피버 별! 먼저 잡은 팀 모두 난사!', '#fde047', 2.4);
    }
  }

  // 봇이 피버 별 쪽으로 갈 때의 목표. 갈 때가 아니면 null
  feverGoal(bot) {
    const f = this.fever;
    if (!f || !bot.ai.fever) return null;
    const star = this.pickups.find((pk) => pk.kind === 'fever_star');
    if (star) return star;
    if (f.wait === null || f.wait > window.Starlight.CONFIG.COMBAT.FEVER.warn) return null;
    return f.spot;
  }

  takeFeverStar(a) {
    const { FEVER } = window.Starlight.CONFIG.COMBAT;
    this.addPickupFx(a, a.x, a.y, 190, '#fde047', 0.5, 10);
    window.Starlight.Audio.playFever('on');
    if (this.isBattleRoyale()) {
      this.startBlitz(a, FEVER.secRoyale, true);
      this.showBanner(`🌟 ${a.isPlayer ? '' : `${a.name}, `}피버! ${FEVER.secRoyale}초 동안 별빛 난사!`, '#fde047', 2.4);
      return;
    }
    const gems = this.getTeamGemCounts();
    const behind = a.team === 'blue' ? gems.blue < gems.red : gems.red < gems.blue;
    const sec = behind ? FEVER.secBehind : FEVER.sec;
    this.fever.team = a.team;
    this.fever.left = sec;
    for (const b of this.actors) if (b.team === a.team && !b.dead) this.startBlitz(b, sec, true);
    const ours = a.team === 'blue';
    this.showBanner(ours ? `🌟 우리 팀 ${behind ? '역전 피버' : '피버'}! ${sec}초 동안 모두 난사!` : `🚨 상대 팀 피버! ${sec}초 동안 피하세요!`, ours ? '#38bdf8' : '#fb7185', 2.6);
  }

  // 전장 보급품 (보스전: ❤️ 회복 열매 / ⚡ 궁극기 별, 배틀로얄: ⭐ 파워 스타 + 4종 단발·지속 버프 아이템!)
  updatePickups(dt) {
    const isBR = this.isBattleRoyale();
    this.pickupTimer -= dt;
    const nonStarCount = this.pickups.filter((pk) => pk.kind !== 'power_star' && pk.kind !== 'fever_star').length;
    const supplies = isBR || this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID; // 별 모으기에는 피버 별만 나온다
    const cap = isBR ? 6 : 3;
    if (supplies && this.pickupTimer <= 0 && nonStarCount < cap) {
      this.pickupTimer = isBR ? (7.5 + Math.random() * 2.5) : (11.5 + Math.random() * 3.5);
      const { TILE_SIZE } = window.Starlight.CONFIG;
      const worldW = this.getWorldWidth();
      const worldH = this.getWorldHeight();
      const pad = TILE_SIZE * 2.2 + this.stormInset;
      for (let tries = 0; tries < 14; tries++) {
        const px = pad + Math.random() * Math.max(80, worldW - pad * 2);
        const py = pad + Math.random() * Math.max(80, worldH - pad * 2);
        if (!this.isPointWalkable(px, py, 22)) continue;
        if (this.boss && !this.boss.dead && Math.hypot(px - this.boss.x, py - this.boss.y) < 180) continue;
        if (isBR) {
          this.spawnRoyaleSupplyItem(px, py);
        } else {
          const lucky = Math.random() < window.Starlight.CONFIG.COMBAT.BLITZ.chance;
          const kind = lucky ? 'star_blitz' : (Math.random() < 0.55 ? 'heal_berry' : 'super_star');
          this.pickups.push({ id: this.nextId++, x: px, y: py, kind, life: 18.0, bob: Math.random() * 6 });
          this.spawnParticles(px, py, kind === 'heal_berry' ? '#4ade80' : '#facc15', 10, 110, 5, 0.45);
          this.addFloater(px, py - 24, { heal_berry: '❤️ 회복 열매 출현!', super_star: '⚡ 궁극기 별 출현!', star_blitz: '💫 별빛 난사 출현!' }[kind], kind === 'heal_berry' ? '#86efac' : '#fef08a', 14);
        }
        break;
      }
    }

    for (const pk of this.pickups) {
      pk.life -= dt;
      pk.bob += dt * 4.2;
      if (pk.life <= 0) continue;
      // 피버 별에 여럿이 한꺼번에 닿으면 가장 가까운 사람이 잡는다
      const takers = pk.kind === 'fever_star'
        ? [...this.actors].sort((a, b) => Math.hypot(a.x - pk.x, a.y - pk.y) - Math.hypot(b.x - pk.x, b.y - pk.y))
        : this.actors;
      for (const a of takers) {
        if (a.dead || a.trapped || a.leap) continue;
        if (!isBR && pk.kind !== 'power_star' && pk.kind !== 'fever_star' && a.team !== 'blue') continue;
        const dx = a.x - pk.x;
        const dy = a.y - pk.y;
        const dist = Math.hypot(dx, dy);
        if (isBR && a.magnetTimer > 0 && dist < 210 && dist > 1) {
          pk.x += (dx / dist) * 400 * dt;
          pk.y += (dy / dist) * 400 * dt;
        }
        if (dist <= a.radius + 23) {
          pk.collected = true;
          if (pk.kind === 'power_star') {
            a.powerStars = (a.powerStars || 0) + 1;
            a.stats.starsCollected = (a.stats.starsCollected || 0) + 1;
            a.maxHp += 400;
            a.hp = Math.min(a.maxHp, a.hp + 400);
            this.addPickupFx(a, pk.x, pk.y, 76, '#facc15', 0.30, 5.5, a.isPlayer ? 1 : 0.45);
            this.spawnParticles(pk.x, pk.y, '#fde047', a.isPlayer ? 16 : 8, 160, 5.2, 0.48);
            if (a.isPlayer) {
              this.addFloater(a.x, a.y - 32, `⭐ 파워 UP! Lv.${a.powerStars} (+10% / HP+400)`, '#fef08a', 16, true);
              window.Starlight.Audio.playPowerStar(a.powerStars);
            } else {
              this.addFloater(a.x, a.y - 26, `⭐ Lv.${a.powerStars}`, '#fde047', 12, false, 0.72);
            }
          } else if (pk.kind === 'star_blitz') {
            this.startBlitz(a);
          } else if (pk.kind === 'fever_star') {
            this.takeFeverStar(a);
          } else if (pk.kind === 'speed_boots') {
            a.speedBuffTimer = Math.max(a.speedBuffTimer || 0, 7.5);
            this.addPickupFx(a, pk.x, pk.y, 78, '#38bdf8', 0.30, 5.5, a.isPlayer ? 1 : 0.45);
            this.spawnParticles(pk.x, pk.y, '#7dd3fc', a.isPlayer ? 16 : 8, 170, 5, 0.48);
            if (a.isPlayer) {
              this.addFloater(a.x, a.y - 32, '⚡ 질주 부츠! (7.5초 이속 +35%)', '#7dd3fc', 16, true);
              if (window.Starlight.Audio.playBuffPickup) window.Starlight.Audio.playBuffPickup('speed_boots');
            }
          } else if (pk.kind === 'golden_shield') {
            a.shieldTimer = Math.max(a.shieldTimer || 0, 7.5);
            this.addPickupFx(a, pk.x, pk.y, 82, '#facc15', 0.32, 6, a.isPlayer ? 1 : 0.45);
            this.spawnParticles(pk.x, pk.y, '#fde047', a.isPlayer ? 16 : 8, 160, 5.2, 0.5);
            if (a.isPlayer) {
              this.addFloater(a.x, a.y - 32, '🛡️ 황금 방패! (7.5초 피해 -45%)', '#fef08a', 16, true);
              if (window.Starlight.Audio.playBuffPickup) window.Starlight.Audio.playBuffPickup('golden_shield');
            }
          } else if (pk.kind === 'power_fury') {
            a.furyBuffTimer = Math.max(a.furyBuffTimer || 0, 7.5);
            this.addPickupFx(a, pk.x, pk.y, 84, '#fb7185', 0.32, 6, a.isPlayer ? 1 : 0.45);
            this.spawnParticles(pk.x, pk.y, '#fda4af', a.isPlayer ? 16 : 8, 175, 5.2, 0.5);
            if (a.isPlayer) {
              this.addFloater(a.x, a.y - 32, '🔥 광폭 물약! (7.5초 공격·장전 +35%)', '#fda4af', 16, true);
              if (window.Starlight.Audio.playBuffPickup) window.Starlight.Audio.playBuffPickup('power_fury');
            }
          } else if (pk.kind === 'heal_berry') {
            this.applyHeal(a, Math.round(a.maxHp * (isBR ? 0.38 : 0.35)), a);
            if (!isBR) {
              for (const ally of this.actors) {
                if (ally.id !== a.id && ally.team === 'blue' && !ally.dead && !ally.trapped && Math.hypot(ally.x - pk.x, ally.y - pk.y) <= 230) {
                  this.applyHeal(ally, Math.round(ally.maxHp * 0.16), a);
                }
              }
            }
            this.addPickupFx(a, pk.x, pk.y, isBR ? 84 : 130, '#4ade80', 0.34, 6, a.isPlayer ? 1 : 0.45);
            if (a.isPlayer || !isBR) {
              this.addFloater(pk.x, pk.y - 26, isBR ? '❤️ 회복 열매! HP +38%' : '❤️ 회복 열매! 팀 치유!', '#86efac', 16);
            }
            this.spawnParticles(pk.x, pk.y, '#4ade80', a.isPlayer ? 16 : 8, 165, 5.5, 0.5);
            if (a.isPlayer) window.Starlight.Audio.playPickup(pk.kind);
          } else {
            this.addSuperCharge(a, 65);
            a.quizBuffTimer = Math.max(a.quizBuffTimer, 4.0);
            this.addPickupFx(a, pk.x, pk.y, 110, '#facc15', 0.34, 6);
            this.addFloater(pk.x, pk.y - 26, '⚡ 궁극기 별! +65%!', '#fef08a', 16);
            this.spawnParticles(pk.x, pk.y, '#facc15', 16, 165, 5.5, 0.5);
            if (a.isPlayer) window.Starlight.Audio.playPickup(pk.kind);
          }
          break;
        }
      }
    }
    this.pickups = this.pickups.filter((pk) => !pk.collected && pk.life > 0);
  }

  updateParticlesAndFloaters(dt) {
    // AI 동료 보스 피격 대미지 150ms 단위 합산 출력!
    if (this._allyBossDmg && this._allyBossDmg.sum > 0) {
      this._allyBossDmg.timer -= dt;
      if (this._allyBossDmg.timer <= 0) {
        this.addFloater(this._allyBossDmg.x, this._allyBossDmg.y - 8, `-${this._allyBossDmg.sum.toLocaleString()}`, '#cbd5e1', 13, false, 0.65);
        this._allyBossDmg.sum = 0;
        this._allyBossDmg.timer = 0;
      }
    }

    let w = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (this._particlePool.length < this.MAX_PARTICLES) this._particlePool.push(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      this.particles[w++] = p;
    }
    this.particles.length = w;

    w = 0;
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        if (this._floaterPool.length < this.MAX_FLOATERS) this._floaterPool.push(f);
        continue;
      }
      f.x += (f.vx || 0) * dt;
      f.y += (f.vy !== undefined ? f.vy : -34) * dt;
      if (f.gravity) f.vy += f.gravity * dt;
      if (f.healOf) { f.x = f.healOf.x + 46; f.y = f.healOf.y - 14; }
      this.floaters[w++] = f;
    }
    this.floaters.length = w;

    const compactLife = (arr) => {
      let nw = 0;
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        it.life -= dt;
        if (it.life > 0) arr[nw++] = it;
      }
      arr.length = nw;
    };
    compactLife(this.muzzleFlashes);
    compactLife(this.impactSparks);
    compactLife(this.lightningFx);

    // 파편(Debris) 2.5D 중력 바운스
    w = 0;
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) continue;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vz -= 520 * dt;
      d.z += d.vz * dt;
      if (d.z < 0) {
        d.z = 0;
        d.vz = Math.abs(d.vz) * 0.42;
        d.vx *= 0.68;
        d.vy *= 0.68;
      }
      d.rot += d.vrot * dt;
      this.debris[w++] = d;
    }
    this.debris.length = w;

    compactLife(this.decals);
    compactLife(this.hitMarkers);
    compactLife(this.shockwaves);
    compactLife(this.superFx);

    // 쓰러지는 캐릭터: 바닥에 닿는 순간 먼지가 인다
    for (const fl of this.fallen) {
      fl.t += dt;
      if (!fl.landed && fl.t >= 0.42) {
        fl.landed = true;
        this.spawnFootstepDust(fl.tx, fl.ty + 10, true);
        if (fl.isPlayer) this.addShake(7);
      }
    }
    this.fallen = this.fallen.filter((fl) => fl.t < fl.dur);
    compactLife(this.afterimages);

    // 부쉬 러슬 흔들림 감쇠
    for (const [k, wb] of this.bushWobble.entries()) {
      wb.phase += dt * 26;
      wb.amp = Math.max(0, wb.amp - dt * 2.6);
      if (wb.amp <= 0.02) this.bushWobble.delete(k);
    }
  }

  addSuperFx(opts) {
    this.superFx.push({
      kind: opts.kind,
      x: opts.x,
      y: opts.y,
      angle: opts.angle || 0,
      radius: opts.radius || 100,
      color: opts.color || '#fde047',
      accent: opts.accent || '#ffffff',
      alphaMult: opts.alphaMult ?? 1,
      life: opts.maxLife || 0.5,
      maxLife: opts.maxLife || 0.5
    });
  }

  // 보스 속성별 파편(얼음 조각·용암 암석·번개 파편·점액 덩어리·별빛 크리스탈) 2.5D 분출!
  spawnBossShards(x, y, style, count = 10) {
    const palettes = {
      slime: ['#38bdf8', '#7dd3fc', '#bae6fd'],
      storm: ['#8b5cf6', '#fde047', '#38bdf8'],
      frost: ['#22d3ee', '#e0f2fe', '#ffffff'],
      lava: ['#f97316', '#ef4444', '#431407'],
      dragon: ['#a855f7', '#facc15', '#ec4899'],
      giant: ['#7a83ad', '#fde047', '#e9ecf8']
    };
    const cols = palettes[style] || palettes.storm;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 140 + Math.random() * 240;
      this.debris.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 32,
        z: 18 + Math.random() * 26,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 180 + Math.random() * 190,
        w: 9 + Math.random() * 8,
        h: 7 + Math.random() * 6,
        rot: Math.random() * 6,
        vrot: (Math.random() - 0.5) * 18,
        color: cols[i % cols.length],
        shape: style === 'frost' || style === 'dragon' ? 'crystal' : 'box',
        life: 1.05 + Math.random() * 0.35,
        maxLife: 1.4
      });
    }
  }

  // 보스 K.O. 클라이맥스: 무지개 리본 & 황금 별빛 축포!
  spawnVictoryConfetti(x, y, count = 36) {
    const cols = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#a855f7', '#fb923c', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 320;
      this.debris.push({
        x, y,
        z: 24 + Math.random() * 30,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 240 + Math.random() * 240,
        w: 11, h: 6,
        rot: Math.random() * 6,
        vrot: (Math.random() - 0.5) * 20,
        color: cols[i % cols.length],
        shape: i % 3 === 0 ? 'star' : 'confetti',
        life: 1.35 + Math.random() * 0.45,
        maxLife: 1.8
      });
    }
  }

  finishByTimeout() {
    if (this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) {
      const alive = this.actors.filter((a) => !a.dead && !a.eliminated);
      alive.sort((a, b) => ((b.powerStars || 0) - (a.powerStars || 0)) || (b.hp - a.hp));
      const rank = this.player && !this.player.dead ? (alive.findIndex((a) => a.id === this.player.id) + 1) : (this.player ? this.player.placement : this.royaleTotal);
      if (this.player) this.player.placement = rank;
      this.endMatch(rank <= 3, rank === 1 ? '🏆 시간 종료 판정 우승! 최강 파워 스타 챔피언!' : `⏰ 시간 종료! ${this.royaleTotal}명 중 ${rank}위로 마무리했어요!`);
    } else if (this.mode === window.Starlight.CONFIG.MODES.STAR_GRAB) {
      const { blue, red } = this.getTeamGemCounts();
      if (blue > red) this.endMatch(true, `⭐ 시간 종료! 우리 팀이 ${blue} : ${red}로 승리했어요!`);
      else if (red > blue) this.endMatch(false, `시간 종료! ${blue} : ${red}로 아쉽게 졌지만 정말 잘 싸웠어요!`);
      else this.endMatch(true, `🤝 ${blue} : ${red} 멋진 무승부! 두 팀 모두 최고였어요!`, true);
    } else {
      const msg = this.clearedStages > 0
        ? `⏰ 시간 종료! 총 ${this.startStage - 1 + this.clearedStages}단계 클리어 · ${this.bossStage}단계 [${this.boss.spec.name}]까지 도전했어요!`
        : `⏰ 제한 시간이 끝났어요! 보스 필살기를 퀴즈로 저지하면 기절과 큰 피해를 줄 수 있어요!`;
      this.endMatch(this.clearedStages > 0, msg);
    }
  }

  endMatch(victory, subtitle, isDraw = false) {
    this.state = 'ended';
    this.pendingEnd = null;
    if (victory) window.Starlight.Audio.playVictory();
    else window.Starlight.Audio.playDefeat();

    const badges = this.computePraiseBadges();
    const { blue, red } = this.getTeamGemCounts();
    this.result = {
      victory,
      isDraw,
      subtitle,
      mode: this.mode,
      blueGems: blue,
      redGems: red,
      placement: this.player ? (this.player.placement || (this.player.dead ? this.royaleAlive + 1 : 1)) : 1,
      royaleTotal: this.royaleTotal,
      playerStars: this.player ? (this.player.powerStars || 0) : 0,
      playerKills: this.player ? (this.player.stats.knockouts || 0) : 0,
      reachedStage: this.bossStage,
      retryStage: Math.min(6, this.startStage + this.clearedStages), // 다음에 도전할 단계
      clearedStages: this.clearedStages > 0 ? this.startStage - 1 + this.clearedStages : 0,
      bossName: this.boss ? this.boss.spec.name : '',
      bossRemainingPct: this.boss ? Math.max(0, Math.round((this.boss.hp / this.boss.maxHp) * 100)) : 0,
      maxQuizStreak: this.maxQuizStreak,
      bossShieldBreaks: this.bossShieldBreaks,
      bossUltimatesSuffered: this.bossUltimatesSuffered,
      playerStats: this.player ? { ...this.player.stats } : {},
      badges
    };
  }

  computePraiseBadges() {
    const isBR = this.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE;
    const allies = isBR ? this.actors : this.actors.filter((a) => a.team === 'blue');
    const all = this.mode === window.Starlight.CONFIG.MODES.BOSS_RAID ? allies : this.actors;
    const badges = [];

    const topBy = (list, fn) => {
      let best = null;
      let val = 0;
      for (const a of list) {
        const v = fn(a);
        if (v > val) { val = v; best = a; }
      }
      return best ? { actor: best, value: val } : null;
    };

    if (isBR) {
      const champ = this.actors.find((a) => !a.dead && !a.eliminated) || this.player;
      if (champ) {
        badges.push({
          icon: '🏆', title: '쇼다운 챔피언',
          winner: champ.name, charEmoji: champ.char.emoji,
          isPlayer: champ.isPlayer, detail: `파워 스타 ⭐ ${champ.powerStars || 0}개 · 최후의 생존자!`
        });
      }
      const starKing = topBy(all, (a) => a.stats.starsCollected || a.powerStars || 0);
      if (starKing) {
        badges.push({
          icon: '⭐', title: '파워 스타 수집왕',
          winner: starKing.actor.name, charEmoji: starKing.actor.char.emoji,
          isPlayer: starKing.actor.isPlayer, detail: `파워 스타 ${starKing.value}개 획득 (+${starKing.value * 10}% 화력)`
        });
      }
      const koHero = topBy(all, (a) => a.stats.knockouts || 0);
      if (koHero) {
        badges.push({
          icon: '💥', title: '최고의 사냥꾼',
          winner: koHero.actor.name, charEmoji: koHero.actor.char.emoji,
          isPlayer: koHero.actor.isPlayer, detail: `라이벌 ${koHero.value}명 처치!`
        });
      }
    } else if (this.mode === window.Starlight.CONFIG.MODES.STAR_GRAB) {
      const gemHero = topBy(all, (a) => a.stats.gemsCollected);
      if (gemHero) {
        badges.push({
          icon: '💎', title: '별빛 수호자',
          winner: gemHero.actor.name, charEmoji: gemHero.actor.char.emoji,
          isPlayer: gemHero.actor.isPlayer, detail: `별빛 보석 ${gemHero.value}개 획득`
        });
      }
    } else {
      if (this.bossShieldBreaks > 0 && this.player) {
        badges.push({
          icon: '🛡️', title: '필살기 저지 영웅',
          winner: this.player.name, charEmoji: this.player.char.emoji,
          isPlayer: true, detail: `퀴즈로 보스 대필살기 ${this.bossShieldBreaks}회 저지!`
        });
      }
      const rescueHero = topBy(allies, (a) => a.stats.rescues);
      if (rescueHero) {
        badges.push({
          icon: '🤝', title: '협동 구조 영웅',
          winner: rescueHero.actor.name, charEmoji: rescueHero.actor.char.emoji,
          isPlayer: rescueHero.actor.isPlayer, detail: `갇힌 친구 ${rescueHero.value}회 구출`
        });
      }
    }

    if (this.player && this.player.stats.quizzesSolved > 0) {
      badges.push({
        icon: '📚', title: '퀴즈 박사',
        winner: this.player.name, charEmoji: this.player.char.emoji,
        isPlayer: true, detail: `퀴즈 ${this.player.stats.quizzesSolved}문제 정답 (최대 ${this.maxQuizStreak}연속!)`
      });
    }

    const dmgHero = topBy(allies, (a) => a.stats.damageDealt);
    if (dmgHero) {
      badges.push({
        icon: '🎯', title: '정확한 명사수',
        winner: dmgHero.actor.name, charEmoji: dmgHero.actor.char.emoji,
        isPlayer: dmgHero.actor.isPlayer, detail: `총 피해량 ${dmgHero.value.toLocaleString()}`
      });
    }

    const healHero = topBy(allies, (a) => a.stats.healingDone);
    if (healHero && healHero.value >= 300) {
      badges.push({
        icon: '🌸', title: '힐링 천사',
        winner: healHero.actor.name, charEmoji: healHero.actor.char.emoji,
        isPlayer: healHero.actor.isPlayer, detail: `팀원 체력 +${healHero.value.toLocaleString()} 회복`
      });
    }

    const runnerHero = topBy(allies, (a) => Math.round(a.stats.distanceMoved / 56));
    if (runnerHero) {
      badges.push({
        icon: '🔥', title: '끝까지 도전상',
        winner: runnerHero.actor.name, charEmoji: runnerHero.actor.char.emoji,
        isPlayer: runnerHero.actor.isPlayer, detail: `경기장 ${runnerHero.value}칸 누비며 활약!`
      });
    }

    return badges;
  }
};
