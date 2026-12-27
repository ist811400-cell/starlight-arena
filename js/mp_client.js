// 별빛 아레나 — 학생용 16인+ 멀티플레이 클라이언트 컨트롤러
(() => {
  const { CHARACTERS, getCharacterById, Audio, MPRenderer, CardScene } = window.Starlight;

  const canvas = document.getElementById('game-canvas');
  const renderer = new MPRenderer(canvas, { spectateMode: false });

  const STU_SESSION_KEY = 'starlight_student_session_v1';

  let ws = null;
  let myId = null;
  let joined = false;
  let selectedCharId = 'spark';
  let autoAim = false;
  let aimPicked = false; // 학생이 조준 단추로 직접 골랐으면 다음 경기에도 그대로 둔다
  let autoFire = false;
  let soundOn = true;
  let bgmOn = false; // 교실 에코 방지: 학생 기본값 BGM OFF + 내 효과음만 ON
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
    fire: false, superReq: false, superAt: false, // superAt: 오른쪽 클릭으로 마우스 자리에 쓴다
    touchX: 0, touchY: 0, usingTouch: false,
    byTouch: false // 방금 손가락 단추로 공격했다 (겨눌 커서가 없으므로 그동안은 자동으로 겨눈다)
  };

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
    btnBgmLobby: document.getElementById('btn-bgm-student'),
    btnBgmHud: document.getElementById('btn-stu-bgm'),
    btnSoundLobby: document.getElementById('btn-sound-student'),
    btnSoundHud: document.getElementById('btn-stu-sound'),
    btnAutoAim: document.getElementById('btn-stu-autoaim'),
    btnAutoFire: document.getElementById('btn-stu-autofire'),
    toolAim: document.getElementById('stu-tool-aim'),
    toolFire: document.getElementById('stu-tool-fire'),
    aimLabel: document.getElementById('stu-aim-label'),
    fireLabel: document.getElementById('stu-fire-label'),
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
    rankLeft: document.getElementById('stu-rank-left'),
    rankRight: document.getElementById('stu-rank-right'),
    playerDock: document.getElementById('stu-player-dock'),
    guessBox: document.getElementById('stu-guess'),
    guessTitle: document.getElementById('stu-guess-title'),
    guessSec: document.getElementById('stu-guess-sec'),
    guessList: document.getElementById('stu-guess-list'),
    spectateBar: document.getElementById('stu-spectate-bar'),
    spectateText: document.getElementById('stu-spectate-text'),
    btnSpectateNext: document.getElementById('btn-spectate-next'),
    stageBadge: document.getElementById('stu-stage-badge'),
    bossTitle: document.getElementById('stu-boss-title'),
    bossPhase: document.getElementById('stu-boss-phase'),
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
    btnTouchFire: document.getElementById('btn-touch-fire'),
    btnTouchSuper: document.getElementById('btn-touch-super'),

    pqModal: document.getElementById('personal-quiz-modal'),
    pqSubject: document.getElementById('pq-subject'),
    pqReward: document.getElementById('pq-reward'),
    pqChance: document.getElementById('pq-chance'),
    quizName: document.getElementById('stu-quiz-name'),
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
    if (savedSess.charId) selectedCharId = savedSess.charId;
  } else {
    el.nameInput.value = `학생${Math.floor(10 + Math.random() * 89)}`;
  }

  // ===== 대기실 (돌 무대) =====
  const icon = (id) => `<svg class="sl-ico" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const STAT_ROWS = [['heart', '체력', 'hp'], ['power', '공격', 'power'], ['speed', '속도', 'speed'], ['support', '도움', 'support']];
  let connected = false;
  let sentName = ''; // 마지막으로 서버에 보낸 이름. 이름표를 고치면 단추가 '이름 바꾸기'가 된다

  function sendJoin() {
    sentName = el.nameInput.value.trim() || '학생';
    send({ type: 'join_student', name: sentName, charId: selectedCharId, pick: pickOf(selectedCharId), key: myKey });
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
    const renaming = joined && (el.nameInput.value.trim() || '학생') !== sentName;
    el.btnJoin.classList.toggle('wait', !connected);
    el.btnJoin.classList.toggle('joined', connected && joined && !renaming);
    el.btnJoinText.textContent = !connected ? '연결 중...' : (!joined ? '입장하기' : (renaming ? '이름 바꾸기' : '준비 완료!'));
    el.connBadge.classList.toggle('on', connected);
    el.connBadge.classList.toggle('off', !connected);
    el.connText.textContent = !connected
      ? '교실에 연결하는 중...'
      : (joined ? (mySeat ? `나는 ${SEAT_NAME[mySeat]} 팀! 선생님이 시작하면 출발해요` : '선생님이 시작하면 바로 출발해요!') : '이름을 쓰고 입장해요');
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

  const isTeamGame = (mode) => mode === 'team_star' || mode === 'team_kill';
  const bgmFor = (mode) => (mode === 'boss_raid' ? 'battle' : 'royale');

  // 모드에 맞는 위쪽 점수판과 양옆 순위판만 보인다. kind: 'raid' | 'br' | 'team'
  function showBoards(kind) {
    el.bossBoard.classList.toggle('hidden', kind !== 'raid');
    el.royaleBoard.classList.toggle('hidden', kind !== 'br');
    el.teamBoard.classList.toggle('hidden', kind !== 'team');
    el.rankLeft.classList.toggle('hidden', kind !== 'raid');
    el.rankRight.classList.toggle('hidden', kind === 'br');
    el.hud.style.setProperty('--mm', `${renderer.minimapBottom()}px`);
  }

  // 순위 줄: 앞의 몇 명과, 그 안에 없으면 내 순위를 함께 보여 준다. idx는 0 딜, 1 힐, 2 구조(팀전은 처치)
  function rankRows(idx, topN, unit, only) {
    const people = new Map((latestSnap.pl || []).map((p) => [p.id, p]));
    const list = Object.entries(lastRanks)
      .filter(([id, v]) => v[idx] > 0 && people.has(id) && (!only || only(people.get(id))))
      .sort((a, b) => b[1][idx] - a[1][idx]);
    const row = ([id, v], i) => `<div class="rank-row${id === myId ? ' me' : ''}"><span class="rank-no${i < 3 ? ` m${i + 1}` : ''}">${i + 1}</span><span class="rank-face"><img src="${window.Starlight.Sprites.getCharPath(people.get(id).ch)}" alt="" /></span><span class="rank-name">${esc(people.get(id).n)}</span><span class="rank-val">${v[idx].toLocaleString()}${unit}</span></div>`;
    const html = list.slice(0, topN).map(row);
    const mine = list.findIndex(([id]) => id === myId);
    if (mine >= topN) html.push(row(list[mine], mine));
    return html.join('') || '<div class="rank-empty">아직 없어요</div>';
  }
  const rankTitle = (ic, text) => `<div class="rank-title">${icon(ic)}${text}</div>`;
  const rankCard = (ic, text, idx, topN, unit) => `<div class="rank-card">${rankTitle(ic, text)}${rankRows(idx, topN, unit)}</div>`;

  // 팀전 공헌도: 두 팀의 합계(파랑 : 빨강)와 우리 팀의 딜·힐·킬 순위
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
    const ours = (p) => p.tm === myTm;
    const top = input.usingTouch ? 2 : 3; // 터치 기기는 오른쪽 아래에 공격 단추가 있어 짧게 보인다
    return `<div class="rank-card tc-sum">${line('power', 0)}${line('support', 1)}${line('ko', 2)}</div>`
      + `<div class="rank-card tc-card">${rankTitle('power', '우리 팀 딜')}${rankRows(0, top, '', ours)}${rankTitle('support', '우리 팀 힐')}${rankRows(1, top, '', ours)}${rankTitle('ko', '우리 팀 처치')}${rankRows(2, top, '번', ours)}</div>`;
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
    if (latestSnap.gm === 'team') {
      patchHtml(el.rankRight, teamBoardHtml());
      return;
    }
    patchHtml(el.rankLeft, rankCard('power', '딜 순위', 0, 5, ''));
    patchHtml(el.rankRight, rankCard('support', '힐 순위', 1, 3, '') + rankCard('hand', '구조 순위', 2, 3, '번'));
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
  // 전환 중이면 장면이 바뀐 뒤에, 아니면 바로 실행한다
  function whenSceneReady(fn) {
    if (sceneJob) sceneJob.after.push(fn);
    else fn();
  }

  function enterGameUI() {
    if (sceneJob && sceneJob.apply === setupGameUI) return;
    const fromOther = el.lobby.classList.contains('active') || !el.resModal.classList.contains('hidden');
    if (fromOther || sceneJob) changeScene(setupGameUI);
    else setupGameUI();
  }

  function setupGameUI() {
    CardScene.close();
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
    el.hudEmoji.innerHTML = `<img src="assets/sprites/char_${selectedCharId}.png" alt="hero" />`;
    el.btnQuiz.classList.toggle('hidden', !quizEnabled);
    renderer.quizOn = quizEnabled;
    Audio.startBgm(bgmFor(currentGameMode));

    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      input.usingTouch = true;
      if (!aimPicked) autoAim = true;
      el.hud.classList.add('touch');
      el.touchJoy.classList.remove('hidden');
      el.touchActions.classList.remove('hidden');
      updateAutoAimBtn();
    }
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

  function setupLobbyUI() {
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

  const aimsItself = () => autoAim || input.byTouch;

  function updateAutoAimBtn() {
    el.aimLabel.textContent = autoAim ? '자동 조준' : '마우스 조준';
    el.toolAim.classList.toggle('on', autoAim);
  }

  function updateAutoFireBtn() {
    el.fireLabel.textContent = autoFire ? '자동공격 켜짐' : '자동공격 꺼짐';
    el.toolFire.classList.toggle('on', autoFire);
  }

  // ===== WebSocket 연결 =====
  let replaced = false; // 같은 학생이 다른 창에서 이어 하고 있으면 이 창은 다시 연결하지 않는다
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const sock = new WebSocket(`${proto}//${location.host}`);
    ws = sock;

    ws.addEventListener('open', () => {
      connected = true;
      const sess = loadStudentSession();
      if (sess && sess.joined && sess.name) {
        sentName = sess.name;
        const ch = sess.charId || selectedCharId;
        send({ type: 'join_student', name: sess.name, charId: ch, pick: pickOf(ch), key: myKey });
      }
      updateJoinUi();
    });

    ws.addEventListener('close', () => {
      connected = false;
      joined = false;
      updateJoinUi();
      if (!replaced) setTimeout(connect, 1500);
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (ws === sock) handleServerMsg(msg);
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
      watchOnly = !msg.placement;
      el.spectateText.textContent = watchOnly ? '지금은 구경해요 · 다음 판부터 함께해요' : `${msg.placement}위로 탈락!${msg.back ? '' : ` (${msg.killerName || '독구름'})`} · 친구 경기 관전 중`;
      return;
    }

    if (msg.type === 'lobby_state') {
      applyLobbyState(msg);
      return;
    }

    if (msg.type === 'joined_ok') {
      if (!joined) heroMove('ready');
      joined = true;
      if (msg.charId) selectedCharId = msg.charId; // 경기 중에 돌아왔으면 하던 캐릭터 그대로
      saveStudentSession(true);
      updateJoinUi();
      if (msg.state === 'boss_intro' || msg.state === 'playing' || msg.state === 'paused' || msg.state === 'global_quiz' || msg.state === 'stage_clear') {
        enterGameUI();
      }
      return;
    }

    if (msg.type === 'match_started') {
      if (msg.gameMode) currentGameMode = msg.gameMode;
      renderer.resetMatch();
      lastRanks = {};
      el.rankLeft.innerHTML = '';
      el.rankRight.innerHTML = '';
      if (joined) enterGameUI();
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
      enterLobbyUI();
      return;
    }

    if (msg.type === 'pause_state') {
      el.pauseModal.classList.toggle('hidden', !msg.paused);
      if (msg.paused) Audio.stopBgm();
      else Audio.startBgm(bgmFor(currentGameMode));
      return;
    }

    if (msg.type === 'replaced') {
      replaced = true;
      el.pauseTitle.textContent = '다른 창에서 하고 있어요';
      el.pauseSub.textContent = '이 창은 닫아도 괜찮아요.';
      el.pauseModal.classList.remove('hidden');
      return;
    }

    if (msg.type === 'kicked') {
      try { sessionStorage.removeItem(STU_SESSION_KEY); } catch (e) {}
      el.pauseTitle.textContent = '대기실로 돌아가요';
      el.pauseSub.textContent = '선생님이 대기실로 보냈어요. 이름을 확인하고 다시 입장해요.';
      el.pauseModal.classList.remove('hidden');
      setTimeout(() => location.reload(), 2200);
      return;
    }

    if (msg.type === 'snap') {
      latestSnap = msg;
      if (msg.rk) { lastRanks = msg.rk; renderRanks(); }
      renderer.onSnapshot(msg, performance.now());
      renderer.ingestEvents(msg.ev, !!msg.angDeg);
      handleSfx(msg.ev);
      robotSfx(msg.rb);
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
        b.innerHTML = `<b class="q-no">${idx + 1}</b><span>${esc(c)}</span>`;
        b.addEventListener('click', () => {
          if (!activePQ) return;
          send({ type: 'answer_personal_quiz', quizId: activePQ.quizId, choiceIdx: idx });
        });
        el.pqChoices.appendChild(b);
      });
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
        el.pqModal.classList.add('hidden');
        Audio.unduckBgm('personal_quiz');
      }, 1100);
      return;
    }

    // B. 전원 동시 학급 협동 퀴즈
    if (msg.type === 'global_quiz_start') {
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
      const wonBR = isBR && !watchOnly && (myPlacement === 0 || myPlacement === 1);
      let resIcon = isBR ? (!watchOnly && myPlacement <= 3 ? 'trophy' : 'star') : (r.victory ? 'trophy' : 'star');
      let win = isBR ? wonBR : !!r.victory;
      el.resTitle.textContent = isBR
        ? `${r.championName || '우승자'} 최종 우승!`
        : (r.clearedStages > 0 ? `${r.clearedStages}단계 클리어!` : '멋진 도전이었어요!');
      el.resSub.textContent = r.subtitle;
      el.resPill.textContent = isBR
        ? (myPlacement > 0
          ? `내 순위 ${myPlacement}위 / ${r.playerCount}명 · 우승자 파워 스타 ${r.championStars || 0}개`
          : `${watchOnly ? '이번 판은 구경했어요' : '최후의 1인 우승!'} · 참여 ${r.playerCount}명 · 파워 스타 ${r.championStars || 0}개`)
        : `참여 ${r.playerCount}명 · 대필살기 저지 ${r.bossShieldBreaks}회 · 최고 기록 ${r.bestRecord.clearedStages}단계 클리어`;
      const myRow = ((latestSnap && latestSnap.pl) || []).find((p) => p.id === myId);
      const myName = myRow ? myRow.n : sentName;
      el.resBadges.innerHTML = '';
      (r.badges || []).forEach((b) => {
        const card = document.createElement('div');
        card.className = 'badge-card' + (b.winner === myName ? ' mine' : '');
        card.innerHTML = `<div class="badge-icon">${b.icon}</div><div class="badge-title">${b.title}</div><div class="badge-winner">${esc(b.winner)}</div><div class="badge-detail">${b.detail}</div>`;
        el.resBadges.appendChild(card);
      });
      if (isTeamGame(r.gameMode)) {
        const my = (r.members && r.members[myId]) || 'blue';
        const other = my === 'blue' ? 'red' : 'blue';
        const teamName = my === 'blue' ? '파랑 팀' : '빨강 팀';
        const unit = r.gameMode === 'team_star' ? '별' : '점수';
        win = r.winner === my;
        resIcon = r.winner === 'draw' ? 'people' : (win ? 'trophy' : 'star');
        el.resTitle.textContent = r.winner === 'draw'
          ? '무승부! 정말 팽팽했어요!'
          : (r.winner === my ? `우리 ${teamName} ${r.comeback ? '역전승' : '승리'}!` : '끝까지 잘 싸웠어요!');
        el.resPill.textContent = `${unit} · 우리 팀 ${r.scores[my]} : ${r.scores[other]} 상대 팀`;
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
      changeScene(() => {
        el.resModal.classList.remove('hidden');
        CardScene.autoOpen(5000, cardsWelcome); // 별 조각을 받은 까닭까지 읽은 뒤 카드가 펼쳐진다
      });
    }
  }

  function applyLobbyState(lobby) {
    quizEnabled = !!(lobby.settings && lobby.settings.quizEnabled);
    currentGameMode = (lobby.settings && lobby.settings.gameMode) || 'boss_raid';
    const isBR = currentGameMode === 'battle_royale';
    const teamLabel = { team_star: '별 모으기 팀전', team_kill: '처치 대결 팀전' }[currentGameMode];
    el.modeLabel.textContent = teamLabel || (isBR ? '16인 별빛 쇼다운' : '학급 협동 레이드');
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
        if (ev.to === myId) Audio.playShoot(ev.n.slice(6));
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
      } else if (ev.n === 'start_count') {
        Audio.playCountdown(false);
      } else if (ev.n === 'match_start') {
        Audio.playMatchStart();
      } else if (ev.n === 'power_star') {
        if (ev.to === myId) Audio.playPowerStar(2);
      } else if (ev.n.startsWith('chance_')) {
        Audio.playChance(ev.n.slice(7));
      } else if (ev.n.startsWith('fever_')) {
        Audio.playFever(ev.n.slice(6));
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

    if (isBR) {
      setStuText('rAl', el.royaleAlive, `${snap.ra ?? alive} / ${snap.rt ?? pl.length}`);
      const ps = me ? (me.ps || 0) : 0;
      setStuText('rPs', el.royaleStars, ps > 0 ? `${ps} (+${ps * 10}%)` : '0');
      setStuText('rKl', el.royaleKills, String(me ? (me.kl || 0) : 0));
      const gasStr = (snap.tc || 0) > 0
        ? `전투까지 ${snap.tc}초`
        : (snap.gd || 0) > 0
        ? `독구름 ${snap.gd}초`
        : (renderer.stormVignette > 0.15 ? '독구름 위험!' : '좁아지는 중');
      setStuText('rGas', el.royaleGas, gasStr);
      el.royaleGasIt.classList.toggle('danger', renderer.stormVignette > 0.15);
      const isFinal = (snap.ra ?? alive) <= 4;
      Audio.setBgmRate(isFinal ? 1.08 : 1.0);
      Audio.setBgmIntensity(isFinal ? 'intense' : 'royale');
      if (me && me.el) {
        const watched = pl.find((p) => p.id === renderer.spectateTargetId && !p.el);
        const left = `생존 ${snap.ra ?? alive}명`;
        const pick = me.gu && pl.find((p) => p.id === me.gu);
        const mine = watchOnly ? '다음 판부터 함께해요' : `${myPlacement || '?'}위 탈락`;
        let label = watched ? `${mine} · [${watched.n}] 관전 중 (${left})` : `${mine} · 친구 경기 관전 중 (${left})`;
        if (pick && pick.el) label = `응원하던 [${pick.n}] 탈락! 다음에 또 맞혀 봐요 (${left})`;
        else if (pick) label = watched && watched.id !== pick.id ? `[${watched.n}] 관전 중 · 우승 예상 [${pick.n}] (${left})` : `[${pick.n}] 우승 예상! 끝까지 응원해요 (${left})`;
        setStuText('spTxt', el.spectateText, label);
      }
      updateGuess(me, pl);
    } else if (snap.tw) {
      const tw = snap.tw;
      if (stuHudCache.twK !== tw.k) {
        stuHudCache.twK = tw.k;
        el.teamBoard.querySelectorAll('.tm-ico use').forEach((u) => u.setAttribute('href', tw.k === 'star' ? '#i-star' : '#i-ko'));
      }
      setStuText('twB', el.teamB, String(tw.b));
      setStuText('twR', el.teamR, String(tw.r));
      setStuText('twT', el.teamTimer, formatTime(snap.tl));
      const myTm = me ? me.tm : 0;
      const goal = tw.ct
        ? `${tw.ct === myTm ? '지켜요!' : '막아요!'} ${tw.cs}초`
        : (tw.k === 'star' ? `별 ${tw.g}개 모으기` : (tw.fp ? `막판! 한 번에 ${tw.fp}점` : `${tw.g}점이면 막판`));
      setStuText('twG', el.teamGoal, goal);
      const goalCls = tw.ct || tw.fp ? 'countdown-pill' : 'team-goal';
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
      Audio.setBgmRate(hpRatio <= 0.5 || snap.b.ph >= 2 ? 1.08 : 1.0);
      Audio.setBgmIntensity(snap.b.ph >= 3 ? 'intense' : 'battle');
    }

    setStuText('alive', el.alive, `${alive}/${pl.length}`);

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
      if ((me.sh || 0) > 0) {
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
    const holding = (me.gs || 0) > 0; // 팀전: 별을 든 채로는 퀴즈 보호막에 숨을 수 없다
    const qReady = quizEnabled && me.qc <= 0 && !me.sb && !brFinalLock && !holding && !me.el;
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
    setStuText('qCd', el.quizCd, brFinalLock ? '결승전' : (holding ? '별 보유 중' : me.sb ? '풀이 중' : (qReady ? '열기!' : (me.el ? '잠시 뒤' : `${me.qc}초`))));
  }

  // ===== 버튼 & 입력 =====
  el.teamBtn.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    send({ type: 'pick_team', team: el.teamBtn.dataset.to });
  });

  el.btnJoin.addEventListener('click', () => {
    Audio.unlock(); Audio.playClick();
    if (!connected) return;
    sendJoin();
    updateJoinUi();
  });
  el.nameInput.addEventListener('input', updateJoinUi);
  el.nameInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    el.nameInput.blur();
    el.btnJoin.click();
  });

  function toggleSound() {
    soundOn = !soundOn;
    Audio.setEnabled(soundOn);
    el.btnSoundLobby.classList.toggle('off', !soundOn);
    el.btnSoundLobby.setAttribute('aria-label', soundOn ? '효과음 끄기' : '효과음 켜기');
    el.btnSoundHud.classList.toggle('off', !soundOn);
    el.btnSoundHud.setAttribute('aria-label', soundOn ? '효과음 끄기' : '효과음 켜기');
  }
  el.btnSoundLobby.addEventListener('click', toggleSound);
  el.btnSoundHud.addEventListener('click', toggleSound);

  function toggleBgm() {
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
    aimPicked = true;
    input.byTouch = false;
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

  // 이동 키는 누르고 떼는 순간 바로 서버에 보낸다 (정기 전송을 기다리지 않아 반응이 빠르다)
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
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
    if (CardScene.isOpen) return;
    if (e.code === 'Space') { e.preventDefault(); input.superReq = true; }
    else if (e.code === 'KeyF') { toggleAutoFire(); }
    else if (e.code === 'KeyQ') { send({ type: 'open_personal_quiz' }); }
  });
  window.addEventListener('keyup', (e) => {
    const wasMove = MOVE_KEYS.has(e.code) && keys[e.code];
    keys[e.code] = false;
    if (wasMove) sendInput();
  });

  canvas.addEventListener('mousemove', (e) => { input.mouseX = e.clientX; input.mouseY = e.clientY; input.byTouch = false; });
  canvas.addEventListener('mousedown', (e) => {
    Audio.unlock();
    input.byTouch = false;
    if (e.button === 0) input.fire = true;
    else if (e.button === 2) input.superReq = input.superAt = true;
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });
  // 오른쪽 클릭 메뉴와 그림 끌기는 게임 화면에서 막는다 (이름 칸은 그대로)
  document.addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  document.addEventListener('dragstart', (e) => e.preventDefault());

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
  el.btnTouchFire.addEventListener('touchstart', (e) => { e.preventDefault(); Audio.unlock(); input.byTouch = true; input.fire = true; }, { passive: false });
  el.btnTouchFire.addEventListener('touchend', () => { input.fire = false; });
  el.btnTouchSuper.addEventListener('touchstart', (e) => { e.preventDefault(); Audio.unlock(); input.byTouch = true; input.superReq = true; }, { passive: false });

  window.addEventListener('resize', () => {
    renderer.resize();
    el.hud.style.setProperty('--mm', `${renderer.minimapBottom()}px`);
  });

  // 16.7Hz(60ms) 경량 정수 입력 전송 + 60fps 렌더 루프
  function sendInput() {
    if (!joined || !latestSnap || latestSnap.st !== 'playing') return;
    let kx = 0, ky = 0;
    if (keys.KeyW || keys.ArrowUp) ky -= 1;
    if (keys.KeyS || keys.ArrowDown) ky += 1;
    if (keys.KeyA || keys.ArrowLeft) kx -= 1;
    if (keys.KeyD || keys.ArrowRight) kx += 1;
    input.mx = Math.abs(input.touchX) > 0.08 ? input.touchX : kx;
    input.my = Math.abs(input.touchY) > 0.08 ? input.touchY : ky;
    input.mx = Math.round(input.mx * 100) / 100;
    input.my = Math.round(input.my * 100) / 100;

    // 지금까지는 이전 방향으로, 이제부터는 새 방향으로 내 캐릭터를 바로 움직인다
    const now = performance.now();
    renderer.predictAdvance(now);
    renderer.setLocalInput(input.mx, input.my);

    const me = renderer.interpPlayers.get(myId);
    if (me) {
      const world = renderer.screenToWorld(input.mouseX, input.mouseY);
      input.aimAngle = Math.atan2(world.y - me.y, world.x - me.x);
      input.aimDist = Math.hypot(world.x - me.x, world.y - me.y);
    }

    send({
      type: 'input',
      mx: input.mx,
      my: input.my,
      ct: Math.round(now),
      aimDeg: Math.round(input.aimAngle * 57.2957795),
      aimDist: Math.round(input.aimDist),
      fire: input.fire,
      superReq: input.superReq,
      superAt: input.superAt || undefined,
      autoAim: aimsItself(),
      autoFire
    });
    input.superReq = input.superAt = false;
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
        const txt = el.bossIntroCard.querySelector('#bi-countdown-text');
        if (txt) txt.textContent = `${Math.max(1, Math.ceil(bossIntroTimeLeft))}초 후 전투 시작!`;
      }
    }
    if (canDom) tickGqTimer();
    if (canDom && (activePQ || gqEndAt || bossIntroTimeLeft > 0)) lastTimerDomTs = ts;
    renderer.render(latestSnap, dt, { angle: input.aimAngle, dist: input.aimDist, auto: aimsItself() });
    requestAnimationFrame(frame);
  }

  renderChars();
  renderCharDetail();
  updateJoinUi();
  connect();
  requestAnimationFrame(frame);
})();
