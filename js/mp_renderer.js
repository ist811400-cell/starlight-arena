// 별빛 아레나 — 30인 동시접속 60fps 최적화 멀티플레이 Canvas 렌더러
// (OffscreenCanvas 정적 캐싱 · DPR 1.25 상한 · 무블러 · 오브젝트 풀링 · 클라이언트 보간 · 동료 단순화 0.35 · 150ms 보스 대미지 합산)
window.Starlight = window.Starlight || {};

// 게임용 글꼴 (css/font.css에서 불러온다. 없는 화면에서는 기본 글꼴로 나온다)
const GF = "'Starlight Jua', sans-serif";

window.Starlight.MPRenderer = class MPRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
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
    this.superCallout = null;
    this.superTotal = null; // 방금 쓴 내 필살기의 피해·회복 합계
    this.superBest = 0;
    this._castRec = null;
    this.myTeam = 0;        // 팀전에서 내 팀 (1 파랑, 2 빨강)
    this.cameraZoom = 1.0;
    this.kickX = 0;
    this.kickY = 0;
    this.shake = 0;
    this.bossFlinchX = 0;
    this.bossFlinchY = 0;
    this.bossSquashTimer = 0;
    this.bossSquash = 0;
    this.bossHitFlash = 0;
    this.prevDefeatClimax = 0;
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

    this.resize();
  }

  // 새 경기가 시작되면 필살기 최고 기록을 지운다
  resetMatch() {
    this.superTotal = null;
    this.superBest = 0;
    this._castRec = null;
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
      this.camera.x = info.worldWidth / 2;
      this.camera.y = info.worldHeight / 2;
    }
  }

  resize() {
    // 4K 전자칠판 GPU 과부하 방지: devicePixelRatio 최대 1.25 제한!
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const rect = this.canvas.parentElement
      ? this.canvas.parentElement.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };
    this.width = Math.max(300, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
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
          size: 13, isBig: false, isDmg: true, alphaMult: this.spectateMode ? 0.85 : 0.62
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
      star_dragon: { id: 'dragon', outerBg: '#0f0724', floor: ['#1e1142', '#170d36'], wallFront: '#311042', wallTop: '#6b21a8', wallTrim: '#facc15', bushDark: '#1e3a8a', bushMid: '#3b82f6', bushLight: '#93c5fd' }
    };
    return themes[id] || themes.slime;
  }

  // 스테이지/테마/타일시트 변경 시 바닥 타일 + 고정 벽을 OffscreenCanvas에 1회만 미리 그려 캐싱!
  _ensureStaticLayer(theme, stageNum = 1) {
    if (!this.mapInfo) return null;
    const { worldWidth, worldHeight } = this.mapInfo;
    const tv = window.Starlight.Sprites ? window.Starlight.Sprites.getTileSheetVersion() : 0;
    const key = `${theme.id}:${stageNum}:${tv}:${worldWidth}x${worldHeight}`;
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
      g.addColorStop(0, `rgba(${c}, 0.42)`);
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
    const rate = mag > 0.05 ? 30 : 40;
    while (left > 0.0001) {
      const dt = Math.min(0.02, left);
      left -= dt;
      const k = 1 - Math.exp(-rate * dt);
      pr.vx += (mx * pr.speed - pr.vx) * k;
      pr.vy += (my * pr.speed - pr.vy) * k;
      if (Math.hypot(pr.vx, pr.vy) < 2 && mag < 0.05) { pr.vx = 0; pr.vy = 0; }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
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
    const free = me && snap.st === 'playing' && !(snap.cd > 0) && !(snap.df > 0)
      && !me.tr && !me.sb && !me.el && !me.fm && me.ak > 0 && me.sv > 0;
    if (!free) { this.pred = null; return; }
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
    this.superHitCd = 0.4;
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
        this._spawnFloater(ev.x, ev.y, ev.t, ev.c || '#fff', { isBig: !!ev.bg });
      } else if (ev.k === 'cast') {
        if (this.spectateMode || ev.to !== this.myPlayerId) continue;
        if (!this._castRec || this._castRec.id !== ev.id) this._castRec = { id: ev.id, best: this.superBest };
        this.superTotal = window.Starlight.FX.feedSuperTotal(this.superTotal, ev.id, ev.d, ev.h, ev.n, this._castRec.best);
        this.superBest = Math.max(this.superBest, ev.d, ev.h);
      } else if (ev.k === 'mf') {
        const ang = this._angToRad(ev.a, degFlag);
        const isOtherAlly = !this.spectateMode && ev.pid && ev.pid !== this.myPlayerId;
        if (this.muzzleFlashes.length < this.MAX_MUZZLE_FLASHES) {
          this.muzzleFlashes.push({
            x: ev.x, y: ev.y, angle: ang, color: ev.c || '#fef08a',
            size: (ev.s || 18) * 1.18, alphaMult: isOtherAlly ? 0.35 : 1, life: 0.145, maxLife: 0.145
          });
        }
        // 공격(Attack): 타겟 방향으로 6~10px 묵직하게 튀어나갔다 복귀하는 런지 모션!
        const ip = ev.pid ? this.interpPlayers.get(ev.pid) : null;
        if (ip) {
          const dx = Math.cos(ang), dy = Math.sin(ang);
          ip.lungeTimer = 0.28;
          ip.lungeDur = 0.28;
          ip.lungeDx = dx;
          ip.lungeDy = dy;
          ip.lungeAmp = (ev.s || 18) >= 26 ? 10 : 9.5;
          ip.attackAnimTimer = Math.max(ip.attackAnimTimer || 0, (ev.s || 18) >= 26 ? 0.72 : 0.54);
          if (dx < -0.1) ip.facingLeft = true;
          else if (dx > 0.1) ip.facingLeft = false;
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
        this.decals.push({ x: ev.x, y: ev.y, r: ev.r || 42, c: 'rgba(15, 23, 42, 0.36)', life: 7, maxLife: 7 });
        if (window.Starlight.FX.pixelFxSheet('slam')) {
          const life = window.Starlight.FX.pixelFxDur('slam');
          this.decals.push({ x: ev.x, y: ev.y + (ev.sl ? 40 : 0), slam: ev.sl || (ev.r || 42) / 0.72, life, maxLife: life }); // 그을음은 공격 범위의 0.72배
        }
        if (this.shockwaves.length < this.MAX_SHOCKWAVES) {
          this.shockwaves.push({ x: ev.x, y: ev.y, maxR: (ev.r || 42) * 1.4, color: '#fde047', life: 0.3, maxLife: 0.3, lineWidth: 6 });
        }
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
        const vis = ev.gp === this.myPlayerId || this.spectateMode ? 1 : 0.5;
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
            } else {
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
          sip.superAnimTimer = Math.max(sip.superAnimTimer || 0, 0.78);
          const sc = Math.cos(ang);
          if (sc < -0.1) sip.facingLeft = true;
          else if (sc > 0.1) sip.facingLeft = false;
        }
        const supAlpha = (ev.pid === this.myPlayerId || this.spectateMode) ? 1 : 0.45;
        if (this.superFx.length < this.MAX_SUPER_FX) {
          this.superFx.push({ kind: 'cast_burst', x: ev.x, y: ev.y, color: ev.c, accent: ev.ac, alphaMult: supAlpha, life: 0.48, maxLife: 0.48 });
          if (ev.ch === 'spark') {
            this.superFx.push({ kind: 'mega_cannon_muzzle', x: ev.x + Math.cos(ang) * 20, y: ev.y + Math.sin(ang) * 20, angle: ang, alphaMult: supAlpha, life: 0.44, maxLife: 0.44 });
          } else if (ev.ch === 'dash') {
            this.superFx.push({ kind: 'wind_slashes', x: ev.x, y: ev.y, angle: ang, alphaMult: supAlpha, life: 0.46, maxLife: 0.46 });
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
        }
      } else if (ev.k === 'fall') {
        const ip = this.interpPlayers.get(ev.pid);
        const facingLeft = !!(ip && ip.facingLeft);
        const x = ip ? ip.x : ev.x;
        const y = ip ? ip.y : ev.y;
        this.fallen.push({
          x, y, tx: x + (ev.tx - ev.x), ty: y + (ev.ty - ev.y),
          charId: ev.ch, radius: window.Starlight.getCharacterById(ev.ch).radius,
          dir: ev.d || (facingLeft ? 1 : -1), facingLeft, t: 0, dur: window.Starlight.FX.fallDur(), landed: false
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
        const supAlpha = (!ev.pid || ev.pid === this.myPlayerId || this.spectateMode) ? 1 : 0.45;
        if (this.superFx.length < this.MAX_SUPER_FX) {
          const life = ev.fk === 'bloom_mandala' ? window.Starlight.FX.fxLife('bloom', 0.62) : 0.62;
          this.superFx.push({ kind: ev.fk, x: ev.x, y: ev.y, radius: ev.r || 120, color: ev.c || '#38bdf8', alphaMult: supAlpha, life, maxLife: life });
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
      } else if (ev.k === 'shards') {
        this.shake = Math.max(this.shake, 11);
        this._spawnShards(ev.x, ev.y, ev.st, ev.n || 8);
      } else if (ev.k === 'ko') {
        this.koWhiteFlash = 0.4;
        this.shake = 24;
        this.cameraZoom = 1.46;
        this.superFx.push({ kind: 'boss_ko_burst', x: ev.x, y: ev.y, life: 1.15, maxLife: 1.15 });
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
      dragon: ['#a855f7', '#facc15', '#ec4899']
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
    const cam = this._getCameraOrigin();
    return {
      x: (sx - this.width / 2) / cam.zoom + cam.centerX,
      y: (sy - this.height / 2) / cam.zoom + cam.centerY
    };
  }

  _getWidescreenZoom() {
    if (this.spectateMode) return 1.0;
    return (this.width / Math.max(1, this.height)) >= 1.55 ? 1.08 : 1.0;
  }

  _getCameraOrigin() {
    const ww = this.mapInfo ? this.mapInfo.worldWidth : 1792;
    const wh = this.mapInfo ? this.mapInfo.worldHeight : 1344;
    const brZoom = (!this.spectateMode && this.mapInfo && this.mapInfo.mode && this.mapInfo.mode !== 'boss_raid') ? 1.06 : 1.0;
    const zoom = (this.cameraZoom || 1) * this._getWidescreenZoom() * brZoom;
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
    if (this.shake > 0.2) {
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

    // 16.7Hz 스냅샷 -> 60fps 부드러운 선형 보간(Lerp) 계수
    const lerpRate = Math.min(1, dt * 15);
    const projLerp = Math.min(1, dt * 22);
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
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);

    // 1) 플레이어 선형 보간 + 절차적 모션 상태 갱신
    const isBR = !!(snap && snap.gm === 'br');
    const isTeam = !!(snap && snap.gm === 'team');
    const pvp = isBR || isTeam; // 학생끼리 겨루는 모드
    const meRow = this.spectateMode ? null : (snap.pl || []).find((p) => p.id === this.myPlayerId);
    this.myTeam = isTeam && meRow ? meRow.tm : 0;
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
        if (moved > 0.35 && !p.tr && !p.sb) {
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
        ir = { n: rb.n, fire: 0, flash: 0, age: 0, left: Math.cos(this._angToRad(rb.a, isDeg)) < 0 };
        this.interpRobots.set(rb.id, ir);
      }
      ir.age += dt;
      if (ir.fire > 0) ir.fire -= dt;
      if (ir.flash > 0) ir.flash -= dt;
      if (rb.n !== ir.n) {
        ir.n = rb.n;
        ir.fire = 0.16;
        const c = Math.cos(this._angToRad(rb.a, isDeg));
        if (Math.abs(c) > 0.1) ir.left = c < 0;
      }
    }
    for (const id of this.interpRobots.keys()) if (!seenRobots.has(id)) this.interpRobots.delete(id);

    // 4) 투사체 속도 외삽 + 부드러운 스프링 보간 (16.7Hz 스냅샷에서도 60fps 매끄럽고 뚝뚝 끊김 없는 탄환 비행!)
    const seenProjs = new Set();
    for (const pr of snap.pr || []) {
      if (!pr.id) continue;
      seenProjs.add(pr.id);
      let ipr = this.interpProjectiles.get(pr.id);
      if (!ipr || Math.hypot(pr.x - ipr.x, pr.y - ipr.y) > 260) {
        ipr = { x: pr.x, y: pr.y, lastSx: pr.x, lastSy: pr.y, vx: 0, vy: 0 };
        this.interpProjectiles.set(pr.id, ipr);
      } else {
        if (pr.x !== ipr.lastSx || pr.y !== ipr.lastSy) {
          ipr.vx = (pr.x - ipr.lastSx) * 16.5;
          ipr.vy = (pr.y - ipr.lastSy) * 16.5;
          ipr.lastSx = pr.x;
          ipr.lastSy = pr.y;
        }
        ipr.x += ipr.vx * dt;
        ipr.y += ipr.vy * dt;
        ipr.x += (pr.x - ipr.x) * Math.min(1, dt * 18);
        ipr.y += (pr.y - ipr.y) * Math.min(1, dt * 18);
      }
    }
    for (const id of this.interpProjectiles.keys()) if (!seenProjs.has(id)) this.interpProjectiles.delete(id);

    // 🎬 보스 격파 2.60초 시네마틱 (1.45s 슬로우모션 Ease-Out 줌인 → 1.15s K.O.!! 1.48배 팝!)
    const isBossDefeating = defeatTimer > 0 && snap.b;
    if (isBossDefeating) {
      if (!snap.dc) {
        const buildT = Math.min(1, Math.max(0, (2.60 - defeatTimer) / 1.45));
        const targetZ = 1.0 + 0.40 * (1 - Math.pow(1 - buildT, 3));
        this.cameraZoom += (targetZ - this.cameraZoom) * Math.min(1, dt * 6.5);
      } else {
        if (!this.prevDefeatClimax) this.cameraZoom = 1.48;
        this.cameraZoom += (1.20 - this.cameraZoom) * Math.min(1, dt * 2.2);
      }
      this.prevDefeatClimax = snap.dc ? 1 : 0;
    } else {
      this.prevDefeatClimax = 0;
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
        let followSnap = (snap.pl || []).find((p) => p.id === this.spectateTargetId && !p.el);
        if (!followSnap) {
          followSnap = (snap.pl || []).find((p) => !p.el);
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
    const staticLayer = this._ensureStaticLayer(theme, stageNum);
    if (staticLayer) {
      ctx.drawImage(staticLayer, 0, 0);
    } else {
      this._drawFloor(ctx, theme, stageNum);
      this._drawFixedWalls(ctx, theme, stageNum);
    }

    this._drawDecals(ctx, dt);
    this._drawZones(ctx, snap, isDeg);
    this._drawSlams(ctx);
    this._drawTelegraphs(ctx, snap, isDeg);
    this._drawBeamTelegraphs(ctx, snap, isDeg);
    this._drawBossCharge(ctx, snap, isDeg);
    this._drawCrates(ctx, snap, stageNum);
    this._drawStarSpring(ctx, snap);
    this._drawPickups(ctx, snap);
    if (!this.spectateMode && aimInput) this._drawAimPreview(ctx, snap, aimInput);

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

    const drawables = [];
    for (const fl of this.fallen) {
      fl.t += dt;
      if (!fl.landed && fl.t >= 0.42) {
        fl.landed = true;
        for (let i = 0; i < 6; i++) {
          this._spawnParticle(fl.tx, fl.ty + 12, (Math.random() - 0.5) * 130, (Math.random() - 0.5) * 50, 'rgba(248,250,252,0.85)', 5 + Math.random() * 3, 0.36, 'dust');
        }
      }
      drawables.push({ y: fl.y, fn: () => window.Starlight.FX.drawFallenActor(ctx, fl, this.time) });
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
      drawables.push({ y: ip.y, fn: si ? () => window.Starlight.FX.drawSpawnIn(ctx, si.t, si.team, ip.x, ip.y, body) : body });
    }
    const showDefeatingBoss = snap.b && defeatTimer > 0 && !snap.dc;
    if (snap.b && (!snap.b.dead || showDefeatingBoss)) {
      const ib = this.interpBoss || snap.b;
      drawables.push({ y: ib.y, fn: () => this._drawBoss(ctx, snap.b, ib.x, ib.y, snap, defeatTimer, isDeg) });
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
      const ring = rb.tm ? (rb.tm === 2 ? '#fb7185' : '#38bdf8') : mine ? '#22d3ee' : isBR ? (this.spectateMode ? '#facc15' : '#ff5a5f') : '#7dd3fc';
      drawables.push({ y: rb.y, fn: () => window.Starlight.FX.drawRobot(ctx, { x: rb.x, y: rb.y, left: ir.left, fire: ir.fire, flash: ir.flash, age: ir.age, hp: rb.h / 100, life: rb.l / 100, ring, mine }, this.time) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();

    this._drawProjectiles(ctx, snap, isDeg, cull);
    this._drawMuzzleFlashes(ctx, dt);
    this._drawLobbed(ctx, snap, isDeg);
    this._drawBushes(ctx, dt, theme, cull, stageNum);
    this._drawDebris(ctx, dt);
    this._drawParticles(ctx, dt, cull);
    this._drawSuperEffects(ctx, dt);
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
    if (this.superCallout && window.Starlight.FX) {
      window.Starlight.FX.drawSuperCallout(ctx, this.width, this.height, this.superCallout);
    }
    if (this.superTotal) window.Starlight.FX.drawSuperTotal(ctx, this.width, this.height, this.superTotal);
    if (isTeam && meRow && meRow.el && meRow.rs && this.myFallHold < 0.8) this._drawRespawnNotice(ctx, meRow);
    if (window.Starlight.FX) {
      window.Starlight.FX.drawStartCountdown(ctx, this.width, this.height, snap.st === 'playing' ? this.startCd : 0, this.goTimer);
    }
  }

  _drawSideVignette(ctx) {
    if (this.width / Math.max(1, this.height) < 1.45) return;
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
    const sheet = Sprites ? Sprites.getStageTiles(stageNum) : null;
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
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(worldWidth / 2, worldHeight / 2, 180, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(worldWidth / 2, worldHeight / 2, 390, 0, Math.PI * 2); ctx.stroke();
  }

  // 고정 벽(좌하 0,1) + 반투명 사각 접지 그림자 OffscreenCanvas 1회 캐싱!
  _drawFixedWalls(ctx, theme, stageNum = 1) {
    const { tileSize, cols, rows, grid } = this.mapInfo;
    const Sprites = window.Starlight.Sprites;
    const sheet = Sprites ? Sprites.getStageTiles(stageNum) : null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== 1) continue;
        const x = c * tileSize, y = r * tileSize;
        if (sheet) {
          ctx.fillStyle = 'rgba(4, 9, 20, 0.42)';
          ctx.fillRect(x + 3, y + 7, tileSize - 4, tileSize - 2);
          Sprites.drawTileCell(ctx, sheet, 0, 1, x, y, tileSize, tileSize, 0.08);
          continue;
        }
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
    const sheet = Sprites ? Sprites.getStageTiles(stageNum) : null;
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

  // 보스가 내려찍은 자리: 장판보다 위, 경고 표시와 캐릭터보다 아래
  _drawSlams(ctx) {
    for (const dc of this.decals) {
      if (dc.slam) window.Starlight.FX.drawGroundSlam(ctx, dc.x, dc.y, dc.slam, dc.maxLife - dc.life);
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
    const sheet = Sprites ? Sprites.getStageTiles(stageNum) : null;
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
    // Pass 1: 아군 스킬 영역
    for (const z of zones) {
      if (z.k === 'hazard') continue;
      const alpha = isDeg ? (z.a || 100) / 100 : (z.a ?? 1);
      if (snap.gm === 'team' && (this.spectateMode || this._isFoe(z))) {
        this._drawTeamZone(ctx, z, alpha);
        continue;
      }
      const isOtherAllyZone = (!this.spectateMode && z.ow && z.ow !== this.myPlayerId) || (this.spectateMode && crowded && z.k === 'paint');
      FX.drawTexturedZone(ctx, {
        x: z.x, y: z.y, radius: z.r,
        kind: z.k, style: z.st || '',
        team: 'blue',
        color: z.c, icon: z.ic || '', alpha,
        simplified: isOtherAllyZone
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
    const c = z.tm === 2 ? '251, 113, 133' : '56, 189, 248';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = `rgba(${c}, 0.3)`;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${c}, 0.95)`;
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -this.time * 26;
    ctx.stroke();
    ctx.setLineDash([]);
    if (this.spectateMode) { ctx.restore(); return; }
    ctx.font = '900 13px ' + GF;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText('⚠️ 상대 영역', z.x, z.y + 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('⚠️ 상대 영역', z.x, z.y + 5);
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

  _drawBeamTelegraphs(ctx, snap, isDeg) {
    for (const bt of snap.bt || []) {
      const prog = isDeg ? (bt.p || 0) / 100 : (bt.p || 0);
      const ft = isDeg ? (bt.ft || 0) / 100 : (bt.ft || 0);
      ctx.save(); ctx.translate(bt.x, bt.y);
      for (const rawAng of bt.ag) {
        const ang = this._angToRad(rawAng, isDeg);
        ctx.save(); ctx.rotate(ang);
        if (!bt.f) {
          if (window.Starlight.FX && window.Starlight.FX.drawBossBeamLaneTelegraph) {
            window.Starlight.FX.drawBossBeamLaneTelegraph(ctx, bt.l, bt.w, prog, bt.st || 'storm', this.time);
          }
        } else {
          const alpha = Math.max(0, ft / 0.4);
          const style = bt.st || 'storm';
          ctx.globalAlpha = alpha;
          if (style === 'storm') {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.42)'; ctx.fillRect(10, -bt.w * 0.65, bt.l, bt.w * 1.3);
            const drawBolt = (col, lw, amp, seed) => {
              ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineJoin = 'round';
              ctx.beginPath(); ctx.moveTo(10, 0);
              for (let s = 1; s < 14; s++) {
                const bx = 10 + (bt.l * s) / 14;
                ctx.lineTo(bx, Math.sin(s * 2.9 + seed + this.time * 48) * amp);
              }
              ctx.lineTo(10 + bt.l, 0); ctx.stroke();
            };
            drawBolt('#38bdf8', bt.w * 0.42, bt.w * 0.28, 1.1);
            drawBolt('#fde047', bt.w * 0.22, bt.w * 0.22, 3.7);
            drawBolt('#ffffff', bt.w * 0.12, bt.w * 0.14, 6.2);
          } else if (style === 'frost') {
            ctx.fillStyle = 'rgba(34, 211, 238, 0.5)'; ctx.fillRect(10, -bt.w * 0.58, bt.l, bt.w * 1.16);
            ctx.fillStyle = '#e0f2fe'; ctx.fillRect(10, -bt.w * 0.22, bt.l, bt.w * 0.44);
          } else if (style === 'dragon') {
            ctx.fillStyle = 'rgba(168, 85, 247, 0.55)'; ctx.fillRect(10, -bt.w * 0.66, bt.l, bt.w * 1.32);
            ctx.fillStyle = '#facc15'; ctx.fillRect(10, -bt.w * 0.34, bt.l, bt.w * 0.68);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(10, -bt.w * 0.15, bt.l, bt.w * 0.3);
          } else {
            ctx.fillStyle = bt.c || '#f43f5e'; ctx.fillRect(10, -bt.w * 0.6, bt.l, bt.w * 1.2);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(10, -bt.w * 0.28, bt.l, bt.w * 0.56);
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  _drawBossCharge(ctx, snap, isDeg) {
    const ch = snap.b && snap.b.chg;
    if (!ch || ch.ph !== 'windup') return;
    const len = Math.hypot(ch.tx - ch.sx, ch.ty - ch.sy);
    const prog = isDeg ? (ch.p || 0) / 100 : (ch.p || 0);
    ctx.save(); ctx.translate(ch.sx, ch.sy); ctx.rotate(this._angToRad(ch.a, isDeg));
    if (window.Starlight.FX && window.Starlight.FX.drawBossChargeLaneTelegraph) {
      window.Starlight.FX.drawBossChargeLaneTelegraph(ctx, len, ch.w, prog, this.time);
    }
    ctx.restore();
  }

  // 자동 조준일 때의 조준선: 마우스가 아니라 서버가 실제로 겨누는 쪽을 따라간다
  _autoAimGuide(snap, me, ch) {
    const to = this._angToRad(me.a, !!snap.angDeg);
    const now = performance.now();
    const step = Math.min(1, ((now - (this.autoAimTs || now)) / 1000) * 20);
    this.autoAimTs = now;
    const cur = this.autoAimAngle ?? to;
    this.autoAimAngle = cur + Math.atan2(Math.sin(to - cur), Math.cos(to - cur)) * step;
    // 던지는 공격은 겨눈 상대가 있는 곳까지만 그린다
    let dist = Infinity;
    const rivals = snap.gm === 'raid' ? [] : (snap.pl || []).filter((p) => p.id !== me.id && !p.el && (!me.tm || p.tm !== me.tm));
    const robots = snap.gm === 'raid' ? [] : (snap.rb || []).filter((r) => r.ow !== me.id && (!me.tm || r.tm !== me.tm));
    for (const t of [snap.b, ...(snap.mn || []), ...rivals, ...robots]) {
      if (!t) continue;
      const d = Math.hypot(t.x - me.x, t.y - me.y);
      const off = Math.atan2(t.y - me.y, t.x - me.x) - to;
      if (d < dist && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.06) dist = d;
    }
    return { angle: this.autoAimAngle, dist: dist < Infinity ? dist : ch.attackRange * 0.72 };
  }

  _drawAimPreview(ctx, snap, aimInput) {
    const me = (snap.pl || []).find((p) => p.id === this.myPlayerId);
    if (!me || me.tr || me.sb || me.el) return;
    const ip = this.interpPlayers.get(me.id) || me;
    const ch = window.Starlight.getCharacterById(me.ch);
    ctx.save(); ctx.translate(ip.x, ip.y);
    ctx.fillStyle = me.sp >= 100 ? 'rgba(253, 224, 71, 0.17)' : 'rgba(255, 255, 255, 0.15)';
    ctx.strokeStyle = me.sp >= 100 ? 'rgba(253, 224, 71, 0.58)' : 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 2.5;
    const guide = aimInput.auto ? this._autoAimGuide(snap, me, ch) : aimInput;
    if (!aimInput.auto) this.autoAimAngle = null;
    const angle = guide.angle;
    if (ch.aimType === 'cone') {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, ch.attackRange, angle - ch.aimSpread / 2, angle + ch.aimSpread / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (ch.aimType === 'lob') {
      const dist = Math.max(85, Math.min(ch.attackRange, guide.dist || 260));
      const tx = Math.cos(angle) * dist, ty = Math.sin(angle) * dist;
      ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(tx * 0.5, ty * 0.5 - 52, tx, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tx, ty, ch.aimRadius || 78, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.rotate(angle);
      const w = ch.aimWidth || 24;
      this._roundRect(ctx, 22, -w / 2, ch.attackRange - 22, w, w / 2); ctx.fill(); ctx.stroke();
      if (ch.id === 'volt' && me.sp >= 100 && !aimInput.auto) {
        // 궁극기가 준비되면 로봇이 설 자리를 함께 보여 준다
        const d = Math.max(56, Math.min(ch.superRange, guide.dist || 160));
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(d, 0, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  // 브롤스타즈식 수풀 은신 판정 (배틀로얄 학생 화면: 완전 비표시 / 교사 전자칠판: 칠판 컨닝 방지, 타 생존자 135px 접근 시에만 공개!)
  _isPlayerVisible(p, ip, snap, isBR) {
    if (!p || p.el) return false;
    if (!isBR) return true;
    if (!this.spectateMode && p.id === this.myPlayerId) return true;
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
    const isRival = isBR && !isMe && !this.spectateMode && (!p.tm || this._isFoe(p));
    const isOtherAlly = !isRival && !isMe && !this.spectateMode;
    const teamCol = p.tm === 1 ? '#38bdf8' : (p.tm === 2 ? '#fb7185' : null); // 팀전에서만 있는 팀 색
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
    // 달리는 중에는 다리가 움직이는 달리기 시트를 쓴다 (다리가 움직이므로 통통 튐은 줄이고 좌우 기울기는 뺀다)
    const run = (animState === 1 && Sprites && Sprites.getCharRun) ? Sprites.getCharRun(p.ch) : null;
    if (run) { pose.walkBob *= 0.4; pose.walkTilt = 0; }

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

    if (sheet) {
      const size = r * 3.45;
      ctx.save();
      ctx.translate(act.offsetX, act.offsetY);
      if (p.tr) FX.applyDownPose(ctx, ip.downT || 0, ip.fallDir, size, this.time);
      else if (!p.sb && z === 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * act.scaleXMult * airScale, pose.scaleY * act.scaleYMult * airScale);
      if (run) Sprites.drawRunFrame(ctx, run, ip.walkPhase, -size / 2, -size * 0.67, size, size);
      else Sprites.drawPoseCell(ctx, sheet, animState, -size / 2, -size * 0.67, size, size);
      if (isHitFlash && sheetFlash) {
        ctx.globalAlpha = 0.9;
        if (run) Sprites.drawRunFrame(ctx, run, ip.walkPhase, -size / 2, -size * 0.67, size, size, true);
        else Sprites.drawPoseCell(ctx, sheetFlash, animState, -size / 2, -size * 0.67, size, size);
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

    if (p.sb) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.34)'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -4, r + 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '900 13px ' + GF; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a'; ctx.textAlign = 'center';
      ctx.strokeText('📖 퀴즈 풀이 중!', 0, -r - 32); ctx.fillStyle = '#fef08a'; ctx.fillText('📖 퀴즈 풀이 중!', 0, -r - 32);
    }

    const bubble = p.tr ? Math.max(0, Math.min(1, ((ip.downT || 0) - 0.4) / 0.2)) : 0; // 쓰러진 다음에 거품이 감싼다
    if (bubble > 0) {
      ctx.globalAlpha *= bubble;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.5)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -4, (r + 16) * (0.6 + 0.4 * bubble), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (rpVal > 0) {
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, -4, r + 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (rpVal / 2.0)); ctx.stroke();
      }
      ctx.font = '900 13px ' + GF; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a'; ctx.textAlign = 'center';
      ctx.strokeText('🆘 구해줘!', 0, -r - 30); ctx.fillStyle = '#fff'; ctx.fillText('🆘 구해줘!', 0, -r - 30);
    }
    ctx.restore();

    // 4. 다이제틱 오버헤드 바 (주연: 선명·노란 ▼ 마커 / 쇼다운 파워 스타 ⭐ 배지 / 동료 AI: 크기·투명도 낮춤)
    if (!p.tr) {
      ctx.globalAlpha = bushAlpha * (isOtherAlly ? (teamCol ? 0.88 : 0.65) : (this.spectateMode ? 0.9 : 1));
      const barW = isMe ? 58 : (isOtherAlly ? 40 : 50);
      const barH = isMe ? 9.5 : (isOtherAlly ? 6.5 : 8);
      const barY = -r - 32 - z;
      ctx.font = isMe ? '900 13.5px ' + GF : (isOtherAlly ? '600 9.5px sans-serif' : '700 11px sans-serif');
      ctx.textAlign = 'center'; ctx.lineWidth = isMe ? 4 : 2.6; ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(p.n, 0, barY - 5); ctx.fillStyle = isMe ? '#fef08a' : ((teamCol ? p.tm === 2 : isRival) ? '#fecdd3' : '#e0f2fe'); ctx.fillText(p.n, 0, barY - 5);

      const starNum = p.ps || p.gs || 0; // 쇼다운 파워 스타, 또는 팀전에서 들고 있는 별
      const hasStars = starNum > 0;
      if (hasStars) {
        const pillW = 44;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        this._roundRect(ctx, -pillW / 2, barY - 35, pillW, 17, 8.5);
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 11.5px sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(`⭐ ${starNum}`, 0, barY - 22.5);
      }

      // 처치 대결에서 왕관을 쓴 사람: 머리 위에 왕관과 현상금을 크게 보여 준다
      if (p.kg) {
        const cy = barY - 34 + Math.sin(this.time * 4) * 2;
        ctx.save();
        ctx.globalAlpha = bushAlpha;
        this._drawCrown(ctx, -12, cy, 1);
        ctx.font = '900 17px ' + GF; ctx.textAlign = 'left'; ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)'; ctx.fillStyle = '#fde047';
        ctx.strokeText(`+${p.kg}`, 7, cy + 7); ctx.fillText(`+${p.kg}`, 7, cy + 7);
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
        const myY = (p.kg ? barY - 58 : (hasStars ? barY - 42 : barY - 24)) + bounce;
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
        const slotW = (barW - 4) / 3;
        for (let i = 0; i < 3; i++) {
          const fill = Math.max(0, Math.min(1, ammoVal - i));
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'; ctx.fillRect(-barW / 2 + i * (slotW + 2), barY + barH + 2, slotW, 5);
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
    const sheet = Sprites && Sprites.getBossSheet ? Sprites.getBossSheet(spec.id) : null;
    const sheetFlash = Sprites && Sprites.getBossSheetFlash ? Sprites.getBossSheetFlash(spec.id) : null;
    const sprite = Sprites ? Sprites.getBoss(spec.id) : null;
    const flashMask = Sprites ? Sprites.getBossFlash(spec.id) : null;
    const stunSec = isDeg ? (b.st || 0) / 10 : (b.st || 0);
    const isDefeating = defeatTimer > 0 && !snap.dc;
    const defProg = isDefeating ? Math.min(1, Math.max(0, (2.60 - defeatTimer) / 1.45)) : 0;
    const jx = (isDefeating ? (Math.random() - 0.5) * (10 + defProg * 24) : 0) + this.bossFlinchX;
    const jy = (isDefeating ? (Math.random() - 0.5) * (10 + defProg * 24) : 0) + this.bossFlinchY;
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
    const walkBob = (isDefeating || stunSec > 0) ? 0 : pose.walkBob;
    ctx.translate(lungeX, lungeY - walkBob);

    if (sheet) {
      const size = b.r * 3.55 * (isDefeating ? (1 + defProg * 0.22) : 1);
      ctx.save();
      ctx.translate(isDefeating ? 0 : act.offsetX, isDefeating ? 0 : act.offsetY);
      if (!isDefeating && stunSec <= 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * (isDefeating ? 1 : act.scaleXMult), pose.scaleY * (isDefeating ? 1 : act.scaleYMult));
      Sprites.drawPoseCell(ctx, sheet, isDefeating ? 3 : animState, -size / 2, -size * 0.62, size, size);
      const blinkFlash = isDefeating && Math.floor(this.time * 24) % 2 === 0;
      if ((isHitFlash || blinkFlash) && sheetFlash) { ctx.globalAlpha = isDefeating ? (0.45 + defProg * 0.5) : 0.9; Sprites.drawPoseCell(ctx, sheetFlash, isDefeating ? 3 : animState, -size / 2, -size * 0.62, size, size); }
      ctx.restore();
    } else if (sprite) {
      const size = b.r * 3.45 * (isDefeating ? (1 + defProg * 0.22) : 1);
      ctx.save();
      ctx.translate(isDefeating ? 0 : act.offsetX, isDefeating ? 0 : act.offsetY);
      if (!isDefeating && stunSec <= 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * (isDefeating ? 1 : act.scaleXMult), pose.scaleY * (isDefeating ? 1 : act.scaleYMult));
      ctx.drawImage(sprite, -size / 2, -size * 0.56, size, size);
      const blinkFlash = isDefeating && Math.floor(this.time * 24) % 2 === 0;
      if ((isHitFlash || blinkFlash) && flashMask) { ctx.globalAlpha = isDefeating ? (0.45 + defProg * 0.5) : 0.9; ctx.drawImage(flashMask, -size / 2, -size * 0.56, size, size); }
      ctx.restore();
    } else {
      ctx.save();
      if (!isDefeating && stunSec <= 0) ctx.rotate(pose.walkTilt);
      ctx.scale(Math.abs(pose.scaleX), pose.scaleY);
      ctx.fillStyle = (isHitFlash || isDefeating) ? '#fff' : spec.bodyColor; ctx.strokeStyle = spec.strokeColor; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (isDefeating && FX) {
      FX.drawBossDefeatRays(ctx, 0, 0, b.r, defProg, spec.strokeColor, this.time);
    }

    if (stunSec > 0) {
      ctx.font = '900 14px ' + GF; ctx.lineWidth = 4; ctx.strokeStyle = '#020617'; ctx.textAlign = 'center';
      ctx.strokeText(`💫 기절 ${stunSec.toFixed(1)}s`, 0, -b.r - 44);
      ctx.fillStyle = '#4ade80'; ctx.fillText(`💫 기절 ${stunSec.toFixed(1)}s`, 0, -b.r - 44);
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

  _drawProjectiles(ctx, snap, isDeg, cull) {
    const FX = window.Starlight.FX;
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
      const isAlly = isTeam ? !foeShot && !this.spectateMode : !isBR && p.tm === 1;
      const isMine = p.ow === this.myPlayerId;
      // 동료 탄막 단순화 (배틀로얄에서는 라이벌 탄환 시인성 100% 유지!)
      const simplified = isAlly && ((!this.spectateMode && !isMine) || (this.spectateMode && heavyCrowd && p.sh !== 'laser'));
      const alpha = simplified ? 0.35 : (isAlly && this.spectateMode ? 0.62 : 1);
      const isEnemy = isTeam ? foeShot : isBR ? (!this.spectateMode && !isMine) : !isAlly;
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
        ctx.font = '900 10.5px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a';
        ctx.strokeText('파워 +1', 0, 24); ctx.fillStyle = '#fef08a'; ctx.fillText('파워 +1', 0, 24);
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
      ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(st.icon, 0, -3 + bob);
      ctx.font = '900 11px sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a';
      ctx.strokeText(st.lbl, 0, 26); ctx.fillStyle = st.txt; ctx.fillText(st.lbl, 0, 26);
      ctx.restore();
    }
  }

  _drawDamageVignette(ctx, snap) {
    const me = (snap.pl || []).find((p) => p.id === this.myPlayerId);
    const lowHp = me && !me.tr && !me.el && (me.hp / Math.max(1, me.mhp)) <= 0.28;
    const lowA = lowHp ? (0.3 + 0.25 * Math.sin(this.time * 8.5)) : 0;
    const strength = Math.max(this.hitVignette * 0.65, lowA);
    if (strength <= 0.02) return;
    // 그라디언트 할당 대신 초경량 반투명 프레임 테두리!
    ctx.save();
    ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(0.62, strength)})`;
    ctx.lineWidth = 54;
    ctx.strokeRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  _drawLobbed(ctx, snap, isDeg) {
    const FX = window.Starlight.FX;
    for (const lb of snap.lb || []) {
      const isOtherAlly = !this.spectateMode && lb.ow && lb.ow !== this.myPlayerId && !(snap.gm === 'team' && this._isFoe(lb));
      FX.drawStyledLobbed(ctx, {
        sx: lb.sx, sy: lb.sy, tx: lb.tx, ty: lb.ty,
        p: isDeg ? (lb.p || 0) / 100 : (lb.p || 0),
        ah: lb.ah, r: lb.r, c: lb.c, k: lb.k,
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

  _drawSuperEffects(ctx, dt) {
    const FX = window.Starlight.FX;
    let w = 0;
    for (let i = 0; i < this.superFx.length; i++) {
      const fx = this.superFx[i];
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
      const prog = 1 - Math.max(0, f.life / f.maxLife);
      const pop = prog < 0.16 ? (1.48 - (prog / 0.16) * 0.48) : 1.0;
      const alpha = (prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1) * (f.alphaMult ?? 1);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${f.size || 15}px ${GF}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = f.isBig ? 4.5 : 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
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
      window.Starlight.FX.drawPoisonCloudBoundary(ctx, worldWidth, worldHeight, si, this.time, tileSize);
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
      const me = this.interpPlayers.get(this.myPlayerId);
      const { worldWidth, worldHeight, tileSize } = this.mapInfo;
      if (me) {
        const si = snap.si || 0;
        if (si > 14) {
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
    const boards = this.width > 700 && this.height > 460;
    const raid = !this.mapInfo.mode || this.mapInfo.mode === 'boss_raid';
    return { left: boards && raid ? 140 * k : 0, right: this.width >= 560 ? 128 * k : 0, top: 34 * k, bottom: 72 * k };
  }

  // 화면 크기에 따른 배율. css/battle.css의 --u와 같은 값이다
  _uiScale() { return Math.max(0.72, Math.min(1.5, Math.min(this.width / 1366, this.height / 650))); }

  _minimapRect() {
    const k = this.spectateMode ? 1 : this._uiScale();
    const mw = Math.round(156 * k);
    const mh = Math.round((this.mapInfo.worldHeight / this.mapInfo.worldWidth) * mw);
    return { k, mw, mh, mx: this.width - mw - Math.round(14 * k), my: Math.round(80 * k) };
  }

  // 순위판을 미니맵 바로 아래에 붙이기 위한 위치
  minimapBottom() {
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
      const ins = tileSize + snap.si;
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.82)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(mx + ins * sx, my + ins * sy, Math.max(6, (worldWidth - ins * 2) * sx), Math.max(6, (worldHeight - ins * 2) * sy));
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
      ctx.fillStyle = p.tr ? '#fb7185' : (p.sb ? '#facc15' : (isMe ? '#fef08a' : ((isBR || p.tm === 2) ? '#ff5a5f' : '#38bdf8')));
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
