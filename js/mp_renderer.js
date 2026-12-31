// 별빛 아레나 — 30인 동시접속 60fps 최적화 멀티플레이 Canvas 렌더러
// (OffscreenCanvas 정적 캐싱 · DPR 1.25 상한 · 무블러 · 오브젝트 풀링 · 클라이언트 보간 · 동료 단순화 0.35 · 150ms 보스 대미지 합산)
window.Starlight = window.Starlight || {};

// 게임용 글꼴 (css/font.css에서 불러온다. 없는 화면에서는 기본 글꼴로 나온다)
const GF = "'Starlight Jua', sans-serif";

window.Starlight.MPRenderer = class MPRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }); // 뒤가 비치지 않는 화면이라 합치는 일이 가볍다
    this.quality = 1; // 그림의 또렷함. 느린 기기에서는 js/mp_client.js가 낮춘다
    this.spectateMode = !!options.spectateMode;
    this.myPlayerId = null;
    this.spectateTargetId = null;
    this.mapInfo = null;

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.camera = { x: 896, y: 672 };

    // 정적 바닥·고정 벽 OffscreenCanvas 캐시 (스테이지/테마 변경 시 1회만 생성!)
    this.staticCache = null;
    this.staticCacheKey = '';

    // 클라이언트 보간(Lerp) 상태 맵
    this.interpPlayers = new Map();     // id -> { x, y, z, stepTimer, displayHp, regenTimer, recoilX, recoilY, squash, hitFlash }
    this.interpMinions = new Map();
    this.interpIgloos = new Map();     // id -> { age, flash } 눈꽃의 이글루
    this.interpRobots = new Map();     // id -> { x, y, hitFlash }
    this.interpProjectiles = new Map(); // id -> { x, y }
    this.interpBoss = null;

    // 난전 오브젝트 상한 & 제로-GC 오브젝트 풀
    this.MAX_PARTICLES = 100;
    this.MAX_FLOATERS = 25;
    this.MAX_SHOCKWAVES = 28;
    this.MAX_MUZZLE_FLASHES = 24;
    this.MAX_IMPACT_SPARKS = 48;
    this.MAX_LIGHTNING_FX = 20;
    this.MAX_DEBRIS = 64;
    this.MAX_HIT_MARKERS = 20;
    this.MAX_SUPER_FX = 20;

    this.particles = [];
    this._particlePool = [];
    this.floaters = [];
    this._floaterPool = [];
    this.debris = [];
    this.decals = [];
    this.hitMarkers = [];
    this.shockwaves = [];
    this.muzzleFlashes = [];
    this.myShots = []; // 서버보다 먼저 보여 준 내 총구 불빛의 시각
    this.emptyFlash = 0; // 탄이 없는데 공격을 눌렀을 때 탄 표시가 빨갛게 빛나는 시간
    this.impactSparks = [];
    this.lightningFx = [];
    this.superFx = [];
    this.bushWobble = new Map();

    // 150ms 단위 보스 피격 대미지 합산 버킷 (내 대미지 강조 vs 동료 합산 단순화)
    this._myBossDmg = { sum: 0, timer: 0, x: 0, y: 0, big: false };
    this._allyBossDmg = { sum: 0, timer: 0, x: 0, y: 0 };

    this.stormVignette = 0;
    this.hitVignette = 0;
    this.superFlash = 0;
    this.koWhiteFlash = 0;
    this.koT = null; // 보스를 쓰러뜨린 뒤 흐른 시간
    this.superCallout = null;
    this.bossSay = null; // 보스의 한마디
    this.superTotal = null; // 방금 쓴 내 필살기의 피해·회복 합계
    this.superBest = 0;
    this._castRec = null;
    this.myTeam = 0;        // 팀전에서 내 팀 (1 파랑, 2 빨강)
    this.mateIds = [];      // 2인 쇼다운에서 내 짝 (셋이 한 팀이면 둘)
    this.cameraZoom = 1.0;
    this.kickX = 0;
    this.kickY = 0;
    this.shake = 0;
    this.bossFlinchX = 0;
    this.bossFlinchY = 0;
    this.bossSquashTimer = 0;
    this.bossSquash = 0;
    this.bossHitFlash = 0;
    this.lastMyHp = null;
    this.fallen = [];       // 쓰러지는 캐릭터들
    this.spawnIns = new Map(); // 부활하는 캐릭터 id -> { t, team }
    this.myFallHold = 0;    // 내가 쓰러지는 모습을 다 보여 준 뒤 관전으로 넘어간다
    this.hitstop = 0;       // 궁극기 명중 순간 멈칫
    this.superDim = 0;
    this.superHitFlash = 0;
    this.superHitCd = 0;
    this.startCd = 0;
    this.goTimer = 0;
    this._cdSnap = null;
    this.pred = null;       // 서버 답을 기다리지 않고 바로 움직이는 내 캐릭터 위치
    this.localMx = 0;
    this.localMy = 0;
    this.lastSnapAt = 0;
    this.lastSnapAngDeg = 1;
    this.time = 0;
    this._cachedCrates = [];
    this._cachedBossSpec = null;

    this.resize();
  }

  // 경량 압축 스냅샷(prT/pal 튜플, 생략된 cr/b.spec/빈 배열)을 기존 렌더러·HUD 포맷으로 투명 복원
  hydrateSnap(snap) {
    if (!snap || snap._hydrated) return snap;
    snap._hydrated = true;
    if (snap.cr !== undefined) {
      this._cachedCrates = snap.cr;
    } else {
      snap.cr = this._cachedCrates;
    }
    if (snap.b) {
      if (snap.b.spec) this._cachedBossSpec = snap.b.spec;
      else if (this._cachedBossSpec) snap.b.spec = this._cachedBossSpec;
    }
    if (!snap.pr) {
      if (Array.isArray(snap.prT)) {
        const pal = snap.pal || [];
        const out = new Array(snap.prT.length);
        for (let i = 0; i < snap.prT.length; i++) {
          const t = snap.prT[i];
          out[i] = {
            id: t[0], x: t[1], y: t[2], a: t[3], r: t[4],
            c: pal[t[5]] || '#38bdf8', g: pal[t[6]] || '#bae6fd', sh: pal[t[7]] || 'orb',
            tm: t[8], ow: t[9] || null, pg: t[10]
          };
        }
        snap.pr = out;
      } else {
        snap.pr = [];
      }
    }
    if (!snap.mn) snap.mn = [];
    if (!snap.lb) snap.lb = [];
    if (!snap.zn) snap.zn = [];
    if (!snap.tg) snap.tg = [];
    if (!snap.pk) snap.pk = [];
    if (!snap.ev) snap.ev = [];
    if (!snap.pl) snap.pl = [];
    for (let i = 0; i < snap.pl.length; i++) {
      const p = snap.pl[i];
      if (p.qc === undefined) p.qc = 0;
      if (p.z === undefined) p.z = 0;
      if (p.rp === undefined) p.rp = 0;
      if (p.kl === undefined) p.kl = 0;
      if (p.ps === undefined) p.ps = 0;
      if (p.an === undefined) p.an = 0;
      if (p.qk === undefined) p.qk = 0;
      if (p.cc === undefined) p.cc = 0;
    }
    return snap;
  }

  // 새 경기가 시작되면 필살기 최고 기록과 스냅샷 캐시를 초기화한다
  resetMatch() {
    this.superTotal = null;
    this.superBest = 0;
    this._castRec = null;
    this._cachedCrates = [];
    this._cachedBossSpec = null;
  }

  // 2인 쇼다운에서 내 짝(의 것)인지
  _isMate(id) {
    return this.mateIds.includes(id);
  }

  // 팀전에서 상대 팀인지
  _isFoe(p) {
    return this.myTeam > 0 && p.tm !== this.myTeam;
  }

  setMapInfo(info) {
    this.mapInfo = info;
    this.staticCache = null;
    this.staticCacheKey = '';
    if (info) {
      window.Starlight.ArenaLook.getTiles(this._look()); // 이 지도의 바닥 그림을 미리 불러온다
      this.camera.x = info.worldWidth / 2;
      this.camera.y = info.worldHeight / 2;
    }
  }

  resize() {
    // 4K 전자칠판 GPU 과부하 방지: devicePixelRatio 최대 1.25 제한!
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.25) * this.quality;
    const rect = this.canvas.parentElement
      ? this.canvas.parentElement.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };
    this.width = Math.max(300, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    this.resize();
  }

  // 테두리 있는 글씨. 글씨를 매번 새로 그리는 일이 가장 느린 축에 들어서, 한 번 그린 것을 그림으로 두고 다시 쓴다
  _text(ctx, text, x, y, font, fill, stroke, line, align = 'center') {
    if (!this._texts) {
      this._texts = new Map();
      if (document.fonts) document.fonts.addEventListener('loadingdone', () => this._texts.clear()); // 게임 글꼴이 늦게 오면 다시 그린다
    }
    const key = `${text}|${font}|${fill}|${stroke}|${line}`;
    let t = this._texts.get(key);
    if (!t) {
      if (this._texts.size >= 300) this._texts.clear();
      const S = 1.5;
      const img = document.createElement('canvas');
      let g = img.getContext('2d');
      g.font = font;
      const m = g.measureText(text);
      const pad = line + 2;
      const up = Math.ceil(m.actualBoundingBoxAscent + pad), down = Math.ceil(Math.max(0, m.actualBoundingBoxDescent) + pad);
      img.width = Math.max(1, Math.ceil((m.width + pad * 2) * S));
      img.height = Math.max(1, Math.ceil((up + down) * S));
      g = img.getContext('2d');
      g.scale(S, S);
      g.font = font; g.lineWidth = line || 1; g.strokeStyle = stroke || fill; g.fillStyle = fill;
      if (line) g.strokeText(text, pad, up);
      g.fillText(text, pad, up);
      t = { img, pad, up, w: m.width, dw: img.width / S, dh: img.height / S };
      this._texts.set(key, t);
    }
    ctx.drawImage(t.img, x - (align === 'left' ? 0 : t.w / 2) - t.pad, y - t.up, t.dw, t.dh);
  }

  // ===== 오브젝트 풀 헬퍼 (매 프레임 GC·배열 재할당 제거) =====
  _spawnParticle(x, y, vx, vy, color, radius, life, kind = 'dot') {
    let p;
    if (this.particles.length >= this.MAX_PARTICLES) {
      // 상한(100개) 도달 시 가장 오래된 0번 슬롯 덮어쓰기!
      p = this.particles[0];
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.color = color; p.radius = radius; p.life = life; p.maxLife = life; p.kind = kind;
      return;
    }
    p = this._particlePool.pop() || {};
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.color = color; p.radius = radius; p.life = life; p.maxLife = life; p.kind = kind;
    this.particles.push(p);
  }

  _spawnFloater(x, y, text, color, opts = null) {
    const isBig = !!(opts && opts.isBig);
    const isDmg = !!(opts && opts.isDmg) || (typeof text === 'string' && text.startsWith('-'));
    const size = (opts && opts.size) || (isBig ? 20 : 15);
    const alphaMult = (opts && opts.alphaMult !== undefined) ? opts.alphaMult : 1;
    const life = isBig ? 1.0 : 0.86;
    const vx = isDmg ? (Math.random() - 0.5) * 72 : (Math.random() - 0.5) * 12;
    const vy = isDmg ? (isBig ? -144 : -106) : -36;
    const gravity = isDmg ? 270 : 0;

    let f;
    if (this.floaters.length >= this.MAX_FLOATERS) {
      // 상한(25개) 도달 시 비강조 항목 우선 교체
      let idx = 0;
      for (let i = 0; i < this.floaters.length; i++) {
        if (!this.floaters[i].isBig) { idx = i; break; }
      }
      f = this.floaters[idx];
    } else {
      f = this._floaterPool.pop() || {};
      this.floaters.push(f);
    }
    f.x = x + (Math.random() - 0.5) * 16;
    f.y = y;
    f.vx = vx;
    f.vy = vy;
    f.gravity = gravity;
    f.text = text;
    f.color = color || '#fff';
    f.size = size;
    f.isBig = isBig;
    f.alphaMult = alphaMult;
    f.life = life;
    f.maxLife = life;
    f.healOf = null;
    return f;
  }

  // 회복 숫자는 사람마다 하나만 띄우고, 잇달아 회복하면 그 숫자가 커진다. 내가 회복시킨 친구의 숫자는 작고 흐리게 보인다
  _healFloater(pid, x, y, amount) {
    const mine = pid === this.myPlayerId;
    if (!this._healSeen(pid)) return;
    let f = this.floaters.find((o) => o.healOf === pid && o.life > 0);
    if (!f) {
      if (!mine && this.floaters.length >= this.MAX_FLOATERS) return;
      f = this._spawnFloater(x, y, '', '#4ade80', { size: mine ? 17 : 12, alphaMult: mine ? 1 : this.spectateMode ? 0.8 : 0.5 });
      f.healOf = pid;
      f.heal = 0;
      f.vx = f.vy = 0;
    }
    f.heal += amount;
    f.text = `+${f.heal.toLocaleString()}`;
    f.life = f.maxLife = 1;
  }

  // 덤불에 숨은 상대의 회복 숫자는 보이지 않는다
  _healSeen(pid) {
    const snap = this._cdSnap;
    if (!snap || snap.gm === 'raid' || pid === this.myPlayerId) return true;
    const p = (snap.pl || []).find((o) => o.id === pid);
    return !!p && this._isPlayerVisible(p, this.interpPlayers.get(pid) || p, snap, true);
  }

  // 필살기 효과를 얼마나 진하게 그릴지. 우리 편 것은 흐리게, 캐릭터들보다 아래에 그린다(under)
  _fxSide(pid) {
    if (!pid || pid === this.myPlayerId || this.spectateMode) return { a: 1, under: false };
    const snap = this._cdSnap;
    if (snap && snap.gm === 'br' && !this._isMate(pid)) return { a: 0.5, under: false };
    if (snap && snap.gm === 'team') {
      const p = (snap.pl || []).find((o) => o.id === pid);
      if (p && this._isFoe(p)) return { a: 0.5, under: false };
    }
    return { a: 0.18, under: true };
  }

  _flushBossDamageBuckets(dt) {
    if (this._myBossDmg.sum > 0) {
      this._myBossDmg.timer -= dt;
      if (this._myBossDmg.timer <= 0) {
        const b = this._myBossDmg;
        const prefix = b.big ? '💥 ' : '';
        this._spawnFloater(b.x, b.y - 14, `${prefix}-${b.sum.toLocaleString()}`, b.big ? '#fde047' : '#fef08a', {
          size: b.big ? 23 : 19, isBig: true, isDmg: true, alphaMult: 1
        });
        b.sum = 0; b.big = false; b.timer = 0;
      }
    }
    if (this._allyBossDmg.sum > 0) {
      this._allyBossDmg.timer -= dt;
      if (this._allyBossDmg.timer <= 0) {
        const a = this._allyBossDmg;
        this._spawnFloater(a.x, a.y - 6, `-${a.sum.toLocaleString()}`, '#cbd5e1', {
          size: 13, isBig: false, isDmg: true, alphaMult: 0.85
        });
        a.sum = 0; a.timer = 0;
      }
    }
  }

  getTheme(snap) {
    if (snap && snap.gm === 'team') {
      return {
        id: 'team', outerBg: '#0b1a33',
        floor: ['#35507c', '#2f4870'],
        wallFront: '#334155', wallTop: '#94a3b8', wallTrim: '#f1f5f9',
        bushDark: '#166534', bushMid: '#22c55e', bushLight: '#86efac'
      };
    }
    if (snap && snap.gm === 'br') {
      return {
        id: 'showdown', outerBg: '#1c1917',
        floor: ['#e7c98e', '#dcba7c'],
        wallFront: '#78350f', wallTop: '#b45309', wallTrim: '#fde68a',
        bushDark: '#166534', bushMid: '#22c55e', bushLight: '#86efac'
      };
    }
    const id = snap && snap.b && snap.b.spec ? snap.b.spec.id : 'slime';
    const themes = {
      slime:       { id: 'slime',  outerBg: '#0c2748', floor: ['#1e3a6e', '#1a3363'], wallFront: '#0369a1', wallTop: '#38bdf8', wallTrim: '#bae6fd', bushDark: '#0f766e', bushMid: '#14b8a6', bushLight: '#5eead4' },
      storm_king:  { id: 'storm',  outerBg: '#190b36', floor: ['#2b1457', '#24104b'], wallFront: '#3b0764', wallTop: '#7c3aed', wallTrim: '#ddd6fe', bushDark: '#065f46', bushMid: '#10b981', bushLight: '#6ee7b7' },
      frost_yeti:  { id: 'frost',  outerBg: '#082f49', floor: ['#164e63', '#124356'], wallFront: '#0e7490', wallTop: '#67e8f9', wallTrim: '#ecfeff', bushDark: '#0f766e', bushMid: '#2dd4bf', bushLight: '#99f6e4' },
      lava_golem:  { id: 'lava',   outerBg: '#270a02', floor: ['#3f1708', '#351206'], wallFront: '#431407', wallTop: '#7c2d12', wallTrim: '#fb923c', bushDark: '#365314', bushMid: '#65a30d', bushLight: '#bef264' },
      star_dragon: { id: 'dragon', outerBg: '#0f0724', floor: ['#1e1142', '#170d36'], wallFront: '#311042', wallTop: '#6b21a8', wallTrim: '#facc15', bushDark: '#1e3a8a', bushMid: '#3b82f6', bushLight: '#93c5fd' },
      thunder_giant: { id: 'giant', outerBg: '#141a30', floor: ['#2b3350', '#242b45'], wallFront: '#6b5a36', wallTop: '#c9b183', wallTrim: '#fde68a', bushDark: '#1f3f5c', bushMid: '#3f7396', bushLight: '#9cc7e0' }
    };
    return themes[id] || themes.slime;
  }

  // 스테이지/테마/타일시트 변경 시 바닥 타일 + 고정 벽을 OffscreenCanvas에 1회만 미리 그려 캐싱!
  _ensureStaticLayer(theme, stageNum = 1, trm = 0) {
    if (!this.mapInfo) return null;
    const { worldWidth, worldHeight } = this.mapInfo;
    const tv = window.Starlight.Sprites ? window.Starlight.Sprites.getTileSheetVersion() : 0;
    const key = `${theme.id}:${stageNum}:${trm}:${tv}:${worldWidth}x${worldHeight}:${this.mapInfo.mapName || ''}`;
    if (this.staticCache && this.staticCacheKey === key) return this.staticCache;

    let off = null;
    if (typeof OffscreenCanvas !== 'undefined') {
      off = new OffscreenCanvas(worldWidth, worldHeight);
    } else if (typeof document !== 'undefined' && document.createElement) {
      off = document.createElement('canvas');
      off.width = worldWidth;
      off.height = worldHeight;
    }
    if (!off) return null;
    const octx = off.getContext('2d');
    if (!octx) return null;

    this._drawFloor(octx, theme, stageNum);
    if (theme.id === 'team') this._drawTeamSides(octx);
    window.Starlight.TerrainArt.drawBase(octx, this._terrainOf(stageNum, trm));
    this._drawFixedWalls(octx, theme, stageNum);
    this.staticCache = off;
    this.staticCacheKey = key;
    return off;
  }

  // 팀전 바닥: 왼쪽은 파랑 팀, 오른쪽은 빨강 팀 진영으로 물들이고 가운데 선을 긋는다
  _drawTeamSides(ctx) {
    const { worldWidth: w, worldHeight: h } = this.mapInfo;
    for (const [x0, x1, c] of [[0, w * 0.42, '56, 189, 248'], [w, w * 0.58, '251, 113, 133']]) {
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, `rgba(${c}, ${window.Starlight.ArenaLook.TEAM_SIDE_ALPHA})`);
      g.addColorStop(1, `rgba(${c}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 5;
    ctx.setLineDash([22, 18]);
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    ctx.setLineDash([]);
  }

  // 별 모으기: 가운데 별샘. 고리가 다 차면 별이 하나 나온다
  _drawStarSpring(ctx, snap) {
    const tw = snap.tw;
    if (!tw || tw.k !== 'star') return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.6);
    ctx.save();
    ctx.translate(this.mapInfo.worldWidth / 2, this.mapInfo.worldHeight / 2);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
    ctx.beginPath(); ctx.arc(0, 0, 50 + pulse * 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.arc(0, 5, 36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (tw.mp || 0) / 100)); ctx.stroke();
    ctx.fillStyle = '#fde047';
    this._drawStarShape(ctx, 0, 0, 5, 12 + pulse * 2, 5.5);
    ctx.fill();
    ctx.restore();
  }

  // 거점 점령전의 거점: 왼쪽 반은 파랑 팀, 오른쪽 반은 빨강 팀의 점령도가 아래에서 위로 차오른다
  _drawCaptureZones(ctx, snap) {
    const tw = snap.tw;
    if (!tw || !tw.zn) return;
    const BLUE = '#2f9cf4';
    const RED = '#fb5b74';
    const view = this.zoneView && this.zoneView.length === tw.zn.length ? this.zoneView : (this.zoneView = tw.zn.map((z) => ({ b: z[3], r: z[4], fight: 0 })));
    tw.zn.forEach(([x, y, r, b, red, state], i) => {
      const v = view[i];
      if (b < v.b - 5 || red < v.r - 5) { v.b = b; v.r = red; } // 새 경기
      v.b += (b - v.b) * 0.12;
      v.r += (red - v.r) * 0.12;
      const fight = state === 3;
      v.fight += ((fight ? 1 : 0) - v.fight) * 0.15;
      const own = state === 1 || state === 4 ? BLUE : (state === 2 || state === 5 ? RED : null);
      const beat = 0.5 + 0.5 * Math.sin(this.time * (fight ? 11 : 3.4));
      ctx.save();
      ctx.translate(x, y);
      // 바닥 색: 차지한 팀의 색, 다투는 중에는 두 색이 반반
      if (fight) {
        ctx.fillStyle = `rgba(47, 156, 244, ${0.2 + beat * 0.08})`;
        ctx.beginPath(); ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2); ctx.fill();
        ctx.fillStyle = `rgba(251, 91, 116, ${0.2 + (1 - beat) * 0.08})`;
        ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); ctx.fill();
      } else {
        ctx.fillStyle = own ? own : '#ffffff';
        ctx.globalAlpha = own ? 0.2 + beat * 0.07 : 0.14;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        if (state === 1 || state === 2) {
          // 점령하는 동안 안쪽으로 모이는 빛
          for (let n = 0; n < 2; n++) {
            const t = (this.time * 0.55 + n * 0.5) % 1;
            ctx.globalAlpha = 0.22 * Math.sin(t * Math.PI);
            ctx.lineWidth = 12;
            ctx.strokeStyle = own;
            ctx.beginPath(); ctx.arc(0, 0, r * (1 - t * 0.8), 0, Math.PI * 2); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
      // 테두리와 점령도
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#2a2752'; ctx.lineWidth = 19;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#e9e6ff'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      const gap = 0.05;
      const half = Math.PI - gap * 2;
      ctx.lineWidth = 12;
      if (v.b > 0.5) { ctx.strokeStyle = BLUE; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI / 2 + gap, Math.PI / 2 + gap + half * Math.min(1, v.b / 100)); ctx.stroke(); }
      if (v.r > 0.5) { ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI / 2 - gap, Math.PI / 2 - gap - half * Math.min(1, v.r / 100), true); ctx.stroke(); }
      ctx.strokeStyle = '#2a2752'; ctx.lineWidth = 7; ctx.lineCap = 'butt';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, s * (r - 10)); ctx.lineTo(0, s * (r + 10)); ctx.stroke(); }

      // 가운데 깃발
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.fillStyle = 'rgba(30, 27, 75, 0.3)';
      ctx.beginPath(); ctx.ellipse(0, 24, 30, 11, 0, 0, Math.PI * 2); ctx.fill();
      if (fight) ctx.rotate(Math.sin(this.time * 26) * 0.07);
      const cloth = own || (fight ? (beat > 0.5 ? BLUE : RED) : '#ffffff');
      ctx.strokeStyle = '#2a2136'; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(-13, 24); ctx.lineTo(-13, -44); ctx.stroke();
      ctx.strokeStyle = '#f2ab2e'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-13, 24); ctx.lineTo(-13, -44); ctx.stroke();
      const w = Math.sin(this.time * 5) * 3.5;
      ctx.beginPath();
      ctx.moveTo(-10, -43);
      ctx.quadraticCurveTo(8, -49 + w, 32, -41 - w);
      ctx.lineTo(25, -27 - w * 0.4);
      ctx.lineTo(32, -12 - w);
      ctx.quadraticCurveTo(8, -20 + w, -10, -14);
      ctx.closePath();
      ctx.strokeStyle = '#2a2136'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = cloth; ctx.fill();
      this._drawStarShape(ctx, 7, -29, 5, 8.5, 4);
      ctx.fillStyle = cloth === '#ffffff' ? '#f2ab2e' : '#ffffff'; ctx.fill();
      ctx.restore();

      {
        // 거점 안에도 두 팀의 점령도를 적는다
        const one = tw.zn.length === 1;
        ctx.save();
        ctx.font = `900 ${one ? 30 : 23}px ${GF}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#1e1b4b';
        for (const [dx, val, col] of [[one ? -48 : -36, b, '#8fd6ff'], [one ? 48 : 36, red, '#ffb0bb']]) {
          ctx.strokeText(`${val}%`, x + dx, y + 54);
          ctx.fillStyle = col; ctx.fillText(`${val}%`, x + dx, y + 54);
        }
        ctx.restore();
      }
    });
  }

  // 오늘의 별: 지난 판에서 가장 활약한 학생의 머리 위에서 반짝인다
  // 꼬마 별 카드: 둘레를 도는 작은 별. 서버가 보낸 방향을 부드럽게 따라간다
  _drawOrbitStar(ctx, ip, deg) {
    const R = window.Starlight.PowerCards.RULE;
    const want = (deg * Math.PI) / 180;
    if (ip.orbA === undefined || this.time - ip.orbT > 0.5) ip.orbA = want;
    else {
      ip.orbA += (this.time - ip.orbT) * R.orbitTurn;
      const gap = Math.atan2(Math.sin(want - ip.orbA), Math.cos(want - ip.orbA));
      ip.orbA += gap * 0.12;
    }
    ip.orbT = this.time;
    ctx.save();
    const base = ctx.globalAlpha;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8feaff';
    for (let i = 1; i <= 4; i++) {
      ctx.globalAlpha = base * (0.5 - i * 0.1);
      ctx.lineWidth = 11 - i * 2;
      ctx.beginPath(); ctx.arc(0, 0, R.orbitRange, ip.orbA - 0.2 * i - 0.1, ip.orbA - 0.2 * (i - 1) - 0.1); ctx.stroke();
    }
    ctx.globalAlpha = base;
    this._drawTodayStar(ctx, Math.cos(ip.orbA) * R.orbitRange, Math.sin(ip.orbA) * R.orbitRange, '#58d8f3', '#e6fbff');
    ctx.restore();
  }

  _drawTodayStar(ctx, x, y, fill = '#ffc83a', core = '#fff3c0') {
    const star = (r) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 5;
        const d = i % 2 ? r * 0.5 : r;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(this.time * 2.6) * 0.16);
    ctx.lineJoin = 'round';
    star(14);
    ctx.strokeStyle = '#2a2136'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = fill; ctx.fill();
    star(7.5);
    ctx.fillStyle = core; ctx.fill();
    ctx.restore();
  }

  // 금색 왕관. k는 크기 배율, (x, y)는 왕관의 가운데
  _drawCrown(ctx, x, y, k) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, 9); ctx.lineTo(-15, -7); ctx.lineTo(-7, -1); ctx.lineTo(0, -12);
    ctx.lineTo(7, -1); ctx.lineTo(15, -7); ctx.lineTo(13, 9); ctx.closePath();
    ctx.strokeStyle = '#2a2136'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#facc15'; ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(-12.6, 4, 25.2, 5);
    ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(0, 1.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef9c3';
    for (const [px, py] of [[-15, -8], [0, -13], [15, -8]]) { ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  // 팀전에서 쓰러졌을 때: 몇 초 뒤에 다시 나오는지 알려 준다
  _drawRespawnNotice(ctx, me) {
    const y = this.height * 0.56;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    this._roundRect(ctx, this.width / 2 - 170, y - 40, 340, 80, 20);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 24px ' + GF;
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`${me.rs}초 뒤 다시 나와요!`, this.width / 2, y - 10);
    ctx.font = '700 14px ' + GF;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('우리 진영에서 다시 시작해요', this.width / 2, y + 18);
    ctx.restore();
  }

  // 2인 쇼다운에서 짝이 쓰러졌을 때: 얼마나 버티면 돌아오는지 알려 준다
  _drawMateWait(ctx, sec) {
    const k = this._uiScale();
    const y = 148 * k;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    this._roundRect(ctx, this.width / 2 - 165 * k, y - 20 * k, 330 * k, 40 * k, 20 * k);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(20 * k)}px ${GF}`;
    ctx.fillStyle = '#86efac';
    ctx.fillText(`${sec > 1 ? `${sec}초만` : '조금만'} 버티면 짝이 돌아와요!`, this.width / 2, y + 1);
    ctx.restore();
  }

  _angToRad(val, isDeg) {
    return isDeg ? (val || 0) * (Math.PI / 180) : (val || 0);
  }

  // ===== 내 캐릭터 바로 움직이기 =====
  // 키를 누르는 즉시 이 화면에서 먼저 움직이고, 서버가 알려 주는 위치와 어긋난 만큼만 조금씩 맞춘다.
  // 이동 계산(가속 30, 제동 40, 벽 충돌)은 server/raid_sim.js의 _updatePlayer와 같아야 한다.
  setLocalInput(mx, my) {
    this.localMx = mx;
    this.localMy = my;
  }

  // 바닥 분위기의 이름. 팀전·쇼다운은 지도마다 다르다
  _look() {
    return this.mapInfo.look || this.mapInfo.mode;
  }

  // 독구름이 덮은 별빛 문인지
  _gateShut(snap) {
    if (!snap.si || snap.gm !== 'br') return null;
    const gas = { inset: snap.si, w: this.mapInfo.worldWidth, h: this.mapInfo.worldHeight };
    return (i) => window.Starlight.Terrain.gateShut(this._terrainOf(1, snap.trm || 0), i, gas);
  }

  // 지금 단계의 지형 (보스전 기본 지형, 팀전·쇼다운 지도의 장치, 랜덤 지형 변이 trm)
  _terrainOf(stageNum, trm = 0) {
    const m = this.mapInfo;
    if (!m) return null;
    if (trm > 0) return window.Starlight.Terrain.get(trm, m.cols, m.rows);
    return m.mode === 'boss_raid' ? window.Starlight.Terrain.get(stageNum || 1, m.cols, m.rows) : window.Starlight.Terrain.ofMap(m.land);
  }

  predictAdvance(now) {
    const pr = this.pred;
    if (!pr) return;
    let left = Math.min(0.25, (now - pr.t) / 1000);
    if (left <= 0) return;
    pr.t = now;
    const ease = Math.exp(-14 * left);
    pr.ox *= ease;
    pr.oy *= ease;
    if (now - this.lastSnapAt > 400) return; // 연결이 끊기면 혼자 멀리 가지 않는다
    let mx = this.localMx;
    let my = this.localMy;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    const T = window.Starlight.Terrain;
    while (left > 0.0001) {
      const dt = Math.min(0.02, left);
      left -= dt;
      const k = 1 - Math.exp(-T.grip(this.terrain, pr.x, pr.y, mag > 0.05) * dt);
      const speed = pr.speed * T.speedMult(this.terrain, pr.x, pr.y, pr.slowed);
      pr.vx += (mx * speed - pr.vx) * k;
      pr.vy += (my * speed - pr.vy) * k;
      if (Math.hypot(pr.vx, pr.vy) < 2 && mag < 0.05) { pr.vx = 0; pr.vy = 0; }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      const tug = window.Starlight.BossMoves.pull(this.holes, pr.x, pr.y); // 블랙홀이 끌어당긴다
      if (tug) { pr.x += tug[0] * dt; pr.y += tug[1] * dt; }
      this._predictCollide(pr);
    }
    pr.hist.push({ t: now, x: pr.x, y: pr.y });
    while (pr.hist.length > 2 && pr.hist[0].t < now - 1500) pr.hist.shift();
  }

  _predictCollide(pr) {
    const { tileSize: ts, cols, rows, grid, worldWidth: ww, worldHeight: wh } = this.mapInfo;
    const r = pr.radius;
    pr.x = Math.max(ts + r, Math.min(ww - ts - r, pr.x));
    pr.y = Math.max(ts + r, Math.min(wh - ts - r, pr.y));
    const minC = Math.floor((pr.x - r) / ts) - 1;
    const maxC = Math.floor((pr.x + r) / ts) + 1;
    const minR = Math.floor((pr.y - r) / ts) - 1;
    const maxR = Math.floor((pr.y + r) / ts) + 1;
    for (let row = minR; row <= maxR; row++) {
      for (let col = minC; col <= maxC; col++) {
        const inside = row >= 0 && row < rows && col >= 0 && col < cols;
        if (inside && grid[row][col] !== 1 && !pr.crates.has(row * cols + col)) continue;
        const rx = col * ts;
        const ry = row * ts;
        const dx = pr.x - Math.max(rx, Math.min(pr.x, rx + ts));
        const dy = pr.y - Math.max(ry, Math.min(pr.y, ry + ts));
        const dSq = dx * dx + dy * dy;
        if (dSq < r * r) {
          const d = Math.sqrt(dSq);
          if (d > 0.001) { pr.x += (dx / d) * (r - d); pr.y += (dy / d) * (r - d); }
          else pr.y -= r;
        }
      }
    }
  }

  // 서버 스냅샷이 올 때마다 부른다
  onSnapshot(snap, now) {
    this.lastSnapAt = now;
    if (this.spectateMode || !this.myPlayerId || !this.mapInfo) return;
    const me = (snap.pl || []).find((p) => p.id === this.myPlayerId);
    this.terrain = (snap.b || snap.trm || this.mapInfo.land) ? this._terrainOf(snap.stg, snap.trm || 0) : null;
    this.holes = snap.mv && snap.mv.s === 'dragon' ? { style: 'dragon', items: snap.mv.i } : null;
    const free = me && snap.st === 'playing' && !(snap.cd > 0) && !(snap.df > 0)
      && !me.tr && !me.sb && !me.el && !me.fm && me.ak > 0 && me.sv > 0;
    if (!free) { this.pred = null; return; }
    if (this.pred && Math.hypot(this.pred.x - me.x, this.pred.y - me.y) > 300) this.pred = null; // 별빛 문으로 옮겨 갔다
    let pr = this.pred;
    if (!pr) {
      let ip = this.interpPlayers.get(me.id);
      if (ip && Math.hypot(ip.x - me.x, ip.y - me.y) > 220) ip = null; // 다시 나온 자리에서 바로 시작한다
      pr = this.pred = {
        x: ip ? ip.x : me.x, y: ip ? ip.y : me.y, vx: 0, vy: 0, ox: 0, oy: 0, t: now, hist: [],
        radius: window.Starlight.getCharacterById(me.ch).radius, speed: me.sv, crates: new Set()
      };
      pr.hist.push({ t: now, x: pr.x, y: pr.y });
    }
    pr.speed = me.sv;
    pr.slowed = !!me.sl;
    pr.crates.clear();
    for (const cr of snap.cr || []) pr.crates.add(cr[1] * this.mapInfo.cols + cr[0]);

    // 서버가 말하는 위치(me)는 내 시계로 me.ak 때의 위치다. 그때 내 화면의 위치와 비교한다.
    this.predictAdvance(now);
    const h = pr.hist;
    if (me.ak < h[0].t) return;
    let i = h.length - 1;
    while (i > 0 && h[i].t > me.ak) i--;
    const a = h[i];
    const b = h[Math.min(h.length - 1, i + 1)];
    const f = b.t > a.t ? Math.max(0, Math.min(1, (me.ak - a.t) / (b.t - a.t))) : 0;
    const ex = me.x - (a.x + (b.x - a.x) * f);
    const ey = me.y - (a.y + (b.y - a.y) * f);
    const err = Math.hypot(ex, ey);
    this.predErr = err;
    const moving = Math.hypot(pr.vx, pr.vy) > 20;
    // 멈춰 있을 때의 작은 차이는 그대로 둔다 (멈춘 뒤에 미끄러져 보이지 않게)
    if (err < (moving ? 1.5 : 14)) return;
    const k = err > 140 ? 1 : 0.25;
    pr.x += ex * k;
    pr.y += ey * k;
    pr.ox -= ex * k; // 화면에서는 한 번에 튀지 않고 부드럽게 따라간다
    pr.oy -= ey * k;
    for (const s of h) { s.x += ex * k; s.y += ey * k; }
  }

  // 궁극기가 꽂히는 순간: 멈칫 + 화면 당김 + 큰 폭발
  _superHit(x, y, ang, col, mine) {
    const focus = mine || this.spectateMode;
    const life = window.Starlight.FX.fxLife('crit', 0.4);
    if (this.superFx.length < this.MAX_SUPER_FX) {
      this.superFx.push({ kind: 'super_impact', x, y, angle: ang, color: col, radius: 128, alphaMult: focus ? 1 : 0.9, life, maxLife: life });
    }
    if (this.spectateMode) { this.shake = Math.max(this.shake, 7); return; }
    if (this.superHitCd > 0) return;
    this.superHitCd = 0.3; // 이어지는 돌진마다 한 번씩 멈칫한다
    this.shake = Math.max(this.shake, mine ? 18 : 13);
    this.hitstop = mine ? 0.1 : 0.05;
    if (mine) {
      this.superHitFlash = 0.12;
      this.cameraZoom = Math.max(this.cameraZoom, 1.14);
      this.kickX = Math.cos(ang) * 13;
      this.kickY = Math.sin(ang) * 13;
    }
  }

  ingestEvents(events, isAngDeg = true) {
    if (!Array.isArray(events)) return;
    const degFlag = isAngDeg !== undefined ? !!isAngDeg : !!this.lastSnapAngDeg;

    for (const ev of events) {
      if (ev.k === 'flt') {
        // o: 이 글자의 주인들. 학생 화면에는 나와 관련된 글자만 띄우고, 내 글자에서는 내 이름을 뺀다
        if (ev.o && !this.spectateMode && !ev.o.includes(this.myPlayerId)) continue;
        const heal = /^\+(\d+)$/.exec(ev.t);
        if (heal && ev.o) { this._healFloater(ev.o[0], ev.x, ev.y, Number(heal[1])); continue; }
        const mine = !this.spectateMode && this._cdSnap && (this._cdSnap.pl || []).find((p) => p.id === this.myPlayerId);
        this._spawnFloater(ev.x, ev.y, mine ? ev.t.replace(` ${mine.n} `, ' ') : ev.t, ev.c || '#fff', { isBig: !!ev.bg });
      } else if (ev.k === 'cast') {
        if (this.spectateMode || ev.to !== this.myPlayerId) continue;
        if (!this._castRec || this._castRec.id !== ev.id) this._castRec = { id: ev.id, best: this.superBest };
        this.superTotal = window.Starlight.FX.feedSuperTotal(this.superTotal, ev.id, ev.d, ev.h, ev.n, this._castRec.best, !!ev.g);
        this.superBest = Math.max(this.superBest, ev.d, ev.h);
      } else if (ev.k === 'warp') {
        if (!this.spectateMode && ev.to === this.myPlayerId) { this.camera.x = ev.x; this.camera.y = ev.y; }
      } else if (ev.k === 'mf') {
        if (ev.pid === this.myPlayerId && !this.spectateMode) {
          while (this.myShots.length && performance.now() - this.myShots[0] > 1200) this.myShots.shift();
          if (this.myShots.length) { this.myShots.shift(); continue; }
        }
        this._muzzle(ev.pid, ev.x, ev.y, this._angToRad(ev.a, degFlag), ev.c, ev.s);
      } else if (ev.k === 'rod') {
        // 나비의 휘두르기
        const ang = this._angToRad(ev.a, degFlag);
        const ip = this.interpPlayers.get(ev.pid);
        if (ip) {
          ip.lungeTimer = ip.lungeDur = 0.28;
          ip.lungeDx = Math.cos(ang);
          ip.lungeDy = Math.sin(ang);
          ip.lungeAmp = 9.5;
          ip.attackAnimTimer = Math.max(ip.attackAnimTimer || 0, 0.44);
          ip.superAnimTimer = 0;
          ip.rodAt = this.time;
          if (Math.abs(Math.cos(ang)) > 0.1) ip.facingLeft = Math.cos(ang) < 0;
        }
        if (this.superFx.length < this.MAX_SUPER_FX - 6) {
          const side = this._fxSide(ev.pid);
          this.superFx.push({ kind: 'rod_swing', x: ip ? ip.x : ev.x, y: ip ? ip.y : ev.y, angle: ang, radius: ev.r, alphaMult: side.a, under: side.under, life: 0.26, maxLife: 0.26 });
        }
      } else if (ev.k === 'b_lng') {
        if (this.interpBoss) {
          const bAng = this._angToRad(ev.a, degFlag);
          const dx = Math.cos(bAng), dy = Math.sin(bAng);
          this.interpBoss.lungeTimer = 0.30;
          this.interpBoss.lungeDur = 0.30;
          this.interpBoss.lungeDx = dx;
          this.interpBoss.lungeDy = dy;
          this.interpBoss.lungeAmp = ev.d || 9.5;
          if ((this.interpBoss.walkBlend || 0) < 0.25) {
            if (dx < -0.15) this.interpBoss.facingLeft = true;
            else if (dx > 0.15) this.interpBoss.facingLeft = false;
          }
        }
      } else if (ev.k === 'wall') {
        const rev = this._angToRad(ev.a, degFlag) + Math.PI;
        for (let i = 0; i < 4; i++) {
          const a = rev + (Math.random() - 0.5) * 1.4;
          const sp = 100 + Math.random() * 140;
          this._spawnParticle(ev.x, ev.y, Math.cos(a) * sp, Math.sin(a) * sp, i % 2 === 0 ? '#ffffff' : (ev.c || '#fde047'), 3, 0.22, 'spark');
        }
      } else if (ev.k === 'crate') {
        for (let i = 0; i < 6; i++) {
          if (this.debris.length >= this.MAX_DEBRIS) break;
          const a = Math.random() * Math.PI * 2;
          const sp = 85 + Math.random() * 130;
          this.debris.push({ x: ev.x, y: ev.y, z: 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 130 + Math.random() * 90, w: 7, h: 5, rot: Math.random() * 6, vrot: (Math.random() - 0.5) * 14, color: i % 2 === 0 ? '#d97706' : '#fde68a', life: 0.85, maxLife: 0.85 });
        }
        this.decals.push({ x: ev.x, y: ev.y, r: 24, c: 'rgba(120, 53, 15, 0.42)', life: 8, maxLife: 8 });
      } else if (ev.k === 'scorch') {
        const Impact = window.Starlight.BossImpact;
        if (Impact.leavesSoot(this.bossId)) this.decals.push({ x: ev.x, y: ev.y, r: ev.r || 42, c: 'rgba(15, 23, 42, 0.36)', life: 7, maxLife: 7 });
        const life = Impact.SEC;
        if (ev.r > 100) this.shake = Math.max(this.shake, 11); // 거신이 뛰어내린 자리
        this.decals.push({ x: ev.x, y: ev.y + (ev.sl ? Impact.LANDING.foot : 0), slam: ev.sl ? Impact.LANDING.size : (ev.r || 42) / 0.72, boss: this.bossId, life, maxLife: life }); // 그을음은 공격 범위의 0.72배
        if (this.shockwaves.length < this.MAX_SHOCKWAVES) {
          this.shockwaves.push({ x: ev.x, y: ev.y, maxR: (ev.r || 42) * 1.4, color: '#fde047', life: 0.3, maxLife: 0.3, lineWidth: 6 });
        }
      } else if (ev.k === 'floor') {
        const life = window.Starlight.BossImpact.SEC;
        for (const spot of window.Starlight.FloorAttacks.burstSpots({ x: ev.x, y: ev.y, style: ev.st, axis: ev.ax, turn: ev.tn, base: ev.bs, arms: ev.ar, spun: 0, beams: ev.bm }, this._floorArea())) {
          this.decals.push({ x: spot.x, y: spot.y, slam: 62, boss: this.bossId, life, maxLife: life });
        }
        this.shake = Math.max(this.shake, 9);
      } else if (ev.k === 'p_hit') {
        // 플레이어 피격: 0.08초 흰색 플래시 + 순간 찌그러짐 (scaleX: 1.15, scaleY: 0.85)!
        const ip = ev.pid ? this.interpPlayers.get(ev.pid) : null;
        if (ip) {
          ip.hitFlash = 0.08;
          ip.hitSquashTimer = 0.08;
          ip.squash = 1.0;
        }
        const ang = this._angToRad(ev.a, degFlag);
        if (ip && ev.sp) {
          ip.hitFlash = 0.14;
          ip.flinchX = Math.cos(ang) * 26;
          ip.flinchY = Math.sin(ang) * 26;
          if (ev.pid === this.myPlayerId) this._superHit(ev.x, ev.y, ang, ev.c || '#fb7185', false);
        }
        for (let i = 0; i < 4; i++) {
          const sa = ang + Math.PI + (Math.random() - 0.5) * 1.7;
          const spd = 110 + Math.random() * 110;
          this._spawnParticle(ev.x, ev.y, Math.cos(sa) * spd, Math.sin(sa) * spd, i % 2 === 0 ? '#ffffff' : '#fb7185', 2.6, 0.2, 'spark');
        }
        if (ev.pid === this.myPlayerId || this.spectateMode) {
          if (ev.pid === this.myPlayerId) this.hitVignette = Math.min(1, this.hitVignette + 0.85);
          if (ev.d > 0) this._spawnFloater(ev.x, ev.y - 16, `-${ev.d}`, '#fb7185', { size: 15, isDmg: true });
        }
      } else if (ev.rs && window.Starlight.FX.pixelFxSheet('beam')) {
        this.spawnIns.set(ev.rs, { t: 0, team: ev.c === '#fb7185' ? 'red' : 'blue' });
      } else if (ev.gp && window.Starlight.FX.pixelFxSheet('pick')) {
        // 아이템을 먹었다. 범위가 넓은 것은 고리도 함께 보여 준다
        const vis = ev.gp === this.myPlayerId || this.spectateMode ? 1 : 0.3;
        if (this.superFx.length < this.MAX_SUPER_FX) this.superFx.push(window.Starlight.FX.makePickBurst(ev.x, ev.y, ev.c, vis));
        if (ev.r > 100 && this.shockwaves.length < this.MAX_SHOCKWAVES) {
          this.shockwaves.push({ x: ev.x, y: ev.y, maxR: ev.r, color: ev.c, alphaMult: vis, life: 0.3, maxLife: 0.3, lineWidth: 4.6 });
        }
      } else if (ev.k === 'hit' || ev.k === 'sw') {
        const isBig = !!ev.big;
        const isMine = ev.k === 'hit' && (!ev.to || ev.to === this.myPlayerId);
        const fxAlpha = (!isMine && !this.spectateMode) ? 0.35 : 1;
        const ang = this._angToRad(ev.a, degFlag);
        const col = ev.c || (ev.k === 'hit' ? '#fef08a' : '#fb7185');
        if (ev.sp && (isMine || this.spectateMode)) {
          this._superHit(ev.x, ev.y, ang, col, isMine);
          // 보스와 부하는 아래에서 숫자가 나오므로, 상대 학생을 맞힌 숫자만 여기서 보여 준다
          if (isMine && !ev.tb && !ev.mid && ev.d > 0) {
            this._spawnFloater(ev.x, ev.y - 18, `💥 -${ev.d}`, '#fde047', { size: 32, isBig: true, isDmg: true });
          }
        }

        // 총알이 맞은 것(a가 있다)이면 픽셀 불꽃이 주인공이라 고리와 선은 줄인다
        const pixelHit = ev.a !== undefined && !!window.Starlight.FX.pixelFxSheet('hit');
        if (this.shockwaves.length < this.MAX_SHOCKWAVES) {
          this.shockwaves.push({
            x: ev.x, y: ev.y,
            maxR: ev.r || (isBig ? 60 : 44),
            color: col,
            alphaMult: fxAlpha,
            life: isBig ? 0.32 : 0.26,
            maxLife: isBig ? 0.32 : 0.26,
            lineWidth: (isBig ? 6.0 : 4.6) * (pixelHit ? 0.65 : 1)
          });
        }

        // 접촉면 방향성 스파크 + vfx_sheet 타격 스파크 (동료 AI 이펙트는 투명도 0.35로 조연 분리!)
        const spCnt = pixelHit ? (isMine ? 2 : 0) : isMine ? (isBig ? 7 : 5) : (isBig ? 3 : 2);
        for (let i = 0; i < spCnt; i++) {
          const sa = ang + Math.PI + (Math.random() - 0.5) * 1.85;
          const spd = (isBig ? 185 : 135) + Math.random() * 140;
          this._spawnParticle(ev.x, ev.y, Math.cos(sa) * spd, Math.sin(sa) * spd, i % 2 === 0 ? '#ffffff' : col, isBig ? 3.8 : 2.9, 0.25, 'spark');
        }
        if (this.impactSparks.length < this.MAX_IMPACT_SPARKS) {
          const sp = window.Starlight.FX.makeHitSpark({
            x: ev.x, y: ev.y, dir: ev.a !== undefined ? ang : undefined, ch: ev.ch, color: col,
            size: isBig ? 38 : 26, alphaMult: fxAlpha
          });
          if (sp.dir === undefined) sp.life = sp.maxLife = 0.2;
          this.impactSparks.push(sp);
        }
        // 스파크(번개 계열) 공격 적중 시 vfx_sheet 우상 번개 이펙트!
        if (ev.ch === 'spark' && this.lightningFx.length < this.MAX_LIGHTNING_FX) {
          this.lightningFx.push({
            x: ev.x, y: ev.y, size: isBig ? 116 : 74,
            angle: Math.random() * Math.PI * 2, alphaMult: fxAlpha, life: 0.26, maxLife: 0.26
          });
        }

        // 보스 피격: 0.08초 흰색 플래시 + 순간 찌그러짐(1.15 / 0.85) + 튕김 + 150ms 대미지 합산!
        if (ev.tb) {
          this.bossHitFlash = 0.08;
          this.bossSquashTimer = 0.08;
          this.bossSquash = 1.0;
          const fm = isBig ? 15.0 : 10.0;
          this.bossFlinchX = Math.cos(ang) * fm;
          this.bossFlinchY = Math.sin(ang) * fm;

          if (ev.d > 0) {
            if (isMine && !this.spectateMode) {
              if (this._myBossDmg.sum === 0) this._myBossDmg.timer = 0.15;
              this._myBossDmg.sum += ev.d;
              this._myBossDmg.x = ev.x;
              this._myBossDmg.y = ev.y;
              if (isBig) this._myBossDmg.big = true;
            } else if (this.spectateMode) { // 친구들이 준 피해는 교사 화면에만 띄운다
              if (this._allyBossDmg.sum === 0) this._allyBossDmg.timer = 0.15;
              this._allyBossDmg.sum += ev.d;
              this._allyBossDmg.x = ev.x;
              this._allyBossDmg.y = ev.y;
            }
          }
        } else if (ev.rb) {
          // 로봇이 맞았다: 때린 사람과 로봇 주인에게 숫자를 보여 준다
          const ir = this.interpRobots.get(ev.rb);
          if (ir) ir.flash = 0.08;
          if (isMine && ev.d > 0) this._spawnFloater(ev.x, ev.y - 12, `-${ev.d}`, '#fde047', { size: 16, isDmg: true });
        } else if (ev.o && ev.o === this.myPlayerId) {
          this._spawnFloater(ev.x, ev.y - 12, `-${ev.d}`, '#67e8f9', { size: 15, isDmg: true }); // 내 로봇이 맞힌 피해
        } else if (ev.mid) {
          const im = this.interpMinions.get(ev.mid);
          if (im) { im.hitFlash = 0.08; im.hitSquashTimer = 0.08; }
          if (ev.d > 0 && isMine) {
            this._spawnFloater(ev.x, ev.y - 12, `-${ev.d}`, '#fde047', { size: 16, isDmg: true });
          }
        }

        if (isMine) {
          if (this.hitMarkers.length < this.MAX_HIT_MARKERS) {
            this.hitMarkers.push({ x: ev.x, y: ev.y, life: 0.25, maxLife: 0.25 });
          }
          if (!this.spectateMode) {
            const km = isBig ? 8.8 : 5.2;
            this.kickX = Math.max(-13, Math.min(13, this.kickX + Math.cos(ang) * km));
            this.kickY = Math.max(-13, Math.min(13, this.kickY + Math.sin(ang) * km));
            this.shake = Math.min(22, Math.max(this.shake, isBig ? 9.8 : 4.5));
          }
        }
      } else if (ev.k === 'bolt') {
        if (this.lightningFx.length < this.MAX_LIGHTNING_FX) {
          this.lightningFx.push({
            x: ev.x, y: ev.y, size: ev.s || 96,
            angle: Math.random() * Math.PI * 2, life: 0.26, maxLife: 0.26
          });
        }
      } else if (ev.k === 'sfx_cast') {
        const ang = this._angToRad(ev.a, degFlag);
        const sip = ev.pid ? this.interpPlayers.get(ev.pid) : null;
        if (sip) {
          sip.superAnimTimer = Math.max(sip.superAnimTimer || 0, ev.ch === 'nabi' ? 0.4 : 0.78);
          const sc = Math.cos(ang);
          if (sc < -0.1) sip.facingLeft = true;
          else if (sc > 0.1) sip.facingLeft = false;
        }
        const { a: supAlpha, under } = this._fxSide(ev.pid);
        if (this.superFx.length < this.MAX_SUPER_FX) {
          this.superFx.push({ kind: 'cast_burst', x: ev.x, y: ev.y, color: ev.c, accent: ev.ac, alphaMult: supAlpha, under, life: 0.48, maxLife: 0.48 });
          if (ev.ch === 'spark') {
            this.superFx.push({ kind: 'mega_cannon_muzzle', x: ev.x + Math.cos(ang) * 20, y: ev.y + Math.sin(ang) * 20, angle: ang, alphaMult: supAlpha, under, life: 0.44, maxLife: 0.44 });
          } else if (ev.ch === 'dash') {
            this.superFx.push({ kind: 'wind_slashes', x: ev.x, y: ev.y, angle: ang, alphaMult: supAlpha, under, life: 0.46, maxLife: 0.46 });
          }
        }
        if (ev.pid === this.myPlayerId || this.spectateMode) {
          if (ev.pid === this.myPlayerId) {
            this.superFlash = 0.28;
            this.superDim = 0.5;
            this.cameraZoom = Math.max(this.cameraZoom, 1.1);
          }
          this.shake = Math.max(this.shake, 11);
          this.superCallout = { text: `${ev.em} ${ev.nm} — ${ev.sn}!!`, charId: ev.ch, color: ev.c, timer: 1.05, maxTimer: 1.05 };
          // 내 궁극기는 얼굴이 크게 등장한다 (교사 화면은 여러 명이 계속 쓰므로 작은 띠)
          if (ev.pid === this.myPlayerId) Object.assign(this.superCallout, { big: true, name: window.Starlight.getCharacterById(ev.ch).name, title: ev.sn, timer: 1.25, maxTimer: 1.25 });
        }
      } else if (ev.k === 'boss_say') {
        // 보스가 큰 기술 앞에 한마디 한다
        const say = window.Starlight.BossMoves.KINDS[ev.st];
        this.bossSay = { big: true, charId: ev.st, title: ev.nm, lines: say.lines, color: say.dark, timer: say.warn + 0.25, maxTimer: say.warn + 0.25 };
        this.shake = Math.max(this.shake, 12);
      } else if (ev.k === 'dash2') {
        // 대시의 두 번째, 세 번째 돌진
        const mine = ev.pid === this.myPlayerId;
        const dAng = this._angToRad(ev.a, degFlag);
        const dip = this.interpPlayers.get(ev.pid);
        if (dip) {
          dip.superAnimTimer = Math.max(dip.superAnimTimer || 0, 0.5);
          dip.facingLeft = Math.cos(dAng) < 0;
        }
        if (this.superFx.length < this.MAX_SUPER_FX) {
          const side = this._fxSide(ev.pid);
          this.superFx.push({ kind: 'wind_slashes', x: ev.x, y: ev.y, angle: dAng, alphaMult: side.a, under: side.under, life: 0.46, maxLife: 0.46 });
        }
        if (mine || this.spectateMode) this._spawnFloater(ev.x, ev.y - 34, `💨 ${ev.n}연속!`, '#6ee7b7', { size: 18 + ev.n * 3, isBig: true });
        if (mine) this.shake = Math.max(this.shake, 9);
      } else if (ev.k === 'fall') {
        const ip = this.interpPlayers.get(ev.pid);
        const facingLeft = !!(ip && ip.facingLeft);
        const x = ip ? ip.x : ev.x;
        const y = ip ? ip.y : ev.y;
        this.fallen.push({
          x, y, tx: x + (ev.tx - ev.x), ty: y + (ev.ty - ev.y),
          charId: ev.ch, radius: window.Starlight.getCharacterById(ev.ch).radius,
          dm: ev.dm, dir: ev.d || (facingLeft ? 1 : -1), facingLeft, t: 0, dur: window.Starlight.FX.fallDur(), landed: false
        });
        if (this.fallen.length > 12) this.fallen.shift();
        if (!this.spectateMode && ev.pid === this.myPlayerId) {
          this.myFallHold = 1.6;
          this.hitstop = Math.max(this.hitstop, 0.1);
          this.shake = Math.max(this.shake, 14);
        } else if (!this.spectateMode && ev.by && ev.by === this.myPlayerId) {
          // 쓰러뜨린 순간은 일반 명중보다 확실히 크게
          this.hitstop = Math.max(this.hitstop, 0.08);
          this.cameraZoom = Math.max(this.cameraZoom, 1.07);
          this.shake = Math.max(this.shake, 12);
        }
      } else if (ev.k === 'sup_fx') {
        const { a: supAlpha, under } = this._fxSide(ev.pid);
        if (this.superFx.length < this.MAX_SUPER_FX) {
          const life = ev.fk === 'bloom_mandala' ? window.Starlight.FX.fxLife('bloom', 0.62) : ev.fk === 'king_splat' ? 0.7 : ev.fk === 'garden_bloom' ? 0.85 : 0.62;
          if ((ev.fk === 'king_splat' || ev.fk === 'nut_boom' || ev.fk === 'geyser_burst') && (ev.pid === this.myPlayerId || this.spectateMode)) this.shake = Math.max(this.shake, this.spectateMode ? 7 : 16);
          this.superFx.push({ kind: ev.fk, x: ev.x, y: ev.y, radius: ev.r || 120, color: ev.c || '#38bdf8', alphaMult: ev.fk === 'king_splat' ? supAlpha * (supAlpha < 1 ? 0.6 : 1) : supAlpha, under, life, maxLife: life }); // 남의 물감은 넓게 덮어서 더 옅게
        }
      } else if (ev.k === 'ig_hit') {
        // 이글루가 대신 맞았다
        const ii = this.interpIgloos.get(ev.id);
        if (ii) ii.flash = 0.12;
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2;
          this._spawnParticle(ev.x, ev.y, Math.cos(a) * 95, Math.sin(a) * 95, i % 2 ? '#ffffff' : '#a9c8f0', 4.5, 0.35);
        }
      } else if (ev.k === 'ig_end') {
        const side = this._fxSide(ev.pid);
        if (ev.b) {
          if (this.superFx.length < this.MAX_SUPER_FX) this.superFx.push({ kind: 'igloo_break', x: ev.x, y: ev.y, radius: window.Starlight.Supers.SNOW.radius, alphaMult: Math.max(0.75, side.a), life: 0.7, maxLife: 0.7 });
          if (ev.pid === this.myPlayerId) this.shake = Math.max(this.shake, 9);
        }
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2;
          this._spawnParticle(ev.x + Math.cos(a) * 70, ev.y + Math.sin(a) * 48, Math.cos(a) * 40, -30 - Math.random() * 40, i % 2 ? '#ffffff' : '#a9c8f0', 5, 0.55);
        }
      } else if (ev.k === 'rb_end') {
        // 로봇이 부서지거나(b) 시간이 다 되어 돌아간다
        for (let i = 0; i < (ev.b ? 14 : 8); i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = (ev.b ? 90 : 40) + Math.random() * (ev.b ? 130 : 60);
          this._spawnParticle(ev.x, ev.y, Math.cos(a) * spd, Math.sin(a) * spd, ev.b ? (i % 2 ? '#94a3b8' : '#f59e0b') : '#a5f3fc', 4.5, 0.45);
        }
        if (ev.b && this.shockwaves.length < this.MAX_SHOCKWAVES) {
          this.shockwaves.push({ x: ev.x, y: ev.y, maxR: 62, color: '#fdba74', alphaMult: 1, life: 0.3, maxLife: 0.3, lineWidth: 5.5 });
        }
      } else if (ev.k === 'firework' || ev.k === 'guard') {
        // 강화 카드: 별 폭죽이 터졌거나 수호별이 지켜 줬다
        const vis = ev.pid === this.myPlayerId || this.spectateMode ? 1 : 0.55;
        this._starPop(ev.x, ev.y, ev.r || 70, vis);
        if (ev.k === 'guard' && ev.pid === this.myPlayerId) this.shake = Math.max(this.shake, 8);
      } else if (ev.k === 'lastblast') {
        // 강화 카드 마지막 불꽃: 쓰러진 자리에서 크게 터진다
        const mine = ev.pid === this.myPlayerId;
        const vis = mine || this.spectateMode ? 1 : 0.8;
        this._starPop(ev.x, ev.y, ev.r, vis);
        for (const [k, color, w] of [[1, '#ff7a2e', 16], [0.62, '#ffd84a', 12]]) {
          if (this.shockwaves.length < this.MAX_SHOCKWAVES) this.shockwaves.push({ x: ev.x, y: ev.y, maxR: ev.r * k, color, alphaMult: vis, life: 0.45, maxLife: 0.45, lineWidth: w });
        }
        for (let i = 0; i < 22; i++) { // 사방으로 튀는 불똥
          const a = (Math.PI * 2 * i) / 22 + Math.random() * 0.2;
          const spd = ev.r * (1 + Math.random() * 1.1);
          this._spawnParticle(ev.x, ev.y, Math.cos(a) * spd, Math.sin(a) * spd, ['#ff5a2a', '#ff9a2e', '#ffe08a'][i % 3], 5 + Math.random() * 4, 0.55);
        }
        if (mine || Math.hypot(ev.x - this.camera.x, ev.y - this.camera.y) < 420) this.shake = Math.max(this.shake, mine ? 13 : 8);
      } else if (ev.k === 'shards') {
        this.shake = Math.max(this.shake, 11);
        this._spawnShards(ev.x, ev.y, ev.st, ev.n || 8);
      } else if (ev.k === 'ko') {
        this.koWhiteFlash = 0.4;
        this.shake = 24;
        this.cameraZoom = this.spectateMode ? 2 : 1.5;
        this._spawnShards(ev.x, ev.y, ev.st, 16);
        this._spawnConfetti(ev.x, ev.y, 38);
      }
    }
    if (this.decals.length > 26) this.decals.splice(0, this.decals.length - 26);
  }

  _spawnShards(x, y, style, count = 8) {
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
      if (this.debris.length >= this.MAX_DEBRIS) this.debris.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = 140 + Math.random() * 240;
      this.debris.push({
        x: x + (Math.random() - 0.5) * 32, y: y + (Math.random() - 0.5) * 32, z: 18 + Math.random() * 24,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 180 + Math.random() * 190,
        w: 9 + Math.random() * 7, h: 7 + Math.random() * 5, rot: Math.random() * 6, vrot: (Math.random() - 0.5) * 18,
        color: cols[i % cols.length], shape: style === 'frost' || style === 'dragon' ? 'crystal' : 'box', life: 1.1, maxLife: 1.1
      });
    }
  }

  // 강화 카드 효과: 금빛 별이 사방으로 튄다
  _starPop(x, y, r, vis) {
    if (this.superFx.length < this.MAX_SUPER_FX) this.superFx.push({ kind: 'super_impact', x, y, angle: 0, color: '#facc15', radius: r * 0.75, alphaMult: vis, life: 0.4, maxLife: 0.4 });
    const cols = ['#fde047', '#ff7bb0', '#7dd3fc'];
    for (let i = 0; i < 9; i++) {
      if (this.debris.length >= this.MAX_DEBRIS) this.debris.shift();
      const a = (Math.PI * 2 * i) / 9;
      const sp = r * 2.3;
      this.debris.push({ x, y, z: 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 120, w: 9, h: 9, rot: a, vrot: 9, color: cols[i % 3], shape: 'star', life: 0.6, maxLife: 0.6 });
    }
  }

  _spawnConfetti(x, y, count = 36) {
    const cols = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#a855f7', '#fb923c', '#ffffff'];
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= this.MAX_DEBRIS) this.debris.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 320;
      this.debris.push({
        x, y, z: 24 + Math.random() * 28,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 240 + Math.random() * 240,
        w: 11, h: 6, rot: Math.random() * 6, vrot: (Math.random() - 0.5) * 20,
        color: cols[i % cols.length], shape: i % 3 === 0 ? 'star' : 'confetti', life: 1.45, maxLife: 1.45
      });
    }
  }

  screenToWorld(sx, sy) {
    if (!this.mapInfo || this.spectateMode) return { x: sx, y: sy };
    const cam = this._getCameraOrigin(false);
    return {
      x: (sx - this.width / 2) / cam.zoom + cam.centerX,
      y: (sy - this.height / 2) / cam.zoom + cam.centerY
    };
  }

  // 화면에서 내 캐릭터가 있는 자리 (교사 화면은 null)
  _myScreenPos() {
    const me = this.spectateMode ? null : this.interpPlayers.get(this.myPlayerId);
    if (!me || !this.mapInfo) return null;
    const cam = this._getCameraOrigin(false);
    return {
      x: (me.x - cam.centerX) * cam.zoom + this.width / 2,
      y: (me.y - cam.centerY) * cam.zoom + this.height / 2
    };
  }

  _getWidescreenZoom() {
    if (this.spectateMode) return 1.0;
    return (this.width / Math.max(1, this.height)) >= 1.55 ? 1.08 : 1.0;
  }

  _getCameraOrigin(useShake = true) {
    const ww = this.mapInfo ? this.mapInfo.worldWidth : 1792;
    const wh = this.mapInfo ? this.mapInfo.worldHeight : 1344;
    const brZoom = (!this.spectateMode && this.mapInfo && this.mapInfo.mode && this.mapInfo.mode !== 'boss_raid') ? 1.06 : 1.0;
    // Ctrl+- 브라우저 축소나 대형 모니터로 맵 전체를 훔쳐보는 시야(FOV) 불공정 차단
    const fovNorm = this.spectateMode ? 1.0 : Math.max(1.0, this.width / 1500, this.height / 820);
    const zoom = (this.cameraZoom || 1) * this._getWidescreenZoom() * brZoom * fovNorm;
    const viewW = this.width / zoom;
    const viewH = this.height / zoom;
    let centerX = this.camera.x;
    let centerY = this.camera.y;
    // 경기장 끝에 서면 그만큼 더 지나가서, 순위판·점수판이 내 캐릭터를 가리지 않게 한다
    const pad = this._edgePad();
    const minX = viewW / 2 - pad.left / zoom, maxX = ww - viewW / 2 + pad.right / zoom;
    const minY = viewH / 2 - pad.top / zoom, maxY = wh - viewH / 2 + pad.bottom / zoom;
    centerX = minX > maxX ? (minX + maxX) / 2 : Math.max(minX, Math.min(maxX, centerX));
    centerY = minY > maxY ? (minY + maxY) / 2 : Math.max(minY, Math.min(maxY, centerY));
    centerX += this.kickX;
    centerY += this.kickY;
    if (useShake && this.shake > 0.2) {
      centerX += (Math.random() - 0.5) * this.shake;
      centerY += (Math.random() - 0.5) * this.shake;
    }
    return { x: centerX - viewW / 2, y: centerY - viewH / 2, viewW, viewH, centerX, centerY, zoom };
  }

  render(snap, dt, aimInput = null) {
    this.predictAdvance(performance.now());
    if (this.superHitCd > 0) this.superHitCd -= dt;
    if (this.superHitFlash > 0) this.superHitFlash = Math.max(0, this.superHitFlash - dt);
    if (this.myFallHold > 0) this.myFallHold -= dt;
    if (this.goTimer > 0) this.goTimer = Math.max(0, this.goTimer - dt);
    // 시작 카운트다운: 스냅샷 사이는 이 화면에서 이어서 센다
    if (snap && snap !== this._cdSnap) {
      const cd = (snap.cd || 0) / 100;
      if (this.startCd > 0 && cd <= 0 && snap.gm !== 'raid') this.goTimer = 0.9;
      this.startCd = cd;
      this._cdSnap = snap;
    } else if (this.startCd > 0) {
      this.startCd = Math.max(0.01, this.startCd - dt);
    }
    this.superTotal = window.Starlight.FX.tickSuperTotal(this.superTotal, dt);
    // 멈칫하는 동안 나머지는 거의 멈춘다 (내 캐릭터 이동 계산은 위에서 따로 하므로 조작은 끊기지 않는다)
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      dt *= 0.08;
    }
    this.time += dt;
    const ctx = this.ctx;
    const theme = this.getTheme(snap);
    ctx.fillStyle = theme.outerBg;
    ctx.fillRect(0, 0, this.width, this.height);

    if (!this.mapInfo || !snap) return;

    const isDeg = !!snap.angDeg;
    this.lastSnapAngDeg = isDeg ? 1 : 0;
    const defeatTimer = isDeg ? (snap.df || 0) / 100 : (snap.df || 0);
    const ultFlash = isDeg ? (snap.uf || 0) / 100 : (snap.uf || 0);

    // 150ms 보스 대미지 합산 버킷 갱신
    this._flushBossDamageBuckets(dt);

    // 16.7Hz 스냅샷 -> 30~60fps 프레임 독립적 부드러운 지수 보간 계수
    const lerpRate = 1 - Math.exp(-15 * dt);
    const projLerp = 1 - Math.exp(-20 * dt);
    const springDecay = Math.pow(0.012, dt);
    if (this.bossSquashTimer > 0) {
      this.bossSquashTimer = Math.max(0, this.bossSquashTimer - dt);
      this.bossSquash = this.bossSquashTimer / 0.08;
    } else {
      this.bossSquash = 0;
    }
    this.bossFlinchX *= springDecay;
    this.bossFlinchY *= springDecay;
    if (this.bossHitFlash > 0) this.bossHitFlash = Math.max(0, this.bossHitFlash - dt);
    this.kickX *= Math.pow(0.0005, dt);
    this.kickY *= Math.pow(0.0005, dt);
    if (this.emptyFlash > 0) this.emptyFlash = Math.max(0, this.emptyFlash - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);

    // 1) 플레이어 선형 보간 + 절차적 모션 상태 갱신
    const isBR = !!(snap && snap.gm === 'br');
    const isTeam = !!(snap && snap.gm === 'team');
    const pvp = isBR || isTeam; // 학생끼리 겨루는 모드
    const meRow = this.spectateMode ? null : (snap.pl || []).find((p) => p.id === this.myPlayerId);
    this.myTeam = isTeam && meRow ? meRow.tm : 0;
    const mates = snap.du && meRow && meRow.du ? (snap.pl || []).filter((p) => p.du === meRow.du && p.id !== meRow.id) : [];
    this.mateIds = mates.map((p) => p.id);
    this.royaleTruce = (snap && snap.tc) || 0;
    const seenIds = new Set();
    let pSeedIdx = 0;
    for (const p of snap.pl || []) {
      pSeedIdx++;
      seenIds.add(p.id);
      let cur = this.interpPlayers.get(p.id);
      if (!cur || Math.hypot(p.x - cur.x, p.y - cur.y) > 220) {
        cur = {
          x: p.x, y: p.y, z: p.z || 0, stepTimer: 0, displayHp: p.hp, regenTimer: 0,
          facingLeft: false, walkPhase: 0, walkBlend: 0, bushFade: 1,
          animState: p.an || 0, attackAnimTimer: 0, superAnimTimer: 0,
          lungeTimer: 0, lungeDur: 0.16, lungeDx: 1, lungeDy: 0, lungeAmp: 0,
          hitFlash: 0, hitSquashTimer: 0, squash: 0, phaseSeed: pSeedIdx * 1.37
        };
        this.interpPlayers.set(p.id, cur);
      } else {
        const prevX = cur.x, prevY = cur.y;
        const own = p.id === this.myPlayerId ? this.pred : null;
        if (own) {
          cur.x = own.x + own.ox;
          cur.y = own.y + own.oy;
        } else {
          cur.x += (p.x - cur.x) * lerpRate;
          cur.y += (p.y - cur.y) * lerpRate;
        }
        if (p.tr) {
          if (!cur.downT) cur.fallDir = cur.facingLeft ? 1 : -1;
          cur.downT = (cur.downT || 0) + dt;
        } else {
          cur.downT = 0;
        }
        if (cur.flinchX || cur.flinchY) {
          const fd = Math.pow(0.0008, dt);
          cur.flinchX *= fd;
          cur.flinchY *= fd;
        }
        cur.z += ((p.z || 0) - cur.z) * lerpRate;
        this._updateBeam(cur, p, isDeg, dt);
        this._updateHook(cur, p, isDeg, dt);
        cur.displayHp += (p.hp - cur.displayHp) * Math.min(1, dt * 7);
        const targetBushFade = (p.ib && !p.rv && !p.tr && !p.sb) ? 0.52 : 1.0;
        cur.bushFade = (cur.bushFade ?? 1) + (targetBushFade - (cur.bushFade ?? 1)) * Math.min(1, dt * 8);
        if (cur.lungeTimer > 0) cur.lungeTimer = Math.max(0, cur.lungeTimer - dt);
        if (cur.attackAnimTimer > 0) cur.attackAnimTimer = Math.max(0, cur.attackAnimTimer - dt);
        if (cur.superAnimTimer > 0) cur.superAnimTimer = Math.max(0, cur.superAnimTimer - dt);
        if (cur.hitFlash > 0) cur.hitFlash = Math.max(0, cur.hitFlash - dt);
        if (cur.hitSquashTimer > 0) {
          cur.hitSquashTimer = Math.max(0, cur.hitSquashTimer - dt);
          cur.squash = cur.hitSquashTimer / 0.08;
        } else {
          cur.squash = 0;
        }
        const dx = cur.x - prevX;
        const dy = cur.y - prevY;
        const moved = Math.hypot(dx, dy);

        // 서버 모션 상태(p.an) + 로컬 이벤트 타이머 합성 (공격/필살기 중 조준 방향 시선 고정!)
        const srvAn = typeof p.an === 'number' ? p.an : 0;
        const moving = moved > 0.35 && !p.tr && !p.sb;
        // 달리며 쏘기 그림용: 잠깐 멈칫하거나 살짝 밀린 정도로는 다리 그림을 바꾸지 않는다
        cur.legT = Math.max(0, Math.min(0.14, (cur.legT || 0) + (moving ? dt : -dt)));
        if (cur.legT >= 0.07) cur.legsRun = true;
        else if (cur.legT === 0) cur.legsRun = false;
        if (moving) {
          // 보는 쪽과 반대로 움직이면 다리를 거꾸로 돌려 뒷걸음질로 보이게 한다
          const backpedal = Math.abs(dx) > moved * 0.4 && (dx < 0) !== !!cur.facingLeft;
          cur.walkPhase = (cur.walkPhase || 0) + dt * (backpedal ? -13.5 : 13.5);
          cur.walkBlend = Math.min(1, (cur.walkBlend || 0) + dt * 12);
        } else {
          cur.walkBlend = Math.max(0, (cur.walkBlend || 0) - dt * 12);
        }
        cur.animState = (p.tr || p.sb)
          ? 0
          : ((srvAn === 3 || cur.superAnimTimer > 0)
            ? 3
            : ((srvAn === 2 || cur.attackAnimTimer > 0)
              ? 2
              : (((srvAn === 1 && !own) || cur.walkBlend > 0.16) ? 1 : 0)));
        // 몸 방향: 쏘는 동안과 쏜 직후에는 쏜 방향(발사 이벤트에서 정해진 facingLeft)을 유지하고, 그 밖에는 이동 방향을 본다.
        // 봇은 잠깐씩 방향이 바뀌어도 바로 뒤집히지 않도록 0.12초 이상 이어질 때만 돌아선다.
        if (cur.animState === 2 || cur.animState === 3) {
          if (!(cur.attackAnimTimer > 0 || cur.superAnimTimer > 0 || cur.aimFaceTimer > 0)) {
            // 발사 이벤트를 받지 못한 경우에는 서버가 알려 준 조준 방향을 쓴다
            const ac = Math.cos(this._angToRad(p.a, isDeg));
            if (ac < -0.1) cur.facingLeft = true;
            else if (ac > 0.1) cur.facingLeft = false;
          }
          cur.aimFaceTimer = p.bot ? 0.5 : 0.15;
          cur.turnTimer = 0;
        } else if (cur.aimFaceTimer > 0) {
          cur.aimFaceTimer -= dt;
        } else if (Math.abs(dx) > 0.25) {
          const left = dx < 0;
          if (left === cur.facingLeft) {
            cur.turnTimer = 0;
          } else {
            cur.turnTimer = (cur.turnTimer || 0) + dt;
            if (!p.bot || cur.turnTimer >= 0.12) {
              cur.facingLeft = left;
              cur.turnTimer = 0;
            }
          }
        }

        // 풋스텝 먼지 & 부쉬 러슬 (수풀 은신 중인 숨겨진 라이벌은 먼지·흔들림·회복 파티클도 완전 비노출!)
        const visibleForFx = this._isPlayerVisible(p, cur, snap, pvp);
        if (visibleForFx && moved > 0.7 && !p.tr && !p.sb) {
          cur.stepTimer -= dt;
          if (cur.stepTimer <= 0 && this.particles.length < 70 && !p.ib) {
            cur.stepTimer = 0.34;
            this._spawnParticle(cur.x, cur.y + 14, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 14, 'rgba(248,250,252,0.68)', 4.2, 0.3, 'dust');
          }
          const c = Math.floor(cur.x / this.mapInfo.tileSize);
          const r = Math.floor(cur.y / this.mapInfo.tileSize);
          if (this.mapInfo.grid[r] && this.mapInfo.grid[r][c] === 2) {
            const k = `${c},${r}`;
            if (!this.bushWobble.has(k)) this.bushWobble.set(k, { amp: 1, phase: 0 });
          }
        }
        if (visibleForFx && p.rg && this.particles.length < 85) {
          cur.regenTimer -= dt;
          if (cur.regenTimer <= 0) {
            cur.regenTimer = 0.65;
            this._spawnParticle(cur.x + (Math.random() - 0.5) * 24, cur.y, 0, -46, '#4ade80', 5, 0.58, 'plus');
          }
        }
      }
    }
    for (const id of this.interpPlayers.keys()) if (!seenIds.has(id)) this.interpPlayers.delete(id);

    // 2) 보스 선형 보간 + 절차적 모션 상태 갱신
    if (snap.b) {
      if (snap.b.spec) this.bossId = snap.b.spec.id;
      if (!this.interpBoss || Math.hypot(snap.b.x - this.interpBoss.x, snap.b.y - this.interpBoss.y) > 260) {
        this.interpBoss = {
          x: snap.b.x, y: snap.b.y,
          facingLeft: true, walkPhase: 0, walkBlend: 0, animState: snap.b.an || 0,
          lungeTimer: 0, lungeDur: 0.16, lungeDx: -1, lungeDy: 0, lungeAmp: 0
        };
      } else {
        const prevBx = this.interpBoss.x, prevBy = this.interpBoss.y;
        this.interpBoss.x += (snap.b.x - this.interpBoss.x) * lerpRate;
        this.interpBoss.y += (snap.b.y - this.interpBoss.y) * lerpRate;
        if (this.interpBoss.lungeTimer > 0) this.interpBoss.lungeTimer = Math.max(0, this.interpBoss.lungeTimer - dt);
        const bDx = this.interpBoss.x - prevBx;
        const bMoved = Math.hypot(bDx, this.interpBoss.y - prevBy);
        if (Math.abs(bDx) > 0.25) this.interpBoss.facingLeft = bDx < 0;
        this.interpBoss.animState = typeof snap.b.an === 'number' ? snap.b.an : 0;
        if (bMoved > 0.3 && !(snap.b.st > 0)) {
          this.interpBoss.walkPhase = (this.interpBoss.walkPhase || 0) + dt * 8.5;
          this.interpBoss.walkBlend = Math.min(1, (this.interpBoss.walkBlend || 0) + dt * 10);
        } else {
          this.interpBoss.walkBlend = Math.max(0, (this.interpBoss.walkBlend || 0) - dt * 10);
        }
      }
    }

    // 3) 꼬마 부하 선형 보간
    const seenMinions = new Set();
    for (const m of snap.mn || []) {
      const mid = m.id || `${m.x}_${m.y}`;
      seenMinions.add(mid);
      let im = this.interpMinions.get(mid);
      if (!im || Math.hypot(m.x - im.x, m.y - im.y) > 180) {
        im = { x: m.x, y: m.y, hitFlash: 0, hitSquashTimer: 0 };
        this.interpMinions.set(mid, im);
      } else {
        im.x += (m.x - im.x) * lerpRate;
        im.y += (m.y - im.y) * lerpRate;
        if (im.hitFlash > 0) im.hitFlash = Math.max(0, im.hitFlash - dt);
        if (im.hitSquashTimer > 0) im.hitSquashTimer = Math.max(0, im.hitSquashTimer - dt);
      }
    }
    for (const id of this.interpMinions.keys()) if (!seenMinions.has(id)) this.interpMinions.delete(id);

    // 볼트의 로봇: 쏜 횟수(n)가 늘면 방금 쏜 것으로 보고 움찔하는 모습을 보여 준다
    const seenRobots = new Set();
    for (const rb of snap.rb || []) {
      seenRobots.add(rb.id);
      let ir = this.interpRobots.get(rb.id);
      if (!ir) {
        ir = { x: rb.x, y: rb.y, n: rb.n, fire: 0, flash: 0, age: 0, left: Math.cos(this._angToRad(rb.a, isDeg)) < 0 };
        this.interpRobots.set(rb.id, ir);
      }
      const ease = 1 - Math.exp(-14 * dt);
      ir.x += (rb.x - ir.x) * ease;
      ir.y += (rb.y - ir.y) * ease;
      ir.age += dt;
      if (ir.fire > 0) ir.fire -= dt;
      if (ir.flash > 0) ir.flash -= dt;
      // 터지기까지 남은 시간은 화면이 스스로 세고, 많이 어긋날 때만 서버 값으로 맞춘다
      if (rb.t) ir.boom = !ir.boom || Math.abs(ir.boom - rb.t / 10) > 0.3 ? rb.t / 10 : Math.max(0.05, ir.boom - dt);
      if (rb.n !== ir.n) {
        ir.n = rb.n;
        ir.fire = 0.16;
        const c = Math.cos(this._angToRad(rb.a, isDeg));
        if (Math.abs(c) > 0.1) ir.left = c < 0;
      }
    }
    for (const id of this.interpRobots.keys()) if (!seenRobots.has(id)) this.interpRobots.delete(id);

    const seenIgloos = new Set();
    for (const g of snap.ig || []) {
      seenIgloos.add(g.id);
      let ii = this.interpIgloos.get(g.id);
      if (!ii) this.interpIgloos.set(g.id, ii = { age: 0, flash: 0 });
      ii.age += dt;
      if (ii.flash > 0) ii.flash -= dt;
    }
    for (const id of this.interpIgloos.keys()) if (!seenIgloos.has(id)) this.interpIgloos.delete(id);

    // 4) 투사체 속도 외삽 + 부드러운 스프링 보간 (Wi-Fi 지터 시 실제 스냅샷 간격으로 속도 보정해 탄환 튐 방지!)
    const seenProjs = new Set();
    const nowProj = performance.now();
    for (const pr of snap.pr || []) {
      if (!pr.id) continue;
      seenProjs.add(pr.id);
      let ipr = this.interpProjectiles.get(pr.id);
      if (!ipr || Math.hypot(pr.x - ipr.x, pr.y - ipr.y) > 260) {
        ipr = { x: pr.x, y: pr.y, lastSx: pr.x, lastSy: pr.y, lastTs: nowProj, vx: 0, vy: 0 };
        this.interpProjectiles.set(pr.id, ipr);
      } else {
        if (pr.x !== ipr.lastSx || pr.y !== ipr.lastSy) {
          const snapDt = Math.max(0.045, Math.min(0.32, (nowProj - (ipr.lastTs || nowProj)) / 1000));
          ipr.vx = (pr.x - ipr.lastSx) / snapDt;
          ipr.vy = (pr.y - ipr.lastSy) / snapDt;
          ipr.lastSx = pr.x;
          ipr.lastSy = pr.y;
          ipr.lastTs = nowProj;
        }
        ipr.x += ipr.vx * dt;
        ipr.y += ipr.vy * dt;
        ipr.x += (pr.x - ipr.x) * projLerp;
        ipr.y += (pr.y - ipr.y) * projLerp;
      }
    }
    for (const id of this.interpProjectiles.keys()) if (!seenProjs.has(id)) this.interpProjectiles.delete(id);

    // 🎬 보스 격파 연출 (js/boss_finale.js). 스냅샷 사이는 이 화면에서 이어서 센다
    const BF = window.Starlight.BossFinale;
    const isBossDefeating = defeatTimer > 0 && snap.b;
    if (isBossDefeating) {
      const told = BF.TOTAL - defeatTimer;
      this.koT = this.koT === null || Math.abs(this.koT - told) > 0.3 ? told : Math.min(this.koT + dt, told + 0.12);
      if (snap.dc) this.koT = Math.max(this.koT, BF.KO_AT);
      else this.koT = Math.min(this.koT, BF.KO_AT - 0.001);
      const near = this.spectateMode ? 2.2 : 1; // 교사 화면은 경기장 전체를 보고 있으므로 더 크게 다가간다
      this.cameraZoom += (1 + (BF.zoom(this.koT) - 1) * near - this.cameraZoom) * Math.min(1, dt * (snap.dc ? 2.6 : 6.5));
    } else {
      this.koT = null;
      this.cameraZoom += (1.0 - this.cameraZoom) * Math.min(1, dt * 4.5);
    }

    // 학생 시점 룩어헤드 + 스무스 댐핑 카메라 (배틀로얄 탈락 시 생존 친구 자동 관전!)
    if (!this.spectateMode) {
      const mySnap = (snap.pl || []).find((p) => p.id === this.myPlayerId);
      const isEliminated = !!(mySnap && mySnap.el);
      if (isBossDefeating && this.interpBoss) {
        this.camera.x += (this.interpBoss.x - this.camera.x) * Math.min(1, dt * 4.8);
        this.camera.y += (this.interpBoss.y - this.camera.y) * Math.min(1, dt * 4.8);
      } else if (isEliminated && this.myFallHold > 0) {
        // 내가 쓰러지는 모습을 다 보여 준 뒤 관전으로 넘어간다
      } else if (isEliminated && isTeam) {
        // 팀전은 곧 다시 나오므로 쓰러진 자리에 머문다
        this.hitVignette = Math.max(0, this.hitVignette - dt * 4);
        this.lastMyHp = null;
      } else if (isEliminated) {
        // 탈락 후 생존 중인 친구를 따라가며 실시간 관전!
        if (mySnap.dw && !this._isMate(this.spectateTargetId)) this.spectateTargetId = null; // 돌아오기를 기다리는 동안에는 버티고 있는 짝을 본다
        let followSnap = (snap.pl || []).find((p) => p.id === this.spectateTargetId && !p.el);
        if (!followSnap) {
          followSnap = (snap.pl || []).find((p) => !p.el && this._isMate(p.id)) || (snap.pl || []).find((p) => !p.el);
          this.spectateTargetId = followSnap ? followSnap.id : null;
        }
        const ft = followSnap ? (this.interpPlayers.get(followSnap.id) || followSnap) : null;
        if (ft) {
          const camEase = 1 - Math.exp(-4.5 * dt);
          this.camera.x += (ft.x - this.camera.x) * camEase;
          this.camera.y += (ft.y - this.camera.y) * camEase;
        }
        this.stormVignette = Math.max(0, this.stormVignette - dt * 4);
        this.hitVignette = Math.max(0, this.hitVignette - dt * 4);
      } else if (this.myPlayerId && this.interpPlayers.has(this.myPlayerId)) {
        const me = this.interpPlayers.get(this.myPlayerId);
        const lx = aimInput ? Math.cos(aimInput.angle) * 46 : 0;
        const ly = aimInput ? Math.sin(aimInput.angle) * 34 : 0;
        const camEase = 1 - Math.exp(-4.5 * dt);
        this.camera.x += (me.x + lx - this.camera.x) * camEase;
        this.camera.y += (me.y + ly - this.camera.y) * camEase;

        const si = snap.si || 0;
        const ins = this.mapInfo.tileSize + si;
        const inStorm = si > 14 && (me.x < ins || me.x > this.mapInfo.worldWidth - ins || me.y < ins || me.y > this.mapInfo.worldHeight - ins);
        this.stormVignette += ((inStorm ? 1 : 0) - this.stormVignette) * Math.min(1, dt * 6);

        if (mySnap) {
          if (this.lastMyHp !== null && mySnap.hp < this.lastMyHp && !mySnap.tr) {
            this.hitVignette = Math.min(1, this.hitVignette + 0.85);
          }
          this.lastMyHp = mySnap.hp;
        }
        this.hitVignette = Math.max(0, this.hitVignette - dt * 2.6);
      }
    }

    const cam = this._getCameraOrigin();
    // 학생 뷰포트 프러스텀 컬링 경계
    const cull = this.spectateMode
      ? null
      : { minX: cam.x - 110, maxX: cam.x + cam.viewW + 110, minY: cam.y - 110, maxY: cam.y + cam.viewH + 110 };

    ctx.save();
    if (this.spectateMode) {
      const baseScale = Math.min((this.width - 8) / this.mapInfo.worldWidth, (this.height - 8) / this.mapInfo.worldHeight);
      const z = this.cameraZoom || 1;
      const shX = this.shake > 0.2 ? (Math.random() - 0.5) * this.shake : 0;
      const shY = this.shake > 0.2 ? (Math.random() - 0.5) * this.shake : 0;
      if (z > 1.005 && (this.interpBoss || snap.b)) {
        const ib = this.interpBoss || snap.b;
        const blend = Math.min(1, (z - 1) / 0.35);
        const cx = this.mapInfo.worldWidth / 2 + (ib.x - this.mapInfo.worldWidth / 2) * blend;
        const cy = this.mapInfo.worldHeight / 2 + (ib.y - this.mapInfo.worldHeight / 2) * blend;
        const s = baseScale * z;
        ctx.translate(this.width / 2 + shX, this.height / 2 + shY);
        ctx.scale(s, s);
        ctx.translate(-cx, -cy);
      } else if (isBR && (snap.si || 0) > 10) {
        // 교사 전자칠판 배틀로얄 자동 줌인: 독구름이 좁혀질수록 안전지대 중심으로 1.0x -> 1.88x 자동 확대!
        const minSide = Math.min(this.mapInfo.worldWidth, this.mapInfo.worldHeight);
        const safeFrac = Math.max(0.52, 1 - ((snap.si || 0) * 1.85) / Math.max(1, minSide));
        const targetBrZ = Math.min(1.88, Math.max(1.0, 1 / safeFrac));
        this.brSpectateZoom = (this.brSpectateZoom || 1.0) + (targetBrZ - (this.brSpectateZoom || 1.0)) * Math.min(1, dt * 2.5);
        const s = baseScale * this.brSpectateZoom;
        ctx.translate(this.width / 2 + shX, this.height / 2 + shY);
        ctx.scale(s, s);
        ctx.translate(-this.mapInfo.worldWidth / 2, -this.mapInfo.worldHeight / 2);
      } else {
        this.brSpectateZoom = 1.0;
        ctx.translate((this.width - this.mapInfo.worldWidth * baseScale) / 2 + shX, (this.height - this.mapInfo.worldHeight * baseScale) / 2 + shY);
        ctx.scale(baseScale, baseScale);
      }
    } else if (Math.abs(cam.zoom - 1) > 0.002) {
      ctx.translate(this.width / 2, this.height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-Math.round(cam.centerX), -Math.round(cam.centerY));
    } else {
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
    }

    // 정적 바닥 타일 + 고정 벽 OffscreenCanvas 캐시 1회 복사!
    const stageNum = snap.stg || 1;
    const trm = snap.trm || 0;
    window.Starlight.ArenaOutside.draw(ctx, this._look(), stageNum, this.mapInfo.worldWidth, this.mapInfo.worldHeight);
    const staticLayer = this._ensureStaticLayer(theme, stageNum, trm);
    if (staticLayer) {
      ctx.drawImage(staticLayer, 0, 0);
    } else {
      this._drawFloor(ctx, theme, stageNum);
      this._drawFixedWalls(ctx, theme, stageNum);
    }

    const activeTerrain = (snap.b || trm || this.mapInfo.land) ? this._terrainOf(stageNum, trm) : null;
    if (activeTerrain) window.Starlight.TerrainArt.drawLive(ctx, activeTerrain, this.time, this._gateShut(snap));
    if (!this.lunaArtAsked) { this.lunaArtAsked = true; window.Starlight.FX.loadLunaArt(); }
    this._drawCaptureZones(ctx, snap);
    this._drawDecals(ctx, dt);
    this._drawZones(ctx, snap, isDeg);
    this._drawFloorAttack(ctx, snap);
    this._drawBossCharge(ctx, snap);
    const Moves = window.Starlight.BossMoves; // 보스의 특별 공격 (js/boss_moves.js)
    const { grid, tileSize } = this.mapInfo;
    const solid = (c, r) => !grid[r] || grid[r][c] === undefined || grid[r][c] === 1 || (snap.cr || []).some((k) => k[0] === c && k[1] === r);
    this.bossMove = Moves.follow(this.bossMove, snap.mv, dt, { tile: tileSize, solid });
    const meId = this.spectateMode ? null : this.myPlayerId;
    Moves.drawFloor(ctx, this.bossMove, this._floorArea(), this.time, meId);
    this._drawSlams(ctx);
    this._drawTelegraphs(ctx, snap, isDeg);
    for (const g of snap.ig || []) window.Starlight.FX.drawIglooFloor(ctx, { x: g.x, y: g.y, age: (this.interpIgloos.get(g.id) || { age: 0 }).age });
    for (const rb of snap.rb || []) {
      const ir = rb.t ? this.interpRobots.get(rb.id) : null;
      if (!ir) continue;
      const mine = rb.ow === this.myPlayerId;
      const foe = !mine && !this._isMate(rb.ow) && (isBR || (snap.gm === 'team' && (this.spectateMode ? rb.tm === 2 : this._isFoe(rb))));
      window.Starlight.FX.drawRobotWarning(ctx, { x: ir.x, y: ir.y, t: ir.boom, foe, alpha: mine || foe || this.spectateMode ? 1 : 0.4 }, this.time);
    }
    for (const p of snap.pl || []) {
      const ip = p.lt ? this.interpPlayers.get(p.id) : null;
      if (!ip) continue;
      // 서버가 가끔 보내는 착지 자리를 부드럽게 따라간다
      if (!ip.land || ip.land.seen < this.time - 0.3) ip.land = { x: p.lt[0], y: p.lt[1] };
      ip.land.x += (p.lt[0] - ip.land.x) * Math.min(1, dt * 16);
      ip.land.y += (p.lt[1] - ip.land.y) * Math.min(1, dt * 16);
      ip.land.seen = this.time;
      const mine = p.id === this.myPlayerId;
      const foe = !mine && !this.spectateMode && !this._isMate(p.id) && (isBR || (snap.gm === 'team' && this._isFoe(p)));
      window.Starlight.FX.drawLandingMark(ctx, { x: ip.land.x, y: ip.land.y, mine, foe }, this.time);
    }
    for (const p of snap.pl || []) {
      const ip = p.hk && p.hk[0] === 0 && !p.el ? this.interpPlayers.get(p.id) : null;
      if (!ip || !ip.hook) continue;
      const foe = this._isShotFoe(snap, p);
      window.Starlight.FX.drawHookLane(ctx, { x: ip.x, y: ip.y, tx: p.hk[2], ty: p.hk[3], angle: ip.hook.a, foe, alpha: p.id === this.myPlayerId || foe || this.spectateMode ? 1 : 0.5 }, this.time);
    }
    for (const p of snap.pl || []) {
      const ip = p.ln !== undefined && !p.el ? this.interpPlayers.get(p.id) : null;
      if (!ip) continue;
      const foe = this._isShotFoe(snap, p);
      const mine = p.id === this.myPlayerId;
      window.Starlight.FX.drawLunaLane(ctx, { x: ip.x, y: ip.y, angle: mine && aimInput ? aimInput.angle : this._angToRad(p.ln, true), len: window.Starlight.getCharacterById('luna').superRange, foe, alpha: mine || foe || this.spectateMode ? 1 : 0.5 }, this.time);
    }
    this._drawCrates(ctx, snap, stageNum);
    this._drawStarSpring(ctx, snap);
    this._drawPickups(ctx, snap);
    if (!this.spectateMode && aimInput) this._drawAimPreview(ctx, snap, aimInput);

    if (!this.spectateMode && aimInput && aimInput.target) this._drawTarget(ctx, aimInput.target);

    // 궁극기를 쓰는 순간 바닥만 어두워져 캐릭터가 도드라진다
    if (this.superDim > 0) {
      ctx.fillStyle = `rgba(2, 6, 23, ${Math.min(0.58, this.superDim * 2)})`;
      ctx.fillRect(cam.centerX - this.width, cam.centerY - this.height, this.width * 2, this.height * 2);
      this.superDim = Math.max(0, this.superDim - dt);
    }

    if (this.superFlash > 0) this.superFlash = Math.max(0, this.superFlash - dt);
    if (this.koWhiteFlash > 0) this.koWhiteFlash = Math.max(0, this.koWhiteFlash - dt * 1.4);
    if (this.superCallout) {
      this.superCallout.timer -= dt;
      if (this.superCallout.timer <= 0) this.superCallout = null;
    }
    if (this.bossSay && ((this.bossSay.timer -= dt) <= 0 || !snap.b)) this.bossSay = null;
    if (this.saying !== !!this.bossSay) document.body.classList.toggle('boss-say', this.saying = !!this.bossSay); // 말하는 동안 오른쪽 순위판을 숨긴다

    const drawables = [];
    let drawMe = null; // 내 캐릭터는 다른 캐릭터와 물감, 궁극기 효과보다 나중에, 맨 위에 그린다
    for (const fl of this.fallen) {
      fl.t += dt;
      if (!fl.landed && fl.t >= 0.42) {
        fl.landed = true;
        for (let i = 0; i < 6; i++) {
          this._spawnParticle(fl.tx, fl.ty + 12, (Math.random() - 0.5) * 130, (Math.random() - 0.5) * 50, 'rgba(248,250,252,0.85)', 5 + Math.random() * 3, 0.36, 'dust');
        }
      }
      drawables.push({ y: fl.y, fn: () => (fl.dm ? this._drawFallenDummy(ctx, fl) : window.Starlight.FX.drawFallenActor(ctx, fl, this.time)) });
    }
    this.fallen = this.fallen.filter((fl) => fl.t < fl.dur);
    for (const [id, si] of this.spawnIns) {
      si.t += dt;
      if (si.t >= window.Starlight.FX.SPAWN_IN_SEC) this.spawnIns.delete(id);
    }
    for (const p of snap.pl || []) {
      if (p.el) continue;
      const ip = this.interpPlayers.get(p.id) || p;
      if (!this._isPlayerVisible(p, ip, snap, pvp)) continue;
      if (cull && (ip.x < cull.minX || ip.x > cull.maxX || ip.y < cull.minY || ip.y > cull.maxY)) continue;
      const body = () => this._drawPlayer(ctx, p, ip, isDeg, pvp);
      const si = this.spawnIns.get(p.id);
      const fn = si ? () => window.Starlight.FX.drawSpawnIn(ctx, si.t, si.team, ip.x, ip.y, body) : body;
      if (p.id === this.myPlayerId && !this.spectateMode) drawMe = fn;
      else drawables.push({ y: ip.y, fn });
    }
    const showDefeatingBoss = snap.b && defeatTimer > 0 && !snap.dc;
    if (snap.b && (!snap.b.dead || showDefeatingBoss)) {
      const ib = this.interpBoss || snap.b;
      const me = this.spectateMode || showDefeatingBoss ? null : this.interpPlayers.get(this.myPlayerId);
      this.bossAlpha = window.Starlight.BossArt.seeThrough(this.bossAlpha ?? 1, snap.b.spec.id, ib.x, ib.y, snap.b.r, me);
      drawables.push({ y: ib.y, fn: () => { ctx.globalAlpha = this.bossAlpha; this._drawBoss(ctx, snap.b, ib.x, ib.y, snap, defeatTimer, isDeg); ctx.globalAlpha = 1; } });
    }
    for (const m of snap.mn || []) {
      const im = this.interpMinions.get(m.id || `${m.x}_${m.y}`) || m;
      if (cull && (im.x < cull.minX || im.x > cull.maxX || im.y < cull.minY || im.y > cull.maxY)) continue;
      drawables.push({ y: im.y, fn: () => this._drawMinion(ctx, m, im) });
    }
    for (const rb of snap.rb || []) {
      const ir = this.interpRobots.get(rb.id);
      if (!ir || (cull && (rb.x < cull.minX || rb.x > cull.maxX || rb.y < cull.minY || rb.y > cull.maxY))) continue;
      const mine = rb.ow === this.myPlayerId;
      const ring = rb.tm ? (rb.tm === 2 ? '#fb7185' : '#38bdf8') : mine ? '#22d3ee' : this._isMate(rb.ow) ? '#4ade80' : isBR ? (this.spectateMode ? '#facc15' : '#ff5a5f') : '#7dd3fc';
      drawables.push({ y: ir.y, fn: () => window.Starlight.FX.drawRobot(ctx, { x: ir.x, y: ir.y, left: ir.left, fire: ir.fire, flash: ir.flash, age: ir.age, hp: rb.h / 100, life: rb.l / 100, boom: rb.t ? ir.boom : 0, ring, mine }, this.time) });
    }
    for (const g of snap.ig || []) {
      if (cull && (g.x < cull.minX - 80 || g.x > cull.maxX + 80 || g.y < cull.minY - 80 || g.y > cull.maxY + 80)) continue;
      const ii = this.interpIgloos.get(g.id) || { age: 0, flash: 0 };
      const mine = g.ow === this.myPlayerId;
      const foe = !mine && !this._isMate(g.ow) && (isBR ? !this.spectateMode : snap.gm === 'team' && (this.spectateMode ? g.tm === 2 : this._isFoe(g)));
      // 안에 있는 캐릭터를 덮도록 앞쪽 끝을 기준으로 순서를 정한다
      drawables.push({ y: g.y + window.Starlight.Supers.SNOW.radius * 0.7, fn: () => window.Starlight.FX.drawIgloo(ctx, { x: g.x, y: g.y, age: ii.age, flash: ii.flash, hp: g.h / 100, left: g.l / 10, foe, mine }, this.time) });
    }
    drawables.push(...Moves.bodies(ctx, this.bossMove, this.time, meId));
    drawables.sort((a, b) => a.y - b.y);
    const fb = isBossDefeating ? this.interpBoss || snap.b : null;
    const finale = fb ? { x: fb.x, y: fb.y, r: snap.b.r, style: snap.b.spec.patternStyle, t: this.koT } : null;
    if (finale) BF.drawBack(ctx, finale);
    this._drawSuperEffects(ctx, dt, true);
    for (const d of drawables) d.fn();

    this._drawProjectiles(ctx, snap, isDeg, cull);
    this._drawMuzzleFlashes(ctx, dt);
    this._drawLobbed(ctx, snap, isDeg);
    this._drawBushes(ctx, dt, theme, cull, stageNum);
    this._drawDebris(ctx, dt);
    this._drawParticles(ctx, dt, cull);
    this._drawSuperEffects(ctx, dt, false);
    if (drawMe) drawMe();
    if (finale) BF.drawFront(ctx, finale);
    this._drawShockwaves(ctx, dt);
    this._drawImpactSparks(ctx, dt);
    this._drawLightningFx(ctx, dt);
    this._drawHitMarkers(ctx, dt);
    this._drawFloaters(ctx, dt);
    this._drawStormBoundary(ctx, snap);

    ctx.restore();

    // 16:9 와이드 화면 좌우 은은한 시네마틱 비네팅 (중앙 전투 집중!)
    this._drawSideVignette(ctx);

    if (ultFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(0.45, ultFlash * 0.65)})`;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    if (!this.spectateMode && this.stormVignette > 0.02) {
      const v = this.stormVignette * (0.65 + 0.35 * Math.sin(this.time * 7));
      ctx.save();
      ctx.strokeStyle = `rgba(147, 51, 234, ${Math.min(0.55, v * 0.55)})`;
      ctx.lineWidth = 44;
      ctx.strokeRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    if (!this.spectateMode) {
      const mine = (snap.pl || []).find((p) => p.id === this.myPlayerId);
      if (mine && mine.bz) window.Starlight.FX.drawBlitzFrame(ctx, this.width, this.height, mine.bz / 10, this.time);
      this._drawDamageVignette(ctx, snap);
      this._drawOffscreenIndicators(ctx, snap, cam);
      this._drawMinimap(ctx, snap);
    }

    if (this.superFlash > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${Math.min(0.45, this.superFlash * 1.4)})`;
      ctx.lineWidth = 52;
      ctx.strokeRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (this.superHitFlash > 0) {
      ctx.save(); ctx.fillStyle = `rgba(255, 255, 255, ${this.superHitFlash * 2.4})`; ctx.fillRect(0, 0, this.width, this.height); ctx.restore();
    }
    if (this.koWhiteFlash > 0) {
      ctx.save(); ctx.fillStyle = `rgba(255, 252, 235, ${Math.min(0.75, this.koWhiteFlash * 2.4)})`; ctx.fillRect(0, 0, this.width, this.height); ctx.restore();
    }
    if (this.bossSay) window.Starlight.FX.drawSuperCallout(ctx, this.width, this.height, this.bossSay, this._myScreenPos());
    if (this.superCallout && window.Starlight.FX) {
      ctx.save();
      if (this.mapInfo.practice) ctx.translate(this._edgePad().left - 20, 0); // 연습장에서는 안내판에 가리지 않게
      window.Starlight.FX.drawSuperCallout(ctx, this.width, this.height, this.superCallout, this._myScreenPos());
      ctx.restore();
    }
    if (this.superTotal) window.Starlight.FX.drawSuperTotal(ctx, this.width, this.height, this.superTotal);
    if (isTeam && meRow && meRow.el && meRow.rs && this.myFallHold < 0.8) this._drawRespawnNotice(ctx, meRow);
    const waits = meRow && !meRow.el ? mates.filter((p) => p.el && p.dw).map((p) => p.dw) : [];
    if (waits.length) this._drawMateWait(ctx, Math.min(...waits));
    this._drawZoneWin(ctx, snap, dt, meRow);
    if (window.Starlight.FX) {
      window.Starlight.FX.drawStartCountdown(ctx, this.width, this.height, snap.st === 'playing' && this.startCd <= 3 ? this.startCd : 0, this.goTimer);
      this._drawMapTitle(ctx, snap, dt);
    }
  }

  // 거점 점령전: 승부가 난 순간 어느 팀이 몇 대 몇으로 이겼는지 크게 보여 준다
  _drawZoneWin(ctx, snap, dt, me) {
    const tw = snap.tw;
    if (!tw || !tw.w) { this.zoneWinAge = 0; return; }
    const age = this.zoneWinAge = (this.zoneWinAge || 0) + dt;
    const W = this.width, H = this.height;
    const u = Math.min(W / 760, H / 560, 1.5);
    const col = tw.w === 1 ? ['#4aa8f5', '#1f58b8'] : (tw.w === 2 ? ['#ff7a80', '#b8263f'] : ['#8b7bea', '#4a3aa8']);
    const inn = Math.min(1, age / 0.28);
    const pop = inn < 1 ? 1.7 - 0.7 * inn * inn : 1 + Math.max(0, 0.5 - age) * 0.12;
    ctx.save();
    ctx.fillStyle = `rgba(18, 14, 52, ${0.5 * inn})`;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H * 0.47);
    ctx.scale(u, u);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const word = (t, x, y, size, fill, lw = size * 0.24) => {
      ctx.font = `900 ${size}px ${GF}`;
      ctx.lineWidth = lw; ctx.strokeStyle = '#1b1838'; ctx.strokeText(t, x, y);
      ctx.fillStyle = fill; ctx.fillText(t, x, y);
    };
    // 이긴 팀 색 띠
    ctx.save();
    ctx.globalAlpha = inn;
    ctx.scale(pop, pop);
    const ribbon = (g, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-318 - g, -62 - g); ctx.lineTo(318 + g, -62 - g); ctx.lineTo(288 + g, 0); ctx.lineTo(318 + g, 62 + g); ctx.lineTo(-318 - g, 62 + g); ctx.lineTo(-288 - g, 0); ctx.closePath(); ctx.fill(); };
    ctx.translate(0, -62);
    ribbon(9, '#1b1838'); ribbon(5, '#ffc83a');
    const g = ctx.createLinearGradient(0, -62, 0, 62);
    g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
    ribbon(0, g);
    word(tw.w === 3 ? '무승부!' : `${tw.w === 1 ? '파랑 팀' : '빨강 팀'} 승리!`, 0, 3, 74, '#ffffff', 15);
    ctx.restore();
    // 두 팀의 점령도 막대: 가운데 깃발(100%)을 향해 차오른다
    const k = Math.max(0, Math.min(1, (age - 0.35) / 0.6));
    if (k > 0) {
      const e = 1 - (1 - k) * (1 - k);
      ctx.globalAlpha = Math.min(1, k * 3);
      const bar = (dir, v, c) => {
        const w = 236;
        ctx.save();
        ctx.scale(dir, 1);
        ctx.fillStyle = '#1b1838'; ctx.fillRect(-w - 38, 46, w + 10, 40);
        ctx.fillStyle = '#4b4780'; ctx.fillRect(-w - 33, 51, w, 30);
        ctx.fillStyle = c; ctx.fillRect(-w - 33, 51, w * Math.min(1, v / 100) * e, 30);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'; ctx.fillRect(-w - 33, 51, w * Math.min(1, v / 100) * e, 10);
        ctx.restore();
        word(`${Math.round(v * e)}%`, dir * -168, 67, 46, '#ffffff', 11);
      };
      bar(1, tw.b, '#4aa8f5');
      bar(-1, tw.r, '#ff6b78');
      this._drawStarShape(ctx, 0, 66, 5, 27, 13);
      ctx.strokeStyle = '#1b1838'; ctx.lineWidth = 9; ctx.stroke(); ctx.fillStyle = '#ffd84d'; ctx.fill();
      const myTm = me ? me.tm : 0;
      const gap = Math.abs(tw.b - tw.r);
      const why = tw.w === 3 ? '두 팀이 똑같이 점령했어요' : (Math.max(tw.b, tw.r) >= 100 ? '거점을 100% 점령했어요!' : (gap ? `시간 끝! ${gap}% 더 점령했어요` : '점령은 같고, 처치 수에서 앞섰어요'));
      word(myTm && tw.w !== 3 ? `${why} ${myTm === tw.w ? '우리 팀 최고!' : '우리도 잘 싸웠어요!'}` : why, 0, 122, 25, '#ffe58a', 8);
    }
    ctx.restore();
  }

  // 팀전·쇼다운: 세는 동안 이번 지도의 이름과 한 줄 설명
  _drawMapTitle(ctx, snap, dt) {
    const m = this.mapInfo;
    const counting = snap.st === 'playing' && this.startCd > 0;
    if (!m || m.mode === 'boss_raid' || !(counting || this.goTimer > 0)) { this.titleAge = 0; return; }
    this.titleAge = (this.titleAge || 0) + dt;
    const tip = snap.trm ? `이번 판 지형: ${window.Starlight.Terrain.info(snap.trm).name}` : m.tip;
    window.Starlight.FX.drawMapTitle(ctx, this.width, this.height, m.mapName, tip, this.titleAge, counting ? 1 : Math.min(1, this.goTimer / 0.4));
  }

  _drawSideVignette(ctx) {
    if (this.quality < 1 || this.width / Math.max(1, this.height) < 1.45) return; // 느린 기기에서는 꾸밈을 줄인다
    const edgeW = Math.min(130, this.width * 0.085);
    ctx.save();
    const lg = ctx.createLinearGradient(0, 0, edgeW, 0);
    lg.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
    lg.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, edgeW, this.height);

    const rg = ctx.createLinearGradient(this.width, 0, this.width - edgeW, 0);
    rg.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
    rg.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(this.width - edgeW, 0, edgeW, this.height);
    ctx.restore();
  }

  _drawFloor(ctx, theme, stageNum = 1) {
    const { tileSize, cols, rows, worldWidth, worldHeight } = this.mapInfo;
    const Sprites = window.Starlight.Sprites;
    const sheet = window.Starlight.ArenaLook.getTiles(this._look(), stageNum);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * tileSize, y = r * tileSize;
        if (sheet && Sprites.drawTileCell(ctx, sheet, 1, 1, x, y, tileSize, tileSize, 0.08)) {
          if ((r + c) % 2 === 1) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
            ctx.fillRect(x, y, tileSize, tileSize);
          }
          continue;
        }
        ctx.fillStyle = (r + c) % 2 === 0 ? theme.floor[0] : theme.floor[1];
        ctx.fillRect(x, y, tileSize, tileSize);
        if (theme.id === 'dragon' && ((r * 7 + c * 13) % 11 === 0)) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
          ctx.beginPath(); ctx.arc(x + 20, y + 24, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (theme.id === 'lava' && ((r * 3 + c * 11) % 9 === 0)) {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.22)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x + 8, y + 28); ctx.lineTo(x + 26, y + 18); ctx.lineTo(x + 44, y + 30); ctx.stroke();
        }
      }
    }
    if (sheet) window.Starlight.ArenaLook.drawDeco(ctx, this._look(), this.mapInfo, stageNum);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(worldWidth / 2, worldHeight / 2, 180, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(worldWidth / 2, worldHeight / 2, 390, 0, Math.PI * 2); ctx.stroke();
  }

  // 고정 벽(좌하 0,1) + 반투명 사각 접지 그림자 OffscreenCanvas 1회 캐싱!
  _drawFixedWalls(ctx, theme, stageNum = 1) {
    const { tileSize, cols, rows, grid } = this.mapInfo;
    const sheet = window.Starlight.ArenaLook.getTiles(this._look(), stageNum);
    if (sheet) { window.Starlight.ArenaLook.drawWalls(ctx, sheet, this.mapInfo); return; }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== 1) continue;
        const x = c * tileSize, y = r * tileSize;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; this._roundRect(ctx, x + 3, y + 12, tileSize - 2, tileSize - 4, 9); ctx.fill();
        ctx.fillStyle = theme.wallFront; this._roundRect(ctx, x + 2, y + 7, tileSize - 4, tileSize - 6, 9); ctx.fill();
        ctx.fillStyle = theme.wallTop; this._roundRect(ctx, x + 2, y, tileSize - 4, tileSize - 15, 9); ctx.fill();
        ctx.fillStyle = theme.wallTrim; ctx.globalAlpha = theme.id === 'lava' ? 0.65 : 0.35;
        this._roundRect(ctx, x + 8, y + 5, tileSize - 16, 7, 3); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }

  // 파괴 가능한 상자(좌상 0,0) + 반투명 사각 접지 그림자 + 배틀로얄 파워 상자 별 엠블럼 & HP바!
  _drawCrates(ctx, snap, stageNum = 1) {
    const { tileSize } = this.mapInfo;
    const Sprites = window.Starlight.Sprites;
    const sheet = window.Starlight.ArenaLook.getTiles(this._look(), stageNum);
    const isBR = snap && snap.gm === 'br';
    for (const cr of snap.cr || []) {
      const x = cr[0] * tileSize, y = cr[1] * tileSize;
      if (sheet) {
        ctx.fillStyle = 'rgba(4, 9, 20, 0.38)';
        ctx.fillRect(x + 5, y + 9, tileSize - 8, tileSize - 6);
        Sprites.drawTileCell(ctx, sheet, 0, 0, x + 1, y + 1, tileSize - 2, tileSize - 2, 0.08);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.24)'; this._roundRect(ctx, x + 6, y + 13, tileSize - 8, tileSize - 8, 8); ctx.fill();
        ctx.fillStyle = '#92400e'; this._roundRect(ctx, x + 5, y + 9, tileSize - 10, tileSize - 10, 8); ctx.fill();
        ctx.fillStyle = '#f59e0b'; this._roundRect(ctx, x + 5, y + 2, tileSize - 10, tileSize - 17, 8); ctx.fill();
      }
      if (isBR) {
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        this._drawStarShape(ctx, x + tileSize * 0.5, y + tileSize * 0.44, 5, 11, 5);
        ctx.fill();
        ctx.stroke();
      }
      if (isBR || snap.gm === 'team') {
        if (cr.length >= 4 && cr[2] < cr[3]) {
          const bw = tileSize - 10;
          const bx = x + 5;
          const by = y - 8;
          const ratio = Math.max(0, cr[2] / Math.max(1, cr[3]));
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          this._roundRect(ctx, bx - 1, by - 1, bw + 2, 8, 3);
          ctx.fill();
          ctx.fillStyle = '#facc15';
          if (ratio > 0) { this._roundRect(ctx, bx, by, bw * ratio, 6, 2); ctx.fill(); }
        }
      }
    }
  }

  // 보스 공격이 바닥에 닿은 자리(js/boss_impact.js): 장판보다 위, 경고 표시와 캐릭터보다 아래
  _drawSlams(ctx) {
    for (const dc of this.decals) {
      if (dc.slam) window.Starlight.BossImpact.draw(ctx, dc.boss, dc.x, dc.y, dc.slam, dc.maxLife - dc.life);
    }
  }

  _drawDecals(ctx, dt) {
    let w = 0;
    for (let i = 0; i < this.decals.length; i++) {
      const dc = this.decals[i];
      dc.life -= dt;
      if (dc.life <= 0) continue;
      if (dc.slam) {
        this.decals[w++] = dc; // 장판 위에 따로 그린다 (_drawSlams)
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, dc.life / 1.5));
      ctx.fillStyle = dc.c;
      ctx.beginPath(); ctx.ellipse(dc.x, dc.y, dc.r, dc.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      this.decals[w++] = dc;
    }
    this.decals.length = w;
  }

  _drawBushes(ctx, dt, theme, cull, stageNum = 1) {
    for (const [k, wb] of this.bushWobble.entries()) {
      wb.phase += dt * 24;
      wb.amp = Math.max(0, wb.amp - dt * 2.5);
      if (wb.amp <= 0.02) this.bushWobble.delete(k);
    }
    const { tileSize, cols, rows, grid } = this.mapInfo;
    const sway = Math.sin(this.time * 2.2) * 1.6;
    const me = this.myPlayerId ? this.interpPlayers.get(this.myPlayerId) : null;
    const Sprites = window.Starlight.Sprites;
    const sheet = window.Starlight.ArenaLook.getTiles(this._look(), stageNum);
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * tileSize;
      if (cull && (cy < cull.minY || cy > cull.maxY)) continue;
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== 2) continue;
        const x = c * tileSize, y = r * tileSize;
        const cx = x + tileSize * 0.5;
        if (cull && (cx < cull.minX || cx > cull.maxX)) continue;
        const near = !this.spectateMode && me && Math.hypot(me.x - cx, me.y - cy) < 86;
        const wb = this.bushWobble.get(`${c},${r}`);
        const sx = sway + (wb ? Math.sin(wb.phase) * 7 * wb.amp : 0);
        ctx.save();
        ctx.globalAlpha = near ? 0.40 : 0.97;
        if (sheet) {
          ctx.fillStyle = 'rgba(4, 9, 20, 0.34)';
          ctx.fillRect(x + 5, y + 10, tileSize - 10, tileSize - 8);
          Sprites.drawTileCell(ctx, sheet, 1, 0, x - 2 + sx * 0.55, y - 3, tileSize + 4, tileSize + 4, 0.08);
          ctx.restore();
          continue;
        }
        ctx.fillStyle = theme.bushDark; ctx.beginPath(); ctx.arc(cx, cy + 5, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = theme.bushMid;
        ctx.beginPath(); ctx.arc(cx - 10 + sx * 0.6, cy - 2, 16, 0, Math.PI * 2); ctx.arc(cx + 10 + sx * 0.6, cy - 1, 15, 0, Math.PI * 2); ctx.arc(cx + sx, cy - 10, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = theme.bushLight; ctx.beginPath(); ctx.arc(cx - 4 + sx, cy - 10, 8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  // 장판 레이어 엄격 분리: (1) 아군 스킬 영역(좌하 링 ≤0.5) 먼저 → (2) 보스 위험 장판 항상 위 레이어!
  _drawZones(ctx, snap, isDeg) {
    const FX = window.Starlight.FX;
    const zones = snap.zn || [];
    const crowded = zones.length > 6;
    // Pass 1: 아군 스킬 영역. 학생 화면에서는 같은 자리에 겹친 물감일수록 옅게 칠해서 바닥이 물감으로 덮이지 않게 한다
    const laid = [];
    for (const z of zones) {
      if (z.k === 'hazard') continue;
      const under = this.spectateMode ? 0 : laid.filter((o) => Math.hypot(o.x - z.x, o.y - z.y) < z.r * 0.8).length;
      laid.push(z);
      const alpha = (isDeg ? (z.a || 100) / 100 : (z.a ?? 1)) / (1 + under);
      // 쇼다운에서는 남이 깐 물감과 꽃밭에 들어가면 다친다
      const rivalZone = snap.gm === 'br' && !this.spectateMode && z.ow && z.ow !== this.myPlayerId && !this._isMate(z.ow) && (!z.tm || this._isFoe(z));
      if (rivalZone || (snap.gm === 'team' && (this.spectateMode || this._isFoe(z)))) {
        this._drawTeamZone(ctx, z, alpha);
        continue;
      }
      const isOtherAllyZone = (!this.spectateMode && z.ow && z.ow !== this.myPlayerId) || (this.spectateMode && crowded && z.k === 'paint');
      FX.drawTexturedZone(ctx, {
        x: z.x, y: z.y, radius: z.r,
        kind: z.k, style: z.st || '',
        team: 'blue',
        color: z.c, icon: z.ic || '', alpha, bud: (z.bd || 0) / 100,
        simplified: isOtherAllyZone,
        fade: this.spectateMode ? 0 : isOtherAllyZone ? 0.28 : 0.6
      }, this.time);
    }
    // Pass 2: 보스 위험 장판 (항상 아군 장판 위 레이어!)
    for (const z of zones) {
      if (z.k !== 'hazard') continue;
      const alpha = isDeg ? (z.a || 100) / 100 : (z.a ?? 1);
      FX.drawTexturedZone(ctx, {
        x: z.x, y: z.y, radius: z.r,
        kind: z.k, style: z.st || '',
        team: 'red',
        color: z.c, icon: z.ic || '', alpha,
        simplified: false
      }, this.time);
    }
  }

  // 팀전에서 상대 팀이 깔아 둔 영역(교사 화면에서는 두 팀 모두)을 그 팀 색으로 그린다
  _drawTeamZone(ctx, z, alpha) {
    const c = z.tm === 1 ? '56, 189, 248' : '251, 113, 133';
    ctx.save();
    ctx.globalAlpha = alpha;
    const FX = window.Starlight.FX;
    // 어느 편 장판인지는 테두리 대신 팀 색 빛으로 보여 준다. 여러 장이 겹쳐도 캐릭터가 보이도록 학생 화면에서는 옅게 칠한다
    const k = this.spectateMode ? 1 : 0.55;
    FX.softDisc(ctx, z.x, z.y, z.r * 1.14, c, 0.75 * k);
    FX.drawZonePicture(ctx, { x: z.x, y: z.y, radius: z.r, kind: z.k, color: z.c }, this.time, 0.7 * k);
    FX.softDisc(ctx, z.x, z.y, z.r * 1.04, c, 0.42 * k);
    if (this.spectateMode) { ctx.restore(); return; }
    this._text(ctx, '⚠️ 상대 영역', z.x, z.y + 5, '900 13px ' + GF, '#ffffff', 'rgba(15, 23, 42, 0.92)', 4);
    ctx.restore();
  }

  // 보스 위험 예고 장판 (항상 아군 장판 위 레이어! 우하 경고 링 역회전·맥동 + chargeRatio 붉은 원!)
  _drawTelegraphs(ctx, snap, isDeg) {
    const FX = window.Starlight.FX;
    for (const tg of snap.tg || []) {
      const chargeRatio = isDeg ? (tg.p || 0) / 100 : (tg.p || 0);
      FX.drawBossWarningTelegraph(ctx, {
        x: tg.x, y: tg.y, radius: tg.r,
        chargeRatio,
        icon: tg.ic || '⚡'
      }, this.time);
    }
  }

  // 보스별 바닥 공격 모양 (js/floor_attacks.js)
  _drawFloorAttack(ctx, snap) {
    const fa = snap.fa;
    if (!fa) { this.spinT = null; return; }
    if (fa.sp !== undefined) { // 회전 번개는 받은 시간 사이를 이어서 매끄럽게 돌린다
      const now = fa.sp / 100;
      const dt = Math.min(0.1, Math.max(0, this.time - (this.spinAt ?? this.time)));
      this.spinT = this.spinT == null || Math.abs(this.spinT - now) > 0.25 ? now : this.spinT + dt + (now - this.spinT - dt) * 0.12;
      this.spinAt = this.time;
    } else this.spinT = null;
    window.Starlight.FloorAttacks.draw(ctx, { x: fa.x, y: fa.y, style: fa.st, axis: fa.ax, turn: fa.tn, prog: fa.p / 100, fired: !!fa.f, flash: fa.ft / 100, base: fa.bs, arms: fa.ar, spun: this.spinT || 0, beams: fa.bm }, this._floorArea());
  }

  _floorArea() {
    const { tileSize, cols, rows } = this.mapInfo;
    return window.Starlight.FloorAttacks.areaOf(tileSize, cols * tileSize, rows * tileSize);
  }

  // 보스별 돌진 길 (js/boss_charge.js)
  _drawBossCharge(ctx, snap) {
    const ch = snap.b && snap.b.chg;
    if (ch) window.Starlight.BossCharge.draw(ctx, ch, ch.p / 100, this.time);
  }

  _drawAimPreview(ctx, snap, aimInput) {
    const me = (snap.pl || []).find((p) => p.id === this.myPlayerId);
    if (!me || me.tr || me.sb || me.el) return;
    const ip = this.interpPlayers.get(me.id) || me;
    const ch = window.Starlight.getCharacterById(me.ch);
    const far = 1 + (me.rx || 0) / 100; // 긴 팔 카드
    ctx.save(); ctx.translate(ip.x, ip.y);
    // 직접 겨누는 중: fire 공격(하늘색), super 궁극기(노란색, 덜 찼으면 회색), back 떼면 취소(회색)
    const hand = aimInput.hand, bySuper = hand === 'super';
    const idle = hand === 'back' || (bySuper && !(me.sp >= 100));
    ctx.fillStyle = !hand ? 'rgba(16, 20, 52, 0.16)' : idle ? 'rgba(148, 163, 184, 0.22)' : bySuper ? 'rgba(253, 224, 71, 0.34)' : 'rgba(56, 189, 248, 0.34)';
    // 밝은 바닥에서도 보이도록 어두운 선 위에 밝은 선을 겹쳐 긋는다
    const line = () => {
      ctx.strokeStyle = hand ? 'rgba(16, 20, 52, 0.7)' : 'rgba(16, 20, 52, 0.4)'; ctx.lineWidth = hand ? 7 : 5; ctx.stroke();
      ctx.strokeStyle = idle ? 'rgba(203, 213, 225, 0.8)' : hand ? (bySuper ? '#fde047' : '#ffffff') : me.sp >= 100 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(255, 255, 255, 0.8)'; ctx.lineWidth = hand ? 3.5 : 2.5; ctx.stroke();
    };
    window.Starlight.FX.cutArt(ch.id); // 궁극기 얼굴 그림을 미리 불러 둔다
    if (snap.stg >= 6 && snap.b) window.Starlight.FX.cutArt('giant');
    if (me.ss && !bySuper) {
      // 놓일 자리가 바뀌면 부드럽게 옮겨 간다
      const s = this.superSpot || (this.superSpot = { x: me.ss[0], y: me.ss[1] });
      s.x += (me.ss[0] - s.x) * 0.2;
      s.y += (me.ss[1] - s.y) * 0.2;
      window.Starlight.FX.drawSuperSpot(ctx, ch.id, s.x, s.y, ch.id === 'bloom' ? 150 : ch.superRadius, ch.color, this.time);
    } else this.superSpot = null;
    const angle = aimInput.angle;
    if (hand === 'back') {
      ctx.beginPath(); ctx.arc(0, 0, 60, 0, Math.PI * 2); ctx.fill(); line(); // 여기서 떼면 쏘지 않는다
    } else if (bySuper) {
      if (ch.id === 'snow') { ctx.beginPath(); ctx.arc(0, 0, ch.superRadius, 0, Math.PI * 2); ctx.fill(); line(); } // 제자리에 쓴다
      else if (['splash', 'bloom', 'popo', 'volt'].includes(ch.id)) {
        const dist = Math.min(ch.superRange, aimInput.dist || 250);
        const tx = Math.cos(angle) * dist, ty = Math.sin(angle) * dist;
        ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tx, ty); line(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(tx, ty, ch.superRadius, 0, Math.PI * 2); ctx.fill(); line();
      } else {
        ctx.rotate(angle);
        const d = ch.id === 'luna' ? ch.superRange : Math.max(56, this._reach(ip.x, ip.y, angle, ch.superRange)); // 유성만 벽을 지난다
        this._roundRect(ctx, 22, -17, d - 22, 34, 17); ctx.fill(); line();
      }
    } else if (ch.aimType === 'cone') {
      const range = window.Starlight.Supers.reach(ch, snap.gm === 'team') * far;
      // 부채꼴을 여러 갈래로 나누어 벽에 가린 곳은 짧게 그린다
      ctx.beginPath(); ctx.moveTo(0, 0);
      for (let i = 0; i <= 16; i++) {
        const a = angle + ch.aimSpread * (i / 16 - 0.5), d = this._reach(ip.x, ip.y, a, range);
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath(); ctx.fill(); line();
      if (ch.id === 'nabi' && me.sp >= 100 && this._reach(ip.x, ip.y, angle, range) >= range) {
        // 궁극기가 준비되면 빨판이 날아갈 길을 함께 보여 준다
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(Math.cos(angle) * range, Math.sin(angle) * range); const d = this._reach(ip.x, ip.y, angle, ch.superRange); ctx.lineTo(Math.cos(angle) * d, Math.sin(angle) * d); line();
        ctx.setLineDash([]);
      }
    } else if (ch.aimType === 'lob') {
      const dist = Math.max(85, Math.min(ch.attackRange * far, aimInput.dist || 260));
      const tx = Math.cos(angle) * dist, ty = Math.sin(angle) * dist;
      ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(tx * 0.5, ty * 0.5 - 52, tx, ty); line(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tx, ty, ch.aimRadius || 78, 0, Math.PI * 2); ctx.fill(); line();
    } else {
      ctx.rotate(angle);
      const w = ch.aimWidth || 24;
      const d = Math.max(22 + w, this._reach(ip.x, ip.y, angle, ch.attackRange * far));
      this._roundRect(ctx, 22, -w / 2, d - 22, w, w / 2); ctx.fill(); line();
      if (ch.id === 'luna' && me.sp >= 100) {
        // 궁극기가 준비되면 유성이 날아갈 길을 함께 보여 준다
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(ch.attackRange * far, 0); ctx.lineTo(ch.superRange, 0); line();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  // 자동 조준이 겨누는 대상의 발밑 표시. 직접 고른 상대는 노란색, 도와줄 친구는 초록색
  _drawTarget(ctx, t) {
    const at = this.interpPlayers.get(t.id) || (t.id === 'boss' ? this.interpBoss : this.interpMinions.get(Number(t.id.slice(1))) || this.interpMinions.get(t.id.slice(1))) || t;
    const r = t.r + 15 + Math.sin(this.time * 6) * 2;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(this.time * 1.2);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.arc(0, 0, r, a, a + 0.95);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(16, 20, 52, 0.7)'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = t.friend ? '#4ade80' : t.locked ? '#fde047' : '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
  }

  // 내 공격을 서버의 답보다 먼저 보여 준다. 뒤따라 오는 서버의 첫 불빛은 건너뛴다
  showMyShot(charId, angle) {
    const look = {
      splash: ['#7dd3fc', 24], spark: ['#fef08a', 17], bloom: ['#fbcfe8', 21], dash: ['#6ee7b7', 20],
      popo: ['#c4b5fd', 18], volt: ['#fdba74', 21], snow: ['#e3efff', 20], luna: ['#e0e7ff', 22]
    }[charId]; // server/raid_sim.js의 emitMuzzle과 같은 색과 크기. 나비는 불빛이 없다
    const ip = this.interpPlayers.get(this.myPlayerId);
    if (!look || !ip) return;
    this._muzzle(this.myPlayerId, ip.x + Math.cos(angle) * 28, ip.y + Math.sin(angle) * 28, angle, look[0], look[1]);
    this.myShots.push(performance.now());
  }

  _muzzle(pid, x, y, ang, color, size) {
    const isOtherAlly = !this.spectateMode && pid && pid !== this.myPlayerId;
    if (this.muzzleFlashes.length < this.MAX_MUZZLE_FLASHES) {
      this.muzzleFlashes.push({
        x, y, angle: ang, color: color || '#fef08a',
        size: (size || 18) * 1.18, alphaMult: isOtherAlly ? 0.35 : 1, life: 0.145, maxLife: 0.145
      });
    }
    // 공격(Attack): 타겟 방향으로 6~10px 묵직하게 튀어나갔다 복귀하는 런지 모션!
    const ip = pid ? this.interpPlayers.get(pid) : null;
    if (ip) {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      ip.lungeTimer = 0.28;
      ip.lungeDur = 0.28;
      ip.lungeDx = dx;
      ip.lungeDy = dy;
      ip.lungeAmp = (size || 18) >= 26 ? 10 : 9.5;
      ip.attackAnimTimer = Math.max(ip.attackAnimTimer || 0, (size || 18) >= 26 ? 0.72 : 0.54);
      if (dx < -0.1) ip.facingLeft = true;
      else if (dx > 0.1) ip.facingLeft = false;
    }
  }

  // 조준선이 벽이나 상자에 닿기까지의 거리
  _reach(x, y, angle, max) {
    const m = this.mapInfo, crates = this.pred ? this.pred.crates : null;
    if (!m) return max;
    return window.Starlight.Supers.rayLen(x, y, angle, max, m.tileSize, (c, r) => !m.grid[r] || m.grid[r][c] === undefined || m.grid[r][c] === 1 || !!(crates && crates.has(r * m.cols + c)));
  }

  // 브롤스타즈식 수풀 은신 판정 (배틀로얄 학생 화면: 완전 비표시 / 교사 전자칠판: 칠판 컨닝 방지, 타 생존자 135px 접근 시에만 공개!)
  _isPlayerVisible(p, ip, snap, isBR) {
    if (!p || p.el) return false;
    if (!isBR) return true;
    if (!this.spectateMode && (p.id === this.myPlayerId || this._isMate(p.id))) return true;
    const isTeam = !!(snap && snap.gm === 'team');
    if (isTeam && this.myTeam && p.tm === this.myTeam) return true; // 같은 팀은 수풀 속에서도 보인다
    if (!p.ib || p.rv || p.sb || p.tr) return true;
    const px = ip ? ip.x : p.x;
    const py = ip ? ip.y : p.y;
    const revealDist = (window.Starlight.CONFIG && window.Starlight.CONFIG.COMBAT && window.Starlight.CONFIG.COMBAT.BUSH_REVEAL_DIST) || 135;
    if (!this.spectateMode) {
      const meObj = (snap && snap.pl || []).find((x) => x.id === this.myPlayerId);
      const refId = (meObj && !meObj.el) ? this.myPlayerId : this.spectateTargetId;
      if (refId === p.id) return true;
      const viewer = refId ? (this.interpPlayers.get(refId) || (snap && snap.pl || []).find((x) => x.id === refId)) : null;
      if (!viewer) return false;
      return Math.hypot(px - viewer.x, py - viewer.y) <= revealDist;
    }
    for (const o of (snap && snap.pl) || []) {
      if (o.id === p.id || o.el || o.tr || o.sb || (isTeam && o.tm === p.tm)) continue;
      const io = this.interpPlayers.get(o.id) || o;
      if (Math.hypot(px - io.x, py - io.y) <= revealDist) return true;
    }
    return false;
  }

  // 연습장의 허수아비. (0, 0)이 말뚝의 밑동이다
  _drawDummy(ctx, flash) {
    if (!this._dummyArt) this._dummyArt = [false, true].map((white) => {
      const cv = document.createElement('canvas');
      cv.width = 240; cv.height = 280;
      const c = cv.getContext('2d');
      c.scale(2, 2); c.translate(60, 132);
      c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#2a2136'; c.lineWidth = 3.4;
      const shape = (fill, draw) => { c.beginPath(); draw(); c.closePath(); c.fillStyle = fill; c.fill(); c.stroke(); };
      const straw = (x, y, dir) => shape('#ffd766', () => { c.moveTo(x, y - 6); for (let i = 0; i < 4; i++) { c.lineTo(x + dir * 14, y - 9 + i * 6); c.lineTo(x + dir * 8, y - 6 + i * 6); } c.lineTo(x, y + 7); });
      shape('#a8743f', () => c.rect(-5, -40, 10, 40)); // 말뚝
      shape('#a8743f', () => c.rect(-42, -66, 84, 9)); // 가로대
      straw(-40, -62, -1); straw(40, -62, 1);
      shape('#e2574c', () => { c.moveTo(-36, -72); c.lineTo(36, -72); c.lineTo(36, -53); c.lineTo(21, -52); c.lineTo(23, -24); c.lineTo(-23, -24); c.lineTo(-21, -52); c.lineTo(-36, -53); }); // 윗옷
      shape('#ffd766', () => { c.moveTo(-21, -25); for (let i = 0; i < 6; i++) { c.lineTo(-17 + i * 7, -13); c.lineTo(-14 + i * 7, -21); } c.lineTo(21, -25); });
      for (const [q, col] of [[14, '#fff6dc'], [9, '#ff8a2a'], [4, '#fff6dc']]) { c.beginPath(); c.arc(0, -47, q, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.stroke(); } // 과녁
      c.lineWidth = 3.4;
      shape('#f0d9a4', () => c.ellipse(0, -89, 20, 18, 0, 0, 7)); // 머리
      c.fillStyle = '#2a2136';
      for (const x of [-7, 7]) { c.beginPath(); c.arc(x, -90, 3, 0, 7); c.fill(); }
      c.lineWidth = 2.4; c.beginPath(); c.arc(0, -86, 7, 0.3, Math.PI - 0.3); c.stroke();
      c.lineWidth = 3.4;
      shape('#e0a63f', () => c.ellipse(0, -102, 32, 7, 0, 0, 7)); // 밀짚모자
      shape('#f2c14e', () => { c.moveTo(-18, -104); c.quadraticCurveTo(-13, -126, 0, -126); c.quadraticCurveTo(13, -126, 18, -104); });
      if (white) { c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff'; c.fillRect(-60, -132, 120, 140); }
      return cv;
    });
    ctx.drawImage(this._dummyArt[flash ? 1 : 0], -54, -118.800, 108, 126);
  }

  _drawFallenDummy(ctx, fl) {
    const k = Math.min(1, fl.t / 0.35);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (fl.dur - fl.t) / 0.4));
    ctx.translate(fl.x + (fl.tx - fl.x) * k, fl.y + (fl.ty - fl.y) * k + fl.radius);
    ctx.rotate(fl.dir * k * k * 1.45);
    this._drawDummy(ctx, false);
    ctx.restore();
  }

  _drawPlayer(ctx, p, ip, isDeg, isBR = false) {
    const ch = window.Starlight.getCharacterById(p.ch);
    const Sprites = window.Starlight.Sprites;
    const FX = window.Starlight.FX;
    const sheet = Sprites && Sprites.getCharSheet ? Sprites.getCharSheet(p.ch) : null;
    const sheetFlash = Sprites && Sprites.getCharSheetFlash ? Sprites.getCharSheetFlash(p.ch) : null;
    const sprite = Sprites ? Sprites.getChar(p.ch) : null;
    const flashMask = Sprites ? Sprites.getCharFlash(p.ch) : null;
    const animState = (p.tr || p.sb) ? 0 : (ip.animState !== undefined ? ip.animState : (p.an || 0));
    const act = FX && FX.computeActionPoseOverlay ? FX.computeActionPoseOverlay(animState, false, !!sheet, this.time) : { scaleXMult: 1, scaleYMult: 1, offsetX: 0, offsetY: 0, tiltAdd: 0 };
    const isMe = p.id === this.myPlayerId;
    const isMate = this._isMate(p.id);
    const isRival = isBR && !isMe && !isMate && !this.spectateMode && (!p.tm || this._isFoe(p));
    const isOtherAlly = !isRival && !isMe && !this.spectateMode;
    const teamCol = p.tm === 1 ? '#38bdf8' : (p.tm === 2 ? '#fb7185' : isMate ? '#4ade80' : p.du && this.spectateMode ? `hsl(${(p.du * 137) % 360}, 85%, 64%)` : null); // 팀전의 팀 색, 2인 쇼다운의 짝 색
    const r = ch.radius;
    const z = ip.z !== undefined ? ip.z : (p.z || 0);
    const ammoVal = isDeg ? (p.am || 0) / 100 : (p.am || 0);
    const rpVal = isDeg ? (p.rp || 0) / 100 : (p.rp || 0);
    const isHitFlash = (ip.hitFlash > 0) || !!p.hf;

    const bushAlpha = (ip.bushFade !== undefined) ? ip.bushFade : ((p.ib && !p.rv && !p.tr && !p.sb) ? 0.52 : 1);

    ctx.save();
    ctx.translate(ip.x, ip.y);
    ctx.globalAlpha = bushAlpha;

    // 1. 반투명 타원형 접지 그림자
    const sScale = Math.max(0.42, 1 - z / 220);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, r - 2, (r + 5) * sScale, r * 0.56 * sScale, 0, 0, Math.PI * 2); ctx.fill();

    if (p.rg && !p.tr) FX.drawRegenGlow(ctx, r, this.time, isMe);

    // 2. 고대비 팀 구분 링 (내 캐릭터: 고대비 시안색 / 쇼다운 라이벌: 코랄 레드 / 협동 동료: 은은한 보조 링)
    if (isMe) {
      ctx.fillStyle = p.tm === 2 ? 'rgba(251, 113, 133, 0.2)' : 'rgba(34, 211, 238, 0.16)';
      ctx.beginPath(); ctx.ellipse(0, r - 3, r + 8, r * 0.66, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)'; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = teamCol || '#22d3ee'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = p.tm === 2 ? '#ffe4e6' : '#cffafe'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, r - 3, r + 5, r * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (isRival || teamCol) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)'; ctx.lineWidth = 5.5;
      ctx.beginPath(); ctx.ellipse(0, r - 3, r + 6, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = teamCol || '#ff5a5f'; ctx.lineWidth = 3.2; ctx.stroke();
    } else {
      ctx.strokeStyle = this.spectateMode ? (isBR ? 'rgba(250, 204, 21, 0.72)' : 'rgba(56, 189, 248, 0.65)') : 'rgba(125, 211, 252, 0.4)';
      ctx.lineWidth = this.spectateMode ? 2.5 : 2;
      ctx.beginPath(); ctx.ellipse(0, r - 4, r + 5, r * 0.58, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (p.sp >= 100 && !p.tr) {
      ctx.save();
      ctx.globalAlpha = bushAlpha * (isOtherAlly ? 0.42 : 1);
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = isMe ? 4.5 : 3; ctx.setLineDash([10, 7]);
      ctx.beginPath(); ctx.ellipse(0, r - 4, r + 14, r * 0.84, 0, this.time * 4.2, this.time * 4.2 + Math.PI * 2); ctx.stroke(); ctx.restore();
    }

    // 3. 절차적 모션 4종 (대기 0.96~1.04 호흡 / 이동 좌우반전·바운스·±4° 기울기 / 공격 6~10px 런지 / 0.08초 피격 플래시·찌그러짐)
    const pose = FX.computeProceduralPose({
      walkBlend: ip.walkBlend || 0,
      walkPhase: ip.walkPhase || 0,
      facingLeft: !!ip.facingLeft,
      lungeTimer: ip.lungeTimer || 0,
      lungeDur: ip.lungeDur || 0.16,
      lungeDx: ip.lungeDx || 0,
      lungeDy: ip.lungeDy || 0,
      lungeAmp: ip.lungeAmp || 0,
      hitSquash: ip.squash || 0
    }, this.time, { isBoss: false, phaseSeed: ip.phaseSeed || 0 });
    // 달리는 중에는 (쏘면서 달릴 때도) 다리가 움직이는 달리기 시트를 쓴다 (다리가 움직이므로 통통 튐은 줄이고 좌우 기울기는 뺀다)
    const run = (Sprites && Sprites.getMoveSheet) ? Sprites.getMoveSheet(p.ch, animState, ip.legsRun) : null;
    if (run) { pose.walkBob *= 0.4; pose.walkTilt = 0; }
    if (ip.rodAt !== undefined) act.tiltAdd += FX.rodTilt(this.time - ip.rodAt) * (ip.facingLeft ? -1 : 1) * (run ? 0.4 : 1);
    const cell = animState === 3 && ip.hook && ip.hook.ph === 0 ? 2 : animState; // 나비가 겨누는 동안은 빨판이 아직 낚싯대에 달려 있다
    const shiftX = Sprites && Sprites.poseShift ? Sprites.poseShift(p.ch, animState) : 0;

    ctx.save();
    const airScale = z > 0 ? 1 + z / 220 : 1;
    ctx.translate(pose.lungeX + (ip.flinchX || 0), pose.lungeY + (ip.flinchY || 0) - z - (z === 0 && !p.tr && !p.sb ? pose.walkBob : 0));

    if (p.bz) { ctx.save(); ctx.globalAlpha *= bushAlpha; FX.drawBlitzAura(ctx, r, this.time, p.bz / 10, p.id === this.myPlayerId); ctx.restore(); }
    if (p.frb) {
      const fp = 0.5 + 0.5 * Math.sin(this.time * 14);
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${0.14 + fp * 0.1})`;
      ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -4, r + 15 + fp * 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (p.spb) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.ellipse(0, r - 2, r + 15, r * 0.78, 0, this.time * 6, this.time * 6 + Math.PI * 1.4); ctx.stroke();
      ctx.restore();
    }
    if (p.sh || p.bf) {
      const blink = (this.royaleTruce > 3 && p.sh > 30) ? 0.6 : p.sh ? (0.45 + 0.45 * Math.sin(this.time * 16)) : 0.72;
      ctx.save(); ctx.globalAlpha = bushAlpha * blink * (isOtherAlly ? 0.5 : 1);
      ctx.fillStyle = p.bf ? 'rgba(250, 204, 21, 0.22)' : 'rgba(56, 189, 248, 0.26)';
      ctx.strokeStyle = p.bf ? '#fde047' : '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -4, r + 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (p.dm) {
      ctx.save();
      ctx.translate(0, r);
      ctx.rotate((ip.flinchX || 0) * 0.03 + Math.sin(this.time * 2 + (ip.phaseSeed || 0)) * 0.02);
      this._drawDummy(ctx, isHitFlash);
      ctx.restore();
    } else if (sheet) {
      const size = r * 3.45;
      ctx.save();
      ctx.translate(act.offsetX, act.offsetY);
      if (p.tr) FX.applyDownPose(ctx, ip.downT || 0, ip.fallDir, size, this.time);
      else if (!p.sb && z === 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * act.scaleXMult * airScale, pose.scaleY * act.scaleYMult * airScale);
      if (run) Sprites.drawRunFrame(ctx, run, ip.walkPhase, (shiftX - 0.5) * size, -size * 0.67, size, size);
      else Sprites.drawPoseCell(ctx, sheet, cell, (shiftX - 0.5) * size, -size * 0.67, size, size);
      if (isHitFlash && sheetFlash) {
        ctx.globalAlpha = 0.9;
        if (run) Sprites.drawRunFrame(ctx, run, ip.walkPhase, (shiftX - 0.5) * size, -size * 0.67, size, size, true);
        else Sprites.drawPoseCell(ctx, sheetFlash, cell, (shiftX - 0.5) * size, -size * 0.67, size, size);
      }
      ctx.restore();
    } else if (sprite) {
      const size = r * 3.35;
      ctx.save();
      ctx.translate(act.offsetX, act.offsetY);
      if (p.tr) FX.applyDownPose(ctx, ip.downT || 0, ip.fallDir, size, this.time);
      else if (!p.sb && z === 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * act.scaleXMult * airScale, pose.scaleY * act.scaleYMult * airScale);
      ctx.drawImage(sprite, -size / 2, -size * 0.62, size, size);
      if (isHitFlash && flashMask) { ctx.globalAlpha = 0.9; ctx.drawImage(flashMask, -size / 2, -size * 0.62, size, size); }
      ctx.restore();
    } else {
      ctx.save();
      if (!p.tr && !p.sb && z === 0) ctx.rotate(pose.walkTilt);
      ctx.scale(Math.abs(pose.scaleX) * airScale, pose.scaleY * airScale);
      ctx.fillStyle = isHitFlash ? '#fff' : ch.color; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (p.ob !== undefined) { ctx.save(); ctx.globalAlpha *= bushAlpha * (isOtherAlly ? 0.75 : 1); this._drawOrbitStar(ctx, ip, p.ob); ctx.restore(); }
    if (p.pf && !p.tr && !p.sb) { ctx.save(); ctx.globalAlpha *= bushAlpha * (isOtherAlly ? 0.8 : 1); FX.drawPassive(ctx, r, this.time, p.pf); ctx.restore(); }

    if (p.sb) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.34)'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -4, r + 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '900 13px ' + GF; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a'; ctx.textAlign = 'center';
      ctx.strokeText('📖 퀴즈 풀이 중!', 0, -r - 32); ctx.fillStyle = '#fef08a'; ctx.fillText('📖 퀴즈 풀이 중!', 0, -r - 32);
    }

    if (p.gt && !p.sb && !p.tr) { // 답을 낸 직후: 아직 다치지 않는다
      ctx.fillStyle = 'rgba(253, 224, 71, 0.26)'; ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -4, r + 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    const bubble = p.tr ? Math.max(0, Math.min(1, ((ip.downT || 0) - 0.4) / 0.2)) : 0; // 쓰러진 다음에 거품이 감싼다
    if (bubble > 0) {
      ctx.globalAlpha *= bubble;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.5)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -4, (r + 16) * (0.6 + 0.4 * bubble), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const need = p.rn || 2; // 구하는 데 걸리는 시간(초). 자주 갇히면 서버가 늘려 보낸다
      const cry = isMe && this.quizOn && !(p.qc > 0) ? '퀴즈(Q)를 맞히면 바로 탈출!' : p.rn ? `🆘 구해줘! ${Math.max(1, Math.ceil(need - rpVal))}초` : '🆘 구해줘!';
      if (rpVal > 0) {
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, -4, r + 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, rpVal / need)); ctx.stroke();
      }
      ctx.font = '900 13px ' + GF; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a'; ctx.textAlign = 'center';
      ctx.strokeText(cry, 0, -r - 30); ctx.fillStyle = isMe ? '#fde047' : '#fff'; ctx.fillText(cry, 0, -r - 30);
    }
    ctx.restore();

    // 4. 다이제틱 오버헤드 바 (주연: 선명·노란 ▼ 마커 / 쇼다운 파워 스타 ⭐ 배지 / 동료 AI: 크기·투명도 낮춤)
    if (!p.tr) {
      ctx.globalAlpha = bushAlpha * (isOtherAlly ? (teamCol ? 0.88 : 0.92) : (this.spectateMode ? 0.9 : 1));
      const barW = isMe ? 58 : (isOtherAlly ? 40 : 50);
      const barH = isMe ? 9.5 : (isOtherAlly ? 6.5 : 8);
      const barY = -r - (p.dm ? 82 : 32) - z; // 허수아비는 모자 위에
      ctx.textAlign = 'center';
      const nameAlpha = ctx.globalAlpha;
      if (isOtherAlly && !isMate) ctx.globalAlpha *= 0.5; // 친구들의 이름은 흐리게 해서 내 캐릭터를 가리지 않게 한다
      this._text(ctx, isMate ? `짝 ${p.n}` : p.du && this.spectateMode ? `${p.du}팀 ${p.n}` : p.n, 0, barY - 5, isMe ? '900 13.5px ' + GF : (isOtherAlly ? '700 12px sans-serif' : '700 11px sans-serif'),
        isMe ? '#fef08a' : ((teamCol ? p.tm === 2 : isRival) ? '#fecdd3' : '#e0f2fe'), 'rgba(15, 23, 42, 0.92)', isMe ? 4 : 2.6);

      const titleOff = p.tl ? 14 : 0;
      if (p.tl) {
        this._text(ctx, `✦ ${p.tl}`, 0, barY - 19, '800 10px sans-serif', '#fde68a', 'rgba(15, 23, 42, 0.92)', 3);
      }
      ctx.globalAlpha = nameAlpha;

      if (p.qk >= 2) {
        ctx.save();
        ctx.font = '900 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.strokeText(`🔥${p.qk}`, barW / 2 + 5, barY + 8);
        ctx.fillStyle = '#fb923c';
        ctx.fillText(`🔥${p.qk}`, barW / 2 + 5, barY + 8);
        ctx.restore();
      }

      const starNum = p.ps || p.gs || 0; // 쇼다운 파워 스타, 또는 팀전에서 들고 있는 별
      const hasStars = starNum > 0;
      if (hasStars) {
        const pillW = 44;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        this._roundRect(ctx, -pillW / 2, barY - 35 - titleOff, pillW, 17, 8.5);
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 11.5px sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(`⭐ ${starNum}`, 0, barY - 22.5 - titleOff);
      }

      // 처치 대결에서 왕관을 쓴 사람: 머리 위에 왕관과 현상금을 크게 보여 준다
      if (p.kg) {
        const cy = barY - 34 - titleOff + Math.sin(this.time * 4) * 2;
        ctx.save();
        ctx.globalAlpha = bushAlpha;
        this._drawCrown(ctx, -12, cy, 1);
        ctx.font = '900 17px ' + GF; ctx.textAlign = 'left'; ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)'; ctx.fillStyle = '#fde047';
        ctx.strokeText(`+${p.kg}`, 7, cy + 7); ctx.fillText(`+${p.kg}`, 7, cy + 7);
        ctx.restore();
      }

      // 감정 표현
      if (p.em) {
        if (ip.em !== p.em) { ip.em = p.em; ip.emAt = this.time; }
        const s = this.spectateMode ? 74 : 60;
        window.Starlight.Emotes.draw(ctx, p.em, s * 0.9, barY - s * 0.5, s, this.time - ip.emAt);
      } else ip.em = 0;

      // 오늘의 별. 왕관이나 별 개수가 있으면 그 위에 얹는다
      const todayY = barY - titleOff - (p.kg ? 65 : (hasStars ? 51 : 32));
      if (p.td) {
        ctx.save();
        ctx.globalAlpha = bushAlpha;
        this._drawTodayStar(ctx, 0, todayY);
        ctx.restore();
      }

      // 내 캐릭터(나) 머리 위 위아래로 움직이는 노란 역삼각형 마커 (▼)
      // 내 캐릭터(나)가 배틀로얄 수풀에 은신 중일 때 직관적인 은신 배지 표시!
      if (isMe && isBR && p.ib && !p.rv && !p.sb) {
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = 'rgba(20, 83, 45, 0.90)';
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 2;
        this._roundRect(ctx, -32, r + 10, 64, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 10.5px sans-serif';
        ctx.fillStyle = '#dcfce7';
        ctx.textAlign = 'center';
        ctx.fillText('🌿 은신 중', 0, r + 22.5);
        ctx.restore();
      }
      if (isMe) {
        const bounce = Math.sin(this.time * 6.5) * 4.5;
        const myY = (p.td ? todayY - 32 : (p.kg ? barY - 69 - titleOff : (hasStars ? barY - 53 - titleOff : barY - 35 - titleOff))) + bounce;
        ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, myY + 10); ctx.lineTo(-9, myY - 4); ctx.lineTo(9, myY - 4); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath(); ctx.moveTo(0, myY + 5); ctx.lineTo(-4.5, myY - 2); ctx.lineTo(4.5, myY - 2); ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#0f172a'; this._roundRect(ctx, -barW / 2 - 1, barY, barW + 2, barH, 3.5); ctx.fill();
      const lagR = Math.max(0, Math.min(1, (ip.displayHp ?? p.hp) / Math.max(1, p.mhp)));
      const hpR = Math.max(0, p.hp / Math.max(1, p.mhp));
      if (lagR > hpR) { ctx.fillStyle = '#fef08a'; this._roundRect(ctx, -barW / 2, barY + 1, barW * lagR, barH - 2, 2.5); ctx.fill(); }
      ctx.fillStyle = teamCol && !isMe ? teamCol : isRival ? '#ff5a5f' : (hpR < 0.35 ? '#f59e0b' : (isMe ? '#22c55e' : '#38bdf8'));
      if (hpR > 0) { this._roundRect(ctx, -barW / 2, barY + 1, barW * hpR, barH - 2, 2.5); ctx.fill(); }

      if (isMe) {
        const slots = p.am4 ? 4 : 3; // 네 번째 탄 카드
        const slotW = (barW - (slots - 1) * 2) / slots;
        for (let i = 0; i < slots; i++) {
          const fill = Math.max(0, Math.min(1, ammoVal - i));
          ctx.fillStyle = this.emptyFlash > 0 ? '#ef4444' : 'rgba(15, 23, 42, 0.88)'; ctx.fillRect(-barW / 2 + i * (slotW + 2), barY + barH + 2, slotW, 5);
          ctx.fillStyle = fill >= 1 ? '#fb923c' : '#fde68a'; ctx.fillRect(-barW / 2 + i * (slotW + 2), barY + barH + 2, slotW * fill, 5);
        }
      }
    }

    ctx.restore();
  }

  _drawBoss(ctx, b, x, y, snap, defeatTimer, isDeg) {
    const spec = b.spec;
    const Sprites = window.Starlight.Sprites;
    const FX = window.Starlight.FX;
    const Art = window.Starlight.BossArt;
    const art = Art ? Art.get(spec.id) : null; // 자세 그림 묶음 (불러오기 전에는 아래의 한 장 그림을 쓴다)
    const sheet = Sprites && Sprites.getBossSheet ? Sprites.getBossSheet(spec.id) : null;
    const sheetFlash = Sprites && Sprites.getBossSheetFlash ? Sprites.getBossSheetFlash(spec.id) : null;
    const sprite = Sprites ? Sprites.getBoss(spec.id) : null;
    const flashMask = Sprites ? Sprites.getBossFlash(spec.id) : null;
    const stunSec = isDeg ? (b.st || 0) / 10 : (b.st || 0);
    const isDefeating = defeatTimer > 0 && !snap.dc;
    const BF = window.Starlight.BossFinale;
    const defT = this.koT || 0;
    const defProg = isDefeating ? BF.swell(defT) : 0;
    const shiver = isDefeating ? BF.jitter(defT) : 0;
    const jx = (Math.random() - 0.5) * shiver + this.bossFlinchX;
    const jy = (Math.random() - 0.5) * shiver + this.bossFlinchY;
    const isHitFlash = this.bossHitFlash > 0 || !!b.hf;
    const ib = this.interpBoss || {};
    const animState = stunSec > 0
      ? 0
      : (typeof b.an === 'number' ? b.an : (ib.animState || ((ib.walkBlend || 0) > 0.14 ? 1 : 0)));
    const act = FX && FX.computeActionPoseOverlay ? FX.computeActionPoseOverlay(animState, true, !!sheet, this.time) : { scaleXMult: 1, scaleYMult: 1, offsetX: 0, offsetY: 0, tiltAdd: 0 };
    const pose = FX.computeProceduralPose({
      walkBlend: ib.walkBlend || 0,
      walkPhase: ib.walkPhase || 0,
      facingLeft: ib.facingLeft !== undefined ? ib.facingLeft : true,
      lungeTimer: ib.lungeTimer || 0,
      lungeDur: ib.lungeDur || 0.16,
      lungeDx: ib.lungeDx || 0,
      lungeDy: ib.lungeDy || 0,
      lungeAmp: ib.lungeAmp || 0,
      hitSquash: this.bossSquash || 0
    }, this.time, { isBoss: true, phaseSeed: 0.7 });

    ctx.save(); ctx.translate(x + jx, y + jy);
    // 1. 반투명 타원형 접지 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(0, b.r + 10, b.r + 20, 25, 0, 0, Math.PI * 2); ctx.fill();

    // 2. 보스 고대비 코랄 레드(#ff5a5f) 구분 링 (모든 페이즈 상시 표시!)
    if (!isDefeating) {
      ctx.fillStyle = 'rgba(255, 90, 95, 0.14)';
      ctx.beginPath(); ctx.ellipse(0, b.r + 6, b.r + 17, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.76)'; ctx.lineWidth = 8.5; ctx.stroke();
      ctx.strokeStyle = '#ff5a5f'; ctx.lineWidth = 4.5; ctx.stroke();
    }

    // 3~5단계 보스 2페이즈(HP 50% 이하) 발밑 반투명 오라 원 (무블러 경량 렌더!)
    if (b.ph >= 2 && spec.phase2Aura && !isDefeating && FX) {
      FX.drawBossPhase2Aura(ctx, b.r, spec.phase2Aura, this.time);
    }

    // 보스 공격 예고(WINDUP) 시 발밑 충전 글로우 링!
    if (animState === 2 && !isDefeating && FX && FX.drawBossWindupGlow) {
      FX.drawBossWindupGlow(ctx, b.r, spec.strokeColor || '#facc15', this.time);
    }

    if (b.ph >= 3 && !isDefeating) {
      const rp = 0.5 + 0.5 * Math.sin(this.time * 8);
      ctx.strokeStyle = `rgba(255, 90, 95, ${0.48 + rp * 0.42})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.ellipse(0, b.r + 6, b.r + 25 + rp * 8, 32, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // 3. 절차적 모션 4종 적용
    const lungeX = isDefeating ? 0 : pose.lungeX;
    const lungeY = isDefeating ? 0 : pose.lungeY;
    const walkBob = (art || isDefeating || stunSec > 0) ? 0 : pose.walkBob;
    const lift = isDefeating ? 0 : window.Starlight.BossCharge.liftAt(b.chg, x, y);
    ctx.translate(lungeX, lungeY - walkBob - lift);

    if (art) {
      Art.draw(ctx, art, {
        r: b.r, x, y, time: this.time, state: animState, walk: ib.walkBlend || 0, left: pose.scaleX < 0,
        stun: stunSec > 0, dash: !!(b.chg && b.chg.ph === 'dash'), quiz: snap.st === 'global_quiz', ult: (snap.uf || 0) > 0, lift,
        defeat: isDefeating ? defProg : null, squash: isDefeating ? [1, 1] : [pose.hitScaleX, pose.hitScaleY],
        flash: isDefeating ? BF.flash(defT) : (isHitFlash ? 0.5 : 0) // 새 그림이 하얗게 덮이지 않게 반만
      });
    } else if (sheet) {
      const size = b.r * 3.55 * (isDefeating ? (1 + defProg * 0.22) : 1);
      ctx.save();
      ctx.translate(isDefeating ? 0 : act.offsetX, isDefeating ? 0 : act.offsetY);
      if (!isDefeating && stunSec <= 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * (isDefeating ? 1 : act.scaleXMult), pose.scaleY * (isDefeating ? 1 : act.scaleYMult));
      Sprites.drawPoseCell(ctx, sheet, isDefeating ? 3 : animState, -size / 2, -size * 0.62, size, size);
      if ((isHitFlash || isDefeating) && sheetFlash) { ctx.globalAlpha = isDefeating ? BF.flash(defT) : 0.9; Sprites.drawPoseCell(ctx, sheetFlash, isDefeating ? 3 : animState, -size / 2, -size * 0.62, size, size); }
      ctx.restore();
    } else if (sprite) {
      const size = b.r * 3.45 * (isDefeating ? (1 + defProg * 0.22) : 1);
      ctx.save();
      ctx.translate(isDefeating ? 0 : act.offsetX, isDefeating ? 0 : act.offsetY);
      if (!isDefeating && stunSec <= 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * (isDefeating ? 1 : act.scaleXMult), pose.scaleY * (isDefeating ? 1 : act.scaleYMult));
      ctx.drawImage(sprite, -size / 2, -size * 0.56, size, size);
      if ((isHitFlash || isDefeating) && flashMask) { ctx.globalAlpha = isDefeating ? BF.flash(defT) : 0.9; ctx.drawImage(flashMask, -size / 2, -size * 0.56, size, size); }
      ctx.restore();
    } else {
      ctx.save();
      if (!isDefeating && stunSec <= 0) ctx.rotate(pose.walkTilt);
      ctx.scale(Math.abs(pose.scaleX), pose.scaleY);
      ctx.fillStyle = (isHitFlash || isDefeating) ? '#fff' : spec.bodyColor; ctx.strokeStyle = spec.strokeColor; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (stunSec > 0) {
      ctx.font = '900 14px ' + GF; ctx.lineWidth = 4; ctx.strokeStyle = '#020617'; ctx.textAlign = 'center';
      const stunY = art ? Art.topOf(art, b.r) - 12 : -b.r - 44;
      ctx.strokeText(`💫 기절 ${stunSec.toFixed(1)}s`, 0, stunY);
      ctx.fillStyle = '#4ade80'; ctx.fillText(`💫 기절 ${stunSec.toFixed(1)}s`, 0, stunY);
    }
    ctx.restore();
  }

  _drawMinion(ctx, m, im) {
    const hf = (im.hitFlash > 0) || !!m.hf;
    const sq = Math.max(0, Math.min(1, (im.hitSquashTimer || 0) / 0.08));
    ctx.save(); ctx.translate(im.x, im.y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, m.r, m.r + 3, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 90, 95, 0.72)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, m.r - 1, m.r + 4, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.scale(1 + sq * 0.15, 1 - sq * 0.15);
    ctx.fillStyle = hf ? '#fff' : m.c; ctx.strokeStyle = m.s || '#e9d5ff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.arc(-10, 4, 10, 0, Math.PI * 2); ctx.arc(10, 4, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(-5, -2, 3, 0, Math.PI * 2); ctx.arc(5, -2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    const ratio = Math.max(0, m.hp / Math.max(1, m.mhp));
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-16, -m.r - 11, 32, 5);
    ctx.fillStyle = '#f43f5e'; ctx.fillRect(-15, -m.r - 10, 30 * ratio, 3);
    ctx.restore();
  }

  // 스파크 레이저: 스냅샷 사이의 방향과 길이를 부드럽게 잇고, 꺼질 때는 잠깐 가늘어지며 사라진다
  _updateBeam(cur, p, isDeg, dt) {
    if (p.bm) {
      const a = this._angToRad(p.bm[0], isDeg);
      if (!cur.beam || cur.beam.fade < 1) cur.beam = { a, len: p.bm[1], age: 0, fade: 1 };
      const b = cur.beam;
      const k = 1 - Math.exp(-20 * dt);
      const d = Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a));
      b.a += d * k;
      b.len += (p.bm[1] - b.len) * (p.bm[1] < b.len ? 1 : k); // 벽에 막히면 바로 짧아진다
      b.age += dt;
      cur.superAnimTimer = Math.max(cur.superAnimTimer || 0, 0.1);
      if (Math.abs(Math.cos(b.a)) > 0.1) cur.facingLeft = Math.cos(b.a) < 0;
      if (p.id === this.myPlayerId) this.shake = Math.max(this.shake, 3);
    } else if (cur.beam) {
      cur.beam.fade -= dt / 0.12;
      if (cur.beam.fade <= 0) cur.beam = null;
    }
  }

  // 나비의 빨판: 날아가는 동안은 스냅샷 사이를 이어서 움직인다
  _updateHook(cur, p, isDeg, dt) {
    if (!p.hk) { cur.hook = null; return; }
    const [ph, deg, x, y, friend] = p.hk;
    const a = this._angToRad(deg, isDeg);
    let h = cur.hook;
    if (!h || h.ph > ph) h = cur.hook = { ph, a, x: cur.x, y: cur.y };
    if (ph === 0) { h.x = cur.x; h.y = cur.y; }
    else {
      const k = 1 - Math.exp(-26 * dt);
      h.x += (x - h.x) * k;
      h.y += (y - h.y) * k;
    }
    h.ph = ph; h.a = a; h.friend = friend;
    // 던진 뒤 바로 휘둘렀으면 던지는 자세로 되돌리지 않는다
    if (!(this.time - (cur.rodAt ?? -9) < 0.5)) cur.superAnimTimer = Math.max(cur.superAnimTimer || 0, 0.1);
    if (ph < 2 && Math.abs(Math.cos(a)) > 0.1) cur.facingLeft = Math.cos(a) < 0;
  }

  // 화면에서 상대 편이 쏜 것으로 보여 줄지
  _isShotFoe(snap, p) {
    const isTeam = snap.gm === 'team';
    if (this.spectateMode) return isTeam && p.tm === 2;
    return p.id !== this.myPlayerId && !this._isMate(p.id) && (snap.gm === 'br' || (isTeam && this._isFoe(p)));
  }

  _drawHooks(ctx, snap) {
    for (const p of snap.pl || []) {
      const ip = p.hk && p.hk[0] > 0 && !p.el ? this.interpPlayers.get(p.id) : null;
      if (!ip || !ip.hook) continue;
      const foe = this._isShotFoe(snap, p);
      const base = { x: ip.x, y: ip.y, r: window.Starlight.getCharacterById(p.ch).radius, facingLeft: ip.facingLeft, alpha: p.id === this.myPlayerId || foe || this.spectateMode ? 1 : 0.6 };
      const f = ip.hook.friend ? this.interpPlayers.get(ip.hook.friend) : null;
      if (f) window.Starlight.FX.drawHookLine(ctx, Object.assign({}, base, { tx: f.x, ty: f.y, stuck: true }));
      window.Starlight.FX.drawHookLine(ctx, Object.assign({}, base, { tx: ip.hook.x, ty: ip.hook.y, angle: ip.hook.ph === 1 ? ip.hook.a : undefined, stuck: ip.hook.ph === 2 }));
    }
  }

  _drawBeams(ctx, snap) {
    const isTeam = snap.gm === 'team';
    const isBR = snap.gm === 'br';
    for (const p of snap.pl || []) {
      const ip = this.interpPlayers.get(p.id);
      if (!ip || !ip.beam || p.el) continue;
      const mine = p.id === this.myPlayerId;
      const foe = this.spectateMode ? isTeam && p.tm === 2 : !mine && !this._isMate(p.id) && (isBR || (isTeam && this._isFoe(p)));
      window.Starlight.FX.drawBeam(ctx, {
        x: ip.x, y: ip.y, angle: ip.beam.a, len: ip.beam.len, age: ip.beam.age, fade: ip.beam.fade,
        isEnemy: foe, alpha: mine || foe || this.spectateMode ? 1 : 0.4
      }, this.time);
    }
  }

  _drawProjectiles(ctx, snap, isDeg, cull) {
    const FX = window.Starlight.FX;
    this._drawBeams(ctx, snap);
    this._drawHooks(ctx, snap);
    const list = snap.pr || [];
    const heavyCrowd = list.length > 24;
    const isBR = snap && snap.gm === 'br';
    for (const p of list) {
      const ipr = p.id ? this.interpProjectiles.get(p.id) : null;
      const px = ipr ? ipr.x : p.x;
      const py = ipr ? ipr.y : p.y;
      if (cull && (px < cull.minX || px > cull.maxX || py < cull.minY || py > cull.maxY)) continue;

      const isTeam = snap.gm === 'team';
      const foeShot = isTeam && this._isFoe(p);
      const isAlly = isTeam ? !foeShot && !this.spectateMode : isBR ? this._isMate(p.ow) : p.tm === 1;
      const isMine = p.ow === this.myPlayerId;
      // 동료 탄막 단순화 (배틀로얄에서는 라이벌 탄환 시인성 100% 유지!)
      const simplified = isAlly && ((!this.spectateMode && !isMine) || (this.spectateMode && heavyCrowd && p.sh !== 'laser'));
      const alpha = simplified ? 0.35 : (isAlly && this.spectateMode ? 0.62 : 1);
      const isEnemy = isTeam ? foeShot : isBR ? (!this.spectateMode && !isMine && !isAlly) : !isAlly;
      if (isTeam && !isMine) {
        // 어느 팀 탄인지 바닥의 색 그림자로 구분한다
        ctx.fillStyle = p.tm === 2 ? 'rgba(251, 113, 133, 0.34)' : 'rgba(56, 189, 248, 0.34)';
        ctx.beginPath(); ctx.arc(px, py, p.r + (foeShot || this.spectateMode ? 9 : 5), 0, Math.PI * 2); ctx.fill();
      }
      FX.drawStyledProjectile(ctx, {
        x: px, y: py, angle: this._angToRad(p.a, isDeg), radius: p.r,
        color: p.c, glow: p.g, shape: p.sh,
        isEnemy, alpha, simplified,
        prog: isDeg ? (p.pg || 0) / 100 : (p.pg ?? 0.4)
      }, this.time);
    }
  }

  _drawPickups(ctx, snap) {
    const FX = window.Starlight.FX;
    if (snap.fw) FX.drawFeverLanding(ctx, snap.fw[1], snap.fw[2], snap.fw[0] / 10, this.time);
    for (const pk of snap.pk || []) {
      if (pk.k === 'fever_star') { FX.drawFeverItem(ctx, pk.x, pk.y, this.time); continue; }
      if (pk.k === 'star_blitz') {
        ctx.save();
        if (pk.l < 4 && Math.sin(this.time * 12) > 0) ctx.globalAlpha = 0.5;
        FX.drawBlitzItem(ctx, pk.x, pk.y, this.time);
        ctx.restore();
        continue;
      }
      const bob = Math.sin(this.time * 4.4 + pk.x * 0.05) * 5;
      if (pk.k === 'star') {
        const sp = 0.5 + 0.5 * Math.sin(this.time * 5 + pk.x);
        ctx.save();
        ctx.translate(pk.x, pk.y);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.26)';
        ctx.beginPath(); ctx.arc(0, 2, 21 + sp * 5, 0, Math.PI * 2); ctx.fill();
        ctx.translate(0, -4 + bob * 0.7);
        ctx.rotate(Math.sin(this.time * 2.6 + pk.y) * 0.22);
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
        ctx.fillStyle = '#facc15'; this._drawStarShape(ctx, 0, 0, 5, 17, 8); ctx.stroke(); ctx.fill();
        ctx.fillStyle = '#fef9c3'; this._drawStarShape(ctx, -1, -2, 5, 8, 4); ctx.fill();
        ctx.restore();
        continue;
      }
      const isPowerStar = pk.k === 'power_star';
      const isHeal = pk.k === 'heal_berry';
      const col = isPowerStar ? '#facc15' : (isHeal ? '#4ade80' : '#facc15');
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.8);
      const blink = pk.l < 4 && Math.floor(this.time * 10) % 2 === 0;
      ctx.save();
      ctx.globalAlpha = blink ? 0.45 : 1;
      ctx.translate(pk.x, pk.y);
      if (isPowerStar) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.beginPath(); ctx.arc(0, 2, 22 + pulse * 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 2, 19 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
        ctx.save();
        ctx.translate(0, -4 + bob);
        ctx.rotate(Math.sin(this.time * 3.2) * 0.2);
        ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
        this._roundRect(ctx, -14, -14, 28, 28, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde047'; this._drawStarShape(ctx, 0, 0, 5, 11, 5); ctx.fill();
        ctx.fillStyle = '#ffffff'; this._drawStarShape(ctx, 0, 0, 5, 5, 2.5); ctx.fill();
        ctx.restore();
        this._text(ctx, '파워 +1', 0, 24, '900 10.5px sans-serif', '#fef08a', '#0f172a', 3);
        ctx.restore();
        continue;
      }
      const itemStyles = {
        heal_berry:    { col: '#4ade80', bg: 'rgba(34, 197, 94, 0.24)',  icon: '❤️', lbl: '회복 열매', txt: '#bbf7d0' },
        super_star:    { col: '#facc15', bg: 'rgba(250, 204, 21, 0.25)', icon: '⚡', lbl: '궁극기 별', txt: '#fef08a' },
        speed_boots:   { col: '#38bdf8', bg: 'rgba(56, 189, 248, 0.26)', icon: '⚡', lbl: '질주 부츠', txt: '#bae6fd' },
        golden_shield: { col: '#facc15', bg: 'rgba(250, 204, 21, 0.26)', icon: '🛡️', lbl: '황금 방패', txt: '#fef08a' },
        power_fury:    { col: '#fb7185', bg: 'rgba(244, 63, 94, 0.26)',  icon: '🔥', lbl: '광폭 물약', txt: '#fecdd3' }
      };
      const st = itemStyles[pk.k] || itemStyles.super_star;
      ctx.fillStyle = st.bg;
      ctx.beginPath(); ctx.arc(0, 4, 24 + pulse * 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = st.col; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 4, 22 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'; ctx.strokeStyle = st.col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -4 + bob, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      this._text(ctx, st.icon, 0, 3 + bob, '18px sans-serif', st.txt, '', 0);
      this._text(ctx, st.lbl, 0, 30, '900 11px sans-serif', st.txt, '#0f172a', 3);
      ctx.restore();
    }
  }

  _drawDamageVignette(ctx, snap) {
    const me = (snap.pl || []).find((p) => p.id === this.myPlayerId);
    const lowHp = me && !me.tr && !me.el && (me.hp / Math.max(1, me.mhp)) <= 0.28;
    const lowA = lowHp ? (0.3 + 0.25 * Math.sin(this.time * 5)) : 0;
    const strength = Math.max(this.hitVignette * 0.8, lowA);
    if (strength > 0.02) window.Starlight.ArenaLook.drawHurtEdge(ctx, this.width, this.height, strength);
  }

  _drawLobbed(ctx, snap, isDeg) {
    const FX = window.Starlight.FX;
    for (const lb of snap.lb || []) {
      const isOtherAlly = !this.spectateMode && lb.ow && lb.ow !== this.myPlayerId && !(snap.gm === 'team' && this._isFoe(lb));
      FX.drawStyledLobbed(ctx, {
        sx: lb.sx, sy: lb.sy, tx: lb.tx, ty: lb.ty,
        p: isDeg ? (lb.p || 0) / 100 : (lb.p || 0),
        ah: lb.ah, r: lb.r, c: lb.c, k: lb.k, king: lb.kg,
        alphaMult: isOtherAlly ? 0.42 : 1
      }, this.time);
    }
  }

  _drawDebris(ctx, dt) {
    let w = 0;
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) continue;
      d.x += d.vx * dt; d.y += d.vy * dt; d.vz -= 520 * dt; d.z += d.vz * dt;
      if (d.z < 0) { d.z = 0; d.vz = Math.abs(d.vz) * 0.4; d.vx *= 0.68; d.vy *= 0.68; }
      d.rot += d.vrot * dt;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, d.life / 0.35));
      ctx.translate(d.x, d.y - d.z); ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      if (d.shape === 'star') {
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (Math.PI * k) / 5;
          const r = k % 2 === 0 ? 9 : 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
      } else if (d.shape === 'crystal') {
        ctx.beginPath(); ctx.moveTo(d.w * 0.75, 0); ctx.lineTo(0, -d.h * 0.65); ctx.lineTo(-d.w * 0.75, 0); ctx.lineTo(0, d.h * 0.65); ctx.closePath(); ctx.fill();
      } else if (d.shape === 'confetti') {
        ctx.scale(1, Math.cos(d.rot * 2) * 0.8 + 0.25);
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      } else {
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      }
      ctx.restore();
      this.debris[w++] = d;
    }
    this.debris.length = w;
  }

  // under: 캐릭터 아래에 까는 우리 편 효과를 그릴 차례인지
  _drawSuperEffects(ctx, dt, under) {
    const FX = window.Starlight.FX;
    let w = 0;
    for (let i = 0; i < this.superFx.length; i++) {
      const fx = this.superFx[i];
      if (!!fx.under !== under) { this.superFx[w++] = fx; continue; }
      fx.life -= dt;
      if (fx.life <= 0) continue;
      if (FX) FX.drawSuperEffect(ctx, fx, this.time);
      this.superFx[w++] = fx;
    }
    this.superFx.length = w;
  }

  _drawParticles(ctx, dt, cull) {
    let w = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (this._particlePool.length < this.MAX_PARTICLES) this._particlePool.push(p);
        continue;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
      this.particles[w++] = p;
      if (cull && (p.x < cull.minX || p.x > cull.maxX || p.y < cull.minY || p.y > cull.maxY)) continue;

      const a = Math.max(0, p.life / p.maxLife);
      ctx.save(); ctx.globalAlpha = a;
      if (p.kind === 'plus') {
        ctx.fillStyle = '#4ade80'; ctx.strokeStyle = '#052e16'; ctx.lineWidth = 2.5; ctx.font = '900 15px ' + GF; ctx.textAlign = 'center';
        ctx.strokeText('+', p.x, p.y); ctx.fillText('+', p.x, p.y);
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
      } else {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    this.particles.length = w;
  }

  _drawShockwaves(ctx, dt) {
    let w = 0;
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) continue;
      const prog = 1 - Math.max(0, sw.life / sw.maxLife);
      const ease = 1 - Math.pow(1 - prog, 3);
      const r = 6 + (sw.maxR - 6) * ease;
      const alpha = Math.max(0, 1 - prog) * (sw.alphaMult ?? 1);
      ctx.save();
      if (prog < 0.35) {
        ctx.globalAlpha = (1 - prog / 0.35) * 0.4 * (sw.alphaMult ?? 1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(sw.x, sw.y, r * 0.65, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1.2, sw.lineWidth * (1 - prog * 0.72));
      ctx.beginPath(); ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = alpha * 0.75;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, sw.lineWidth * 0.38 * (1 - prog * 0.7));
      ctx.beginPath(); ctx.arc(sw.x, sw.y, r * 0.88, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      this.shockwaves[w++] = sw;
    }
    this.shockwaves.length = w;
  }

  _drawMuzzleFlashes(ctx, dt) {
    let w = 0;
    for (let i = 0; i < this.muzzleFlashes.length; i++) {
      const mf = this.muzzleFlashes[i];
      mf.life -= dt;
      if (mf.life <= 0) continue;
      const t = Math.max(0, mf.life / mf.maxLife);
      const s = mf.size * (0.65 + 0.55 * t);
      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.globalAlpha = t * 0.92 * (mf.alphaMult ?? 1);
      ctx.fillStyle = mf.color;
      ctx.beginPath();
      ctx.moveTo(s * 1.35, 0); ctx.lineTo(0, -s * 0.52); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(0, s * 0.52);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(s * 0.25, 0, s * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      this.muzzleFlashes[w++] = mf;
    }
    this.muzzleFlashes.length = w;
  }

  // vfx_sheet.png 좌상(0,0) 타격 스파크 (0.2초간 랜덤 각도 확대·페이드아웃!)
  _drawImpactSparks(ctx, dt) {
    const FX = window.Starlight.FX;
    let w = 0;
    for (let i = 0; i < this.impactSparks.length; i++) {
      const sp = this.impactSparks[i];
      sp.life -= dt;
      if (sp.life <= 0) continue;
      FX.drawVfxHitSpark(ctx, sp);
      this.impactSparks[w++] = sp;
    }
    this.impactSparks.length = w;
  }

  // vfx_sheet.png 우상(1,0) 번개 이펙트 (번개 공격·패턴 적중 시!)
  _drawLightningFx(ctx, dt) {
    const FX = window.Starlight.FX;
    let w = 0;
    for (let i = 0; i < this.lightningFx.length; i++) {
      const lt = this.lightningFx[i];
      lt.life -= dt;
      if (lt.life <= 0) continue;
      FX.drawVfxLightning(ctx, lt);
      this.lightningFx[w++] = lt;
    }
    this.lightningFx.length = w;
  }

  _drawHitMarkers(ctx, dt) {
    let w = 0;
    for (let i = 0; i < this.hitMarkers.length; i++) {
      const hm = this.hitMarkers[i];
      hm.life -= dt;
      if (hm.life <= 0) continue;
      const a = Math.max(0, hm.life / hm.maxLife);
      const s = 10 + (1 - a) * 6;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(hm.x, hm.y); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-s, -s); ctx.lineTo(-4, -4); ctx.moveTo(s, -s); ctx.lineTo(4, -4);
      ctx.moveTo(-s, s); ctx.lineTo(-4, 4); ctx.moveTo(s, s); ctx.lineTo(4, 4);
      ctx.stroke(); ctx.restore();
      this.hitMarkers[w++] = hm;
    }
    this.hitMarkers.length = w;
  }

  _drawFloaters(ctx, dt) {
    let w = 0;
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        if (this._floaterPool.length < this.MAX_FLOATERS) this._floaterPool.push(f);
        continue;
      }
      f.x += (f.vx || 0) * dt;
      f.y += (f.vy !== undefined ? f.vy : -32) * dt;
      if (f.gravity) f.vy += f.gravity * dt;
      if (f.healOf) {
        const ip = this.interpPlayers.get(f.healOf);
        if (ip) { f.x = ip.x + 34; f.y = ip.y - 14; }
        if (!this._healSeen(f.healOf)) { this.floaters[w++] = f; continue; }
      }
      const prog = 1 - Math.max(0, f.life / f.maxLife);
      const pop = prog < 0.16 ? (f.healOf ? 1.2 - (prog / 0.16) * 0.2 : 1.48 - (prog / 0.16) * 0.48) : 1.0;
      const alpha = (prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1) * (f.alphaMult ?? 1);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      this._text(ctx, f.text, 0, 0, `900 ${f.size || 15}px ${GF}`, f.color, 'rgba(15, 23, 42, 0.92)', f.isBig ? 4.5 : 3.5, f.healOf ? 'left' : 'center');
      ctx.restore();
      this.floaters[w++] = f;
    }
    this.floaters.length = w;
  }

  _drawStormBoundary(ctx, snap) {
    const si = snap.si || 0;
    if (si < 6) return;
    const { worldWidth, worldHeight, tileSize } = this.mapInfo;
    if (window.Starlight.FX && window.Starlight.FX.drawPoisonCloudBoundary) {
      window.Starlight.FX.drawPoisonCloudBoundary(ctx, worldWidth, worldHeight, si, this.time, tileSize, this.spectateMode ? null : this.interpPlayers.get(this.myPlayerId));
    }
  }

  _drawOffscreenIndicators(ctx, snap, cam) {
    const targets = [];
    if (snap.b && !snap.b.dead) {
      targets.push({ x: snap.b.x, y: snap.b.y, color: '#c084fc', icon: snap.b.spec.emoji });
    }
    for (const p of snap.pl || []) {
      if (p.tr && p.id !== this.myPlayerId) {
        targets.push({ x: p.x, y: p.y, color: '#38bdf8', icon: '🆘' });
      }
    }
    if (snap && snap.gm === 'br' && !this.spectateMode && this.myPlayerId) {
      for (const p of snap.pl || []) if (!p.el && this._isMate(p.id)) targets.push({ x: p.x, y: p.y, color: '#4ade80', icon: '짝' });
      const me = this.interpPlayers.get(this.myPlayerId);
      const { worldWidth, worldHeight, tileSize } = this.mapInfo;
      if (me) {
        const si = snap.si || 0;
        if (si > 14 && tileSize + si < Math.min(worldWidth, worldHeight) / 2) { // 다 닫히면 안전한 곳이 없다
          const edge = tileSize + si + 110;
          if (me.x < edge || me.x > worldWidth - edge || me.y < edge || me.y > worldHeight - edge) {
            targets.push({ x: worldWidth / 2, y: worldHeight / 2, color: '#a3e635', icon: '🛡️' });
          }
        }
        let bestPk = null;
        let bestD = 560;
        for (const pk of snap.pk || []) {
          if (pk.k === 'fever_star') continue;
          const d = Math.hypot(pk.x - me.x, pk.y - me.y);
          if (d < bestD) { bestD = d; bestPk = pk; }
        }
        if (bestPk) {
          const pkMeta = {
            power_star: { c: '#facc15', i: '⭐' },
            speed_boots: { c: '#38bdf8', i: '⚡' },
            golden_shield: { c: '#fde047', i: '🛡️' },
            power_fury: { c: '#fb7185', i: '🔥' },
            star_blitz: { c: '#fde047', i: '💫' },
            heal_berry: { c: '#4ade80', i: '❤️' }
          }[bestPk.k] || { c: '#facc15', i: '⭐' };
          targets.push({ x: bestPk.x, y: bestPk.y, color: pkMeta.c, icon: pkMeta.i });
        }
      }
    }
    const feverStar = (snap.pk || []).find((pk) => pk.k === 'fever_star') || (snap.fw && { x: snap.fw[1], y: snap.fw[2] });
    if (feverStar) {
      targets.push({ x: feverStar.x, y: feverStar.y, color: '#fde047', icon: '🌟' });
    } else if (snap.gm === 'team' && snap.tw && snap.tw.k === 'star') {
      targets.push({ x: this.mapInfo.worldWidth / 2, y: this.mapInfo.worldHeight / 2, color: '#fde047', icon: '⭐' });
      if (snap.tw.ct && snap.tw.ct !== this.myTeam) {
        // 상대가 곧 이긴다: 별을 가장 많이 든 상대를 가리킨다
        let top = null;
        for (const p of snap.pl || []) if (p.tm === snap.tw.ct && !p.el && (p.gs || 0) > (top ? top.gs : 0)) top = p;
        if (top) targets.push({ x: top.x, y: top.y, color: top.tm === 2 ? '#fb7185' : '#38bdf8', icon: '🎯' });
      }
    }
    if (snap.tw && snap.tw.zn && !this.spectateMode) {
      // 우리 팀이 아직 다 채우지 못한 가장 가까운 거점을 가리킨다
      const me = this.interpPlayers.get(this.myPlayerId);
      const mine = this.myTeam === 2 ? 4 : 3;
      const open = snap.tw.zn.filter((z) => z[mine] < 100);
      const inside = me && snap.tw.zn.some((z) => Math.hypot(z[0] - me.x, z[1] - me.y) <= z[2]);
      if (me && open.length && !inside) {
        const z = open.reduce((a, o) => (Math.hypot(o[0] - me.x, o[1] - me.y) < Math.hypot(a[0] - me.x, a[1] - me.y) ? o : a));
        targets.push({ x: z[0], y: z[1], color: '#c7d2fe', icon: '🚩' });
      }
    }
    if (snap.tw && snap.tw.k === 'kill' && !this.spectateMode) {
      // 상대 팀에 왕관이 있으면 가장 가까운 왕관 쪽을 가리킨다
      const me = this.interpPlayers.get(this.myPlayerId);
      let king = null;
      let kingD = Infinity;
      for (const p of snap.pl || []) {
        if (!p.kg || p.tm === this.myTeam || !me) continue;
        const d = Math.hypot(p.x - me.x, p.y - me.y);
        if (d < kingD) { kingD = d; king = p; }
      }
      if (king) targets.push({ x: king.x, y: king.y, color: '#facc15', icon: '👑' });
    }
    const pad = 42;
    for (const t of targets) {
      const sx = (t.x - cam.centerX) * cam.zoom + this.width / 2;
      const sy = (t.y - cam.centerY) * cam.zoom + this.height / 2;
      if (sx >= 24 && sx <= this.width - 24 && sy >= 24 && sy <= this.height - 24) continue;
      const cx = this.width / 2, cy = this.height / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const cos = Math.cos(ang), sin = Math.sin(ang);
      const scale = Math.min(Math.abs(cos) > 0.001 ? (this.width / 2 - pad) / Math.abs(cos) : 9999, Math.abs(sin) > 0.001 ? (this.height / 2 - pad) / Math.abs(sin) : 9999);
      ctx.save(); ctx.translate(cx + cos * scale, cy + sin * scale);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)'; ctx.strokeStyle = t.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.rotate(ang); ctx.fillStyle = t.color;
      ctx.beginPath(); ctx.moveTo(29, 0); ctx.lineTo(19, -8); ctx.lineTo(19, 8); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.icon, 0, 1);
      ctx.restore();
    }
  }

  _edgePad() {
    if (this.spectateMode || !this.mapInfo) return { left: 0, right: 0, top: 0, bottom: 0 };
    const k = this._uiScale();
    return { left: this.mapInfo.practice ? 345 * k : 0, right: this.width >= 560 ? 128 * k : 0, top: 34 * k, bottom: 72 * k };
  }

  // 화면 크기에 따른 배율. css/battle.css의 --u와 같은 값이다
  _uiScale() { return Math.max(0.72, Math.min(1.5, Math.min(this.width / 1366, this.height / 650))); }

  _minimapRect() {
    const k = this.spectateMode ? 1 : this._uiScale();
    const mw = Math.round(156 * k);
    const mh = Math.round((this.mapInfo.worldHeight / this.mapInfo.worldWidth) * mw);
    return { k, mw, mh, mx: this.width - mw - Math.round(14 * k), my: Math.round(80 * k) };
  }

  // 순위판을 미니맵 바로 아래에 붙이기 위한 위치 (welcome 전 리사이즈 시 null 안전 처리)
  minimapBottom() {
    if (!this.mapInfo) return 0;
    const { mh, my } = this._minimapRect();
    return my + mh;
  }

  _drawMinimap(ctx, snap) {
    if (this.width < 560) return;
    const { worldWidth, worldHeight, tileSize } = this.mapInfo;
    const { k, mw, mh, mx, my } = this._minimapRect();
    const isBR = snap && snap.gm === 'br';
    ctx.save();
    ctx.fillStyle = 'rgba(36, 37, 82, 0.86)';
    this._roundRect(ctx, mx, my, mw, mh, 9 * k); ctx.fill();
    ctx.strokeStyle = '#2a2136'; ctx.lineWidth = 7 * k; ctx.stroke();
    ctx.strokeStyle = '#f2ab2e'; ctx.lineWidth = 2.4 * k; ctx.stroke();
    const sx = mw / worldWidth, sy = mh / worldHeight;
    if ((snap.si || 0) > 8) {
      const ins = Math.min(tileSize + snap.si, Math.min(worldWidth, worldHeight) / 2);
      ctx.strokeStyle = 'rgba(200, 150, 255, 0.95)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(mx + ins * sx, my + ins * sy, Math.max(6, (worldWidth - ins * 2) * sx), Math.max(6, (worldHeight - ins * 2) * sy));
    }
    for (const z of (snap.tw && snap.tw.zn) || []) {
      ctx.fillStyle = z[5] === 1 || z[5] === 4 ? 'rgba(47, 156, 244, 0.6)' : (z[5] === 2 || z[5] === 5 ? 'rgba(251, 91, 116, 0.6)' : 'rgba(233, 230, 255, 0.4)');
      ctx.beginPath(); ctx.arc(mx + z[0] * sx, my + z[1] * sy, z[2] * sx, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = z[5] === 3 ? '#fde047' : '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    if (isBR && snap.cr && snap.cr.length > 0) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
      for (const cr of snap.cr) {
        const cx = (cr[0] + 0.5) * tileSize;
        const cy = (cr[1] + 0.5) * tileSize;
        ctx.fillRect(mx + cx * sx - 1.2, my + cy * sy - 1.2, 2.4, 2.4);
      }
    }
    const pkColMap = { power_star: '#facc15', speed_boots: '#38bdf8', golden_shield: '#fde047', power_fury: '#fb7185', heal_berry: '#4ade80', super_star: '#facc15' };
    if (snap.fw) window.Starlight.FX.drawMinimapLanding(ctx, mx + snap.fw[1] * sx, my + snap.fw[2] * sy, performance.now() / 1000);
    for (const pk of snap.pk || []) {
      if (pk.k === 'fever_star' || pk.k === 'star_blitz') {
        this._drawStarShape(ctx, mx + pk.x * sx, my + pk.y * sy, 5, pk.k === 'fever_star' ? 9 : 6, pk.k === 'fever_star' ? 4.5 : 3);
        ctx.fillStyle = '#fef08a'; ctx.fill(); ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 1.5; ctx.stroke();
        continue;
      }
      ctx.fillStyle = pkColMap[pk.k] || '#facc15';
      ctx.beginPath(); ctx.arc(mx + pk.x * sx, my + pk.y * sy, pk.k === 'power_star' ? 2.3 : 2.8, 0, Math.PI * 2); ctx.fill();
    }
    if (snap.b && !snap.b.dead) {
      ctx.fillStyle = '#a855f7'; ctx.beginPath(); ctx.arc(mx + snap.b.x * sx, my + snap.b.y * sy, 6, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of snap.pl || []) {
      if (p.el) continue;
      if (p.kg) {
        // 왕관은 숨어도 지도에 보인다
        const mine = p.id === this.myPlayerId;
        this._drawCrown(ctx, mx + p.x * sx, my + p.y * sy - (mine ? 7 * k : 0), 0.42 * k);
        if (!mine) continue;
      }
      const ip = this.interpPlayers.get(p.id) || p;
      if (!this._isPlayerVisible(p, ip, snap, snap.gm !== 'raid')) continue;
      const isMe = p.id === this.myPlayerId;
      ctx.fillStyle = p.tr ? '#fb7185' : (p.sb ? '#facc15' : (isMe ? '#fef08a' : this._isMate(p.id) ? '#4ade80' : ((isBR || p.tm === 2) ? '#ff5a5f' : '#38bdf8')));
      ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, isMe ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawStarShape(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
};

// ===== 거점 점령전: 점수판의 경주 막대와 결과 창 (학생 화면과 선생님 화면이 함께 쓴다) =====
window.Starlight.ZoneUi = (() => {
  const NAME = { 1: '파랑 팀', 2: '빨강 팀' };
  // 점수판 아래 막대와 '누가 몇 % 앞서는지'. my: 내 팀 번호(없으면 0)
  function race(board, tw, my) {
    const on = tw.k === 'zone';
    const key = on ? `${tw.b}|${tw.r}|${tw.w || 0}|${my}|${tw.zn.map((z) => z[5]).join('')}` : 'off';
    if (board.dataset.race === key) return;
    board.dataset.race = key;
    board.classList.toggle('zone', on);
    if (!on) return;
    let box = board.querySelector('.tm-race');
    if (!box) {
      board.insertAdjacentHTML('beforeend', '<div class="tm-race"><div class="tr-half b"><i></i></div><svg class="sl-ico" aria-hidden="true"><use href="#i-flag"/></svg><div class="tr-half r"><i></i></div></div><div class="tm-lead"></div>');
      box = board.querySelector('.tm-race');
    }
    box.querySelector('.b i').style.width = `${Math.min(100, tw.b)}%`;
    box.querySelector('.r i').style.width = `${Math.min(100, tw.r)}%`;
    box.classList.toggle('go-b', tw.zn.some((z) => z[5] === 1));
    box.classList.toggle('go-r', tw.zn.some((z) => z[5] === 2));
    const d = tw.b - tw.r;
    const lead = tw.w ? (tw.w === 3 ? 0 : tw.w) : (d > 0 ? 1 : (d < 0 ? 2 : 0));
    const who = !my ? NAME[lead] : (lead === my ? '우리 팀' : '상대 팀');
    const text = board.querySelector('.tm-lead');
    text.textContent = tw.w
      ? (lead ? `${NAME[lead]} 승리!` : '무승부!')
      : (lead ? `${who}이 ${Math.abs(d)}% 앞서요!` : (tw.b ? '지금은 동점이에요!' : '거점을 먼저 차지해요!'));
    text.dataset.t = lead;
    board.classList.toggle('lead-b', lead === 1);
    board.classList.toggle('lead-r', lead === 2);
  }
  // 결과 창: 두 팀의 점령도와 승패를 나란히
  function result(r, my) {
    const side = (t, name) => {
      const win = r.winner === t;
      const v = r.scores[t];
      return `<div class="rz ${t}${win ? ' win' : ''}"><span>${name}${my === t ? '<small>우리 팀</small>' : ''}</span><b>${v}%</b><u><i style="width:${Math.min(100, v)}%"></i></u><em>${r.winner === 'draw' ? '무승부' : (win ? '승리!' : '아쉬워요')}</em></div>`;
    };
    return `<div class="res-zone">${side('blue', '파랑 팀')}${side('red', '빨강 팀')}</div>`;
  }
  function reason(r) {
    const gap = Math.abs(r.scores.blue - r.scores.red);
    const team = r.winner === 'blue' ? '파랑 팀' : '빨강 팀';
    if (r.winner === 'draw') return '두 팀이 끝까지 똑같이 점령했어요!';
    if (r.why === 'goal' || Math.max(r.scores.blue, r.scores.red) >= 100) return `${team}이 거점을 100% 점령해서 이겼어요!`;
    const when = r.why === 'over' ? '연장전 끝에' : (r.why === 'stop' ? '경기를 마칠 때' : '시간이 끝났을 때');
    return gap ? `${when} ${team}이 ${gap}% 더 점령해서 이겼어요!` : `점령도가 같아서 처치 수가 많은 ${team}이 이겼어요!`;
  }
  return { race, result, reason };
})();
