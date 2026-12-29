// 별빛 아레나 — 보스마다 하나씩 있는 특별 공격 (함께하기 보스전 전용).
// 학생 화면, 교사 화면, 서버(server/raid_sim.js)가 이 파일 하나를 같이 쓴다. 보이는 모양과 맞는 범위가 같은 값에서 나온다.
//   슬라임: 튕기는 물방울, 먹구름: 따라오는 비구름, 거북: 용암 파도, 설인: 구르는 눈덩이, 용: 블랙홀, 거신: 천둥 탄막
(function (root) {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // warn: 예고(초), power: 강한 공격(heavyDamage)에 곱하는 값, count: [1페이즈, 2페이즈부터]에 더하는 수, per: 몇 명마다 하나씩 느는지
  // mix: 겹쳐 나오는 공격. drops: 학생 자리에 떨어지는 동그라미 수(16명 기준), ring: 보스에게서 나가는 탄환 수, at: 시작한 뒤 첫 번째까지, every: 그다음까지, until: 이때까지만(초)
  const KINDS = {
    slime: {
      name: '튕기는 물방울', banner: '💧 튕기는 물방울! 벽 쪽을 조심해요!', color: '#7dd3fc',
      warn: 0.9, sec: 5.2, power: 1, count: [2, 3], per: 4, max: 9, r: 40, speed: 235, again: 1.2,
      mix: { drops: 2, at: 0.6, every: 2.4, until: 4 }
    },
    storm: {
      name: '따라오는 비구름', banner: '🌧️ 비구름! 멈추면 빠져나와요!', color: '#fde047',
      warn: 0.6, sec: 2.3, power: 1.05, count: [2, 3], per: 4, max: 8, r: 92, speed: 250, strike: 0.9,
      mix: { ring: 8, at: 0.4, every: 1.5, until: 2.2 }
    },
    lava: {
      name: '용암 파도', banner: '🌊 용암 파도! 빈틈으로 들어가요!', color: '#fdba74',
      warn: 1.5, power: 1, waves: [1, 2], every: 1.3, half: 30, speed: 640, gaps: 4, gap: 150,
      mix: { ring: 7, at: 0.4, every: 1.6, until: 3.4 }
    },
    frost: {
      name: '구르는 눈덩이', banner: '⛄ 눈덩이! 벽 뒤에 숨거나 비켜요!', color: '#e0f2fe',
      warn: 0.85, power: 1, count: [1, 2], per: 4, max: 8, volleys: [2, 3], every: 1.25, r: [30, 84], grow: 620, speed: [270, 470],
      mix: { drops: 2, at: 0.5, every: 1.9, until: 3 }
    },
    dragon: {
      name: '블랙홀', banner: '🕳️ 블랙홀! 바깥으로 계속 걸어요!', color: '#e9d5ff',
      warn: 0.8, sec: 2.8, power: 1.2, holes: [1, 2], r: 175, reach: 390, pull: 118,
      mix: { ring: 8, at: 0.3, every: 1.1, until: 2.4 }
    },
    // 탄막: 탄환 하나하나를 보내지 않고 시작 각도(a), 도는 쪽(d), 세기(hard)만 보낸다. 서버와 화면이 plan()으로 똑같은 탄환을 만든다
    // 벽과 상자에 막히므로 뒤에 숨을 수 있다. reach: 탄환이 날아가는 거리, r: 보이는 크기, touch: 맞는 크기(보이는 것보다 작아 스치면 봐준다), again: 같은 사람이 다시 맞기까지(초), bend: 날아가며 휘는 정도
    giant: {
      name: '천둥 탄막', banner: '🌩️ 천둥 탄막! 벽 뒤나 빈틈으로!', color: '#fde047',
      lines: ['피할 수 있다면 피해 보아라!', '온 하늘이 나의 천둥이다!'], dark: '#4338ca', // 보스가 등장하며 하는 말과 띠 색
      warn: 2.1, power: 0.5, reach: 860, r: 15, touch: 8, again: 0.75, bend: 0.35
    }
  };
  // 비구름이 멈춘 뒤 번개가 치기까지. 빠른 단계에서도 걸어 나올 시간은 남긴다
  const strikeSec = (field) => Math.max(field.least || 0.78, KINDS.storm.strike * (field.slow || 1));
  const has = (style) => !!KINDS[style];

  // 탄막의 탄환 목록 [나오는 때(초), 각도, 빠르기, 휘는 쪽, 색]. 소용돌이 → 엇갈리는 꽃 → 사방으로 터지는 고리
  const plans = new Map();
  function plan(a, d, hard) {
    const key = `${a}:${d}:${hard}`;
    if (plans.has(key)) return plans.get(key);
    const list = [];
    const base = a * TAU / 360;
    // 초등학생이 빈틈을 보고 걸어 들어갈 수 있을 만큼만 쏜다
    const arms = 5 + hard;
    for (let i = 0; i < 14; i++) for (let j = 0; j < arms; j++) list.push([i * 0.21, base + d * i * 0.238 + j * TAU / arms, 205, d, 0]);
    const petals = 4 + hard;
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < petals; j++) {
        list.push([3 + i * 0.3, base + i * 0.255 + j * TAU / petals, 190, 1, 1]);
        list.push([3 + i * 0.3, base - i * 0.255 + (j + 0.5) * TAU / petals, 190, -1, 0]);
      }
    }
    const ring = 18 + hard * 2;
    for (let i = 0; i < 3; i++) for (let j = 0; j < ring; j++) list.push([5.8 + i * 0.75, base + (j + (i % 2) * 0.5) * TAU / ring, 245, 0, 2]);
    list.sort((p, q) => p[0] - q[0]);
    list.end = list[list.length - 1][0];
    if (plans.size > 12) plans.clear();
    plans.set(key, list);
    return list;
  }
  // 탄환이 벽이나 상자에 막히는 거리. 휘어 가는 길을 따라 짚어 본다. solid(칸, 줄): 막힌 칸인지
  function stopAt(m, s) {
    const k = KINDS.giant;
    for (let far = 46; far < k.reach; far += 10) {
      const ang = s[1] + s[3] * k.bend * far / k.reach;
      if (m.solid(Math.floor((m.x + Math.cos(ang) * far) / m.tile), Math.floor((m.y + Math.sin(ang) * far) / m.tile))) return far;
    }
    return k.reach;
  }
  // 탄막이 시작되고 t초 뒤에 날고 있는 탄환마다 fn(x, y, 탄환, 날아간 거리)을 부른다. fn이 true를 돌려주면 멈춘다
  function eachShot(m, t, fn) {
    const k = KINDS.giant;
    const list = plan(m.a, m.d, m.hard);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const age = t - s[0];
      if (age < 0) return;
      const far = 46 + age * s[2];
      if (far > k.reach) continue;
      if (m.solid && far > (m.stops[i] ??= stopAt(m, s))) continue; // 처음 나올 때 한 번만 짚는다
      const ang = s[1] + s[3] * k.bend * far / k.reach;
      if (fn(m.x + Math.cos(ang) * far, m.y + Math.sin(ang) * far, s, far)) return;
    }
  }
  // 보스가 이 공격에 매여 있는지. 탄막은 마지막 탄환이 나간 뒤 남은 탄환이 날아가는 동안 다음 공격을 준비한다
  const busy = (mv) => !!mv && (mv.style !== 'giant' || mv.t < mv.warn + plan(mv.a, mv.d, mv.hard).end + 0.4);

  const shuffle = (list) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const howMany = (k, hard, n) => clamp(k.count[hard] + Math.round(n / k.per), 2, k.max);

  // field: { w, h, tile, solid(col, row): 벽이나 상자인지, wall(col, row): 벽인지, walkable(x, y), open(x, y): 둘레에 벽도 덤불도 없는지, people: 싸우는 학생들, n: 모두 몇 명, slow: 예고 시간 배율, least: 가장 짧은 예고(초) }
  function begin(boss, field) {
    const style = boss.spec.patternStyle;
    const k = KINDS[style];
    const hard = boss.phase >= 2 ? 1 : 0;
    const mv = { style, t: 0, hard, warn: Math.max(field.least || 0, k.warn * (field.slow || 1)), items: [], hit: new Map(), next: 1, left: 0, done: false };
    if (style === 'slime') {
      const n = howMany(k, hard, field.n);
      const off = Math.random() * TAU;
      for (let i = 0; i < n; i++) {
        let a = off + i * TAU / n;
        const quarter = Math.abs(Math.sin(a * 2)); // 가로세로로만 오가지 않게 조금 튼다
        if (quarter < 0.35) a += 0.24;
        mv.items.push({ id: mv.next++, x: boss.x, y: boss.y, vx: Math.cos(a) * k.speed, vy: Math.sin(a) * k.speed, r: k.r });
      }
    } else if (style === 'storm') {
      const list = shuffle(field.people);
      const n = Math.min(list.length, howMany(k, hard, field.n));
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n;
        mv.items.push({ id: mv.next++, x: boss.x + Math.cos(a) * 60, y: boss.y + Math.sin(a) * 40, vx: 0, vy: 0, r: k.r, who: list[i].id, st: 0 });
      }
    } else if (style === 'lava') {
      mv.left = k.waves[hard];
      mv.side = Math.floor(Math.random() * 4);
      addWave(mv, field);
    } else if (style === 'frost') {
      mv.left = k.volleys[hard];
      addVolley(mv, boss, field);
    } else if (style === 'giant') {
      Object.assign(mv, { x: boss.x, y: boss.y, a: Math.floor(Math.random() * 360), d: Math.random() < 0.5 ? 1 : -1, warn: k.warn, beat: 0, solid: field.solid, tile: field.tile, stops: [] });
    } else {
      const list = shuffle(field.people);
      for (let i = 0; i < k.holes[hard] && list.length; i++) {
        // 둘째 블랙홀은 첫째와 겹치지 않는 자리에 둔다
        const at = i ? list.find((p) => Math.hypot(p.x - mv.items[0].x, p.y - mv.items[0].y) > k.reach * 1.5) : list[0];
        if (!at) break;
        // 벽이나 덤불에 가리지 않는 가까운 자리를 고른다
        const x0 = clamp(at.x, field.tile * 4, field.w - field.tile * 4);
        const y0 = clamp(at.y, field.tile * 4, field.h - field.tile * 4);
        let spot = [x0, y0];
        for (let t = 0; t < 40; t++) {
          const d = t * 5;
          const x = clamp(x0 + Math.cos(t * 2.4) * d, field.tile * 4, field.w - field.tile * 4);
          const y = clamp(y0 + Math.sin(t * 2.4) * d, field.tile * 4, field.h - field.tile * 4);
          if (field.open(x, y)) { spot = [x, y]; break; }
        }
        mv.items.push({ id: mv.next++, x: spot[0], y: spot[1], vx: 0, vy: 0, r: k.r, st: 0 });
      }
    }
    return mv;
  }

  // 파도 하나. side: 0 왼쪽에서, 1 오른쪽에서, 2 위에서, 3 아래에서. gaps: 빈틈의 가운데 (파도가 가로지르는 쪽 좌표)
  function addWave(mv, field) {
    const k = KINDS.lava;
    const flat = mv.side < 2; // 가로로 밀려오는 파도
    const from = field.tile;
    const across = (flat ? field.h : field.w) - from * 2;
    const along = (flat ? field.w : field.h) - from * 2;
    const n = Math.max(3, Math.round(k.gaps * across / 1232));
    let best = null;
    for (let t = 0; t < 16; t++) {
      const cell = across / n;
      const gaps = Array.from({ length: n }, (_, i) => Math.round(from + clamp((i + 0.5) * cell + (Math.random() - 0.5) * (cell - k.gap) * 0.9, k.gap / 2, across - k.gap / 2)));
      // 어디에 서 있든 가까운 빈틈이 벽에 막혀 있지 않은 배치를 고른다
      let far = 0;
      for (let u = from + 28; u < from + along; u += 56) {
        const open = gaps.filter((g) => field.walkable(flat ? u : g, flat ? g : u));
        for (let v = from + 28; v < from + across; v += 56) {
          if (field.walkable(flat ? u : v, flat ? v : u)) far = Math.max(far, open.length ? Math.min(...open.map((g) => Math.abs(g - v))) : 999);
        }
      }
      if (!best || far < best.far) best = { far, gaps };
      if (best.far < 230) break;
    }
    const start = mv.side % 2 ? (flat ? field.w : field.h) - from : from;
    const dir = mv.side % 2 ? -1 : 1;
    mv.items.push({
      id: mv.next++, side: mv.side, at: start, end: start + dir * along, dir, gaps: best.gaps, wait: mv.t + mv.warn, warn: mv.warn, st: 0, x: 0, y: 0, vx: 0, vy: 0
    });
    mv.left -= 1;
    mv.again = mv.t + k.every;
  }

  // 눈덩이의 크기: 굴러간 거리에 따라 커진다
  const ballR = (go) => { const k = KINDS.frost; return k.r[0] + (k.r[1] - k.r[0]) * Math.min(1, go / k.grow); };

  // 보스에서 학생 쪽으로 눈덩이를 여러 개 굴린다. 처음 만나는 벽에서 깨진다
  function addVolley(mv, boss, field) {
    const k = KINDS.frost;
    const n = howMany(k, mv.hard, field.n);
    const used = [];
    for (const p of shuffle(field.people)) {
      if (used.length >= n) break;
      const a = Math.atan2(p.y - boss.y, p.x - boss.x);
      if (used.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.42)) continue; // 같은 쪽으로 겹쳐 굴리지 않는다
      used.push(a);
      const c = Math.cos(a);
      const s = Math.sin(a);
      let len = 40;
      for (; len < 2200; len += 8) {
        const tip = len + ballR(len) * 0.7;
        if (field.wall(Math.floor((boss.x + c * tip) / field.tile), Math.floor((boss.y + s * tip) / field.tile))) break;
      }
      mv.items.push({ id: mv.next++, x: boss.x, y: boss.y, sx: boss.x, sy: boss.y, a, len, go: 0, r: ballR(0), wait: mv.t + mv.warn, warn: mv.warn, st: 0, vx: 0, vy: 0 });
    }
    mv.left -= 1;
    mv.again = mv.t + k.every;
  }

  // 시간을 보낸다. 돌려주는 값은 이번에 일어난 일: { k: 'go' | 'lock' | 'burst' | 'warn', x, y, r, hurt }
  function step(mv, dt, boss, field) {
    const k = KINDS[mv.style];
    const out = [];
    const before = mv.t;
    mv.t += dt;
    const started = before < mv.warn && mv.t >= mv.warn;
    if (mv.style === 'slime') {
      if (started) out.push({ k: 'go' });
      if (mv.t < mv.warn) { for (const it of mv.items) { it.x = boss.x; it.y = boss.y; } return out; }
      const blocked = (x, y) => {
        const q = k.r * 0.72;
        for (const [ox, oy] of [[-q, -q], [q, -q], [-q, q], [q, q], [0, -q], [0, q], [-q, 0], [q, 0]]) {
          if (field.solid(Math.floor((x + ox) / field.tile), Math.floor((y + oy) / field.tile))) return true;
        }
        return false;
      };
      for (const it of mv.items) {
        const stuck = blocked(it.x, it.y);
        const nx = it.x + it.vx * dt;
        if (!stuck && blocked(nx, it.y)) { it.vx *= -1; it.sq = mv.t; } else it.x = nx;
        const ny = it.y + it.vy * dt;
        if (!stuck && blocked(it.x, ny)) { it.vy *= -1; it.sq = mv.t; } else it.y = ny;
        it.x = clamp(it.x, field.tile + k.r * 0.7, field.w - field.tile - k.r * 0.7);
        it.y = clamp(it.y, field.tile + k.r * 0.7, field.h - field.tile - k.r * 0.7);
      }
      if (mv.t >= mv.warn + k.sec) {
        for (const it of mv.items) out.push({ k: 'burst', x: it.x, y: it.y, r: it.r });
        mv.done = true;
      }
    } else if (mv.style === 'storm') {
      if (started) out.push({ k: 'go' });
      const lockAt = mv.warn + k.sec;
      for (const it of mv.items) {
        if (it.st) { it.vx = it.vy = 0; continue; }
        if (mv.t < mv.warn) continue;
        const p = field.people.find((q) => q.id === it.who);
        if (!p || mv.t >= lockAt) {
          it.st = 1;
          it.vx = it.vy = 0;
          out.push({ k: 'lock', x: it.x, y: it.y, r: it.r, sec: strikeSec(field) });
          it.gone = mv.t + strikeSec(field);
          continue;
        }
        const dx = p.x - it.x;
        const dy = p.y - it.y;
        const d = Math.hypot(dx, dy) || 1;
        const v = Math.min(d > 260 ? k.speed * 1.7 : k.speed, d * 6); // 멀리 있으면 빨리 날아온다
        const e = 1 - Math.exp(-5 * dt); // 살짝 늦게 따라온다
        it.vx += (dx / d * v - it.vx) * e;
        it.vy += (dy / d * v - it.vy) * e;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
      }
      mv.items = mv.items.filter((it) => !it.gone || mv.t < it.gone);
      if (!mv.items.length) mv.done = true;
    } else if (mv.style === 'lava') {
      if (mv.left > 0 && mv.t >= mv.again) { addWave(mv, field); out.push({ k: 'warn' }); }
      for (const it of mv.items) {
        if (mv.t < it.wait) continue;
        if (!it.st) { it.st = 1; out.push({ k: 'go' }); }
        it.at += it.dir * k.speed * dt;
      }
      mv.items = mv.items.filter((it) => (it.end - it.at) * it.dir > -k.half);
      if (!mv.items.length && mv.left <= 0) mv.done = true;
    } else if (mv.style === 'frost') {
      if (mv.left > 0 && mv.t >= mv.again && field.people.length) { addVolley(mv, boss, field); out.push({ k: 'warn' }); }
      let rolled = false;
      for (const it of mv.items) {
        if (mv.t < it.wait) continue;
        if (!it.st) { it.st = 1; rolled = true; }
        const v = Math.min(k.speed[1], k.speed[0] + (mv.t - it.wait) * 210);
        it.go += v * dt;
        it.r = ballR(it.go);
        it.vx = Math.cos(it.a) * v;
        it.vy = Math.sin(it.a) * v;
        it.x = it.sx + Math.cos(it.a) * it.go;
        it.y = it.sy + Math.sin(it.a) * it.go;
        if (it.go >= it.len) { it.st = 2; out.push({ k: 'burst', x: it.x, y: it.y, r: it.r }); }
      }
      if (rolled) out.push({ k: 'go' });
      mv.items = mv.items.filter((it) => it.st !== 2);
      if (!mv.items.length && (mv.left <= 0 || !field.people.length)) mv.done = true;
    } else if (mv.style === 'giant') {
      const t = mv.t - mv.warn;
      for (const at of [0, 1.5, 3, 4.2, 5.8, 6.55, 7.3]) if (before - mv.warn < at && t >= at) out.push({ k: 'go' }); // 소리와 몸짓
      if (t > plan(mv.a, mv.d, mv.hard).end + (k.reach - 46) / 245) mv.done = true;
    } else {
      if (started) { out.push({ k: 'go' }); for (const it of mv.items) it.st = 1; }
      if (mv.t >= mv.warn + k.sec) {
        for (const it of mv.items) out.push({ k: 'burst', x: it.x, y: it.y, r: it.r, hurt: true });
        mv.done = true;
      }
    }
    return out;
  }

  // 파도 기준 좌표: along은 밀려가는 쪽, across는 가로지르는 쪽
  const inGap = (it, across, spare) => it.gaps.some((g) => Math.abs(across - g) <= KINDS.lava.gap / 2 + spare);

  // 굴러다니는 것에 닿았는지. 닿았으면 부딪힌 것({ x, y })을 돌려준다. 같은 것에 잇달아 맞지 않는다
  function strike(mv, id, who) {
    const k = KINDS[mv.style];
    const reach = (who.radius || 20) * 0.65;
    if (mv.style === 'slime') {
      if (mv.t < mv.warn || mv.t - (mv.hit.has(id) ? mv.hit.get(id) : -9) < k.again) return null;
      const it = mv.items.find((q) => Math.hypot(q.x - who.x, q.y - who.y) <= q.r * 0.88 + reach);
      if (it) mv.hit.set(id, mv.t);
      return it || null;
    }
    if (mv.style === 'giant') {
      if (mv.t < mv.warn || mv.t - (mv.hit.has(id) ? mv.hit.get(id) : -9) < k.again) return null;
      let hit = null;
      const near = k.touch + (who.radius || 20) * 0.55;
      eachShot(mv, mv.t - mv.warn, (x, y) => Math.abs(x - who.x) < near && Math.hypot(x - who.x, y - who.y) < near && (hit = { x, y }));
      if (hit) mv.hit.set(id, mv.t);
      return hit;
    }
    if (mv.style !== 'lava' && mv.style !== 'frost') return null;
    for (const it of mv.items) {
      if (it.st !== 1 || mv.hit.has(`${it.id}:${id}`)) continue;
      const flat = it.side < 2;
      const on = mv.style === 'lava'
        ? Math.abs((flat ? who.x : who.y) - it.at) <= k.half + reach * 0.5 && !inGap(it, flat ? who.y : who.x, 6)
        : Math.hypot(it.x - who.x, it.y - who.y) <= it.r * 0.92 + reach;
      if (!on) continue;
      mv.hit.set(`${it.id}:${id}`, 1);
      return mv.style === 'frost' ? it : { x: flat ? who.x - it.dir * 40 : who.x, y: flat ? who.y : who.y - it.dir * 40 };
    }
    return null;
  }

  // 블랙홀이 이 자리의 캐릭터를 끌어당기는 속도 [가로, 세로]. 서버와 학생 화면이 같은 값을 쓴다
  function pull(mv, x, y) {
    if (!mv || mv.style !== 'dragon') return null;
    const k = KINDS.dragon;
    let vx = 0;
    let vy = 0;
    for (const it of mv.items) {
      if (it.st !== 1) continue;
      const dx = it.x - x;
      const dy = it.y - y;
      const d = Math.hypot(dx, dy);
      if (d >= k.reach || d < 4) continue;
      const v = k.pull * Math.min(1, (k.reach - d) / 60) * Math.min(1, d / 40);
      vx += dx / d * v;
      vy += dy / d * v;
    }
    return vx || vy ? [vx, vy] : null;
  }

  // 탄막을 피해 봇이 갈 곳: 여덟 방향과 제자리 가운데 1초 안에 탄환이 가장 덜 스치는 쪽
  function weave(mv, bot, walkable) {
    const ai = bot.ai;
    if (ai.weaveOf === mv && mv.t < ai.weaveAt) return ai.weaveTo;
    ai.weaveOf = mv;
    ai.weaveAt = mv.t + 0.14 + ai.dodgeDelay * 0.12;
    const speed = 195;
    const times = [0.12, 0.3, 0.5, 0.75, 1];
    const ways = [[0, 0]];
    for (let i = 0; i < 8; i++) ways.push([Math.cos(i * TAU / 8), Math.sin(i * TAU / 8)]);
    const cost = ways.map(([c, s], i) => (i && !walkable(bot.x + c * 70, bot.y + s * 70) ? 1e6 : i ? 0.15 : 0));
    times.forEach((dt) => eachShot(mv, mv.t - mv.warn + dt, (x, y) => {
      if (Math.abs(x - bot.x) > 280 || Math.abs(y - bot.y) > 280) return;
      ways.forEach(([c, s], i) => {
        const gap = Math.hypot(x - bot.x - c * speed * dt, y - bot.y - s * speed * dt);
        if (gap < 46) cost[i] += (gap < 24 ? 5 : (46 - gap) / 22) * (1.3 - dt);
      });
    }));
    const near = Math.hypot(bot.x - mv.x, bot.y - mv.y);
    ways.forEach(([c, s], i) => { // 가까울수록 빽빽하니 멀어지는 쪽을 조금 더 좋아한다
      if (near < 420) cost[i] += 0.6 * (1 - (c * (bot.x - mv.x) + s * (bot.y - mv.y)) / (near || 1));
    });
    const best = cost.indexOf(Math.min(...cost));
    ai.weaveTo = { x: bot.x + ways[best][0] * 90, y: bot.y + ways[best][1] * 90 };
    return ai.weaveTo;
  }

  // 봇이 갈 곳. 위험하지 않으면 null
  function botGoal(mv, bot, walkable, friends) {
    const wait = bot.ai.dodgeDelay;
    if (mv.style === 'giant') return mv.t < mv.warn - 0.6 + wait ? null : weave(mv, bot, walkable);
    const side = (nx, ny, far) => { // 두 옆 가운데 걸을 수 있는 쪽
      for (const d of [far, far * 0.6]) {
        if (walkable(bot.x + nx * d, bot.y + ny * d)) return { x: bot.x + nx * d, y: bot.y + ny * d };
      }
      return walkable(bot.x - nx * far, bot.y - ny * far) ? { x: bot.x - nx * far, y: bot.y - ny * far } : null;
    };
    if (mv.style === 'slime') {
      if (mv.t < mv.warn) return null;
      let worst = null;
      for (const it of mv.items) {
        const dx = bot.x - it.x;
        const dy = bot.y - it.y;
        const v2 = it.vx * it.vx + it.vy * it.vy;
        const t = clamp((dx * it.vx + dy * it.vy) / v2, 0, 0.95 - wait * 0.4);
        const gap = Math.hypot(dx - it.vx * t, dy - it.vy * t);
        if (gap < it.r + 30 && t > 0 && (!worst || t < worst.t)) worst = { t, it, dx, dy };
      }
      if (!worst) return null;
      const v = Math.hypot(worst.it.vx, worst.it.vy);
      const nx = -worst.it.vy / v;
      const ny = worst.it.vx / v;
      const s = worst.dx * nx + worst.dy * ny >= 0 ? 1 : -1;
      return side(nx * s, ny * s, 110);
    }
    if (mv.style === 'storm') {
      const mine = mv.items.find((it) => it.who === bot.id && !it.st);
      if (!mine || mv.t < mv.warn + wait) return null;
      let near = null;
      let nd = 210;
      for (const f of friends) {
        const d = Math.hypot(f.x - bot.x, f.y - bot.y);
        if (f !== bot && d < nd) { nd = d; near = f; }
      }
      if (!near) return null;
      return side((bot.x - near.x) / (nd || 1), (bot.y - near.y) / (nd || 1), 130);
    }
    if (mv.style === 'lava') {
      for (const it of mv.items) {
        if (mv.t < it.wait - it.warn + wait) continue;
        const flat = it.side < 2;
        const ahead = ((flat ? bot.x : bot.y) - it.at) * it.dir;
        if (ahead < -KINDS.lava.half - 20 || ahead > KINDS.lava.speed * 1.8) continue;
        const across = flat ? bot.y : bot.x;
        if (inGap(it, across, -34)) return ahead < KINDS.lava.speed * 0.75 ? { x: bot.x, y: bot.y } : null; // 빈틈에서 파도가 지나가기를 기다린다
        const here = flat ? bot.x : bot.y;
        const spots = [...it.gaps].sort((a, b) => Math.abs(a - across) - Math.abs(b - across));
        for (const g of spots) if (walkable(flat ? here : g, flat ? g : here)) return flat ? { x: here, y: g } : { x: g, y: here };
      }
      return null;
    }
    if (mv.style === 'frost') {
      for (const it of mv.items) {
        if (mv.t < it.wait - it.warn + wait) continue;
        const c = Math.cos(it.a);
        const s = Math.sin(it.a);
        const f = (bot.x - it.sx) * c + (bot.y - it.sy) * s;
        const off = -(bot.x - it.sx) * s + (bot.y - it.sy) * c;
        if (f < it.go - it.r || f > it.len + ballR(it.len)) continue;
        const need = ballR(f) + 34;
        if (Math.abs(off) > need) continue;
        const to = off >= 0 ? 1 : -1;
        return side(-s * to, c * to, need - Math.abs(off) + 40);
      }
      return null;
    }
    if (mv.t < wait) return null;
    for (const it of mv.items) {
      const d = Math.hypot(bot.x - it.x, bot.y - it.y);
      if (d > KINDS.dragon.r + 70) continue;
      const a = Math.atan2(bot.y - it.y, bot.x - it.x);
      for (const o of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
        const x = bot.x + Math.cos(a + o) * 120;
        const y = bot.y + Math.sin(a + o) * 120;
        if (walkable(x, y)) return { x, y };
      }
    }
    return null;
  }

  // 화면으로 보내는 값
  function pack(mv) {
    const R = Math.round;
    if (mv.style === 'giant') return { s: 'giant', t: R(mv.t * 100), w: R(mv.warn * 100), i: [], x: R(mv.x), y: R(mv.y), a: mv.a, d: mv.d, h: mv.hard };
    return {
      s: mv.style, t: R(mv.t * 100), w: R(mv.warn * 100),
      i: mv.items.map((it) => {
        if (mv.style === 'lava') return { id: it.id, sd: it.side, at: R(it.at), g: it.gaps, st: it.st, p: R(clamp(1 - (it.wait - mv.t) / it.warn, 0, 1) * 100) };
        const o = { id: it.id, x: R(it.x), y: R(it.y), vx: R(it.vx), vy: R(it.vy), r: R(it.r), st: it.st || 0 };
        if (mv.style === 'storm') o.who = it.who;
        if (mv.style === 'frost') { o.sx = R(it.sx); o.sy = R(it.sy); o.a = R(it.a * 1000); o.ln = R(it.len); o.go = R(it.go); o.p = R(clamp(1 - (it.wait - mv.t) / it.warn, 0, 1) * 100); }
        return o;
      })
    };
  }

  // ───────── 화면 ─────────

  // 받은 값 사이를 이어 매끄럽게 움직인다. old: 지난번에 돌려받은 값, map: { solid(칸, 줄), tile } 탄막이 막히는 벽
  function follow(old, snap, dt, map) {
    if (!snap) return null;
    const now = snap.t / 100;
    const same = old && old.style === snap.s && now >= old.got - 0.05;
    const fresh = !same || snap !== old.src;
    const v = { style: snap.s, src: snap, got: now, warn: snap.w / 100, t: same ? old.t + dt + (now - old.t - dt) * 0.12 : now, items: [] };
    if (Math.abs(v.t - now) > 0.3) v.t = now;
    if (snap.s === 'giant') return Object.assign(v, { x: snap.x, y: snap.y, a: snap.a, d: snap.d, hard: snap.h, stops: same ? old.stops : [] }, map);
    for (const s of snap.i) {
      const was = same ? old.items.find((q) => q.id === s.id) : null;
      const it = { ...s };
      if (snap.s === 'lava') {
        const dir = s.sd % 2 ? -1 : 1;
        it.at = was && s.st ? was.at + dir * KINDS.lava.speed * dt : s.at;
        if (fresh && was && s.st) it.at += (s.at - it.at) * 0.2;
        if (Math.abs(it.at - s.at) > 90) it.at = s.at;
        it.age = (was ? was.age : 0) + dt;
      } else {
        if (was) {
          it.x = was.x + s.vx * dt;
          it.y = was.y + s.vy * dt;
          it.r = was.r + (s.r - was.r) * Math.min(1, dt * 10);
          if (fresh) { it.x += (s.x - it.x) * 0.25; it.y += (s.y - it.y) * 0.25; }
          if (Math.hypot(it.x - s.x, it.y - s.y) > 80) { it.x = s.x; it.y = s.y; }
          if (Math.sign(was.vx) !== Math.sign(s.vx) || Math.sign(was.vy) !== Math.sign(s.vy)) it.sq = 1; else it.sq = Math.max(0, (was.sq || 0) - dt * 5);
        }
        it.age = (was ? was.age : 0) + dt;
        it.roll = (was ? was.roll || 0 : 0) + Math.hypot(s.vx, s.vy) * dt / Math.max(24, it.r);
      }
      if (s.p !== undefined) it.p = was ? Math.min(1, was.p + dt / Math.max(0.3, v.warn)) : s.p / 100;
      v.items.push(it);
    }
    return v;
  }

  const arrow = (ctx, size) => {
    ctx.beginPath();
    ctx.moveTo(-size * 0.5, -size);
    ctx.lineTo(size * 0.5, 0);
    ctx.lineTo(-size * 0.5, size);
  };

  // 캐릭터 아래에 그리는 것: 예고, 그림자, 파도, 블랙홀. me: 내 캐릭터 번호(비구름이 나를 따라오는지)
  function drawFloor(ctx, v, area, time, me) {
    if (!v) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(area.x, area.y, area.w, area.h);
    ctx.clip();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (v.style === 'giant') floorStorm(ctx, v, area, time);
    for (const it of v.items) {
      if (v.style === 'slime') floorDrop(ctx, v, it);
      else if (v.style === 'storm') floorCloud(ctx, v, it, time, it.who === me);
      else if (v.style === 'lava') drawWave(ctx, it, area, time, v.items[v.items.indexOf(it) - 1]);
      else if (v.style === 'frost') floorBall(ctx, it);
      else drawHole(ctx, v, it, time);
    }
    ctx.restore();
  }

  // 캐릭터와 앞뒤를 맞춰 그리는 것: [{ y, fn }]
  function bodies(ctx, v, time, me) {
    if (!v) return [];
    if (v.style === 'slime') return v.t < v.warn ? [] : v.items.map((it) => ({ y: it.y + it.r * 0.6, fn: () => drawDrop(ctx, it, time) }));
    if (v.style === 'frost') return v.items.filter((it) => it.st === 1).map((it) => ({ y: it.y + it.r * 0.5, fn: () => drawBall(ctx, it) }));
    if (v.style === 'storm') return v.items.map((it) => ({ y: 1e6 + it.y, fn: () => drawCloud(ctx, v, it, time, it.who === me) }));
    if (v.style === 'giant') return v.t < v.warn ? [] : [{ y: 2e6, fn: () => drawShots(ctx, v, time) }];
    return [];
  }

  // 탄막의 탄환 그림(색 세 가지)은 한 번만 그려 두고 찍는다
  const SHOT_COLORS = [['#fde047', '#b45309'], ['#7dd3fc', '#1d4ed8'], ['#fda4af', '#be123c']];
  let shotArt = null;
  function shotPics() {
    if (shotArt) return shotArt;
    shotArt = SHOT_COLORS.map(([body, edge]) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 96;
      const c = cv.getContext('2d');
      c.translate(48, 48);
      const glow = c.createRadialGradient(0, 0, 14, 0, 0, 46);
      glow.addColorStop(0, `${body}cc`);
      glow.addColorStop(1, `${body}00`);
      c.fillStyle = glow;
      c.fillRect(-48, -48, 96, 96);
      for (const [r, color] of [[29, edge], [24, body], [14, '#ffffff']]) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        c.fill();
      }
      return cv;
    });
    return shotArt;
  }

  function drawShots(ctx, v, time) {
    const pics = shotPics();
    const k = KINDS.giant;
    const pulse = 1 + Math.sin(time * 14) * 0.05;
    ctx.save();
    eachShot(v, v.t - v.warn, (x, y, s, far) => {
      const size = k.r * 3.2 * pulse * Math.min(1, 0.5 + (far - 46) / 90);
      ctx.globalAlpha = Math.min(1, (k.reach - far) / 90);
      ctx.drawImage(pics[s[4]], x - size / 2, y - size / 2, size, size);
    });
    ctx.restore();
  }

  // 탄막이 시작되면 경기장이 어두워지고, 보스 발밑으로 번개 기운이 모인다
  function floorStorm(ctx, v, area, time) {
    const t = v.t - v.warn;
    const dark = Math.min(1, v.t / 0.7) * clamp((plan(v.a, v.d, v.hard).end + 2.6 - t) / 1, 0, 1);
    ctx.fillStyle = `rgba(6, 8, 34, ${(0.46 * dark).toFixed(3)})`;
    ctx.fillRect(area.x, area.y, area.w, area.h);
    if (t > 0.35) return;
    const p = clamp(v.t / v.warn, 0, 1);
    ctx.translate(v.x, v.y + 30);
    ctx.scale(1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 90 + 110 * p);
    g.addColorStop(0, `rgba(254, 240, 138, ${0.35 + 0.5 * p})`);
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-210, -210, 420, 420);
    ctx.lineWidth = 5;
    for (let i = 0; i < 14; i++) { // 사방에서 빨려 드는 빛줄기
      const f = (time * 1.5 + i * 0.37) % 1;
      const a = i * TAU / 14 + i * 0.2;
      const r = 330 * (1 - f) + 60;
      ctx.globalAlpha = f * (0.35 + 0.65 * p);
      ctx.strokeStyle = i % 2 ? '#7dd3fc' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * (r + 46 * f + 12), Math.sin(a) * (r + 46 * f + 12));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function floorDrop(ctx, v, it) {
    if (v.t < v.warn) { // 어느 쪽으로 튀어 나갈지 화살표로 알린다
      const p = clamp(v.t / v.warn, 0, 1);
      const a = Math.atan2(it.vy, it.vx);
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(a);
      ctx.globalAlpha = Math.min(1, p * 6);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(96 + i * 34 + p * 10, 0);
        arrow(ctx, 15);
        ctx.strokeStyle = 'rgba(76, 5, 25, 0.6)';
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.strokeStyle = p * 3 > i ? '#fff1f2' : '#fb7185';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + it.r * 0.72, it.r * 0.95, it.r * 0.42, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawDrop(ctx, it, time) {
    const r = it.r;
    const wob = Math.sin(time * 9 + it.id) * 0.05 + (it.sq || 0) * 0.22;
    const pop = Math.min(1, 0.5 + it.age * 2.5);
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.scale((1 + wob) * pop, (1 - wob) * pop);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.1, r * 0.82, 0, TAU);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.16, -r * 0.2, r * 0.56, 0, TAU);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-r * 0.36, -r * 0.44, r * 0.24, r * 0.14, -0.7, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r * 0.34, r * 0.36, r * 0.09, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  function floorCloud(ctx, v, it, time, mine) {
    if (it.st || v.t < v.warn) return; // 멈춘 뒤에는 서버의 경고 동그라미가 대신 나온다
    // 테두리 없이 구름 그림자만 드리운다. 나를 따라오면 붉은 그림자
    const c = mine ? '190, 18, 60' : '30, 27, 75';
    const g = ctx.createRadialGradient(it.x, it.y, 0, it.x, it.y, it.r * 1.08);
    g.addColorStop(0, `rgba(${c}, 0.5)`);
    g.addColorStop(0.6, `rgba(${c}, 0.38)`);
    g.addColorStop(1, `rgba(${c}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(it.x, it.y, it.r * 1.08, 0, TAU);
    ctx.fill();
  }

  function drawCloud(ctx, v, it, time, mine) {
    const y = it.y - 92 + Math.sin(time * 3 + it.id) * 4;
    const k = Math.min(1, it.age * 3);
    const hot = !!it.st;
    ctx.save();
    ctx.translate(it.x, y);
    ctx.scale(k, k);
    ctx.globalAlpha = 0.94;
    const puffs = [[-34, 6, 21], [-12, -9, 27], [18, -6, 25], [38, 7, 18], [2, 10, 26]];
    const blob = (grow, color, dy) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, py, r] of puffs) { ctx.moveTo(x + r + grow, py + dy); ctx.arc(x, py + dy, r + grow, 0, TAU); }
      ctx.fill();
    };
    if (!hot) { // 빗줄기
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const f = (time * 1.9 + i * 0.37) % 1;
        const x = -38 + i * 15;
        ctx.moveTo(x, 30 + f * 48);
        ctx.lineTo(x - 3, 41 + f * 48);
      }
      ctx.stroke();
    }
    blob(4, '#1e1b4b', 0);
    blob(0, hot && Math.floor(time * 14) % 2 ? '#a78bfa' : '#5b4b9a', 0);
    blob(-7, hot ? '#c4b5fd' : '#8b7cc8', -5);
    // 화난 눈
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-20, -4); ctx.lineTo(-5, 2); ctx.lineTo(-17, 7);
    ctx.moveTo(24, -4); ctx.lineTo(9, 2); ctx.lineTo(21, 7);
    ctx.fill();
    if (hot) {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, 24); ctx.lineTo(-12, 52); ctx.lineTo(0, 52); ctx.lineTo(-6, 78); ctx.lineTo(16, 44); ctx.lineTo(4, 44); ctx.lineTo(14, 24);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    } else if (mine) {
      ctx.font = "20px 'Jua', 'Malgun Gothic', sans-serif";
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1e1b4b';
      ctx.strokeText('나를 따라와요!', 0, -46);
      ctx.fillStyle = '#fef08a';
      ctx.fillText('나를 따라와요!', 0, -46);
    }
    ctx.restore();
  }

  // ahead: 먼저 가고 있는 파도. 그 앞쪽에는 다음 파도의 예고를 겹쳐 그리지 않는다
  function drawWave(ctx, it, area, time, ahead) {
    const k = KINDS.lava;
    const flat = it.sd < 2;
    const dir = it.sd % 2 ? -1 : 1;
    const lo = flat ? area.y : area.x;
    const hi = lo + (flat ? area.h : area.w);
    const end = flat ? (dir > 0 ? area.x + area.w : area.x) : (dir > 0 ? area.y + area.h : area.y);
    const bars = []; // 빈틈을 뺀 파도 조각
    let from = lo - 40;
    for (const g of [...it.g].sort((a, b) => a - b)) { bars.push([from, g - k.gap / 2]); from = g + k.gap / 2; }
    bars.push([from, hi + 40]);
    ctx.save();
    // u: 밀려가는 쪽(+가 앞), v: 가로지르는 쪽
    if (flat) ctx.transform(dir, 0, 0, 1, it.at, 0);
    else ctx.transform(0, dir, 1, 0, 0, it.at);
    const left = Math.abs(end - it.at);
    const p = it.st ? 1 : it.p;
    let see = it.st ? Math.min(left, 460) : left;
    if (ahead) see = Math.min(see, Math.max(0, Math.abs(ahead.at - it.at) - k.half - 50));
    const show = it.st ? 1 : Math.min(1, p * 6);
    ctx.globalAlpha = show;
    ctx.fillStyle = it.st ? 'rgba(225, 29, 72, 0.16)' : `rgba(225, 29, 72, ${(0.12 + p * 0.14).toFixed(3)})`;
    for (const [a, b] of bars) if (b - a > 8) ctx.fillRect(0, a, see, b - a);
    // 빈틈으로 들어오라는 초록 화살표
    for (const g of it.g) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.2)';
      ctx.fillRect(0, g - k.gap / 2, see, k.gap);
      for (let u = 70 - (it.st ? (time * 60) % 120 : 0); u < see - 20; u += 120) {
        if (u < 40) continue;
        ctx.save();
        ctx.translate(u, g);
        arrow(ctx, 17);
        ctx.strokeStyle = 'rgba(5, 46, 22, 0.6)';
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 5.5;
        ctx.stroke();
        ctx.restore();
      }
    }
    // 용암. 예고 때는 벽 앞에서 부글부글 차오른다
    const h = it.st ? k.half : 6 + p * 20;
    const wave = (v, amp, speed) => Math.sin(v * 0.045 + time * speed) * amp + Math.sin(v * 0.11 - time * speed * 1.4) * amp * 0.5;
    const strip = (back, front, amp, color, trim) => {
      ctx.fillStyle = color;
      for (const [a0, b0] of bars) {
        const a = a0 + trim;
        const b = b0 - trim;
        if (b - a < 16) continue;
        ctx.beginPath();
        ctx.moveTo(back, a + 12);
        ctx.quadraticCurveTo((back + front) / 2, a - 4, front - 8, a + 8);
        for (let v = a + 14; v < b - 10; v += 14) ctx.lineTo(front + wave(v, amp, 7), v);
        ctx.quadraticCurveTo((back + front) / 2, b + 4, back, b - 12);
        for (let v = b - 14; v > a + 10; v -= 28) ctx.lineTo(back + wave(v, amp, 3), v);
        ctx.closePath();
        ctx.fill();
      }
    };
    if (it.st) {
      ctx.globalAlpha = 0.32;
      strip(-h - 74, -h + 8, 9, '#7f1d1d', 10);
      ctx.globalAlpha = 1;
    }
    strip(-h - 5, h + 5, 5, '#7c2d12', 0);
    strip(-h, h, 5, '#ea580c', 5);
    strip(-h * 0.5, h * 0.92, 5, '#fb923c', 11);
    strip(h * 0.25, h * 0.86, 4, '#fde047', 17);
    ctx.fillStyle = '#fff7ed'; // 튀는 불똥
    for (const [a, b] of bars) {
      for (let v = a + 24, i = 0; v < b - 16; v += 62, i++) {
        const f = (time * 1.7 + i * 0.41) % 1;
        ctx.globalAlpha = (1 - f) * show;
        ctx.beginPath();
        ctx.arc(h + f * 34, v + Math.sin(i * 9) * 14, 4.5 * (1 - f) + 1, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function floorBall(ctx, it) {
    ctx.save();
    ctx.translate(it.sx, it.sy);
    ctx.rotate(it.a / 1000);
    const from = it.st ? it.go : 0;
    const p = it.st ? 1 : it.p;
    const r0 = ballR(from);
    const r1 = ballR(it.ln);
    const mid = Math.min(it.ln, KINDS.frost.grow);
    ctx.globalAlpha = Math.min(1, p * 6);
    ctx.beginPath(); // 굴러갈수록 넓어지는 길
    ctx.moveTo(from, -r0);
    if (mid > from) ctx.lineTo(mid, -ballR(mid));
    ctx.lineTo(it.ln, -r1);
    ctx.arc(it.ln, 0, r1, -Math.PI / 2, Math.PI / 2);
    if (mid > from) ctx.lineTo(mid, ballR(mid));
    ctx.lineTo(from, r0);
    ctx.closePath();
    ctx.fillStyle = `rgba(225, 29, 72, ${(it.st ? 0.24 : 0.16 + p * 0.26).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(76, 5, 25, 0.55)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = !it.st && p > 0.78 ? '#fff1f2' : '#fb7185';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    if (!it.st) {
      for (let u = 110; u < it.ln; u += 130) {
        ctx.save();
        ctx.translate(u, 0);
        arrow(ctx, 14);
        ctx.strokeStyle = p * it.ln > u ? '#fff1f2' : 'rgba(254, 205, 211, 0.6)';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    if (it.st) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.32)';
      ctx.beginPath();
      ctx.ellipse(it.x, it.y + it.r * 0.66, it.r * 0.98, it.r * 0.44, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawBall(ctx, it) {
    const r = it.r;
    ctx.save();
    ctx.translate(it.x, it.y - Math.abs(Math.sin((it.roll || 0) * 1.6)) * 5);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = '#93c5e8';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(-r * 0.16, -r * 0.2, r * 0.92, 0, TAU);
    ctx.fillStyle = '#dbeffb';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.26, -r * 0.34, r * 0.6, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    // 구르는 쪽으로 흘러가는 얼음 조각과 눈 자국
    const a = Math.atan2(it.vy, it.vx);
    ctx.rotate(a);
    for (let i = 0; i < 6; i++) {
      const f = ((it.roll || 0) / Math.PI + i / 6) % 1;
      const u = -Math.cos(f * Math.PI) * r;
      const w = Math.sin(f * Math.PI);
      const side = ((i * 37) % 11 / 11 - 0.5) * r * 1.35;
      ctx.fillStyle = i % 2 ? 'rgba(125, 190, 226, 0.85)' : '#67c3e8';
      ctx.beginPath();
      ctx.ellipse(u, side, r * 0.15 * w + 1, r * 0.17, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = '#1e5b7f';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  function drawHole(ctx, v, it, time) {
    const k = KINDS.dragon;
    const p = clamp(v.t / v.warn, 0, 1);
    const f = clamp((v.t - v.warn) / k.sec, 0, 1); // 터질 때까지
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.globalAlpha = Math.min(1, p * 5);
    // 끌려 들어가는 빛줄기 (끌어당기는 범위)
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.75)';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 18; i++) {
      const q = (time * (it.st ? 0.85 : 0.3) + i * 0.381) % 1;
      const r = k.reach * (1 - q) + 40;
      const a = i * 2.4 + q * 1.6;
      ctx.globalAlpha = Math.min(1, p * 5) * Math.sin(q * Math.PI) * 0.85;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a + 0.1) * (r - 34), Math.sin(a + 0.1) * (r - 34));
      ctx.stroke();
    }
    ctx.globalAlpha = Math.min(1, p * 5);
    // 터지는 범위
    ctx.beginPath();
    ctx.arc(0, 0, it.r, 0, TAU);
    ctx.fillStyle = `rgba(225, 29, 72, ${(0.16 + f * 0.26).toFixed(3)})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, it.r * f, 0, TAU);
    ctx.fillStyle = 'rgba(225, 29, 72, 0.24)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, it.r, 0, TAU);
    ctx.strokeStyle = 'rgba(76, 5, 25, 0.55)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = f > 0.8 ? '#fff1f2' : '#fb7185';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // 소용돌이와 검은 한가운데
    const core = (34 + f * 26) * (0.4 + p * 0.6) * (1 + Math.sin(time * 10) * 0.04);
    ctx.rotate(-time * 2.6);
    for (const [grow, color, w] of [[2.5, '#7e22ce', 13], [2.05, '#c026d3', 10], [1.6, '#f0abfc', 6]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let arm = 0; arm < 3; arm++) {
        for (let i = 0; i <= 10; i++) {
          const a = arm * TAU / 3 + i * 0.16;
          const r = core * (1 + (grow - 1) * (1 - i / 10));
          if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
      }
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, core, 0, TAU);
    ctx.fillStyle = '#0b0218';
    ctx.fill();
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  const api = { KINDS, has, busy, eachShot, begin, step, strike, pull, botGoal, pack, follow, drawFloor, bodies, banner: (mv) => KINDS[mv.style].banner };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.Starlight = root.Starlight || {}; root.Starlight.BossMoves = api; }
})(typeof window !== 'undefined' ? window : null);
