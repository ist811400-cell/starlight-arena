// 별빛 아레나 — Kenney CC0 실샘플 + 교실 16~30인 멀티플레이 최적화 Web Audio 사운드 엔진
// (42종 Kenney CC0 .ogg 프리로드 · 미지원/오프라인 자동 합성 폴백 · 마스터 DynamicsCompressorNode · 60~90ms 쿨다운 & 최대 4동시 상한 · ±8% playbackRate 변조 · 0.25s 25% BGM 덕킹 · 2페이즈 1.08x 배속)
window.Starlight = window.Starlight || {};

window.Starlight.Audio = (() => {
  let ctx = null;
  let masterCompressor = null;
  let masterGain = null;
  let sfxBusGain = null;
  let bgmBusGain = null;

  let enabled = true;
  let bgmEnabled = true;
  let roleProfile = 'solo'; // 'solo' | 'teacher' | 'student'
  let noiseBuf = null;

  // ===== Kenney CC0 (Public Domain) 상황별 사운드 42종 (무손실 바이너리 팩 2개로 경량 통합!) =====
  const SFX_PACKS = {
    student: 'assets/sfx/sfx_student.bin',
    extra:   'assets/sfx/sfx_extra.bin'
  };

  // 학생 기기(크롬북)에서는 본인 재생 대상 20종(sfx_student.bin 1회 요청 ~185KB)만 초경량 프리로드!
  const STUDENT_SAMPLE_KEYS = [
    'shoot_splash', 'shoot_spark', 'shoot_bloom', 'shoot_dash', 'shoot_popo',
    'hit_heavy', 'hit_medium', 'hit_sharp', 'hit_soft',
    'super_splash', 'super_spark', 'super_bloom', 'super_dash', 'super_popo',
    'player_hurt', 'knockout', 'pickup_star', 'quiz_ok', 'quiz_no', 'ui_click'
  ];

  // 42종 Kenney CC0 효과음 키 -> 소속 팩 ('student' | 'extra')
  const SAMPLE_MAP = {
    shoot_splash: 'student',
    shoot_spark: 'student',
    shoot_bloom: 'student',
    shoot_dash: 'student',
    shoot_popo: 'student',
    hit_heavy: 'student',
    hit_medium: 'student',
    hit_sharp: 'student',
    hit_soft: 'student',
    player_hurt: 'student',
    wall_impact: 'extra',
    crate_break: 'extra',
    bush_rustle: 'extra',
    super_splash: 'student',
    super_spark: 'student',
    super_bloom: 'student',
    super_dash: 'student',
    super_popo: 'student',
    super_ready: 'extra',
    pickup_heal: 'extra',
    pickup_star: 'student',
    rescue: 'extra',
    knockout: 'student',
    boss_intro: 'extra',
    boss_slime: 'extra',
    boss_storm: 'extra',
    boss_lava: 'extra',
    boss_frost: 'extra',
    boss_dragon: 'extra',
    boss_phase: 'extra',
    boss_warn: 'extra',
    charge_warn: 'extra',
    shield_up: 'extra',
    ult_boom: 'extra',
    stage_clear: 'extra',
    victory: 'extra',
    defeat: 'extra',
    quiz_ok: 'student',
    quiz_no: 'student',
    ui_click: 'student',
    countdown: 'extra',
    countdown_urgent: 'extra'
  };

  const sampleRawCache = new Map();     // key -> ArrayBuffer
  const packFetchPending = new Set();   // packName ('student' | 'extra')
  const loadedPacks = new Set();        // packName
  const sampleBuffers = new Map();      // key -> AudioBuffer
  const sampleDecodePending = new Set();// key
  let lastSamplePlayed = null;

  // ===== 상황별 고음질 외부 MP3 BGM (ACE Music으로 만든 곡, 마디 단위로 잘라 끊김 없이 반복) + 오프라인 합성 폴백 =====
  const BGM_FILE_MAP = {
    lobby:   'assets/bgm/ace_lobby.mp3',
    battle:  'assets/bgm/ace_battle.mp3',
    royale:  'assets/bgm/ace_battle.mp3',
    intense: 'assets/bgm/ace_final.mp3', // 막판 (마지막 30초, 쇼다운 4명 이하, 보스 3페이즈)
    ceremony: 'assets/bgm/ace_quiz.mp3'  // 보스를 이긴 뒤 보너스 퀴즈와 투표
  };
  // 한 번만 울리는 승리 곡. 못 불러오면 아래 FANFARES를 코드로 연주한다
  const FANFARE_FILES = {
    ko:  'assets/bgm/ace_clear.mp3',   // 보스를 쓰러뜨린 순간
    win: 'assets/bgm/ace_victory.mp3'  // 경기에서 이긴 결과 화면
  };
  const BGM_BASE_VOL = {
    lobby:   0.46,
    battle:  0.42,
    royale:  0.42,
    intense: 0.48,
    ceremony: 0.4
  };
  const BGM_CROSSFADE_SEC = 0.35;
  const CEREMONY_DELAY_SEC = 1.0, CEREMONY_FADE_SEC = 2.4; // 승리 곡이 잦아들 때 퀴즈 곡이 천천히 커진다

  // BGM 시퀀서 & 미디어 스트리밍 상태
  let bgmMode = null; // null | 'lobby' | 'battle' | 'royale' | 'intense' | 'ceremony'
  let ceremonyStage = 0; // 1 승리 곡이 울리는 동안(배경 음악 멈춤), 2 퀴즈 곡
  let bgmRate = 1.0;  // 기본 1.0, 보스 2페이즈(HP <= 50%) / 쇼다운 TOP4 진입 시 1.08배!
  let bgmTimerId = null;
  let bgmStep = 0;
  const bgmMediaTracks = new Map(); // mode -> { el, srcNode, gainNode, failed, pauseTimer, directVol }
  let activeMediaBgmMode = null;
  let mediaBgmNeedsUnlock = false;

  // BGM 상황별 덕킹 상태 (퀴즈 / K.O.!! / STAGE CLEAR! 중첩 안전 관리)
  const duckReasons = new Set();
  const DUCK_TARGET_GAIN = 0.25;
  const DUCK_RAMP_SEC = 0.25;
  let currentBgmGainTarget = 1.0;

  // 빈번한 효과음 쿨다운(60~90ms) & 동시 재생 상한(최대 4개) 관리
  const SFX_LIMITS = {
    hit:     { cooldownMs: 65, maxConcurrent: 4, voiceDurMs: 110 },
    shoot:   { cooldownMs: 75, maxConcurrent: 4, voiceDurMs: 120 },
    wall:    { cooldownMs: 85, maxConcurrent: 4, voiceDurMs: 75 },
    hurt:    { cooldownMs: 85, maxConcurrent: 4, voiceDurMs: 130 },
    crate:   { cooldownMs: 80, maxConcurrent: 4, voiceDurMs: 165 },
    bush:    { cooldownMs: 90, maxConcurrent: 4, voiceDurMs: 100 },
    barrage: { cooldownMs: 85, maxConcurrent: 4, voiceDurMs: 130 },
    robot:   { cooldownMs: 140, maxConcurrent: 2, voiceDurMs: 60 },
    click:   { cooldownMs: 60, maxConcurrent: 4, voiceDurMs: 55 }
  };
  const HEAL_SFX_COOLDOWN_MS = 420; // 꽃밭 힐 틱 중복 재생 방지 전용 쿨다운
  let lastHealSfxAt = -1e9;
  const sfxThrottleState = new Map(); // cat -> { lastTs, activeEnds: number[] }
  let lastPitchFactor = 1.0;
  let activeSfxPitch = 1.0;

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function acquireSfxSlot(category) {
    const cfg = SFX_LIMITS[category];
    if (!cfg) return true;
    const t = nowMs();
    let st = sfxThrottleState.get(category);
    if (!st) {
      st = { lastTs: -1e9, activeEnds: [] };
      sfxThrottleState.set(category, st);
    }
    if (t - st.lastTs < cfg.cooldownMs) return false;
    let w = 0;
    for (let i = 0; i < st.activeEnds.length; i++) {
      if (st.activeEnds[i] > t) st.activeEnds[w++] = st.activeEnds[i];
    }
    st.activeEnds.length = w;
    if (st.activeEnds.length >= cfg.maxConcurrent) return false;

    st.lastTs = t;
    st.activeEnds.push(t + cfg.voiceDurMs);
    return true;
  }

  // 같은 효과음 반복 시 ±8% 범위(0.92 ~ 1.08) 랜덤 피치/playbackRate 변조!
  function rollPitchJitter(range = 0.08) {
    const factor = 1 + (Math.random() * 2 - 1) * range;
    lastPitchFactor = factor;
    return factor;
  }

  function withPitchJitter(range, fn) {
    const prev = activeSfxPitch;
    activeSfxPitch = rollPitchJitter(range);
    try {
      return fn(activeSfxPitch);
    } finally {
      activeSfxPitch = prev;
    }
  }

  function getActivePreloadKeys() {
    return roleProfile === 'student' ? STUDENT_SAMPLE_KEYS : Object.keys(SAMPLE_MAP);
  }

  function canFetchSamples() {
    if (typeof fetch !== 'function') return false;
    if (typeof location !== 'undefined' && location && location.protocol === 'file:') return false;
    return true;
  }

  function decodeCachedSample(key) {
    if (!ctx || sampleBuffers.has(key) || sampleDecodePending.has(key)) return;
    const raw = sampleRawCache.get(key);
    if (!raw || typeof ctx.decodeAudioData !== 'function') return;
    sampleDecodePending.add(key);
    try {
      const copy = raw.slice(0);
      const p = ctx.decodeAudioData(
        copy,
        (decoded) => {
          sampleDecodePending.delete(key);
          if (decoded) sampleBuffers.set(key, decoded);
        },
        () => { sampleDecodePending.delete(key); }
      );
      if (p && typeof p.then === 'function') {
        p.then((decoded) => {
          sampleDecodePending.delete(key);
          if (decoded) sampleBuffers.set(key, decoded);
        }).catch(() => { sampleDecodePending.delete(key); });
      }
    } catch (e) {
      sampleDecodePending.delete(key);
    }
  }

  function unpackSfxPack(arrayBuf) {
    if (!arrayBuf || arrayBuf.byteLength < 12) return 0;
    const bytes = new Uint8Array(arrayBuf);
    // 매직 헤더 'SFXP' (0x53 0x46 0x58 0x50) 검증
    if (bytes[0] !== 0x53 || bytes[1] !== 0x46 || bytes[2] !== 0x58 || bytes[3] !== 0x50) return 0;
    const view = new DataView(arrayBuf);
    const hdrLen = view.getUint32(4, true);
    if (8 + hdrLen > arrayBuf.byteLength) return 0;
    const hdrBytes = bytes.subarray(8, 8 + hdrLen);
    let hdrStr = '';
    if (typeof TextDecoder === 'function') {
      hdrStr = new TextDecoder('utf-8').decode(hdrBytes);
    } else {
      for (let i = 0; i < hdrBytes.length; i++) hdrStr += String.fromCharCode(hdrBytes[i]);
    }
    let index = null;
    try { index = JSON.parse(hdrStr); } catch (e) { return 0; }
    const dataStart = 8 + hdrLen;
    let count = 0;
    for (const key of Object.keys(index)) {
      const entry = index[key];
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const off = entry[0];
      const len = entry[1];
      if (dataStart + off + len > arrayBuf.byteLength) continue;
      if (!sampleRawCache.has(key)) {
        sampleRawCache.set(key, arrayBuf.slice(dataStart + off, dataStart + off + len));
      }
      if (ctx && !sampleBuffers.has(key)) decodeCachedSample(key);
      count++;
    }
    return count;
  }

  function preloadSamples(keys = null) {
    if (!canFetchSamples()) return;
    // 내장스피커 교실 최적화: 학생이 효과음을 꺼둔 상태면 SFX 팩도 받지 않는다 (켤 때 즉시 로드)
    if (roleProfile === 'student' && !enabled) return;
    const neededPacks = new Set();
    if (Array.isArray(keys)) {
      for (let i = 0; i < keys.length; i++) {
        const p = SAMPLE_MAP[keys[i]];
        if (p) neededPacks.add(p);
      }
    } else {
      neededPacks.add('student');
      if (roleProfile !== 'student') neededPacks.add('extra');
    }

    for (const packName of neededPacks) {
      const url = SFX_PACKS[packName];
      if (!url || loadedPacks.has(packName) || packFetchPending.has(packName)) continue;
      packFetchPending.add(packName);
      fetch(url)
        .then((r) => (r && r.ok ? r.arrayBuffer() : null))
        .then((buf) => {
          packFetchPending.delete(packName);
          if (!buf) return;
          if (unpackSfxPack(buf) > 0) loadedPacks.add(packName);
        })
        .catch(() => { packFetchPending.delete(packName); });
    }
  }

  function ensureRawCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }

    // 마스터 출력단: [sfxBusGain | bgmBusGain] -> DynamicsCompressorNode -> masterGain -> destination
    if (ctx && !masterGain) {
      masterGain = ctx.createGain();
      const initGain = roleProfile === 'student' ? 0.48 : 0.95;
      if (masterGain.gain && typeof masterGain.gain.setValueAtTime === 'function') {
        masterGain.gain.setValueAtTime(initGain, ctx.currentTime);
      } else if (masterGain.gain) {
        masterGain.gain.value = initGain;
      }
      masterGain.connect(ctx.destination);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        masterCompressor = ctx.createDynamicsCompressor();
        const t = ctx.currentTime;
        if (masterCompressor.threshold && masterCompressor.threshold.setValueAtTime) {
          masterCompressor.threshold.setValueAtTime(-16, t);
          masterCompressor.knee.setValueAtTime(20, t);
          masterCompressor.ratio.setValueAtTime(8, t);
          masterCompressor.attack.setValueAtTime(0.003, t);
          masterCompressor.release.setValueAtTime(0.18, t);
        }
        masterCompressor.connect(masterGain);
      } else {
        masterCompressor = masterGain;
      }

      sfxBusGain = ctx.createGain();
      if (sfxBusGain.gain && sfxBusGain.gain.setValueAtTime) {
        sfxBusGain.gain.setValueAtTime(1.0, ctx.currentTime);
      }
      sfxBusGain.connect(masterCompressor);

      bgmBusGain = ctx.createGain();
      const initBgmGain = duckReasons.size > 0 ? DUCK_TARGET_GAIN : 1.0;
      currentBgmGainTarget = initBgmGain;
      if (bgmBusGain.gain && bgmBusGain.gain.setValueAtTime) {
        bgmBusGain.gain.setValueAtTime(initBgmGain, ctx.currentTime);
      } else if (bgmBusGain.gain) {
        bgmBusGain.gain.value = initBgmGain;
      }
      bgmBusGain.connect(masterCompressor);
    }

    if (!noiseBuf && ctx && typeof ctx.createBuffer === 'function') {
      const len = Math.floor((ctx.sampleRate || 44100) * 0.9);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate || 44100);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }

    // 미리 받아둔 샘플 즉시 디코딩 + 미수신 샘플 백그라운드 로드
    for (const key of sampleRawCache.keys()) {
      if (!sampleBuffers.has(key)) decodeCachedSample(key);
    }
    preloadSamples();
    preloadFanfares();
    return ctx;
  }

  function ensureCtx() {
    if (!enabled) return null;
    return ensureRawCtx();
  }

  function getBus(isBgm, c) {
    if (isBgm) return bgmBusGain || masterCompressor || c.destination;
    return sfxBusGain || masterCompressor || c.destination;
  }

  function applyBgmDuckRamp() {
    const target = duckReasons.size > 0 ? DUCK_TARGET_GAIN : 1.0;
    currentBgmGainTarget = target;
    if (ctx && bgmBusGain && bgmBusGain.gain) {
      const g = bgmBusGain.gain;
      const now = ctx.currentTime;
      const curVal = typeof g.value === 'number' ? g.value : target;
      if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(now);
      if (typeof g.setValueAtTime === 'function') g.setValueAtTime(curVal, now);
      if (typeof g.linearRampToValueAtTime === 'function') {
        g.linearRampToValueAtTime(target, now + DUCK_RAMP_SEC);
      } else {
        g.value = target;
      }
    }
    // file:// 직결 미디어 트랙(gainNode 미사용)에도 덕킹 즉시 반영
    if (activeMediaBgmMode) {
      const tr = bgmMediaTracks.get(activeMediaBgmMode);
      if (tr && !tr.gainNode && tr.el) {
        tr.el.volume = Math.max(0, Math.min(1, (BGM_BASE_VOL[activeMediaBgmMode] || 0.35) * target));
      }
    }
  }

  // Kenney CC0 실샘플 재생 헬퍼 (마스터 컴프레서 경유 · playbackRate ±8% 변조 · 미로드/미지원 시 합성 폴백!)
  function playSample(key, opts = {}) {
    const c = ensureCtx();
    if (!c) return false;
    const buf = sampleBuffers.get(key);
    if (!buf) {
      if (typeof opts.fallback === 'function') opts.fallback();
      return false;
    }
    const vol = opts.vol !== undefined ? opts.vol : 0.52;
    const baseRate = opts.rate !== undefined ? opts.rate : 1.0;
    const useJitter = opts.jitter !== false;
    const delay = opts.delay || 0;
    const now = c.currentTime + delay;

    const src = c.createBufferSource();
    src.buffer = buf;
    const finalRate = Math.max(0.5, Math.min(2.2, baseRate * (useJitter ? activeSfxPitch : 1.0)));
    if (src.playbackRate && typeof src.playbackRate.setValueAtTime === 'function') {
      src.playbackRate.setValueAtTime(finalRate, now);
    } else if (src.playbackRate) {
      src.playbackRate.value = finalRate;
    }

    const gain = c.createGain();
    if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
      gain.gain.setValueAtTime(vol, now);
    } else if (gain.gain) {
      gain.gain.value = vol;
    }

    src.connect(gain);
    gain.connect(getBus(false, c));
    src.start(now);
    lastSamplePlayed = key;
    return true;
  }

  // ===== 경기 끝 팡파르 (금관 + 현악 + 저음 + 팀파니 + 심벌 + 종, 모두 코드로 합성) =====
  // 이겼을 때(win)는 약 7초의 웅장한 곡, 아쉽게 끝났을 때는 약 5초의 짧고 밝은 곡. 둘 다 다장조로 밝게 끝난다.
  // [시작 박, 길이(박), 음 높이(MIDI 번호)]. 한 박은 60 / bpm 초.
  const FANFARES = {
    // 보스 격파: '빰빠바 빰, 빠 빰!' 대폭발 바로 뒤에 짧게
    ko: {
      bpm: 160, tail: 1.0,
      melody: [[0.6, 0.33, 67], [0.93, 0.33, 67], [1.27, 0.33, 67], [1.6, 0.9, 72], [2.6, 0.4, 76], [3.1, 2.4, 79]],
      chords: [[1.6, 1.4, [48, 60, 64, 67]], [3.1, 2.4, [48, 60, 67, 72, 76]]],
      timpani: [[0.6, 43], [0.93, 43], [1.27, 43], [1.6, 48], [2.6, 43], [3.1, 48]],
      cymbals: [[1.6, 0.5], [3.1, 1]],
      bells: [[3.1, 84], [3.35, 88], [3.6, 91], [3.85, 96], [4.1, 100], [4.35, 103]]
    },
    win: {
      bpm: 138, tail: 2.6,
      melody: [
        [0, 0.33, 67], [0.33, 0.33, 67], [0.67, 0.33, 67], [1, 1.5, 72], [2.5, 0.5, 67], [3, 0.5, 72], [3.5, 0.5, 76],
        [4, 1.5, 79], [5.5, 0.5, 77], [6, 0.5, 76], [6.5, 0.5, 77], [7, 1, 79],
        [8, 1.5, 80], [9.5, 0.5, 80], [10, 1.5, 82], [11.5, 0.5, 82], [12, 3.6, 84]
      ],
      chords: [
        [1, 3, [48, 60, 64, 67]], [4, 2, [53, 60, 65, 69]], [6, 2, [55, 62, 67, 71]],
        [8, 2, [56, 63, 68, 72]], [10, 2, [58, 65, 70, 74]], [12, 3.6, [48, 60, 67, 72, 76]]
      ],
      timpani: [[0, 43], [0.33, 43], [0.67, 43], [1, 48], [2.5, 43], [3, 48], [4, 41], [5.5, 41], [6, 43], [7, 43], [7.5, 43], [8, 44], [9.5, 44], [10, 46], [11, 46], [11.33, 46], [11.67, 46], [12, 48], [12.75, 48], [13.5, 48]],
      cymbals: [[1, 0.55], [8, 0.6], [12, 1]],
      bells: [[12, 84], [12.25, 88], [12.5, 91], [12.75, 96], [13, 91], [13.25, 96], [13.5, 100], [13.75, 103]]
    },
    end: {
      bpm: 132, tail: 2.2,
      melody: [
        [0, 0.5, 67], [0.5, 0.5, 72], [1, 1, 76], [2, 0.5, 74], [2.5, 0.5, 72], [3, 1, 77],
        [4, 0.5, 76], [4.5, 0.5, 77], [5, 1, 79], [6, 3, 84]
      ],
      chords: [[1, 2, [48, 60, 64, 67]], [3, 1.5, [53, 60, 65, 69]], [4.5, 1.5, [55, 62, 67, 71]], [6, 3, [48, 60, 67, 72, 76]]],
      timpani: [[1, 48], [2.5, 48], [3, 41], [4.5, 43], [5, 43], [5.5, 43], [6, 48], [6.75, 48]],
      cymbals: [[1, 0.4], [6, 0.8]],
      bells: [[6, 84], [6.25, 88], [6.5, 91], [6.75, 96], [7, 100]]
    }
  };
  let fanfareOut = null;
  let hallImpulse = null;

  function midiHz(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // 큰 공연장에서 울리는 듯한 잔향
  function getHallImpulse(c) {
    if (hallImpulse && hallImpulse.sampleRate === c.sampleRate) return hallImpulse;
    const len = Math.floor(c.sampleRate * 1.9);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.75 - 0.5 * t); // 뒤로 갈수록 부드럽게
        d[i] = lp * Math.pow(1 - t, 3.2);
      }
    }
    hallImpulse = buf;
    return buf;
  }

  // c: AudioContext(또는 OfflineAudioContext), dest: 연결할 곳, t0: 시작 시각(초). 전체 길이(초)를 돌려준다.
  function scheduleFanfare(c, dest, t0, kind) {
    const F = FANFARES[kind] || FANFARES.end;
    const beat = 60 / F.bpm;
    const dry = c.createGain();
    const wet = c.createGain();
    const hall = c.createConvolver();
    dry.gain.value = 0.8;
    wet.gain.value = 0.34;
    hall.buffer = getHallImpulse(c);
    const mix = c.createGain();
    // 앞은 조금 여리게 시작해 마지막 화음에서 가장 커진다
    const endBeat = F.melody[F.melody.length - 1][0];
    mix.gain.setValueAtTime(0.62, t0);
    mix.gain.linearRampToValueAtTime(0.8, t0 + endBeat * beat - 0.05);
    mix.gain.linearRampToValueAtTime(1.15, t0 + endBeat * beat);
    const shine = c.createBiquadFilter(); // 고음을 살려 먹먹하지 않게
    shine.type = 'highshelf';
    shine.frequency.value = 2200;
    shine.gain.value = 5;
    mix.connect(shine);
    shine.connect(dry); dry.connect(dest);
    shine.connect(hall); hall.connect(wet); wet.connect(dest);

    // 톱니파 여러 개를 살짝 어긋나게 겹친 소리 (금관·현악·저음)
    const voice = (at, dur, midi, o) => {
      const g = c.createGain();
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 0.8;
      f.frequency.setValueAtTime(o.from, at);
      f.frequency.exponentialRampToValueAtTime(o.to, at + o.open);
      f.frequency.exponentialRampToValueAtTime(Math.max(300, o.to * 0.6), at + dur + 0.1);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(o.vol, at + o.attack);
      g.gain.linearRampToValueAtTime(o.vol * o.hold, at + Math.max(o.attack + 0.02, dur * 0.75));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur + o.release);
      f.connect(g); g.connect(mix);
      for (const cents of o.detune) {
        const osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = midiHz(midi);
        osc.detune.value = cents;
        osc.connect(f);
        osc.start(at);
        osc.stop(at + dur + o.release + 0.02);
      }
    };
    const noise = (at, dur, vol, type, freq) => {
      const src = c.createBufferSource();
      const len = Math.floor(c.sampleRate * dur);
      const b = c.createBuffer(1, len, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      src.buffer = b;
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq;
      const g = c.createGain();
      g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(mix);
      src.start(at);
    };
    const sine = (at, dur, from, to, vol) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.frequency.setValueAtTime(from, at);
      osc.frequency.exponentialRampToValueAtTime(to, at + Math.min(0.09, dur));
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(g); g.connect(mix);
      osc.start(at); osc.stop(at + dur + 0.02);
    };

    for (const [b, len, n] of F.melody) {
      const at = t0 + b * beat;
      const dur = len * beat * 0.92;
      const brass = { from: 900, to: 5200, open: 0.07, attack: 0.018, hold: 0.8, release: 0.12, detune: [-6, 5] };
      voice(at, dur, n, { ...brass, vol: 0.15 });
      voice(at, dur, n - 12, { ...brass, to: 3400, vol: 0.085 }); // 한 옥타브 아래 트롬본
    }
    for (const [b, len, notes] of F.chords) {
      const at = t0 + b * beat;
      const dur = len * beat * 0.97;
      notes.forEach((n, i) => {
        voice(at, dur, n, { from: 700, to: 2900, open: 0.1, attack: 0.03, hold: 0.75, release: 0.2, detune: [-7, 7], vol: i === 0 ? 0.075 : 0.05 });
        if (i > 0) voice(at, dur, n + 12, { from: 1500, to: 4200, open: 0.2, attack: 0.09, hold: 0.95, release: 0.3, detune: [-9, 0, 9], vol: 0.016 }); // 현악
      });
      voice(at, dur, notes[0] - 12, { from: 300, to: 1100, open: 0.08, attack: 0.02, hold: 0.8, release: 0.2, detune: [-4, 4], vol: 0.11 });
    }
    for (const [b, n] of F.timpani) {
      const at = t0 + b * beat;
      const hz = midiHz(n);
      sine(at, 0.62, hz * 1.5, hz, 0.34);
      noise(at, 0.07, 0.09, 'lowpass', 900);
    }
    for (const [b, v] of F.cymbals) {
      noise(t0 + b * beat, 1.9, 0.13 * v, 'highpass', 5200);
      noise(t0 + b * beat, 0.5, 0.1 * v, 'bandpass', 2600);
    }
    for (const [b, n] of F.bells) {
      const at = t0 + b * beat;
      sine(at, 1.1, midiHz(n), midiHz(n), 0.05);
      sine(at, 0.4, midiHz(n) * 2.76, midiHz(n) * 2.76, 0.012);
    }
    const last = F.melody[F.melody.length - 1];
    return (last[0] + last[1]) * beat + F.tail;
  }

  function stopFanfare(sec = 0.4) {
    const g = fanfareOut;
    fanfareOut = null;
    if (!g || !ctx) return;
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + sec);
    setTimeout(() => g.disconnect(), sec * 1000 + 100);
  }

  const fanfareBuffers = {};
  function preloadFanfares() {
    if (roleProfile === 'student' || !ctx || !canFetchSamples()) return;
    for (const [kind, url] of Object.entries(FANFARE_FILES)) {
      if (fanfareBuffers[kind] !== undefined) continue;
      fanfareBuffers[kind] = null;
      fetch(url)
        .then((r) => (r && r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))))
        .then((raw) => ctx.decodeAudioData(raw))
        .then((buf) => { fanfareBuffers[kind] = buf; })
        .catch(() => {}); // 코드로 연주하는 팡파르가 대신 나온다
    }
  }

  function playFanfare(kind) {
    const c = ensureCtx();
    if (c && fanfareBuffers[kind]) {
      stopFanfare(0.1);
      const out = c.createGain();
      out.gain.value = FANFARE_FILE_VOL[kind];
      out.connect(getBus(false, c));
      const src = c.createBufferSource();
      src.buffer = fanfareBuffers[kind];
      src.connect(out);
      fanfareOut = out;
      src.onended = () => { if (fanfareOut === out) { fanfareOut = null; out.disconnect(); } };
      src.start();
      return;
    }
    if (!c || typeof c.createConvolver !== 'function') return;
    stopFanfare(0.1);
    const out = c.createGain();
    out.gain.value = FANFARE_VOL;
    out.connect(getBus(false, c));
    fanfareOut = out;
    const sec = scheduleFanfare(c, out, c.currentTime + 0.05, kind);
    setTimeout(() => { if (fanfareOut === out) { fanfareOut = null; out.disconnect(); } }, sec * 1000 + 600);
  }
  const FANFARE_VOL = 1.05;
  const FANFARE_FILE_VOL = { ko: 0.62, win: 0.66 };

  let lastSuperHitMs = 0;

  // 부드러운 저음 펀치 바디 (합성 폴백 & BGM 베이스·킥)
  function punchBody(startFreq, endFreq, dur, vol = 0.22, delay = 0, type = 'sine', cOverride = null, isBgm = false) {
    const c = cOverride || ensureCtx();
    if (!c) return;
    const pitch = isBgm ? 1.0 : activeSfxPitch;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(22, startFreq * pitch), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * pitch), now + dur);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(getBus(isBgm, c));
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // 필터링된 타격감/속성 노이즈 버스트 (합성 폴백 & BGM 하이햇)
  function filteredNoise(dur, vol = 0.16, filterType = 'bandpass', freqStart = 1200, freqEnd = 400, q = 1.4, delay = 0, cOverride = null, isBgm = false) {
    const c = cOverride || ensureCtx();
    if (!c || !noiseBuf) return;
    const pitch = isBgm ? 1.0 : activeSfxPitch;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    if (src.playbackRate && typeof src.playbackRate.setValueAtTime === 'function') {
      src.playbackRate.setValueAtTime(pitch, now);
    } else if (src.playbackRate) {
      src.playbackRate.value = pitch;
    }

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart * pitch), now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd * pitch), now + dur);
    }

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(getBus(isBgm, c));
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // 따뜻한 어쿠스틱 마림바·일렉트릭 피아노 톤 (레트로 오락실 비프음 완전 탈피!)
  function warmMarimba(freq, dur, vol = 0.06, delay = 0, cOverride = null, cutoff = 1750, isBgm = false) {
    const c = cOverride || ensureCtx();
    if (!c) return;
    const pitch = isBgm ? 1.0 : activeSfxPitch;
    const now = c.currentTime + delay;
    const f = Math.max(40, freq * pitch);

    // 기음(부드러운 사인파) + 짧은 2배음 말렛 어택
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const lpf = c.createBiquadFilter();
    const g1 = c.createGain();
    const g2 = c.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(f, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(f * 2, now);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(cutoff, now);
    lpf.Q.value = 0.6;

    g1.gain.setValueAtTime(0.0008, now);
    g1.gain.linearRampToValueAtTime(vol, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    g2.gain.setValueAtTime(0.0008, now);
    g2.gain.linearRampToValueAtTime(vol * 0.22, now + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0008, now + Math.min(dur * 0.45, 0.085));

    osc1.connect(g1); g1.connect(lpf);
    osc2.connect(g2); g2.connect(lpf);
    lpf.connect(getBus(isBgm, c));

    osc1.start(now); osc1.stop(now + dur + 0.025);
    osc2.start(now); osc2.stop(now + Math.min(dur * 0.45, 0.085) + 0.02);
  }

  // 포근한 어쿠스틱 핑거 베이스 (둥글고 따뜻한 저음)
  function warmPluckBass(freq, dur, vol = 0.055, delay = 0, cOverride = null, isBgm = false) {
    const c = cOverride || ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const f = Math.max(36, freq);
    const osc = c.createOscillator();
    const lpf = c.createBiquadFilter();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f * 1.01, now);
    osc.frequency.exponentialRampToValueAtTime(f, now + 0.025);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(480, now);
    lpf.Q.value = 0.7;

    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(lpf);
    lpf.connect(g);
    g.connect(getBus(isBgm, c));
    osc.start(now);
    osc.stop(now + dur + 0.025);
  }

  // 맑은 글로켄슈필/하프 차임 (부드러운 로우패스 + 사인파 기반)
  function bell(freq, endFreq, dur, vol = 0.12, delay = 0, cOverride = null, cutoff = 2200, isBgm = false) {
    const c = cOverride || ensureCtx();
    if (!c) return;
    const pitch = isBgm ? 1.0 : activeSfxPitch;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const lpf = c.createBiquadFilter();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(40, freq * pitch), now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq * pitch), now + dur);
    lpf.type = 'lowpass';
    lpf.frequency.value = cutoff;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(lpf);
    lpf.connect(gain);
    gain.connect(getBus(isBgm, c));
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // 벨벳 스트링·프렌치호른 오케스트라 패드 화음 (거친 톱니파 제거 → 자연스럽고 포근한 어쿠스틱 음색!)
  function warmChord(freqs, dur, vol = 0.04, delay = 0, cOverride = null, cutoff = 1250, isBgm = false, wave = 'triangle') {
    const c = cOverride || ensureCtx();
    if (!c || !Array.isArray(freqs)) return;
    const now = c.currentTime + delay;
    const safeWave = (wave === 'sawtooth' || wave === 'square') ? 'triangle' : wave;
    const eachVol = vol / Math.max(1, freqs.length);
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      if (!f) continue;
      const osc = c.createOscillator();
      const lpf = c.createBiquadFilter();
      const gain = c.createGain();
      osc.type = safeWave;
      // 미세 코러스 디튠으로 실제 현악기/호른 합주 같은 따뜻한 울림 생성
      const detune = (i % 2 === 0 ? 1 : -1) * 1.4;
      osc.frequency.setValueAtTime(Math.max(40, f + detune), now);
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(cutoff, 1450), now);
      lpf.Q.value = 0.65;

      const atk = Math.min(0.11, dur * 0.28);
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(eachVol, now + atk);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(getBus(isBgm, c));
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
  }

  // ===== 상황별 멀티레이어 BGM 시퀀서 (로비 · 보스전 · 격노 · 배틀로얄 쇼다운 | 2페이즈 1.08배속 + 0.25s 덕킹!) =====
  const BGM_TRACKS = {
    // 1) 로비 대기실: 밝고 설레는 모험 대기 테마 (C-G-Am-F, ~112 BPM)
    lobby: {
      stepMs: 268,
      lead: [
        523, 0, 659, 0, 784, 659, 587, 0,
        587, 0, 659, 784, 880, 0, 784, 0,
        659, 0, 784, 0, 880, 784, 659, 523,
        587, 659, 523, 0, 392, 0, 523, 0
      ],
      bass: [
        131, 0, 0, 131, 196, 0, 0, 196,
        196, 0, 0, 196, 147, 0, 0, 147,
        220, 0, 0, 220, 165, 0, 0, 165,
        175, 0, 196, 0, 131, 0, 196, 0
      ],
      chords: {
        0: [262, 330, 392],
        8: [196, 247, 294],
        16: [220, 262, 330],
        24: [175, 220, 262]
      },
      perc: 'light'
    },
    // 2) 보스 레이드 기본: 경쾌하고 영웅적인 협동 행진 테마 (C-F-G-Am, ~133 BPM, 2페이즈 1.08배속 = 208ms)
    battle: {
      stepMs: 225,
      lead: [
        523, 0, 659, 784, 0, 659, 587, 523,
        659, 0, 784, 880, 784, 0, 659, 0,
        880, 0, 784, 659, 698, 0, 659, 587,
        523, 587, 659, 784, 1046, 0, 784, 0
      ],
      bass: [
        131, 0, 131, 196, 175, 0, 175, 131,
        196, 0, 196, 147, 131, 0, 196, 0,
        175, 0, 175, 220, 196, 0, 196, 147,
        220, 0, 196, 0, 131, 131, 196, 0
      ],
      chords: {
        0: [262, 330, 392],
        4: [175, 220, 262],
        8: [196, 247, 294],
        12: [262, 330, 392],
        16: [175, 220, 262],
        20: [196, 247, 294],
        24: [220, 262, 330],
        28: [262, 330, 392]
      },
      perc: 'march'
    },
    // 3) 16인 배틀로얄 (별빛 쇼다운): 스릴 넘치고 리드미컬한 서바이벌 어드벤처 (Dm-Bb-C-Am, ~138 BPM)
    royale: {
      stepMs: 216,
      lead: [
        587, 0, 698, 880, 0, 784, 698, 659,
        587, 0, 523, 587, 698, 0, 659, 0,
        880, 0, 784, 698, 784, 0, 659, 587,
        523, 587, 659, 698, 880, 0, 587, 0
      ],
      bass: [
        147, 147, 0, 147, 117, 117, 0, 117,
        131, 131, 0, 131, 110, 110, 131, 0,
        147, 0, 147, 175, 117, 0, 117, 147,
        131, 0, 131, 165, 147, 147, 110, 0
      ],
      chords: {
        0: [294, 349, 440],
        4: [233, 294, 349],
        8: [262, 330, 392],
        12: [220, 262, 330],
        16: [294, 349, 440],
        20: [233, 294, 349],
        24: [262, 330, 392],
        28: [294, 349, 440]
      },
      perc: 'groove'
    },
    // 4) 격노 페이즈 / 쇼다운 결승전: 박진감 넘치는 긴장 클라이맥스 (Am-F-Dm-E, ~162 BPM)
    intense: {
      stepMs: 185,
      lead: [
        440, 523, 659, 523, 587, 659, 784, 659,
        880, 0, 784, 659, 587, 523, 494, 587,
        659, 784, 880, 784, 698, 784, 880, 1046,
        988, 0, 880, 784, 659, 587, 659, 0
      ],
      bass: [
        110, 110, 0, 110, 131, 131, 0, 131,
        147, 147, 0, 147, 165, 165, 196, 0,
        110, 110, 0, 110, 175, 175, 0, 175,
        147, 147, 0, 147, 165, 165, 165, 0
      ],
      chords: {
        0: [220, 262, 330],
        8: [294, 349, 440],
        12: [247, 330, 392],
        16: [220, 262, 330],
        20: [175, 220, 262],
        24: [294, 349, 440],
        28: [247, 330, 415]
      },
      perc: 'intense'
    }
  };

  BGM_TRACKS.ceremony = BGM_TRACKS.lobby; // 곡 파일을 못 불러올 때만 쓴다

  function getEffectiveBgmStepMs() {
    const track = BGM_TRACKS[bgmMode || 'battle'] || BGM_TRACKS.battle;
    return Math.max(80, Math.round(track.stepMs / Math.max(0.5, bgmRate)));
  }

  function tickBgm() {
    if (!bgmEnabled || !bgmMode) return;
    const c = ensureRawCtx();
    if (!c || c.state !== 'running') return;
    const track = BGM_TRACKS[bgmMode] || BGM_TRACKS.battle;
    const idx = bgmStep % track.lead.length;
    const leadFreq = track.lead[idx];
    const bassFreq = track.bass[idx];
    const chord = track.chords ? track.chords[idx] : null;
    const durScale = 1 / Math.max(0.5, bgmRate);

    if (chord) {
      const chordDur = (track.stepMs * 4.2 / 1000) * durScale;
      warmChord(chord, chordDur, bgmMode === 'lobby' ? 0.048 : 0.056, 0, c, bgmMode === 'intense' ? 1280 : 1050, true, 'triangle');
    }
    if (leadFreq > 0) {
      const leadVol = bgmMode === 'lobby' ? 0.040 : (bgmMode === 'intense' ? 0.048 : 0.044);
      warmMarimba(leadFreq, 0.28 * durScale, leadVol, 0, c, bgmMode === 'intense' ? 1950 : 1550, true);
    }
    if (bassFreq > 0) {
      warmPluckBass(bassFreq, 0.22 * durScale, bgmMode === 'lobby' ? 0.040 : 0.056, 0, c, true);
    }
    if (track.perc === 'light') {
      if (idx % 4 === 0) punchBody(78, 42, 0.08, 0.026, 0, 'sine', c, true);
      else if (idx % 4 === 2) filteredNoise(0.028, 0.009, 'bandpass', 3800, 2600, 1.2, 0, c, true);
    } else if (track.perc === 'groove') {
      if (idx % 4 === 0 || idx % 8 === 6) punchBody(86, 38, 0.09, 0.046, 0, 'sine', c, true);
      if (idx % 4 === 2) filteredNoise(0.052, 0.020, 'bandpass', 1800, 900, 1.1, 0, c, true);
      else if (idx % 2 === 1) filteredNoise(0.022, 0.011, 'bandpass', 4200, 2800, 1.3, 0, c, true);
    } else if (track.perc === 'intense') {
      if (idx % 2 === 0) punchBody(92, 36, 0.085, 0.048, 0, 'sine', c, true);
      if (idx % 4 === 2) filteredNoise(0.058, 0.022, 'bandpass', 1900, 850, 1.1, 0, c, true);
      else filteredNoise(0.024, 0.012, 'bandpass', 4400, 2800, 1.3, 0, c, true);
    } else {
      if (idx % 2 === 1) filteredNoise(0.025, 0.011, 'bandpass', 4000, 2600, 1.2, 0, c, true);
      else if (idx % 4 === 0) punchBody(84, 40, 0.085, 0.044, 0, 'sine', c, true);
    }
    bgmStep++;
  }

  function isFileProtocol() {
    return typeof location !== 'undefined' && location && location.protocol === 'file:';
  }

  function canUseMediaBgm() {
    return typeof window !== 'undefined' && typeof window.Audio === 'function';
  }

  function getOrCreateMediaTrack(mode) {
    if (!canUseMediaBgm() || !BGM_FILE_MAP[mode]) return null;
    let tr = bgmMediaTracks.get(mode);
    if (tr) {
      // ctx가 뒤늦게 생성되었을 때(http/https) Web Audio 그래프에 1회 연결
      if (!tr.failed && !tr.gainNode && !isFileProtocol() && ctx && typeof ctx.createMediaElementSource === 'function') {
        try {
          tr.srcNode = ctx.createMediaElementSource(tr.el);
          tr.gainNode = ctx.createGain();
          if (tr.gainNode.gain && tr.gainNode.gain.setValueAtTime) {
            tr.gainNode.gain.setValueAtTime(0, ctx.currentTime);
          }
          tr.srcNode.connect(tr.gainNode);
          tr.gainNode.connect(getBus(true, ctx));
          tr.el.volume = 1.0;
        } catch (e) { /* 이미 연결되었거나 미지원 시 직결 유지 */ }
      }
      return tr;
    }

    try {
      const el = new window.Audio(BGM_FILE_MAP[mode]);
      el.loop = true;
      el.preload = 'auto';
      if ('preservesPitch' in el) el.preservesPitch = true;
      if ('mozPreservesPitch' in el) el.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = true;
      tr = { el, srcNode: null, gainNode: null, failed: false, pauseTimer: null };

      if (!isFileProtocol() && ctx && typeof ctx.createMediaElementSource === 'function') {
        try {
          tr.srcNode = ctx.createMediaElementSource(el);
          tr.gainNode = ctx.createGain();
          if (tr.gainNode.gain && tr.gainNode.gain.setValueAtTime) {
            tr.gainNode.gain.setValueAtTime(0, ctx.currentTime);
          }
          tr.srcNode.connect(tr.gainNode);
          tr.gainNode.connect(getBus(true, ctx));
          el.volume = 1.0;
        } catch (e) {
          tr.srcNode = null;
          tr.gainNode = null;
          el.volume = 0;
        }
      } else {
        el.volume = 0;
      }

      if (typeof el.addEventListener === 'function') {
        el.addEventListener('error', () => {
          tr.failed = true;
          if (activeMediaBgmMode === mode) {
            activeMediaBgmMode = null;
            if (bgmEnabled && bgmMode === mode) restartSynthBgmInterval();
          }
        });
      }
      bgmMediaTracks.set(mode, tr);
      return tr;
    } catch (e) {
      return null;
    }
  }

  function fadeTrackOutAndPause(tr, immediate = false) {
    if (!tr || !tr.el) return;
    if (tr.pauseTimer) { clearTimeout(tr.pauseTimer); tr.pauseTimer = null; }
    if (tr.gainNode && tr.gainNode.gain && ctx) {
      const g = tr.gainNode.gain;
      const now = ctx.currentTime;
      const cur = typeof g.value === 'number' ? g.value : 0;
      if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(now);
      if (typeof g.setValueAtTime === 'function') g.setValueAtTime(immediate ? 0 : cur, now);
      if (!immediate && typeof g.linearRampToValueAtTime === 'function') {
        g.linearRampToValueAtTime(0, now + BGM_CROSSFADE_SEC);
      }
    } else {
      tr.el.volume = 0;
    }
    if (immediate) {
      try { if (typeof tr.el.pause === 'function') tr.el.pause(); } catch (e) {}
    } else if (typeof setTimeout === 'function') {
      tr.pauseTimer = setTimeout(() => {
        tr.pauseTimer = null;
        try { if (typeof tr.el.pause === 'function') tr.el.pause(); } catch (e) {}
      }, Math.round(BGM_CROSSFADE_SEC * 1000) + 40);
    } else {
      try { if (typeof tr.el.pause === 'function') tr.el.pause(); } catch (e) {}
    }
  }

  function stopAllMediaBgm(immediate = false) {
    for (const tr of bgmMediaTracks.values()) {
      fadeTrackOutAndPause(tr, immediate);
    }
    activeMediaBgmMode = null;
    mediaBgmNeedsUnlock = false;
  }

  function restartSynthBgmInterval() {
    if (bgmTimerId) {
      clearInterval(bgmTimerId);
      bgmTimerId = null;
    }
    if (!bgmEnabled || !bgmMode || typeof setInterval === 'undefined') return;
    bgmTimerId = setInterval(tickBgm, getEffectiveBgmStepMs());
  }

  function syncBgmPlayback(immediateStop = false) {
    if (!bgmEnabled || !bgmMode || ceremonyStage === 1) {
      if (bgmTimerId) { clearInterval(bgmTimerId); bgmTimerId = null; }
      stopAllMediaBgm(immediateStop);
      return;
    }
    ensureRawCtx();
    const tr = getOrCreateMediaTrack(bgmMode);
    if (!tr || tr.failed) {
      activeMediaBgmMode = null;
      restartSynthBgmInterval();
      return;
    }

    // 실제 MP3 스트리밍 트랙 사용 시 합성 시퀀서 타이머는 중단 (중복 재생 ZERO!)
    if (bgmTimerId) { clearInterval(bgmTimerId); bgmTimerId = null; }

    for (const [m, other] of bgmMediaTracks.entries()) {
      if (m !== bgmMode) fadeTrackOutAndPause(other, false);
    }

    if (tr.pauseTimer) { clearTimeout(tr.pauseTimer); tr.pauseTimer = null; }
    tr.el.playbackRate = bgmRate;
    // 막판 곡은 다시 켜질 때마다 처음부터 힘차게 시작한다
    if ((bgmMode === 'intense' || bgmMode === 'ceremony') && tr.el.paused && tr.el.currentTime > 0) tr.el.currentTime = 0;
    const baseVol = BGM_BASE_VOL[bgmMode] || 0.35;
    if (tr.gainNode && tr.gainNode.gain && ctx) {
      const g = tr.gainNode.gain;
      const now = ctx.currentTime;
      const cur = typeof g.value === 'number' ? g.value : 0;
      if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(now);
      if (typeof g.setValueAtTime === 'function') g.setValueAtTime(cur, now);
      if (typeof g.linearRampToValueAtTime === 'function') {
        if (bgmMode === 'ceremony') g.setValueAtTime(cur, now + CEREMONY_DELAY_SEC);
        g.linearRampToValueAtTime(baseVol, now + (bgmMode === 'ceremony' ? CEREMONY_DELAY_SEC + CEREMONY_FADE_SEC : BGM_CROSSFADE_SEC));
      } else {
        g.value = baseVol;
      }
    } else {
      tr.el.volume = Math.max(0, Math.min(1, baseVol * currentBgmGainTarget));
    }

    activeMediaBgmMode = bgmMode;
    mediaBgmNeedsUnlock = false;
    try {
      const p = typeof tr.el.play === 'function' ? tr.el.play() : null;
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // 첫 사용자 클릭 전 브라우저 자동재생 정책으로 막혔을 때 → unlock()에서 자동 재개!
          mediaBgmNeedsUnlock = true;
        });
      }
    } catch (e) {
      mediaBgmNeedsUnlock = true;
    }
  }

  function restartBgmInterval() {
    syncBgmPlayback(false);
  }

  let roleSetExplicitly = false;
  // 학생·교사 화면은 setRoleProfile()을 통해 필요한 팩만 내려받는다 (80ms 레이스로 sfx_extra.bin이 잘못 받아지는 현상 제거)
  if (typeof window !== 'undefined' && typeof setTimeout === 'function' && canFetchSamples()) {
    setTimeout(() => {
      if (!roleSetExplicitly) preloadSamples();
    }, 900);
  }

  return {
    SAMPLE_MAP,
    STUDENT_SAMPLE_KEYS,
    SFX_PACKS,
    BGM_FILE_MAP,

    setRoleProfile(profile) {
      roleSetExplicitly = true;
      roleProfile = profile === 'student' ? 'student' : (profile === 'teacher' ? 'teacher' : 'solo');
      if (masterGain && masterGain.gain) {
        const targetGain = roleProfile === 'student' ? 0.48 : 0.95;
        if (ctx && typeof masterGain.gain.setValueAtTime === 'function') {
          masterGain.gain.setValueAtTime(targetGain, ctx.currentTime);
        } else {
          masterGain.gain.value = targetGain;
        }
      }
      if (roleProfile === 'student') {
        // 무이어폰 내장스피커 교실 기본값: BGM OFF + 효과음 OFF (이어폰 착용 학생만 켬)
        this.setBgmEnabled(false);
        this.setEnabled(false);
      } else if (roleProfile === 'teacher') {
        this.setBgmEnabled(true);
        this.setEnabled(true);
        preloadSamples();
      } else {
        preloadSamples();
      }
    },
    getRoleProfile() { return roleProfile; },

    preloadSamples,

    // 테스트/커스텀 확장용: 디코딩된 AudioBuffer 직접 주입
    _injectSampleBuffer(key, audioBuffer) {
      if (key && audioBuffer) sampleBuffers.set(key, audioBuffer);
    },

    setEnabled(flag) {
      enabled = !!flag;
      if (!enabled) stopFanfare(0.1);
      else preloadSamples();
    },
    isEnabled() { return enabled; },

    setBgmEnabled(flag) {
      bgmEnabled = !!flag;
      syncBgmPlayback(true);
    },
    isBgmEnabled() { return bgmEnabled; },

    startBgm(mode = 'battle') {
      stopFanfare(0.5); // 다음 음악이 시작되면 팡파르는 물러난다
      ceremonyStage = 0;
      const next = BGM_TRACKS[mode] ? mode : 'battle';
      bgmRate = 1.0;
      const alreadyPlaying = bgmMode === next && (bgmTimerId || (activeMediaBgmMode === next && !mediaBgmNeedsUnlock));
      if (alreadyPlaying) return;
      bgmMode = next;
      bgmStep = 0;
      if (bgmEnabled) {
        syncBgmPlayback(false);
      }
    },

    // 보스를 이긴 순간: 전투 음악은 물러나고 승리 곡만 울린다
    hushBgm() {
      if (!bgmMode || ceremonyStage) return;
      ceremonyStage = 1;
      if (bgmTimerId) { clearInterval(bgmTimerId); bgmTimerId = null; }
      stopAllMediaBgm(false);
    },
    // 보너스 퀴즈와 투표: 다음 startBgm까지 이어진다
    startCeremony() {
      if (ceremonyStage === 2) return;
      ceremonyStage = 2;
      bgmRate = 1.0;
      bgmMode = 'ceremony';
      bgmStep = 0;
      if (bgmEnabled) syncBgmPlayback(false);
    },

    setBgmIntensity(mode) {
      if (!bgmMode || ceremonyStage) return;
      const next = BGM_TRACKS[mode] ? mode : 'battle';
      if (bgmMode !== next) {
        bgmMode = next;
        if (bgmEnabled) syncBgmPlayback(false);
      }
    },

    setBgmRate(rate = 1.0) {
      if (ceremonyStage) return;
      const clamped = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
      if (Math.abs(clamped - bgmRate) < 0.001) return;
      bgmRate = clamped;
      if (activeMediaBgmMode) {
        const tr = bgmMediaTracks.get(activeMediaBgmMode);
        if (tr && tr.el) tr.el.playbackRate = bgmRate;
      }
      if (bgmMode && bgmEnabled && bgmTimerId) {
        restartSynthBgmInterval();
      }
    },
    getBgmRate() { return bgmRate; },

    duckBgm(reason = 'default') {
      const key = String(reason || 'default');
      const had = duckReasons.size > 0;
      duckReasons.add(key);
      if (!had) applyBgmDuckRamp();
    },

    unduckBgm(reason = 'default') {
      const key = String(reason || 'default');
      if (!duckReasons.has(key)) return;
      duckReasons.delete(key);
      if (duckReasons.size === 0) applyBgmDuckRamp();
    },

    setBgmDuck(active, reason = 'default') {
      if (active) this.duckBgm(reason);
      else this.unduckBgm(reason);
    },

    clearBgmDuck() {
      if (duckReasons.size === 0) return;
      duckReasons.clear();
      applyBgmDuckRamp();
    },

    isBgmDucked() { return duckReasons.size > 0; },

    stopBgm() {
      bgmMode = null;
      ceremonyStage = 0;
      bgmRate = 1.0;
      duckReasons.clear();
      applyBgmDuckRamp();
      syncBgmPlayback(true);
    },

    unlock() {
      const c = ensureRawCtx();
      if (bgmEnabled && bgmMode && (!bgmTimerId && (!activeMediaBgmMode || mediaBgmNeedsUnlock))) {
        syncBgmPlayback(false);
      }
      return c;
    },

    getDiagnostics() {
      return {
        roleProfile,
        enabled,
        bgmEnabled,
        bgmMode,
        bgmRate,
        bgmEngine: activeMediaBgmMode ? 'media' : (bgmTimerId ? 'synth' : 'idle'),
        activeMediaBgmMode,
        effectiveBgmStepMs: getEffectiveBgmStepMs(),
        bgmDucked: duckReasons.size > 0,
        duckReasons: Array.from(duckReasons),
        bgmGainTarget: currentBgmGainTarget,
        duckRampSec: DUCK_RAMP_SEC,
        hasCompressor: !!(masterCompressor && masterCompressor !== masterGain),
        lastPitchFactor,
        lastSamplePlayed,
        loadedSampleCount: sampleBuffers.size,
        totalSampleCount: Object.keys(SAMPLE_MAP).length,
        sfxLimits: SFX_LIMITS
      };
    },

    resetThrottles() {
      sfxThrottleState.clear();
      lastHealSfxAt = -1e9;
    },

    // ===== 캐릭터별 자연스러운 물리·어쿠스틱 발사음 (레트로 레이저음 제거 + 묵직한 발사 바디 레이어!) =====
    playShoot(charId) {
      if (!acquireSfxSlot('shoot')) return false;
      withPitchJitter(0.08, () => {
        const keyMap = {
          splash: { k: 'shoot_splash', vol: 0.54, rate: 0.92 },
          spark:  { k: 'shoot_spark',  vol: 0.44, rate: 1.06 },
          bloom:  { k: 'shoot_bloom',  vol: 0.46, rate: 1.02 },
          dash:   { k: 'shoot_dash',   vol: 0.44, rate: 1.12 },
          popo:   { k: 'shoot_popo',   vol: 0.52, rate: 0.96 },
          volt:   { k: 'shoot_popo',   vol: 0.40, rate: 1.24 },
          nabi:   { k: 'shoot_dash',   vol: 0.46, rate: 0.82 },
          snow:   { k: 'shoot_popo',   vol: 0.38, rate: 0.86 },
          luna:   { k: 'shoot_spark',  vol: 0.46, rate: 1.26 }
        };
        const cfg = keyMap[charId] || { k: 'shoot_spark', vol: 0.44, rate: 1.04 };
        playSample(cfg.k, {
          vol: cfg.vol,
          rate: cfg.rate,
          fallback: () => {
            if (charId === 'splash') {
              punchBody(210, 62, 0.12, 0.24);
              filteredNoise(0.11, 0.15, 'bandpass', 1100, 420, 1.2);
            } else if (charId === 'spark') {
              punchBody(240, 82, 0.085, 0.18);
              warmMarimba(880, 0.11, 0.08);
            } else if (charId === 'bloom') {
              warmMarimba(659, 0.14, 0.09);
              filteredNoise(0.08, 0.07, 'bandpass', 1800, 1100, 1.5);
            } else if (charId === 'dash') {
              filteredNoise(0.11, 0.16, 'bandpass', 2200, 750, 1.1);
            } else if (charId === 'popo') {
              punchBody(165, 310, 0.08, 0.2);
            } else {
              punchBody(220, 75, 0.085, 0.18);
            }
          }
        });
        // 자연스러운 물리 발사 바디감 (스플래시·스파크·포포는 묵직한 반동음, 대시는 바람 소리)
        if (charId === 'splash') punchBody(155, 52, 0.095, 0.18);
        else if (charId === 'spark') punchBody(195, 70, 0.07, 0.13);
        else if (charId === 'dash') filteredNoise(0.085, 0.09, 'bandpass', 2200, 850, 1.2);
        else if (charId === 'popo') punchBody(150, 260, 0.065, 0.12);
        else if (charId === 'nabi') filteredNoise(0.16, 0.15, 'bandpass', 700, 2400, 1.3); // 낚싯대가 휙
        else if (charId === 'snow') { // 눈집게가 '탁' 벌어지며 눈덩이가 휙
          bell(420, 300, 0.05, 0.1, 0, null, 2600);
          filteredNoise(0.13, 0.12, 'bandpass', 1300, 2900, 1.1, 0.01);
        } else if (charId === 'luna') { // 별빛이 '핑' 하고 멀리 날아간다
          punchBody(260, 95, 0.07, 0.14);
          bell(1320, 1760, 0.16, 0.08, 0, null, 5600);
        } else if (charId === 'volt') {
          // 톱니바퀴가 튀어 나가는 '통, 팅'
          punchBody(185, 66, 0.08, 0.15);
          bell(1760, 1320, 0.07, 0.055, 0.012, null, 5200);
        }
      });
      return true;
    },

    // ===== 무기별 명중 타격음 (Kenney Impact Sounds + 콤보 피치 업 + 65ms 쿨다운 · 최대 4동시 · ±8% 변조) =====
    playHit(combo = 0, weapon = '') {
      if (!acquireSfxSlot('hit')) return false;
      withPitchJitter(0.08, () => {
        const comboRate = Math.pow(1.04, Math.min(8, combo));
        const sampleKey = weapon === 'splash' ? 'hit_heavy'
          : (weapon === 'dash' ? 'hit_sharp'
            : (weapon === 'bloom' ? 'hit_soft' : 'hit_medium'));
        playSample(sampleKey, {
          vol: weapon === 'splash' ? 0.58 : (weapon === 'dash' ? 0.86 : 0.50), // 대시는 베는 소리에 묻히지 않게 크게
          rate: comboRate * (weapon === 'spark' ? 1.10 : 0.96),
          fallback: () => {
            const pitch = Math.pow(1.045, Math.min(8, combo));
            punchBody(2100 * pitch, 340, 0.02, 0.24, 0, 'triangle');
            if (weapon === 'splash') {
              punchBody(160 * pitch, 40, 0.11, 0.32);
              filteredNoise(0.09, 0.22, 'bandpass', 1250 * pitch, 420, 1.3);
            } else if (weapon === 'spark') {
              punchBody(205 * pitch, 50, 0.085, 0.28);
              filteredNoise(0.06, 0.2, 'highpass', 2200 * pitch, 1000, 1.5);
              bell(1120 * pitch, 780, 0.05, 0.09, 0, null, 4200);
            } else if (weapon === 'bloom') {
              punchBody(195 * pitch, 64, 0.09, 0.25);
              bell(720 * pitch, 940 * pitch, 0.07, 0.1, 0, null, 3400);
            } else if (weapon === 'dash') {
              punchBody(180 * pitch, 48, 0.075, 0.27);
              filteredNoise(0.075, 0.24, 'highpass', 2900 * pitch, 1200, 1.2);
            } else if (weapon === 'popo') {
              punchBody(155 * pitch, 260 * pitch, 0.065, 0.24);
              punchBody(215 * pitch, 46, 0.085, 0.27, 0.02);
              filteredNoise(0.08, 0.18, 'bandpass', 1100, 380, 1.4);
            } else {
              punchBody(190 * pitch, 46, 0.09, 0.30);
              filteredNoise(0.07, 0.2, 'bandpass', 1700 * pitch, 680, 1.5);
            }
          }
        });
        // 묵직한 타격 바디감: 모든 명중에 깊은 저음 펀치("퍽!") 레이어 보강 (마스터 컴프레서 경유)
        if (weapon === 'nabi') punchBody(520, 180, 0.05, 0.16); // 빨판이 '뽁'
        if (weapon === 'snow') { filteredNoise(0.12, 0.26, 'bandpass', 3600, 1300, 0.8); punchBody(300, 90, 0.06, 0.16); } // 눈덩이가 '퍽, 사각'
        if (weapon === 'luna') bell(1568, 1180, 0.1, 0.07, 0, null, 5600); // 맑은 '팅'
        if (weapon === 'volt') bell(1480, 1100, 0.09, 0.07, 0, null, 5200); // 쇠가 부딪히는 '챙'
        const thumpFreq = weapon === 'splash' ? 115 : (weapon === 'dash' ? 145 : 130);
        punchBody(thumpFreq, 38, 0.095, weapon === 'splash' ? 0.25 : (weapon === 'dash' ? 0.30 : 0.20));
      });
      return true;
    },

    // 내 캐릭터 피격 둔탁한 경고음
    playPlayerHurt() {
      if (!acquireSfxSlot('hurt')) return false;
      withPitchJitter(0.08, () => {
        playSample('player_hurt', {
          vol: 0.52,
          rate: 0.94,
          fallback: () => {
            punchBody(140, 48, 0.12, 0.22);
            filteredNoise(0.08, 0.14, 'lowpass', 720, 240, 1.0);
          }
        });
      });
      return true;
    },

    playKillChime(streak = 1) {
      const rate = Math.pow(1.06, Math.min(6, Math.max(0, streak - 1)));
      playSample('pickup_star', {
        vol: 0.44,
        rate,
        jitter: false,
        fallback: () => {
          const base = 523 * Math.pow(1.1, Math.min(6, Math.max(0, streak - 1)));
          punchBody(220, 65, 0.11, 0.2);
          bell(base, base * 1.25, 0.12, 0.14, 0.02);
          bell(base * 1.25, base * 1.5, 0.18, 0.15, 0.09);
        }
      });
    },

    playWallImpact() {
      if (!acquireSfxSlot('wall')) return false;
      withPitchJitter(0.08, () => {
        playSample('wall_impact', {
          vol: 0.34,
          rate: 1.15,
          fallback: () => {
            punchBody(165, 62, 0.05, 0.14);
            filteredNoise(0.045, 0.11, 'highpass', 1700, 1100, 1.0);
          }
        });
      });
      return true;
    },

    playCrateBreak() {
      if (!acquireSfxSlot('crate')) return false;
      withPitchJitter(0.08, () => {
        playSample('crate_break', {
          vol: 0.54,
          rate: 1.0,
          fallback: () => {
            punchBody(155, 44, 0.13, 0.26);
            filteredNoise(0.15, 0.2, 'bandpass', 1100, 320, 0.9);
            filteredNoise(0.09, 0.14, 'highpass', 2200, 1200, 1.0, 0.03);
          }
        });
      });
      return true;
    },

    playBushRustle() {
      if (!acquireSfxSlot('bush')) return false;
      withPitchJitter(0.08, () => {
        playSample('bush_rustle', {
          vol: 0.24,
          rate: 1.25,
          fallback: () => {
            filteredNoise(0.09, 0.06, 'bandpass', 2600, 1600, 1.2);
          }
        });
      });
      return true;
    },

    playRegenPulse() {
      playSample('pickup_heal', {
        vol: 0.22,
        rate: 1.2,
        jitter: false,
        fallback: () => bell(620, 880, 0.14, 0.08)
      });
    },

    playHeal() {
      const t = nowMs();
      if (t - lastHealSfxAt < HEAL_SFX_COOLDOWN_MS) return false;
      lastHealSfxAt = t;
      withPitchJitter(0.05, () => {
        playSample('pickup_heal', {
          vol: 0.20,
          rate: 0.98,
          fallback: () => {
            bell(523, 659, 0.12, 0.055, 0, null, 2400);
            bell(659, 784, 0.14, 0.05, 0.06, null, 2400);
          }
        });
      });
      return true;
    },

    playPickup(kind = 'heal_berry') {
      const isStar = kind === 'super_star';
      playSample(isStar ? 'pickup_star' : 'pickup_heal', {
        vol: 0.46,
        jitter: false,
        fallback: () => {
          if (isStar) {
            [659, 880, 1046, 1318].forEach((n, i) => bell(n, n * 1.06, 0.13, 0.14, i * 0.055, null, 3400));
            punchBody(260, 480, 0.1, 0.14);
          } else {
            bell(523, 659, 0.1, 0.13, 0);
            bell(659, 880, 0.14, 0.13, 0.06);
            bell(880, 1046, 0.18, 0.12, 0.12);
          }
        }
      });
    },

    playGem() {
      playSample('pickup_star', {
        vol: 0.38,
        rate: 1.18,
        jitter: false,
        fallback: () => {
          bell(880, 1174, 0.1, 0.12, 0);
          bell(1174, 1568, 0.16, 0.12, 0.06);
        }
      });
    },

    playSuperReady() {
      playSample('super_ready', {
        vol: 0.48,
        jitter: false,
        fallback: () => {
          bell(523, 659, 0.1, 0.12, 0);
          bell(659, 784, 0.1, 0.12, 0.07);
          bell(784, 1046, 0.2, 0.15, 0.14);
        }
      });
    },

    // 볼트의 로봇 '너트'가 쏘는 작은 '삑' (공격 소리에 묻힐 만큼 작게)
    playRobotShot() {
      if (!acquireSfxSlot('robot')) return false;
      withPitchJitter(0.06, () => {
        punchBody(760, 240, 0.055, 0.06, 0, 'triangle');
        filteredNoise(0.03, 0.035, 'highpass', 3200, 1800, 1.2);
      });
      return true;
    },

    // 로봇이 부서지거나(broken) 시간이 다 되어 돌아갈 때
    playRobotEnd(broken = false) {
      if (broken) {
        punchBody(210, 44, 0.2, 0.3);
        filteredNoise(0.2, 0.18, 'bandpass', 2600, 500, 1.1);
        bell(880, 330, 0.28, 0.09, 0.03, null, 3600);
      } else {
        bell(880, 880, 0.09, 0.06, 0, null, 3000);
        bell(587, 587, 0.14, 0.06, 0.09, null, 3000);
      }
    },

    // 너트가 터지기 전에 세는 소리. 1에 가까울수록 높아진다
    playRobotTick(left = 3) {
      const f = left <= 1 ? 1568 : left === 2 ? 1175 : 880;
      bell(f, f, 0.1, 0.12, 0, null, 4200);
    },

    // 6종 캐릭터별 웅장한 필살기 효과음! (블룸: 부드러운 꽃잎 바람 + 맑은 오르골 하프로 편안하게!)
    playSuperCast(charId = 'spark') {
      if (charId === 'bloom') {
        withPitchJitter(0.04, () => {
          filteredNoise(0.24, 0.055, 'bandpass', 1500, 900, 1.4, 0);
          [523, 659, 784].forEach((n, i) => {
            bell(n, n * 1.01, 0.22, 0.065, i * 0.055, null, 2400);
          });
        });
        return;
      }
      if (charId === 'nabi') {
        // 낚싯대를 뒤로 젖히며 릴이 '드르륵'
        for (let i = 0; i < 6; i++) bell(1250 + i * 70, 1100 + i * 70, 0.03, 0.09, i * 0.045, null, 5200);
        punchBody(150, 300, 0.26, 0.2);
        return;
      }
      if (charId === 'luna') {
        // 달빛이 모이며 소리가 점점 올라간다
        punchBody(120, 420, 0.42, 0.2);
        filteredNoise(0.42, 0.12, 'bandpass', 600, 3200, 2);
        [784, 988, 1175, 1568].forEach((n, i) => bell(n, n * 1.03, 0.14, 0.075, i * 0.095, null, 5600));
        return;
      }
      if (charId === 'snow') {
        // 찬바람이 휘이잉 돌고 종소리가 반짝
        filteredNoise(0.5, 0.2, 'bandpass', 700, 2600, 2.2);
        [1046, 1318, 1568, 2093].forEach((n, i) => bell(n, n, 0.2, 0.075, 0.05 + i * 0.06, null, 5600));
        punchBody(130, 300, 0.24, 0.2);
        return;
      }
      if (charId === 'volt') {
        // 로봇을 휙 던지고 전원이 켜지는 '삐빅'
        withPitchJitter(0.03, () => {
          punchBody(190, 520, 0.2, 0.28);
          filteredNoise(0.24, 0.16, 'bandpass', 900, 2600, 1.3, 0.02);
          bell(660, 660, 0.09, 0.12, 0.1, null, 4200);
          bell(990, 990, 0.09, 0.12, 0.2, null, 4200);
          bell(1320, 1320, 0.18, 0.13, 0.3, null, 4200);
        });
        return;
      }
      if (charId === 'spark') {
        // 레이저가 이어지는 동안 깔리는 '지이잉'
        punchBody(118, 92, 1.45, 0.1, 0.05);
        filteredNoise(1.45, 0.07, 'bandpass', 1300, 2700, 2.4, 0.05);
      }
      withPitchJitter(0.05, () => {
        const key = ['splash', 'spark', 'dash', 'popo'].includes(charId)
          ? `super_${charId}`
          : 'super_spark';
        playSample(key, {
          vol: 0.56,
          rate: charId === 'splash' ? 1.15 : 1.0,
          fallback: () => {
            if (charId === 'splash') {
              punchBody(150, 560, 0.24, 0.28, 0);
              filteredNoise(0.28, 0.22, 'bandpass', 700, 2200, 1.3, 0.02);
              bell(523, 784, 0.16, 0.12, 0.08);
            } else if (charId === 'spark') {
              bell(440, 1320, 0.14, 0.16, 0, null, 4200);
              punchBody(145, 30, 0.42, 0.38, 0.06);
              punchBody(360, 75, 0.28, 0.26, 0.08);
              filteredNoise(0.38, 0.28, 'bandpass', 2600, 420, 1.1, 0.06);
              bell(1046, 1568, 0.26, 0.14, 0.12, null, 4200);
            } else if (charId === 'bloom') {
              [523, 659, 784, 1046, 1318, 1568].forEach((n, i) => {
                bell(n, n * 1.04, 0.26, 0.14, i * 0.048, null, 4200);
              });
              filteredNoise(0.32, 0.12, 'highpass', 2800, 1600, 1.2, 0.04);
            } else if (charId === 'dash') {
              punchBody(260, 45, 0.22, 0.32, 0);
              filteredNoise(0.11, 0.26, 'highpass', 3200, 1200, 1.3, 0);
              filteredNoise(0.11, 0.24, 'bandpass', 3600, 1100, 1.4, 0.08);
              filteredNoise(0.14, 0.26, 'highpass', 4000, 1400, 1.2, 0.16);
              bell(987, 1480, 0.16, 0.12, 0.14, null, 4200);
            } else if (charId === 'popo') {
              for (let i = 0; i < 4; i++) {
                punchBody(170 + i * 45, 420 + i * 60, 0.08, 0.2, i * 0.055);
                filteredNoise(0.07, 0.14, 'bandpass', 1800 + i * 250, 700, 1.4, i * 0.055);
              }
              bell(784, 1174, 0.2, 0.13, 0.18);
            } else {
              punchBody(190, 520, 0.16, 0.26);
              punchBody(420, 62, 0.24, 0.3, 0.08);
              filteredNoise(0.24, 0.22, 'bandpass', 2400, 520, 1.1, 0.05);
            }
          }
        });
      });
    },

    // 궁극기가 적에게 꽂히는 순간의 묵직한 한 방 (연달아 맞아도 겹쳐 울리지 않게 0.12초에 한 번만)
    playSuperHit() {
      const now = Date.now();
      if (now - lastSuperHitMs < 120) return;
      lastSuperHitMs = now;
      playSample('ult_boom', { vol: 0.5, rate: 1.22, jitter: false });
      punchBody(170, 34, 0.3, 0.42, 0);
      filteredNoise(0.14, 0.2, 'bandpass', 2600, 500, 1.0, 0);
    },

    playSuperImpact(charId = 'splash') {
      if (charId === 'bloom') {
        // 생명의 별빛 꽃밭 착지: 포근한 Cmaj9 하프 아르페지오 + 잔잔한 꽃잎 산들바람 (시끄러운 금속/레이저음 완전 제거!)
        withPitchJitter(0.03, () => {
          warmChord([261.6, 329.6, 392.0, 493.9], 0.58, 0.055, 0.0, null, 1450, false, 'triangle');
          [523.3, 659.3, 784.0, 987.8, 1174.7].forEach((n, i) => {
            bell(n, n, 0.34, 0.068 - i * 0.006, i * 0.055, null, 2600);
          });
          filteredNoise(0.28, 0.04, 'bandpass', 1800, 1100, 1.8, 0.04);
        });
        return;
      }
      if (charId === 'geyser') {
        // 물기둥이 쏴아 하고 쏟아진다
        playSample('super_splash', { vol: 0.5, rate: 1.18, jitter: false });
        filteredNoise(0.55, 0.24, 'bandpass', 900, 3200, 0.8);
        punchBody(110, 34, 0.26, 0.3);
        return;
      }
      if (charId === 'garden') {
        // 꽃이 활짝: 위로 올라가는 맑은 종소리
        [523, 659, 784, 1046, 1318].forEach((n, i) => bell(n, n, 0.36, 0.085, i * 0.06, null, 3000));
        warmChord([261.6, 329.6, 392], 0.6, 0.06, 0.05, null, 1500, false, 'triangle');
        return;
      }
      if (charId === 'king' || charId === 'nut') {
        // 왕풍선: 묵직한 철퍽 / 너트: 쿵 하고 쇳조각이 튄다
        const nut = charId === 'nut';
        playSample('hit_heavy', { vol: 0.62, rate: nut ? 0.7 : 0.78, jitter: false });
        punchBody(nut ? 170 : 130, 28, 0.42, 0.42);
        filteredNoise(nut ? 0.45 : 0.36, 0.26, 'lowpass', nut ? 2400 : 1300, 180, 0.9);
        if (nut) { bell(1320, 700, 0.3, 0.08, 0.06, null, 4200); bell(1760, 980, 0.24, 0.06, 0.13, null, 4200); }
        else { bell(523, 1046, 0.2, 0.1, 0.05); bell(784, 1568, 0.24, 0.09, 0.12); }
        return;
      }
      if (charId === 'nabithrow') {
        // 줄이 휘리릭 풀려 나간다
        filteredNoise(0.34, 0.2, 'bandpass', 900, 3400, 1.6);
        punchBody(240, 560, 0.12, 0.2);
        return;
      }
      if (charId === 'nabi') {
        // 빨판이 '뽁' 붙고 줄을 감아 당긴다
        punchBody(760, 170, 0.09, 0.42);
        punchBody(150, 48, 0.16, 0.3, 0.02);
        filteredNoise(0.26, 0.13, 'bandpass', 2600, 900, 1.5, 0.05);
        for (let i = 0; i < 5; i++) bell(1500 - i * 60, 1400 - i * 60, 0.03, 0.07, 0.06 + i * 0.045, null, 5200);
        return;
      }
      if (charId === 'luna') {
        // 유성이 '쿵' 나가고 별가루가 흩어진다
        playSample('hit_heavy', { vol: 0.56, rate: 0.86, jitter: false });
        punchBody(210, 34, 0.34, 0.42);
        filteredNoise(0.5, 0.2, 'bandpass', 3400, 500, 1.1);
        [2093, 1760, 1568, 1319].forEach((n, i) => bell(n, n * 0.97, 0.2, 0.055, 0.06 + i * 0.06, null, 5600));
        return;
      }
      if (charId === 'snow') {
        // 눈 벽돌이 '사각사각 쿵' 쌓인다
        for (let i = 0; i < 4; i++) filteredNoise(0.06, 0.2, 'bandpass', 2400 + i * 260, 1100, 1, i * 0.045);
        punchBody(150, 42, 0.22, 0.36, 0.17);
        bell(1568, 1568, 0.3, 0.07, 0.2, null, 5600);
        return;
      }
      if (charId === 'volt') {
        // 쿵 내려앉고 '삐빅' 대답한다
        playSample('hit_heavy', { vol: 0.5, rate: 0.82, jitter: false });
        punchBody(120, 34, 0.2, 0.3);
        bell(1046, 1046, 0.07, 0.09, 0.12, null, 4200);
        bell(1568, 1568, 0.12, 0.09, 0.2, null, 4200);
        return;
      }
      withPitchJitter(0.06, () => {
        const key = charId === 'splash' ? 'super_splash' : 'hit_heavy';
        playSample(key, {
          vol: charId === 'splash' ? 0.62 : 0.48,
          rate: charId === 'splash' ? 0.88 : 1.05,
          fallback: () => {
            if (charId === 'splash') {
              punchBody(130, 28, 0.38, 0.38, 0);
              filteredNoise(0.42, 0.3, 'bandpass', 1700, 320, 0.9, 0);
              filteredNoise(0.24, 0.22, 'highpass', 2400, 1000, 1.2, 0.04);
            } else if (charId === 'bloom') {
              [659, 880, 1046, 1318].forEach((n, i) => bell(n, n * 1.05, 0.28, 0.13, i * 0.05, null, 4200));
            } else {
              punchBody(220, 58, 0.14, 0.24, 0);
              filteredNoise(0.14, 0.18, 'bandpass', 2000, 650, 1.2, 0);
            }
          }
        });
      });
    },

    // 이글루가 대신 맞는 소리
    playIglooHit() {
      if (!acquireSfxSlot('hit')) return;
      filteredNoise(0.07, 0.17, 'bandpass', 3000, 1500, 1.2);
      punchBody(240, 120, 0.05, 0.14);
    },

    // broken: 많이 맞아 와르르 무너졌는지 (아니면 녹아 사라진다)
    playIglooEnd(broken) {
      if (!broken) { bell(1568, 1046, 0.3, 0.06, 0, null, 5000); filteredNoise(0.3, 0.07, 'bandpass', 2600, 900, 1.4); return; }
      punchBody(190, 40, 0.24, 0.36);
      for (let i = 0; i < 6; i++) filteredNoise(0.08, 0.24 - i * 0.03, 'bandpass', 3400 - i * 330, 900, 0.9, i * 0.05);
      [1318, 988, 740].forEach((n, i) => bell(n, n * 0.8, 0.12, 0.07, 0.03 + i * 0.06, null, 5000));
    },

    playKnockout() {
      playSample('knockout', {
        vol: 0.48,
        jitter: false,
        fallback: () => {
          punchBody(220, 48, 0.22, 0.28);
          filteredNoise(0.18, 0.16, 'lowpass', 900, 220, 1.0);
        }
      });
    },

    playRescue() {
      playSample('rescue', {
        vol: 0.52,
        jitter: false,
        fallback: () => {
          punchBody(240, 480, 0.09, 0.16);
          bell(659, 987, 0.13, 0.13, 0.05);
          bell(987, 1318, 0.2, 0.14, 0.13);
        }
      });
    },

    playCountdown(urgent = false) {
      playSample(urgent ? 'countdown_urgent' : 'countdown', {
        vol: urgent ? 0.5 : 0.38,
        jitter: false,
        fallback: () => punchBody(urgent ? 640 : 480, urgent ? 580 : 440, 0.09, 0.14)
      });
    },

    playBossIntro() {
      playSample('boss_intro', {
        vol: 0.56,
        jitter: false,
        fallback: () => {
          punchBody(135, 42, 0.32, 0.28, 0);
          filteredNoise(0.28, 0.14, 'lowpass', 800, 220, 1.0, 0.05);
          bell(392, 523, 0.25, 0.12, 0.16);
        }
      });
    },

    // ===== 보스 6종 속성별 전용 스킬 효과음 (Kenney Sci-Fi & Impact CC0) =====
    playBossSkill(style = 'slime', kind = 'slam') {
      if (kind === 'minion') {
        playSample('boss_slime', {
          vol: 0.42,
          rate: 1.32,
          fallback: () => {
            punchBody(210, 460, 0.11, 0.18, 0);
            bell(523, 784, 0.12, 0.11, 0.05);
          }
        });
        return;
      }
      if (kind === 'phase') {
        playSample('boss_phase', {
          vol: 0.62,
          jitter: false,
          fallback: () => {
            punchBody(120, 34, 0.42, 0.34, 0);
            punchBody(180, 95, 0.34, 0.24, 0.06, 'triangle');
            filteredNoise(0.45, 0.24, 'bandpass', 950, 260, 1.2, 0.04);
            bell(311, 233, 0.35, 0.14, 0.18);
          }
        });
        return;
      }
      // 천둥 거신은 번개 소리와 용암 소리를 낮고 묵직하게 바꿔 쓴다
      const deep = style === 'giant' ? 0.76 : 1;
      if (style === 'giant') {
        if (kind === 'slam') punchBody(88, 22, 0.42, 0.3, 0);
        style = kind === 'slam' ? 'lava' : 'storm';
      }
      const styleKey = ['slime', 'storm', 'lava', 'frost', 'dragon'].includes(style) ? `boss_${style}` : 'boss_slime';
      if (kind === 'barrage') {
        if (!acquireSfxSlot('barrage')) return;
        withPitchJitter(0.08, () => {
          playSample(styleKey, {
            vol: 0.34,
            rate: 1.26 * deep,
            fallback: () => {
              if (style === 'storm') {
                filteredNoise(0.08, 0.14, 'highpass', 2600, 1100, 1.5);
                punchBody(240, 90, 0.07, 0.14);
              } else if (style === 'frost') {
                bell(1560, 1980, 0.09, 0.1, 0, null, 3800);
                filteredNoise(0.09, 0.1, 'bandpass', 2400, 1200, 1.8);
              } else if (style === 'lava') {
                punchBody(150, 52, 0.11, 0.19);
                filteredNoise(0.11, 0.14, 'lowpass', 900, 320, 1.1);
              } else if (style === 'dragon') {
                bell(740, 440, 0.12, 0.12, 0, null, 3200);
                punchBody(220, 75, 0.1, 0.16);
              } else {
                punchBody(170, 310, 0.07, 0.15);
                punchBody(290, 95, 0.07, 0.13, 0.05);
              }
            }
          });
        });
        return;
      }

      withPitchJitter(0.06, () => {
        playSample(styleKey, {
          vol: kind === 'charge' ? 0.48 : 0.56,
          rate: (kind === 'charge' ? 1.12 : 1.0) * deep,
          fallback: () => {
            if (style === 'storm') {
              filteredNoise(0.07, 0.26, 'highpass', 3200, 1400, 1.2, 0);
              punchBody(115, 28, 0.42, 0.34, 0.02);
              filteredNoise(0.55, 0.28, 'lowpass', 540, 110, 0.85, 0.06);
            } else if (style === 'frost') {
              [1760, 2349, 2793, 2093].forEach((f, i) => bell(f, f * 0.92, 0.16, 0.11, i * 0.032, null, 4500));
              filteredNoise(0.24, 0.22, 'highpass', 2900, 1300, 1.4, 0);
              punchBody(155, 48, 0.22, 0.24, 0);
            } else if (style === 'lava') {
              punchBody(92, 24, 0.44, 0.38, 0);
              filteredNoise(0.45, 0.3, 'lowpass', 1050, 160, 0.9, 0);
            } else if (style === 'dragon') {
              punchBody(130, 32, 0.38, 0.34, 0);
              bell(1240, 320, 0.34, 0.16, 0, null, 4200);
              filteredNoise(0.36, 0.24, 'bandpass', 2400, 480, 1.5, 0);
            } else {
              punchBody(165, 48, 0.2, 0.3, 0);
              filteredNoise(0.22, 0.22, 'bandpass', 950, 320, 1.5, 0);
            }
          }
        });
      });
    },

    // 보스 격파 1막: 퍼, 퍼, 퍼펑. 뒤로 갈수록 커지고 음이 한 칸씩 올라간다 (step 0~8)
    playBossDefeatBoom(step = 0) {
      const k = Math.min(8, step) / 8;
      playSample('boss_lava', { vol: 0.34 + 0.2 * k, rate: 1.05 + 0.4 * k, jitter: false });
      punchBody(170 + 50 * k, 32, 0.3, 0.3 + 0.12 * k);
      punchBody(1100, 240, 0.03, 0.14, 0, 'triangle');
      filteredNoise(0.34, 0.2 + 0.08 * k, 'lowpass', 3200, 260, 0.8);
      filteredNoise(0.16, 0.1, 'highpass', 4200, 2400, 0.9, 0.05); // 타닥 튀는 조각
      const n = [262, 330, 392, 523, 659, 784, 1046, 1318, 1568][Math.min(8, step)];
      bell(n, n, 0.4, 0.09, 0.01, null, 4200);
      bell(n * 2, n * 2, 0.24, 0.035, 0.02, null, 5200);
    },

    // 1막 끝: 숨을 들이쉬듯 빛이 모이는 소리. sec 뒤에 크게 터진다
    playBossDefeatGather(sec = 0.42) {
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t0 = c.currentTime;
      const g = c.createGain(), f = c.createBiquadFilter(), src = c.createBufferSource(), osc = c.createOscillator(), og = c.createGain();
      src.buffer = noiseBuf; src.loop = true;
      f.type = 'bandpass'; f.Q.value = 1.6;
      f.frequency.setValueAtTime(420, t0); f.frequency.exponentialRampToValueAtTime(6200, t0 + sec);
      g.gain.setValueAtTime(0.01, t0); g.gain.exponentialRampToValueAtTime(0.34, t0 + sec * 0.94); g.gain.linearRampToValueAtTime(0, t0 + sec);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(196, t0); osc.frequency.exponentialRampToValueAtTime(1568, t0 + sec);
      og.gain.setValueAtTime(0.01, t0); og.gain.exponentialRampToValueAtTime(0.13, t0 + sec * 0.94); og.gain.linearRampToValueAtTime(0, t0 + sec);
      src.connect(f); f.connect(g); g.connect(getBus(false, c));
      osc.connect(og); og.connect(getBus(false, c));
      src.start(t0); src.stop(t0 + sec + 0.02); osc.start(t0); osc.stop(t0 + sec + 0.02);
    },

    // 2막: 대폭발 → 짧은 승리 팡파르 → 불꽃놀이가 피는 때마다 '팡, 타다닥'
    playBossDefeatFinale() {
      playSample('boss_lava', { vol: 0.7, rate: 0.72, jitter: false });
      playSample('ult_boom', { vol: 0.5, rate: 0.9, jitter: false });
      punchBody(120, 21, 1.1, 0.5);
      punchBody(1500, 200, 0.05, 0.22, 0, 'triangle');
      filteredNoise(1.3, 0.34, 'lowpass', 3000, 90, 0.7);
      filteredNoise(0.5, 0.2, 'highpass', 3200, 1200, 0.9, 0.03);
      playFanfare('ko');
      window.Starlight.BossFinale.FIREWORKS.forEach((at, i) => {
        punchBody(210 - i * 12, 48, 0.16, 0.2, at);
        filteredNoise(0.2, 0.13, 'bandpass', 1500, 500, 0.8, at);
        for (let j = 0; j < 7; j++) filteredNoise(0.03, 0.075 - j * 0.006, 'highpass', 5200, 4200, 1, at + 0.16 + j * 0.05 + Math.random() * 0.03);
      });
    },

    playBossWarning(style = 'slime') {
      playSample('boss_warn', {
        vol: 0.44,
        rate: style === 'giant' ? 0.78 : style === 'dragon' ? 0.92 : (style === 'storm' ? 1.12 : 1.0),
        jitter: false,
        fallback: () => {
          if (style === 'storm') {
            filteredNoise(0.13, 0.14, 'highpass', 2500, 1300, 1.8);
            punchBody(280, 190, 0.14, 0.16);
          } else if (style === 'frost') {
            bell(1480, 1174, 0.15, 0.1, 0, null, 3800);
            filteredNoise(0.14, 0.11, 'bandpass', 2100, 1000, 1.5);
          } else if (style === 'lava') {
            punchBody(140, 72, 0.18, 0.2);
            filteredNoise(0.15, 0.13, 'lowpass', 720, 260, 1.1);
          } else if (style === 'dragon') {
            bell(880, 587, 0.18, 0.12, 0, null, 3400);
            punchBody(200, 110, 0.16, 0.18);
          } else {
            punchBody(260, 175, 0.16, 0.16);
            filteredNoise(0.12, 0.09, 'bandpass', 900, 500, 1.5);
          }
        }
      });
    },

    playBossSlam(style = 'slime') {
      this.playBossSkill(style, 'slam');
    },

    playShieldUp() {
      playSample('shield_up', {
        vol: 0.5,
        jitter: false,
        fallback: () => {
          bell(330, 587, 0.2, 0.12, 0);
          bell(440, 784, 0.24, 0.12, 0.09);
        }
      });
    },

    playShieldBreak() {
      const used = playSample('boss_frost', { vol: 0.56, rate: 0.95, jitter: false });
      if (used) {
        bell(784, 1174, 0.15, 0.13, 0.05);
        bell(1174, 1568, 0.22, 0.14, 0.12);
        return;
      }
      punchBody(180, 45, 0.2, 0.3);
      filteredNoise(0.22, 0.22, 'highpass', 1600, 700, 1.0);
      bell(784, 1174, 0.15, 0.14, 0.06);
      bell(1174, 1568, 0.24, 0.15, 0.14);
    },

    // 웅장하고 따뜻한 오케스트라 오프닝 팡파르! (팀파니 + 현악·호른 패드 + 마림바 상승 멜로디!)
    playMatchStart() {
      playSample('boss_intro', { vol: 0.44, rate: 1.0, jitter: false });
      punchBody(110, 48, 0.28, 0.28, 0.0);
      punchBody(122, 50, 0.26, 0.24, 0.16);
      punchBody(128, 42, 0.46, 0.34, 0.32);
      warmChord([196, 247, 294, 392], 0.44, 0.15, 0.0, null, 1250, false, 'triangle');
      warmChord([262, 330, 392, 523, 659], 1.25, 0.20, 0.32, null, 1400, false, 'triangle');
      const notes = [392, 523, 659, 784, 1046];
      const times = [0.02, 0.16, 0.30, 0.44, 0.58];
      notes.forEach((n, i) => {
        warmMarimba(n, i === 4 ? 0.85 : 0.28, i === 4 ? 0.15 : 0.12, times[i], null, 2400);
      });
    },

    // 배틀로얄 파워 스타 획득 능력치 업그레이드 반짝임!
    playPowerStar(count = 1) {
      const boost = Math.pow(1.03, Math.min(10, Math.max(0, count - 1)));
      playSample('pickup_star', {
        vol: 0.52,
        rate: boost,
        jitter: false,
        fallback: () => {
          [587, 784, 1046, 1318].forEach((n, i) => warmMarimba(n * boost, 0.22, 0.12, i * 0.055, null, 2400));
        }
      });
      warmMarimba(1046 * boost, 0.28, 0.09, 0.07, null, 2400);
    },

    // 배틀로얄 단발·지속 버프 아이템 획득음 (⚡ 번개 부츠 / 🛡️ 황금 보호막 / 🔥 광폭 물약)
    playBuffPickup(kind = 'speed_boots') {
      if (kind === 'star_blitz') {
        // 대박 아이템: 빠르게 치솟는 다섯 음 + 묵직한 한 방
        playSample('pickup_star', { vol: 0.5, rate: 1.12, jitter: false });
        punchBody(170, 60, 0.22, 0.26, 0);
        [523, 659, 784, 1046, 1318].forEach((n, i) => warmMarimba(n, 0.24, 0.13, i * 0.05, null, 2600));
        warmChord([523, 659, 784], 0.6, 0.12, 0.27, null, 1900, false, 'triangle');
        return;
      }
      playSample('pickup_heal', { vol: 0.44, rate: kind === 'power_fury' ? 0.92 : (kind === 'speed_boots' ? 1.12 : 1.0), jitter: false });
      if (kind === 'speed_boots') {
        filteredNoise(0.22, 0.12, 'bandpass', 1200, 2600, 1.3, 0);
        [523, 659, 880, 1175].forEach((n, i) => warmMarimba(n, 0.18, 0.09, i * 0.045, null, 2200));
      } else if (kind === 'golden_shield') {
        warmChord([262, 330, 392, 523], 0.55, 0.13, 0, null, 1350, false, 'triangle');
        warmMarimba(784, 0.34, 0.10, 0.05, null, 2000);
      } else {
        punchBody(145, 58, 0.18, 0.22, 0);
        [440, 554, 659, 880].forEach((n, i) => warmMarimba(n, 0.20, 0.10, i * 0.05, null, 2200));
      }
    },

    // 피버 별: warn(곧 떨어진다) / drop(떨어졌다) / on(누가 잡았다)
    playFever(step = 'on') {
      if (step === 'warn') {
        [659, 880, 659, 880].forEach((n, i) => warmMarimba(n, 0.22, 0.12, i * 0.14, null, 2200));
      } else if (step === 'drop') {
        punchBody(130, 46, 0.34, 0.3, 0);
        playSample('pickup_star', { vol: 0.5, rate: 0.86, jitter: false });
        warmChord([392, 523, 659], 0.7, 0.14, 0.04, null, 1700, false, 'triangle');
      } else {
        punchBody(180, 58, 0.26, 0.3, 0);
        [523, 659, 784, 1046, 1318, 1568].forEach((n, i) => warmMarimba(n, 0.28, 0.13, i * 0.06, null, 2600));
        warmChord([523, 659, 784, 1046], 0.95, 0.15, 0.36, null, 2000, false, 'triangle');
      }
    },

    // 보스전 역전 찬스. open: 찬스가 열릴 때, win: 정답으로 뒤집었을 때
    playChance(step) {
      if (step === 'open') {
        punchBody(150, 60, 0.24, 0.26, 0);
        [784, 988, 784, 988, 1175].forEach((n, i) => warmMarimba(n, 0.26, 0.15, i * 0.12, null, 2400));
      } else {
        punchBody(200, 46, 0.5, 0.36, 0);
        [523, 659, 784, 1046, 1318].forEach((n, i) => warmMarimba(n, 0.32, 0.15, 0.06 + i * 0.07, null, 2800));
        warmChord([523, 659, 784, 1046], 1.3, 0.18, 0.44, null, 2200, false, 'triangle');
      }
    },

    // 배틀로얄 독구름 수축 시작 저음 오케스트라 경고 호른!
    playGasWarn() {
      playSample('boss_warn', { vol: 0.44, rate: 0.86, jitter: false });
      warmChord([147, 175, 220], 0.85, 0.16, 0.0, null, 980, false, 'triangle');
      warmChord([110, 147, 165], 0.95, 0.15, 0.36, null, 880, false, 'triangle');
      filteredNoise(0.75, 0.08, 'bandpass', 620, 320, 1.4, 0.06);
    },

    // 배틀로얄 TOP 3 결승전 돌입 스팅!
    playTop3Sting() {
      playSample('boss_phase', { vol: 0.50, rate: 1.06, jitter: false });
      punchBody(118, 44, 0.24, 0.26, 0.0);
      punchBody(132, 42, 0.36, 0.30, 0.18);
      warmChord([220, 262, 330, 440], 0.78, 0.16, 0.14, null, 1380, false, 'triangle');
      [440, 587, 659, 880].forEach((n, i) => warmMarimba(n, 0.30, 0.11, i * 0.075, null, 2300));
    },

    playStageClear() {
      if (fanfareOut) return; // 승리 곡이 울리고 있으면 겹치지 않게 한다
      playSample('stage_clear', {
        vol: 0.56,
        jitter: false,
        fallback: () => {
          [523, 659, 784, 1046, 1318].forEach((n, i) => {
            bell(n, n, i === 4 ? 0.45 : 0.16, 0.14, i * 0.085);
          });
        }
      });
      // 황금빛 메이저 화음 패드로 클리어 성취감 보강!
      warmChord([262, 330, 392, 523], 0.95, 0.14, 0.05, null, 2000, false, 'triangle');
      bell(1046, 1046, 0.58, 0.11, 0.36, null, 4400);
    },

    playChargeWarn(style = 'slime') {
      playSample('charge_warn', {
        vol: 0.44,
        rate: style === 'frost' ? 1.08 : (style === 'giant' ? 0.84 : 1.0),
        jitter: false,
        fallback: () => {
          if (style === 'storm') filteredNoise(0.14, 0.16, 'highpass', 2800, 1500, 1.6, 0);
          else if (style === 'frost') bell(1318, 1760, 0.16, 0.1, 0, null, 3800);
          punchBody(190, 320, 0.15, 0.18, 0);
          punchBody(260, 420, 0.18, 0.18, 0.11);
        }
      });
    },

    playUltimateBoom() {
      playSample('ult_boom', {
        vol: 0.68,
        jitter: false,
        fallback: () => {
          punchBody(115, 26, 0.52, 0.4, 0);
          punchBody(85, 24, 0.45, 0.3, 0.07);
          filteredNoise(0.46, 0.3, 'lowpass', 1300, 140, 0.8);
        }
      });
    },

    playBossEnrage() {
      playSample('boss_phase', {
        vol: 0.52,
        rate: 1.15,
        jitter: false,
        fallback: () => {
          punchBody(165, 65, 0.22, 0.26, 0);
          filteredNoise(0.2, 0.16, 'bandpass', 750, 260, 1.1, 0.05);
        }
      });
    },

    playQuizCorrect() {
      playSample('quiz_ok', {
        vol: 0.56,
        jitter: false,
        fallback: () => {
          [523, 659, 784, 1046].forEach((n, i) => bell(n, n, i === 3 ? 0.28 : 0.1, 0.14, i * 0.08));
        }
      });
    },

    playQuizWrong() {
      playSample('quiz_no', {
        vol: 0.52,
        jitter: false,
        fallback: () => {
          punchBody(220, 130, 0.18, 0.18, 0);
          punchBody(170, 95, 0.22, 0.16, 0.14);
        }
      });
    },

    // 웅장하고 따뜻한 최종 승리 어쿠스틱 심포니 팡파르! (팀파니 + 스틸드럼 + 현악/호른 3단 화음 + 마림바·하프 아르페지오!)
    playVictory() { playFanfare('win'); },

    // 못 이겼을 때도 처지지 않게 짧고 밝은 곡으로 마무리한다
    playDefeat() { playFanfare('end'); },

    scheduleFanfare, // 소리 점검용 (OfflineAudioContext로 미리 계산해 볼 수 있다)

    // 탄이 없는데 공격을 눌렀을 때의 '틱'
    playEmpty() {
      playSample('ui_click', { vol: 0.34, rate: 1.9, fallback: () => punchBody(820, 610, 0.03, 0.08) });
      return true;
    },
    playClick() {
      if (!acquireSfxSlot('click')) return false;
      withPitchJitter(0.08, () => {
        playSample('ui_click', {
          vol: 0.4,
          rate: 1.05,
          fallback: () => punchBody(420, 240, 0.04, 0.1)
        });
      });
      return true;
    }
  };
})();
