// 별빛 아레나 — 메인 앱 컨트롤러 (단계별 보스 챌린지, 퀴즈 보호막/구출/업그레이드, 템포·과목 설정)
(() => {
  const { CONFIG, CHARACTERS, getCharacterById, Audio, QuizBank, Engine, Renderer } = window.Starlight;

  const SETTINGS_KEY = 'starlight_arena_settings_v2';
  const RECORD_KEY = 'starlight_arena_best_stage_v1';

  const settings = loadSettings();
  let bestRecord = loadBestRecord();
  Audio.setEnabled(settings.soundEnabled);
  Audio.setBgmEnabled(settings.bgmEnabled !== false);

  let selectedMode = CONFIG.MODES.BOSS_RAID;
  let startStage = 1; // 보스전을 시작할 단계. 새로 고치면 1단계로 돌아간다
  let selectedCharId = 'spark';

  const canvas = document.getElementById('game-canvas');
  const engine = new Engine();
  const renderer = new Renderer(canvas);

  const keys = {};
  const input = {
    moveX: 0,
    moveY: 0,
    mouseX: window.innerWidth / 2,
    mouseY: window.innerHeight / 2,
    aimWorldX: 0,
    aimWorldY: 0,
    fireHeld: false,
    autoFirePressed: false,
    superPressed: false,
    superAt: false, // 오른쪽 클릭: 마우스가 가리키는 자리에 궁극기를 쓴다
    usingTouch: false,
    touchMoveX: 0,
    touchMoveY: 0
  };

  const el = {
    lobby: document.getElementById('lobby-screen'),
    hud: document.getElementById('game-hud'),
    playerName: document.getElementById('input-player-name'),
    lobbyBestStage: document.getElementById('lobby-best-stage'),
    charGrid: document.getElementById('character-grid'),
    charDetail: document.getElementById('character-detail'),
    settingsSummary: document.getElementById('lobby-settings-summary'),
    btnStart: document.getElementById('btn-start-game'),
    btnBgmLobby: document.getElementById('btn-bgm-lobby'),
    btnBgmHud: document.getElementById('btn-bgm-hud'),
    btnSoundLobby: document.getElementById('btn-sound-lobby'),
    btnSoundHud: document.getElementById('btn-sound-hud'),
    btnOpenTeacher: document.getElementById('btn-open-teacher'),

    btnPause: document.getElementById('btn-pause'),
    btnToggleAutoAim: document.getElementById('btn-toggle-autoaim'),
    btnToggleAutoFire: document.getElementById('btn-toggle-autofire'),
    scoreboardStar: document.getElementById('scoreboard-star'),
    scoreboardBoss: document.getElementById('scoreboard-boss'),
    scoreboardRoyale: document.getElementById('scoreboard-royale'),
    hudRoyaleAlive: document.getElementById('hud-royale-alive'),
    hudRoyaleStars: document.getElementById('hud-royale-stars'),
    hudRoyaleKills: document.getElementById('hud-royale-kills'),
    hudRoyaleGas: document.getElementById('hud-royale-gas'),
    hudBlueGems: document.getElementById('hud-blue-gems'),
    hudRedGems: document.getElementById('hud-red-gems'),
    hudTimerStar: document.getElementById('hud-timer-star'),
    hudCountdown: document.getElementById('hud-countdown'),
    hudStageBadge: document.getElementById('hud-stage-badge'),
    hudBossPhase: document.getElementById('hud-boss-phase'),
    hudTimerBoss: document.getElementById('hud-timer-boss'),
    hudAlliesAlive: document.getElementById('hud-allies-alive'),
    hudBossHpTrack: document.getElementById('hud-boss-hp-track'),
    hudBossHpFill: document.getElementById('hud-boss-hp-fill'),
    hudBossHpText: document.getElementById('hud-boss-hp-text'),
    hudCoopStatusRow: document.getElementById('hud-coop-status-row'),
    hudBanner: document.getElementById('hud-banner'),

    hudCharEmoji: document.getElementById('hud-char-emoji'),
    hudBuffBar: document.getElementById('hud-buff-bar'),
    hudHpFill: document.getElementById('hud-hp-fill'),
    hudHpText: document.getElementById('hud-hp-text'),
    hudAmmo: [
      document.getElementById('hud-ammo-0'),
      document.getElementById('hud-ammo-1'),
      document.getElementById('hud-ammo-2')
    ],
    btnSuper: document.getElementById('btn-super'),
    hudSuperPct: document.getElementById('hud-super-pct'),
    btnQuizBoost: document.getElementById('btn-quiz-boost'),
    hudQuizLabel: document.getElementById('hud-quiz-label'),
    hudQuizStatus: document.getElementById('hud-quiz-status'),

    touchJoystickZone: document.getElementById('touch-joystick-zone'),
    joystickKnob: document.getElementById('joystick-knob'),
    touchActions: document.getElementById('touch-actions'),
    btnTouchFire: document.getElementById('btn-touch-fire'),
    btnTouchSuper: document.getElementById('btn-touch-super'),

    quizModal: document.getElementById('quiz-modal'),
    quizSubject: document.getElementById('quiz-subject'),
    quizRewardPill: document.getElementById('quiz-reward-pill'),
    quizTimerFill: document.getElementById('quiz-timer-fill'),
    quizQuestion: document.getElementById('quiz-question'),
    quizChoices: document.getElementById('quiz-choices'),
    quizFeedback: document.getElementById('quiz-feedback'),

    koBannerOverlay: document.getElementById('ko-banner-overlay'),

    stageClearModal: document.getElementById('stage-clear-modal'),
    scNextPreview: document.getElementById('sc-next-preview'),
    scQuizSection: document.getElementById('sc-quiz-section'),
    scQuizSubject: document.getElementById('sc-quiz-subject'),
    scQuizQuestion: document.getElementById('sc-quiz-question'),
    scQuizChoices: document.getElementById('sc-quiz-choices'),
    scQuizFeedback: document.getElementById('sc-quiz-feedback'),
    scUpgradeSection: document.getElementById('sc-upgrade-section'),
    scFallbackSection: document.getElementById('sc-fallback-section'),
    btnScNextDefault: document.getElementById('btn-sc-next-default'),
    btnScFinishNow: document.getElementById('btn-sc-finish-now'),

    pauseModal: document.getElementById('pause-modal'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartMatch: document.getElementById('btn-restart-match'),
    btnPauseTeacher: document.getElementById('btn-pause-teacher'),
    btnExitLobby: document.getElementById('btn-exit-lobby'),

    teacherModal: document.getElementById('teacher-modal'),
    btnCloseTeacher: document.getElementById('btn-close-teacher'),
    btnSaveSettings: document.getElementById('btn-save-settings'),
    btnResetRecord: document.getElementById('btn-reset-record'),
    setTempo: document.getElementById('set-tempo'),
    setDifficulty: document.getElementById('set-difficulty'),
    setQuizSubject: document.getElementById('set-quiz-subject'),
    setDuration: document.getElementById('set-duration'),
    setQuizEnabled: document.getElementById('set-quiz-enabled'),
    setAutoAim: document.getElementById('set-auto-aim'),
    setSoundEnabled: document.getElementById('set-sound-enabled'),
    setBgmEnabled: document.getElementById('set-bgm-enabled'),
    quizCountBadge: document.getElementById('quiz-count-badge'),
    quizBankList: document.getElementById('quiz-bank-list'),
    newQuizSubject: document.getElementById('new-quiz-subject'),
    newQuizAnswer: document.getElementById('new-quiz-answer'),
    newQuizQuestion: document.getElementById('new-quiz-question'),
    newQuizChoices: [
      document.getElementById('new-quiz-c0'),
      document.getElementById('new-quiz-c1'),
      document.getElementById('new-quiz-c2'),
      document.getElementById('new-quiz-c3')
    ],
    btnAddQuiz: document.getElementById('btn-add-quiz'),
    btnResetQuizzes: document.getElementById('btn-reset-quizzes'),

    resultModal: document.getElementById('result-modal'),
    resultTrophy: document.getElementById('result-trophy'),
    resultNewRecord: document.getElementById('result-new-record'),
    resultTitle: document.getElementById('result-title'),
    resultSubtitle: document.getElementById('result-subtitle'),
    resultScorePill: document.getElementById('result-score-pill'),
    resultBadges: document.getElementById('result-badges'),
    resultMyStats: document.getElementById('result-my-stats'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnRetryStage: document.getElementById('btn-retry-stage'),
    btnBackLobby: document.getElementById('btn-back-lobby'),

    bossIntroModal: document.getElementById('boss-intro-modal'),
    bossIntroCard: document.getElementById('boss-intro-card')
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return { ...CONFIG.DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (e) { /* ignore */ }
    return { ...CONFIG.DEFAULT_SETTINGS };
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }

  function loadBestRecord() {
    try {
      const raw = localStorage.getItem(RECORD_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return { clearedStages: 0, reachedStage: 0 };
  }

  function saveBestRecord() {
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(bestRecord)); } catch (e) { /* ignore */ }
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ===== 로비 UI =====
  function renderBestStagePill() {
    if (bestRecord.clearedStages > 0) {
      el.lobbyBestStage.textContent = `🏆 우리 반 최고 기록: ${bestRecord.clearedStages}단계 클리어 (${bestRecord.reachedStage}단계 도달!)`;
    } else if (bestRecord.reachedStage > 0) {
      el.lobbyBestStage.textContent = `🏆 우리 반 최고 기록: ${bestRecord.reachedStage}단계 도전`;
    } else {
      el.lobbyBestStage.textContent = '🏆 우리 반 최고 기록: 첫 번째 도전을 시작해 보세요!';
    }
  }

  function renderCharacterGrid() {
    el.charGrid.innerHTML = '';
    CHARACTERS.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = 'char-card' + (c.id === selectedCharId ? ' selected' : '');
      btn.innerHTML = `
        <div class="char-avatar" style="background:radial-gradient(circle at 30% 25%, ${c.accent}, ${c.color})">
          <img src="assets/sprites/char_${c.id}.png" alt="${c.name}" />
        </div>
        <div class="char-name">${c.name}</div>
        <div class="char-role-mini">${c.roleTag}</div>
      `;
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.playClick();
        selectedCharId = c.id;
        renderCharacterGrid();
        renderCharacterDetail();
      });
      el.charGrid.appendChild(btn);
    });
  }

  function renderStatDots(count) {
    let html = '<div class="stat-dots">';
    for (let i = 1; i <= 5; i++) {
      html += `<span class="stat-dot ${i <= count ? 'filled' : ''}"></span>`;
    }
    return html + '</div>';
  }

  function renderCharacterDetail() {
    const c = getCharacterById(selectedCharId);
    el.charDetail.innerHTML = `
      <div class="detail-top">
        <div class="detail-orb" style="background:radial-gradient(circle at 30% 25%, ${c.accent}, ${c.color})">
          <img src="assets/sprites/char_${c.id}.png" alt="${c.name}" />
        </div>
        <div>
          <div class="detail-name-row">
            <span class="detail-name">${c.name}</span>
            <span class="detail-role-pill" style="background:${c.accent}">${c.role}</span>
          </div>
          <div class="detail-hp-line">체력 <strong>${c.maxHp.toLocaleString()}</strong> · 재장전 <strong>${c.reloadTime}초</strong></div>
        </div>
      </div>
      <div class="stat-bars">
        <div class="stat-row"><span>체력</span>${renderStatDots(c.stats.hp)}</div>
        <div class="stat-row"><span>공격력</span>${renderStatDots(c.stats.power)}</div>
        <div class="stat-row"><span>스피드</span>${renderStatDots(c.stats.speed)}</div>
        <div class="stat-row"><span>팀 지원</span>${renderStatDots(c.stats.support)}</div>
      </div>
      <div class="skill-box"><strong>🎯 기본 공격 — ${c.attackName}</strong><br/>${c.attackDesc}</div>
      <div class="skill-box"><strong>⚡ 궁극기 — ${c.superName}</strong><br/>${c.superDesc}</div>
      <div class="tip-box">💡 <strong>초등 꿀팁:</strong> ${c.tip}</div>
    `;
  }

  function renderSettingsSummary() {
    const tempo = CONFIG.TEMPOS[settings.tempo] || CONFIG.TEMPOS.calm;
    const diff = CONFIG.DIFFICULTIES[settings.difficulty] || CONFIG.DIFFICULTIES.normal;
    el.settingsSummary.innerHTML = `
      <span class="summary-chip">🏃 속도: ${tempo.label}</span>
      <span class="summary-chip">🎚️ ${diff.label}</span>
      <span class="summary-chip">📚 퀴즈 ${settings.quizEnabled ? `ON (${settings.quizSubject})` : 'OFF'}</span>
      <span class="summary-chip">🎯 ${settings.autoAimMode ? '쉬움 오토에임' : '마우스 조준'}</span>
    `;
    el.btnSoundLobby.textContent = settings.soundEnabled ? '🔊 효과음 ON' : '🔇 효과음 OFF';
    el.btnSoundHud.textContent = settings.soundEnabled ? '🔊' : '🔇';
    el.btnBgmLobby.textContent = settings.bgmEnabled !== false ? '🎵 BGM ON' : '🎵 BGM OFF';
    el.btnBgmHud.textContent = settings.bgmEnabled !== false ? '🎵' : '🔇🎵';
    el.btnToggleAutoAim.textContent = settings.autoAimMode ? '🎯 오토에임 ON' : '🎯 마우스 조준';
    el.btnToggleAutoAim.classList.toggle('active', settings.autoAimMode);
    el.btnToggleAutoFire.textContent = settings.autoFireMode ? '🔫 자동공격 ON' : '🔫 자동공격 OFF';
    el.btnToggleAutoFire.classList.toggle('active', !!settings.autoFireMode);
    renderBestStagePill();
  }

  // ===== 교사 설정 & 퀴즈 편집 모달 =====
  let teacherReturnState = null;

  function populateSubjectFilter() {
    const subjects = QuizBank.getSubjects();
    el.setQuizSubject.innerHTML = '';
    subjects.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s === '전체' ? '전체 과목 혼합' : `${s} 집중 출제`;
      el.setQuizSubject.appendChild(opt);
    });
    if (!subjects.includes(settings.quizSubject)) settings.quizSubject = '전체';
    el.setQuizSubject.value = settings.quizSubject;
  }

  function openTeacherModal() {
    Audio.playClick();
    if (engine.state === 'playing') {
      engine.state = 'paused';
      teacherReturnState = 'paused';
    } else {
      teacherReturnState = engine.state;
    }
    populateSubjectFilter();
    el.setTempo.value = settings.tempo;
    el.setDifficulty.value = settings.difficulty;
    el.setDuration.value = String(settings.matchDuration);
    el.setQuizEnabled.checked = settings.quizEnabled;
    el.setAutoAim.checked = settings.autoAimMode;
    el.setSoundEnabled.checked = settings.soundEnabled;
    el.setBgmEnabled.checked = settings.bgmEnabled !== false;
    renderQuizBankList();
    el.teacherModal.classList.remove('hidden');
  }

  function closeTeacherModal() {
    el.teacherModal.classList.add('hidden');
    if (teacherReturnState === 'paused' && !el.lobby.classList.contains('active')) {
      el.pauseModal.classList.remove('hidden');
    }
  }

  function renderQuizBankList() {
    const list = QuizBank.getAll();
    el.quizCountBadge.textContent = String(list.length);
    el.quizBankList.innerHTML = '';
    list.forEach((q, idx) => {
      const row = document.createElement('div');
      row.className = 'quiz-item';
      row.innerHTML = `
        <div>
          <strong>[${escapeHtml(q.subject)}]</strong> ${escapeHtml(q.question)}
          <div style="color:#86efac;font-size:12px;margin-top:2px;">정답: ${q.answer + 1}번 (${escapeHtml(q.choices[q.answer] || '')})</div>
        </div>
        <button class="quiz-item-del" data-idx="${idx}">삭제</button>
      `;
      row.querySelector('.quiz-item-del').addEventListener('click', () => {
        if (!QuizBank.removeQuiz(idx)) {
          alert('최소 1개의 퀴즈는 남아 있어야 해요!');
          return;
        }
        renderQuizBankList();
        populateSubjectFilter();
      });
      el.quizBankList.appendChild(row);
    });
  }

  // ===== 인게임 퀴즈 모달 (보호막 파괴 / 구출 / 파워업) =====
  let activeQuiz = null;
  let activeQuizPurpose = 'powerup';
  let quizTimeLeft = 0;
  let quizLocked = false;
  const QUIZ_LIMIT_SEC = 15; // 초등학생이 천천히 읽고 풀 수 있도록 15초!

  function openQuizBoost() {
    if (engine.state !== 'playing' || !settings.quizEnabled || !engine.quizReady) return;
    Audio.playClick();
    const ctx = engine.getQuizContext();
    engine.state = 'quiz';
    input.fireHeld = false;

    activeQuiz = QuizBank.pickRandom(settings.quizSubject);
    activeQuizPurpose = ctx.purpose;
    quizTimeLeft = QUIZ_LIMIT_SEC;
    quizLocked = false;

    el.quizSubject.textContent = activeQuiz.subject;
    const rewardIconCls = ctx.purpose === 'shield_break' ? 'qbi-shield'
      : (ctx.purpose === 'rescue' ? 'qbi-potion' : 'qbi-boost');
    el.quizRewardPill.innerHTML = `<span class="qbi qbi-sm ${rewardIconCls}" aria-hidden="true"></span> ${escapeHtml(ctx.rewardText)}`;
    el.quizQuestion.textContent = activeQuiz.question;
    el.quizFeedback.classList.add('hidden');
    el.quizTimerFill.style.width = '100%';
    const qCard = el.quizModal.querySelector('.quiz-card');
    const qTrack = el.quizTimerFill.parentElement;
    if (qCard) qCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
    if (qTrack) qTrack.classList.remove('urgent-3s');
    el.quizChoices.innerHTML = '';

    activeQuiz.choices.forEach((text, idx) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-choice-btn';
      btn.innerHTML = `<span style="color:#fde047;margin-right:6px;">${idx + 1}.</span> ${escapeHtml(text)}`;
      btn.addEventListener('click', () => submitQuizAnswer(idx));
      el.quizChoices.appendChild(btn);
    });

    el.quizModal.classList.remove('hidden');
    Audio.duckBgm('quiz');
  }

  function submitQuizAnswer(choiceIdx) {
    if (quizLocked || !activeQuiz) return;
    quizLocked = true;
    const isCorrect = choiceIdx === activeQuiz.answer;
    const buttons = el.quizChoices.querySelectorAll('.quiz-choice-btn');
    buttons.forEach((b, i) => {
      if (i === activeQuiz.answer) b.classList.add('correct');
      else if (i === choiceIdx && !isCorrect) b.classList.add('wrong');
    });

    const qCard = el.quizModal.querySelector('.quiz-card');
    const qTrack = el.quizTimerFill.parentElement;
    if (qCard) {
      qCard.classList.remove('urgent-3s', 'quiz-fx-correct', 'quiz-fx-wrong');
      void qCard.offsetWidth;
      qCard.classList.add(isCorrect ? 'quiz-fx-correct' : 'quiz-fx-wrong');
    }
    if (qTrack) qTrack.classList.remove('urgent-3s');

    const expLine = activeQuiz.explain ? ` (💡 ${activeQuiz.explain})` : '';
    el.quizFeedback.classList.remove('hidden');
    if (isCorrect) {
      el.quizFeedback.style.background = 'rgba(16, 185, 129, 0.25)';
      el.quizFeedback.style.color = '#a7f3d0';
      if (activeQuizPurpose === 'shield_break') {
        el.quizFeedback.textContent = `💥 정답! 보스 퀴즈 보호막이 산산조각 나고 기절합니다!${expLine}`;
      } else if (activeQuizPurpose === 'rescue') {
        el.quizFeedback.textContent = `🤝 정답! 구름 거품에 갇힌 친구들을 모두 구출합니다!${expLine}`;
      } else if (activeQuizPurpose === 'royale_power') {
        el.quizFeedback.textContent = `⭐ 정답! 파워 스타 +1 + 랜덤 버프 아이템(7.5초) 획득!${expLine}`;
      } else {
        el.quizFeedback.textContent = `🎉 정답! 팀 전체 회복 + 궁극기 100% + 협동 화력 버프 발동!${expLine}`;
      }
    } else {
      el.quizFeedback.style.background = 'rgba(225, 29, 72, 0.25)';
      el.quizFeedback.style.color = '#fecdd3';
      el.quizFeedback.textContent = engine.mode === CONFIG.MODES.BOSS_RAID
        ? `😡 오답! 정답은 "${activeQuiz.choices[activeQuiz.answer]}"예요.${expLine}`
        : `💡 아쉬워요! 정답은 "${activeQuiz.choices[activeQuiz.answer]}"예요.${expLine}`;
    }

    const purposeCopy = activeQuizPurpose;
    setTimeout(() => {
      el.quizModal.classList.add('hidden');
      Audio.unduckBgm('quiz');
      activeQuiz = null;
      engine.applyQuizResult(isCorrect, purposeCopy);
    }, 1350);
  }

  // ===== 스테이지 클리어 + 보너스 퀴즈 & 업그레이드 모달 =====
  let stageClearShown = false;
  let stageBonusQuiz = null;
  let stageBonusLocked = false;
  let stageBonusCorrect = false;

  function showStageClearModal() {
    const info = engine.stageClearInfo;
    if (!info) return;
    stageClearShown = true;
    input.fireHeld = false;

    // 클리어 즉시 최고 기록 체크·갱신
    if (engine.startStage === 1 && (info.clearedStage > bestRecord.clearedStages || info.nextStage > bestRecord.reachedStage)) { // 중간 단계부터 시작한 경기는 기록에 넣지 않는다
      bestRecord.clearedStages = Math.max(bestRecord.clearedStages, info.clearedStage);
      bestRecord.reachedStage = Math.max(bestRecord.reachedStage, info.nextStage);
      saveBestRecord();
    }

    el.scNextPreview.textContent = `${info.clearedStage}단계 [${info.clearedBoss.name}] 격파! · 다음 도전: ${info.nextStage}단계 ${info.nextBoss.emoji} ${info.nextBoss.name}`;
    document.querySelectorAll('#stage-clear-modal .upgrade-card').forEach((c) => c.classList.remove('selected'));

    el.scUpgradeSection.classList.add('hidden');
    el.scFallbackSection.classList.add('hidden');
    el.scQuizFeedback.classList.add('hidden');
    el.scQuizSection.classList.remove('quiz-fx-correct', 'quiz-fx-wrong');

    if (settings.quizEnabled) {
      el.scQuizSection.classList.remove('hidden');
      stageBonusQuiz = QuizBank.pickRandom(settings.quizSubject);
      stageBonusLocked = false;
      stageBonusCorrect = false;
      el.scQuizSubject.textContent = `${stageBonusQuiz.subject} · 보너스`;
      el.scQuizQuestion.textContent = stageBonusQuiz.question;
      el.scQuizChoices.innerHTML = '';

      stageBonusQuiz.choices.forEach((text, idx) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-choice-btn';
        btn.innerHTML = `<span style="color:#fde047;margin-right:6px;">${idx + 1}.</span> ${escapeHtml(text)}`;
        btn.addEventListener('click', () => submitStageBonusQuiz(idx));
        el.scQuizChoices.appendChild(btn);
      });
    } else {
      el.scQuizSection.classList.add('hidden');
      stageBonusQuiz = null;
      stageBonusCorrect = false;
      el.scUpgradeSection.classList.remove('hidden');
    }

    el.stageClearModal.classList.remove('hidden');
    Audio.startCeremony();
  }

  function submitStageBonusQuiz(choiceIdx) {
    if (stageBonusLocked || !stageBonusQuiz) return;
    stageBonusLocked = true;
    stageBonusCorrect = choiceIdx === stageBonusQuiz.answer;
    const buttons = el.scQuizChoices.querySelectorAll('.quiz-choice-btn');
    buttons.forEach((b, i) => {
      if (i === stageBonusQuiz.answer) b.classList.add('correct');
      else if (i === choiceIdx && !stageBonusCorrect) b.classList.add('wrong');
    });

    el.scQuizSection.classList.remove('quiz-fx-correct', 'quiz-fx-wrong');
    void el.scQuizSection.offsetWidth;
    el.scQuizSection.classList.add(stageBonusCorrect ? 'quiz-fx-correct' : 'quiz-fx-wrong');

    const expLine = stageBonusQuiz.explain ? ` (💡 ${stageBonusQuiz.explain})` : '';
    el.scQuizFeedback.classList.remove('hidden');
    if (stageBonusCorrect) {
      Audio.playQuizCorrect();
      el.scQuizFeedback.style.background = 'rgba(16, 185, 129, 0.25)';
      el.scQuizFeedback.style.color = '#a7f3d0';
      el.scQuizFeedback.textContent = `🎉 정답입니다! 아래 우리 반 강화 카드 3개 중 1개를 골라 주세요!${expLine}`;
      el.scUpgradeSection.classList.remove('hidden');
    } else {
      Audio.playQuizWrong();
      el.scQuizFeedback.style.background = 'rgba(59, 130, 246, 0.24)';
      el.scQuizFeedback.style.color = '#bfdbfe';
      el.scQuizFeedback.textContent = `💡 정답은 "${stageBonusQuiz.choices[stageBonusQuiz.answer]}"예요!${expLine}`;
      el.scFallbackSection.classList.remove('hidden');
    }
  }

  // ===== 경기 시작 / 종료 / 일시정지 =====
  let bossIntroShown = false;

  // fromStage: 결과 화면의 [이 단계 다시 도전]으로 시작할 단계. 없으면 대기실에서 고른 단계부터
  function startGame(fromStage) {
    Audio.unlock();
    Audio.playClick();
    settings.playerName = el.playerName.value.trim() || '우리반 영웅';
    saveSettings();

    stageClearShown = false;
    resultShown = false;
    bossIntroShown = false;

    el.lobby.classList.add('hidden');
    el.lobby.classList.remove('active');
    el.pauseModal.classList.add('hidden');
    el.resultModal.classList.add('hidden');
    el.quizModal.classList.add('hidden');
    el.stageClearModal.classList.add('hidden');
    el.bossIntroModal.classList.add('hidden');
    el.koBannerOverlay.classList.add('hidden');
    koBannerShown = false;
    el.hud.classList.remove('hidden');

    const isRaid = selectedMode === CONFIG.MODES.BOSS_RAID;
    const isRoyale = selectedMode === CONFIG.MODES.BATTLE_ROYALE;
    el.scoreboardStar.classList.toggle('hidden', isRaid || isRoyale);
    el.scoreboardBoss.classList.toggle('hidden', !isRaid);
    el.scoreboardRoyale.classList.toggle('hidden', !isRoyale);
    el.btnQuizBoost.classList.toggle('hidden', !settings.quizEnabled);

    const ch = getCharacterById(selectedCharId);
    el.hudCharEmoji.innerHTML = `<img src="assets/sprites/char_${ch.id}.png" alt="${ch.name}" />`;

    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouchDevice) {
      input.usingTouch = true;
      el.touchJoystickZone.classList.remove('hidden');
      el.touchActions.classList.remove('hidden');
    }

    engine.startMatch({
      mode: selectedMode,
      startStage: typeof fromStage === 'number' ? fromStage : startStage, // 단추에 바로 이으면 클릭 정보가 들어온다
      characterId: selectedCharId,
      settings
    });
    Audio.clearBgmDuck();
    if (!isRaid && !isRoyale) Audio.playMatchStart(); // 쇼다운은 카운트다운이 끝날 때 울린다
    Audio.startBgm(isRoyale ? 'royale' : 'battle');
    renderSettingsSummary();
  }

  function togglePause() {
    if (engine.state === 'playing') {
      engine.state = 'paused';
      input.fireHeld = false;
      Audio.stopBgm();
      el.pauseModal.classList.remove('hidden');
    } else if (engine.state === 'paused' && el.teacherModal.classList.contains('hidden')) {
      engine.state = 'playing';
      Audio.startBgm(engine.mode === CONFIG.MODES.BATTLE_ROYALE ? 'royale' : 'battle');
      el.pauseModal.classList.add('hidden');
    }
  }

  function returnToLobby() {
    engine.state = 'idle';
    input.fireHeld = false;
    bossIntroShown = false;
    Audio.clearBgmDuck();
    Audio.setBgmRate(1.0);
    Audio.startBgm('lobby');
    el.pauseModal.classList.add('hidden');
    el.resultModal.classList.add('hidden');
    el.quizModal.classList.add('hidden');
    el.stageClearModal.classList.add('hidden');
    el.bossIntroModal.classList.add('hidden');
    el.koBannerOverlay.classList.add('hidden');
    koBannerShown = false;
    el.hud.classList.add('hidden');
    el.lobby.classList.remove('hidden');
    el.lobby.classList.add('active');
    renderSettingsSummary();
  }

  let resultShown = false;
  function showResultModal() {
    const r = engine.result;
    if (!r) return;
    resultShown = true;
    bossIntroShown = false;
    input.fireHeld = false;
    Audio.stopBgm();
    el.stageClearModal.classList.add('hidden');
    el.bossIntroModal.classList.add('hidden');

    let isNewRecord = false;
    if (r.mode === CONFIG.MODES.BOSS_RAID && engine.startStage === 1) {
      if (r.clearedStages > bestRecord.clearedStages || (r.clearedStages === bestRecord.clearedStages && r.reachedStage > bestRecord.reachedStage)) {
        bestRecord.clearedStages = Math.max(bestRecord.clearedStages, r.clearedStages);
        bestRecord.reachedStage = Math.max(bestRecord.reachedStage, r.reachedStage);
        saveBestRecord();
        isNewRecord = true;
      }
    }

    el.resultNewRecord.classList.toggle('hidden', !isNewRecord);
    el.resultTrophy.textContent = r.mode === CONFIG.MODES.BATTLE_ROYALE
      ? (r.placement === 1 ? '🏆' : (r.placement <= 3 ? '🏅' : '⭐'))
      : (r.isDraw ? '🤝' : (r.victory ? '🏆' : '🌟'));
    el.resultTitle.textContent = r.mode === CONFIG.MODES.BATTLE_ROYALE
      ? (r.placement === 1 ? '🏆 1위 우승!! 별빛 쇼다운 챔피언!' : `🏅 ${r.placement}위 달성! (${r.royaleTotal || 16}명 중)`)
      : (r.mode === CONFIG.MODES.BOSS_RAID
        ? (r.clearedStages > 0 ? `🏰 ${r.clearedStages}단계 클리어! (${r.reachedStage}단계 도달)` : '🌟 멋진 첫 도전이었어요!')
        : (r.isDraw ? '멋진 무승부!' : (r.victory ? '승리했어요!' : '정말 잘 싸웠어요!')));
    el.resultSubtitle.textContent = r.subtitle;

    const canRetry = r.mode === CONFIG.MODES.BOSS_RAID && r.retryStage !== startStage;
    el.btnRetryStage.classList.toggle('hidden', !canRetry);
    el.btnRetryStage.textContent = `🔥 ${r.retryStage}단계 ${r.retryStage > r.reachedStage ? '이어서' : '다시'} 도전`;
    el.btnPlayAgain.className = canRetry ? 'btn-secondary' : 'btn-primary';
    el.btnPlayAgain.textContent = canRetry ? `🔄 ${startStage}단계부터 하기` : '🔄 바로 다시 도전하기';

    if (r.mode === CONFIG.MODES.BATTLE_ROYALE) {
      el.resultScorePill.textContent = `최종 순위 ${r.placement}위 / ${r.royaleTotal || 16}명 · 파워 스타 ⭐ ${r.playerStars || 0}개 · 라이벌 처치 💥 ${r.playerKills || 0}명`;
    } else if (r.mode === CONFIG.MODES.STAR_GRAB) {
      el.resultScorePill.textContent = `최종 보석 점수 — 우리 팀 ⭐ ${r.blueGems}  :  ${r.redGems} ⭐ 상대 팀`;
    } else {
      el.resultScorePill.textContent = `도달 단계: ${r.reachedStage}단계 (${r.bossName}) · 보스 보호막 파괴 ${r.bossShieldBreaks}회 · 최고 연속정답 ${r.maxQuizStreak}콤보`;
    }

    el.resultBadges.innerHTML = '';
    r.badges.forEach((b) => {
      const card = document.createElement('div');
      card.className = 'badge-card' + (b.isPlayer ? ' mine' : '');
      card.innerHTML = `
        <div class="badge-icon">${b.icon}</div>
        <div class="badge-title">${b.title}</div>
        <div class="badge-winner">${b.charEmoji} ${escapeHtml(b.winner)}${b.isPlayer ? ' (나!)' : ''}</div>
        <div class="badge-detail">${b.detail}</div>
      `;
      el.resultBadges.appendChild(card);
    });

    const st = r.playerStats;
    el.resultMyStats.innerHTML = `
      <span>🎯 내 피해량 <strong>${(st.damageDealt || 0).toLocaleString()}</strong></span>
      ${r.mode === CONFIG.MODES.BATTLE_ROYALE
        ? `<span>⭐ 파워 스타 <strong>${r.playerStars || 0}개</strong></span><span>💥 라이벌 처치 <strong>${r.playerKills || 0}명</strong></span>`
        : (r.mode === CONFIG.MODES.STAR_GRAB
          ? `<span>🌸 팀 회복 <strong>${(st.healingDone || 0).toLocaleString()}</strong></span><span>⭐ 보석 획득 <strong>${st.gemsCollected || 0}개</strong></span>`
          : `<span>🌸 팀 회복 <strong>${(st.healingDone || 0).toLocaleString()}</strong></span><span>🤝 친구 구출 <strong>${st.rescues || 0}회</strong></span>`)}
      <span>📚 퀴즈 정답 <strong>${st.quizzesSolved || 0}문제</strong></span>
    `;

    el.resultModal.classList.remove('hidden');
  }

  // ===== HUD 업데이트 (최대 10Hz / 100ms 쓰로틀 + 변경 감지 Dirty-Check!) =====
  let lastHudUpdateTs = 0;
  const hudCache = {};
  function setHudText(key, node, val) {
    if (hudCache[key] !== val) { hudCache[key] = val; node.textContent = val; }
  }
  function setHudWidth(key, node, pctStr) {
    if (hudCache[key] !== pctStr) { hudCache[key] = pctStr; node.style.width = pctStr; }
  }
  function setHudClass(key, node, cls, on) {
    if (hudCache[key] !== on) { hudCache[key] = on; node.classList.toggle(cls, on); }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function updateHUD(force = false) {
    if (engine.state === 'idle') return;
    const now = performance.now();
    if (!force && now - lastHudUpdateTs < 100) return;
    lastHudUpdateTs = now;

    const p = engine.player;
    if (!p) return;

    if (engine.mode === CONFIG.MODES.BATTLE_ROYALE) {
      setHudText('rAlive', el.hudRoyaleAlive, `👥 생존 ${engine.royaleAlive} / ${engine.royaleTotal}`);
      const stars = p.powerStars || 0;
      setHudText('rStars', el.hudRoyaleStars, stars > 0 ? `⭐ 파워 ${stars} (+${stars * 10}%)` : '⭐ 파워 0');
      setHudText('rKills', el.hudRoyaleKills, `💥 처치 ${p.stats.knockouts || 0}`);
      const gasTxt = engine.royaleTruce > 0
        ? `🛡️ 전투까지 ${Math.ceil(engine.royaleTruce)}초`
        : engine.royaleGasDelay > 0
        ? `☠️ 독구름 ${Math.ceil(engine.royaleGasDelay)}초`
        : (engine.stormVignette > 0.15 ? '🚨 독구름 위험!' : '☠️ 독구름 수축 중');
      setHudText('rGas', el.hudRoyaleGas, gasTxt);
      setHudClass('rGasDanger', el.hudRoyaleGas, 'danger', engine.stormVignette > 0.15);
    } else if (engine.mode === CONFIG.MODES.STAR_GRAB) {
      const { blue, red } = engine.getTeamGemCounts();
      setHudText('bGem', el.hudBlueGems, `⭐ ${blue}`);
      setHudText('rGem', el.hudRedGems, `${red} ⭐`);
      setHudText('tStar', el.hudTimerStar, formatTime(engine.timeLeft));
      if (engine.countdownTeam) {
        setHudClass('cdHide', el.hudCountdown, 'hidden', false);
        const cdTxt = engine.countdownTeam === 'blue'
          ? `우리 팀 ${Math.ceil(engine.countdownTimer)}초!`
          : `상대 팀 ${Math.ceil(engine.countdownTimer)}초!`;
        setHudText('cdTxt', el.hudCountdown, cdTxt);
        const cdBg = engine.countdownTeam === 'blue' ? '#38bdf8' : '#fb7185';
        if (hudCache.cdBg !== cdBg) { hudCache.cdBg = cdBg; el.hudCountdown.style.background = cdBg; }
      } else {
        setHudClass('cdHide', el.hudCountdown, 'hidden', true);
      }
    } else if (engine.boss) {
      const b = engine.boss;
      const pctStr = `${Math.round(Math.max(0, (b.hp / b.maxHp) * 1000)) / 10}%`;
      setHudText('stg', el.hudStageBadge, `🏰 ${engine.bossStage}단계`);
      setHudText('bPh', el.hudBossPhase, `${b.spec.emoji} ${b.spec.name} · ${b.phase}페이즈`);
      setHudText('tBoss', el.hudTimerBoss, formatTime(engine.timeLeft));
      setHudWidth('bHpW', el.hudBossHpFill, pctStr);
      setHudClass('bSh', el.hudBossHpTrack, 'shielded', !!b.quizShieldActive);
      setHudClass('bJolt', el.hudBossHpTrack, 'jolt', engine.bossHpJoltTimer > 0);
      const hpTxt = b.quizShieldActive
        ? `🚨 [${b.spec.ultimateName}] ${Math.max(1, Math.ceil(b.ultimateTimer))}초 전! [Q] 퀴즈로 저지! (${Math.ceil(b.hp).toLocaleString()})`
        : `${Math.ceil(b.hp).toLocaleString()} / ${b.maxHp.toLocaleString()}`;
      setHudText('bHpT', el.hudBossHpText, hpTxt);

      let aliveCount = 0;
      for (const a of engine.actors) if (a.team === 'blue' && !a.trapped && !a.dead) aliveCount++;
      setHudText('allies', el.hudAlliesAlive, `👥 ${aliveCount}/6 활동 중`);

      const chips = [];
      if (engine.quizStreak >= 2) chips.push(`<span class="coop-chip">🔥 ${engine.quizStreak}연속 퀴즈 콤보!</span>`);
      if (engine.teamPowerBonus > 0) chips.push(`<span class="coop-chip">⚔️ 팀 화력 +${Math.round(engine.teamPowerBonus * 100)}%</span>`);
      if (engine.teamBuffTimer > 0) chips.push(`<span class="coop-chip">✨ 퀴즈 시너지 버프 (${Math.ceil(engine.teamBuffTimer)}초)</span>`);
      const chipsHtml = chips.join('');
      if (chips.length > 0) {
        setHudClass('chipHide', el.hudCoopStatusRow, 'hidden', false);
        if (hudCache.chipsHtml !== chipsHtml) { hudCache.chipsHtml = chipsHtml; el.hudCoopStatusRow.innerHTML = chipsHtml; }
      } else {
        setHudClass('chipHide', el.hudCoopStatusRow, 'hidden', true);
      }
    }

    if (engine.banner) {
      const changed = hudCache.bnTxt !== engine.banner.text;
      setHudClass('bnHide', el.hudBanner, 'hidden', false);
      setHudText('bnTxt', el.hudBanner, engine.banner.text);
      if (hudCache.bnCol !== engine.banner.color) { hudCache.bnCol = engine.banner.color; el.hudBanner.style.outlineColor = engine.banner.color; }
      if (changed) {
        el.hudBanner.style.animation = 'none';
        void el.hudBanner.offsetWidth;
        el.hudBanner.style.animation = '';
      }
    } else {
      setHudClass('bnHide', el.hudBanner, 'hidden', true);
    }

    const hpPctStr = `${Math.round(Math.max(0, (p.hp / p.maxHp) * 1000)) / 10}%`;
    setHudWidth('pHpW', el.hudHpFill, hpPctStr);
    setHudText('pHpT', el.hudHpText, `${Math.ceil(p.hp)} / ${p.maxHp}`);

    const healing = !!p.wasRegening && !p.dead && !p.trapped;
    setHudClass('pHeal', el.hudHpFill, 'healing', healing);

    if (el.hudBuffBar) {
      const pills = [];
      if (healing) pills.push('<span class="buff-pill buff-heal">💚 체력 회복 중</span>');
      if ((p.speedBuffTimer || 0) > 0.05) {
        const s = p.speedBuffTimer;
        pills.push(`<span class="buff-pill buff-speed${s <= 2 ? ' low' : ''}">⚡ 질주 ${s.toFixed(1)}s</span>`);
      }
      if ((p.shieldTimer || 0) > 0.05) {
        const s = p.shieldTimer;
        pills.push(`<span class="buff-pill buff-shield${s <= 2 ? ' low' : ''}">🛡️ 방패 ${s.toFixed(1)}s</span>`);
      }
      if ((p.blitzTimer || 0) > 0.05) pills.unshift(`<span class="buff-pill buff-blitz">💫 별빛 난사 ${p.blitzTimer.toFixed(1)}s</span>`);
      if ((p.furyBuffTimer || 0) > 0.05) {
        const s = p.furyBuffTimer;
        pills.push(`<span class="buff-pill buff-fury${s <= 2 ? ' low' : ''}">🔥 광폭 ${s.toFixed(1)}s</span>`);
      }
      const buffHtml = pills.join('');
      setHudClass('buffHide', el.hudBuffBar, 'hidden', pills.length === 0);
      if (hudCache.buffHtml !== buffHtml) {
        hudCache.buffHtml = buffHtml;
        el.hudBuffBar.innerHTML = buffHtml;
      }
    }

    for (let i = 0; i < 3; i++) {
      const fillStr = `${Math.round(Math.max(0, Math.min(1, p.ammo - i)) * 100)}%`;
      setHudWidth(`am${i}`, el.hudAmmo[i], fillStr);
    }

    const superReady = p.superCharge >= 100;
    if (hudCache.supReady !== superReady) {
      hudCache.supReady = superReady;
      el.btnSuper.disabled = !superReady;
      el.btnSuper.classList.toggle('ready', superReady);
      el.btnTouchSuper.disabled = !superReady;
    }
    setHudText('supPct', el.hudSuperPct, superReady ? '준비!' : `${Math.floor(p.superCharge)}%`);

    if (settings.quizEnabled) {
      const qCtx = engine.getQuizContext();
      const qDis = !engine.quizReady;
      if (hudCache.qDis !== qDis) { hudCache.qDis = qDis; el.btnQuizBoost.disabled = qDis; }
      setHudClass('qRdy', el.btnQuizBoost, 'ready', engine.quizReady && !qCtx.urgent);
      setHudClass('qUrg', el.btnQuizBoost, 'urgent', engine.quizReady && qCtx.urgent);
      const qLbl = `${qCtx.buttonLabel} <small>[Q]</small>`;
      if (hudCache.qLbl !== qLbl) { hudCache.qLbl = qLbl; el.hudQuizLabel.innerHTML = qLbl; }
      setHudText('qSt', el.hudQuizStatus, engine.quizReady ? (qCtx.urgent ? '지금!' : '도전!') : `${Math.ceil(engine.quizTimer)}초`);
    }
  }

  // ===== 이벤트 리스너 =====
  document.querySelectorAll('.mode-card').forEach((card) => {
    card.addEventListener('click', () => {
      Audio.unlock();
      Audio.playClick();
      document.querySelectorAll('.mode-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedMode = card.dataset.mode;
    });
  });

  // 보스를 누르면 그 단계부터 시작한다
  const bossMinis = [...document.querySelectorAll('.boss-mini[data-stage]')];
  const showStartStage = () => {
    bossMinis.forEach((b) => b.classList.toggle('on', Number(b.dataset.stage) === startStage));
    document.getElementById('lobby-start-stage').textContent = startStage > 1
      ? `${startStage}단계부터 시작해요. 앞 단계 보상을 받고 시작하고, 최고 기록에는 남지 않아요`
      : '보스를 누르면 그 단계부터 시작해요';
  };
  bossMinis.forEach((b) => b.addEventListener('click', () => { startStage = Number(b.dataset.stage); showStartStage(); }));
  showStartStage();

  el.btnStart.addEventListener('click', startGame);

  function toggleSound() {
    settings.soundEnabled = !settings.soundEnabled;
    Audio.setEnabled(settings.soundEnabled);
    if (settings.soundEnabled) Audio.playClick();
    saveSettings();
    renderSettingsSummary();
  }
  el.btnSoundLobby.addEventListener('click', toggleSound);
  el.btnSoundHud.addEventListener('click', toggleSound);

  function toggleBgm() {
    settings.bgmEnabled = !(settings.bgmEnabled !== false);
    Audio.setBgmEnabled(settings.bgmEnabled);
    if (settings.bgmEnabled) {
      if (engine.state === 'playing') {
        Audio.startBgm(engine.mode === CONFIG.MODES.BATTLE_ROYALE ? 'royale' : 'battle');
      } else if (engine.state === 'idle') {
        Audio.startBgm('lobby');
      }
    }
    Audio.playClick();
    saveSettings();
    renderSettingsSummary();
  }
  el.btnBgmLobby.addEventListener('click', toggleBgm);
  el.btnBgmHud.addEventListener('click', toggleBgm);

  el.btnToggleAutoAim.addEventListener('click', () => {
    Audio.playClick();
    settings.autoAimMode = !settings.autoAimMode;
    engine.settings.autoAimMode = settings.autoAimMode;
    saveSettings();
    renderSettingsSummary();
  });

  function toggleAutoFire() {
    Audio.playClick();
    settings.autoFireMode = !settings.autoFireMode;
    engine.settings.autoFireMode = settings.autoFireMode;
    saveSettings();
    renderSettingsSummary();
  }
  el.btnToggleAutoFire.addEventListener('click', toggleAutoFire);

  el.btnOpenTeacher.addEventListener('click', openTeacherModal);
  el.btnPauseTeacher.addEventListener('click', () => {
    el.pauseModal.classList.add('hidden');
    openTeacherModal();
  });
  el.btnCloseTeacher.addEventListener('click', closeTeacherModal);

  el.btnSaveSettings.addEventListener('click', () => {
    settings.tempo = el.setTempo.value;
    settings.difficulty = el.setDifficulty.value;
    settings.quizSubject = el.setQuizSubject.value || '전체';
    settings.matchDuration = Number(el.setDuration.value) || 120;
    settings.quizEnabled = el.setQuizEnabled.checked;
    settings.autoAimMode = el.setAutoAim.checked;
    settings.soundEnabled = el.setSoundEnabled.checked;
    settings.bgmEnabled = el.setBgmEnabled.checked;
    Audio.setEnabled(settings.soundEnabled);
    Audio.setBgmEnabled(settings.bgmEnabled);
    engine.settings = { ...settings };
    engine.tempo = CONFIG.TEMPOS[settings.tempo] || CONFIG.TEMPOS.calm;
    engine.diff = CONFIG.DIFFICULTIES[settings.difficulty] || CONFIG.DIFFICULTIES.normal;
    el.btnQuizBoost.classList.toggle('hidden', !settings.quizEnabled);
    saveSettings();
    renderSettingsSummary();
    Audio.playClick();
    closeTeacherModal();
  });

  el.btnResetRecord.addEventListener('click', () => {
    if (confirm('우리 반 최고 도달 단계 기록을 초기화할까요?')) {
      bestRecord = { clearedStages: 0, reachedStage: 0 };
      saveBestRecord();
      renderBestStagePill();
      Audio.playClick();
    }
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  el.btnAddQuiz.addEventListener('click', () => {
    const q = el.newQuizQuestion.value.trim();
    const choices = el.newQuizChoices.map((i) => i.value.trim());
    if (!q || choices.some((c) => !c)) {
      alert('문제와 보기 4개를 모두 입력해 주세요!');
      return;
    }
    QuizBank.addQuiz({
      subject: el.newQuizSubject.value.trim() || '우리반',
      question: q,
      choices,
      answer: Number(el.newQuizAnswer.value)
    });
    el.newQuizQuestion.value = '';
    el.newQuizChoices.forEach((i) => { i.value = ''; });
    Audio.playClick();
    renderQuizBankList();
    populateSubjectFilter();
  });

  el.btnResetQuizzes.addEventListener('click', () => {
    if (confirm('기본 초등 3~6학년 퀴즈(32문항)로 되돌릴까요?')) {
      QuizBank.resetDefaults();
      renderQuizBankList();
      populateSubjectFilter();
    }
  });

  // 스테이지 클리어 업그레이드 & 다음 단계 버튼 (선택 강조 연출 후 다음 단계 진입!)
  let upgradePicking = false;
  document.querySelectorAll('.upgrade-card').forEach((card) => {
    card.addEventListener('click', () => {
      if (upgradePicking) return;
      upgradePicking = true;
      Audio.playClick();
      const upId = card.dataset.upgrade;
      document.querySelectorAll('#stage-clear-modal .upgrade-card').forEach((c) => c.classList.toggle('selected', c === card));
      setTimeout(() => {
        el.stageClearModal.classList.add('hidden');
        Audio.startBgm('battle');
        stageClearShown = false;
        upgradePicking = false;
        engine.advanceToNextStage(upId, stageBonusCorrect);
      }, 280);
    });
  });

  el.btnScNextDefault.addEventListener('click', () => {
    Audio.playClick();
    el.stageClearModal.classList.add('hidden');
    Audio.startBgm('battle');
    stageClearShown = false;
    engine.advanceToNextStage('heal', false);
  });

  el.btnScFinishNow.addEventListener('click', () => {
    Audio.playClick();
    el.stageClearModal.classList.add('hidden');
    Audio.stopBgm();
    stageClearShown = false;
    engine.finishRaidNow();
  });

  el.btnPause.addEventListener('click', togglePause);
  el.btnResume.addEventListener('click', togglePause);
  el.btnRestartMatch.addEventListener('click', startGame);
  el.btnExitLobby.addEventListener('click', returnToLobby);
  el.btnPlayAgain.addEventListener('click', startGame);
  el.btnRetryStage.addEventListener('click', () => startGame(engine.result.retryStage));
  el.btnBackLobby.addEventListener('click', returnToLobby);

  el.btnSuper.addEventListener('click', () => {
    if (engine.state === 'playing') input.superPressed = true;
  });
  el.btnQuizBoost.addEventListener('click', openQuizBoost);

  // 키보드 입력
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }
    const code = e.code;
    keys[code] = true;

    if (engine.state === 'boss_intro' && (code === 'Space' || code === 'Enter')) {
      e.preventDefault();
      Audio.playClick();
      Audio.playMatchStart();
      engine.skipBossIntro();
      return;
    }

    if (engine.state === 'quiz' && !quizLocked) {
      if (code === 'Digit1') submitQuizAnswer(0);
      else if (code === 'Digit2') submitQuizAnswer(1);
      else if (code === 'Digit3') submitQuizAnswer(2);
      else if (code === 'Digit4') submitQuizAnswer(3);
      return;
    }

    if (engine.state === 'stage_clear' && stageBonusQuiz && !stageBonusLocked) {
      if (code === 'Digit1') submitStageBonusQuiz(0);
      else if (code === 'Digit2') submitStageBonusQuiz(1);
      else if (code === 'Digit3') submitStageBonusQuiz(2);
      else if (code === 'Digit4') submitStageBonusQuiz(3);
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (engine.state === 'playing' || engine.state === 'paused') {
        e.preventDefault();
        togglePause();
      }
    } else if (code === 'Space') {
      if (engine.state === 'playing') {
        e.preventDefault();
        input.superPressed = true;
      }
    } else if (code === 'KeyE') {
      if (engine.state === 'playing') input.autoFirePressed = true;
    } else if (code === 'KeyF') {
      if (engine.state === 'playing') toggleAutoFire();
    } else if (code === 'KeyQ') {
      if (engine.state === 'playing') openQuizBoost();
    }
  });

  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousemove', (e) => {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (engine.state !== 'playing') return;
    Audio.unlock();
    if (e.button === 0) input.fireHeld = true;
    else if (e.button === 2) input.superPressed = input.superAt = true;
  });

  window.addEventListener('mouseup', (e) => { if (e.button === 0) input.fireHeld = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // 터치 가상 조이스틱
  let joyTouchId = null;
  el.touchJoystickZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    Audio.unlock();
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystick(t.clientX, t.clientY);
  }, { passive: false });

  el.touchJoystickZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY);
    }
  }, { passive: false });

  function resetJoystick() {
    joyTouchId = null;
    input.touchMoveX = 0;
    input.touchMoveY = 0;
    el.joystickKnob.style.transform = 'translate(-50%, -50%)';
  }
  el.touchJoystickZone.addEventListener('touchend', resetJoystick);
  el.touchJoystickZone.addEventListener('touchcancel', resetJoystick);

  function updateJoystick(clientX, clientY) {
    const rect = el.touchJoystickZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    input.touchMoveX = dx / maxR;
    input.touchMoveY = dy / maxR;
    el.joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  el.btnTouchFire.addEventListener('touchstart', (e) => {
    e.preventDefault(); Audio.unlock(); input.fireHeld = true;
  }, { passive: false });
  el.btnTouchFire.addEventListener('touchend', () => { input.fireHeld = false; });
  el.btnTouchSuper.addEventListener('touchstart', (e) => {
    e.preventDefault(); Audio.unlock(); input.superPressed = true;
  }, { passive: false });

  window.addEventListener('resize', () => renderer.resize());

  // ===== 메인 60fps 루프 =====
  let lastTs = performance.now();
  let koBannerShown = false;

  function syncKoBanner(active, bossName) {
    if (active === koBannerShown) return;
    koBannerShown = active;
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

  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (engine.state === 'quiz' && activeQuiz && !quizLocked) {
      quizTimeLeft -= dt;
      el.quizTimerFill.style.width = `${Math.max(0, (quizTimeLeft / QUIZ_LIMIT_SEC) * 100)}%`;
      const isUrgent = quizTimeLeft <= 3.0;
      const qCard = el.quizModal.querySelector('.quiz-card');
      const qTrack = el.quizTimerFill.parentElement;
      if (qCard) qCard.classList.toggle('urgent-3s', isUrgent);
      if (qTrack) qTrack.classList.toggle('urgent-3s', isUrgent);
      if (quizTimeLeft <= 0) submitQuizAnswer(-1);
    }

    let kx = 0;
    let ky = 0;
    if (keys.KeyW || keys.ArrowUp) ky -= 1;
    if (keys.KeyS || keys.ArrowDown) ky += 1;
    if (keys.KeyA || keys.ArrowLeft) kx -= 1;
    if (keys.KeyD || keys.ArrowRight) kx += 1;

    input.moveX = Math.abs(input.touchMoveX) > 0.08 ? input.touchMoveX : kx;
    input.moveY = Math.abs(input.touchMoveY) > 0.08 ? input.touchMoveY : ky;

    if (engine.state === 'boss_intro') {
      if (!bossIntroShown && engine.bossIntroInfo && window.Starlight.BossIntro) {
        bossIntroShown = true;
        input.fireHeld = false;
        window.Starlight.BossIntro.renderInto(el.bossIntroCard, { ...engine.bossIntroInfo, hero: selectedCharId });
        Audio.playBossIntro();
        el.bossIntroModal.classList.remove('hidden');
        const skipBtn = el.bossIntroCard.querySelector('#btn-bi-skip');
        if (skipBtn) {
          skipBtn.addEventListener('click', () => {
            Audio.playClick();
            Audio.playMatchStart();
            engine.skipBossIntro();
          });
        }
      }
      engine.updateBossIntro(dt);
      if (!engine.bossIntroManual) {
        const txt = el.bossIntroCard.querySelector('#bi-countdown-text');
        if (txt) txt.textContent = `${Math.max(1, Math.ceil(engine.bossIntroTimer))}초 후 전투 시작!`;
      }
      updateHUD();
      if (engine.state !== 'boss_intro') {
        el.bossIntroModal.classList.add('hidden');
        bossIntroShown = false;
      }
    } else {
      if (bossIntroShown) {
        el.bossIntroModal.classList.add('hidden');
        bossIntroShown = false;
      }
      if (engine.state === 'playing') {
        const worldAim = renderer.screenToWorld(input.mouseX, input.mouseY, engine);
        input.aimWorldX = worldAim.x;
        input.aimWorldY = worldAim.y;

        engine.update(dt, input);
        input.superPressed = input.superAt = false;
        input.autoFirePressed = false;
        syncKoBanner(!!engine.koBannerActive, engine.boss && engine.boss.spec.name);
        if (engine.state === 'stage_clear' && !stageClearShown) {
          showStageClearModal();
        } else if (engine.state === 'ended' && !resultShown) {
          showResultModal();
        }
        Audio.setBgmDuck(engine.bossDefeatTimer > 0 || !!engine.koBannerActive, 'ko');
        updateHUD();
        const isPhase2OrBelow = engine.mode === CONFIG.MODES.BOSS_RAID && engine.boss
          && (engine.boss.phase >= 2 || (engine.boss.hp / Math.max(1, engine.boss.maxHp)) <= 0.5);
        const isBrFinal = engine.mode === CONFIG.MODES.BATTLE_ROYALE && engine.royaleAlive <= 4;
        Audio.setBgmRate((isPhase2OrBelow || isBrFinal) ? 1.08 : 1.0);
        const intenseNow = (engine.mode === CONFIG.MODES.BOSS_RAID && engine.boss && engine.boss.phase >= 3)
          || (engine.mode === CONFIG.MODES.STAR_GRAB && engine.timeLeft <= 30)
          || isBrFinal;
        const baseTrack = engine.mode === CONFIG.MODES.BATTLE_ROYALE ? 'royale' : 'battle';
        Audio.setBgmIntensity(intenseNow ? 'intense' : baseTrack);
      } else if (engine.state === 'ended' && !resultShown) {
        showResultModal();
      }
    }

    renderer.render(engine, input);
    requestAnimationFrame(frame);
  }

  // 로비 최초 클릭/터치 시 밝은 로비 BGM 자동 시작 (브라우저 자동재생 정책 준수!)
  const startLobbyBgmOnce = () => {
    Audio.unlock();
    if (engine.state === 'idle' && settings.bgmEnabled !== false) {
      Audio.startBgm('lobby');
    }
    window.removeEventListener('pointerdown', startLobbyBgmOnce);
    window.removeEventListener('keydown', startLobbyBgmOnce);
  };
  window.addEventListener('pointerdown', startLobbyBgmOnce);
  window.addEventListener('keydown', startLobbyBgmOnce);

  el.playerName.value = settings.playerName || '우리반 영웅';
  populateSubjectFilter();
  renderCharacterGrid();
  renderCharacterDetail();
  renderSettingsSummary();
  requestAnimationFrame(frame);
})();
