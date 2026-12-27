// 별빛 아레나 — 보스 소개 장면 (혼자 하기·함께하기·교사 화면 공용)
// 왼쪽에는 보스가 무대에 서고, 오른쪽에는 공격마다 작은 경기장이 하나씩 있다.
// 작은 경기장은 그림 설명이 아니라 실제 공격 코드(floor_attacks, boss_charge, boss_moves)를 돌린 것이라 싸울 때와 모양이 같다.
window.Starlight = window.Starlight || {};

window.Starlight.BossIntro = (() => {
  const S = window.Starlight;
  const TAU = Math.PI * 2;
  const T = 56;           // 바닥 한 칸
  const VIEW_H = T * 9;   // 작은 경기장의 세로 길이
  const GF = "'Starlight Jua', 'Malgun Gothic', sans-serif";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const back = (k) => { const q = clamp(k, 0, 1) - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; };

  // play: 어떤 공격을 보여 줄지. charge 돌진, floor 바닥 무늬, spin 회전 번개, move 특별 공격(함께하기에만 있음)
  const GUIDES = {
    slime: { style: 'slime', light: '#6fd3ff', tall: 0.74, list: [
      { play: 'charge', title: '통통 점프', desc: '1, 2, 3 동그라미에 떨어질 때만 아파요' },
      { play: 'floor', title: '물결 고리', desc: '빨간 고리를 피해 한 칸씩 옮겨요' }
    ] },
    storm_king: { style: 'storm', light: '#b9a2ff', tall: 0.86, list: [
      { play: 'floor', title: '번개 줄무늬', desc: '옆 칸으로 피한 뒤 한 번 더 옮겨요' },
      { play: 'charge', title: '지그재그 돌진', desc: '꺾인 길 안쪽이 안전해요' }
    ] },
    lava_golem: { style: 'lava', light: '#ff9a5a', tall: 0.8, list: [
      { play: 'floor', title: '등딱지 벌집', desc: '안 빨간 칸으로 옮겨요. 세 번 터져요' },
      { play: 'charge', title: '넓은 돌진', desc: '길이 아주 넓어요. 미리 비켜요' }
    ] },
    frost_yeti: { style: 'frost', light: '#a9ecff', tall: 0.92, list: [
      { play: 'floor', title: '얼음 부채꼴', desc: '빨갛지 않은 옆 조각으로 넘어가요' },
      { play: 'charge', title: '휘어지는 돌진', desc: '휘는 쪽 반대로 피해요' }
    ] },
    star_dragon: { style: 'dragon', light: '#f0a6ff', tall: 0.97, list: [
      { play: 'floor', title: '은하 소용돌이', desc: '도는 쪽을 보고 빈 곳으로 옮겨요' },
      { play: 'charge', title: '한 바퀴 돌진', desc: '동그라미 안쪽도 안전해요' }
    ] },
    thunder_giant: { style: 'giant', light: '#ffe27a', tall: 1, list: [
      { play: 'floor', title: '천둥 호령', desc: '「내 곁에」는 밖으로, 「저 멀리」는 보스 곁으로' },
      { play: 'spin', title: '회전 번개', desc: '화살표 쪽으로 함께 돌아요' },
      { play: 'charge', title: '대도약', desc: '큰 동그라미에서 얼른 나와요' }
    ] }
  };
  const MOVES = {
    slime: { play: 'move', title: '튕기는 물방울', desc: '벽에 튕겨 나올 쪽을 보고 비켜요' },
    storm: { play: 'move', title: '따라오는 비구름', desc: '친구에게서 떨어지고, 멈추면 빠져나와요' },
    lava: { play: 'move', title: '용암 파도', desc: '파도 사이 빈틈으로 들어가요' },
    frost: { play: 'move', title: '구르는 눈덩이', desc: '벽 뒤에 숨으면 눈덩이가 깨져요' },
    dragon: { play: 'move', title: '블랙홀', desc: '끌려가지 않게 바깥으로 계속 걸어요' },
    giant: { play: 'move', title: '천둥 탄막', desc: '멀리 떨어져서 탄환 사이 빈틈으로 걸어요' }
  };
  const ULT = { play: 'ult', title: '필살기 막기', desc: '체력이 보석까지 줄면 필살기! 다 같이 퀴즈로 막아요' };

  // 앞 단계와 달라진 점 한 줄 (함께하기와 혼자 하기에 똑같이 맞는 말만 쓴다)
  const NEWS = [
    '첫 보스예요! 빨간 곳만 잘 피하면 돼요',
    '1단계보다 더 세고, 더 빠르게 움직여요!',
    '체력이 절반이 되면 화가 나서 공격이 빨라져요!',
    '필살기가 3번으로 늘고, 돌진이 두 번 이어져요!',
    '싸우다 보면 가장자리에서 폭풍이 조여 와요!',
    '체력이 가장 많고, 경기장 전체에 번개를 쳐요!'
  ];
  const DANGER_MAX = 6;
  const SKULL = '<path d="M12 2C6.8 2 3 5.6 3 10.4c0 3 1.5 5.2 3.6 6.5V20c0 1.1.9 2 2 2h6.8c1.1 0 2-.9 2-2v-3.1c2.1-1.3 3.6-3.5 3.6-6.5C21 5.6 17.2 2 12 2Z"/><g class="bs-eye"><circle cx="8.4" cy="11" r="2.3"/><circle cx="15.6" cy="11" r="2.3"/><path d="M12 13.6l1.3 2.6h-2.6Z"/><path d="M10.4 19v3M13.6 19v3" fill="none" stroke-width="1.3"/></g>';

  const guideOf = (bossId) => GUIDES[bossId] || (bossId === 'magma_king' ? GUIDES.lava_golem : bossId === 'frost_emperor' ? GUIDES.frost_yeti : GUIDES.slime);

  // ---------------------------------------------------------------- 바닥
  // 이 단계의 실제 바닥 그림. wall(칸, 줄): 벽을 놓을 자리
  function paintFloor(stage, w, h, scale, wall) {
    const sheet = S.ArenaLook && S.ArenaLook.getTiles('boss_raid', stage);
    if (!sheet) return null; // 아직 그림을 불러오는 중
    const cols = Math.ceil(w / T), rows = Math.ceil(h / T);
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
    const g = c.getContext('2d');
    g.scale(scale, scale);
    const grid = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => (wall && wall(x, y) ? 1 : 0)));
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        S.Sprites.drawTileCell(g, sheet, 1, 1, x * T, y * T, T + 0.5, T + 0.5, 0.08);
        if ((x + y) % 2) { g.fillStyle = 'rgba(0, 0, 0, 0.06)'; g.fillRect(x * T, y * T, T, T); }
      }
    }
    const map = { tileSize: T, cols, rows, grid };
    S.ArenaLook.drawDeco(g, 'boss_raid', map, stage);
    if (wall) S.ArenaLook.drawWalls(g, sheet, map);
    return c;
  }

  // ---------------------------------------------------------------- 등장인물
  // 보스 그림은 자세를 기억하므로, 장면마다 따로 기억하는 사본을 쓴다
  function makeBoss(info, x, y, big) {
    const b = { x, y, homeX: x, homeY: y, spec: { patternStyle: guideOf(info.bossId).style }, patternIndex: 0, phase: 1, radius: 50, state: 0, left: false, alpha: 1 };
    b.draw = (ctx, time, more) => {
      const base = S.BossArt.get(info.bossId);
      if (!base) return;
      if (!b.art) b.art = Object.create(base, { now: { value: null, writable: true } });
      const r = base.r * big * 1.15;
      b.radius = base.r;
      ctx.save();
      ctx.globalAlpha = b.alpha;
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath(); ctx.ellipse(0, r + 8, r + 18, r * (b.flat || 0.42), 0, 0, TAU); ctx.fill();
      const lift = (more && more.lift) || 0;
      ctx.translate(0, -lift);
      S.BossArt.draw(ctx, b.art, { r, x: b.x, y: b.y, time, state: b.state, walk: 0, left: b.left, stun: false, dash: false, quiz: false, ult: false, defeat: null, squash: [1, 1], flash: 0, ...more, lift });
      ctx.restore();
    };
    return b;
  }

  function makeKid(charId, x, y, id = 1) {
    return { id, charId, x, y, homeX: x, homeY: y, radius: 22, ai: { dodgeDelay: 0.32 }, goal: null, path: [], step: 0, left: x > 500, run: false };
  }
  function walkKid(k, dt, speed = 225) {
    const to = k.path[0] || k.goal;
    k.run = false;
    if (!to) return;
    const dx = to.x - k.x, dy = to.y - k.y, d = Math.hypot(dx, dy);
    if (d < 5) { if (k.path.length) k.path.shift(); return; }
    const go = Math.min(d, speed * dt);
    k.x += dx / d * go; k.y += dy / d * go;
    k.run = true; k.step += dt * 11;
    if (Math.abs(dx) > 6) k.left = dx < 0;
  }
  function drawKid(ctx, k, time) {
    const size = 128, Sp = S.Sprites;
    const run = k.run ? Sp.getMoveSheet(k.charId, 1, true) : null;
    const sheet = Sp.getCharSheet(k.charId);
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath(); ctx.ellipse(0, 33, 32, 13, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#1b1430'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.scale(k.left ? -1 : 1, k.run ? 1 : 1 + Math.sin(time * 4 + k.id) * 0.02);
    if (run) Sp.drawRunFrame(ctx, run, k.step, -size / 2, -size * 0.67, size, size);
    else if (sheet) Sp.drawPoseCell(ctx, sheet, 0, -size / 2, -size * 0.67, size, size);
    ctx.restore();
  }
  // 피할 자리: 초록 동그라미와 통통 튀는 화살표
  function drawGoal(ctx, k, time) {
    const to = k.path.length ? k.path[k.path.length - 1] : k.goal;
    if (!to || Math.hypot(to.x - k.x, to.y - k.y) < 24) return;
    const hop = Math.abs(Math.sin(time * 6)) * 9;
    ctx.save();
    ctx.translate(to.x, to.y + 24);
    ctx.fillStyle = 'rgba(74, 222, 128, 0.42)'; ctx.strokeStyle = '#0d3a22'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 17, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#86ffb4'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.translate(0, -22 - hop);
    ctx.fillStyle = '#86ffb4'; ctx.strokeStyle = '#0d3a22'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-9, -30); ctx.lineTo(9, -30); ctx.lineTo(9, -14); ctx.lineTo(20, -14); ctx.lineTo(0, 8); ctx.lineTo(-20, -14); ctx.lineTo(-9, -14); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  function say(ctx, x, y, text, size, fill, k = 1) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(k, k);
    ctx.font = `${size}px ${GF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.3; ctx.strokeStyle = '#1b1430'; ctx.strokeText(text, 0, 0);
    ctx.fillStyle = fill; ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // ---------------------------------------------------------------- 공격 장면
  // 장면마다 tick(dt)과 draw(ctx, time)을 가진다. W: 장면의 가로 길이
  const SCENES = {
    floor(info, W, kid, special) {
      const H = VIEW_H, area = { x: 0, y: 0, w: W, h: H };
      const boss = makeBoss(info, W / 2, H / 2 - 16, 1);
      const walkable = (x, y) => x > 46 && x < W - 46 && y > 66 && y < H - 46 && Math.hypot(x - boss.x, y - boss.y) > 104;
      let atk = null, rest = 0.5;
      kid.x = W / 2 + 150; kid.y = H / 2 + 30;
      return {
        tick(dt) {
          kid.goal = null;
          if (!atk) {
            boss.state = 0;
            if ((rest -= dt) > 0) return;
            atk = S.FloorAttacks.begin(boss, special ? 1.5 : 2.1, 0, special || '');
            if (atk.arms) atk.axis = 1;
          }
          const ev = S.FloorAttacks.step(atk, dt);
          boss.state = atk.fired ? 3 : 2;
          if (ev === 'end') { atk = null; rest = 0.8; return; }
          if (atk.arms || !atk.fired) kid.goal = S.FloorAttacks.botGoal(atk, kid, walkable);
          walkKid(kid, dt, atk.arms ? 250 : 225);
        },
        draw(ctx, time) {
          if (atk) S.FloorAttacks.draw(ctx, { ...atk, prog: atk.elapsed / atk.duration }, area);
          if (atk && !atk.arms) drawGoal(ctx, kid, time);
          const acts = [[boss.y, () => boss.draw(ctx, time)], [kid.y, () => drawKid(ctx, kid, time)]];
          acts.sort((a, b) => a[0] - b[0]).forEach((a) => a[1]());
          if (atk && !atk.arms && boss.spec.patternStyle === 'giant') say(ctx, W * 0.17, 74, atk.turn ? '저 멀리!' : '내 곁에!', 66, '#ffe27a', back(atk.fired ? 1 : atk.elapsed / 0.25));
        }
      };
    },
    spin: (info, W, kid) => SCENES.floor(info, W, kid, 'spin'),

    charge(info, W, kid) {
      const H = VIEW_H, C = S.BossCharge, OFF = 4000;
      const boss = makeBoss(info, 118, H / 2 - 10, 1);
      const walkable = (x, y) => x > 46 && x < W - 46 && y > 56 && y < H - 40;
      const mid = { slime: 498, storm: 400, lava: 520, frost: 300, dragon: 296, giant: 438 }[boss.spec.patternStyle];
      let c = null, rest = 0.5, shake = 0;
      const reset = () => { boss.x = boss.homeX; boss.y = boss.homeY; kid.x = mid; kid.y = H / 2 + 6; kid.goal = null; kid.left = true; };
      reset();
      return {
        tick(dt) {
          shake = Math.max(0, shake - dt * 4);
          if (!c) {
            boss.state = 0; kid.run = false;
            boss.alpha = Math.min(1, boss.alpha + dt * 4);
            if ((rest -= dt) > 0) return;
            const far = { spec: boss.spec, x: boss.x + OFF, y: boss.y + OFF, radius: boss.radius, phase: 1, chargeSide: boss.chargeSide };
            c = C.begin(far, { x: far.x + 500, y: far.y }, { w: OFF * 3, h: OFF * 3, tile: T, wallAt: () => false }, { windup: 1.6, damage: 0 });
            boss.chargeSide = far.chargeSide;
            c.x -= OFF; c.y -= OFF; c.pts = c.pts.map(([x, y]) => [x - OFF, y - OFF]);
          }
          c.timer -= dt;
          if (c.phase === 'windup') {
            boss.state = 2;
            if (c.timer <= 0) C.startDash(c);
          } else if (c.phase === 'dash') {
            boss.state = 3;
            const p = C.move(c);
            if (p.landed) shake = 1;
            boss.x = p.x; boss.y = p.y;
            if (c.timer <= 0) { c.phase = 'recover'; c.timer = 1; }
          } else {
            boss.state = 0;
            if (c.timer < 0.3) boss.alpha = Math.max(0, c.timer / 0.3);
            if (c.timer <= 0) { c = null; rest = 0.6; reset(); return; }
          }
          // 점프는 동그라미 사이가 좁아 헷갈리므로 아예 바깥으로 나온다
          const out = { slime: 150, giant: 178 }[boss.spec.patternStyle];
          kid.goal = c.phase === 'recover' || c.maxTimer - c.timer < 0.3 && c.phase === 'windup' ? null : out ? { x: mid, y: H / 2 + out } : C.botGoal(c, kid, walkable);
          walkKid(kid, dt);
        },
        draw(ctx, time) {
          const v = c && C.pack(c);
          if (shake) ctx.translate(0, Math.sin(time * 60) * 5 * shake);
          if (v) C.draw(ctx, v, clamp(1 - c.timer / c.maxTimer, 0, 1), time);
          if (c && c.phase !== 'recover') drawGoal(ctx, kid, time);
          const lift = v ? C.liftAt(v, boss.x, boss.y) : 0;
          const acts = [[boss.y, () => boss.draw(ctx, time, { lift, dash: !!c && c.phase === 'dash' })], [kid.y, () => drawKid(ctx, kid, time)]];
          acts.sort((a, b) => a[0] - b[0]).forEach((a) => a[1]());
        }
      };
    },

    move(info, W, kid) {
      const H = VIEW_H, M = S.BossMoves, area = { x: 0, y: 0, w: W, h: H };
      const style = guideOf(info.bossId).style;
      const boss = makeBoss(info, style === 'slime' ? W / 2 : 120, H / 2 - 10, 1);
      const cols = Math.ceil(W / T);
      const wall = style === 'slime' ? (x, y) => x === 0 || y === 0 || x === cols - 1 || y === 8
        : style === 'frost' ? (x, y) => x === 13 && y >= 3 && y <= 5 : null;
      const solid = (x, y) => (wall ? wall(x, y) : false) || x < 0 || y < 0 || x >= cols || y >= 9;
      const walkable = (x, y) => x > 60 && x < W - 60 && y > 80 && y < H - 60 && !solid(Math.floor(x / T), Math.floor(y / T));
      const friend = style === 'storm' ? makeKid(kid.charId === 'bloom' ? 'spark' : 'bloom', 0, 0, 2) : null;
      let mv = null, view = null, rest = 0.5, pops = [], marks = [];
      const reset = () => {
        const at = { slime: [W * 0.76, H * 0.66], storm: [W * 0.5, H * 0.52], lava: [W * 0.6, H * 0.74], frost: [628, H / 2], dragon: [W * 0.55 + 96, H / 2 + 24], giant: [W * 0.66, H * 0.56] }[style];
        kid.x = at[0]; kid.y = at[1]; kid.goal = null; kid.path = []; kid.left = true;
        if (friend) { friend.x = W * 0.5 - 96; friend.y = H * 0.56; friend.left = false; }
      };
      reset();
      const field = { w: W, h: H, tile: wall ? T : 0, solid, wall: solid, walkable, open: () => true, people: [kid], n: 1, slow: 1.15 };
      // 물방울이 갈 길을 조금 앞서 보고 가장 넉넉히 비는 자리로 옮긴다
      function dodgeDrops() {
        const room = (x, y) => Math.min(...mv.items.map((it) => Math.min(...[0, 0.25, 0.5, 0.75, 1].map((t) => Math.hypot(it.x + it.vx * t - x, it.y + it.vy * t - y)))));
        if (!mv.items.length || room(kid.x, kid.y) > 125) return null;
        let best = null, far = room(kid.x, kid.y);
        for (let i = 0; i < 16; i++) {
          const x = kid.x + Math.cos(i * TAU / 16) * 90, y = kid.y + Math.sin(i * TAU / 16) * 90, d = walkable(x, y) && Math.hypot(x - boss.x, y - boss.y) > 130 ? room(x, y) : 0;
          if (d > far + 4) { far = d; best = { x, y }; }
        }
        return best;
      }
      function begin() {
        if (style === 'dragon') field.people = [{ id: 9, x: W * 0.55, y: H / 2 }];
        mv = M.begin(boss, field);
        mv.left = 0;
        if (style === 'dragon') field.people = [kid];
        if (style === 'lava') {
          const it = mv.items[0];
          Object.assign(it, { side: 0, dir: 1, at: 0, end: W, gaps: [H * 0.3], wait: 1.7, warn: 1.7 });
        }
        if (style === 'frost') kid.path = [{ x: 690, y: H / 2 - 128 }, { x: 800, y: H / 2 - 110 }, { x: 838, y: H / 2 }];
      }
      return {
        wall,
        tick(dt) {
          pops = pops.filter((p) => (p.t += dt) < 0.45);
          marks = marks.filter((m) => { m.t += dt; if (m.t < m.sec) return true; pops.push({ x: m.x, y: m.y, r: m.r, t: 0, hot: true }); return false; });
          if (!mv) {
            boss.state = 0; view = null;
            walkKid(kid, dt);
            if ((rest -= dt) <= 0) { if (style !== 'slime') reset(); begin(); }
            return;
          }
          for (const ev of M.step(mv, dt, boss, field)) {
            if (ev.k === 'burst') pops.push({ x: ev.x, y: ev.y, r: ev.r, t: 0, hot: !!ev.hurt });
            if (ev.k === 'lock') { marks.push({ x: ev.x, y: ev.y, r: ev.r, sec: ev.sec, t: 0 }); kid.path = [{ x: Math.min(W - 90, ev.x + ev.r + 70), y: kid.y }]; }
          }
          boss.state = mv.t < mv.warn ? 2 : mv.t < mv.warn + 0.7 ? 3 : 0;
          if (mv.done) { mv = null; view = null; rest = 1; kid.goal = null; return; }
          view = M.follow(view, M.pack(mv), dt);
          const tug = M.pull(mv, kid.x, kid.y);
          if (tug) { kid.x += tug[0] * dt; kid.y += tug[1] * dt; }
          if (style === 'slime') kid.goal = dodgeDrops();
          else if (!kid.path.length) kid.goal = M.botGoal(mv, kid, walkable, friend ? [friend] : []);
          walkKid(kid, dt, 235);
        },
        draw(ctx, time) {
          if (view) M.drawFloor(ctx, view, area, time, kid.id);
          for (const m of marks) S.FX.drawBossWarningTelegraph(ctx, { x: m.x, y: m.y, radius: m.r, chargeRatio: m.t / m.sec, icon: '⚡' }, time);
          if (style !== 'slime' && style !== 'dragon' && style !== 'giant') drawGoal(ctx, kid, time);
          const acts = [[boss.y, () => boss.draw(ctx, time)], [kid.y, () => drawKid(ctx, kid, time)]];
          if (friend) acts.push([friend.y, () => drawKid(ctx, friend, time)]);
          if (view) for (const b of M.bodies(ctx, view, time, kid.id)) acts.push([b.y, b.fn]);
          acts.sort((a, b) => a[0] - b[0]).forEach((a) => a[1]());
          for (const p of pops) { // 깨지거나 터지는 순간
            const k = p.t / 0.45;
            ctx.save();
            ctx.globalAlpha = 1 - k; ctx.lineWidth = 16 * (1 - k) + 2;
            ctx.strokeStyle = p.hot ? '#ffd166' : '#ffffff';
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.6 + 0.7 * k), 0, TAU); ctx.stroke();
            ctx.fillStyle = '#ffffff';
            for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + p.x; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * p.r * (0.5 + 1.1 * k), p.y + Math.sin(a) * p.r * (0.5 + 1.1 * k), 7 * (1 - k) + 1, 0, TAU); ctx.fill(); }
            ctx.restore();
          }
        }
      };
    },

    // 필살기: 보스 체력이 보석까지 줄면 힘을 모으고, 친구들이 퀴즈를 맞히면 보스가 기절한다
    ult(info, W, kid) {
      const H = VIEW_H;
      const boss = makeBoss(info, W * 0.3, H / 2 + 40, 1.12);
      const others = ['bloom', 'splash', 'dash'].filter((id) => id !== kid.charId).slice(0, 2);
      const kids = [kid, makeKid(others[0], 0, 0, 2), makeKid(others[1], 0, 0, 3)];
      kids.forEach((k, i) => { k.x = W * 0.6 + i * Math.min(150, W * 0.13); k.y = H / 2 + [96, 30, 110][i]; k.left = true; });
      const spec = (S.CONFIG.BOSS_STAGES || []).find((b) => b.id === info.bossId);
      const marks = info.stage > 6 ? [0.76, 0.5, 0.24] : (spec && spec.shieldThresholds) || [0.5];
      let t = 0, n = 0;
      const LEN = 6.2, FULL = 3.5; // 한 번 보여 주는 시간, 퀴즈를 다 맞히는 순간
      return {
        tick(dt) { t += dt; if (t >= LEN) { t -= LEN; n = (n + 1) % marks.length; } },
        draw(ctx, time) {
          const power = clamp((t - 0.9) / (FULL - 0.9), 0, 1), stun = t >= FULL;
          if (power && !stun) { // 모이는 힘
            ctx.save();
            ctx.translate(boss.x, boss.y + 40); ctx.scale(1, 0.5);
            ctx.fillStyle = `rgba(225, 29, 72, ${0.18 + power * 0.3})`; ctx.strokeStyle = '#ff6b81'; ctx.lineWidth = 6;
            ctx.beginPath(); ctx.arc(0, 0, 90 + power * 150, 0, TAU); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          boss.draw(ctx, time, { quiz: power > 0 && !stun, stun });
          if (stun) for (let i = 0; i < 3; i++) { // 기절한 별
            const a = time * 4 + i * TAU / 3;
            say(ctx, boss.x + Math.cos(a) * 62, boss.y - 118 + Math.sin(a) * 17, '★', 40, '#ffe27a');
          }
          kids.forEach((k, i) => {
            const at = 1.7 + i * 0.55;
            if (stun && t < FULL + 0.4) { // 맞힌 힘이 보스에게 날아간다
              const q = (t - FULL) / 0.4;
              say(ctx, k.x + (boss.x - k.x) * q, k.y - 60 + (boss.y - 40 - k.y + 60) * q, '★', 54, '#7dffb0');
            }
            drawKid(ctx, k, time);
            if (t <= 1.1 || t >= FULL + 0.2) return;
            const grow = back((t - (t < at ? 1.1 : at)) / 0.22);
            if (t < at) { say(ctx, k.x, k.y - 112, '?', 54, '#ffffff', grow); return; }
            ctx.strokeStyle = '#1b1430'; ctx.lineWidth = 19; // 맞힌 동그라미
            ctx.beginPath(); ctx.arc(k.x, k.y - 112, 20 * grow, 0, TAU); ctx.stroke();
            ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 9; ctx.stroke();
          });
          // 보스 체력 막대와 필살기가 나오는 자리의 보석
          const bw = Math.min(W * 0.7, 720), bx = (W - bw) / 2, by = 34, bh = 34;
          const from = n ? marks[n - 1] : 1, hp = from + (marks[n] - from) * clamp((t - 0.1) / 0.8, 0, 1);
          ctx.fillStyle = '#1b1430'; ctx.fillRect(bx - 7, by - 7, bw + 14, bh + 14);
          ctx.fillStyle = '#f2ab2e'; ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
          ctx.fillStyle = '#1b1430'; ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = '#e8365f'; ctx.fillRect(bx, by, bw * hp, bh);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.3)'; ctx.fillRect(bx, by + 3, bw * hp, 9);
          marks.forEach((m, i) => {
            const on = i === n && t > 0.9, z = on ? 1.15 + Math.sin(time * 9) * 0.12 : 1;
            ctx.save();
            ctx.translate(bx + bw * m, by + bh / 2); ctx.rotate(TAU / 8); ctx.scale(z, z); ctx.lineJoin = 'round';
            ctx.fillStyle = on ? '#fff3b0' : i < n ? '#6b6789' : '#6fd3ff'; ctx.strokeStyle = '#1b1430'; ctx.lineWidth = 6;
            ctx.fillRect(-16, -16, 32, 32); ctx.strokeRect(-16, -16, 32, 32);
            ctx.restore();
          });
        }
      };
    }
  };

  // ---------------------------------------------------------------- 왼쪽 무대의 보스
  function heroScene(canvas, info) {
    const guide = guideOf(info.bossId);
    const boss = makeBoss(info, 0, 0, 1);
    boss.x = boss.y = 0; boss.flat = 0.24;
    return (ctx, w, h, time, t) => {
      const base = S.BossArt.get(info.bossId);
      if (!base) return;
      const tall = h * 0.735 * guide.tall / 1.15, k = tall / base.top; // 단계가 오를수록 화면에서도 더 크다
      const drop = clamp(t / 0.32, 0, 1), land = clamp((t - 0.32) / 0.4, 0, 1);
      const loop = (t - 1.6) % 5.2;
      boss.state = t > 1.6 && loop > 3 ? (loop < 3.9 ? 2 : loop < 4.6 ? 3 : 0) : 0;
      ctx.translate(w / 2, h * 0.955 - (base.r * 1.15 + 14) * k);
      ctx.scale(k, k);
      const sq = t > 0.32 ? 1 - Math.sin(land * Math.PI) * 0.16 : 1.08;
      boss.draw(ctx, time, { lift: (1 - drop * drop) * base.top * 1.6, squash: [2 - sq, sq], ult: t > 0.75 && t < 0.8 });
    };
  }

  // ---------------------------------------------------------------- 화면
  let running = 0; // 새 소개 화면이 열리면 앞의 것은 멈춘다

  function play(root, info, list) {
    const my = ++running;
    const heroCv = root.querySelector('.bs-hero');
    const hero = heroScene(heroCv, info);
    const floorCv = root.querySelector('.bs-ground');
    const shows = [...root.querySelectorAll('.bs-show canvas')].map((cv, i) => ({ cv, play: list[i].play, scene: null, floor: null }));
    let start = 0, last = 0, seen = false, waited = 0, sizeKey = '';

    function fit(cv) {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      cv.width = Math.max(2, Math.round(cv.clientWidth * dpr)); cv.height = Math.max(2, Math.round(cv.clientHeight * dpr));
    }
    function layout() {
      fit(heroCv); fit(floorCv);
      floorCv.dataset.done = '';
      for (const s of shows) {
        fit(s.cv);
        s.W = VIEW_H * s.cv.width / s.cv.height;
        if (s.play !== 'ult') s.W = Math.max(s.W, 960);
        s.k = s.cv.width / s.W;
        s.scene = SCENES[s.play](info, s.W, makeKid(info.hero || 'spark', 0, 0));
        s.floor = null;
      }
    }
    function ground() { // 무대 바닥: 이 단계의 바닥을 어둡게 깔고 보스 쪽에만 빛을 비춘다
      const g = floorCv.getContext('2d'), w = floorCv.width, h = floorCv.height, k = Math.max(0.6, h / 760);
      const img = paintFloor(info.stage, w / k, h / k, k);
      if (!img) return;
      g.drawImage(img, 0, 0);
      floorCv.dataset.done = '1';
    }

    function frame(ts) {
      if (my !== running) return;
      const shown = root.isConnected && root.clientWidth > 0;
      if (!shown) {
        if (seen || (waited += 1) > 150) return; // 닫혔거나, 끝내 열리지 않았다
        setTimeout(() => frame(performance.now()), 100);
        return;
      }
      requestAnimationFrame(frame);
      if (!seen) { seen = true; start = last = ts; }
      if (ts - last < 30 && last !== start) return; // 1초에 30번이면 충분하고 크롬북에도 가볍다
      const key = `${root.clientWidth}x${root.clientHeight}`;
      if (key !== sizeKey) { sizeKey = key; layout(); }
      const dt = Math.min(0.05, (ts - last) / 1000), time = ts / 1000, t = (ts - start) / 1000;
      last = ts;
      if (!floorCv.dataset.done) ground();
      const hc = heroCv.getContext('2d');
      hc.setTransform(1, 0, 0, 1, 0, 0);
      hc.clearRect(0, 0, heroCv.width, heroCv.height);
      hero(hc, heroCv.width, heroCv.height, time, t);
      for (const s of shows) {
        s.scene.tick(dt);
        if (!s.floor) s.floor = paintFloor(info.stage, s.W, s.cv.height / s.k, s.k, s.scene.wall);
        const c = s.cv.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0);
        if (s.floor) c.drawImage(s.floor, 0, 0); else { c.fillStyle = '#2a2b52'; c.fillRect(0, 0, s.cv.width, s.cv.height); }
        c.setTransform(s.k, 0, 0, s.k, 0, (s.cv.height - VIEW_H * s.k) / 2);
        s.scene.draw(c, time);
      }
    }
    frame(performance.now());
  }

  function renderInto(container, info) {
    if (S.BossImpact) S.BossImpact.prepare(info.bossId); // 바닥 효과도 미리 그려 둔다
    if (S.BossArt) S.BossArt.get(info.bossId); // 소개를 보는 동안 움직임 그림을 미리 불러온다
    const guide = guideOf(info.bossId);
    const list = [...guide.list];
    if (S.BossMoves && MOVES[info.move]) list.splice(2, list.length, MOVES[info.move]); // 장면은 필살기까지 네 개만 보여 준다
    list.push(ULT);
    const land = S.Terrain.info(info.stage);
    const n = clamp(info.stage || 1, 1, DANGER_MAX);
    const skulls = Array.from({ length: DANGER_MAX }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}" style="--i:${i}" aria-hidden="true">${SKULL}</svg>`).join('');
    const wait = !info.manualHold ? `${Math.ceil(info.duration || 10)}초 후 전투 시작!` : info.allowSkip ? '' : '선생님이 시작하면 바로 출발해요!';

    container.innerHTML = `
      <canvas class="bs-ground" aria-hidden="true"></canvas>
      <div class="bs-light" style="--light:${guide.light}" aria-hidden="true"></div>
      <div class="bs-left">
        <div class="bs-crest">${info.stage}단계 보스</div>
        <h2 class="bs-name">${info.bossName}</h2>
        <canvas class="bs-hero" aria-hidden="true"></canvas>
        <div class="bs-skulls lv${n}" role="img" aria-label="위험도 ${DANGER_MAX}개 중 ${n}개">${skulls}</div>
        <p class="bs-news">${NEWS[info.stage - 1] || '모든 보스가 더 강해져서 돌아왔어요!'}</p>
        <div class="bs-sign"><b>${land.name}</b><span>${land.tip}</span></div>
      </div>
      <div class="bs-right">
        <div class="bs-shows n${list.length}">${list.map((g, i) => `
          <div class="bs-show" style="--i:${i}">
            <div class="bs-win"><canvas aria-hidden="true"></canvas><i></i><i></i><i></i><i></i></div>
            <b>${g.title}</b>
            <p>${g.desc}</p>
          </div>`).join('')}
        </div>
        <div class="bs-foot">
          <div id="bi-countdown-text" class="bs-wait">${wait}</div>
          ${info.allowSkip ? '<button id="btn-bi-skip" class="bs-go">전투 시작!</button>' : ''}
        </div>
      </div>`;
    play(container, info, list);
  }

  return { renderInto };
})();
