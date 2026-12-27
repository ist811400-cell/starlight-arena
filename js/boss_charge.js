// 별빛 아레나 — 보스마다 길이 다른 돌진. 학생 화면, 혼자 하기, 서버(server/raid_sim.js)가 이 파일 하나를 같이 쓴다.
// 예고 그림(draw)과 판정(touches)이 같은 길과 같은 폭으로 계산되므로 빨갛게 보이는 곳이 곧 맞는 곳이다.
(function (root) {
  const TAU = Math.PI * 2;
  const HOP_AIR = 0.8;      // 통통 점프 한 번 가운데 공중에 있는 비율. 나머지는 바닥에 눌러앉은 시간
  const HOP_HEIGHT = 120;
  const BASE_WARN = 1.32;   // 아래 warn은 '차분하게' 속도 기준. 다른 속도에서는 TEMPOS의 chargeWindup에 맞춰 함께 줄어든다
  const MIN_WARN = 0.7;

  // 돌진의 빠르기를 한꺼번에 바꾼다(거북은 길이 넓어 더 빠르면 피할 수 없어서 fixed로 뺀다). warn: 예고 시간에, run: 달리는 시간에 곱하는 값
  const QUICK = { warn: 0.92, run: 0.94 };

  // half: 길 폭의 절반, sec: 달리는 시간(초), warn: 예고 시간(초), power: 강한 공격(heavyDamage)에 곱하는 값
  // path(side): 지나가는 길. 보스 자리가 (0, 0), 겨눈 쪽이 +x, side(1 또는 -1)는 휘는 쪽
  const KINDS = {
    slime: { banner: '💧 통통 점프! 착지하는 동그라미를 피해요!', half: 92, sec: 1.0, warn: 1.2, power: 1, hops: 3, path: () => [[0, 0], [190, 0], [380, 0], [570, 0]] },
    storm: { banner: '⚡ 지그재그 돌진! 꺾인 길 안쪽으로!', half: 68, sec: 0.88, warn: 1.1, power: 1, path: (s) => [[0, 0], [150, -135 * s], [400, 135 * s], [560, 0]] },
    lava: { banner: '🐢 넓은 돌진! 멀리 비켜요!', half: 146, sec: 1.48, warn: 1.0, power: 1, steady: true, fixed: true, path: () => [[0, 0], [660, 0]] },
    frost: {
      banner: '❄️ 휘어지는 돌진! 휘는 쪽 반대로!', half: 78, sec: 1.0, warn: 0.9, power: 1,
      path: (s) => Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = (1 - t) * t * 2; return [u * 330 + t * t * 560, s * (u * 300 - t * t * 40)]; })
    },
    dragon: {
      banner: '🌌 한 바퀴 돌진! 원 안쪽도 안전해요!', half: 75, sec: 1.3, warn: 0.8, power: 1,
      path: (s) => Array.from({ length: 49 }, (_, i) => { const a = Math.PI + s * i / 48 * TAU; return [178 + Math.cos(a) * 178, Math.sin(a) * 178]; })
    },
    // 거신은 화면 위로 높이 뛰어올라 넓은 동그라미에 떨어진다. 2페이즈부터는 꺾어서 세 번
    giant: { banner: '🔨 대도약! 큰 동그라미에서 얼른 나와요!', half: 150, sec: 1.6, warn: 1.35, power: 1, hops: 2, high: 330, path: () => [[0, 0], [320, 0], [640, 0]] },
    giant3: { banner: '🔨 3연속 대도약! 1, 2, 3 차례로 떨어져요!', half: 150, sec: 2.4, warn: 1.35, power: 1, hops: 3, high: 330, path: (s) => [[0, 0], [310, 0], [465, 268 * s], [155, 268 * s]] },
    // 용의 두 번째 돌진. 한 바퀴가 길어서 이어지는 돌진은 짧게 곧장 간다
    short: { banner: '💨 한 번 더! 곧은 돌진!', half: 75, sec: 0.63, warn: 0.8, power: 1, path: () => [[0, 0], [420, 0]] }
  };
  const COLORS = { slime: '#7dd3fc', storm: '#fde047', lava: '#fdba74', frost: '#e0f2fe', dragon: '#f0abfc', short: '#f0abfc', giant: '#fde68a', giant3: '#fde68a' };

  // c: { kind, x, y, a(방향), side, k(길이 배율) } → 경기장 좌표의 길
  function route(c) {
    const cos = Math.cos(c.a) * c.k;
    const sin = Math.sin(c.a) * c.k;
    return KINDS[c.kind].path(c.side).map(([x, y]) => [c.x + x * cos - y * sin, c.y + x * sin + y * cos]);
  }
  function lengthOf(pts) {
    let sum = 0;
    for (let i = 1; i < pts.length; i++) sum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return sum;
  }
  // 길을 따라 d만큼 간 자리와 방향
  function along(pts, d) {
    for (let i = 1; ; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const len = Math.hypot(bx - ax, by - ay);
      if (d <= len || i === pts.length - 1) {
        const t = len ? Math.max(0, Math.min(1, d / len)) : 0;
        return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, a: Math.atan2(by - ay, bx - ax) };
      }
      d -= len;
    }
  }
  // 길의 from~to 구간에서 (x, y)까지의 가장 짧은 거리
  function distance(pts, x, y, from = 0, to = Infinity) {
    let best = Infinity;
    let start = 0;
    for (let i = 1; i < pts.length && start <= to; i++) {
      const [ax, ay] = pts[i - 1];
      const dx = pts[i][0] - ax;
      const dy = pts[i][1] - ay;
      const len = Math.hypot(dx, dy) || 1;
      if (start + len >= from) {
        const lo = Math.max(0, (from - start) / len);
        const hi = Math.min(1, (to - start) / len);
        const t = Math.max(lo, Math.min(hi, ((x - ax) * dx + (y - ay) * dy) / (len * len)));
        best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
      }
      start += len;
    }
    return best;
  }
  // 돌진이 모두 끝날 때까지 한 번이라도 맞는 자리인지 (여유 margin 포함)
  function inDanger(c, x, y, margin = 0) {
    const kind = KINDS[c.kind];
    if (kind.hops) return c.pts.some(([px, py], i) => i > 0 && Math.hypot(x - px, y - py) <= kind.half + margin);
    return distance(c.pts, x, y) <= kind.half + margin;
  }

  // 겨눈 쪽에 가장 가까우면서 경기장 안에서 끝나는 길을 고른다. arena: { w, h, tile, wallAt(칸, 줄) }
  function begin(boss, target, arena, opts) {
    const style = boss.spec.patternStyle;
    const kindId = opts.again && style === 'dragon' ? 'short' : (style === 'giant' && boss.phase >= 2 ? 'giant3' : style);
    const kind = KINDS[kindId];
    const r = boss.radius;
    const edge = arena.tile + r;
    const onWall = ([x, y]) => {
      for (let row = Math.floor((y - r) / arena.tile); row <= Math.floor((y + r) / arena.tile); row++) {
        for (let col = Math.floor((x - r) / arena.tile); col <= Math.floor((x + r) / arena.tile); col++) if (arena.wallAt(col, row)) return true;
      }
      return false;
    };
    const aim = Math.atan2(target.y - boss.y, target.x - boss.x);
    boss.chargeSide = -(boss.chargeSide || -1); // 휘는 쪽은 번갈아 바뀐다
    let best = null;
    for (const k of [1, 0.85, 0.7]) {
      for (const side of [boss.chargeSide, -boss.chargeSide]) {
        for (let i = 0; i < 63; i++) { // 겨눈 쪽부터 양옆으로 한 바퀴
          const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.1;
          const c = { kind: kindId, x: Math.round(boss.x), y: Math.round(boss.y), a: Math.round((aim + off) * 1000) / 1000, side, k };
          c.pts = route(c);
          let cost = Math.abs(off) * 60 + (1 - k) * 200 + (side === boss.chargeSide ? 0 : 5);
          for (const [x, y] of c.pts) cost += 10 * (Math.max(0, edge - x) + Math.max(0, x - arena.w + edge) + Math.max(0, edge - y) + Math.max(0, y - arena.h + edge));
          if (onWall(c.pts[c.pts.length - 1])) cost += 900;
          if (kind.hops) for (let h = 1; h < kind.hops; h++) if (onWall(c.pts[h])) cost += 40;
          if (!best || cost < best.cost) best = { ...c, cost };
        }
      }
    }
    const warn = Math.max(MIN_WARN, kind.warn * (kind.fixed ? 1 : QUICK.warn) * opts.windup / BASE_WARN);
    return {
      ...best, phase: 'windup', timer: warn, maxTimer: warn, len: lengthOf(best.pts), from: 0, to: 0, landed: 0,
      damage: Math.round(opts.damage * kind.power), hitIds: new Set(), spawnHazard: opts.spawnHazard
    };
  }

  function startDash(c) {
    c.phase = 'dash';
    c.timer = c.maxTimer = KINDS[c.kind].sec * (KINDS[c.kind].fixed ? 1 : QUICK.run);
  }

  // 달리는 동안 매번 부른다. 보스의 새 자리와, 이번에 착지했는지(landed)를 돌려준다
  function move(c) {
    const kind = KINDS[c.kind];
    const t = 1 - Math.max(0, c.timer / c.maxTimer);
    if (kind.hops) {
      const n = Math.min(kind.hops - 1, Math.floor(t * kind.hops));
      const q = Math.min(1, (t * kind.hops - n) / HOP_AIR);
      const landed = (q >= 1 ? n + 1 : n) > c.landed;
      if (landed) c.landed++;
      const [ax, ay] = c.pts[n];
      const [bx, by] = c.pts[n + 1];
      return { x: ax + (bx - ax) * q, y: ay + (by - ay) * q, landed };
    }
    c.from = c.to;
    c.to = c.len * (kind.steady ? t : t * t * (3 - 2 * t));
    const p = along(c.pts, c.to);
    return { x: p.x, y: p.y, landed: false };
  }

  // 지금 이 순간 맞는지. who의 가운데가 빨간 곳 안에 있고 보스 몸이 그 옆에 왔을 때만 맞는다
  function touches(c, who, bodyRadius, landed) {
    const { half, hops } = KINDS[c.kind];
    if (hops) return landed && Math.hypot(who.x - c.pts[c.landed][0], who.y - c.pts[c.landed][1]) <= half;
    return distance(c.pts, who.x, who.y, c.from - bodyRadius, c.to + bodyRadius) <= half;
  }

  // 봇이 갈 가장 가까운 안전한 자리. 돌진마다 한 번만 정한다
  function botGoal(c, bot, walkable) {
    if (c.phase === 'recover' || (c.phase === 'windup' && c.maxTimer - c.timer < bot.ai.dodgeDelay)) return null;
    if (bot.ai.chargeSeen === c) return bot.ai.chargeSpot;
    bot.ai.chargeSeen = c;
    bot.ai.chargeSpot = null;
    if (!inDanger(c, bot.x, bot.y, 12)) return (bot.ai.chargeSpot = { x: bot.x, y: bot.y });
    for (let d = 24; d <= 312; d += 24) {
      for (let i = 0; i < 24; i++) {
        const x = bot.x + Math.cos(i * TAU / 24) * d;
        const y = bot.y + Math.sin(i * TAU / 24) * d;
        if (!inDanger(c, x, y, 12) && walkable(x, y)) return (bot.ai.chargeSpot = { x, y });
      }
    }
    return null;
  }

  // 화면으로 보내는 값
  const pack = (c) => ({ ph: c.phase, kd: c.kind, x: c.x, y: c.y, a: c.a, sd: c.side, k: c.k, p: Math.round((1 - Math.max(0, c.timer / Math.max(0.1, c.maxTimer))) * 100) });

  // ---------------------------------------------------------------- 그림
  let shown = null; // 지금 돌진의 길과 바탕 그림. 돌진이 바뀔 때 한 번만 만든다

  function prepare(v) {
    const key = [v.kd, v.x, v.y, v.a, v.sd, v.k].join('|');
    if (shown && shown.key === key) return shown;
    const kind = KINDS[v.kd];
    const pts = route({ kind: v.kd, x: v.x, y: v.y, a: v.a, side: v.sd, k: v.k });
    const spots = kind.hops ? [[0, 0]] : pts; // 통통 점프는 동그라미 하나만 그려 두고 착지할 곳마다 쓴다
    const pad = kind.half + 6;
    const left = Math.floor(Math.min(...spots.map((p) => p[0])) - pad);
    const top = Math.floor(Math.min(...spots.map((p) => p[1])) - pad);
    const canvas = (shown && shown.canvas) || document.createElement('canvas');
    canvas.width = Math.ceil(Math.max(...spots.map((p) => p[0])) + pad - left);
    canvas.height = Math.ceil(Math.max(...spots.map((p) => p[1])) + pad - top);
    const g = canvas.getContext('2d');
    g.translate(-left, -top);
    g.lineCap = g.lineJoin = 'round';
    const lay = (half, color, mode) => {
      g.globalCompositeOperation = mode;
      g.fillStyle = g.strokeStyle = color;
      g.lineWidth = half * 2;
      g.beginPath();
      if (kind.hops) {
        g.arc(0, 0, half, 0, TAU);
        g.fill();
      } else {
        for (const [x, y] of pts) g.lineTo(x, y);
        g.stroke();
      }
    };
    lay(kind.half + 3, 'rgba(76, 5, 25, 0.75)', 'source-over');
    lay(kind.half, '#fb7185', 'source-over');
    lay(kind.half - 4, '#000', 'destination-out');
    lay(kind.half - 4, 'rgba(225, 29, 72, 0.42)', 'source-over');
    return (shown = { key, canvas, left, top, pts, len: lengthOf(pts) });
  }

  // v: pack()이 만든 값. prog: 예고 또는 달리기가 진행된 정도(0~1)
  function draw(ctx, v, prog, time) {
    if (!v || v.ph === 'recover' || !KINDS[v.kd]) return;
    const kind = KINDS[v.kd];
    const s = prepare(v);
    const warning = v.ph === 'windup';
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    if (kind.hops) drawHops(ctx, s, kind, prog, warning);
    else {
      ctx.globalAlpha = warning ? Math.min(1, prog * 9) : 1;
      ctx.drawImage(s.canvas, s.left, s.top);
      ctx.globalAlpha = 1;
      if (warning) drawArrows(ctx, s, kind, prog, time);
      else drawDust(ctx, s, kind, prog, COLORS[v.kd]);
    }
    ctx.restore();
  }

  function drawArrows(ctx, s, kind, prog, time) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)'; // 길을 따라 차오르는 노란 띠
    ctx.lineWidth = (kind.half - 7) * 2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (let d = 0; d < s.len * prog; d += 12) { const p = along(s.pts, d); ctx.lineTo(p.x, p.y); }
    const tip = along(s.pts, s.len * prog);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    const h = Math.min(24, kind.half * 0.42);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let d = 62 + (time * 200) % 58; d < s.len - 20; d += 58) {
      const p = along(s.pts, d);
      const c = Math.cos(p.a);
      const n = Math.sin(p.a);
      ctx.moveTo(p.x - 10 * c + h * n, p.y - 10 * n - h * c);
      ctx.lineTo(p.x + 7 * c, p.y + 7 * n);
      ctx.lineTo(p.x - 10 * c - h * n, p.y - 10 * n + h * c);
    }
    ctx.stroke();
  }

  function drawHops(ctx, s, kind, prog, warning) {
    const landed = warning ? 0 : Math.floor(prog * kind.hops + 1 - HOP_AIR);
    for (let i = landed + 1; i <= kind.hops; i++) {
      const [x, y] = s.pts[i];
      ctx.globalAlpha = warning ? Math.min(1, prog * 9) : 1;
      ctx.drawImage(s.canvas, x + s.left, y + s.top);
      // 먼저 떨어질 곳부터 차오른다
      const fill = warning ? prog * (1 - (i - 1) * 0.22) : Math.min(1, 1 - (i - 1) * 0.22 + prog);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
      ctx.beginPath(); ctx.arc(x, y, (kind.half - 5) * fill, 0, TAU); ctx.fill();
      ctx.font = '900 38px Jua, "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#4c0519';
      ctx.strokeText(i, x, y);
      ctx.fillStyle = '#fff7cc';
      ctx.fillText(i, x, y);
    }
  }

  function drawDust(ctx, s, kind, prog, color) {
    const d = s.len * (kind.steady ? prog : prog * prog * (3 - 2 * prog));
    ctx.fillStyle = color;
    for (let i = Math.floor(d / 16), n = 0; i >= 0 && n < 16; i--, n++) {
      const p = along(s.pts, i * 16);
      const w = Math.sin(i * 127.1) * 43758.5453 % 1;
      ctx.globalAlpha = 0.7 * (1 - n / 16);
      ctx.beginPath();
      ctx.arc(p.x - Math.sin(p.a) * w * kind.half * 0.5, p.y + 34 + Math.cos(p.a) * w * kind.half * 0.3 - n, 8 + 9 * Math.abs(w) + n * 0.5, 0, TAU);
      ctx.fill();
    }
  }

  // 통통 점프로 떠 있는 높이. 보스가 보이는 자리에서 바로 계산해 몸과 그림자가 어긋나지 않는다
  function liftAt(v, x, y) {
    if (!v || v.ph === 'windup' || !KINDS[v.kd] || !KINDS[v.kd].hops) return 0;
    const pts = route({ kind: v.kd, x: v.x, y: v.y, a: v.a, side: v.sd, k: v.k });
    let near = Infinity;
    let f = 0;
    for (let i = 1; i < pts.length; i++) { // 지금 건너는 구간을 찾아 그 가운데에서 가장 높다
      const [ax, ay] = pts[i - 1];
      const dx = pts[i][0] - ax;
      const dy = pts[i][1] - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
      if (d < near - 0.5) { near = d; f = t; }
    }
    return 4 * f * (1 - f) * (KINDS[v.kd].high || HOP_HEIGHT);
  }

  const api = { KINDS, begin, startDash, move, touches, inDanger, botGoal, pack, draw, liftAt, banner: (c) => KINDS[c.kind].banner };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.Starlight = root.Starlight || {}; root.Starlight.BossCharge = api; }
})(typeof window !== 'undefined' ? window : null);
