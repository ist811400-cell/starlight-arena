// 별빛 아레나 — 학생용 16인+ 멀티플레이 클라이언트 컨트롤러
(() => {
  const { CHARACTERS, getCharacterById, Audio, MPRenderer } = window.Starlight;

  const canvas = document.getElementById('game-canvas');
  const renderer = new MPRenderer(canvas, { spectateMode: false });

  const STU_SESSION_KEY = 'starlight_student_session_v1';

  let ws = null;
  let myId = null;
  let joined = false;
  let selectedCharId = 'spark';
  let autoAim = false;
  let autoFire = false;
  let soundOn = true;
  let bgmOn = false; // 교실 에코 방지: 학생 기본값 BGM OFF + 내 효과음만 ON
  Audio.setRoleProfile('student');
  let latestSnap = null;
  let quizEnabled = true;
  let currentGameMode = 'boss_raid';
  let myPlacement = 0;

  const keys = {};
  const input = {
    mx: 0, my: 0,
    mouseX: window.innerWidth / 2, mouseY: window.innerHeight / 2,
    aimAngle: 0, aimDist: 280,
    fire: false, superReq: false,
    touchX: 0, touchY: 0, usingTouch: false
  };

  let activePQ = null;
  let pqTimer = 0;
  let activeGQ = null;
  let gqAnswered = false;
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
    waitingBox: document.getElementById('waiting-box'),
    waitingCountText: document.getElementById('waiting-count-text'),
    rosterCount: document.getElementById('stu-roster-count'),
    rosterPills: document.getElementById('stu-roster-pills'),
    charGrid: document.getElementById('stu-char-grid'),
    charDetail: document.getElementById('stu-char-detail'),
    btnBgmLobby: document.getElementById('btn-bgm-student'),
    btnBgmHud: document.getElementById('btn-stu-bgm'),
    btnSoundLobby: document.getElementById('btn-sound-student'),
    btnSoundHud: document.getElementById('btn-stu-sound'),
    btnAutoAim: document.getElementById('btn-stu-autoaim'),
    btnAutoFire: document.getElementById('btn-stu-autofire'),

    bossBoard: document.getElementById('stu-boss-board'),
    royaleBoard: document.getElementById('stu-royale-board'),
    royaleAlive: document.getElementById('stu-royale-alive'),
    royaleStars: document.getElementById('stu-royale-stars'),
    royaleKills: document.getElementById('stu-royale-kills'),
    royaleGas: document.getElementById('stu-royale-gas'),
    playerDock: document.getElementById('stu-player-dock'),
    spectateBar: document.getElementById('stu-spectate-bar'),
    spectateText: document.getElementById('stu-spectate-text'),
    btnSpectateNext: document.getElementById('btn-spectate-next'),
    stageBadge: document.getElementById('stu-stage-badge'),
    bossTitle: document.getElementById('stu-boss-title'),
    timer: document.getElementById('stu-timer'),
    alive: document.getElementById('stu-alive'),
    bossHpFill: document.getElementById('stu-boss-hp-fill'),
    bossHpText: document.getElementById('stu-boss-hp-text'),
    banner: document.getElementById('stu-banner'),

    hudEmoji: document.getElementById('stu-hud-emoji'),
    buffBar: document.getElementById('stu-buff-bar'),
    hpFill: document.getElementById('stu-hp-fill'),
    hpText: document.getElementById('stu-hp-text'),
    ammo: [
      document.getElementById('stu-ammo-0'),
      document.getElementById('stu-ammo-1'),
      document.getElementById('stu-ammo-2')
    ],
    btnSuper: document.getElementById('btn-stu-super'),
    superPct: document.getElementById('stu-super-pct'),
    btnQuiz: document.getElementById('btn-stu-quiz'),
    quizCd: document.getElementById('stu-quiz-cd'),

    touchJoy: document.getElementById('touch-joystick-zone'),
    joyKnob: document.getElementById('joystick-knob'),
    touchActions: document.getElementById('touch-actions'),
    btnTouchFire: document.getElementById('btn-touch-fire'),
    btnTouchSuper: document.getElementById('btn-touch-super'),

    pqModal: document.getElementById('personal-quiz-modal'),
    pqSubject: document.getElementById('pq-subject'),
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
    resModal: document.getElementById('stu-result-modal'),
    resTrophy: document.getElementById('stu-res-trophy'),
    resTitle: document.getElementById('stu-res-title'),
    resSub: document.getElementById('stu-res-sub'),
    resPill: document.getElementById('stu-res-pill'),
    resBadges: document.getElementById('stu-res-badges'),

    bossIntroModal: document.getElementById('boss-intro-modal'),
    bossIntroCard: document.getElementById('boss-intro-card')
  };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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

  const savedSess = loadStudentSession();
  if (savedSess && savedSess.name) {
    el.nameInput.value = savedSess.name;
    if (savedSess.charId) selectedCharId = savedSess.charId;
  } else {
    el.nameInput.value = `학생${Math.floor(10 + Math.random() * 89)}`;
  }

  function renderChars() {
    el.charGrid.innerHTML = '';
    CHARACTERS.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = 'char-card' + (c.id === selectedCharId ? ' selected' : '');
      btn.innerHTML = `<div class="char-avatar" style="background:radial-gradient(circle at 30% 25%, ${c.accent}, ${c.color})"><img src="assets/sprites/char_${c.id}.png" alt="${c.name}" /></div><div class="char-name">${c.name}</div><div class="char-role-mini">${c.roleTag}</div>`;
      btn.addEventListener('click', () => {
        Audio.unlock(); Audio.playClick();
        selectedCharId = c.id;
        renderChars();
        renderCharDetail();
        if (joined) {
          saveStudentSession(true);
          send({ type: 'join_student', name: el.nameInput.value.trim(), charId: selectedCharId });
        }
      });
      el.charGrid.appendChild(btn);
    });
  }

  function renderCharDetail() {
    const c = getCharacterById(selectedCharId);
    el.charDetail.innerHTML = `
      <div class="detail-top">
        <div class="detail-orb" style="background:radial-gradient(circle at 30% 25%, ${c.accent}, ${c.color})"><img src="assets/sprites/char_${c.id}.png" alt="${c.name}" /></div>
        <div>
          <div class="detail-name-row"><span class="detail-name">${c.name}</span><span class="detail-role-pill" style="background:${c.accent}">${c.role}</span></div>
          <div class="detail-hp-line">체력 <strong>${c.maxHp.toLocaleString()}</strong></div>
        </div>
      </div>
      <div class="skill-box"><strong>🎯 ${c.attackName}</strong> — ${c.attackDesc}</div>
      <div class="skill-box"><strong>⚡ ${c.superName}</strong> — ${c.superDesc}</div>
      <div class="tip-box">💡 ${c.tip}</div>
    `;
  }

  function enterGameUI() {
    el.lobby.classList.add('hidden');
    el.lobby.classList.remove('active');
    el.resModal.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.spectateBar.classList.add('hidden');
    el.playerDock.classList.remove('hidden');
    myPlacement = 0;
    renderer.spectateTargetId = null;
    const isBR = currentGameMode === 'battle_royale';
    el.bossBoard.classList.toggle('hidden', isBR);
    el.royaleBoard.classList.toggle('hidden', !isBR);
    el.hudEmoji.innerHTML = `<img src="assets/sprites/char_${selectedCharId}.png" alt="hero" />`;
    el.btnQuiz.classList.toggle('hidden', !quizEnabled);
    Audio.startBgm(isBR ? 'royale' : 'battle');

    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      input.usingTouch = true;
      autoAim = true;
      el.touchJoy.classList.remove('hidden');
      el.touchActions.classList.remove('hidden');
      updateAutoAimBtn();
    }
  }

  function hideBossIntro() {
    bossIntroTimeLeft = 0;
    el.bossIntroModal.classList.add('hidden');
  }

  function enterLobbyUI() {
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
  }

  function updateAutoAimBtn() {
    el.btnAutoAim.textContent = autoAim ? '🎯 오토에임 ON' : '🎯 마우스 조준';
    el.btnAutoAim.classList.toggle('active', autoAim);
  }

  function updateAutoFireBtn() {
    el.btnAutoFire.textContent = autoFire ? '🔫 자동공격 ON' : '🔫 자동공격 OFF';
    el.btnAutoFire.classList.toggle('active', autoFire);
  }

  // ===== WebSocket 연결 =====
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}`);

    ws.addEventListener('open', () => {
      const sess = loadStudentSession();
      if (sess && sess.joined && sess.name) {
        el.connBadge.textContent = '🟢 교실 서버 자동 재연결 완료!';
        el.connBadge.style.borderColor = '#34d399';
        el.connBadge.style.color = '#a7f3d0';
        send({ type: 'join_student', name: sess.name, charId: sess.charId || selectedCharId });
      } else {
        el.connBadge.textContent = '🟢 교실 서버 연결 완료!';
        el.connBadge.style.borderColor = '#34d399';
        el.connBadge.style.color = '#a7f3d0';
      }
    });

    ws.addEventListener('close', () => {
      el.connBadge.textContent = '🔴 연결이 끊어졌어요. 다시 연결 중...';
      el.connBadge.style.borderColor = '#fb7185';
      el.connBadge.style.color = '#fecdd3';
      joined = false;
      setTimeout(connect, 2000);
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      handleServerMsg(msg);
    });
  }

  function handleServerMsg(msg) {
    if (msg.type === 'welcome') {
      myId = msg.clientId;
      renderer.myPlayerId = myId;
      renderer.setMapInfo(msg.map);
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
      el.spectateText.textContent = `💥 ${msg.placement}위로 탈락! (${esc(msg.killerName || '독구름')}) · 👀 친구 경기 관전 중`;
      return;
    }

    if (msg.type === 'lobby_state') {
      applyLobbyState(msg);
      return;
    }

    if (msg.type === 'joined_ok') {
      joined = true;
      saveStudentSession(true);
      el.waitingBox.classList.remove('hidden');
      el.btnJoinText.textContent = '이름·캐릭터 변경 적용';
      if (msg.state === 'boss_intro' || msg.state === 'playing' || msg.state === 'paused' || msg.state === 'global_quiz') {
        enterGameUI();
      }
      return;
    }

    if (msg.type === 'match_started') {
      if (msg.gameMode) currentGameMode = msg.gameMode;
      if (joined) enterGameUI();
      return;
    }

    if (msg.type === 'boss_intro') {
      if (joined && window.Starlight.BossIntro) {
        enterGameUI();
        Audio.unduckBgm('stage_clear');
        Audio.unduckBgm('ko');
        window.Starlight.BossIntro.renderInto(el.bossIntroCard, { ...msg, allowSkip: false });
        bossIntroDur = msg.manualHold ? 0 : (msg.duration || 10);
        bossIntroTimeLeft = bossIntroDur;
        el.bossIntroModal.classList.remove('hidden');
      }
      return;
    }

    if (msg.type === 'boss_intro_done') {
      hideBossIntro();
      return;
    }

    if (msg.type === 'return_lobby') {
      enterLobbyUI();
      return;
    }

    if (msg.type === 'pause_state') {
      el.pauseModal.classList.toggle('hidden', !msg.paused);
      if (msg.paused) Audio.stopBgm();
      else Audio.startBgm(currentGameMode === 'battle_royale' ? 'royale' : 'battle');
      return;
    }

    if (msg.type === 'kicked') {
      try { sessionStorage.removeItem(STU_SESSION_KEY); } catch (e) {}
      alert('선생님에 의해 대기실로 이동되었습니다.');
      location.reload();
      return;
    }

    if (msg.type === 'snap') {
      latestSnap = msg;
      renderer.ingestEvents(msg.ev, !!msg.angDeg);
      handleSfx(msg.ev);
      if (joined && el.lobby.classList.contains('active') && (msg.st === 'boss_intro' || msg.st === 'playing' || msg.st === 'global_quiz')) {
        enterGameUI();
      }
      if (msg.st === 'playing' && !el.bossIntroModal.classList.contains('hidden')) {
        hideBossIntro();
      }
      updateHudFromSnap(msg);
      return;
    }

    // A. 개인 퀴즈 (📖 공부 보호막)
    if (msg.type === 'personal_quiz') {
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
        b.innerHTML = `<span style="color:#fde047;margin-right:6px;">${idx + 1}.</span> ${esc(c)}`;
        b.addEventListener('click', () => {
          if (!activePQ) return;
          send({ type: 'answer_personal_quiz', quizId: activePQ.quizId, choiceIdx: idx });
        });
        el.pqChoices.appendChild(b);
      });
      el.pqModal.classList.remove('hidden');
      Audio.duckBgm('personal_quiz');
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
        el.pqModal.classList.add('hidden');
        Audio.unduckBgm('personal_quiz');
      }, 1100);
      return;
    }

    // B. 전원 동시 학급 협동 퀴즈
    if (msg.type === 'global_quiz_start') {
      el.pqModal.classList.add('hidden');
      Audio.unduckBgm('personal_quiz');
      Audio.duckBgm('global_quiz');
      activePQ = null;
      activeGQ = msg;
      gqAnswered = false;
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
        b.innerHTML = `<span style="color:#fde047;margin-right:6px;">${idx + 1}.</span> ${esc(c)}`;
        b.addEventListener('click', () => {
          if (gqAnswered) return;
          gqAnswered = true;
          b.style.borderColor = '#38bdf8';
          b.style.background = '#1d4ed8';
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
      el.gqTimerText.textContent = `${Math.ceil(msg.timeLeft)}초`;
      el.gqProgressFill.style.width = `${Math.min(100, (msg.correct / Math.max(1, msg.target)) * 100)}%`;
      const isUrg = msg.timeLeft <= 3.0;
      const gqCard = el.gqModal.querySelector('.coop-quiz-card');
      const gqWrap = el.gqModal.querySelector('.coop-progress-wrap');
      if (gqCard) gqCard.classList.toggle('urgent-3s', isUrg);
      if (gqWrap) gqWrap.classList.toggle('urgent-3s', isUrg);
      return;
    }

    if (msg.type === 'global_quiz_reveal') {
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
        Audio.playQuizCorrect();
        el.gqFeedback.style.background = 'rgba(16,185,129,0.28)';
        el.gqFeedback.style.color = '#a7f3d0';
        el.gqFeedback.textContent = `🎉 협동 성공! (${msg.correct}/${msg.total}명 정답 · 정답: ${msg.correctText})${exp}`;
      } else {
        Audio.playQuizWrong();
        el.gqFeedback.style.background = 'rgba(225,29,72,0.28)';
        el.gqFeedback.style.color = '#fecdd3';
        el.gqFeedback.textContent = `🚨 아쉽게 실패! (${msg.correct}/${msg.total}명 정답, 목표 ${msg.target}명 · 정답: ${msg.correctText})${exp}`;
      }
      setTimeout(() => {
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
      Audio.duckBgm('stage_clear');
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
      Audio.unduckBgm('stage_clear');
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
      el.resTrophy.textContent = isBR ? (myPlacement === 0 || myPlacement === 1 ? '🏆' : (myPlacement <= 3 ? '🏅' : '⭐')) : (r.victory ? '🏆' : '🌟');
      el.resTitle.textContent = isBR
        ? `🏆 ${r.championEmoji || ''} ${r.championName || '우승자'} 최종 우승!!`
        : (r.clearedStages > 0 ? `🏰 ${r.clearedStages}단계 클리어! (${r.reachedStage}단계 도달)` : '🌟 멋진 도전이었어요!');
      el.resSub.textContent = r.subtitle;
      el.resPill.textContent = isBR
        ? (myPlacement > 0
          ? `내 순위 ${myPlacement}위 / ${r.playerCount}명 · 우승자 파워 스타 ⭐ ${r.championStars || 0}개`
          : `🏆 최후의 1인 우승! · 참여 ${r.playerCount}명 · 파워 스타 ⭐ ${r.championStars || 0}개`)
        : `참여 ${r.playerCount}명 · 대필살기 저지 ${r.bossShieldBreaks}회 · 최고 기록 ${r.bestRecord.clearedStages}단계 클리어`;
      el.resBadges.innerHTML = '';
      (r.badges || []).forEach((b) => {
        const card = document.createElement('div');
        card.className = 'badge-card';
        card.innerHTML = `<div class="badge-icon">${b.icon}</div><div class="badge-title">${b.title}</div><div class="badge-winner">${b.charEmoji} ${esc(b.winner)}</div><div class="badge-detail">${b.detail}</div>`;
        el.resBadges.appendChild(card);
      });
      el.resModal.classList.remove('hidden');
    }
  }

  function applyLobbyState(lobby) {
    quizEnabled = !!(lobby.settings && lobby.settings.quizEnabled);
    currentGameMode = (lobby.settings && lobby.settings.gameMode) || 'boss_raid';
    const isBR = currentGameMode === 'battle_royale';
    if (el.modeLabel) el.modeLabel.textContent = isBR ? '16인 별빛 쇼다운' : '학급 협동 레이드';
    const list = lobby.roster || [];
    el.rosterCount.textContent = String(list.length);
    el.waitingCountText.textContent = isBR
      ? `현재 ${list.length}명 대기 중! 선생님이 시작하면 🏆 16인 배틀로얄이 시작됩니다!`
      : `현재 ${list.length}명이 대기 중이에요! 선생님이 시작하면 바로 출발합니다!`;
    el.rosterPills.innerHTML = list.map((r) => `<span class="summary-chip">${r.emoji} ${esc(r.name)}</span>`).join('');
  }

  let stuHitCombo = 0;
  let stuHitComboTs = 0;
  let stuLastBossHp = null;
  let stuBossJoltTimer = null;

  // 교실 에코 방지: 학생 기기에서는 「내 캐릭터 공격·피격, 퀴즈 정답/오답, UI 클릭」만 재생! (동료 일반 공격·전체 아레나 소리는 교사 전자칠판 전담)
  function handleSfx(events) {
    if (!soundOn || !Array.isArray(events)) return;
    for (const ev of events) {
      if (ev.k === 'hit' && ev.to && ev.to === myId) {
        const now = performance.now();
        stuHitCombo = (now - stuHitComboTs < 1500) ? Math.min(8, stuHitCombo + 1) : 1;
        stuHitComboTs = now;
        Audio.playHit(stuHitCombo, ev.ch || selectedCharId);
        continue;
      }
      if (ev.k !== 'sfx') continue;
      const isMine = (ev.to && ev.to === myId) || (ev.ow && ev.ow === myId);
      if (ev.n.startsWith('shoot_')) {
        // 다른 동료들의 일반 공격 소리는 절대 재생하지 않음!
        if (ev.to === myId) Audio.playShoot(ev.n.slice(6));
      } else if (ev.n.startsWith('super_')) {
        if (isMine) Audio.playSuperCast(ev.n.slice(6));
      } else if (ev.n.startsWith('sup_imp_')) {
        if (isMine) Audio.playSuperImpact(ev.n.slice(8));
      } else if (ev.n === 'player_hurt') {
        if (ev.to === myId) Audio.playPlayerHurt();
      } else if (ev.n === 'knockout') {
        if (ev.to === myId) Audio.playKnockout();
      } else if (ev.n === 'match_start') {
        Audio.playMatchStart();
      } else if (ev.n === 'power_star') {
        if (ev.to === myId) Audio.playPowerStar(2);
      } else if (ev.n.startsWith('buff_')) {
        if (ev.to === myId && Audio.playBuffPickup) Audio.playBuffPickup(ev.n.slice(5));
      } else if (ev.n === 'pickup_heal_berry') {
        if (!ev.to || ev.to === myId) Audio.playPickup('heal_berry');
      } else if (ev.n === 'kill_chime') {
        if (ev.to === myId) Audio.playKillChime(2);
      } else if (ev.n === 'gas_warn') {
        if (Audio.playGasWarn) Audio.playGasWarn();
      } else if (ev.n === 'top3_sting') {
        if (Audio.playTop3Sting) Audio.playTop3Sting();
      } else if (ev.n === 'quiz_ok') {
        if (!ev.to || ev.to === myId) Audio.playQuizCorrect();
      } else if (ev.n === 'quiz_no') {
        if (!ev.to || ev.to === myId) Audio.playQuizWrong();
      }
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
  function syncStuKoBanner(active) {
    if (active === stuKoBannerShown) return;
    stuKoBannerShown = active;
    if (active) {
      const img = el.koBannerOverlay.querySelector('.ko-banner-img');
      if (img) {
        img.style.animation = 'none';
        void img.offsetWidth;
        img.style.animation = '';
      }
      el.koBannerOverlay.classList.remove('hidden');
    } else {
      el.koBannerOverlay.classList.add('hidden');
    }
  }

  // 최대 10Hz(100ms) 쓰로틀링 + 변경 감지 DOM HUD 업데이트!
  function updateHudFromSnap(snap, force = false) {
    syncStuKoBanner(!!snap.ko);
    Audio.setBgmDuck(!!(snap.df > 0 || snap.ko), 'ko');
    const now = performance.now();
    if (!force && now - lastStuHudTs < 100) return;
    lastStuHudTs = now;

    const isBR = snap.gm === 'br';
    if (stuHudCache.isBR !== isBR) {
      stuHudCache.isBR = isBR;
      el.bossBoard.classList.toggle('hidden', isBR);
      el.royaleBoard.classList.toggle('hidden', !isBR);
    }

    const pl = snap.pl || [];
    let alive = 0;
    let me = null;
    for (let i = 0; i < pl.length; i++) {
      if (!pl[i].tr && !pl[i].el) alive++;
      if (pl[i].id === myId) me = pl[i];
    }

    if (isBR) {
      setStuText('rAl', el.royaleAlive, `👥 생존 ${snap.ra ?? alive} / ${snap.rt ?? pl.length}`);
      const ps = me ? (me.ps || 0) : 0;
      setStuText('rPs', el.royaleStars, ps > 0 ? `⭐ 파워 ${ps} (+${ps * 10}%)` : '⭐ 파워 0');
      setStuText('rKl', el.royaleKills, `💥 처치 ${me ? (me.kl || 0) : 0}`);
      const gasStr = (snap.gd || 0) > 0
        ? `☠️ 독구름 ${snap.gd}초`
        : (renderer.stormVignette > 0.15 ? '🚨 독구름 위험!' : '☠️ 독구름 수축 중');
      setStuText('rGas', el.royaleGas, gasStr);
      el.royaleGas.classList.toggle('danger', renderer.stormVignette > 0.15);
      const isFinal = (snap.ra ?? alive) <= 4;
      Audio.setBgmRate(isFinal ? 1.08 : 1.0);
      Audio.setBgmIntensity(isFinal ? 'intense' : 'royale');
      if (me && me.el) {
        const watched = pl.find((p) => p.id === renderer.spectateTargetId && !p.el);
        const label = watched
          ? `💥 ${myPlacement || '?'}위 탈락 · 👀 [${watched.n}] 관전 중 (생존 ${snap.ra ?? alive}명)`
          : `💥 ${myPlacement || '?'}위 탈락 · 👀 친구 경기 관전 중 (생존 ${snap.ra ?? alive}명)`;
        setStuText('spTxt', el.spectateText, label);
      }
    } else if (snap.b) {
      setStuText('stg', el.stageBadge, `🏰 ${snap.stg}단계`);
      setStuText('bt', el.bossTitle, `${snap.b.spec.emoji} ${snap.b.spec.name} · ${snap.b.ph}페이즈`);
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
      Audio.setBgmRate(hpRatio <= 0.5 || snap.b.ph >= 2 ? 1.08 : 1.0);
      Audio.setBgmIntensity(snap.b.ph >= 3 ? 'intense' : 'battle');
    }

    setStuText('alive', el.alive, `👥 ${alive}/${pl.length} 활동`);

    if (snap.bn) {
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

    if (el.buffBar) {
      const pills = [];
      if ((me.spb || 0) > 0) {
        const s = me.spb / 10;
        pills.push(`<span class="buff-pill buff-speed${s <= 2 ? ' low' : ''}">⚡ 질주 ${s.toFixed(1)}s</span>`);
      }
      if ((me.sh || 0) > 0) {
        const s = me.sh / 10;
        pills.push(`<span class="buff-pill buff-shield${s <= 2 ? ' low' : ''}">🛡️ 방패 ${s.toFixed(1)}s</span>`);
      }
      if ((me.frb || 0) > 0) {
        const s = me.frb / 10;
        pills.push(`<span class="buff-pill buff-fury${s <= 2 ? ' low' : ''}">🔥 광폭 ${s.toFixed(1)}s</span>`);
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
    for (let i = 0; i < 3; i++) {
      setStuWidth(`am${i}`, el.ammo[i], `${Math.round(Math.max(0, Math.min(1, ammoVal - i)) * 100)}%`);
    }
    const superReady = me.sp >= 100 && !me.tr && !me.sb;
    if (stuHudCache.supR !== superReady) {
      stuHudCache.supR = superReady;
      el.btnSuper.disabled = !superReady;
      el.btnSuper.classList.toggle('ready', superReady);
      el.btnTouchSuper.disabled = !superReady;
    }
    setStuText('supP', el.superPct, superReady ? '준비!' : `${me.sp}%`);

    const brFinalLock = isBR && (snap.ra ?? alive) <= 2;
    const qReady = quizEnabled && me.qc <= 0 && !me.sb && !brFinalLock;
    if (stuHudCache.qR !== qReady) {
      stuHudCache.qR = qReady;
      el.btnQuiz.disabled = !qReady;
      el.btnQuiz.classList.toggle('ready', qReady);
    }
    setStuText('qCd', el.quizCd, brFinalLock ? '결승전' : (me.sb ? '풀이 중' : (qReady ? '열기!' : `${me.qc}초`)));
  }

  // ===== 버튼 & 입력 =====
  el.btnJoin.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    send({ type: 'join_student', name: el.nameInput.value.trim() || '학생', charId: selectedCharId });
  });

  function toggleSound() {
    soundOn = !soundOn;
    Audio.setEnabled(soundOn);
    el.btnSoundLobby.textContent = soundOn ? '🔊 효과음 ON' : '🔇 효과음 OFF';
    el.btnSoundHud.textContent = soundOn ? '🔊' : '🔇';
  }
  el.btnSoundLobby.addEventListener('click', toggleSound);
  el.btnSoundHud.addEventListener('click', toggleSound);

  function toggleBgm() {
    bgmOn = !bgmOn;
    Audio.setBgmEnabled(bgmOn);
    if (bgmOn && latestSnap && latestSnap.st === 'playing') {
      Audio.startBgm(latestSnap.gm === 'br' ? 'royale' : 'battle');
    }
    el.btnBgmLobby.textContent = bgmOn ? '🎵 BGM ON' : '🔇 BGM OFF';
    el.btnBgmHud.textContent = bgmOn ? '🎵' : '🔇🎵';
  }
  el.btnBgmLobby.addEventListener('click', toggleBgm);
  el.btnBgmHud.addEventListener('click', toggleBgm);

  el.btnSpectateNext.addEventListener('click', () => {
    Audio.playClick();
    if (!latestSnap || !latestSnap.pl) return;
    const survivors = latestSnap.pl.filter((p) => !p.el);
    if (survivors.length === 0) return;
    const curIdx = survivors.findIndex((p) => p.id === renderer.spectateTargetId);
    const next = survivors[(curIdx + 1) % survivors.length];
    renderer.spectateTargetId = next.id;
  });

  el.btnAutoAim.addEventListener('click', () => {
    Audio.playClick();
    autoAim = !autoAim;
    updateAutoAimBtn();
  });

  function toggleAutoFire() {
    Audio.playClick();
    autoFire = !autoFire;
    updateAutoFireBtn();
  }
  el.btnAutoFire.addEventListener('click', toggleAutoFire);

  el.btnSuper.addEventListener('click', () => { input.superReq = true; });
  el.btnQuiz.addEventListener('click', () => { send({ type: 'open_personal_quiz' }); });

  document.querySelectorAll('[data-vote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Audio.playClick();
      myVote = btn.dataset.vote;
      document.querySelectorAll('[data-vote]').forEach((b) => b.classList.toggle('voted', b.dataset.vote === myVote));
      send({ type: 'vote_upgrade', upgradeId: myVote });
    });
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    keys[e.code] = true;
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
    if (e.code === 'Space') { e.preventDefault(); input.superReq = true; }
    else if (e.code === 'KeyF') { toggleAutoFire(); }
    else if (e.code === 'KeyQ') { send({ type: 'open_personal_quiz' }); }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('mousemove', (e) => { input.mouseX = e.clientX; input.mouseY = e.clientY; });
  canvas.addEventListener('mousedown', (e) => {
    Audio.unlock();
    if (e.button === 0) input.fire = true;
    else if (e.button === 2) input.superReq = true;
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // 터치 가상 조이스틱
  let joyId = null;
  el.touchJoy.addEventListener('touchstart', (e) => {
    e.preventDefault(); Audio.unlock();
    const t = e.changedTouches[0]; joyId = t.identifier; moveJoy(t.clientX, t.clientY);
  }, { passive: false });
  el.touchJoy.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joyId) moveJoy(t.clientX, t.clientY);
  }, { passive: false });
  function resetJoy() { joyId = null; input.touchX = 0; input.touchY = 0; el.joyKnob.style.transform = 'translate(-50%, -50%)'; }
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
  el.btnTouchFire.addEventListener('touchstart', (e) => { e.preventDefault(); Audio.unlock(); input.fire = true; }, { passive: false });
  el.btnTouchFire.addEventListener('touchend', () => { input.fire = false; });
  el.btnTouchSuper.addEventListener('touchstart', (e) => { e.preventDefault(); Audio.unlock(); input.superReq = true; }, { passive: false });

  window.addEventListener('resize', () => renderer.resize());

  // 16.7Hz(60ms) 경량 정수 입력 전송 + 60fps 렌더 루프
  setInterval(() => {
    if (!joined || !latestSnap || latestSnap.st !== 'playing') return;
    let kx = 0, ky = 0;
    if (keys.KeyW || keys.ArrowUp) ky -= 1;
    if (keys.KeyS || keys.ArrowDown) ky += 1;
    if (keys.KeyA || keys.ArrowLeft) kx -= 1;
    if (keys.KeyD || keys.ArrowRight) kx += 1;
    input.mx = Math.abs(input.touchX) > 0.08 ? input.touchX : kx;
    input.my = Math.abs(input.touchY) > 0.08 ? input.touchY : ky;

    const me = renderer.interpPlayers.get(myId);
    if (me) {
      const world = renderer.screenToWorld(input.mouseX, input.mouseY);
      input.aimAngle = Math.atan2(world.y - me.y, world.x - me.x);
      input.aimDist = Math.hypot(world.x - me.x, world.y - me.y);
    }

    send({
      type: 'input',
      mx: Math.round(input.mx * 100) / 100,
      my: Math.round(input.my * 100) / 100,
      aimDeg: Math.round(input.aimAngle * 57.2957795),
      aimDist: Math.round(input.aimDist),
      fire: input.fire,
      superReq: input.superReq,
      autoAim: autoAim || input.usingTouch,
      autoFire
    });
    input.superReq = false;
  }, 60);

  let lastTs = performance.now();
  let lastTimerDomTs = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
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
        const fill = el.bossIntroCard.querySelector('#bi-timer-fill');
        const txt = el.bossIntroCard.querySelector('#bi-countdown-text');
        if (fill) fill.style.width = `${Math.round(Math.max(0, (bossIntroTimeLeft / Math.max(0.1, bossIntroDur)) * 100))}%`;
        if (txt) txt.textContent = `${Math.max(1, Math.ceil(bossIntroTimeLeft))}초 후 전투 시작!`;
      }
    }
    if (canDom && (activePQ || bossIntroTimeLeft > 0)) lastTimerDomTs = ts;
    renderer.render(latestSnap, dt, { angle: input.aimAngle, dist: input.aimDist });
    requestAnimationFrame(frame);
  }

  renderChars();
  renderCharDetail();
  connect();
  requestAnimationFrame(frame);
})();
