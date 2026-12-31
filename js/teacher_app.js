// 별빛 아레나 — 교사 전자칠판 대시보드 & 전체 중계 컨트롤러
(() => {
  const { CONFIG, Audio, QRCode, MPRenderer } = window.Starlight;

  const canvas = document.getElementById('spectate-canvas');
  const renderer = new MPRenderer(canvas, { spectateMode: true });

  const BACKUP_KEY = 'starlight_teacher_quiz_backup_v1';
  const CLASS_LOG_KEY = 'starlight_class_log_v1';
  const PIN_SESSION_KEY = 'starlight_teacher_pin_session';
  const MUTATOR_LABELS = {
    none: '',
    super_fest: '⚡ 궁극기 대축제',
    quiz_rush: '📚 퀴즈 집중 수업',
    loot_rain: '🌟 보물 폭우',
    random_terrain: '🧊 랜덤 지형 변이'
  };
  const MAP_LABELS = { auto: '맵 자동', '0': '1번 맵', '1': '2번 맵', '2': '3번 맵' };

  function loadClassLog() {
    try {
      const raw = localStorage.getItem(CLASS_LOG_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object') {
          return {
            clearedBosses: Array.isArray(d.clearedBosses) ? d.clearedBosses : [],
            totalQuizzes: Number(d.totalQuizzes) || 0,
            totalMatches: Number(d.totalMatches) || 0
          };
        }
      }
    } catch (e) { /* ignore */ }
    return { clearedBosses: [], totalQuizzes: 0, totalMatches: 0 };
  }
  const classLog = loadClassLog();
  function saveClassLog() {
    try { localStorage.setItem(CLASS_LOG_KEY, JSON.stringify(classLog)); } catch (e) { /* ignore */ }
  }

  let ws = null;
  let authed = false;
  let latestSnap = null;
  let currentSettings = { gameMode: 'boss_raid', tempo: 'calm', difficulty: 'normal', quizEnabled: true, quizSubject: '전체', coopPassRate: 65, introMode: 'manual', mutator: 'none', mapVariant: 'auto' };
  let serverSubjects = ['전체'];
  let serverQuizzes = [];
  let joinUrl = `${location.origin}`;
  let bossIntroTimeLeft = 0;
  let bossIntroDur = 4.5;
  let soundOn = true;
  let gqEndAt = 0; // 학급 퀴즈가 끝나는 시각. 0이면 세지 않는다
  let bgmOn = true; // 교사 전자칠판 기본값: BGM ON + 전체 효과음 ON
  Audio.setRoleProfile('teacher');
  let lastBoardUpdateTs = 0;

  const el = {
    liveBadge: document.getElementById('t-live-badge'),
    bestBadge: document.getElementById('t-best-badge'),
    btnStart: document.getElementById('t-btn-start'),
    btnPause: document.getElementById('t-btn-pause'),
    btnFinish: document.getElementById('t-btn-finish'),
    btnLobby: document.getElementById('t-btn-lobby'),
    btnSound: document.getElementById('t-btn-sound'),
    btnBgm: document.getElementById('t-btn-bgm'),
    btnSettings: document.getElementById('t-btn-settings'),
    matchCtl: document.getElementById('t-match-ctl'),
    lobbyRibbon: document.getElementById('t-lobby-ribbon'),
    matchBoards: document.getElementById('t-match-boards'),
    modeLabel: document.getElementById('t-mode-label'),
    logo: document.querySelector('.th-logo'),
    notice: document.getElementById('t-notice'),

    lobbyView: document.getElementById('t-lobby-view'),
    spectateView: document.getElementById('t-spectate-view'),
    qrCanvas: document.getElementById('qr-canvas'),
    joinUrlBox: document.getElementById('t-join-url'),
    btnCopy: document.getElementById('t-btn-copy'),
    rosterNum: document.getElementById('t-roster-num'),
    scaleHint: document.getElementById('t-scale-hint'),
    rosterGrid: document.getElementById('t-roster-grid'),
    settingsChips: document.getElementById('t-settings-chips'),
    btnModeRaid: document.getElementById('t-mode-raid'),
    btnModeRoyale: document.getElementById('t-mode-royale'),
    btnModeStar: document.getElementById('t-mode-star'),
    btnModeKill: document.getElementById('t-mode-kill'),
    btnModeZone: document.getElementById('t-mode-zone'),
    bossLineup: document.getElementById('t-boss-lineup'),
    btnLock: document.getElementById('t-btn-lock'),
    btnShuffle: document.getElementById('t-btn-shuffle'),
    btnTeamPick: document.getElementById('t-btn-teampick'),
    btnDuo: document.getElementById('t-btn-duo'),
    btnAddBots: document.getElementById('t-btn-add-bots'),
    btnClearBots: document.getElementById('t-btn-clear-bots'),
    btnResetCards: document.getElementById('t-btn-reset-cards'),
    resCards: document.getElementById('t-res-cards'),

    spBossBoard: document.getElementById('sp-boss-board'),
    spRoyaleBoard: document.getElementById('sp-royale-board'),
    spTeamBoard: document.getElementById('sp-team-board'),
    spTeamB: document.getElementById('sp-team-b'),
    spTeamR: document.getElementById('sp-team-r'),
    spTeamTimer: document.getElementById('sp-team-timer'),
    spTeamGoal: document.getElementById('sp-team-goal'),
    spRoyaleAlive: document.getElementById('sp-royale-alive'),
    spRoyaleGas: document.getElementById('sp-royale-gas'),
    spRoyaleTimer: document.getElementById('sp-royale-timer'),
    spStage: document.getElementById('sp-stage-badge'),
    spBossImg: document.getElementById('sp-boss-img'),
    spBossTitle: document.getElementById('sp-boss-title'),
    spBossPhase: document.getElementById('sp-boss-phase'),
    spTimer: document.getElementById('sp-timer'),
    spAlive: document.getElementById('sp-alive'),
    spHpFill: document.getElementById('sp-boss-hp-fill'),
    spHpText: document.getElementById('sp-boss-hp-text'),
    spClassFever: document.getElementById('sp-class-fever'),
    spCfFill: document.getElementById('sp-cf-fill'),
    spCfText: document.getElementById('sp-cf-text'),
    spBanner: document.getElementById('sp-banner'),
    liveBoard: document.getElementById('t-live-board'),
    boardBody: document.getElementById('t-board-body'),
    btnToggleBoard: document.getElementById('t-btn-toggle-board'),

    gqModal: document.getElementById('t-global-quiz-modal'),
    tgqSubject: document.getElementById('tgq-subject'),
    tgqTag: document.getElementById('tgq-tag'),
    tgqProgText: document.getElementById('tgq-progress-text'),
    tgqTimerText: document.getElementById('tgq-timer-text'),
    tgqProgFill: document.getElementById('tgq-progress-fill'),
    tgqQuestion: document.getElementById('tgq-question'),
    tgqChoices: document.getElementById('tgq-choices'),
    tgqFeedback: document.getElementById('tgq-feedback'),

    koBannerOverlay: document.getElementById('ko-banner-overlay'),

    voteModal: document.getElementById('t-vote-modal'),
    tvSub: document.getElementById('tv-sub'),
    tvcPower: document.getElementById('tvc-power'),
    tvcVitality: document.getElementById('tvc-vitality'),
    tvcTime: document.getElementById('tvc-time_super'),
    btnForceNext: document.getElementById('t-btn-force-next'),
    btnVoteFinish: document.getElementById('t-btn-vote-finish'),

    pauseModal: document.getElementById('t-pause-modal'),
    btnResume: document.getElementById('t-btn-resume'),
    btnPauseFinish: document.getElementById('t-btn-pause-finish'),
    btnPauseLobby: document.getElementById('t-btn-pause-lobby'),

    setModal: document.getElementById('t-settings-modal'),
    btnCloseSet: document.getElementById('t-btn-close-set'),
    btnSaveSet: document.getElementById('t-btn-save-set'),
    btnResetRec: document.getElementById('t-btn-reset-rec'),
    tsTempo: document.getElementById('ts-tempo'),
    tsDiff: document.getElementById('ts-diff'),
    tsPassRate: document.getElementById('ts-passrate'),
    tsSubject: document.getElementById('ts-subject'),
    tsQuizOn: document.getElementById('ts-quiz-on'),
    tsIntroMode: document.getElementById('ts-intro-mode'),
    tsMutator: document.getElementById('ts-mutator'),
    tsMapVariant: document.getElementById('ts-map-variant'),
    tsEmotes: document.getElementById('ts-emotes'),
    tsFillBots: document.getElementById('ts-fill-bots'),
    quizCount: document.getElementById('t-quiz-count'),
    quizList: document.getElementById('t-quiz-list'),
    tqSubject: document.getElementById('tq-subject'),
    tqAnswer: document.getElementById('tq-answer'),
    tqQuestion: document.getElementById('tq-question'),
    tqChoices: [
      document.getElementById('tq-c0'),
      document.getElementById('tq-c1'),
      document.getElementById('tq-c2'),
      document.getElementById('tq-c3')
    ],
    btnAddQuiz: document.getElementById('t-btn-add-quiz'),
    btnResetQuiz: document.getElementById('t-btn-reset-quiz'),
    backupStatus: document.getElementById('t-backup-status'),
    btnRestoreBackup: document.getElementById('t-btn-restore-backup'),
    tqBulkText: document.getElementById('tq-bulk-text'),
    btnBulkAdd: document.getElementById('t-btn-bulk-add'),

    pinModal: document.getElementById('t-pin-modal'),
    pinInput: document.getElementById('t-pin-input'),
    pinError: document.getElementById('t-pin-error'),
    btnPinSubmit: document.getElementById('t-btn-pin-submit'),

    resModal: document.getElementById('t-result-modal'),
    resIcon: document.getElementById('t-res-icon'),
    resToday: document.getElementById('t-res-today'),
    resHeroes: document.getElementById('t-res-heroes'),
    resTitle: document.getElementById('t-res-title'),
    resSub: document.getElementById('t-res-sub'),
    resPill: document.getElementById('t-res-pill'),
    resBadges: document.getElementById('t-res-badges'),
    resWeak: document.getElementById('t-res-weak'),
    resWeakList: document.getElementById('t-res-weak-list'),
    btnAgain: document.getElementById('t-btn-again'),
    btnRetry: document.getElementById('t-btn-retry'),
    btnResLobby: document.getElementById('t-btn-res-lobby'),

    bossIntroModal: document.getElementById('boss-intro-modal'),
    bossIntroCard: document.getElementById('boss-intro-card')
  };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const icon = (id) => `<svg class="sl-ico" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const plain = (s) => String(s).replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, '').replace(/ {2,}/g, ' ').trim();

  // 화면 위에 잠깐 떴다 사라지는 알림
  let noticeTimer = 0;
  function notice(text) {
    el.notice.textContent = plain(text);
    el.notice.classList.add('hidden');
    void el.notice.offsetWidth;
    el.notice.classList.remove('hidden');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => el.notice.classList.add('hidden'), 4200);
  }

  function sendHost(cmd, extra = {}) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'host_cmd', cmd, ...extra }));
    }
  }

  function loadQuizBackup() {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function saveQuizBackup(list) {
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(list));
    } catch (e) { /* ignore */ }
    updateBackupStatus();
  }

  function updateBackupStatus() {
    const bk = loadQuizBackup();
    if (bk) {
      el.backupStatus.textContent = `내 브라우저에 ${bk.length}문항 백업됨 (언제든 서버에 복원 가능)`;
      el.btnRestoreBackup.disabled = false;
    } else {
      el.backupStatus.textContent = '아직 백업된 커스텀 퀴즈가 없습니다.';
      el.btnRestoreBackup.disabled = true;
    }
  }

  function submitTeacherPin(pinStr) {
    const pin = String(pinStr || '').trim();
    if (!pin) {
      el.pinError.textContent = 'PIN 번호를 입력해 주세요!';
      el.pinError.classList.remove('hidden');
      return;
    }
    el.pinError.classList.add('hidden');
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'join_teacher', pin }));
    } else {
      el.pinError.textContent = '서버에 연결하는 중입니다. 2~3초 뒤 다시 눌러 주세요!';
      el.pinError.classList.remove('hidden');
    }
  }

  // LAN/Render 짧은 접속 주소 및 오프라인 QR 코드 렌더링
  fetch('/api/server-info')
    .then((r) => r.json())
    .then((info) => {
      joinUrl = info.joinUrl || location.origin;
      showJoinUrl();
    })
    .catch(showJoinUrl);
  function showJoinUrl() {
    el.joinUrlBox.textContent = joinUrl.replace(/^https?:\/\//, '');
    // 주소가 길면 글자를 줄여 되도록 한 줄에 넣는다
    el.joinUrlBox.style.setProperty('--fit', String(Math.max(0.56, Math.min(1, 17 / Math.max(1, el.joinUrlBox.textContent.length)))));
    if (!QRCode.renderToCanvas(el.qrCanvas, joinUrl, 420)) {
      notice('접속 주소가 너무 길어 QR 코드를 만들 수 없어요. 아래 주소를 복사해 공유해 주세요.');
    }
  }

  const isTeamGame = (mode) => mode === 'team_star' || mode === 'team_kill' || mode === 'team_zone';
  const bgmFor = (mode) => (mode === 'boss_raid' ? 'battle' : 'royale');

  // 모드에 맞는 위쪽 점수판만 보인다. kind: 'raid' | 'br' | 'team'
  function showBoards(kind) {
    el.spBossBoard.classList.toggle('hidden', kind !== 'raid');
    el.spRoyaleBoard.classList.toggle('hidden', kind !== 'br');
    el.spTeamBoard.classList.toggle('hidden', kind !== 'team');
  }

  const MatchScene = window.Starlight.MatchScene; // 경기 시작 소개와 끝 장면

  // 장면은 셋: lobby(대기실) | match(경기 중계) | result(결과). 바뀔 때 별 모양으로 넘어간다
  let scene = 'lobby';
  let wiping = false;
  let afterWipe = [];
  function goScene(next) {
    if (scene === next) return;
    scene = next;
    wiping = true;
    window.Starlight.SceneWipe.run(() => {
      wiping = false;
      showScene();
      const jobs = afterWipe;
      afterWipe = [];
      jobs.forEach((fn) => fn());
    });
  }
  function whenSceneReady(fn) {
    if (wiping) afterWipe.push(fn); else fn();
  }
  function showScene() {
    const lobby = scene === 'lobby';
    el.lobbyView.classList.toggle('hidden', !lobby);
    el.lobbyRibbon.classList.toggle('hidden', !lobby);
    el.logo.classList.toggle('hidden', !lobby);
    el.spectateView.classList.toggle('hidden', lobby);
    el.matchBoards.classList.toggle('hidden', lobby);
    el.matchCtl.classList.toggle('hidden', lobby);
    el.resModal.classList.toggle('hidden', scene !== 'result');
    if (!lobby) renderer.resize();
  }

  // 들어온 학생 이름표. 팀전에서는 두 팀으로 나누어 보여 주고, 이름을 누르면 다른 팀으로 옮긴다
  let rosterHtml = '';
  // 강화 카드: 이름 옆에 모은 장수, 마우스를 올리면 무슨 카드인지
  const PowerCards = window.Starlight.PowerCards;
  const cardCount = (p) => Object.values(p.cards || {}).reduce((a, b) => a + b, 0);
  const cardList = (p) => PowerCards.LIST.filter((c) => p.cards && p.cards[c.id])
    .map((c) => (c.type === 'legend' ? c.name : `${c.name} ${p.cards[c.id]}`)).join(', ');
  const cardBadge = (p) => (cardCount(p) ? `<em class="cd" title="강화 카드: ${cardList(p)}">${cardCount(p)}</em>` : '');
  function renderRoster(roster, isTeam) {
    const n = roster.length;
    const face = (p) => `<img src="assets/sprites/char_${esc(p.charId || 'spark')}.png" alt="" style="--c:${esc(p.color || '#4aa8f5')}" /><span>${esc(p.name)}</span>${p.today ? '<i class="td" title="오늘의 별"><svg class="sl-ico" aria-hidden="true"><use href="#i-star"/></svg></i>' : ''}${cardBadge(p)}`;
    const kick = '<button data-act="kick" title="내보내기" aria-label="내보내기">✕</button>';
    const teamChip = (p, to) => `<div class="th-chip" data-id="${esc(p.id)}"><button class="mv" data-act="move" data-to="${to}" title="${esc(p.name)} · ${to === 'red' ? '빨강' : '파랑'} 팀으로 옮기기">${face(p)}</button>${p.seatLock ? `<button class="lk" data-act="unlock" title="고정 풀기" aria-label="고정 풀기">${icon('lock')}</button>` : ''}${kick}</div>`;
    const teamBox = (side, to, label) => {
      const list = roster.filter((p) => p.seat === side);
      return `<section class="th-team ${side}"><h3 class="sl-ink">${label} 팀 <b>${list.length}</b>명</h3><div class="th-team-list">${list.map((p) => teamChip(p, to)).join('')}</div></section>`;
    };
    const html = n === 0
      ? '<div class="th-empty">아직 아무도 없어요.<br />학생이 들어오면 여기에 보여요. 혼자 시험할 때는 연습 봇을 넣어 보세요.</div>'
      : (isTeam
        ? teamBox('blue', 'red', '파랑') + teamBox('red', 'blue', '빨강')
        : roster.map((p) => `<div class="th-chip" data-id="${esc(p.id)}" title="${esc(p.name)}">${face(p)}${kick}</div>`).join(''));
    el.rosterGrid.dataset.size = n <= 12 ? 'l' : (n <= 20 ? 'm' : 's'); // 적을수록 이름표를 크게
    el.rosterGrid.classList.toggle('teams', isTeam && n > 0);
    if (html === rosterHtml) return; // 바뀐 것이 없으면 그대로 둔다 (누르는 도중에 단추가 사라지지 않게)
    rosterHtml = html;
    el.rosterGrid.innerHTML = html;
  }

  let restoreHintShown = false;
  function applyLobby(lobby) {
    if (lobby.settings) currentSettings = { ...currentSettings, ...lobby.settings };
    if (lobby.subjects) serverSubjects = lobby.subjects;
    if (el.btnLock) {
      const locked = !!lobby.roomLocked;
      el.btnLock.classList.toggle('locked', locked);
      el.btnLock.setAttribute('aria-pressed', String(locked));
      el.btnLock.querySelector('span').textContent = locked ? '방 잠금 켬' : '입장 열림';
    }
    // Render 무료 서버가 유휴 후 재시작돼 기본 퀴즈로 초기화됐을 때 브라우저 백업 복원을 안내한다
    if (!restoreHintShown && lobby.isDefaultQuiz) {
      const bk = loadQuizBackup();
      if (bk && bk.length > 0 && (bk.length !== lobby.quizCount || bk[0].question !== (serverQuizzes[0] && serverQuizzes[0].question))) {
        restoreHintShown = true;
        notice(`☁️ 서버가 새로 켜져 기본 퀴즈 상태예요.\n[설정·퀴즈]에서 저장된 백업(${bk.length}문항)을 1클릭으로 복원할 수 있어요!`);
      }
    }
    const roster = lobby.roster || [];
    const n = roster.length;

    el.liveBadge.textContent = `${n}명 접속 중`;
    el.rosterNum.textContent = String(n);
    const isBR = currentSettings.gameMode === 'battle_royale';
    const isTeam = isTeamGame(currentSettings.gameMode);
    [el.btnModeRaid, el.btnModeRoyale, el.btnModeStar, el.btnModeKill, el.btnModeZone].forEach((b) => {
      b.classList.toggle('active', b.dataset.gmode === currentSettings.gameMode);
    });
    const startStage = currentSettings.startStage || 1;
    el.bossLineup.classList.toggle('hidden', isBR || isTeam);
    el.btnStart.querySelector('b').textContent = isTeam ? '팀전 시작!' : (isBR ? '쇼다운 시작!' : (startStage > 1 ? `${startStage}단계부터 시작!` : '레이드 시작!'));
    el.bossLineup.querySelectorAll('button').forEach((b) => {
      const stg = Number(b.dataset.stage);
      const on = stg === startStage;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.dataset.cleared = classLog.clearedBosses.includes(stg) ? '1' : '0';
    });
    const mutTxt = MUTATOR_LABELS[currentSettings.mutator] ? ` · ${MUTATOR_LABELS[currentSettings.mutator]}` : '';
    el.modeLabel.textContent = ({ battle_royale: currentSettings.royaleDuo ? '2인 별빛 쇼다운' : currentSettings.fillBots === false ? '별빛 쇼다운' : '16인 별빛 쇼다운', team_star: '별 모으기 팀전', team_kill: '처치 대결 팀전', team_zone: '별빛 거점 점령전' }[currentSettings.gameMode] || '학급 협동 레이드') + mutTxt;

    const teamRule = currentSettings.gameMode === 'team_star'
      ? '가운데에서 나오는 별을 모아 끝까지 지키는 팀이 이겨요'
      : currentSettings.gameMode === 'team_zone'
      ? '거점에 우리 팀만 있으면 점령도가 올라가고, 먼저 100%를 채우면 이겨요'
      : '상대를 쓰러뜨려 점수를 모아요. 막판 30초에는 점수가 두 배, 앞선 팀의 왕관을 잡으면 현상금! 끝날 때 앞선 팀이 이겨요';
    const noFill = currentSettings.fillBots === false;
    const bots = roster.filter((p) => p.isBot).length;
    const botHint = noFill && bots && (isTeam || isBR) ? ` 지금은 연습 봇이 ${bots}명 있어요. 학생끼리만 하려면 [봇 비우기]를 눌러 주세요.` : '';
    el.scaleHint.textContent = (isTeam
      ? `${teamRule}. 이름을 누르면 다른 팀으로 옮기고 고정해요. ${noFill ? '봇 없이 해요. 한 팀이 한 명 적으면 그 팀 체력을 올려 줘요.' : '두 팀 인원이 다르면 봇이 채워요.'}`
      : isBR && currentSettings.royaleDuo
      ? `둘이 한 팀이에요. 짝은 판마다 저절로 섞이고, ${noFill ? '봇 없이 해서 한 명이 남으면 한 팀만 셋이 돼요' : '한 명이 남으면 봇이 짝이 돼요'}. 쓰러져도 짝이 버티면 15초 뒤 (퀴즈를 맞히면 바로) 돌아와요.`
      : isBR
      ? `마지막까지 남는 한 명이 이겨요. ${noFill ? '봇 없이 지금 있는 사람끼리 해요.' : '16명보다 적으면 빈자리는 봇이 채워요.'}`
      : (n > 0
        ? `${n}명에 맞춘 ${startStage}단계 보스 체력은 ${(lobby.firstBossHp || 0).toLocaleString()}, 협동 퀴즈는 ${Math.max(1, Math.ceil(n * (currentSettings.coopPassRate / 100)))}명이 맞히면 통과해요.${startStage > 1 ? ' 앞 단계 투표 보상을 받고 시작하고, 최고 기록에는 남지 않아요.' : ' 아래 보스를 누르면 그 단계부터 시작해요.'}`
        : '인원수에 맞춰 보스 체력과 패턴이 저절로 맞춰져요.')) + botHint;

    const qLogSuffix = classLog.totalQuizzes > 0 ? ` · 누적 퀴즈 ${classLog.totalQuizzes.toLocaleString()}정답` : '';
    if (lobby.bestRecord && lobby.bestRecord.clearedStages > 0) {
      el.bestBadge.textContent = `최고 기록: ${lobby.bestRecord.clearedStages}단계 클리어 (${lobby.bestRecord.reachedStage}단계 도달)${qLogSuffix}`;
    } else {
      el.bestBadge.textContent = `최고 기록: 아직 도전 전${qLogSuffix}`;
    }

    const tempoLabel = (CONFIG.TEMPOS[currentSettings.tempo] || CONFIG.TEMPOS.calm).label;
    const diffLabel = (CONFIG.DIFFICULTIES[currentSettings.difficulty] || CONFIG.DIFFICULTIES.normal).label;
    const introLabel = currentSettings.introMode === 'manual' ? '안내 직접 넘김' : (currentSettings.introMode === 'auto6' ? '안내 6초' : '안내 10초');
    const chips = [
      ['speed', tempoLabel.replace(/ \(.*\)/, '')],
      ['power', `난이도 ${diffLabel.replace(/ \(.*\)/, '')}`],
      ['people', `협동 통과 ${currentSettings.coopPassRate}%`],
      ['clock', introLabel],
      ['book', currentSettings.quizEnabled ? `퀴즈 켬 (${esc(currentSettings.quizSubject)})` : '퀴즈 끔']
    ];
    if (MUTATOR_LABELS[currentSettings.mutator]) chips.push(['star', MUTATOR_LABELS[currentSettings.mutator]]);
    if (noFill && (isTeam || isBR)) chips.push(['people', '봇 없이']);
    if (isTeam || isBR) chips.push(['screen', MAP_LABELS[String(currentSettings.mapVariant || 'auto')] || '맵 자동']);
    el.settingsChips.innerHTML = chips.map(([ic, t]) => `<span>${icon(ic)}${t}</span>`).join('');

    const teamPick = currentSettings.teamPick !== false;
    el.btnShuffle.classList.toggle('hidden', !isTeam);
    el.btnTeamPick.classList.toggle('hidden', !isTeam);
    el.btnTeamPick.classList.toggle('off', !teamPick);
    el.btnTeamPick.setAttribute('aria-pressed', String(teamPick));
    el.btnTeamPick.querySelector('span').textContent = `학생이 고르기 ${teamPick ? '켬' : '끔'}`;
    const duo = !!currentSettings.royaleDuo;
    el.btnDuo.classList.toggle('hidden', !isBR);
    el.btnDuo.classList.toggle('off', !duo);
    el.btnDuo.setAttribute('aria-pressed', String(duo));
    el.btnDuo.querySelector('span').textContent = `둘이 한 팀 ${duo ? '켬' : '끔'}`;
    renderRoster(roster, isTeam);
    el.btnResetCards.classList.toggle('hidden', !lobby.cardRound);
    const people = roster.filter((p) => !p.isBot);
    const picking = people.filter((p) => p.cardsLeft > 0).length;
    el.resCards.textContent = !lobby.cardRound || !people.length ? '' : (picking ? `강화 카드 고르는 중 · ${people.length - picking}/${people.length}명 완료` : '모두 강화 카드를 골랐어요!');

    const inMatch = lobby.state === 'boss_intro' || lobby.state === 'playing' || lobby.state === 'paused' || lobby.state === 'global_quiz' || lobby.state === 'stage_clear';
    if (inMatch) goScene('match');
    else if (lobby.state === 'lobby') goScene('lobby'); // 끝난 뒤(ended)에는 결과 화면을 그대로 둔다
    el.pauseModal.classList.toggle('hidden', lobby.state !== 'paused');
  }

  function renderQuizBank(quizzes) {
    el.quizCount.textContent = String(quizzes.length);
    el.quizList.innerHTML = '';
    quizzes.forEach((q, idx) => {
      const row = document.createElement('div');
      row.className = 'quiz-item';
      row.innerHTML = `
        <div><strong>[${esc(q.subject)}]</strong> ${esc(q.question)}
          <div class="ans">정답: ${q.answer + 1}번 (${esc(q.choices[q.answer] || '')})</div>
        </div>
        <button class="quiz-item-del">삭제</button>
      `;
      row.querySelector('.quiz-item-del').addEventListener('click', () => {
        pendingBackupSave = true;
        sendHost('delete_quiz', { index: idx });
      });
      el.quizList.appendChild(row);
    });
  }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}${window.Starlight.NetUnpack.query}`);

    ws.addEventListener('open', () => {
      const savedPin = sessionStorage.getItem(PIN_SESSION_KEY);
      if (savedPin) {
        submitTeacherPin(savedPin);
      } else {
        el.pinModal.classList.remove('hidden');
        setTimeout(() => el.pinInput.focus(), 60);
      }
    });
    ws.addEventListener('close', () => {
      authed = false;
      setTimeout(connect, 2000);
    });
    window.Starlight.NetUnpack.attach(ws, (text) => {
      let msg;
      try { msg = JSON.parse(text); } catch (e) { return; }
      handleMsg(msg);
    });
  }

  let bossIntroOn = false;
  function hideBossIntro() {
    bossIntroOn = false;
    bossIntroTimeLeft = 0;
    el.bossIntroModal.classList.add('hidden');
  }

  function handleMsg(msg) {
    if (msg.type === 'teacher_auth_ok') {
      authed = true;
      const entered = el.pinInput.value.trim() || sessionStorage.getItem(PIN_SESSION_KEY) || '';
      if (entered) sessionStorage.setItem(PIN_SESSION_KEY, entered);
      el.pinModal.classList.add('hidden');
      el.pinError.classList.add('hidden');
      Audio.unlock();
      if (bgmOn) Audio.startBgm('lobby');
      return;
    }
    if (msg.type === 'teacher_auth_fail') {
      authed = false;
      sessionStorage.removeItem(PIN_SESSION_KEY);
      el.pinModal.classList.remove('hidden');
      el.pinError.textContent = msg.message || 'PIN 번호가 올바르지 않습니다.';
      el.pinError.classList.remove('hidden');
      el.pinInput.select();
      return;
    }
    if (msg.type === 'toast' && msg.message) {
      notice(msg.message);
      return;
    }
    if (msg.type === 'welcome') {
      renderer.setMapInfo(msg.map);
      if (msg.lobby && authed) applyLobby(msg.lobby);
      return;
    }
    if (msg.type === 'map_info' && msg.map) {
      renderer.setMapInfo(msg.map);
      return;
    }
    if (msg.type === 'lobby_state') { if (authed) applyLobby(msg); return; }
    if (msg.type === 'quiz_bank') {
      serverSubjects = msg.subjects || ['전체'];
      serverQuizzes = msg.quizzes || [];
      renderQuizBank(serverQuizzes);
      // 설정 모달이 열려 있을 때 새 과목 추가 즉시 드롭다운 반영
      if (!el.setModal.classList.contains('hidden')) {
        const prev = el.tsSubject.value || currentSettings.quizSubject || '전체';
        el.tsSubject.innerHTML = serverSubjects.map((s) => `<option value="${esc(s)}">${s === '전체' ? '전체 과목 혼합' : `${esc(s)} 집중 출제`}</option>`).join('');
        el.tsSubject.value = serverSubjects.includes(prev) ? prev : '전체';
      }
      // 퀴즈가 수정되어 돌아오면 교사 브라우저에 자동 백업 유지
      if (serverQuizzes.length > 0 && pendingBackupSave) {
        pendingBackupSave = false;
        saveQuizBackup(serverQuizzes);
      }
      return;
    }
    if (msg.type === 'match_intro') {
      if (authed) whenSceneReady(() => MatchScene.intro(msg));
      return;
    }
    if (msg.type === 'match_started') {
      MatchScene.close();
      hideBossIntro();
      el.gqModal.classList.add('hidden');
      el.voteModal.classList.add('hidden');
      Audio.clearBgmDuck();
      Audio.setBgmRate(1.0);
      renderer.resetMatch();
      if (window.Starlight.Sprites && window.Starlight.Sprites.preloadBattle) {
        window.Starlight.Sprites.preloadBattle(window.Starlight.CHARACTERS.map((c) => c.id), currentSettings.startStage || 1);
      }
      goScene('match');
      const mode = msg.gameMode || currentSettings.gameMode;
      showBoards(mode === 'battle_royale' ? 'br' : (isTeamGame(mode) ? 'team' : 'raid'));
      Audio.startBgm(bgmFor(mode));
      return;
    }
    if (msg.type === 'boss_intro') {
      if (authed && window.Starlight.BossIntro) {
        goScene('match');
        el.gqModal.classList.add('hidden');
        el.voteModal.classList.add('hidden');
        Audio.unduckBgm('ko');
        Audio.unduckBgm('quiz');
        Audio.startBgm('battle');
        window.Starlight.BossIntro.renderInto(el.bossIntroCard, { ...msg, allowSkip: true });
        Audio.playBossIntro();
        bossIntroDur = msg.manualHold ? 0 : (msg.duration || 10);
        bossIntroTimeLeft = bossIntroDur;
        bossIntroOn = true;
        whenSceneReady(() => { if (bossIntroOn) el.bossIntroModal.classList.remove('hidden'); });
        const skipBtn = el.bossIntroCard.querySelector('#btn-bi-skip');
        if (skipBtn) {
          skipBtn.innerHTML = `${icon('play')}전투 시작!`;
          skipBtn.addEventListener('click', () => {
            Audio.playClick();
            sendHost('skip_boss_intro');
          });
        }
      }
      return;
    }
    if (msg.type === 'boss_intro_done') {
      hideBossIntro();
      return;
    }
    if (msg.type === 'return_lobby') {
      MatchScene.close();
      hideBossIntro();
      syncTeacherKoBanner(false);
      Audio.clearBgmDuck();
      Audio.setBgmRate(1.0);
      Audio.startBgm('lobby');
      el.gqModal.classList.add('hidden');
      el.voteModal.classList.add('hidden');
      el.pauseModal.classList.add('hidden');
      goScene('lobby');
      return;
    }
    if (msg.type === 'pause_state') {
      el.pauseModal.classList.toggle('hidden', !msg.paused);
      if (msg.paused) Audio.stopBgm();
      else Audio.startBgm(bgmFor(currentSettings.gameMode));
      return;
    }
    if (msg.type === 'snap') {
      renderer.hydrateSnap(msg);
      latestSnap = msg;
      renderer.ingestEvents(msg.ev, !!msg.angDeg);
      handleSpectateSfx(msg.ev);
      if (msg.st === 'playing' && !el.bossIntroModal.classList.contains('hidden')) {
        hideBossIntro();
      }
      updateSpectateHud(msg);
      return;
    }

    if (msg.type === 'global_quiz_start') {
      gqSeq += 1;
      if (msg.kind === 'stage_bonus') { Audio.unduckBgm('ko'); Audio.startCeremony(); }
      else { Audio.playShieldUp(); Audio.duckBgm('quiz'); }
      gqEndAt = performance.now() + msg.timeLimit * 1000;
      el.tgqSubject.textContent = msg.subject;
      el.tgqTag.innerHTML = msg.kind === 'ultimate'
        ? `<span class="qbi qbi-sm qbi-shield" aria-hidden="true"></span> [${esc(msg.ultimateName)}] 전원 동시 협동 저지! (목표 ${msg.target}명)`
        : `<span class="qbi qbi-sm qbi-crown" aria-hidden="true"></span> ${msg.stage}단계 클리어 보너스 협동 퀴즈!`;
      el.tgqQuestion.textContent = msg.question;
      el.tgqProgText.textContent = `우리 반 정답: 0 / 목표 ${msg.target}명 (총 ${msg.total}명)`;
      el.tgqTimerText.textContent = `${msg.timeLimit}초`;
      el.tgqProgFill.style.width = '0%';
      const gqCard = el.gqModal.querySelector('.coop-quiz-card');
      const gqWrap = el.gqModal.querySelector('.coop-progress-wrap');
      if (gqCard) gqCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
      if (gqWrap) gqWrap.classList.remove('urgent-3s');
      el.tgqFeedback.classList.add('hidden');
      el.tgqChoices.innerHTML = msg.choices.map((c, i) => `<div class="quiz-choice-btn"><span class="q-no">${i + 1}</span><span>${esc(c)}</span></div>`).join('');
      el.gqModal.classList.remove('hidden');
      return;
    }
    if (msg.type === 'global_quiz_progress') {
      el.tgqProgText.textContent = `우리 반 정답: ${msg.correct} / 목표 ${msg.target}명 (응답 ${msg.answered}/${msg.total})`;
      gqEndAt = performance.now() + msg.timeLeft * 1000;
      el.tgqProgFill.style.width = `${Math.min(100, (msg.correct / Math.max(1, msg.target)) * 100)}%`;
      tickGqTimer();
      return;
    }
    if (msg.type === 'global_quiz_reveal') {
      gqEndAt = 0;
      const items = el.tgqChoices.querySelectorAll('.quiz-choice-btn');
      if (items[msg.correctIndex]) items[msg.correctIndex].classList.add('correct');
      const gqCard = el.gqModal.querySelector('.coop-quiz-card');
      const gqWrap = el.gqModal.querySelector('.coop-progress-wrap');
      if (gqWrap) gqWrap.classList.remove('urgent-3s');
      if (gqCard) {
        gqCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
        void gqCard.offsetWidth;
        gqCard.classList.add(msg.passed ? 'quiz-fx-correct' : 'quiz-fx-wrong');
      }
      el.tgqFeedback.classList.remove('hidden');
      const exp = msg.explain ? `\n${msg.explain}` : '';
      if (msg.passed) {
        Audio.playShieldBreak();
        el.tgqFeedback.className = 'quiz-feedback ok';
        el.tgqFeedback.textContent = `우리 반 협동 성공! ${msg.total}명 가운데 ${msg.correct}명이 맞혔어요. 정답: ${msg.correctText}${exp}`;
      } else {
        Audio.playUltimateBoom();
        el.tgqFeedback.className = 'quiz-feedback no';
        el.tgqFeedback.textContent = `아쉬워요! ${msg.total}명 가운데 ${msg.correct}명이 맞혔어요. (목표 ${msg.target}명) 정답: ${msg.correctText}${exp}`;
      }
      const revealSeq = gqSeq;
      setTimeout(() => {
        if (gqSeq !== revealSeq) return;
        el.gqModal.classList.add('hidden');
        Audio.unduckBgm('quiz');
      }, 2400);
      return;
    }

    if (msg.type === 'stage_vote_start') {
      el.gqModal.classList.add('hidden');
      Audio.unduckBgm('quiz');
      Audio.unduckBgm('ko');
      Audio.startCeremony();
      syncTeacherKoBanner(false);
      el.tvSub.textContent = plain(`${msg.clearedStage}단계 클리어! 다음 보스는 ${msg.nextBossName}`);
      el.tvcPower.textContent = '0표';
      el.tvcVitality.textContent = '0표';
      el.tvcTime.textContent = '0표';
      document.querySelectorAll('[data-tcard]').forEach((c) => c.classList.remove('leading'));
      el.voteModal.classList.remove('hidden');
      return;
    }
    if (msg.type === 'stage_vote_progress') {
      const pV = msg.counts.power || 0;
      const vV = msg.counts.vitality || 0;
      const tV = msg.counts.time_super || 0;
      el.tvcPower.textContent = `${pV}표`;
      el.tvcVitality.textContent = `${vV}표`;
      el.tvcTime.textContent = `${tV}표`;
      const maxV = Math.max(pV, vV, tV);
      const mapV = { power: pV, vitality: vV, time_super: tV };
      document.querySelectorAll('[data-tcard]').forEach((c) => {
        c.classList.toggle('leading', maxV > 0 && mapV[c.dataset.tcard] === maxV);
      });
      return;
    }
    if (msg.type === 'stage_vote_done') {
      el.voteModal.classList.add('hidden');
      return;
    }

    if (msg.type === 'match_ended' && msg.result) {
      hideBossIntro();
      syncTeacherKoBanner(false);
      Audio.stopBgm();
      el.gqModal.classList.add('hidden');
      el.voteModal.classList.add('hidden');
      el.pauseModal.classList.add('hidden');
      const r = msg.result;
      if (r.victory) Audio.playVictory(); else Audio.playDefeat();
      const isBR = r.gameMode === 'battle_royale';
      let resIcon = isBR || r.victory ? 'trophy' : 'star';
      let win = isBR || !!r.victory;
      el.resTitle.textContent = isBR
        ? `${r.championName || '우승자'} 최종 우승!`
        : (r.clearedStages > 0 ? `${r.clearedStages}단계 클리어!` : '멋진 도전이었어요!');
      el.resSub.textContent = plain(r.subtitle || '');
      if (isTeamGame(r.gameMode)) {
        const draw = r.winner === 'draw';
        resIcon = draw ? 'people' : 'trophy';
        win = !draw;
        el.resSub.textContent = ''; // 점수는 바로 위 줄에 나온다
        el.resTitle.textContent = draw ? '두 팀 무승부!' : `${r.winner === 'blue' ? '파랑 팀' : '빨강 팀'} ${r.comeback ? '역전승' : '승리'}!`;
        if (r.gameMode === 'team_zone') {
          el.resPill.innerHTML = window.Starlight.ZoneUi.result(r, '');
          el.resSub.textContent = window.Starlight.ZoneUi.reason(r);
        } else el.resPill.textContent = `${r.gameMode === 'team_star' ? '모은 별' : '점수'} · 파랑 ${r.scores.blue} : ${r.scores.red} 빨강`;
      } else {
        el.resPill.textContent = isBR
          ? `참여 ${r.playerCount}명${r.duo ? ` ${r.teamCount}팀` : ''} · 우승${r.duo ? '팀' : '자'} 파워 스타 ${r.championStars || 0}개`
          : `참여 ${r.playerCount}명 · 대필살기 저지 ${r.bossShieldBreaks}회 · 최고 기록 ${r.bestRecord.clearedStages}단계`;
      }
      el.resBadges.innerHTML = (r.badges || []).map((b) => {
        const ic = BADGE_ICONS[b.icon];
        return `<div class="badge-card"><div class="badge-icon">${ic ? icon(ic) : esc(b.icon)}</div><div class="badge-title">${esc(b.title)}</div><div class="badge-winner">${esc(b.winner)}</div><div class="badge-detail">${esc(b.detail)}</div></div>`;
      }).join('');
      // 우리 반 보스 도감 & 학급 누적 기록 갱신
      classLog.totalMatches += 1;
      if (r.quizSummary && r.quizSummary.correct > 0) classLog.totalQuizzes += r.quizSummary.correct;
      if (r.clearedStages > 0) {
        for (let stg = 1; stg <= Math.min(6, r.clearedStages); stg++) {
          if (!classLog.clearedBosses.includes(stg)) classLog.clearedBosses.push(stg);
        }
      }
      saveClassLog();
      // 수업 마무리 · 취약 문항 TOP 3 리포트 (오답이 있을 때만 표시)
      if (el.resWeak && el.resWeakList) {
        const weak = Array.isArray(r.weakQuizzes) ? r.weakQuizzes : [];
        if (weak.length > 0) {
          el.resWeakList.innerHTML = weak.map((w, i) => `
            <div class="th-weak-item">
              <div class="tw-top"><span class="tw-rank">${i + 1}위</span><span class="tw-subj">[${esc(w.subject)}]</span><span class="tw-stat">오답 ${w.wrong}/${w.asked}명 (${w.rate}%)</span></div>
              <div class="tw-q">${esc(w.question)}</div>
              <div class="tw-ans">✅ 정답: ${esc(w.correctText)}${w.explain ? ` <span class="tw-exp">· 💡 ${esc(w.explain)}</span>` : ''}</div>
            </div>`).join('');
          el.resWeak.classList.remove('hidden');
        } else {
          el.resWeak.classList.add('hidden');
          el.resWeakList.innerHTML = '';
        }
      }
      el.resToday.innerHTML = r.today ? `<img src="assets/sprites/char_${esc(r.today.charId)}.png" alt="" />${icon('star')}<div><small>오늘의 별</small><b class="sl-ink">${esc(r.today.name)}</b></div><p>다음 판에<br />별을 달아요</p>` : '';
      el.resHeroes.innerHTML = resultHeroes(r).map((p, i) => `<div class="th-hero h${i + 1}"><img src="assets/sprites/char_${esc(p.ch)}.png" alt="" /><b class="sl-ink">${esc(p.n)}</b></div>`).join('');
      el.resIcon.setAttribute('href', `#i-${resIcon}`);
      el.resModal.classList.toggle('win', win);
      // 도전하던 단계가 처음 시작한 단계와 다르면, 그 단계부터 다시 할 수 있는 단추를 함께 보여 준다
      const first = currentSettings.startStage || 1;
      const canRetry = !!r.retryStage && r.retryStage !== first;
      el.btnRetry.classList.toggle('hidden', !canRetry);
      el.btnRetry.querySelector('span').textContent = `${r.retryStage}단계 ${r.retryStage > r.reachedStage ? '이어서' : '다시'} 도전`;
      el.btnAgain.classList.toggle('btn-primary', !canRetry);
      el.btnAgain.classList.toggle('btn-secondary', canRetry);
      el.btnAgain.querySelector('span').textContent = canRetry ? `${first}단계부터 하기` : '바로 다시 하기';
      const champs = r.champions || [];
      const say = isBR ? { word: '우승!', sub: r.championName || '', heroes: champs.map((c) => c.charId) }
        : r.gameMode === 'team_zone' ? {} // 경기 화면에서 이미 크게 보여 주었다
          : isTeamGame(r.gameMode) ? { word: r.winner === 'draw' ? '무승부!' : `${r.winner === 'blue' ? '파랑 팀' : '빨강 팀'} ${r.comeback ? '역전승' : '승리'}!`, sub: `파랑 ${r.scores.blue} : ${r.scores.red} 빨강` }
            : { word: r.clearedStages > 0 ? `${r.clearedStages}단계 클리어!` : '멋진 도전!', sub: r.clearedStages > 0 ? '우리 반이 함께 해냈어요!' : '다음에는 꼭 이겨 봐요!' };
      whenSceneReady(() => MatchScene.outro({
        heroes: resultHeroes(r).map((p) => p.ch), tone: win ? 'win' : 'good', ...say, today: r.today, onStar: () => { if (soundOn) Audio.playPowerStar(3); }
      }, () => {
        goScene('result');
        whenSceneReady(() => MatchScene.close());
      }));
    }
  }

  const BADGE_ICONS = { '🏆': 'trophy', '👑': 'trophy', '⭐': 'star', '💥': 'ko', '🎯': 'shot', '📚': 'book', '🤝': 'hand', '🌸': 'support', '💚': 'support', '🔥': 'power' };

  // 무대에 세울 세 명: 쇼다운은 우승자 먼저, 팀전은 이긴 팀에서, 나머지는 칭찬 배지를 받은 학생
  function resultHeroes(r) {
    const pl = (latestSnap && latestSnap.pl) || [];
    const names = [];
    if (r.gameMode === 'battle_royale') (r.champions || []).forEach((c) => names.push(c.name));
    (r.badges || []).forEach((b) => names.push(b.winner));
    let list = names.map((n) => pl.find((p) => p.n === n)).filter(Boolean);
    if (isTeamGame(r.gameMode) && r.winner !== 'draw' && r.members) {
      const score = (p) => { const s = (r.stats && r.stats[p.id]) || [0, 0, 0]; return s[2] * 3000 + s[0] + s[1]; };
      list = pl.filter((p) => r.members[p.id] === r.winner).sort((a, b) => score(b) - score(a));
    }
    return [...new Set(list)].slice(0, 3);
  }

  // 교사 전자칠판 메인 스피커용 전체 전투 효과음 (마스터 컴프레서 + 60~90ms 쿨다운 + 최대 4동시 상한으로 30인 난전 클리핑 원천 차단!)
  function handleSpectateSfx(events) {
    if (!soundOn || !Array.isArray(events)) return;
    let playedBoom = false;
    for (const ev of events) {
      if (ev.k === 'hit') { Audio.playHit(0, ev.ch || 'spark'); if (ev.sp) Audio.playSuperHit(); continue; }
      if (ev.k === 'ig_hit') { Audio.playIglooHit(); continue; }
      if (ev.k === 'crate') { Audio.playCrateBreak(); continue; }
      if (ev.k !== 'sfx') continue;
      if (ev.n.startsWith('shoot_')) Audio.playShoot(ev.n.slice(6));
      else if (ev.n.startsWith('robot_tick')) Audio.playRobotTick(Number(ev.n.slice(10)) || 1);
      else if (ev.n === 'robot_break' || ev.n === 'robot_leave') Audio.playRobotEnd(ev.n === 'robot_break');
      else if (ev.n === 'igloo_break' || ev.n === 'igloo_melt') Audio.playIglooEnd(ev.n === 'igloo_break');
      else if (ev.n === 'player_hurt') Audio.playPlayerHurt();
      else if (ev.n.startsWith('bs_')) {
        const parts = ev.n.split('_');
        Audio.playBossSkill(parts[1] || 'slime', parts[2] || 'slam');
      } else if (ev.n.startsWith('boss_warn_')) Audio.playBossWarning(ev.n.slice(10));
      else if (ev.n.startsWith('charge_warn_')) Audio.playChargeWarn(ev.n.slice(12));
      else if (ev.n === 'boss_defeat_finale') { Audio.hushBgm(); Audio.playBossDefeatFinale(); }
      else if (ev.n === 'boss_defeat_gather') Audio.playBossDefeatGather(window.Starlight.BossFinale.KO_AT - window.Starlight.BossFinale.GATHER);
      else if (ev.n.startsWith('boss_defeat_')) {
        if (!playedBoom) { Audio.playBossDefeatBoom(Number(ev.n.slice(12)) || 0); playedBoom = true; }
      } else if (ev.n.startsWith('pickup_')) Audio.playPickup(ev.n.slice(7));
      else if (ev.n.startsWith('super_')) Audio.playSuperCast(ev.n.slice(6));
      else if (ev.n.startsWith('sup_imp_')) Audio.playSuperImpact(ev.n.slice(8));
      else if (ev.n === 'super_cast') Audio.playSuperCast();
      else if (ev.n === 'rescue') Audio.playRescue();
      else if (ev.n === 'boss_warn') Audio.playBossWarning();
      else if (ev.n === 'boss_slam') Audio.playBossSlam();
      else if (ev.n === 'charge_warn') Audio.playChargeWarn();
      else if (ev.n === 'shield_up') Audio.playShieldUp();
      else if (ev.n === 'shield_break') Audio.playShieldBreak();
      else if (ev.n === 'ult_boom') Audio.playUltimateBoom();
      else if (ev.n === 'start_count') Audio.playCountdown(false);
      else if (ev.n === 'match_start') Audio.playMatchStart();
      else if (ev.n === 'power_star') Audio.playPowerStar(2);
      else if (ev.n.startsWith('fever_')) Audio.playFever(ev.n.slice(6));
      else if (ev.n.startsWith('chance_')) Audio.playChance(ev.n.slice(7));
      else if (ev.n.startsWith('buff_') && Audio.playBuffPickup) Audio.playBuffPickup(ev.n.slice(5));
      else if (ev.n === 'kill_chime') Audio.playKillChime(2);
      else if (ev.n === 'gas_warn' && Audio.playGasWarn) Audio.playGasWarn();
      else if (ev.n === 'top3_sting' && Audio.playTop3Sting) Audio.playTop3Sting();
      else if (ev.n === 'stage_clear') Audio.playStageClear();
      else if (ev.n === 'quiz_ok') Audio.playQuizCorrect();
      else if (ev.n === 'quiz_no') Audio.playQuizWrong();
      else if (ev.n === 'knockout') Audio.playKnockout();
    }
  }

  let teacherLastBossHp = null;
  let teacherBossJoltTimer = null;
  let lastTeacherHudTs = 0;
  const teacherHudCache = {};
  function setTHud(k, node, v) { if (teacherHudCache[k] !== v) { teacherHudCache[k] = v; node.textContent = v; } }

  let teacherKoBannerShown = false;
  function syncTeacherKoBanner(active, bossName) {
    if (active === teacherKoBannerShown) return;
    teacherKoBannerShown = active;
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

  // 교사 전자칠판 HUD도 최대 10Hz(100ms) + 변경 감지 쓰로틀링!
  function updateSpectateHud(snap, force = false) {
    syncTeacherKoBanner(!!snap.ko, snap.b && snap.b.spec && snap.b.spec.name);
    Audio.setBgmDuck(!!(snap.df > 0 || snap.ko), 'ko');
    const now = performance.now();
    if (!force && now - lastTeacherHudTs < 100) return;
    lastTeacherHudTs = now;

    const isBR = snap.gm === 'br';
    if (teacherHudCache.gm !== snap.gm) {
      teacherHudCache.gm = snap.gm;
      showBoards(snap.gm);
    }

    if (isBR) {
      setTHud('rAlive', el.spRoyaleAlive, `${snap.ra ?? 0} / ${snap.rt ?? 16}${snap.du ? '팀' : ''}`);
      const gasStr = (snap.tc || 0) > 0 ? `전투까지 ${snap.tc}초` : (snap.gd || 0) > 0 ? `독구름 ${snap.gd}초 뒤` : '독구름 좁혀 오는 중!';
      setTHud('rGas', el.spRoyaleGas, gasStr);
      const s = Math.max(0, Math.ceil(snap.tl || 0));
      setTHud('rTl', el.spRoyaleTimer, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
      const isFinal = (snap.ra ?? 16) <= 4;
      Audio.setBgmRate(isFinal ? 1.08 : 1.0);
      Audio.setBgmIntensity(isFinal ? 'intense' : 'royale');
    } else if (snap.tw) {
      const tw = snap.tw;
      if (teacherHudCache.twK !== tw.k) {
        teacherHudCache.twK = tw.k;
        el.spTeamBoard.querySelectorAll('.tm-use').forEach((u) => u.setAttribute('href', tw.k === 'star' ? '#i-star' : (tw.k === 'zone' ? '#i-flag' : '#i-ko')));
      }
      const pct = tw.k === 'zone' ? '%' : '';
      setTHud('twB', el.spTeamB, tw.b + pct);
      setTHud('twR', el.spTeamR, tw.r + pct);
      const s = Math.max(0, Math.ceil(snap.tl || 0));
      setTHud('twT', el.spTeamTimer, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
      setTHud('twG', el.spTeamGoal, tw.ct
        ? `${tw.ct === 2 ? '빨강 팀' : '파랑 팀'} 승리까지 ${tw.cs}초!`
        : (tw.k === 'star' ? `별 ${tw.g}개 모으기` : tw.k === 'zone' ? (tw.w ? '경기 끝!' : tw.ot ? `연장전! ${tw.ot}초` : (tw.fp ? '막판! 점령 속도 1.5배' : '거점 100% 먼저 점령')) : (tw.fp ? `막판! 한 번에 ${tw.fp}점` : `${tw.g}점이면 막판`)));
      window.Starlight.ZoneUi.race(el.spTeamBoard, tw, 0);
      const goalCls = tw.ct || tw.fp || tw.ot ? 'countdown-pill' : 'team-goal';
      if (teacherHudCache.twC !== goalCls) { teacherHudCache.twC = goalCls; el.spTeamGoal.className = goalCls; }
      const hot = tw.ct || snap.tl <= 30;
      Audio.setBgmRate(hot ? 1.08 : 1.0);
      Audio.setBgmIntensity(hot ? 'intense' : 'royale');
    } else if (snap.b) {
      setTHud('stg', el.spStage, `${snap.stg}단계`);
      setTHud('bt', el.spBossTitle, snap.b.spec.name);
      if (teacherHudCache.ph !== snap.b.ph) { teacherHudCache.ph = snap.b.ph; el.spBossPhase.dataset.n = snap.b.ph; }
      const bossSrc = window.Starlight.Sprites.getBossPath(snap.b.spec.id);
      if (teacherHudCache.bossSrc !== bossSrc) { teacherHudCache.bossSrc = bossSrc; el.spBossImg.src = bossSrc; }
      const s = Math.max(0, Math.ceil(snap.tl));
      setTHud('tl', el.spTimer, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
      const hpRatio = snap.b.hp / Math.max(1, snap.b.mhp);
      const hpW = `${Math.round(Math.max(0, hpRatio * 1000)) / 10}%`;
      if (teacherHudCache.hpW !== hpW) { teacherHudCache.hpW = hpW; el.spHpFill.style.width = hpW; }
      setTHud('hpT', el.spHpText, `${snap.b.hp.toLocaleString()} / ${snap.b.mhp.toLocaleString()}`);
      if (teacherLastBossHp !== null && snap.b.hp < teacherLastBossHp && el.spHpFill.parentElement) {
        const track = el.spHpFill.parentElement;
        track.classList.add('jolt');
        clearTimeout(teacherBossJoltTimer);
        teacherBossJoltTimer = setTimeout(() => track.classList.remove('jolt'), 120);
      }
      teacherLastBossHp = snap.b.hp;
      if (el.spClassFever) {
        const showCf = !!(snap.cf && snap.cf[1] > 0);
        el.spClassFever.classList.toggle('hidden', !showCf);
        if (showCf) {
          const cfW = `${Math.min(100, Math.round((snap.cf[0] / snap.cf[1]) * 100))}%`;
          if (teacherHudCache.cfW !== cfW) { teacherHudCache.cfW = cfW; el.spCfFill.style.width = cfW; }
          setTHud('cfT', el.spCfText, `${snap.cf[0]}/${snap.cf[1]}`);
        }
      }
      Audio.setBgmRate(hpRatio <= 0.5 || snap.b.ph >= 2 ? 1.08 : 1.0);
      Audio.setBgmIntensity(snap.b.ph >= 3 ? 'intense' : 'battle');
    }
    const pl = snap.pl || [];
    let alive = 0;
    for (let i = 0; i < pl.length; i++) if (!pl[i].tr && !pl[i].el) alive++;
    setTHud('alive', el.spAlive, `${alive}/${pl.length}`);

    if (snap.bn) {
      const changed = teacherHudCache.bnT !== snap.bn.t;
      if (teacherHudCache.bnHide !== false) { teacherHudCache.bnHide = false; el.spBanner.classList.remove('hidden'); }
      setTHud('bnT', el.spBanner, snap.bn.t);
      if (teacherHudCache.bnC !== snap.bn.c) { teacherHudCache.bnC = snap.bn.c; el.spBanner.style.outlineColor = snap.bn.c; }
      if (changed) {
        el.spBanner.style.animation = 'none';
        void el.spBanner.offsetWidth;
        el.spBanner.style.animation = '';
      }
    } else if (teacherHudCache.bnHide !== true) {
      teacherHudCache.bnHide = true;
      el.spBanner.classList.add('hidden');
    }

    // 실시간 학급 중계판 (300ms 쓰로틀 + 내용 변경 시에만 innerHTML 갱신)
    if (snap.bd && now - lastBoardUpdateTs >= 300) {
      lastBoardUpdateTs = now;
      const bd = snap.bd;
      const num = (v) => v.toLocaleString();
      const sec = (ic, title, list, fmt) => `<div class="rank-title">${icon(ic)}${title}</div>` + (list && list.length > 0
        ? list.map((x, i) => `<div class="rank-row${x.tm === 1 ? ' t1' : (x.tm === 2 ? ' t2' : '')}"><span class="rank-no">${i + 1}</span><span class="rank-name">${esc(x.n)}</span><span class="rank-val">${fmt(x.v)}</span></div>`).join('')
        : '<p class="rank-empty">아직 없어요</p>');
      const quiz = `<span>${icon('book')}퀴즈 푸는 중 ${bd.sb || 0}명</span>`;
      const stat = (inner) => `<div class="th-live-status">${inner}</div>`;
      const html = bd.br
        ? stat(quiz) + sec('star', '파워 스타', bd.stars, (v) => `${v}개`) + sec('ko', '처치', bd.kills, (v) => `${v}명`) + sec('power', '피해량', bd.dmg, num)
        : bd.team
        ? stat(quiz) + (bd.team === 'star' ? sec('star', '별 모으기', bd.stars, (v) => `${v}개`) : '') + (bd.team === 'zone' ? sec('flag', '거점 수호', bd.zones || [], (v) => `${v}초`) : '') + sec('ko', '처치', bd.kills, (v) => `${v}번`) + sec('power', '피해량', bd.dmg, num) + sec('support', '치료량', bd.heal, num)
        : stat(`<span class="${bd.tr > 0 ? 'warn' : ''}">${icon('bubble')}갇힌 친구 ${bd.tr}명</span>${quiz}`) + sec('power', '피해량', bd.dmg, num) + sec('support', '치료량', bd.heal, num) + sec('hand', '친구 구출', bd.rsc, (v) => `${v}회`) + sec('book', '퀴즈 박사', bd.qz, (v) => `${v}문제`);
      if (teacherHudCache.boardHtml !== html) {
        teacherHudCache.boardHtml = html;
        el.boardBody.innerHTML = html;
      }
    }
  }

  // ===== 교사 버튼 이벤트 =====
  el.btnModeRaid.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    sendHost('update_settings', { settings: { gameMode: 'boss_raid' } });
  });
  [el.btnModeRoyale, el.btnModeStar, el.btnModeKill, el.btnModeZone].forEach((b) => b.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    sendHost('update_settings', { settings: { gameMode: b.dataset.gmode } });
  }));

  el.bossLineup.addEventListener('click', (e) => { // 보스를 누르면 그 단계부터 시작한다
    const b = e.target.closest('button[data-stage]');
    if (!b) return;
    Audio.unlock(); Audio.playClick();
    sendHost('update_settings', { settings: { startStage: Number(b.dataset.stage) } });
  });

  el.btnStart.addEventListener('click', () => { Audio.unlock(); Audio.playClick(); sendHost('start_match'); });
  el.btnAgain.addEventListener('click', () => { Audio.playClick(); sendHost('start_match'); });
  el.btnRetry.addEventListener('click', () => { Audio.playClick(); sendHost('retry_stage'); });
  el.btnPause.addEventListener('click', () => { Audio.playClick(); sendHost('toggle_pause'); });
  el.btnResume.addEventListener('click', () => { Audio.playClick(); sendHost('toggle_pause'); });
  // 전자칠판 오터치로 30명 경기가 즉시 종료되는 사고를 막기 위한 확인 창
  const confirmFinish = () => {
    Audio.playClick();
    if (confirm('지금 경기를 끝내고 결과를 발표할까요?')) sendHost('finish_match');
  };
  const confirmLobby = () => {
    Audio.playClick();
    if (confirm('진행 중인 경기를 멈추고 대기실로 돌아갈까요?')) sendHost('return_lobby');
  };
  el.btnFinish.addEventListener('click', confirmFinish);
  el.btnPauseFinish.addEventListener('click', confirmFinish);
  el.btnVoteFinish.addEventListener('click', confirmFinish);
  el.btnLobby.addEventListener('click', confirmLobby);
  el.btnPauseLobby.addEventListener('click', confirmLobby);
  el.btnResLobby.addEventListener('click', () => { Audio.playClick(); sendHost('return_lobby'); });
  el.btnForceNext.addEventListener('click', () => {
    Audio.playClick();
    if (confirm('투표를 바로 마감하고 다음 단계로 넘어갈까요?')) sendHost('force_next_stage');
  });
  el.rosterGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const chip = btn.closest('.th-chip');
    const targetId = chip.dataset.id;
    Audio.playClick();
    if (btn.dataset.act === 'kick') {
      const stuName = chip.querySelector('span')?.textContent || '이 학생';
      if (confirm(`'${stuName}' 학생을 대기실로 내보낼까요?`)) sendHost('kick_player', { targetId });
    } else if (btn.dataset.act === 'move') sendHost('set_team', { targetId, team: btn.dataset.to });
    else sendHost('unlock_team', { targetId });
  });
  if (el.btnLock) el.btnLock.addEventListener('click', () => { Audio.playClick(); sendHost('toggle_lock'); });
  el.btnShuffle.addEventListener('click', () => { Audio.playClick(); sendHost('shuffle_teams'); });
  el.btnTeamPick.addEventListener('click', () => {
    Audio.playClick();
    sendHost('update_settings', { settings: { teamPick: currentSettings.teamPick === false } });
  });
  el.btnDuo.addEventListener('click', () => {
    Audio.playClick();
    sendHost('update_settings', { settings: { royaleDuo: !currentSettings.royaleDuo } });
  });
  el.btnAddBots.addEventListener('click', () => { Audio.playClick(); sendHost('add_bots', { count: 5 }); });
  el.btnResetCards.addEventListener('click', () => {
    Audio.playClick();
    if (confirm('모든 학생의 강화 카드를 비울까요? 되돌릴 수 없어요.')) sendHost('reset_cards');
  });
  el.btnClearBots.addEventListener('click', () => { Audio.playClick(); sendHost('clear_bots'); });

  el.btnSound.addEventListener('click', () => {
    Audio.unlock();
    soundOn = !soundOn;
    Audio.setEnabled(soundOn);
    el.btnSound.classList.toggle('off', !soundOn);
    el.btnSound.setAttribute('aria-label', soundOn ? '효과음 끄기' : '효과음 켜기');
    if (soundOn) Audio.playClick();
  });

  el.btnBgm.addEventListener('click', () => {
    Audio.unlock();
    bgmOn = !bgmOn;
    Audio.setBgmEnabled(bgmOn);
    if (bgmOn) {
      if (scene === 'match') {
        Audio.startBgm(bgmFor(currentSettings.gameMode));
      } else {
        Audio.startBgm('lobby');
      }
    }
    el.btnBgm.classList.toggle('off', !bgmOn);
    el.btnBgm.setAttribute('aria-label', bgmOn ? '배경 음악 끄기' : '배경 음악 켜기');
    Audio.playClick();
  });

  el.btnToggleBoard.addEventListener('click', () => {
    const collapsed = el.liveBoard.classList.toggle('collapsed');
    el.btnToggleBoard.setAttribute('aria-expanded', String(!collapsed));
    el.btnToggleBoard.setAttribute('aria-label', collapsed ? '중계판 펴기' : '중계판 접기');
  });

  el.btnCopy.addEventListener('click', () => {
    const label = el.btnCopy.querySelector('span');
    // 학교 전자칠판은 http 주소로 열려 있어 clipboard가 막힐 수 있다. 그때는 옛 방식으로 복사한다
    const done = () => { label.textContent = '복사했어요!'; setTimeout(() => { label.textContent = '주소 복사'; }, 1500); };
    const old = () => {
      const ta = document.createElement('textarea');
      ta.value = joinUrl;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) done(); else notice('복사하지 못했어요. 주소를 직접 써 주세요.');
    };
    if (navigator.clipboard) navigator.clipboard.writeText(joinUrl).then(done).catch(old);
    else old();
  });

  el.btnSettings.addEventListener('click', () => {
    el.tsTempo.value = currentSettings.tempo;
    el.tsDiff.value = currentSettings.difficulty;
    el.tsPassRate.value = String(currentSettings.coopPassRate);
    el.tsQuizOn.checked = currentSettings.quizEnabled;
    el.tsEmotes.checked = currentSettings.emotes !== false;
    el.tsFillBots.checked = currentSettings.fillBots !== false;
    el.tsIntroMode.value = currentSettings.introMode || 'manual';
    if (el.tsMutator) el.tsMutator.value = currentSettings.mutator || 'none';
    if (el.tsMapVariant) el.tsMapVariant.value = String(currentSettings.mapVariant ?? 'auto');
    el.tsSubject.innerHTML = serverSubjects.map((s) => `<option value="${esc(s)}">${s === '전체' ? '전체 과목 혼합' : `${esc(s)} 집중 출제`}</option>`).join('');
    el.tsSubject.value = serverSubjects.includes(currentSettings.quizSubject) ? currentSettings.quizSubject : '전체';
    el.setModal.classList.remove('hidden');
  });
  el.btnCloseSet.addEventListener('click', () => el.setModal.classList.add('hidden'));
  el.btnSaveSet.addEventListener('click', () => {
    sendHost('update_settings', {
      settings: {
        tempo: el.tsTempo.value,
        difficulty: el.tsDiff.value,
        coopPassRate: Number(el.tsPassRate.value) || 65,
        quizSubject: el.tsSubject.value || '전체',
        quizEnabled: el.tsQuizOn.checked,
        emotes: el.tsEmotes.checked,
        fillBots: el.tsFillBots.checked,
        introMode: el.tsIntroMode.value || 'manual',
        mutator: el.tsMutator ? el.tsMutator.value : 'none',
        mapVariant: el.tsMapVariant ? el.tsMapVariant.value : 'auto'
      }
    });
    el.setModal.classList.add('hidden');
  });
  el.btnResetRec.addEventListener('click', () => {
    if (confirm('우리 반 최고 기록을 초기화할까요?')) sendHost('reset_record');
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  let pendingBackupSave = false;
  let gqSeq = 0;

  el.btnPinSubmit.addEventListener('click', () => submitTeacherPin(el.pinInput.value));
  el.pinInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitTeacherPin(el.pinInput.value);
  });

  el.btnAddQuiz.addEventListener('click', () => {
    const q = el.tqQuestion.value.trim();
    const choices = el.tqChoices.map((i) => i.value.trim());
    if (!q || choices.some((c) => !c)) { notice('문제와 보기 4개를 모두 입력해 주세요!'); return; }
    pendingBackupSave = true;
    sendHost('add_quiz', {
      quiz: { subject: el.tqSubject.value.trim() || '우리반', question: q, choices, answer: Number(el.tqAnswer.value) }
    });
    el.tqQuestion.value = '';
    el.tqChoices.forEach((i) => { i.value = ''; });
  });

  el.btnBulkAdd.addEventListener('click', () => {
    const raw = el.tqBulkText.value.trim();
    if (!raw) { notice('붙여넣을 퀴즈 내용을 입력해 주세요!'); return; }
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = [];
    const skipped = [];
    lines.forEach((line, idx) => {
      const parts = line.split('|').map((s) => s.trim());
      const ansNum = Number(parts[6]);
      const validAns = Number.isInteger(ansNum) && ansNum >= 1 && ansNum <= 4;
      if (parts.length < 7 || !parts[1] || !parts[2] || !parts[3] || !parts[4] || !parts[5] || !validAns) {
        skipped.push(idx + 1);
        return;
      }
      parsed.push({
        subject: parts[0] || '우리반',
        question: parts[1],
        choices: [parts[2], parts[3], parts[4], parts[5]],
        answer: ansNum - 1
      });
    });
    if (parsed.length === 0) {
      notice('형식에 맞는 문제가 없습니다.\n예: 수학 | 7×8은? | 54 | 56 | 63 | 64 | 2');
      return;
    }
    if (skipped.length > 0) {
      notice(`형식 오류로 ${skipped.join(', ')}번째 줄은 건너뛰고 ${parsed.length}문항을 추가합니다.`);
    }
    pendingBackupSave = true;
    sendHost('bulk_add_quizzes', { quizzes: parsed });
    el.tqBulkText.value = '';
  });

  el.btnRestoreBackup.addEventListener('click', () => {
    const bk = loadQuizBackup();
    if (!bk || bk.length === 0) {
      notice('브라우저에 백업된 퀴즈가 없습니다.');
      return;
    }
    if (confirm(`브라우저에 백업된 ${bk.length}문항으로 서버 퀴즈를 복원할까요?`)) {
      sendHost('replace_quizzes', { quizzes: bk });
    }
  });

  el.btnResetQuiz.addEventListener('click', () => {
    if (confirm('서버 퀴즈를 기본 문항으로 되돌릴까요? (브라우저에 저장된 커스텀 백업은 유지됩니다)')) {
      // pendingBackupSave를 켜지 않아 교사 브라우저 백업이 기본 퀴즈로 덮어씌워지는 사고를 방지!
      sendHost('reset_quizzes');
    }
  });

  updateBackupStatus();

  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (!el.bossIntroModal.classList.contains('hidden') && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      Audio.playClick();
      sendHost('skip_boss_intro');
    }
  });

  let lastTs = performance.now();
  let lastIntroDomTs = 0;
  // 학급 퀴즈의 남은 시간. 서버는 누가 답할 때만 알려 주므로 그 사이는 화면이 스스로 센다
  let lastGqDomTs = 0;
  function tickGqTimer() {
    if (!gqEndAt) return;
    if (el.gqModal.classList.contains('hidden')) { gqEndAt = 0; return; }
    const left = Math.max(0, (gqEndAt - performance.now()) / 1000);
    el.tgqTimerText.textContent = `${Math.ceil(left)}초`;
    el.gqModal.querySelectorAll('.coop-quiz-card, .coop-progress-wrap').forEach((n) => n.classList.toggle('urgent-3s', left <= 3));
  }
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (bossIntroTimeLeft > 0) {
      bossIntroTimeLeft = Math.max(0, bossIntroTimeLeft - dt);
      if (ts - lastIntroDomTs >= 100) {
        lastIntroDomTs = ts;
        const txt = el.bossIntroCard.querySelector('#bi-countdown-text');
        if (txt) txt.textContent = `${Math.max(1, Math.ceil(bossIntroTimeLeft))}초 후 전투 시작!`;
      }
    }
    if (ts - lastGqDomTs >= 100) { lastGqDomTs = ts; tickGqTimer(); }
    if (!el.spectateView.classList.contains('hidden') && !MatchScene.covers) {
      renderer.render(latestSnap, dt);
    }
    requestAnimationFrame(frame);
  }

  connect();
  requestAnimationFrame(frame);
})();
