// 별빛 아레나 — 학생용 16인+ 멀티플레이 클라이언트 컨트롤러
(() => {
  const { CHARACTERS, getCharacterById, Audio, MPRenderer, CardScene, AutoAim, Practice } = window.Starlight;

  const canvas = document.getElementById('game-canvas');
  const renderer = new MPRenderer(canvas, { spectateMode: false });

  const STU_SESSION_KEY = 'starlight_student_session_v1';
  const PASSPORT_KEY = 'starlight_passport_v1';
  const AUTO_AIM_KEY = 'starlight_auto_aim_v1';
  const MUTATOR_NAMES = {
    super_fest: '⚡ 궁극기 대축제',
    quiz_rush: '📚 퀴즈 집중 수업',
    loot_rain: '🌟 보물 폭우',
    random_terrain: '🧊 랜덤 지형 변이'
  };
  const PASSPORT_TITLES = [
    { id: '새싹 별빛', desc: '기본 해금', ok: () => true },
    { id: '퀴즈 새싹', desc: '퀴즈 누적 3문제 정답', ok: (p) => p.quizzesCorrect >= 3 },
    { id: '퀴즈 마스터', desc: '퀴즈 누적 25문제 정답', ok: (p) => p.quizzesCorrect >= 25 },
    { id: '국어 달인', desc: '국어 10문제 정답', ok: (p) => (p.bySubject['국어'] || 0) >= 10 },
    { id: '사회 박사', desc: '사회 10문제 정답', ok: (p) => (p.bySubject['사회'] || 0) >= 10 },
    { id: '영어 고수', desc: '영어 10문제 정답', ok: (p) => (p.bySubject['영어'] || 0) >= 10 },
    { id: '수학 천재', desc: '수학 5문제 정답', ok: (p) => (p.bySubject['수학'] || 0) >= 5 },
    { id: '구조 천사', desc: '누적 친구 구출 5회', ok: (p) => p.rescues >= 5 },
    { id: '치유의 손길', desc: '누적 팀 회복 15,000', ok: (p) => p.healing >= 15000 },
    { id: '용 사냥꾼', desc: '보스 3단계 이상 클리어', ok: (p) => p.maxBossCleared >= 3 },
    { id: '쇼다운 왕', desc: '별빛 쇼다운 우승 1회', ok: (p) => p.showdownWins >= 1 },
    { id: '별빛 전설', desc: '별빛 레벨 10 달성', ok: (p, lv) => lv >= 10 }
  ];

  let ws = null;
  let myId = null;
  let joined = false;
  let selectedCharId = 'spark';
  let soundOn = false;
  let emotesOn = true; // 선생님이 감정 표현을 켜 두었는지
  let emoteSent = -1e9;
  const EMOTE_GAP = 4000; // 서버의 EMOTE.gap과 같다
  let bgmOn = false; // 내장스피커 교실 기본값: BGM OFF + 효과음 OFF (이어폰 착용 학생만 ON)
  let joinErrorMsg = '';
  Audio.setRoleProfile('student');
  let latestSnap = null;
  let quizEnabled = true;
  let currentGameMode = 'boss_raid';
  let myPlacement = 0;
  let watchOnly = false; // 쇼다운이 한창일 때 처음 들어와 구경만 하는 중

  const keys = {};
  const input = {
    mx: 0, my: 0,
    mouseX: window.innerWidth / 2, mouseY: window.innerHeight / 2,
    aimAngle: 0, aimDist: 280,
    fire: false, superReq: false, superAt: false, // superAt: 직접 겨눈 자리에 쓴다
    touchX: 0, touchY: 0, usingTouch: false,
    byTouch: false, // 손가락 단추로 하는 중이다 (겨눌 커서가 없으므로 아래 방향을 쓴다)
    touchAngle: 0, touchDist: 280, // 단추를 끌어 겨눈 방향. 끌지 않으면 움직이던 방향
    shot: 0, // 손을 떼어 쏘는 한 발 (1: 자동 조준, 2: 직접 겨눔)
    cursorAt: 0, movedAt: 0, fromX: 0, fromY: 0, // 커서를 마지막으로 겨누듯 움직인 때와, 움직이기 시작한 때와 자리
    manualUntil: 0, // 직접 쏜 뒤 이때까지는 겨눈 쪽을 그대로 본다
    target: null, // 자동 조준이 겨누는 대상
    hand: true, aimAt: null // 커서나 손가락을 따라가는 중인지, 아니면 자동으로 겨누는 자리
  };
  // 방향키 공격. at: 누르기 시작한 때(0이면 안 누름), turnAt: 한 키만 뗀 때, until: 뗀 뒤에도 그쪽을 보는 때까지, tap: 짧게 눌렀다 뗌
  const arrow = { angle: 0, at: 0, turnAt: 0, until: 0, sent: false, tap: false };
  let press = null; // 지금 누르고 있는 공격·궁극기 { id, sup, manual, back, x, y, t }
  let autoAim = true;
  try { autoAim = localStorage.getItem(AUTO_AIM_KEY) !== '0'; } catch (e) { /* 저장소를 못 쓰면 켠 채로 시작한다 */ }

  let activePQ = null;
  let pqTimer = 0;
  let activeGQ = null;
  let gqAnswered = false;
  let gqEndAt = 0; // 학급 퀴즈가 끝나는 시각. 0이면 세지 않는다
  let myVote = null;
  let bossIntroTimeLeft = 0;
  let bossIntroDur = 4.5;

  const el = {
    lobby: document.getElementById('student-lobby'),
    hud: document.getElementById('student-hud'),
    modeLabel: document.getElementById('stu-mode-label'),
    connBadge: document.getElementById('conn-badge'),
    nameInput: document.getElementById('stu-name'),
    btnJoin: document.getElementById('btn-join-room'),
    btnJoinText: document.getElementById('btn-join-text'),
    connText: document.getElementById('conn-text'),
    hero: document.getElementById('stu-hero'),
    rosterCount: document.getElementById('stu-roster-count'),
    rosterPills: document.getElementById('stu-roster-pills'),
    teams: document.getElementById('stu-teams'),
    teamNum: { blue: document.getElementById('stu-blue-num'), red: document.getElementById('stu-red-num') },
    teamList: { blue: document.getElementById('stu-blue-list'), red: document.getElementById('stu-red-list') },
    teamBtn: document.getElementById('stu-team-btn'),
    teamNote: document.getElementById('stu-team-note'),
    charGrid: document.getElementById('stu-char-grid'),
    charDetail: document.getElementById('stu-char-detail'),
    pasMini: document.getElementById('stu-pas-mini'),
    btnFullLobby: document.getElementById('btn-full-student'),
    btnFullHud: document.getElementById('btn-stu-full'),
    btnBgmLobby: document.getElementById('btn-bgm-student'),
    btnBgmHud: document.getElementById('btn-stu-bgm'),
    btnSoundLobby: document.getElementById('btn-sound-student'),
    btnSoundHud: document.getElementById('btn-stu-sound'),
    btnAim: document.getElementById('btn-stu-aim'),
    aimState: document.getElementById('stu-aim-state'),
    bossImg: document.getElementById('stu-boss-img'),

    bossBoard: document.getElementById('stu-boss-board'),
    royaleBoard: document.getElementById('stu-royale-board'),
    royaleAlive: document.getElementById('stu-royale-alive'),
    royaleStars: document.getElementById('stu-royale-stars'),
    royaleKills: document.getElementById('stu-royale-kills'),
    royaleGas: document.getElementById('stu-royale-gas'),
    royaleGasIt: document.getElementById('stu-royale-gas-it'),
    teamBoard: document.getElementById('stu-team-board'),
    teamB: document.getElementById('stu-team-b'),
    teamR: document.getElementById('stu-team-r'),
    teamTimer: document.getElementById('stu-team-timer'),
    teamGoal: document.getElementById('stu-team-goal'),
    rankRight: document.getElementById('stu-rank-right'),
    playerDock: document.getElementById('stu-player-dock'),
    guessBox: document.getElementById('stu-guess'),
    guessTitle: document.getElementById('stu-guess-title'),
    guessSec: document.getElementById('stu-guess-sec'),
    guessList: document.getElementById('stu-guess-list'),
    spectateBar: document.getElementById('stu-spectate-bar'),
    spectateText: document.getElementById('stu-spectate-text'),
    btnSpectateNext: document.getElementById('btn-spectate-next'),
    btnCheer: document.getElementById('btn-cheer-quiz'),
    cheerText: document.getElementById('stu-cheer-text'),
    classFever: document.getElementById('stu-class-fever'),
    cfFill: document.getElementById('stu-cf-fill'),
    cfText: document.getElementById('stu-cf-text'),
    btnPassport: document.getElementById('btn-passport'),
    psLvBadge: document.getElementById('ps-lv-badge'),
    titleBadge: document.getElementById('stu-title-badge'),
    passportModal: document.getElementById('passport-modal'),
    btnClosePassport: document.getElementById('btn-close-passport'),
    psSummary: document.getElementById('ps-summary'),
    psSubjects: document.getElementById('ps-subjects'),
    psTitles: document.getElementById('ps-titles'),
    psMastery: document.getElementById('ps-mastery'),
    resWrong: document.getElementById('stu-res-wrong'),
    resWrongCnt: document.getElementById('stu-res-wrong-cnt'),
    resWrongList: document.getElementById('stu-res-wrong-list'),
    stageBadge: document.getElementById('stu-stage-badge'),
    bossTitle: document.getElementById('stu-boss-title'),
    bossPhase: document.getElementById('stu-boss-phase'),
    timer: document.getElementById('stu-timer'),
    alive: document.getElementById('stu-alive'),
    bossHpFill: document.getElementById('stu-boss-hp-fill'),
    bossHpText: document.getElementById('stu-boss-hp-text'),
    banner: document.getElementById('stu-banner'),
    connBanner: document.getElementById('stu-conn-banner'),

    hudEmoji: document.getElementById('stu-hud-emoji'),
    buffBar: document.getElementById('stu-buff-bar'),
    hpFill: document.getElementById('stu-hp-fill'),
    hpText: document.getElementById('stu-hp-text'),
    ammo: [
      document.getElementById('stu-ammo-0'),
      document.getElementById('stu-ammo-1'),
      document.getElementById('stu-ammo-2'),
      document.getElementById('stu-ammo-3')
    ],
    btnCards: document.getElementById('btn-cards'),
    resCards: document.getElementById('stu-res-cards'),
    resPick: document.getElementById('stu-res-pick'),
    resNote: document.getElementById('stu-res-note'),
    btnSuper: document.getElementById('btn-stu-super'),
    superPct: document.getElementById('stu-super-pct'),
    btnQuiz: document.getElementById('btn-stu-quiz'),
    quizCd: document.getElementById('stu-quiz-cd'),

    touchJoy: document.getElementById('touch-joystick-zone'),
    joyKnob: document.getElementById('joystick-knob'),
    touchActions: document.getElementById('touch-actions'),
    btnEmote: document.getElementById('btn-stu-emote'),
    emotePick: document.getElementById('stu-emotes'),
    btnTouchFire: document.getElementById('btn-touch-fire'),
    btnTouchSuper: document.getElementById('btn-touch-super'),

    pqModal: document.getElementById('personal-quiz-modal'),
    pqSubject: document.getElementById('pq-subject'),
    pqReward: document.getElementById('pq-reward'),
    pqChance: document.getElementById('pq-chance'),
    quizName: document.getElementById('stu-quiz-name'),
    quizTip: document.getElementById('stu-quiz-tip'),
    pqTimerFill: document.getElementById('pq-timer-fill'),
    pqQuestion: document.getElementById('pq-question'),
    pqChoices: document.getElementById('pq-choices'),
    pqFeedback: document.getElementById('pq-feedback'),

    gqModal: document.getElementById('global-quiz-modal'),
    gqSubject: document.getElementById('gq-subject'),
    gqTitleTag: document.getElementById('gq-title-tag'),
    gqProgressText: document.getElementById('gq-progress-text'),
    gqTimerText: document.getElementById('gq-timer-text'),
    gqProgressFill: document.getElementById('gq-progress-fill'),
    gqQuestion: document.getElementById('gq-question'),
    gqChoices: document.getElementById('gq-choices'),
    gqFeedback: document.getElementById('gq-feedback'),

    koBannerOverlay: document.getElementById('ko-banner-overlay'),

    voteModal: document.getElementById('vote-modal'),
    voteSub: document.getElementById('vote-sub'),
    vcPower: document.getElementById('vc-power'),
    vcVitality: document.getElementById('vc-vitality'),
    vcTime: document.getElementById('vc-time_super'),

    pauseModal: document.getElementById('stu-pause-modal'),
    pauseTitle: document.getElementById('stu-pause-title'),
    pauseSub: document.getElementById('stu-pause-sub'),
    btnKickedBack: document.getElementById('btn-stu-kicked-back'),
    btnPractice: document.getElementById('btn-practice'),
    resModal: document.getElementById('stu-result-modal'),
    resIcon: document.getElementById('stu-res-icon'),
    resStage: document.getElementById('stu-res-stage'),
    resHero: document.getElementById('stu-res-hero'),
    resName: document.getElementById('stu-res-name'),
    resMine: document.getElementById('stu-res-mine'),
    resShard: document.getElementById('stu-res-shard'),
    resTitle: document.getElementById('stu-res-title'),
    resSub: document.getElementById('stu-res-sub'),
    resPill: document.getElementById('stu-res-pill'),
    resBadges: document.getElementById('stu-res-badges'),

    bossIntroModal: document.getElementById('boss-intro-modal'),
    bossIntroCard: document.getElementById('boss-intro-card')
  };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function send(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  }

  // 세션 복구 (크롬북 와이파이 끊김·화면 절전 후 자동 재입장 지원!)
  function saveStudentSession(isJoined) {
    try {
      sessionStorage.setItem(STU_SESSION_KEY, JSON.stringify({
        name: el.nameInput.value.trim() || '학생',
        charId: selectedCharId,
        picks,
        key: myKey,
        joined: !!isJoined
      }));
    } catch (e) { /* ignore */ }
  }

  function loadStudentSession() {
    try {
      const raw = sessionStorage.getItem(STU_SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return null;
  }

  const Passives = window.Starlight.Passives;
  const picks = {}; // 캐릭터마다 고른 패시브 {캐릭터: 0 | 1}. 캐릭터를 바꿨다가 돌아와도 남아 있다
  const pickOf = (id) => Passives.clean(picks[id]);

  const savedSess = loadStudentSession();
  // 이 화면의 열쇠. 새로 고침하거나 와이파이가 끊겼다 돌아와도 서버가 같은 학생으로 알아보고 하던 경기를 이어 준다
  const myKey = (savedSess && savedSess.key) || Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10)).join('');
  if (savedSess && savedSess.picks) Object.assign(picks, savedSess.picks);
  if (savedSess && savedSess.name) {
    el.nameInput.value = savedSess.name;
    if (savedSess.charId && CHARACTERS.some((c) => c.id === savedSess.charId)) selectedCharId = savedSess.charId;
  } else {
    el.nameInput.value = '';
  }

  // ===== 대기실 (돌 무대) =====
  const icon = (id) => `<svg class="sl-ico" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const STAT_ROWS = [['heart', '체력', 'hp'], ['power', '공격', 'power'], ['speed', '속도', 'speed'], ['support', '도움', 'support']];
  let connected = false;
  let sentName = ''; // 마지막으로 서버에 보낸 이름. 이름표를 고치면 단추가 '이름 바꾸기'가 된다

  // ===== 크롬북 로컬 '별빛 여권' (능력치 변화 없는 영구 치장·학습 기록) =====
  function defaultPassport() {
    return {
      xp: 0, matches: 0, wins: 0, quizzesCorrect: 0, bySubject: {},
      rescues: 0, kills: 0, healing: 0, maxBossCleared: 0, showdownWins: 0,
      charPlays: {}, equippedTitle: '새싹 별빛', unlockedTitles: ['새싹 별빛']
    };
  }
  function loadPassport() {
    try {
      const raw = localStorage.getItem(PASSPORT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object') return { ...defaultPassport(), ...d, bySubject: d.bySubject || {}, charPlays: d.charPlays || {}, unlockedTitles: Array.isArray(d.unlockedTitles) ? d.unlockedTitles : ['새싹 별빛'] };
      }
    } catch (e) { /* ignore */ }
    return defaultPassport();
  }
  const passport = loadPassport();
  function savePassport() {
    try { localStorage.setItem(PASSPORT_KEY, JSON.stringify(passport)); } catch (e) { /* ignore */ }
  }
  function passportLevel(xp) {
    return Math.min(99, Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1);
  }
  function xpForLevel(lv) {
    return (lv - 1) * (lv - 1) * 40;
  }
  function syncPassportBadges() {
    const lv = passportLevel(passport.xp);
    if (el.psLvBadge) el.psLvBadge.textContent = `Lv.${lv}`;
    if (el.titleBadge) {
      el.titleBadge.textContent = passport.equippedTitle ? `✦ ${passport.equippedTitle}` : '';
      el.titleBadge.classList.toggle('hidden', !passport.equippedTitle);
    }
  }
  function applyPassportMatch(ms) {
    if (!ms) return [];
    const gainXp = 25 + (ms.won ? 25 : 0) + (ms.quizzesCorrect || 0) * 12 + ((ms.rescues || 0) + (ms.kills || 0)) * 8;
    passport.xp += gainXp;
    passport.matches += 1;
    if (ms.won) passport.wins += 1;
    passport.quizzesCorrect += ms.quizzesCorrect || 0;
    passport.rescues += ms.rescues || 0;
    passport.kills += ms.kills || 0;
    passport.healing += ms.healing || 0;
    if (ms.clearedStages > passport.maxBossCleared) passport.maxBossCleared = ms.clearedStages;
    if (ms.gameMode === 'battle_royale' && ms.won) passport.showdownWins += 1;
    if (ms.charId) passport.charPlays[ms.charId] = (passport.charPlays[ms.charId] || 0) + 1;
    if (ms.bySubject) {
      for (const [k, v] of Object.entries(ms.bySubject)) {
        passport.bySubject[k] = (passport.bySubject[k] || 0) + (Number(v) || 0);
      }
    }
    const lv = passportLevel(passport.xp);
    const newly = [];
    for (const t of PASSPORT_TITLES) {
      if (!passport.unlockedTitles.includes(t.id) && t.ok(passport, lv)) {
        passport.unlockedTitles.push(t.id);
        newly.push(t.id);
      }
    }
    savePassport();
    syncPassportBadges();
    return newly;
  }
  function renderPassportModal() {
    const lv = passportLevel(passport.xp);
    const curMin = xpForLevel(lv);
    const nextMin = xpForLevel(lv + 1);
    const pct = Math.min(100, Math.round(((passport.xp - curMin) / Math.max(1, nextMin - curMin)) * 100));
    el.psSummary.innerHTML = `
      <div class="ps-lv-box">Lv.${lv}</div>
      <div>
        <div class="ps-xp-row"><span>경험치 ${passport.xp.toLocaleString()} XP</span><span>다음 레벨까지 ${Math.max(0, nextMin - passport.xp)} XP</span></div>
        <div class="ps-xp-track"><div class="ps-xp-fill" style="width:${pct}%"></div></div>
        <div class="ps-stats-line">총 ${passport.matches}판 · 승리 ${passport.wins}회 · 퀴즈 ${passport.quizzesCorrect}정답 · 구출 ${passport.rescues} · 처치 ${passport.kills}</div>
      </div>`;
    el.psSubjects.innerHTML = ['국어', '사회', '영어', '수학'].map((s) => `<div class="ps-subj-box"><small>${s}</small><b>${passport.bySubject[s] || 0}문제</b></div>`).join('');
    el.psTitles.innerHTML = PASSPORT_TITLES.map((t) => {
      const ok = passport.unlockedTitles.includes(t.id) || t.ok(passport, lv);
      const eq = ok && passport.equippedTitle === t.id;
      return `<button type="button" class="ps-title-btn${ok ? '' : ' locked'}${eq ? ' equipped' : ''}" data-title="${esc(t.id)}" ${ok ? '' : 'disabled'}><b>${ok ? '✦ ' : '🔒 '}${esc(t.id)}</b><small>${eq ? '장착 중 (누르면 해제)' : esc(t.desc)}</small></button>`;
    }).join('');
    const played = CHARACTERS.map((c) => ({ c, n: passport.charPlays[c.id] || 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    const tierOf = (n) => (n >= 25 ? ['t-star', '별빛'] : n >= 15 ? ['t-gold', '골드'] : n >= 8 ? ['t-silver', '실버'] : n >= 3 ? ['t-bronze', '브론즈'] : ['', '입문']);
    el.psMastery.innerHTML = played.length
      ? played.map(({ c, n }) => {
          const [cls, lb] = tierOf(n);
          return `<span class="ps-m-chip"><img src="assets/sprites/char_${c.id}.png" alt="" />${c.name} ${n}판 <em class="ps-m-tier ${cls}">${lb}</em></span>`;
        }).join('')
      : '<span class="ps-m-chip">경기를 마치면 캐릭터 숙련도가 쌓여요!</span>';
  }
  syncPassportBadges();

  function sendJoin() {
    sentName = el.nameInput.value.trim() || '학생';
    send({ type: 'join_student', name: sentName, charId: selectedCharId, pick: pickOf(selectedCharId), key: myKey, title: passport.equippedTitle || '' });
  }

  // 무대 위 캐릭터에게 짧은 동작을 시킨다: 'swap'(새로 등장) | 'ready'(입장하며 폴짝)
  function heroMove(kind) {
    el.hero.classList.remove('swap', 'ready');
    void el.hero.offsetWidth;
    el.hero.classList.add(kind);
  }

  const SEAT_NAME = { blue: '파랑', red: '빨강' };
  let mySeat = ''; // 팀전 대기실에서 내가 앉은 팀 (팀전이 아니면 빈칸)

  function updateJoinUi() {
    Practice.guide.setJoined(joined);
    const curName = el.nameInput.value.trim();
    const renaming = joined && (curName || '학생') !== sentName;
    el.btnJoin.classList.toggle('wait', !connected);
    el.btnJoin.classList.toggle('joined', connected && joined && !renaming);
    el.btnJoinText.textContent = !connected ? '연결 중...' : (!joined ? '입장하기' : (renaming ? '이름 바꾸기' : '준비 완료!'));
    el.connBadge.classList.toggle('on', connected && !joinErrorMsg);
    el.connBadge.classList.toggle('off', !connected || !!joinErrorMsg);
    el.connText.textContent = !connected
      ? '교실에 연결하는 중...'
      : (joinErrorMsg || (joined ? (mySeat ? `나는 ${SEAT_NAME[mySeat]} 팀! 선생님이 시작하면 출발해요` : '선생님이 시작하면 바로 출발해요!') : '번호와 이름을 쓰고 입장해요'));
  }

  function renderChars() {
    el.charGrid.innerHTML = '';
    CHARACTERS.forEach((c) => {
      const btn = document.createElement('button');
      const on = c.id === selectedCharId;
      btn.className = 'sl-slot' + (on ? ' selected' : '');
      btn.setAttribute('aria-pressed', String(on));
      btn.style.setProperty('--a', c.accent);
      btn.style.setProperty('--c', c.color);
      btn.innerHTML = `<span class="arch"></span><img src="assets/sprites/char_${c.id}.png" alt="" /><span class="nm sl-ink">${c.name}</span>`;
      btn.addEventListener('click', () => {
        Audio.unlock(); Audio.playClick();
        selectedCharId = c.id;
        el.charGrid.querySelectorAll('.sl-slot').forEach((b) => {
          b.classList.toggle('selected', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        renderCharDetail();
        heroMove('swap');
        if (joined) {
          sendJoin();
          saveStudentSession(true);
        }
      });
      el.charGrid.appendChild(btn);
    });
  }

  function renderCharDetail() {
    const c = getCharacterById(selectedCharId);
    el.lobby.style.setProperty('--hero', c.color);
    el.hero.querySelector('img').src = `assets/sprites/char_${c.id}.png`;
    const gems = (n) => [1, 2, 3, 4, 5].map((i) => `<i class="sl-gem${i <= n ? ' on' : ''}"></i>`).join('');
    el.charDetail.innerHTML = `
      <div class="sl-c-name sl-ink">${c.name}</div>
      <div class="sl-c-role">${c.role}</div>
      ${STAT_ROWS.map(([ic, label, key]) => `<div class="sl-stat" aria-label="${label} 5칸 중 ${c.stats[key]}칸">${icon(ic)}<span>${label}</span>${gems(c.stats[key])}</div>`).join('')}
      <div class="sl-skill">${icon('shot')}<div><small>공격</small>${c.attackName}</div></div>
      <div class="sl-skill">${icon('super')}<div><small>궁극기</small>${c.superName}</div></div>
      <div class="sl-pas" role="group" aria-label="패시브 고르기"><h3>패시브 고르기</h3><div class="sl-pas-row"></div><p></p></div>
    `;
    renderPassives();
  }

  // 패시브 두 가지 중 하나. 넓은 화면은 돌판에, 휴대폰은 이름표 위에 보인다
  function renderPassives() {
    const list = Passives.LIST[selectedCharId] || [];
    const now = pickOf(selectedCharId);
    const both = !!CardScene.state.lv.second; // 두 번째 패시브 카드: 둘 다 켜져 있다
    const row = el.charDetail.querySelector('.sl-pas-row');
    [row, el.pasMini].forEach((box) => {
      box.innerHTML = list.map((ps, i) => `<button class="sl-pas-btn${i === now || both ? ' on' : ''}" aria-pressed="${i === now}" title="${ps.text}">${icon(ps.icon)}<b>${ps.name}</b></button>`).join('');
      box.querySelectorAll('button').forEach((btn, i) => btn.addEventListener('click', () => {
        if (i === pickOf(selectedCharId)) return;
        Audio.unlock(); Audio.playClick();
        picks[selectedCharId] = i;
        renderPassives();
        if (joined) {
          sendJoin();
          saveStudentSession(true);
        }
      }));
    });
    el.charDetail.querySelector('.sl-pas p').textContent = both ? '두 번째 패시브 카드로 둘 다 켜져 있어요' : (list[now] ? list[now].text : '');
  }

  const isTeamGame = (mode) => mode === 'team_star' || mode === 'team_kill' || mode === 'team_zone';
  const bgmFor = (mode) => (mode === 'boss_raid' ? 'battle' : 'royale');

  // 모드에 맞는 위쪽 점수판과 양옆 순위판만 보인다. kind: 'raid' | 'br' | 'team'
  function showBoards(kind) {
    el.bossBoard.classList.toggle('hidden', kind !== 'raid');
    el.royaleBoard.classList.toggle('hidden', kind !== 'br');
    el.teamBoard.classList.toggle('hidden', kind !== 'team');
    el.rankRight.classList.toggle('hidden', kind === 'br');
    el.hud.style.setProperty('--mm', `${renderer.minimapBottom()}px`);
  }

  // 내 순위: 기록마다 내가 몇 위인지 한 줄씩. 전체 순위는 교사 화면에 있다. idx는 0 딜, 1 힐, 2 구조(팀전은 처치)
  function myRankCard(title, rows, only) {
    const people = new Map((latestSnap.pl || []).map((p) => [p.id, p]));
    const mine = lastRanks[myId] || [0, 0, 0];
    const line = ([ic, text, unit = ''], idx) => {
      const val = mine[idx];
      const above = Object.entries(lastRanks).filter(([id, v]) => v[idx] > val && people.has(id) && (!only || only(people.get(id)))).length;
      return `<div class="rank-row">${icon(ic)}<span class="rank-name">${text}</span><span class="rank-val">${val > 0 ? val.toLocaleString() + unit : '-'}</span><b class="rank-pos${val > 0 && above < 3 ? ` m${above + 1}` : ''}">${val > 0 ? `${above + 1}위` : '-'}</b></div>`;
    };
    return `<div class="rank-card"><div class="rank-title">${title}</div>${rows.map(line).join('')}</div>`;
  }

  // 팀전 공헌도: 두 팀의 합계(파랑 : 빨강)와 우리 팀에서 내 순위
  function teamBoardHtml() {
    const pl = latestSnap.pl || [];
    const me = pl.find((p) => p.id === myId);
    const myTm = me ? me.tm : 1;
    const sum = { 1: [0, 0, 0], 2: [0, 0, 0] };
    for (const p of pl) {
      const v = lastRanks[p.id];
      if (v && sum[p.tm]) v.forEach((n, i) => { sum[p.tm][i] += n; });
    }
    const line = (ic, i) => {
      const b = sum[1][i], r = sum[2][i];
      const share = b + r > 0 ? Math.round((b / (b + r)) * 100) : 50;
      return `<div class="tc-line"><span class="b">${b.toLocaleString()}</span>${icon(ic)}<span class="r">${r.toLocaleString()}</span><div class="tc-bar"><i style="width:${share}%"></i></div></div>`;
    };
    return `<div class="rank-card tc-sum">${line('power', 0)}${line('support', 1)}${line('ko', 2)}</div>`
      + myRankCard('우리 팀에서 나는', [['power', '딜'], ['support', '힐'], ['ko', '처치', '번']], (p) => p.tm === myTm);
  }

  // 달라진 글자와 그림만 바꾼다. 통째로 다시 만들면 얼굴 그림이 깜빡일 수 있다
  function patchHtml(node, html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    const sync = (cur, next) => {
      if (cur.childNodes.length !== next.childNodes.length || [...cur.childNodes].some((c, i) => c.nodeName !== next.childNodes[i].nodeName)) {
        cur.replaceChildren(...next.childNodes);
        return;
      }
      cur.childNodes.forEach((c, i) => {
        const n = next.childNodes[i];
        if (c.nodeType === 3) { if (c.data !== n.data) c.data = n.data; return; }
        for (const a of n.attributes) if (c.getAttribute(a.name) !== a.value) c.setAttribute(a.name, a.value);
        sync(c, n);
      });
    };
    sync(node, t.content);
  }

  let lastRanks = {};
  function renderRanks() {
    patchHtml(el.rankRight, latestSnap.gm === 'team' ? teamBoardHtml()
      : myRankCard('내 순위', [['power', '딜'], ['support', '힐'], ['hand', '구조', '번']]));
  }

  // ===== 강화 카드 =====
  // 결과 화면이나 대기실에 있을 때만 카드를 펼친다
  const cardsWelcome = () => joined && !sceneJob && (el.lobby.classList.contains('active') || !el.resModal.classList.contains('hidden'));
  CardScene.init({
    send,
    sound(kind) {
      Audio.unlock();
      if (!soundOn) return;
      if (kind === 'click') Audio.playClick();
      else if (kind === 'deal') Audio.playPickup('heal_berry');
      else if (kind === 'legend') Audio.playBuffPickup('star_blitz');
      else Audio.playPowerStar(3);
    },
    onChange(st) {
      const owned = Object.values(st.lv).reduce((a, b) => a + b, 0);
      const waiting = !!st.offer;
      el.btnCards.classList.toggle('hidden', !owned && !waiting);
      el.btnCards.classList.toggle('call', waiting);
      renderPassives(); // 두 번째 패시브 카드를 받으면 둘 다 켜진 모습으로
      el.btnCards.querySelector('b').textContent = waiting ? '!' : String(owned);
      el.btnCards.setAttribute('aria-label', waiting ? '강화 카드 고르기' : `내 강화 카드 ${owned}장`);
      el.resCards.innerHTML = CardScene.strip();
      const shard = CardScene.shardHtml();
      if (el.resShard.dataset.html !== shard) { el.resShard.dataset.html = shard; el.resShard.innerHTML = shard; } // 카드를 고를 때 다시 튀어 오르지 않게
      el.resShard.classList.toggle('card', !!(st.gain && st.gain.card));
      el.resPick.classList.toggle('hidden', !waiting);
      el.resNote.classList.toggle('hidden', waiting);
    }
  });
  el.btnCards.addEventListener('click', () => { Audio.unlock(); Audio.playClick(); CardScene.open(); });
  el.resCards.addEventListener('click', () => { Audio.playClick(); CardScene.open('view'); });
  el.resPick.addEventListener('click', () => { Audio.playClick(); CardScene.open('pick'); });

  // ===== 별 장면 전환: 화면이 별로 덮인 순간에 apply()로 장면을 바꾼다 =====
  let sceneJob = null;
  function changeScene(apply) {
    if (sceneJob) { sceneJob.apply = apply; sceneJob.after = []; return; }
    const job = sceneJob = { apply, after: [] };
    window.Starlight.SceneWipe.run(() => {
      sceneJob = null;
      job.apply();
      job.after.forEach((fn) => fn());
    });
  }
  const MatchScene = window.Starlight.MatchScene; // 경기 시작 소개와 끝 장면
  // 전환 중이면 장면이 바뀐 뒤에, 아니면 바로 실행한다
  function whenSceneReady(fn) {
    if (sceneJob) sceneJob.after.push(fn);
    else fn();
  }

  function enterGameUI() {
    if (practice) { stopPractice(); changeScene(setupGameUI); return; }
    if (sceneJob && sceneJob.apply === setupGameUI) return;
    const fromOther = el.lobby.classList.contains('active') || !el.resModal.classList.contains('hidden');
    if (fromOther || sceneJob) changeScene(setupGameUI);
    else setupGameUI();
  }

  function setupGameUI() {
    CardScene.close();
    MatchScene.close();
    if (el.passportModal) el.passportModal.classList.add('hidden');
    el.lobby.classList.add('hidden');
    el.lobby.classList.remove('active');
    el.resModal.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.spectateBar.classList.add('hidden');
    el.guessBox.classList.add('hidden');
    guessSent = 0;
    el.playerDock.classList.remove('hidden');
    myPlacement = 0;
    watchOnly = false;
    renderer.spectateTargetId = null;
    showBoards(currentGameMode === 'battle_royale' ? 'br' : (isTeamGame(currentGameMode) ? 'team' : 'raid'));
    const safeChar = getCharacterById(selectedCharId);
    selectedCharId = safeChar.id;
    el.hudEmoji.textContent = '';
    const heroImg = document.createElement('img');
    heroImg.src = window.Starlight.Sprites.getCharPath(selectedCharId);
    heroImg.alt = 'hero';
    el.hudEmoji.appendChild(heroImg);
    el.btnQuiz.classList.toggle('hidden', !quizEnabled);
    renderer.quizOn = quizEnabled;
    Audio.startBgm(bgmFor(currentGameMode));
    if (window.Starlight.Sprites && window.Starlight.Sprites.preloadBattle) {
      const rosterChars = latestSnap && latestSnap.pl ? [...new Set(latestSnap.pl.map((p) => p.ch))] : [selectedCharId];
      window.Starlight.Sprites.preloadBattle(rosterChars, (latestSnap && latestSnap.stg) || 1);
    }

    // 터치스크린 크롬북 오인식 방지: 실제 모바일/태블릿(pointer: coarse & hover: none)일 때만 처음부터 터치 UI 표시
    // 크롬북에서는 기본 키보드 HUD(Space 궁극기 유지)로 시작하고, 화면을 직접 터치하면 자동 전환된다!
    const isCoarseOnly = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    setTouchMode(isCoarseOnly);
  }

  function setTouchMode(on) {
    const next = !!on;
    input.usingTouch = next;
    input.byTouch = next;
    el.hud.classList.toggle('touch', next);
    Practice.guide.setTouch(next);
    const showControls = next && el.spectateBar.classList.contains('hidden');
    el.touchJoy.classList.toggle('hidden', !showControls);
    el.touchActions.classList.toggle('hidden', !showControls);
  }

  function clearHeldInputs() {
    for (const k of Object.keys(keys)) keys[k] = false;
    press = null;
    arrow.at = arrow.turnAt = arrow.until = 0;
    arrow.tap = false;
    wantShot = null;
    input.fire = false;
    input.shot = 0;
    input.superReq = false;
    input.superAt = false;
    input.touchX = 0;
    input.touchY = 0;
    if (el.joyKnob) el.joyKnob.style.transform = 'translate(-50%, -50%)';
    sendInput();
  }

  let bossIntroNo = 0;
  function hideBossIntro() {
    bossIntroNo++;
    bossIntroTimeLeft = 0;
    el.bossIntroModal.classList.add('hidden');
  }

  function enterLobbyUI() {
    if (el.lobby.classList.contains('active') && !sceneJob) setupLobbyUI();
    else changeScene(setupLobbyUI);
  }

  // ===== 조작 연습장: 이 기기 안에서만 도는 경기 (js/practice.js) =====
  let practice = null;    // 연습하는 중이면 { input, rename, stop, map }
  let matchMap = null;    // 연습하는 동안 서버가 알려 준 경기 지도
  let aimBefore = true;   // 연습하기 전의 자동 조준. 연습하며 끈 채로 경기에 들어가지 않게 되돌린다
  async function openPractice() {
    if (practice || sceneJob || el.btnPractice.disabled) return;
    const label = el.btnPractice.querySelector('span');
    el.btnPractice.disabled = true;
    label.textContent = '준비하는 중...';
    try {
      const Sim = await Practice.load();
      // 받는 사이에 경기가 시작됐으면 그만둔다
      if (el.lobby.classList.contains('active') && !sceneJob && !CardScene.isOpen) changeScene(() => setupPractice(Sim));
      label.textContent = '조작 연습하기';
    } catch (e) {
      console.error(e);
      label.textContent = '다시 눌러 주세요';
    }
    el.btnPractice.disabled = false;
  }
  function setupPractice(Sim) {
    if (!myId) myId = 'me';
    matchMap = renderer.mapInfo;
    aimBefore = autoAim;
    practice = Practice.start({
      Sim, id: myId, name: el.nameInput.value.trim(), charId: selectedCharId, pick: pickOf(selectedCharId),
      onSnap: takeSnap, onFail: enterLobbyUI
    });
    freshArena(practice.map);
    setupGameUI();
    el.hud.classList.add('practice');
    Practice.guide.open({ quiz: quizEnabled, touch: input.usingTouch, sound: () => { if (soundOn) Audio.playQuizCorrect(); } });
    Practice.guide.setJoined(joined);
  }
  function stopPractice() {
    practice.stop();
    practice = null;
    Practice.guide.close();
    el.hud.classList.remove('practice');
    freshArena(matchMap);
    setAutoAim(aimBefore);
  }
  // 지도를 바꾸고, 앞 경기장에 남은 것을 모두 치운다
  function freshArena(map) {
    latestSnap = null;
    clearHeldInputs();
    shots = [];
    gunReadyAt = 0;
    AutoAim.reset();
    renderer.myPlayerId = myId;
    renderer.setMapInfo(map);
    renderer.resetMatch();
    renderer.pred = null;
    renderer.interpPlayers.clear();
    renderer.fallen = [];
  }

  function setupLobbyUI() {
    if (practice) stopPractice();
    el.hud.classList.add('hidden');
    el.pqModal.classList.add('hidden');
    el.gqModal.classList.add('hidden');
    el.voteModal.classList.add('hidden');
    el.pauseModal.classList.add('hidden');
    el.resModal.classList.add('hidden');
    syncStuKoBanner(false);
    hideBossIntro();
    Audio.stopBgm();
    el.lobby.classList.remove('hidden');
    el.lobby.classList.add('active');
    el.spectateBar.classList.add('hidden');
    el.playerDock.classList.remove('hidden');
    CardScene.autoOpen(900, cardsWelcome); // 결과 화면에서 고르지 못했으면 여기서 고른다
  }

  // ===== WebSocket 연결 =====
  let replaced = false; // 같은 학생이 다른 창에서 이어 하고 있거나 강퇴됐으면 자동 재연결하지 않는다
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const sock = new WebSocket(`${proto}//${location.host}${window.Starlight.NetUnpack.query}`);
    ws = sock;

    ws.addEventListener('open', () => {
      if (ws !== sock) return;
      connected = true;
      joinErrorMsg = '';
      if (el.connBanner) el.connBanner.classList.add('hidden');
      const sess = loadStudentSession();
      if (sess && sess.joined) {
        const curName = el.nameInput.value.trim() || sess.name || '학생';
        sentName = curName;
        const ch = selectedCharId || sess.charId || 'spark';
        send({ type: 'join_student', name: curName, charId: ch, pick: pickOf(ch), key: myKey });
      }
      updateJoinUi();
    });

    ws.addEventListener('close', () => {
      if (ws !== sock) return;
      connected = false;
      joined = false;
      updateJoinUi();
      if (el.connBanner && !el.hud.classList.contains('hidden') && !replaced) {
        el.connBanner.classList.remove('hidden');
      }
      if (!replaced) setTimeout(connect, 1500);
    });

    window.Starlight.NetUnpack.attach(sock, (text) => {
      let msg;
      try { msg = JSON.parse(text); } catch (e) { return; }
      if (ws === sock) handleServerMsg(msg);
    });
  }

  // 경기 장면 하나를 화면에 옮긴다 (서버가 보낸 것이거나, 연습장이 만든 것)
  function takeSnap(msg) {
    renderer.hydrateSnap(msg);
    latestSnap = msg;
    if (msg.rk) { lastRanks = msg.rk; renderRanks(); }
    renderer.onSnapshot(msg, performance.now());
    AutoAim.observe(msg, performance.now());
    renderer.ingestEvents(msg.ev, !!msg.angDeg);
    ackShots(msg.ev);
    handleSfx(msg.ev);
    robotSfx(msg.rb);
    updateHudFromSnap(msg);
    MatchScene.tick(msg.cd || 0);
  }

  function handleServerMsg(msg) {
    // 연습하는 동안에는 경기 화면에 손대지 않는다. 입장한 학생이면 경기가 시작될 때 연습을 끝내고 들어간다
    if (practice) {
      if (msg.type === 'map_info') { matchMap = msg.map || matchMap; return; }
      if (msg.type === 'return_lobby') return;
      if (msg.type === 'match_started' || msg.type === 'boss_intro' || msg.type === 'snap') {
        if (!joined) return;
        enterGameUI();
      }
    }
    if (msg.type === 'welcome') {
      myId = msg.clientId;
      renderer.myPlayerId = myId;
      if (practice) { matchMap = msg.map; practice.rename(myId); }
      else renderer.setMapInfo(msg.map);
      if (msg.lobby) applyLobbyState(msg.lobby);
      return;
    }

    if (msg.type === 'map_info' && msg.map) {
      renderer.setMapInfo(msg.map);
      return;
    }

    if (msg.type === 'royale_eliminated') {
      myPlacement = msg.placement || 0;
      el.playerDock.classList.add('hidden');
      el.touchJoy.classList.add('hidden');
      el.touchActions.classList.add('hidden');
      el.spectateBar.classList.remove('hidden');
      watchOnly = !msg.placement && !msg.wait;
      if (msg.wait) renderer.spectateTargetId = msg.mate;
      if (msg.comeback) el.spectateText.textContent = '아직 끝이 아니에요! 퀴즈를 맞히면 다시 나와요!';
      else if (msg.wait) el.spectateText.textContent = '짝이 버티고 있어요! 조금 뒤 다시 나와요';
      else el.spectateText.textContent = watchOnly ? '지금은 구경해요 · 다음 판부터 함께해요' : `${msg.placement}위로 탈락!${msg.back ? '' : ` (${msg.killerName || '독구름'})`} · 친구 경기 관전 중`;
      return;
    }

    // 부활 퀴즈를 맞혀 다시 싸운다. 감춰 둔 조작 단추를 되돌린다
    if (msg.type === 'royale_back') {
      myPlacement = 0;
      renderer.spectateTargetId = null;
      el.spectateBar.classList.add('hidden');
      el.guessBox.classList.add('hidden');
      el.playerDock.classList.remove('hidden');
      setTouchMode(input.usingTouch);
      return;
    }

    if (msg.type === 'lobby_state') {
      applyLobbyState(msg);
      return;
    }

    if (msg.type === 'join_denied') {
      joined = false;
      joinErrorMsg = msg.message || '입장할 수 없어요.';
      try { sessionStorage.removeItem(STU_SESSION_KEY); } catch (e) {}
      updateJoinUi();
      return;
    }

    if (msg.type === 'joined_ok') {
      joinErrorMsg = '';
      if (!joined) heroMove('ready');
      joined = true;
      if (msg.charId && CHARACTERS.some((c) => c.id === msg.charId)) selectedCharId = msg.charId;
      if (msg.name) {
        sentName = msg.name;
        if (!el.nameInput.value.trim()) el.nameInput.value = msg.name;
      }
      saveStudentSession(true);
      updateJoinUi();
      if (msg.state === 'boss_intro' || msg.state === 'playing' || msg.state === 'paused' || msg.state === 'global_quiz' || msg.state === 'stage_clear') {
        enterGameUI();
      }
      return;
    }

    if (msg.type === 'match_intro') {
      if (joined) whenSceneReady(() => { if (joined && !practice) MatchScene.intro(msg, myId); });
      return;
    }

    if (msg.type === 'match_started') {
      if (msg.gameMode) currentGameMode = msg.gameMode;
      renderer.resetMatch();
      lastRanks = {};
      el.rankRight.innerHTML = '';
      if (el.resWrong) {
        el.resWrong.classList.add('hidden');
        el.resWrong.open = false;
        el.resWrongList.innerHTML = '';
      }
      if (el.resNote) el.resNote.textContent = '선생님이 다음 판을 시작하면 바로 이어져요!';
      if (window.Starlight.Sprites && window.Starlight.Sprites.preloadBattle) {
        window.Starlight.Sprites.preloadBattle(CHARACTERS.map((c) => c.id), 1);
      }
      if (joined) enterGameUI();
      return;
    }

    if (msg.type === 'wrong_review') {
      const items = Array.isArray(msg.items) ? msg.items : [];
      const unlockedNow = applyPassportMatch(msg.matchStats);
      if (el.resWrong) {
        if (items.length > 0) {
          el.resWrongCnt.textContent = String(items.length);
          el.resWrongList.innerHTML = items.map((it) => `
            <div class="res-wrong-item">
              <div class="rw-q">[${esc(it.subject)}] ${esc(it.question)}</div>
              <div class="rw-ans">✅ 정답: ${esc(it.correctText)}</div>
              ${it.explain ? `<div class="rw-exp">💡 ${esc(it.explain)}</div>` : ''}
            </div>`).join('');
          el.resWrong.classList.remove('hidden');
        } else {
          el.resWrong.classList.add('hidden');
        }
      }
      if (unlockedNow.length > 0 && el.resNote) {
        el.resNote.textContent = `🏅 새 칭호 [${unlockedNow[0]}] 해금! 대기실 [별빛 여권]에서 장착해 보세요!`;
      }
      return;
    }

    if (msg.type === 'boss_intro') {
      if (joined && window.Starlight.BossIntro) {
        enterGameUI();
        Audio.unduckBgm('ko');
        Audio.startBgm('battle');
        window.Starlight.BossIntro.renderInto(el.bossIntroCard, { ...msg, allowSkip: false, hero: selectedCharId });
        bossIntroDur = msg.manualHold ? 0 : (msg.duration || 10);
        bossIntroTimeLeft = bossIntroDur;
        const no = ++bossIntroNo;
        whenSceneReady(() => { if (no === bossIntroNo) el.bossIntroModal.classList.remove('hidden'); });
      }
      return;
    }

    if (msg.type === 'boss_intro_done') {
      hideBossIntro();
      return;
    }

    if (msg.type === 'card_state') {
      CardScene.onState(msg);
      if (el.lobby.classList.contains('active')) CardScene.autoOpen(900, cardsWelcome); // 늦게 들어온 학생
      return;
    }

    if (msg.type === 'return_lobby') {
      MatchScene.close();
      clearHeldInputs();
      enterLobbyUI();
      return;
    }

    if (msg.type === 'pause_state') {
      if (msg.paused) {
        clearHeldInputs();
        el.pauseTitle.textContent = '잠시 멈춤! 선생님을 보세요!';
        el.pauseSub.textContent = '선생님이 일시정지 버튼을 눌렀어요. 안내를 듣고 다시 이어서 해요!';
        if (el.btnKickedBack) el.btnKickedBack.classList.add('hidden');
      }
      el.pauseModal.classList.toggle('hidden', !msg.paused);
      if (msg.paused) Audio.stopBgm();
      else Audio.startBgm(bgmFor(currentGameMode));
      return;
    }

    if (msg.type === 'replaced') {
      replaced = true;
      clearHeldInputs();
      el.pauseTitle.textContent = '다른 창에서 하고 있어요';
      el.pauseSub.textContent = '이 창은 닫아도 괜찮아요.';
      if (el.btnKickedBack) el.btnKickedBack.classList.add('hidden');
      el.pauseModal.classList.remove('hidden');
      return;
    }

    if (msg.type === 'kicked') {
      replaced = true; // 1.5초 자동 재접속 차단 + 장난꾼 2.2초 자동 재입장 방지
      clearHeldInputs();
      try { sessionStorage.removeItem(STU_SESSION_KEY); } catch (e) {}
      el.pauseTitle.textContent = '대기실로 나왔어요';
      el.pauseSub.textContent = msg.locked
        ? '선생님이 방을 잠갔거나 내보냈어요. 선생님 안내를 기다려 주세요.'
        : '선생님이 대기실로 보냈어요. 번호와 이름을 바르게 고친 뒤 다시 입장해 주세요.';
      if (el.btnKickedBack) el.btnKickedBack.classList.remove('hidden');
      el.pauseModal.classList.remove('hidden');
      return;
    }

    if (msg.type === 'snap') {
      takeSnap(msg);
      if (joined && el.lobby.classList.contains('active') && (msg.st === 'boss_intro' || msg.st === 'playing' || msg.st === 'global_quiz')) {
        enterGameUI();
      }
      if (msg.st === 'playing' && !el.bossIntroModal.classList.contains('hidden')) {
        hideBossIntro();
      }
      return;
    }

    // A. 개인 퀴즈 (📖 공부 보호막)
    if (msg.type === 'personal_quiz') {
      clearHeldInputs();
      activePQ = msg;
      pqTimer = msg.timeLimit || 14;
      el.pqSubject.textContent = msg.subject;
      el.pqQuestion.textContent = msg.question;
      el.pqFeedback.classList.add('hidden');
      el.pqTimerFill.style.width = '100%';
      const pqCard = el.pqModal.querySelector('.quiz-card');
      const pqTrack = el.pqTimerFill.parentElement;
      if (pqCard) pqCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
      if (pqTrack) pqTrack.classList.remove('urgent-3s');
      el.pqChoices.innerHTML = '';
      msg.choices.forEach((c, idx) => {
        const b = document.createElement('button');
        b.className = 'quiz-choice-btn';
        b.innerHTML = `<b class="q-no">${idx + 1}</b><span>${esc(c)}</span>`;
        b.addEventListener('click', () => {
          if (!activePQ) return;
          send({ type: 'answer_personal_quiz', quizId: activePQ.quizId, choiceIdx: idx });
        });
        el.pqChoices.appendChild(b);
      });
      const bubbleBanner = el.pqModal.querySelector('.study-bubble-banner');
      // out: 쇼다운에서 탈락한 뒤의 문제. 2 맞히면 부활, 1 응원 퀴즈
      if (bubbleBanner) bubbleBanner.innerHTML = msg.out === 2 ? (latestSnap && latestSnap.du ? '맞히면 바로 짝에게 돌아가요!' : '한 번뿐인 기회! 맞히면 다시 싸우러 가요!') : msg.out ? '맞히면 경기장에 보급품이 떨어져요!' : '<span class="qbi qbi-sm qbi-shield" aria-hidden="true"></span> 무적 공부 보호막 가동 중! 문제를 푸는 동안에는 공격받지 않아요!';
      el.pqReward.innerHTML = msg.out === 2 ? '부활!' : msg.out ? '보급품 + 별 조각' : '<span class="qbi qbi-sm qbi-boost" aria-hidden="true"></span> 궁극기 100% + <span class="qbi qbi-sm qbi-potion" aria-hidden="true"></span> 회복 & 구출!';
      setQuizChance(msg.chance > 0);
      el.pqModal.classList.remove('hidden');
      Audio.duckBgm('personal_quiz');
      return;
    }

    // 다른 친구가 먼저 맞혀 역전했을 때: 풀던 문제를 닫고 바로 싸우러 간다
    if (msg.type === 'personal_quiz_close') {
      if (!activePQ) return;
      activePQ = null;
      el.pqChoices.querySelectorAll('.quiz-choice-btn').forEach((b) => { b.disabled = true; });
      el.pqFeedback.classList.remove('hidden');
      el.pqFeedback.style.background = 'rgba(16,185,129,0.25)';
      el.pqFeedback.style.color = '#a7f3d0';
      el.pqFeedback.textContent = msg.feedback;
      setTimeout(() => {
        if (activePQ) return; // 그 사이 새 문제를 열었으면 그대로 둔다
        el.pqModal.classList.add('hidden');
        Audio.unduckBgm('personal_quiz');
      }, 700);
      return;
    }

    if (msg.type === 'personal_quiz_result') {
      const btns = el.pqChoices.querySelectorAll('.quiz-choice-btn');
      btns.forEach((b, i) => {
        if (i === msg.correctIndex) b.classList.add('correct');
        else if (!msg.correct && i === msg.choiceIdx) b.classList.add('wrong');
      });
      const pqCard = el.pqModal.querySelector('.quiz-card');
      const pqTrack = el.pqTimerFill.parentElement;
      if (pqCard) {
        pqCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
        void pqCard.offsetWidth;
        pqCard.classList.add(msg.correct ? 'quiz-fx-correct' : 'quiz-fx-wrong');
      }
      if (pqTrack) pqTrack.classList.remove('urgent-3s');
      el.pqFeedback.classList.remove('hidden');
      el.pqFeedback.style.background = msg.correct ? 'rgba(16,185,129,0.25)' : 'rgba(225,29,72,0.25)';
      el.pqFeedback.style.color = msg.correct ? '#a7f3d0' : '#fecdd3';
      el.pqFeedback.textContent = msg.feedback;
      activePQ = null;
      setTimeout(() => {
        if (activePQ) return; // 그 사이 역전 찬스 등으로 새 퀴즈가 열렸으면 닫지 않는다
        el.pqModal.classList.add('hidden');
        Audio.unduckBgm('personal_quiz');
      }, 1100);
      return;
    }

    // B. 전원 동시 학급 협동 퀴즈
    if (msg.type === 'global_quiz_start') {
      clearHeldInputs();
      el.pqModal.classList.add('hidden');
      Audio.unduckBgm('personal_quiz');
      if (msg.kind === 'stage_bonus') Audio.startCeremony();
      else Audio.duckBgm('global_quiz');
      activePQ = null;
      activeGQ = msg;
      gqAnswered = false;
      gqEndAt = performance.now() + msg.timeLimit * 1000;
      el.gqSubject.textContent = msg.subject;
      el.gqTitleTag.innerHTML = msg.kind === 'ultimate'
        ? `<span class="qbi qbi-sm qbi-shield" aria-hidden="true"></span> [${esc(msg.ultimateName)}] 전원 동시 저지! (${msg.passRate}% 이상)`
        : `<span class="qbi qbi-sm qbi-crown" aria-hidden="true"></span> ${msg.stage}단계 클리어 보너스 협동 퀴즈!`;
      el.gqQuestion.textContent = msg.question;
      el.gqProgressText.textContent = `우리 반 정답: 0 / 목표 ${msg.target}명 (총 ${msg.total}명)`;
      el.gqTimerText.textContent = `${msg.timeLimit}초`;
      el.gqProgressFill.style.width = '0%';
      const gqCard = el.gqModal.querySelector('.coop-quiz-card');
      const gqWrap = el.gqModal.querySelector('.coop-progress-wrap');
      if (gqCard) gqCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
      if (gqWrap) gqWrap.classList.remove('urgent-3s');
      el.gqFeedback.classList.add('hidden');
      el.gqChoices.innerHTML = '';

      msg.choices.forEach((c, idx) => {
        const b = document.createElement('button');
        b.className = 'quiz-choice-btn';
        b.innerHTML = `<b class="q-no">${idx + 1}</b><span>${esc(c)}</span>`;
        b.addEventListener('click', () => {
          if (gqAnswered) return;
          gqAnswered = true;
          b.classList.add('picked');
          Audio.playClick();
          send({ type: 'answer_global_quiz', choiceIdx: idx });
          el.gqFeedback.classList.remove('hidden');
          el.gqFeedback.style.background = 'rgba(56,189,248,0.2)';
          el.gqFeedback.style.color = '#bae6fd';
          el.gqFeedback.textContent = '✅ 제출 완료! 친구들이 다 풀 때까지 기다려 주세요...';
        });
        el.gqChoices.appendChild(b);
      });
      el.gqModal.classList.remove('hidden');
      return;
    }

    if (msg.type === 'global_quiz_progress') {
      el.gqProgressText.textContent = `우리 반 정답: ${msg.correct} / 목표 ${msg.target}명 (응답 ${msg.answered}/${msg.total})`;
      gqEndAt = performance.now() + msg.timeLeft * 1000;
      el.gqProgressFill.style.width = `${Math.min(100, (msg.correct / Math.max(1, msg.target)) * 100)}%`;
      tickGqTimer();
      return;
    }

    if (msg.type === 'global_quiz_reveal') {
      gqEndAt = 0;
      const btns = el.gqChoices.querySelectorAll('.quiz-choice-btn');
      btns.forEach((b, i) => { if (i === msg.correctIndex) b.classList.add('correct'); });
      const gqCard = el.gqModal.querySelector('.coop-quiz-card');
      const gqWrap = el.gqModal.querySelector('.coop-progress-wrap');
      if (gqWrap) gqWrap.classList.remove('urgent-3s');
      if (gqCard) {
        gqCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
        void gqCard.offsetWidth;
        gqCard.classList.add(msg.passed ? 'quiz-fx-correct' : 'quiz-fx-wrong');
      }
      el.gqFeedback.classList.remove('hidden');
      const exp = msg.explain ? ` (💡 ${msg.explain})` : '';
      if (msg.passed) {
        // 교실 30대 스피커 메아리 방지: 전원 협동 퀴즈 결과 효과음은 교사 전자칠판 전담
        el.gqFeedback.style.background = 'rgba(16,185,129,0.28)';
        el.gqFeedback.style.color = '#a7f3d0';
        el.gqFeedback.textContent = `🎉 협동 성공! (${msg.correct}/${msg.total}명 정답 · 정답: ${msg.correctText})${exp}`;
      } else {
        el.gqFeedback.style.background = 'rgba(225,29,72,0.28)';
        el.gqFeedback.style.color = '#fecdd3';
        el.gqFeedback.textContent = `🚨 아쉽게 실패! (${msg.correct}/${msg.total}명 정답, 목표 ${msg.target}명 · 정답: ${msg.correctText})${exp}`;
      }
      const revealRef = activeGQ;
      setTimeout(() => {
        if (activeGQ !== revealRef) return;
        el.gqModal.classList.add('hidden');
        Audio.unduckBgm('global_quiz');
        activeGQ = null;
      }, 2400);
      return;
    }

    // C. 스테이지 업그레이드 다수결 투표
    if (msg.type === 'stage_vote_start') {
      el.gqModal.classList.add('hidden');
      Audio.unduckBgm('global_quiz');
      Audio.unduckBgm('ko');
      Audio.startCeremony();
      syncStuKoBanner(false);
      myVote = null;
      el.voteSub.textContent = `${msg.clearedStage}단계 클리어! · 다음 보스: ${msg.nextBossName} (${msg.timeLeft}초 투표)`;
      el.vcPower.textContent = '0표';
      el.vcVitality.textContent = '0표';
      el.vcTime.textContent = '0표';
      document.querySelectorAll('[data-vote]').forEach((b) => b.classList.remove('voted'));
      el.voteModal.classList.remove('hidden');
      return;
    }

    if (msg.type === 'stage_vote_progress') {
      el.vcPower.textContent = `${msg.counts.power || 0}표`;
      el.vcVitality.textContent = `${msg.counts.vitality || 0}표`;
      el.vcTime.textContent = `${msg.counts.time_super || 0}표`;
      return;
    }

    if (msg.type === 'stage_vote_done') {
      el.voteModal.classList.add('hidden');
      return;
    }

    if (msg.type === 'match_ended' && msg.result) {
      hideBossIntro();
      syncStuKoBanner(false);
      Audio.stopBgm();
      el.pqModal.classList.add('hidden');
      el.gqModal.classList.add('hidden');
      el.voteModal.classList.add('hidden');
      el.pauseModal.classList.add('hidden');
      const r = msg.result;
      const isBR = r.gameMode === 'battle_royale';
      el.spectateBar.classList.add('hidden');
      el.guessBox.classList.add('hidden');
      showEmotes(false);
      if (r.places && !watchOnly) myPlacement = r.places[myId] || 0;
      const champs = r.champions || [];
      const wonBR = isBR && !watchOnly && (myPlacement === 0 || myPlacement === 1);
      let resIcon = isBR ? (!watchOnly && myPlacement <= 3 ? 'trophy' : 'star') : (r.victory ? 'trophy' : 'star');
      let win = isBR ? wonBR : !!r.victory;
      el.resTitle.textContent = isBR
        ? `${r.championName || '우승자'} 최종 우승!`
        : (r.clearedStages > 0 ? `${r.clearedStages}단계 클리어!` : '멋진 도전이었어요!');
      el.resSub.textContent = r.subtitle;
      el.resPill.textContent = isBR
        ? (myPlacement > 0
          ? `${r.duo ? '우리 팀' : '내'} 순위 ${myPlacement}위 / ${r.duo ? `${r.teamCount}팀` : `${r.playerCount}명`} · 우승${r.duo ? '팀' : '자'} 파워 스타 ${r.championStars || 0}개`
          : `${watchOnly ? '이번 판은 구경했어요' : '최후의 1인 우승!'} · 참여 ${r.playerCount}명 · 파워 스타 ${r.championStars || 0}개`)
        : `참여 ${r.playerCount}명 · 대필살기 저지 ${r.bossShieldBreaks}회 · 최고 기록 ${r.bestRecord.clearedStages}단계 클리어`;
      const myRow = ((latestSnap && latestSnap.pl) || []).find((p) => p.id === myId);
      const myName = myRow ? myRow.n : sentName;
      el.resBadges.innerHTML = '';
      (r.badges || []).forEach((b) => {
        const card = document.createElement('div');
        card.className = 'badge-card' + (String(b.winner).split(' · ').includes(myName) ? ' mine' : '');
        card.innerHTML = `<div class="badge-icon">${esc(b.icon)}</div><div class="badge-title">${esc(b.title)}</div><div class="badge-winner">${esc(b.winner)}</div><div class="badge-detail">${esc(b.detail)}</div>`;
        el.resBadges.appendChild(card);
      });
      if (isTeamGame(r.gameMode)) {
        const my = (r.members && r.members[myId]) || 'blue';
        const other = my === 'blue' ? 'red' : 'blue';
        const teamName = my === 'blue' ? '파랑 팀' : '빨강 팀';
        const zone = r.gameMode === 'team_zone';
        const unit = r.gameMode === 'team_star' ? '별' : (zone ? '거점 점령' : '점수');
        const pct = zone ? '%' : '';
        win = r.winner === my;
        resIcon = r.winner === 'draw' ? 'people' : (win ? 'trophy' : 'star');
        el.resTitle.textContent = r.winner === 'draw'
          ? '무승부! 정말 팽팽했어요!'
          : (r.winner === my ? `우리 ${teamName} ${r.comeback ? '역전승' : '승리'}!` : '끝까지 잘 싸웠어요!');
        el.resPill.textContent = `${unit} · 우리 팀 ${r.scores[my]}${pct} : ${r.scores[other]}${pct} 상대 팀`;
        if (zone) {
          if (!win && r.winner !== 'draw') el.resTitle.textContent = `${r.winner === 'blue' ? '파랑 팀' : '빨강 팀'} 승리! 우리도 잘 싸웠어요`;
          el.resPill.innerHTML = window.Starlight.ZoneUi.result(r, watchOnly ? '' : my);
          el.resSub.textContent = window.Starlight.ZoneUi.reason(r);
        }
      }
      const st = r.stats && r.stats[myId];
      const third = r.gameMode === 'battle_royale' || isTeamGame(r.gameMode) ? ['ko', '내 처치'] : ['hand', '내 구조'];
      el.resMine.innerHTML = st
        ? [['power', '내 딜'], ['support', '내 힐'], third].map(([ic, label], i) => `<div>${icon(ic)}<small>${label}</small><b>${st[i].toLocaleString()}</b></div>`).join('')
        : '';
      el.resIcon.setAttribute('href', `#i-${resIcon}`);
      el.resHero.src = `assets/sprites/char_${selectedCharId}.png`;
      el.resName.textContent = myName;
      el.resModal.classList.toggle('win', win);
      if (!el.resStage.querySelector('.sl-floor')) {
        // 대기실의 돌 무대를 그대로 빌려 쓴다 (겹치지 않게 이름표만 바꾼다)
        el.resStage.insertAdjacentHTML('afterbegin', document.querySelector('#student-lobby .sl-floor').outerHTML.replace(/fl-/g, 'fr-'));
      }
      const say = outroWords(r, win, isBR);
      const heroes = isBR && (watchOnly || (wonBR && r.duo)) ? champs.map((c) => c.charId) : [selectedCharId];
      whenSceneReady(() => MatchScene.outro({
        ...say, heroes, today: r.today, myId, onStar: () => { if (soundOn) Audio.playPowerStar(3); }
      }, () => changeScene(() => {
        MatchScene.close();
        el.resModal.classList.remove('hidden');
        CardScene.autoOpen(5000, cardsWelcome); // 별 조각을 받은 까닭까지 읽은 뒤 카드가 펼쳐진다
      })));
    }
  }

  // 끝 장면의 결과 한마디. 거점 점령전은 경기 화면에서 이미 크게 보여 주었다
  function outroWords(r, win, isBR) {
    if (isBR) {
      const champ = `${r.championName} 우승!`;
      if (watchOnly) return { word: '경기 끝!', sub: champ, tone: 'good' };
      if (win) return { word: '우승!', sub: r.duo ? '짝과 함께 마지막까지 남았어요!' : '마지막까지 살아남았어요!', tone: 'win' };
      return { word: `${myPlacement}위!`, sub: `${myPlacement <= 3 ? '정말 잘했어요!' : '끝까지 멋졌어요!'} · ${champ}`, tone: myPlacement <= 3 ? 'good' : 'end' };
    }
    if (r.gameMode === 'team_zone') return {};
    if (isTeamGame(r.gameMode)) {
      if (r.winner === 'draw') return { word: '무승부!', sub: '정말 팽팽했어요!', tone: 'good' };
      return win ? { word: r.comeback ? '역전승!' : '승리!', sub: '우리 팀이 이겼어요!', tone: 'win' } : { word: '아쉬워요!', sub: '끝까지 잘 싸웠어요. 다음엔 이겨 봐요!', tone: 'end' };
    }
    return r.clearedStages > 0 ? { word: `${r.clearedStages}단계 클리어!`, sub: '우리 반이 함께 해냈어요!', tone: 'win' } : { word: '멋진 도전!', sub: '다음에는 꼭 이겨 봐요!', tone: 'good' };
  }

  function applyLobbyState(lobby) {
    emotesOn = !lobby.settings || lobby.settings.emotes !== false;
    quizEnabled = !!(lobby.settings && lobby.settings.quizEnabled);
    currentGameMode = (lobby.settings && lobby.settings.gameMode) || 'boss_raid';
    const isBR = currentGameMode === 'battle_royale';
    const teamLabel = { team_star: '별 모으기 팀전', team_kill: '처치 대결 팀전', team_zone: '별빛 거점 점령전' }[currentGameMode];
    const mutTag = lobby.settings && MUTATOR_NAMES[lobby.settings.mutator] ? ` · ${MUTATOR_NAMES[lobby.settings.mutator]}` : '';
    el.modeLabel.textContent = (teamLabel || (isBR ? (lobby.settings.royaleDuo ? '2인 별빛 쇼다운' : lobby.settings.fillBots === false ? '별빛 쇼다운' : '16인 별빛 쇼다운') : '학급 협동 레이드')) + mutTag;
    const list = lobby.roster || [];
    el.rosterCount.textContent = String(list.length);
    el.rosterPills.classList.toggle('many', list.length > 8);
    el.rosterPills.classList.toggle('crowd', list.length > 22);
    const mineFirst = [...list].sort((a, b) => (b.id === myId) - (a.id === myId));
    const row = (r) => {
      const c = getCharacterById(r.charId);
      return `<div class="sl-f${r.id === myId ? ' me' : ''}"><img src="assets/sprites/char_${c.id}.png" alt="${c.name}" style="--c:${c.color}" /><span>${esc(r.name)}</span>${r.today ? icon('star') : ''}</div>`;
    };
    el.rosterPills.classList.toggle('hidden', !!teamLabel);
    el.teams.classList.toggle('hidden', !teamLabel);
    el.rosterPills.innerHTML = teamLabel ? '' : mineFirst.map(row).join('') || '<div class="sl-f-empty">아직 아무도 없어요.<br />첫 번째로 입장해요!</div>';
    mySeat = '';
    if (teamLabel) {
      const me = list.find((r) => r.id === myId);
      mySeat = me ? me.seat : '';
      for (const side of ['blue', 'red']) {
        const team = mineFirst.filter((r) => r.seat === side);
        el.teamNum[side].textContent = String(team.length);
        el.teamList[side].innerHTML = team.map(row).join('');
        el.teamList[side].classList.toggle('crowd', list.length > 16);
      }
      renderTeamPick(me, list, lobby.settings.teamPick !== false);
    }
    updateJoinUi();
  }

  // 팀 바꾸기 단추와 안내. 바꿀 수 없을 때는 까닭을 알려 준다
  function renderTeamPick(me, list, allowed) {
    const other = me && me.seat === 'blue' ? 'red' : 'blue';
    const students = (side) => list.filter((r) => !r.isBot && r.seat === side).length;
    const full = !!me && students(other) > students(me.seat);
    const canPick = !!me && allowed && !me.seatLock;
    el.teamBtn.classList.toggle('hidden', !canPick);
    el.teamBtn.disabled = full;
    el.teamBtn.dataset.to = other;
    el.teamBtn.querySelector('span').textContent = `${SEAT_NAME[other]} 팀으로`;
    const locked = !!me && me.seatLock;
    el.teamNote.classList.toggle('locked', locked);
    el.teamNote.innerHTML = locked ? '<svg class="sl-ico" aria-hidden="true"><use href="#i-lock"/></svg>선생님이 정한 팀이에요'
      : (!allowed ? '팀은 선생님이 정해요'
        : (!me ? '입장하면 팀을 고를 수 있어요' : (full ? `${SEAT_NAME[other]} 팀은 지금 꽉 찼어요` : '')));
  }

  let stuHitCombo = 0;
  let stuHitComboTs = 0;
  let stuLastBossHp = null;
  let stuBossJoltTimer = null;

  // 교실 에코 방지: 학생 기기에서는 「내 캐릭터 공격·피격, 퀴즈 정답/오답, UI 클릭」만 재생! (동료 일반 공격·전체 아레나 소리는 교사 전자칠판 전담)
  // 내 로봇이 새로 쏘았으면 작은 소리를 낸다
  let robotSeen = null;
  function robotSfx(list) {
    const mine = (list || []).find((r) => r.ow === myId);
    if (soundOn && mine && robotSeen && robotSeen.id === mine.id && mine.n > robotSeen.n) Audio.playRobotShot();
    robotSeen = mine || null;
  }

  function handleSfx(events) {
    if (!soundOn || !Array.isArray(events)) return;
    for (const ev of events) {
      if (ev.k === 'hit' && ev.to && ev.to === myId) {
        const now = performance.now();
        stuHitCombo = (now - stuHitComboTs < 1500) ? Math.min(8, stuHitCombo + 1) : 1;
        stuHitComboTs = now;
        Audio.playHit(stuHitCombo, ev.ch || selectedCharId);
        if (ev.sp) Audio.playSuperHit();
        continue;
      }
      if (ev.k === 'ig_hit') {
        if (ev.pid === myId || ev.to === myId) Audio.playIglooHit();
        continue;
      }
      if (ev.k !== 'sfx') continue;
      const isMine = (ev.to && ev.to === myId) || (ev.ow && ev.ow === myId);
      if (ev.n.startsWith('shoot_')) {
        // 다른 동료들의 일반 공격 소리는 절대 재생하지 않음!
        if (ev.to === myId && !ev.seen) Audio.playShoot(ev.n.slice(6));
      } else if (ev.n.startsWith('super_')) {
        if (isMine) Audio.playSuperCast(ev.n.slice(6));
      } else if (ev.n.startsWith('sup_imp_')) {
        if (isMine) Audio.playSuperImpact(ev.n.slice(8));
      } else if (ev.n.startsWith('robot_tick')) {
        if (ev.to === myId) Audio.playRobotTick(Number(ev.n.slice(10)));
      } else if (ev.n === 'igloo_break' || ev.n === 'igloo_melt') {
        if (isMine) Audio.playIglooEnd(ev.n === 'igloo_break');
      } else if (ev.n === 'robot_break' || ev.n === 'robot_leave') {
        if (isMine) Audio.playRobotEnd(ev.n === 'robot_break');
      } else if (ev.n === 'player_hurt') {
        if (ev.to === myId) Audio.playPlayerHurt();
      } else if (ev.n === 'knockout') {
        if (ev.to === myId) Audio.playKnockout();
      } else if (ev.n === 'power_star') {
        if (ev.to === myId) Audio.playPowerStar(2);
      } else if (ev.n.startsWith('buff_')) {
        if (ev.to === myId && Audio.playBuffPickup) Audio.playBuffPickup(ev.n.slice(5));
      } else if (ev.n === 'pickup_heal_berry') {
        if (ev.to === myId) Audio.playPickup('heal_berry');
      } else if (ev.n === 'kill_chime') {
        if (ev.to === myId) Audio.playKillChime(2);
      } else if (ev.n === 'quiz_ok') {
        if (ev.to === myId) Audio.playQuizCorrect();
      } else if (ev.n === 'quiz_no') {
        if (ev.to === myId) Audio.playQuizWrong();
      }
      // start_count, match_start, chance_*, fever_*, gas_warn, top3_sting 등 공용 효과음은 교사 전자칠판 전담 (교실 30대 메아리 방지)
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  let lastStuHudTs = 0;
  const stuHudCache = {};
  function setStuText(k, node, v) { if (stuHudCache[k] !== v) { stuHudCache[k] = v; node.textContent = v; } }
  function setStuWidth(k, node, v) { if (stuHudCache[k] !== v) { stuHudCache[k] = v; node.style.width = v; } }

  let stuKoBannerShown = false;
  function syncStuKoBanner(active, bossName) {
    if (active === stuKoBannerShown) return;
    stuKoBannerShown = active;
    if (active) {
      const img = el.koBannerOverlay.querySelector('.ko-banner-img');
      if (img) {
        img.style.animation = 'none';
        void img.offsetWidth;
        img.style.animation = '';
      }
      el.koBannerOverlay.querySelector('.ko-line').textContent = bossName ? `${bossName} 격파!` : '';
      el.koBannerOverlay.classList.remove('hidden');
    } else {
      el.koBannerOverlay.classList.add('hidden');
    }
  }

  // 최대 10Hz(100ms) 쓰로틀링 + 변경 감지 DOM HUD 업데이트!
  // 역전 찬스 동안에는 문제 창의 보상 안내가 바뀐다. 이미 풀던 문제도 역전으로 인정된다
  function setQuizChance(on) {
    el.pqModal.classList.toggle('comeback', on);
    el.pqReward.classList.toggle('hidden', on);
    el.pqChance.classList.toggle('hidden', !on);
  }

  // 쇼다운에서 탈락한 뒤 우승할 친구 고르기. 쓰러지는 모습이 끝나면 열리고, 고르거나 시간이 다 되면 닫힌다
  let guessSent = 0;
  function updateGuess(me, pl) {
    const open = !!(me && me.el && me.gq) && !(renderer.myFallHold > 0) && performance.now() - guessSent > 1500;
    if (open !== !el.guessBox.classList.contains('hidden')) {
      el.guessBox.classList.toggle('hidden', !open);
      if (open) el.guessList.textContent = '';
    }
    if (me && me.el) el.spectateBar.classList.toggle('hidden', open);
    if (!open) return;
    const st = CardScene.state;
    const full = st && st.bonus >= window.Starlight.PowerCards.SHARD.maxBonus;
    el.guessTitle.textContent = full ? '누가 우승할까요?' : '누가 우승할까요? 맞히면 별 조각 1개!';
    el.guessSec.textContent = `${me.gq}초`;
    const alive = pl.filter((p) => !p.el);
    if (!el.guessList.children.length) {
      el.guessList.innerHTML = alive.map((p) => `<button class="guess-one" data-id="${esc(p.id)}"><img src="${window.Starlight.Sprites.getCharPath(p.ch)}" alt="" /><span>${esc(p.n)}</span><em></em></button>`).join('');
      el.guessList.dataset.n = alive.length > 8 ? 'two' : 'one';
    }
    for (const b of el.guessList.children) {
      const p = alive.find((o) => o.id === b.dataset.id);
      b.disabled = !p;
      const stars = p ? `★${p.ps || 0}` : '탈락';
      if (b.lastElementChild.textContent !== stars) b.lastElementChild.textContent = stars;
    }
  }
  el.guessList.addEventListener('click', (e) => {
    const b = e.target.closest('.guess-one');
    if (!b || b.disabled) return;
    Audio.playClick();
    guessSent = performance.now();
    send({ type: 'guess_winner', id: b.dataset.id });
    renderer.spectateTargetId = b.dataset.id;
    el.guessBox.classList.add('hidden');
    el.spectateBar.classList.remove('hidden');
  });

  function updateHudFromSnap(snap, force = false) {
    syncStuKoBanner(!!snap.ko, snap.b && snap.b.spec && snap.b.spec.name);
    Audio.setBgmDuck(!!(snap.df > 0 || snap.ko), 'ko');
    const now = performance.now();
    if (!force && now - lastStuHudTs < 100) return;
    lastStuHudTs = now;

    const isBR = snap.gm === 'br';
    if (stuHudCache.gm !== snap.gm) {
      stuHudCache.gm = snap.gm;
      showBoards(snap.gm);
    }

    const pl = snap.pl || [];
    let alive = 0;
    let me = null;
    for (let i = 0; i < pl.length; i++) {
      if (!pl[i].tr && !pl[i].el) alive++;
      if (pl[i].id === myId) me = pl[i];
    }

    const canEmote = emotesOn && !practice && !!me && !me.el && !(snap.cd > 0);
    if (stuHudCache.em !== canEmote) {
      stuHudCache.em = canEmote;
      el.btnEmote.classList.toggle('hidden', !canEmote);
      if (!canEmote) showEmotes(false);
    }
    const unit = snap.du ? '팀' : '명';

    if (isBR) {
      setStuText('rAl', el.royaleAlive, `${snap.ra ?? alive} / ${snap.rt ?? pl.length}${snap.du ? '팀' : ''}`);
      const ps = me ? (me.ps || 0) : 0;
      setStuText('rPs', el.royaleStars, ps > 0 ? `${ps} (+${ps * 10}%)` : '0');
      setStuText('rKl', el.royaleKills, String(me ? (me.kl || 0) : 0));
      const gasStr = (snap.tc || 0) > 0
        ? `전투까지 ${snap.tc}초`
        : (snap.gd || 0) > 0
        ? `독구름 ${snap.gd}초`
        : (renderer.stormVignette > 0.15 ? '독구름 위험!' : ((snap.ra ?? alive) <= 3 ? '점점 빨라져요!' : '좁아지는 중'));
      setStuText('rGas', el.royaleGas, gasStr);
      el.royaleGasIt.classList.toggle('danger', renderer.stormVignette > 0.15);
      const isFinal = (snap.ra ?? alive) <= 4;
      Audio.setBgmRate(isFinal ? 1.08 : 1.0);
      Audio.setBgmIntensity(isFinal ? 'intense' : 'royale');
      if (me && me.el) {
        if (me.pc) myPlacement = me.pc; // 친구가 부활하면 내 등수가 밀린다
        const watched = pl.find((p) => p.id === renderer.spectateTargetId && !p.el);
        const left = `${snap.du ? '남은 팀 ' : '생존 '}${snap.ra ?? alive}${snap.du ? '' : unit}`;
        const pick = me.gu && pl.find((p) => p.id === me.gu);
        const mine = watchOnly ? '다음 판부터 함께해요' : `${myPlacement || '?'}위 탈락`;
        let label = watched ? `${mine} · [${watched.n}] 관전 중 (${left})` : `${mine} · 친구 경기 관전 중 (${left})`;
        if (pick && pick.el) label = `응원하던 [${pick.n}] 탈락! 다음에 또 맞혀 봐요 (${left})`;
        else if (pick) label = watched && watched.id !== pick.id ? `[${watched.n}] 관전 중 · 우승 예상 [${pick.n}] (${left})` : `[${pick.n}] 우승 예상! 끝까지 응원해요 (${left})`;
        if (me.dw) label = `짝이 버티고 있어요! ${me.dw > 1 ? `${me.dw}초 뒤` : '곧'} 다시 나와요`;
        if (me.cb && me.dw) label = `퀴즈를 맞히면 바로 나와요! (${me.dw}초 뒤에는 그냥 나와요)`;
        else if (me.cb) label = '아직 끝이 아니에요! 퀴즈를 맞히면 다시 나와요!';
        setStuText('spTxt', el.spectateText, label);
        el.btnSpectateNext.classList.toggle('hidden', !!me.dw);
        const cheer = quizEnabled && !me.cb && (snap.ra ?? alive) > 1;
        const wait = me.qc > 0;
        el.btnCheer.classList.toggle('hidden', !cheer);
        el.btnCheer.disabled = wait || !!me.sb;
        setStuText('chT', el.cheerText, wait ? `응원 퀴즈 ${me.qc}초 뒤` : '응원 퀴즈로 보급품 보내기');
      }
      updateGuess(me, pl);
    } else if (snap.tw) {
      const tw = snap.tw;
      if (stuHudCache.twK !== tw.k) {
        stuHudCache.twK = tw.k;
        el.teamBoard.querySelectorAll('.tm-ico use').forEach((u) => u.setAttribute('href', tw.k === 'star' ? '#i-star' : (tw.k === 'zone' ? '#i-flag' : '#i-ko')));
      }
      const pct = tw.k === 'zone' ? '%' : '';
      setStuText('twB', el.teamB, tw.b + pct);
      setStuText('twR', el.teamR, tw.r + pct);
      setStuText('twT', el.teamTimer, formatTime(snap.tl));
      const myTm = me ? me.tm : 0;
      const goal = tw.ct
        ? `${tw.ct === myTm ? '지켜요!' : '막아요!'} ${tw.cs}초`
        : (tw.k === 'star' ? `별 ${tw.g}개 모으기` : tw.k === 'zone' ? (tw.w ? '경기 끝!' : tw.ot ? `연장전! ${tw.ot}초` : (tw.fp ? '막판! 점령 속도 1.5배' : '거점 100% 먼저 점령')) : (tw.fp ? `막판! 한 번에 ${tw.fp}점` : `${tw.g}점이면 막판`));
      setStuText('twG', el.teamGoal, goal);
      window.Starlight.ZoneUi.race(el.teamBoard, tw, myTm);
      const goalCls = tw.ct || tw.fp || tw.ot ? 'countdown-pill' : 'team-goal';
      if (stuHudCache.twC !== goalCls) { stuHudCache.twC = goalCls; el.teamGoal.className = goalCls; }
      if (stuHudCache.twMy !== myTm) {
        stuHudCache.twMy = myTm;
        el.teamBoard.classList.toggle('my-blue', myTm === 1);
        el.teamBoard.classList.toggle('my-red', myTm === 2);
      }
      const hot = tw.ct || snap.tl <= 30;
      Audio.setBgmRate(hot ? 1.08 : 1.0);
      Audio.setBgmIntensity(hot ? 'intense' : 'royale');
    } else if (snap.b) {
      setStuText('stg', el.stageBadge, `${snap.stg}단계`);
      setStuText('bt', el.bossTitle, snap.b.spec.name);
      if (stuHudCache.ph !== snap.b.ph) { stuHudCache.ph = snap.b.ph; el.bossPhase.dataset.n = snap.b.ph; }
      const bossSrc = window.Starlight.Sprites.getBossPath(snap.b.spec.id);
      if (stuHudCache.bossSrc !== bossSrc) { stuHudCache.bossSrc = bossSrc; el.bossImg.src = bossSrc; }
      setStuText('tl', el.timer, formatTime(snap.tl));
      const hpRatio = snap.b.hp / Math.max(1, snap.b.mhp);
      const pctStr = `${Math.round(Math.max(0, hpRatio * 1000)) / 10}%`;
      setStuWidth('bhpW', el.bossHpFill, pctStr);
      setStuText('bhpT', el.bossHpText, `${snap.b.hp.toLocaleString()} / ${snap.b.mhp.toLocaleString()}`);
      if (stuLastBossHp !== null && snap.b.hp < stuLastBossHp && el.bossHpFill.parentElement) {
        const track = el.bossHpFill.parentElement;
        track.classList.add('jolt');
        clearTimeout(stuBossJoltTimer);
        stuBossJoltTimer = setTimeout(() => track.classList.remove('jolt'), 120);
      }
      stuLastBossHp = snap.b.hp;
      if (el.classFever) {
        const showCf = !!(snap.cf && snap.cf[1] > 0);
        el.classFever.classList.toggle('hidden', !showCf);
        if (showCf) {
          const cfPct = `${Math.min(100, Math.round((snap.cf[0] / snap.cf[1]) * 100))}%`;
          setStuWidth('cfW', el.cfFill, cfPct);
          setStuText('cfT', el.cfText, `${snap.cf[0]}/${snap.cf[1]}`);
        }
      }
      Audio.setBgmRate(hpRatio <= 0.5 || snap.b.ph >= 2 ? 1.08 : 1.0);
      Audio.setBgmIntensity(snap.b.ph >= 3 ? 'intense' : 'battle');
    }

    setStuText('alive', el.alive, `${alive}/${pl.length}`);

    if (snap.bn && (!snap.bn.o || snap.bn.o === myId)) { // o가 있으면 그 학생에게만 보이는 알림
      const changed = stuHudCache.bnT !== snap.bn.t;
      if (stuHudCache.bnHide !== false) { stuHudCache.bnHide = false; el.banner.classList.remove('hidden'); }
      setStuText('bnT', el.banner, snap.bn.t);
      if (stuHudCache.bnC !== snap.bn.c) { stuHudCache.bnC = snap.bn.c; el.banner.style.outlineColor = snap.bn.c; }
      if (changed) {
        el.banner.style.animation = 'none';
        void el.banner.offsetWidth;
        el.banner.style.animation = '';
      }
    } else if (stuHudCache.bnHide !== true) {
      stuHudCache.bnHide = true;
      el.banner.classList.add('hidden');
    }

    if (!me) return;
    const isDeg = !!snap.angDeg;
    const ammoVal = isDeg ? (me.am || 0) / 100 : (me.am || 0);
    const myHpStr = `${Math.round(Math.max(0, (me.hp / Math.max(1, me.mhp)) * 1000)) / 10}%`;
    setStuWidth('hpW', el.hpFill, myHpStr);
    setStuText('hpT', el.hpText, `${me.hp} / ${me.mhp}`);

    const healing = !!me.rg && !me.tr && !me.el;
    if (stuHudCache.heal !== healing) {
      stuHudCache.heal = healing;
      el.hpFill.classList.toggle('healing', healing);
      if (healing) Audio.playRegenPulse();
    }

    if (el.buffBar) {
      const pills = [];
      if (healing) pills.push(`<span class="buff-pill buff-heal">${icon('heart')}체력 회복 중</span>`);
      if ((me.spb || 0) > 0) {
        const s = me.spb / 10;
        pills.push(`<span class="buff-pill buff-speed${s <= 2 ? ' low' : ''}">${icon('speed')}빨라짐 ${s.toFixed(1)}초</span>`);
      }
      if ((me.sh || 0) > 0 && !(snap.cd > 0)) { // 시작을 세는 동안은 지도 설명 글씨를 가리지 않게 숨긴다
        const s = me.sh / 10;
        pills.push(`<span class="buff-pill buff-shield${s <= 2 ? ' low' : ''}">${icon('shield')}방패 ${s.toFixed(1)}초</span>`);
      }
      if ((me.bz || 0) > 0) {
        const s = me.bz / 10;
        pills.unshift(`<span class="buff-pill buff-blitz">${icon('shot')}별빛 난사 ${s.toFixed(1)}초</span>`);
      }
      if ((me.frb || 0) > 0) {
        const s = me.frb / 10;
        pills.push(`<span class="buff-pill buff-fury${s <= 2 ? ' low' : ''}">${icon('power')}힘셈 ${s.toFixed(1)}초</span>`);
      }
      const buffHtml = pills.join('');
      const hideBuff = pills.length === 0;
      if (stuHudCache.buffHide !== hideBuff) {
        stuHudCache.buffHide = hideBuff;
        el.buffBar.classList.toggle('hidden', hideBuff);
      }
      if (stuHudCache.buffHtml !== buffHtml) {
        stuHudCache.buffHtml = buffHtml;
        el.buffBar.innerHTML = buffHtml;
      }
    }
    if (stuHudCache.am4 !== !!me.am4) {
      stuHudCache.am4 = !!me.am4;
      el.ammo[3].parentElement.classList.toggle('hidden', !me.am4);
    }
    for (let i = 0; i < (me.am4 ? 4 : 3); i++) {
      setStuWidth(`am${i}`, el.ammo[i], `${Math.round(Math.max(0, Math.min(1, ammoVal - i)) * 100)}%`);
    }
    const superReady = me.sp >= 100 && !me.tr && !me.sb && !me.el;
    if (stuHudCache.supR !== superReady) {
      stuHudCache.supR = superReady;
      el.btnSuper.disabled = !superReady;
      el.btnSuper.classList.toggle('ready', superReady);
      el.btnTouchSuper.disabled = !superReady;
    }
    setStuText('supP', el.superPct, superReady ? '준비!' : `${me.sp}%`);
    if (stuHudCache.supG !== me.sp) {
      stuHudCache.supG = me.sp;
      el.btnSuper.firstElementChild.style.setProperty('--p', me.sp);
      el.btnTouchSuper.style.setProperty('--p', me.sp);
    }
    // 퀴즈 게이지: 기다리는 시간이 새로 시작되면 그 길이를 한 바퀴로 삼는다
    if (me.qc > (stuHudCache.qcNow || 0)) stuHudCache.qcMax = me.qc;
    if (stuHudCache.qcNow !== me.qc) {
      stuHudCache.qcNow = me.qc;
      el.btnQuiz.firstElementChild.style.setProperty('--p', Math.round((1 - me.qc / Math.max(1, stuHudCache.qcMax || 1)) * 100));
    }

    const brFinalLock = isBR && (snap.ra ?? alive) <= 2;
    const holdingStar = (me.gs || 0) > 0;
    const holdingCrown = (me.kg || 0) > 0; // 팀전: 별이나 왕관을 든 채로는 퀴즈 보호막에 숨을 수 없다
    const holding = holdingStar || holdingCrown;
    const qReady = quizEnabled && (me.qc || 0) <= 0 && !me.sb && !brFinalLock && !holding && !me.el;
    if (stuHudCache.qR !== qReady) {
      stuHudCache.qR = qReady;
      el.btnQuiz.disabled = !qReady;
      el.btnQuiz.classList.toggle('ready', qReady);
    }
    const chance = snap.rq > 0;
    if (stuHudCache.rq !== chance) {
      stuHudCache.rq = chance;
      el.btnQuiz.classList.toggle('chance', chance);
      setStuText('qNm', el.quizName, chance ? '역전 찬스!' : '퀴즈');
      if (activePQ) setQuizChance(chance);
    }
    updateQuizTip(me, snap, qReady && !chance && !activePQ && !practice, isBR, snap.gm === 'team');
    setStuText('qCd', el.quizCd, brFinalLock ? '결승전' : (holdingCrown ? '왕관 보유 중' : (holdingStar ? '별 보유 중' : me.sb ? '풀이 중' : (qReady ? '열기!' : (me.el ? '잠시 뒤' : `${me.qc || 0}초`)))));
  }

  // 퀴즈를 풀 수 있는데 안 풀고 있으면 좋은 점을 말풍선으로 가끔 알려 준다. 갇혔을 때는 바로 알려 준다
  const TIP = { first: 8, show: 5, gap: 25, trapped: 1.2 };
  const tip = { ready: 0, next: TIP.first, until: 0, n: 0, last: 0 };
  function quizTipText(me, snap, isBR, isTeam) {
    const low = me.hp < me.mhp * 0.5;
    if (isBR) return low ? '체력이 40% 차요!' : ['파워 스타 +1!', '최대 체력이 늘어요!', '방패나 빨라지는 힘을 받아요!'][tip.n % 3];
    if (me.tr) return '바로 풀려나요!';
    if (!isTeam && (snap.pl || []).some((p) => p.tr)) return '갇힌 친구를 구해요!';
    if (low) return isTeam ? '체력이 40% 차요!' : '체력이 20% 차요!';
    const list = isTeam ? ['발이 빨라져요!'] : ['내 공격이 세져요!', '피버가 차요! 다 차면 모두 난사!'];
    list.push('3번 이어서 맞히면 별조각!', '푸는 동안엔 다치지 않아요!');
    if (me.sp < 100) list.unshift('궁극기가 바로 100%!');
    return list[tip.n % list.length];
  }
  function updateQuizTip(me, snap, open, isBR, isTeam) {
    const now = performance.now() / 1000;
    const dt = Math.min(0.5, now - tip.last);
    tip.last = now;
    if (!open) { tip.ready = 0; tip.next = TIP.first; tip.until = 0; } // 풀었거나 아직 못 푸는 때면 처음부터 다시 센다
    else tip.ready += dt;
    const quiet = (snap.bn && (!snap.bn.o || snap.bn.o === myId)) || snap.cd > 0; // 피하라는 알림이 떠 있을 때는 새로 띄우지 않는다
    if (open && me.tr && !tip.trapped) tip.next = Math.min(tip.next, tip.ready + TIP.trapped);
    tip.trapped = !!me.tr;
    if (open && !quiet && now > tip.until && tip.ready >= tip.next) {
      el.quizTip.lastElementChild.textContent = quizTipText(me, snap, isBR, isTeam);
      tip.n++;
      tip.until = now + TIP.show;
      tip.next = tip.ready + TIP.show + TIP.gap;
    }
    const on = open && now < tip.until;
    if (stuHudCache.tip !== on) { stuHudCache.tip = on; el.quizTip.classList.toggle('hidden', !on); }
  }

  // ===== 버튼 & 입력 =====
  el.teamBtn.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    send({ type: 'pick_team', team: el.teamBtn.dataset.to });
  });

  el.btnJoin.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    if (!connected) return;
    if (!el.nameInput.value.trim()) {
      joinErrorMsg = '먼저 번호와 이름을 써 주세요!';
      updateJoinUi();
      el.nameInput.focus();
      return;
    }
    joinErrorMsg = '';
    sendJoin();
    updateJoinUi();
  });
  el.nameInput.addEventListener('input', () => { joinErrorMsg = ''; updateJoinUi(); });
  el.nameInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    el.nameInput.blur();
    el.btnJoin.click();
  });

  if (el.btnKickedBack) {
    el.btnKickedBack.addEventListener('click', () => location.reload());
  }

  el.btnPractice.addEventListener('click', () => { el.btnPractice.blur(); Audio.unlock(); Audio.playClick(); openPractice(); });
  document.getElementById('pg-exit').addEventListener('click', () => { Audio.playClick(); enterLobbyUI(); });

  function toggleFullscreen(btn) {
    if (btn) btn.blur();
    try {
      if (!document.fullscreenElement) {
        (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)?.call(document.documentElement);
      } else {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      }
    } catch (e) { /* ignore */ }
  }
  if (el.btnFullLobby) el.btnFullLobby.addEventListener('click', () => toggleFullscreen(el.btnFullLobby));
  if (el.btnFullHud) el.btnFullHud.addEventListener('click', () => toggleFullscreen(el.btnFullHud));

  function toggleSound(btn) {
    if (btn) btn.blur();
    Audio.unlock();
    soundOn = !soundOn;
    Audio.setEnabled(soundOn);
    el.btnSoundLobby.classList.toggle('off', !soundOn);
    el.btnSoundLobby.setAttribute('aria-label', soundOn ? '효과음 끄기' : '효과음 켜기');
    el.btnSoundHud.classList.toggle('off', !soundOn);
    el.btnSoundHud.setAttribute('aria-label', soundOn ? '효과음 끄기' : '효과음 켜기');
  }
  el.btnSoundLobby.addEventListener('click', () => toggleSound(el.btnSoundLobby));
  el.btnSoundHud.addEventListener('click', () => toggleSound(el.btnSoundHud));

  function toggleBgm(btn) {
    if (btn) btn.blur();
    Audio.unlock();
    bgmOn = !bgmOn;
    Audio.setBgmEnabled(bgmOn);
    if (bgmOn && latestSnap && latestSnap.st === 'playing') {
      Audio.startBgm(latestSnap.gm === 'raid' ? 'battle' : 'royale');
    }
    el.btnBgmLobby.classList.toggle('off', !bgmOn);
    el.btnBgmLobby.setAttribute('aria-label', bgmOn ? '배경 음악 끄기' : '배경 음악 켜기');
    el.btnBgmHud.classList.toggle('off', !bgmOn);
    el.btnBgmHud.setAttribute('aria-label', bgmOn ? '배경 음악 끄기' : '배경 음악 켜기');
  }
  el.btnBgmLobby.addEventListener('click', () => toggleBgm(el.btnBgmLobby));
  el.btnBgmHud.addEventListener('click', () => toggleBgm(el.btnBgmHud));

  el.btnCheer.addEventListener('click', () => { el.btnCheer.blur(); send({ type: 'open_personal_quiz' }); });
  el.btnSpectateNext.addEventListener('click', () => {
    el.btnSpectateNext.blur();
    Audio.playClick();
    if (!latestSnap || !latestSnap.pl) return;
    const survivors = latestSnap.pl.filter((p) => !p.el);
    if (survivors.length === 0) return;
    const curIdx = survivors.findIndex((p) => p.id === renderer.spectateTargetId);
    const next = survivors[(curIdx + 1) % survivors.length];
    renderer.spectateTargetId = next.id;
  });

  // ===== 감정 표현: T나 단추로 펼치고, 1~6이나 그림을 눌러 보낸다 =====
  el.btnEmote.insertAdjacentHTML('afterbegin', window.Starlight.Emotes.LIST[0].svg);
  el.emotePick.innerHTML = window.Starlight.Emotes.LIST.map((e, i) => `<button data-i="${i}" aria-label="${e.name}">${e.svg}<span class="sl-ink">${e.name}</span><kbd class="g-key">${i + 1}</kbd></button>`).join('');
  let emoteClose = 0;
  function showEmotes(on) {
    clearTimeout(emoteClose);
    if (on) emoteClose = setTimeout(() => showEmotes(false), 6000); // 펼쳐 두고 잊으면 저절로 닫힌다
    el.emotePick.classList.toggle('hidden', !on);
    el.btnEmote.setAttribute('aria-expanded', String(on));
  }
  function toggleEmotes() {
    if (el.btnEmote.classList.contains('hidden') || performance.now() - emoteSent < EMOTE_GAP) return;
    showEmotes(el.emotePick.classList.contains('hidden'));
  }
  function sendEmote(i) {
    showEmotes(false);
    if (performance.now() - emoteSent < EMOTE_GAP) return;
    emoteSent = performance.now();
    send({ type: 'emote', kind: i });
    Audio.playClick();
    el.btnEmote.classList.add('wait');
    setTimeout(() => el.btnEmote.classList.remove('wait'), EMOTE_GAP);
  }
  el.btnEmote.addEventListener('click', () => { el.btnEmote.blur(); toggleEmotes(); });
  el.emotePick.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) { b.blur(); sendEmote(Number(b.dataset.i)); }
  });

  if (el.btnPassport && el.passportModal) {
    el.btnPassport.addEventListener('click', () => {
      Audio.unlock(); Audio.playClick();
      renderPassportModal();
      el.passportModal.classList.remove('hidden');
    });
    el.btnClosePassport.addEventListener('click', () => {
      Audio.playClick();
      el.passportModal.classList.add('hidden');
    });
    el.passportModal.addEventListener('click', (e) => {
      if (e.target === el.passportModal) el.passportModal.classList.add('hidden');
    });
    el.psTitles.addEventListener('click', (e) => {
      const b = e.target.closest('.ps-title-btn');
      if (!b || b.disabled) return;
      Audio.playClick();
      const t = b.dataset.title || '';
      passport.equippedTitle = passport.equippedTitle === t ? '' : t;
      savePassport();
      syncPassportBadges();
      renderPassportModal();
      if (joined) send({ type: 'set_title', title: passport.equippedTitle });
    });
  }

  // ===== 자동 조준 (고르는 규칙은 js/auto_aim.js) =====
  function setAutoAim(on, save = true) {
    autoAim = on;
    if (!on) AutoAim.reset();
    el.btnAim.classList.toggle('ready', on);
    el.btnAim.setAttribute('aria-pressed', String(on));
    el.aimState.textContent = on ? '켜짐' : '꺼짐';
    if (save) try { localStorage.setItem(AUTO_AIM_KEY, on ? '1' : '0'); } catch (e) { /* 이번 판에만 쓴다 */ }
  }
  // 자동 조준이 볼 것들. 아직 경기 화면이 아니면 null
  function aimView(superToo) {
    const snap = latestSnap, map = renderer.mapInfo;
    const me = snap && (snap.pl || []).find((p) => p.id === myId);
    const pos = renderer.interpPlayers.get(myId);
    if (!me || !pos || !map || me.el || me.tr) return null;
    const char = getCharacterById(me.ch);
    const range = window.Starlight.Supers.reach(char, snap.gm === 'team') * (1 + (me.rx || 0) / 100);
    const crates = new Set((snap.cr || []).map((c) => c[1] * map.cols + c[0]));
    return {
      snap, me, char, x: pos.x, y: pos.y, tileSize: map.tileSize, shot: map.shot || 1,
      range: superToo ? Math.max(range, char.superRange) : range,
      solid: (c, r) => !map.grid[r] || map.grid[r][c] === undefined || map.grid[r][c] === 1 || crates.has(r * map.cols + c),
      visible: (p) => renderer._isPlayerVisible(p, renderer.interpPlayers.get(p.id) || p, snap, true)
    };
  }
  setAutoAim(autoAim, false);

  // ===== 자동 조준과 직접 조준 =====
  // 조준선이 가리키는 쪽으로 나간다. 커서를 움직이면 조준선이 커서를 따라가고, 가만히 두면 자동 조준으로 돌아온다
  // 터치 단추는 짧게 누르면 자동 조준, 누른 채 끌면 직접 조준이다. 빈 화면을 끌어도 직접 조준이다
  // 끄는 동안 조준선이 보이고 손을 떼면 나간다. 내 캐릭터(손가락은 처음 누른 자리)로 되돌아와서 떼면 쏘지 않는다
  // 공격을 끌지 않고 계속 누르고 있으면 자동 조준으로 이어서 쏜다
  const PRESS = { move: 18, hold: 220, back: 60, fire: 450 }; // 끈 것으로 보는 거리(px), 궁극기 키를 누르며 커서로 겨누기까지(밀리초), 취소되는 거리, 이어 쏘기까지(밀리초)
  const SWIPE = { move: 12, firing: 34, back: 20, full: 134 }; // 손가락: 끈 것으로 보는 거리(px), 이어 쏘는 중일 때, 취소되는 거리, 가장 멀리 겨누는 거리
  const CURSOR = { move: 30, rest: 1500 }; // 겨누려고 움직인 것으로 보는 거리(px), 자동 조준으로 돌아오기까지(밀리초)
  function byCursor() {
    if (input.byTouch || performance.now() - input.cursorAt > CURSOR.rest) return false;
    aimByHand();
    return input.aimDist >= PRESS.back;
  }
  function pressStart(id, sup, manual = false) {
    if (press || !isPlayingLive()) return;
    press = { id, sup, manual, back: false, x: input.mouseX, y: input.mouseY, t: performance.now() };
    input.manualUntil = 0;
  }
  function pressManual() {
    press.manual = true;
    input.fire = false;
  }
  function pressEnd(id) {
    if (!press || press.id !== id) return;
    if (press.manual) aimByHand(); // 손을 뗀 자리로 한 번 더 셈한다
    const p = press, wasFiring = input.fire;
    press = null;
    input.fire = !!keys.KeyJ;
    if (!isPlayingLive()) return;
    if (p.manual) {
      if (p.back) return;
      if (p.sup) input.superReq = input.superAt = true;
      else input.shot = 2;
      input.manualUntil = performance.now() + (p.sup ? 1700 : 350); // 레이저처럼 이어지는 궁극기는 끝까지 직접 겨눈다
    } else {
      input.cursorAt = 0; // 자동으로 쏜 것이 끝까지 그 상대를 따라가게 한다
      if (p.sup) input.superReq = true;
      else if (!wasFiring) input.shot = 1;
    }
    sendInput();
  }
  // 커서나 손가락이 가리키는 쪽
  function aimByHand() {
    const me = renderer.interpPlayers.get(myId);
    if (input.byTouch) {
      input.aimAngle = input.touchAngle;
      input.aimDist = input.touchDist;
    } else if (me) {
      const world = renderer.screenToWorld(input.mouseX, input.mouseY);
      input.aimAngle = Math.atan2(world.y - me.y, world.x - me.x);
      input.aimDist = Math.hypot(world.x - me.x, world.y - me.y);
      if (press) press.back = input.aimDist < PRESS.back;
    }
  }
  // 화면에 그리는 조준선. 입력은 0.06초마다 보내지만 선은 장면마다 움직인다
  // 커서와 끄는 손가락은 바로 따라가고, 자동 조준과 방향키는 약 0.1초 동안 돌아간다. 탄은 언제나 input의 정확한 방향으로 나간다
  const line = { angle: 0, dist: 280, snap: false }; // snap: 쏘는 순간 선도 탄이 나가는 쪽에 바로 맞춘다
  function moveLine(dt) {
    const me = renderer.interpPlayers.get(myId);
    if (input.hand) aimByHand();
    let angle = input.aimAngle, dist = input.aimDist;
    if (input.aimAt && me && !line.snap) {
      // 내가 움직이는 만큼도 장면마다 다시 셈한다
      const dx = input.aimAt.x - me.x, dy = input.aimAt.y - me.y, d = Math.hypot(dx, dy);
      if (d > 24) { angle = Math.atan2(dy, dx); dist = d; }
    }
    const now = line.snap || (input.hand && (!input.byTouch || (press && press.manual)));
    const k = now ? 1 : 1 - Math.exp(-dt / 0.035);
    line.angle += Math.atan2(Math.sin(angle - line.angle), Math.cos(angle - line.angle)) * k;
    line.dist += (dist - line.dist) * k;
    line.snap = false;
  }
  el.btnAim.addEventListener('click', () => { el.btnAim.blur(); Audio.playClick(); setAutoAim(!autoAim); });

  el.btnSuper.addEventListener('click', () => { el.btnSuper.blur(); input.superReq = true; });
  el.btnQuiz.addEventListener('click', () => { el.btnQuiz.blur(); send({ type: 'open_personal_quiz' }); });

  document.querySelectorAll('[data-vote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Audio.playClick();
      myVote = btn.dataset.vote;
      document.querySelectorAll('[data-vote]').forEach((b) => b.classList.toggle('voted', b.dataset.vote === myVote));
      send({ type: 'vote_upgrade', upgradeId: myVote });
    });
  });

  // 이동 키는 누르고 떼는 순간 바로 서버에 보낸다 (정기 전송을 기다리지 않아 반응이 빠르다)
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
  // 방향키는 누른 쪽으로 쏜다. 두 개를 함께 누르면 대각선
  const ARROW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const ARROW_WAIT = 40; // 두 키를 똑같이 누르거나 떼기는 어려우니 이만큼 기다렸다가 방향을 정한다(밀리초)
  function arrowDir() {
    const x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), y = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
    return x || y ? Math.atan2(y, x) : arrow.angle;
  }
  function arrowDown() {
    if (!arrow.at) {
      arrow.at = performance.now();
      arrow.sent = false;
      setTimeout(sendInput, ARROW_WAIT + 1); // 정기 전송을 기다리지 않는다
    }
    arrow.angle = arrowDir();
    arrow.turnAt = 0;
    input.cursorAt = 0;
  }
  function arrowUp() {
    if (!arrow.at) return;
    const now = performance.now();
    if ([...ARROW_KEYS].some((k) => keys[k])) { arrow.turnAt = now; return; }
    arrow.at = arrow.turnAt = 0;
    arrow.until = now + 350; // 이어 나가는 탄이 끝날 때까지
    arrow.tap = !arrow.sent && isPlayingLive();
    if (arrow.tap) sendInput();
  }
  const isPlayingLive = () => (joined || practice) && latestSnap && latestSnap.st === 'playing'
    && !activePQ && !activeGQ && !CardScene.isOpen
    && (!el.passportModal || el.passportModal.classList.contains('hidden'))
    && el.lobby.classList.contains('hidden')
    && el.pauseModal.classList.contains('hidden')
    && el.bossIntroModal.classList.contains('hidden')
    && el.voteModal.classList.contains('hidden')
    && el.resModal.classList.contains('hidden');

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    if (MOVE_KEYS.has(e.code) || ARROW_KEYS.has(e.code)) {
      if (ARROW_KEYS.has(e.code)) e.preventDefault();
      // 키보드 조작이 들어오면 터치스크린 크롬북을 데스크톱 HUD로 자연스럽게 복귀
      if (input.usingTouch) setTouchMode(false);
    }
    const newMove = MOVE_KEYS.has(e.code) && !keys[e.code];
    keys[e.code] = true;
    if (newMove) sendInput();
    if (activePQ && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
      const idx = Number(e.code.slice(5)) - 1;
      send({ type: 'answer_personal_quiz', quizId: activePQ.quizId, choiceIdx: idx });
      return;
    }
    if (activeGQ && !gqAnswered && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
      const idx = Number(e.code.slice(5)) - 1;
      el.gqChoices.querySelectorAll('.quiz-choice-btn')[idx]?.click();
      return;
    }
    if (!isPlayingLive()) return;
    if (/^Digit[1-6]$/.test(e.code) && !el.emotePick.classList.contains('hidden')) {
      sendEmote(Number(e.code.slice(5)) - 1);
      return;
    }
    if (ARROW_KEYS.has(e.code)) {
      if (!e.repeat) arrowDown();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) pressStart('space', true);
    } else if (e.code === 'KeyQ' && !e.repeat) {
      if (!practice) send({ type: 'open_personal_quiz' });
    } else if (e.code === 'KeyJ') {
      input.fire = true; // 트랙패드를 누르며 움직이기 어려운 크롬북용 공격 키
      if (!e.repeat) sendInput();
    } else if (e.code === 'KeyE' && !e.repeat) {
      const view = autoAim && aimView();
      if (view) AutoAim.next(view);
    } else if (e.code === 'KeyR' && !e.repeat) {
      setAutoAim(!autoAim);
    } else if (e.code === 'KeyT' && !e.repeat) {
      toggleEmotes();
    }
  });
  window.addEventListener('keyup', (e) => {
    const wasMove = MOVE_KEYS.has(e.code) && keys[e.code];
    keys[e.code] = false;
    if (wasMove) sendInput();
    if (e.code === 'KeyJ') { input.fire = false; input.cursorAt = 0; }
    else if (e.code === 'Space') pressEnd('space');
    else if (ARROW_KEYS.has(e.code)) arrowUp();
  });
  window.addEventListener('blur', clearHeldInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearHeldInputs(); });

  window.addEventListener('mousemove', (e) => {
    const now = performance.now();
    if (now - input.movedAt > 400) { input.fromX = input.mouseX; input.fromY = input.mouseY; } // 누를 때 흔들린 것은 세지 않는다
    input.movedAt = now;
    if (Math.hypot(e.clientX - input.fromX, e.clientY - input.fromY) > CURSOR.move) input.cursorAt = now;
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    input.byTouch = false;
    // 궁극기 키는 짧게 누르는 사이에 커서가 흔들려도 자동으로 쓰도록 조금 기다린다
    if (press && !press.manual && Math.hypot(e.clientX - press.x, e.clientY - press.y) > PRESS.move
      && (press.id !== 'space' || performance.now() - press.t > PRESS.hold)) pressManual();
  });
  canvas.addEventListener('mousedown', (e) => {
    Audio.unlock();
    input.byTouch = false;
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    if (e.button === 0) {
      if (autoAim) {
        const view = aimView(), at = renderer.screenToWorld(e.clientX, e.clientY);
        const picked = view && AutoAim.pickAt(view, at.x, at.y); // 상대를 바로 누르면 그 상대를 자동으로 겨눈다
        pressStart('left', false, !picked && byCursor());
      } else {
        input.fire = true; // 자동 조준을 끄면 누르는 동안 커서 쪽으로 이어서 쏜다
        sendInput();
      }
    }
    else if (e.button === 2) pressStart('right', true, true);
  });
  canvas.addEventListener('touchstart', (e) => {
    // 터치스크린 크롬북에서 실제로 화면을 터치한 학생에게만 가상 조이스틱·공격 버튼 표시
    if (!input.usingTouch && isPlayingLive()) setTouchMode(true);
    if (e.targetTouches.length === 1) swipeFrom(e);
  }, { passive: true });
  // 빈 화면을 끌었다 놓으면 끈 쪽으로 쏜다. 끌지 않고 톡 누른 것은 마우스 클릭과 똑같이 다룬다
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!press && swipeLen(e) > SWIPE.move) { input.byTouch = true; pressStart('swipe', false, true); }
    if (press && press.id === 'swipe') swipeAim(e);
  }, { passive: false });
  canvas.addEventListener('touchend', () => pressEnd('swipe'));
  canvas.addEventListener('touchcancel', () => dropPress('swipe'));
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) { pressEnd('left'); input.fire = !!keys.KeyJ; }
    else if (e.button === 2) pressEnd('right');
  });
  // 오른쪽 클릭 메뉴와 그림 끌기는 게임 화면에서 막는다 (이름 칸은 그대로)
  document.addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  document.addEventListener('dragstart', (e) => e.preventDefault());

  // 터치 가상 조이스틱
  let joyId = null;
  el.touchJoy.addEventListener('touchstart', (e) => {
    e.preventDefault(); Audio.unlock(); input.byTouch = true;
    const t = e.changedTouches[0]; joyId = t.identifier; moveJoy(t.clientX, t.clientY);
  }, { passive: false });
  el.touchJoy.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joyId) moveJoy(t.clientX, t.clientY);
  }, { passive: false });
  function resetJoy() { joyId = null; input.touchX = 0; input.touchY = 0; el.joyKnob.style.transform = 'translate(-50%, -50%)'; sendInput(); }
  el.touchJoy.addEventListener('touchend', resetJoy);
  el.touchJoy.addEventListener('touchcancel', resetJoy);
  function moveJoy(cx, cy) {
    const r = el.touchJoy.getBoundingClientRect();
    const maxR = r.width * 0.36;
    let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    input.touchX = dx / maxR; input.touchY = dy / maxR;
    el.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  // 공격·궁극기 단추: 짧게 누르면 자동 조준, 누른 채 끌면 끄는 쪽을 직접 겨눈다. 방향은 처음 누른 자리에서 잰다
  function swipeFrom(e) { const t = e.targetTouches[0]; e.currentTarget._from = { x: t.clientX, y: t.clientY }; }
  function swipeLen(e) {
    const t = e.targetTouches[0], from = e.currentTarget._from;
    return t && from ? Math.hypot(t.clientX - from.x, t.clientY - from.y) : 0;
  }
  function swipeAim(e) {
    const t = e.targetTouches[0], from = e.currentTarget._from, d = swipeLen(e);
    if (!t || !from) return;
    if (!press.manual) {
      if (d < (input.fire ? SWIPE.firing : SWIPE.move)) return; // 이어 쏘는 동안 손가락이 조금 밀린 것은 세지 않는다
      pressManual();
    }
    press.back = d < SWIPE.back;
    if (press.back) return;
    input.touchAngle = Math.atan2(t.clientY - from.y, t.clientX - from.x);
    input.touchDist = Math.min(1, d / SWIPE.full) * (press.sup ? 560 : 460);
  }
  function dropPress(id) { if (press && press.id === id) { press = null; input.fire = !!keys.KeyJ; } }
  for (const [btn, id] of [[el.btnTouchFire, 'fire'], [el.btnTouchSuper, 'super']]) {
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault(); Audio.unlock();
      input.byTouch = true; input.touchDist = 280;
      swipeFrom(e);
      pressStart(id, id === 'super');
    }, { passive: false });
    btn.addEventListener('touchmove', (e) => { e.preventDefault(); if (press && press.id === id) swipeAim(e); }, { passive: false });
    btn.addEventListener('touchend', () => pressEnd(id));
    btn.addEventListener('touchcancel', () => dropPress(id));
  }

  window.addEventListener('resize', () => {
    renderer.resize();
    el.hud.style.setProperty('--mm', `${renderer.minimapBottom()}px`);
  });

  // ===== 쏘는 모습 먼저 보여 주기 =====
  // 서버의 답을 기다리지 않고 소리·불빛·동작을 바로 낸다. 탄이 나가고 맞는 것은 언제나 서버가 정한다
  const SHOT = { keep: 700, ack: 1200 }; // 못 쏜 한 발을 기억하는 시간(서버의 SHOT_KEEP), 서버의 답을 기다리는 시간(밀리초)
  let shots = [];      // 먼저 보여 줬지만 아직 서버의 답이 오지 않은 공격의 시각
  let gunReadyAt = 0;  // 다음 공격을 할 수 있는 때
  let wantShot = null; // 아직 나가지 않은 한 발 { angle, until }
  let wasFiring = false;
  let emptyAt = 0;
  // 서버가 내 공격을 알려 오면, 먼저 보여 준 것은 다시 내지 않게 표시한다
  function ackShots(events) {
    for (const ev of events || []) {
      if (ev.k !== 'sfx' || ev.to !== myId || !ev.n.startsWith('shoot_')) continue;
      if (shots.length) { shots.shift(); ev.seen = true; } else line.snap = true;
    }
  }
  function showShot(now, firing) {
    const snap = latestSnap, me = (snap.pl || []).find((p) => p.id === myId);
    const pressed = !!input.shot || (firing && !wasFiring);
    wasFiring = firing;
    if (input.shot) wantShot = { angle: input.aimAngle, until: now + SHOT.keep };
    if (wantShot && now > wantShot.until) wantShot = null;
    while (shots.length && now - shots[0] > SHOT.ack) shots.shift();
    if (!me || (!firing && !wantShot)) return;
    // 갇힘·퀴즈·도약·돌진·궁극기 도중이나 시작 전에는 쏠 수 없다. 별빛 난사는 간격이 달라 서버에 맡긴다
    if (me.el || me.tr || me.sb || me.lt || me.fm || me.bm || me.ln || me.hk || me.bz || snap.cd > 0) return;
    const ammo = (snap.angDeg ? (me.am || 0) / 100 : me.am || 0) - shots.length;
    if (ammo < 1) {
      if (pressed && ammo < 0.75 && now - emptyAt > 250) {
        emptyAt = now;
        if (soundOn) Audio.playEmpty();
        renderer.emptyFlash = 0.4;
        const row = el.ammo[0].parentElement.parentElement;
        row.classList.remove('empty');
        void row.offsetWidth; // 이어서 눌러도 처음부터 다시 흔들리게 한다
        row.classList.add('empty');
      }
      return;
    }
    if (now < gunReadyAt) return;
    gunReadyAt = now + ((renderer.mapInfo && renderer.mapInfo.gap) || 600);
    shots.push(now);
    if (soundOn) Audio.playShoot(me.ch);
    renderer.showMyShot(me.ch, wantShot ? wantShot.angle : input.aimAngle);
    line.snap = true;
    wantShot = null;
  }

  // 16.7Hz(60ms) 경량 정수 입력 전송 + 60fps 렌더 루프
  function sendInput() {
    if (!(joined || practice) || !latestSnap || latestSnap.st !== 'playing') return;
    let kx = 0, ky = 0;
    if (keys.KeyW) ky -= 1;
    if (keys.KeyS) ky += 1;
    if (keys.KeyA) kx -= 1;
    if (keys.KeyD) kx += 1;
    input.mx = Math.abs(input.touchX) > 0.08 ? input.touchX : kx;
    input.my = Math.abs(input.touchY) > 0.08 ? input.touchY : ky;
    input.mx = Math.round(input.mx * 100) / 100;
    input.my = Math.round(input.my * 100) / 100;

    // 지금까지는 이전 방향으로, 이제부터는 새 방향으로 내 캐릭터를 바로 움직인다
    const now = performance.now();
    renderer.predictAdvance(now);
    renderer.setLocalInput(input.mx, input.my);

    if (arrow.turnAt && now - arrow.turnAt >= ARROW_WAIT) { arrow.angle = arrowDir(); arrow.turnAt = 0; }
    const arrowFire = !!arrow.at && now - arrow.at >= ARROW_WAIT && !(press && press.manual);
    if (arrowFire) arrow.sent = true;
    if (arrow.tap) input.shot = 2;
    const byArrow = !(press && press.manual) && (arrowFire || arrow.tap || now < arrow.until);
    const byHand = (press ? press.manual : !input.fire && !input.superReq && byCursor()) || now < input.manualUntil;
    if (press && !press.manual && !press.sup && now - press.t > PRESS.fire) input.fire = true;
    if (input.byTouch && !byHand && !input.fire && Math.hypot(input.mx, input.my) > 0.15) input.touchAngle = Math.atan2(input.my, input.mx);
    aimByHand();
    if (byArrow) { input.aimAngle = arrow.angle; input.aimDist = 280; }
    const view = autoAim && (byArrow || !byHand) ? aimView(input.superReq || (press && press.sup)) : null;
    if (view) view.firing = input.fire || arrowFire || !!input.shot;
    const auto = view && (byArrow ? AutoAim.toward(view, arrow.angle, now) : AutoAim.aim(view, now));
    input.target = auto ? auto.target : null;
    if (auto) { input.aimAngle = auto.angle; input.aimDist = auto.dist; }
    input.aimAt = auto ? { x: view.x + Math.cos(auto.angle) * auto.dist, y: view.y + Math.sin(auto.angle) * auto.dist } : null;
    input.hand = !auto && !byArrow;

    showShot(now, input.fire || arrowFire);

    (practice ? practice.input : send)({
      type: 'input',
      mx: input.mx,
      my: input.my,
      ct: Math.round(now),
      aimDeg: Math.round(input.aimAngle * 57.2957795),
      aimDist: Math.round(input.aimDist),
      fire: input.fire || arrowFire,
      shot: input.shot || undefined,
      superReq: input.superReq,
      superAt: input.superAt || undefined
    });
    input.superReq = input.superAt = false;
    input.shot = 0;
    arrow.tap = false;
  }
  setInterval(sendInput, 60);

  let lastTs = performance.now();
  let lastTimerDomTs = 0;
  // 학급 퀴즈의 남은 시간. 서버는 누가 답할 때만 알려 주므로 그 사이는 화면이 스스로 센다
  function tickGqTimer() {
    if (!gqEndAt) return;
    if (el.gqModal.classList.contains('hidden')) { gqEndAt = 0; return; }
    const left = Math.max(0, (gqEndAt - performance.now()) / 1000);
    el.gqTimerText.textContent = `${Math.ceil(left)}초`;
    el.gqModal.querySelectorAll('.coop-quiz-card, .coop-progress-wrap').forEach((n) => n.classList.toggle('urgent-3s', left <= 3));
  }
  // 화면이 버거우면 그림을 조금 덜 또렷하게 그려 끊김을 줄인다. 글씨 단추(HUD)는 그대로 또렷하다
  const QUALITY = [1, 0.85, 0.7];
  const SLOW_MS = 23;          // 한 장면이 평균 이보다 오래 걸리면 한 단계 낮춘다 (초당 약 43장면)
  let slowSum = 0, slowN = 0, qualityNo = 0;
  function watchSpeed(ms) {
    if (ms > 250 || document.hidden || qualityNo >= QUALITY.length - 1) { slowSum = slowN = 0; return; } // 다른 창을 보고 온 것은 세지 않는다
    slowSum += ms;
    if (++slowN < 90) return;
    if (slowSum / slowN > SLOW_MS) renderer.setQuality(QUALITY[++qualityNo]);
    slowSum = slowN = 0;
  }
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    const gap = ts - lastTs;
    lastTs = ts;
    const canDom = ts - lastTimerDomTs >= 100;
    if (activePQ) {
      pqTimer = Math.max(0, pqTimer - dt);
      if (canDom) {
        el.pqTimerFill.style.width = `${Math.round((pqTimer / (activePQ.timeLimit || 14)) * 100)}%`;
        const isUrg = pqTimer <= 3.0;
        const pqCard = el.pqModal.querySelector('.quiz-card');
        const pqTrack = el.pqTimerFill.parentElement;
        if (pqCard) pqCard.classList.toggle('urgent-3s', isUrg);
        if (pqTrack) pqTrack.classList.toggle('urgent-3s', isUrg);
      }
    }
    if (bossIntroTimeLeft > 0) {
      bossIntroTimeLeft = Math.max(0, bossIntroTimeLeft - dt);
      if (canDom) {
        const txt = el.bossIntroCard.querySelector('#bi-countdown-text');
        if (txt) txt.textContent = `${Math.max(1, Math.ceil(bossIntroTimeLeft))}초 후 전투 시작!`;
      }
    }
    if (canDom) tickGqTimer();
    if (canDom && (activePQ || gqEndAt || bossIntroTimeLeft > 0)) lastTimerDomTs = ts;
    // 화면이 로비·결과·카드·보스 인트로로 완전히 가려졌을 때는 숨겨진 캔버스 60fps 렌더를 쉬어 크롬북 CPU·배터리 절약
    const canvasVisible = el.lobby.classList.contains('hidden')
      && el.resModal.classList.contains('hidden')
      && el.bossIntroModal.classList.contains('hidden')
      && !CardScene.isOpen
      && !MatchScene.covers;
    if (canvasVisible) {
      if (latestSnap && latestSnap.st === 'playing') watchSpeed(gap);
      moveLine(dt);
      renderer.render(latestSnap, dt, { angle: line.angle, dist: line.dist, target: input.target, hand: press && press.manual ? (press.back ? 'back' : press.sup ? 'super' : 'fire') : null });
    }
    requestAnimationFrame(frame);
  }

  renderChars();
  renderCharDetail();
  updateJoinUi();
  connect();
  requestAnimationFrame(frame);
})();
