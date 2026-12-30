// 별빛 아레나 — 보스마다 모양이 다른 바닥 공격. 학생 화면, 혼자 하기, 서버(server/raid_sim.js)가 이 파일 하나를 같이 쓴다.
// 그림(trace)과 판정(inside)이 같은 값으로 계산되므로 빨갛게 보이는 칸이 곧 맞는 칸이다.
// 한 번의 공격은 박자 여러 개로 이루어지고, 박자마다 맞는 칸과 안 맞는 칸이 바뀐다.
(function (root) {
  const TAU = Math.PI * 2;
  const FLASH = 0.35; // 터진 뒤 다음 박자 예고가 나오기까지(초)

  // 1~5단계 바닥 공격의 빠르기. pace: 첫 예고 시간에 곱하는 값, first: 첫 예고의 최소 시간(초), next: 다음 박자의 최소 시간(초)
  // 빈칸까지는 길어도 0.5초면 걸어간다. 줄이기 전에 그 시간과 알아차리는 시간(약 0.5초)이 남는지 본다. 거신은 멀리 움직여야 해서 따로 정한다
  const QUICK = { pace: 0.72, first: 0.95, next: 0.85 };

  // 바닥 무늬와 돌진이 아닌 보스 공격의 빠르기 (server/raid_sim.js와 js/engine.js가 곱해 쓴다)
  // drop: 떨어지는 동그라미의 예고 시간, dropMin: 그 최소 시간(초), orb: 탄환이 나는 빠르기, rest: 공격과 공격 사이 쉬는 시간
  // orbHit: 함께하기에서 보스 탄환 한 발의 피해에 곱하는 값. 자주 쏘는 대신 한 발은 약하다
  const PACE = { drop: 0.86, dropMin: 0.9, orb: 1.15, rest: 0.88, orbHit: 0.6 };

  // 함께하기에서 1단계부터 6단계까지 어려움이 고르게 올라가도록 맞춘 값(16명 기준). 7단계부터는 마지막 줄을 쓴다
  // 혼자 하기는 이 값이 없어도 고르게 어려워지고, 넣으면 4단계가 너무 어려워져서 쓰지 않는다
  // power: 보스 피해에 곱하는 값, rest: 공격 사이 쉬는 시간에 곱하는 값, more: 한꺼번에 떨어지는 동그라미를 더하거나 빼는 수
  // overlap: 탄환 고리나 바닥 공격과 함께 학생 자리에 떨어뜨리는 동그라미 수(16명 기준, 인원에 맞춰 늘고 준다), save: 처음 갇혔을 때 구조에 걸리는 시간(초)
  // warn: 동그라미, 바닥 공격, 돌진의 예고 시간에 곱하는 값(크면 피하기 쉽다)
  // quiz, hp: 퀴즈를 켜고 할 때 보스 피해와 체력에 더 곱하는 값. 퀴즈를 하나도 안 풀어도 이길 수 있고, 풀면 훨씬 쉬워지게 맞췄다
  // orbQuiz: 퀴즈를 켜고 할 때 보스 탄환 피해에만 quiz 대신 곱하는 값. 탄환은 세게, 예고가 있는 큰 공격과 특별 공격은 약하게 둔다
  // off: 퀴즈를 끄고 할 때 보스 피해에 곱하는 값(없으면 1)
  // charge: 돌진 예고만 따로 정할 때(없으면 warn과 같다), orbs: 보스 탄환이 끊기는 가장 긴 시간(초). 작을수록 자주 쏜다
  const LADDER = [
    { power: 1.3, rest: 0.7, more: 0, overlap: 3, save: 4, warn: 1.05, orbs: 4, quiz: 1, orbQuiz: 1.21, hp: 1.5 },
    { power: 1.12, rest: 0.6, more: 0, overlap: 3, warn: 1, orbs: 3.8, quiz: 1, orbQuiz: 1.28, off: 0.9, hp: 1.85 },
    { power: 1.2, rest: 0.6, more: 0, overlap: 3, warn: 1, orbs: 3.7, quiz: 0.92, orbQuiz: 1.2, off: 0.82, hp: 1.65 },
    { power: 1.02, rest: 0.66, more: 1, overlap: 3, warn: 1.1, orbs: 3.6, quiz: 1.3, orbQuiz: 1.78, hp: 1.7 },
    { power: 0.93, rest: 0.79, more: -1, overlap: 3, warn: 1.1, orbs: 3.5, quiz: 1.5, orbQuiz: 2.17, hp: 1.8 },
    { power: 0.82, rest: 0.79, more: 1, overlap: 3, warn: 1.08, orbs: 3.4, quiz: 1.2, orbQuiz: 1.69, hp: 1.75 }
  ];
  const ladderOf = (stage) => LADDER[Math.min(LADDER.length, Math.max(1, stage || 1)) - 1];

  // reach: 보스에서 닿는 거리, turns: 모양이 바뀌는 가짓수, beats: 1페이즈와 2페이즈부터의 박자 수, power: 강한 공격(heavyDamage)에 곱하는 값
  const KINDS = {
    slime:  { banner: '🌊 물결 고리! 안 빨간 곳으로!', reach: 500, turns: 2, beats: [2, 3], power: 1.0, band: 100 },
    storm:  { banner: '⚡ 번개 줄무늬! 옆 칸으로!', reach: 468, turns: 2, beats: [2, 3], power: 1.1, band: 104 },
    lava:   { banner: '🌋 벌집! 안 빨간 칸으로!', reach: 470, turns: 3, beats: [3, 4], power: 1.15, cell: 64 },
    frost:  { banner: '❄️ 얼음 부채꼴! 옆 조각으로!', reach: 460, turns: 2, beats: [2, 3], power: 0.6, slices: 12 },
    dragon: { banner: '🌌 소용돌이! 안 빨간 곳으로!', reach: 480, turns: 4, beats: [3, 4], power: 0.85, arms: 3, twist: 230, duty: 0.45 },
    // 거신: 외친 말에 따라 보스 곁(0) 또는 먼 곳(1)이 위험하다. edge: 곁과 먼 곳의 경계
    giant:  {
      lines: ['📢 「내 곁에 폭풍!」 밖으로 나가요!', '📢 「저 멀리 벼락!」 보스 곁으로!', '📢 번개 줄! 빈칸으로 가요!', '📢 회전 번개! 화살표 쪽으로!'],
      // 회전 번개(3): 보스에서 뻗은 번개 줄기가 시곗바늘처럼 돈다. arms: 1페이즈와 2페이즈부터의 줄기 수, half: 줄기 폭의 절반, speed: 도는 빠르기(1초에 라디안), sec: 도는 시간, again: 같은 사람이 다시 맞기까지(초)
      spin: { arms: [2, 3], half: 34, speed: 0.62, sec: 5, again: 1.0, power: 1.0, warn: 1.5 },
      // 교차 번개(2): 경기장 전체에 번개 줄이 박자마다 다르게 깔린다. count: 1페이즈와 2페이즈부터의 줄 수, half: 줄 폭의 절반, near: 학생이 서 있는 자리를 지나는 줄 수, walk: 어디서든 이 거리(px) 안에 빈칸이 있다
      beams: { count: [6, 7], half: 46, near: 4, walk: 150, beats: [2, 3], power: 1.0, pace: 0.8, warn: 1.2, next: 1.0 },
      // 함께하기에서 사람이 많을수록 거신이 거세진다(crowdOf가 0일 때는 그대로). rush: 공격 사이 쉬는 시간이 줄어드는 비율, ring: 교차 번개가 칠 때 보스가 사방으로 쏘는 탄환 수, more: 늘어나는 줄 수, power: 교차 번개가 세지는 비율
      crowd: { from: 12, full: 20, rush: 0.5, ring: 10, more: 3, power: 0.5 },
      reach: 620, turns: 2, beats: [2, 2], power: 1.0, edge: 215, warn: 1.3, find: 312
    }
  };

  const frac = (v) => v - Math.floor(v);

  // 벌집: 중심이 (dx, dy)에 가장 가까운 칸의 번호
  function hexAt(dx, dy, s) {
    const q = (Math.sqrt(3) / 3 * dx - dy / 3) / s;
    const r = (2 / 3 * dy) / s;
    let a = Math.round(q);
    let b = Math.round(r);
    const c = Math.round(-q - r);
    const da = Math.abs(a - q);
    const db = Math.abs(b - r);
    const dc = Math.abs(c + q + r);
    if (da > db && da > dc) a = -b - c;
    else if (db > dc) b = -a - c;
    return [a, b];
  }
  const hexCenter = (a, b, s) => [Math.sqrt(3) * s * (a + b / 2), 1.5 * s * b];
  const hexTurn = (a, b) => (((a - b) % 3) + 3) % 3;

  // 회전 번개의 지금 각도. 처음 0.6초 동안 서서히 빨라진다. axis가 1이면 시계 방향
  const spinAngle = (atk) => {
    const t = atk.spun || 0;
    const run = t < 0.6 ? t * t / 1.2 : t - 0.3;
    return atk.base + (atk.axis ? 1 : -1) * KINDS.giant.spin.speed * run;
  };

  // 교차 번개의 줄 하나: [기울기(도), 가운데에서 떨어진 거리]. 점에서 줄 한가운데까지의 거리
  const beamGap = (beam, dx, dy) => {
    const a = beam[0] * TAU / 360;
    return Math.abs(dy * Math.cos(a) - dx * Math.sin(a) - beam[1]);
  };

  // 거신이 얼마나 거세지는지: 12명까지 0, 20명 1, 24명+ 최대 1.25 (30인 기준 즉사급 스파이크 완화)
  const crowdOf = (n) => { const c = KINDS.giant.crowd; return Math.max(0, Math.min(1.25, (n - c.from) / (c.full - c.from))); };
  // 거신의 공격 사이 시간이 흐르는 빠르기 (다른 보스는 늘 1)
  const rushOf = (style, n) => (style === 'giant' ? 1 / (1 - KINDS.giant.crowd.rush * Math.min(1, crowdOf(n))) : 1);

  // 줄을 아무렇게나 긋되, 걸을 수 있는 어느 자리에서도 가까운 빈칸까지 걸어갈 수 있을 때만 남긴다
  function layBeams(field, count) {
    const k = KINDS.giant.beams;
    const G = 42;
    const cols = Math.floor((field.w - field.tile * 2) / G);
    const rows = Math.floor((field.h - field.tile * 2) / G);
    const cx = field.w / 2;
    const cy = field.h / 2;
    if (!field.free || field.free.length !== cols * rows) {
      field.free = [];
      for (let i = 0; i < cols * rows; i++) field.free.push(field.walkable(field.tile + (i % cols + 0.5) * G, field.tile + (Math.floor(i / cols) + 0.5) * G));
    }
    const fair = (beams) => {
      const left = new Int8Array(cols * rows).fill(-1); // 빈칸까지 남은 걸음
      let now = [];
      let open = 0;
      for (let i = 0; i < left.length; i++) {
        if (!field.free[i]) continue;
        open++;
        const dx = field.tile + (i % cols + 0.5) * G - cx;
        const dy = field.tile + (Math.floor(i / cols) + 0.5) * G - cy;
        if (beams.every((b) => beamGap(b, dx, dy) > k.half + 20)) { left[i] = 0; now.push(i); }
      }
      let seen = now.length;
      for (let d = 1; d <= Math.floor(k.walk / G) && now.length; d++) {
        const next = [];
        for (const i of now) {
          const c = i % cols;
          for (const j of [c ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) {
            if (j < 0 || j >= left.length || !field.free[j] || left[j] >= 0) continue;
            left[j] = d;
            next.push(j);
          }
        }
        seen += next.length;
        now = next;
      }
      return seen === open;
    };
    const spots = [...field.near].sort(() => Math.random() - 0.5).slice(0, k.near);
    const tilt = Math.floor(Math.random() * 4);
    const beams = [];
    for (let n = 0; n < count; n++) {
      for (let t = 0; t < 12; t++) {
        const a = (tilt + n) % 4 * 45 + Math.round((Math.random() - 0.5) * 30); // 가로, 대각선, 세로, 반대 대각선이 번갈아 조금씩 비뚤게
        const at = t < 4 && spots[n] ? spots[n] : { x: field.tile + Math.random() * (field.w - field.tile * 2), y: field.tile + Math.random() * (field.h - field.tile * 2) };
        const r = a * TAU / 360;
        const beam = [a, Math.round((at.y - cy) * Math.cos(r) - (at.x - cx) * Math.sin(r))];
        if (!fair([...beams, beam])) continue;
        beams.push(beam);
        break;
      }
    }
    return beams;
  }

  // atk: { x, y, style, axis, turn }. 바닥의 한 점이 맞는 칸인지
  function inside(atk, x, y) {
    const k = KINDS[atk.style];
    const dx = x - atk.x;
    const dy = y - atk.y;
    if (atk.beams) return atk.beams.some((b) => beamGap(b, dx, dy) <= k.beams.half);
    const r = Math.hypot(dx, dy);
    if (atk.style === 'storm') {
      if (Math.max(Math.abs(dx), Math.abs(dy)) > k.reach) return false;
      const n = Math.floor((atk.axis ? dy : dx) / k.band + 0.5);
      return ((n % 2) + 2) % 2 === atk.turn;
    }
    if (atk.style === 'lava') {
      const [a, b] = hexAt(dx, dy, k.cell);
      const [cx, cy] = hexCenter(a, b, k.cell);
      return hexTurn(a, b) === atk.turn && Math.hypot(cx, cy) <= k.reach;
    }
    if (r > k.reach) return false;
    if (atk.style === 'giant') {
      if (atk.arms) {
        const gap = TAU / atk.arms;
        const off = frac((Math.atan2(dy, dx) - spinAngle(atk)) / gap + 0.5) * gap - gap / 2; // 가장 가까운 줄기와의 각도
        return Math.cos(off) > 0 && Math.abs(Math.sin(off)) * r <= k.spin.half;
      }
      return atk.turn ? r > k.edge : r <= k.edge;
    }
    if (atk.style === 'slime') return Math.floor(r / k.band) % 2 === atk.turn;
    const t = frac(Math.atan2(dy, dx) / TAU + 1);
    if (atk.style === 'frost') return Math.floor(t * k.slices) % 2 === atk.turn;
    return frac(t * k.arms + r / k.twist - atk.turn / k.turns) < k.duty;
  }

  // 캐릭터가 맞는지. 몸의 가운데와 발이 모두 맞는 칸에 있을 때만 맞는다 (경계에서는 봐준다)
  const hits = (atk, who) => inside(atk, who.x, who.y) && inside(atk, who.x, who.y + 14);

  // 이번 박자의 모양. 거신은 곁과 먼 곳 가운데 무엇을 먼저 외칠지가 공격마다 바뀐다
  const turnAt = (style, axis, beat) => (style === 'giant' ? (beat + axis) % 2 : beat % KINDS[style].turns);

  // special: 거신의 회전 번개('spin')와 교차 번개('beams'). field: 교차 번개를 깔 경기장 { w, h, tile, walkable, near: 학생들, crowd: crowdOf 값 }
  function begin(boss, windup, damage, special = '', field = null) {
    const style = boss.spec.patternStyle;
    const k = KINDS[style];
    const axis = boss.patternIndex >> 2 & 1;
    const hard = boss.phase >= 2 ? 1 : 0;
    if (special === 'beams') {
      const g = k.beams;
      const many = field.crowd || 0;
      const sets = [];
      for (let i = 0; i < g.beats[hard]; i++) sets.push(layBeams(field, g.count[hard] + Math.round(k.crowd.more * Math.min(1, many))));
      windup = Math.max(g.warn, windup * g.pace);
      return {
        x: field.w / 2, y: field.h / 2, style, axis, turn: 2, beat: 0, beats: sets.length, sets, beams: sets[0],
        elapsed: 0, duration: windup, next: Math.max(g.next, windup * 0.76), fired: false, flash: 0, damage: Math.round(damage * g.power * (1 + k.crowd.power * many)), ring: Math.round(k.crowd.ring * Math.min(1, many))
      };
    }
    if (special === 'spin') {
      return {
        x: boss.x, y: boss.y, style, axis, turn: 3, beat: 0, beats: 1, elapsed: 0, duration: Math.max(k.spin.warn, windup),
        fired: false, flash: 0, damage: Math.round(damage * k.spin.power),
        base: Math.round(Math.random() * 360) * TAU / 360, arms: k.spin.arms[boss.phase >= 2 ? 1 : 0], spun: 0, last: new Map()
      };
    }
    windup = k.warn ? Math.max(k.warn, windup) : Math.max(QUICK.first, windup * QUICK.pace);
    return {
      x: boss.x, y: boss.y, style, axis, turn: turnAt(style, axis, 0),
      beat: 0, beats: k.beats[boss.phase >= 2 ? 1 : 0],
      elapsed: 0, duration: windup, next: Math.max(k.warn ? 0.95 : QUICK.next, windup * 0.76), // 두 번째 박자부터는 조금 빨라진다
      fired: false, flash: 0, damage: Math.round(damage * k.power)
    };
  }

  // 시간을 보낸다. 이번에 터졌으면 'fire', 회전 번개가 도는 중이면 'spin'(1초마다 'buzz'), 다음 박자가 시작되면 'next', 모두 끝났으면 'end'
  function step(atk, dt) {
    if (!atk.fired) {
      atk.elapsed += dt;
      if (atk.elapsed < atk.duration) return '';
      atk.fired = true;
      atk.flash = FLASH;
      return 'fire';
    }
    if (atk.arms) {
      const was = atk.spun;
      atk.spun += dt;
      if (atk.spun >= KINDS[atk.style].spin.sec) return 'end';
      return Math.floor(was) < Math.floor(atk.spun) ? 'buzz' : 'spin';
    }
    atk.flash -= dt;
    if (atk.flash > 0) return '';
    if (++atk.beat >= atk.beats) return 'end';
    if (atk.sets) atk.beams = atk.sets[atk.beat];
    else atk.turn = turnAt(atk.style, atk.axis, atk.beat);
    atk.elapsed = 0;
    atk.duration = atk.next;
    atk.fired = false;
    return 'next';
  }

  // 지금 이 캐릭터가 맞는지. 회전 번개는 도는 내내 닿고, 한 번 맞으면 잠깐은 다시 맞지 않는다
  function strikes(atk, id, who) {
    if (!hits(atk, who)) return false;
    if (!atk.arms) return true;
    if (atk.spun - (atk.last.has(id) ? atk.last.get(id) : -9) < KINDS[atk.style].spin.again) return false;
    atk.last.set(id, atk.spun);
    return true;
  }

  // 회전 번개를 피해 봇이 갈 곳: 뒤에서 번개가 다가오면 보스 가까이로 붙으며 같은 쪽으로 돈다
  function spinGoal(atk, bot, walkable) {
    const dir = atk.axis ? 1 : -1;
    const r = Math.hypot(bot.x - atk.x, bot.y - atk.y);
    const th = Math.atan2(bot.y - atk.y, bot.x - atk.x);
    const gap = TAU / atk.arms;
    const lead = frac(dir * (th - spinAngle(atk)) / gap) * gap; // 나를 쫓아오는 줄기와의 각도
    if (r > KINDS[atk.style].reach + 40 || lead > gap * 0.62) return lead > gap - 0.3 && r < KINDS[atk.style].reach ? { x: bot.x, y: bot.y } : null;
    for (const want of [Math.max(150, Math.min(r, 230)), Math.max(150, r * 0.8), 330]) {
      const px = atk.x + Math.cos(th + dir * 0.5) * want;
      const py = atk.y + Math.sin(th + dir * 0.5) * want;
      if (walkable(px, py)) return { x: px, y: py };
    }
    return null;
  }

  // 봇이 갈 가장 가까운 안전한 자리. 이미 안전하면 제자리
  function safeSpot(atk, x, y, walkable) {
    const ok = (px, py) => {
      for (let i = 0; i < 8; i++) if (inside(atk, px + Math.cos(i * TAU / 8) * 16, py + 5 + Math.sin(i * TAU / 8) * 20)) return false;
      return true;
    };
    if (ok(x, y)) return { x, y };
    for (let d = 24; d <= (KINDS[atk.style].find || 216); d += 24) {
      const off = Math.random() * TAU;
      for (let i = 0; i < 16; i++) {
        const px = x + Math.cos(off + i * TAU / 16) * d;
        const py = y + Math.sin(off + i * TAU / 16) * d;
        if (ok(px, py) && walkable(px, py)) return { x: px, y: py };
      }
    }
    return null;
  }

  // 봇의 갈 곳을 박자마다 한 번만 정한다
  function botGoal(atk, bot, walkable) {
    const ai = bot.ai;
    if (atk.arms) return atk.fired || atk.elapsed >= ai.dodgeDelay ? spinGoal(atk, bot, walkable) : null;
    if (atk.fired || atk.elapsed < ai.dodgeDelay) return null;
    if (ai.floorAtk !== atk || ai.floorBeat !== atk.beat) {
      ai.floorAtk = atk;
      ai.floorBeat = atk.beat;
      ai.floorSpot = safeSpot(atk, bot.x, bot.y, walkable);
    }
    return ai.floorSpot;
  }

  // 벽 안쪽 바닥. 그림과 효과는 이 안에만 나온다
  const areaOf = (tile, worldW, worldH) => ({ x: tile, y: tile, w: worldW - tile * 2, h: worldH - tile * 2 });

  // 터질 때 바닥 효과를 보여 줄 자리 몇 곳 (경기장 안, 맞는 칸에서 고르게)
  function burstSpots(atk, area, count = 7) {
    if (atk.beams) { // 줄마다 두 곳씩
      const out = [];
      for (const [deg, off] of atk.beams) {
        const c = Math.cos(deg * TAU / 360);
        const s = Math.sin(deg * TAU / 360);
        const on = [];
        for (let t = -1400; t <= 1400; t += 70) {
          const x = atk.x + c * t - s * off;
          const y = atk.y + s * t + c * off;
          if (x > area.x + 30 && y > area.y + 30 && x < area.x + area.w - 30 && y < area.y + area.h - 30) on.push({ x, y });
        }
        if (on.length) out.push(on[Math.floor(on.length * 0.28)], on[Math.floor(on.length * 0.72)]);
      }
      return out;
    }
    const all = [];
    for (let i = 3; i < 90; i++) {
      const r = Math.sqrt(i / 90) * KINDS[atk.style].reach * 0.94;
      const a = i * 2.39996 + atk.turn;
      const x = atk.x + Math.cos(a) * r;
      const y = atk.y + Math.sin(a) * r;
      if (x < area.x + 30 || y < area.y + 30 || x > area.x + area.w - 30 || y > area.y + area.h - 30) continue;
      if (inside(atk, x, y) && inside(atk, x - 26, y) && inside(atk, x + 26, y) && inside(atk, x, y - 26) && inside(atk, x, y + 26)) all.push({ x, y });
    }
    const out = [];
    for (let i = 0; i < count && all.length; i++) out.push(all[Math.floor((i + 0.5) * all.length / count) % all.length]);
    return out;
  }

  // ---------------------------------------------------------------- 그림
  const COLORS = {
    slime:  { fill: '#38bdf8', core: '#e0f7ff' },
    storm:  { fill: '#facc15', core: '#ffffff' },
    lava:   { fill: '#fb923c', core: '#fff3b0' },
    frost:  { fill: '#a5f3fc', core: '#ffffff' },
    dragon: { fill: '#e879f9', core: '#fff3c4' },
    giant:  { fill: '#7dd3fc', core: '#ffffff' }
  };

  // 교차 번개의 줄 하나. 경기장 밖까지 길게 긋고 draw에서 벽 안쪽만 남긴다
  function beamPath(ctx, [deg, off], half) {
    const c = Math.cos(deg * TAU / 360);
    const s = Math.sin(deg * TAU / 360);
    const L = 2400;
    const at = (t, o) => [c * t - s * (off + o), s * t + c * (off + o)];
    ctx.moveTo(...at(-L, -half));
    ctx.lineTo(...at(L, -half));
    ctx.lineTo(...at(L, half));
    ctx.lineTo(...at(-L, half));
    ctx.closePath();
  }

  function trace(ctx, atk) {
    const k = KINDS[atk.style];
    const R = k.reach;
    ctx.beginPath();
    if (atk.style === 'slime') {
      for (let n = atk.turn; n * k.band < R; n += 2) {
        const out = Math.min(R, (n + 1) * k.band);
        ctx.moveTo(out, 0);
        ctx.arc(0, 0, out, 0, TAU);
        if (n) { ctx.moveTo(n * k.band, 0); ctx.arc(0, 0, n * k.band, 0, TAU, true); }
      }
    } else if (atk.style === 'storm') {
      const m = Math.ceil(R / k.band);
      for (let n = -m; n <= m; n++) {
        if (((n % 2) + 2) % 2 !== atk.turn) continue;
        const a = Math.max(-R, (n - 0.5) * k.band);
        const b = Math.min(R, (n + 0.5) * k.band);
        if (b <= a) continue;
        if (atk.axis) ctx.rect(-R, a, R * 2, b - a);
        else ctx.rect(a, -R, b - a, R * 2);
      }
    } else if (atk.style === 'lava') {
      const m = Math.ceil(R / k.cell);
      for (let b = -m; b <= m; b++) {
        for (let a = -m * 2; a <= m * 2; a++) {
          const [cx, cy] = hexCenter(a, b, k.cell);
          if (hexTurn(a, b) !== atk.turn || Math.hypot(cx, cy) > R) continue;
          for (let i = 0; i < 6; i++) {
            const t = (i + 0.5) * TAU / 6;
            ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * k.cell, cy + Math.sin(t) * k.cell);
          }
          ctx.closePath();
        }
      }
    } else if (atk.style === 'frost') {
      for (let n = atk.turn; n < k.slices; n += 2) {
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, n * TAU / k.slices, (n + 1) * TAU / k.slices);
        ctx.closePath();
      }
    } else if (atk.style === 'giant') {
      if (atk.beams) {
        for (const b of atk.beams) beamPath(ctx, b, k.beams.half);
      } else if (!atk.arms) {
        ctx.moveTo(k.edge, 0);
        ctx.arc(0, 0, k.edge, 0, TAU);
        if (atk.turn) { ctx.moveTo(R, 0); ctx.arc(0, 0, R, 0, TAU, true); }
      } else {
        const h = k.spin.half;
        const far = Math.sqrt(R * R - h * h);
        for (let i = 0; i < atk.arms; i++) {
          const a = spinAngle(atk) + i * TAU / atk.arms;
          const c = Math.cos(a);
          const s = Math.sin(a);
          ctx.moveTo(s * h, -c * h);
          ctx.lineTo(c * far + s * h, s * far - c * h);
          ctx.arc(0, 0, R, a - Math.asin(h / R), a + Math.asin(h / R));
          ctx.lineTo(-s * h, c * h);
          ctx.closePath();
        }
      }
    } else {
      const at = (arm, r, c) => (c - r / k.twist + atk.turn / k.turns + arm) * TAU / k.arms;
      for (let arm = 0; arm < k.arms; arm++) {
        ctx.moveTo(0, 0);
        for (let r = 0; r <= R; r += 16) ctx.lineTo(Math.cos(at(arm, r, 0)) * r, Math.sin(at(arm, r, 0)) * r);
        ctx.arc(0, 0, R, at(arm, R, 0), at(arm, R, k.duty));
        for (let r = R; r >= 0; r -= 16) ctx.lineTo(Math.cos(at(arm, r, k.duty)) * r, Math.sin(at(arm, r, k.duty)) * r);
        ctx.closePath();
      }
    }
  }

  // prog: 예고가 찬 정도(0~1), flash: 터진 뒤 남은 시간
  function draw(ctx, atk, area) {
    const c = COLORS[atk.style];
    if (!c) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(area.x, area.y, area.w, area.h);
    ctx.clip();
    ctx.translate(atk.x, atk.y);
    if (atk.arms || atk.beams) { (atk.arms ? drawSpin : drawBeams)(ctx, atk); ctx.restore(); return; }
    trace(ctx, atk);
    ctx.lineJoin = 'round';
    if (atk.fired) {
      const a = Math.max(0, Math.min(1, atk.flash / FLASH)) * (atk.style === 'giant' && atk.turn === 1 ? 0.55 : 1); // 화면을 거의 덮는 공격은 눈이 부시지 않게
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = c.fill;
      ctx.fill();
      ctx.globalAlpha = a * a * 0.8;
      ctx.fillStyle = c.core;
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.stroke();
    } else {
      const p = Math.max(0, Math.min(1, atk.prog));
      ctx.globalAlpha = Math.min(1, p * 8);
      ctx.fillStyle = `rgba(225, 29, 72, ${(0.2 + p * 0.34).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(76, 5, 25, 0.55)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = p > 0.78 ? '#fff1f2' : '#fb7185'; // 터지기 직전에는 테두리가 하얗게 바뀐다
      ctx.lineWidth = 3;
      ctx.stroke();
      if (atk.style === 'giant') drawWay(ctx, atk.turn, p);
    }
    ctx.restore();
  }

  // 회전 번개: 예고 때는 빨간 줄기와 도는 쪽 화살표, 도는 동안은 번개 줄기와 곧 지나갈 자리
  function drawSpin(ctx, atk) {
    const k = KINDS[atk.style];
    const dir = atk.axis ? 1 : -1;
    const p = Math.max(0, Math.min(1, atk.prog));
    const now = spinAngle(atk);
    const left = atk.fired ? Math.min(1, (k.spin.sec - atk.spun) / 0.4) : 1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < atk.arms; i++) { // 곧 지나갈 자리
      const a = now + i * TAU / atk.arms;
      ctx.globalAlpha = (atk.fired ? 0.26 : 0.3 * p) * left;
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, k.reach, a, a + dir * 0.5, dir < 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = (atk.fired ? 0.95 : 0.9) * Math.min(1, p * 8);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let i = 0; i < atk.arms; i++) {
      for (const r of [150, 270, 390]) {
        const a = now + i * TAU / atk.arms + dir * (0.24 + (atk.fired ? 0 : 0.18 * (p * 3 % 1)));
        const b = a + dir * 26 / r;
        ctx.moveTo(Math.cos(a) * (r - 18), Math.sin(a) * (r - 18));
        ctx.lineTo(Math.cos(b) * r, Math.sin(b) * r);
        ctx.lineTo(Math.cos(a) * (r + 18), Math.sin(a) * (r + 18));
      }
    }
    ctx.stroke();
    trace(ctx, atk);
    if (!atk.fired) {
      ctx.globalAlpha = Math.min(1, p * 8);
      ctx.fillStyle = `rgba(225, 29, 72, ${(0.3 + p * 0.4).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = p > 0.78 ? '#fff1f2' : '#fb7185';
      ctx.lineWidth = 4;
      ctx.stroke();
      return;
    }
    ctx.globalAlpha = 0.9 * left;
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 5;
    ctx.stroke();
    const n = Math.floor(atk.spun * 15); // 줄기 속에서 번개가 계속 꺾인다
    const zig = (a, seed) => {
      ctx.moveTo(0, 0);
      for (let r = 44, i = 1; r <= k.reach; r += 44, i++) {
        const v = Math.sin((n * 7 + seed * 13 + i) * 12.9898) * 43758.5453;
        const o = (v - Math.floor(v) - 0.5) * k.spin.half * 1.5;
        ctx.lineTo(Math.cos(a) * r - Math.sin(a) * o, Math.sin(a) * r + Math.cos(a) * o);
      }
    };
    for (const [color, w, more] of [['#fde047', 9, 0], ['#ffffff', 4, 0], ['#bae6fd', 3, 5]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i < atk.arms; i++) zig(now + i * TAU / atk.arms, i + more);
      ctx.stroke();
    }
  }

  // 교차 번개: 노란 줄이 가운데부터 차오르다가 가득 차는 순간 줄 전체에 번개가 친다
  function drawBeams(ctx, atk) {
    const half = KINDS[atk.style].beams.half;
    ctx.lineJoin = 'round';
    trace(ctx, atk);
    if (!atk.fired) {
      const p = Math.max(0, Math.min(1, atk.prog));
      ctx.globalAlpha = Math.min(1, p * 8);
      ctx.strokeStyle = 'rgba(66, 32, 6, 0.75)';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = p > 0.78 ? '#ffffff' : '#fde047'; // 치기 직전에는 테두리가 하얗게 바뀐다
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(202, 138, 4, 0.62)';
      ctx.fill();
      ctx.beginPath();
      for (const b of atk.beams) beamPath(ctx, b, half * p);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.8)';
      ctx.fill();
      return;
    }
    const a = Math.max(0, Math.min(1, atk.flash / FLASH));
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 5;
    ctx.stroke();
    const n = Math.floor(atk.flash * 15);
    for (const [color, w, more] of [['#fde047', 10, 0], ['#ffffff', 5, 0], ['#bae6fd', 4, 5]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      atk.beams.forEach(([deg, off], i) => {
        const c = Math.cos(deg * TAU / 360);
        const s = Math.sin(deg * TAU / 360);
        for (let t = -1400, j = 0; t <= 1400; t += 48, j++) {
          const v = Math.sin((n * 7 + (i + more) * 13 + j) * 12.9898) * 43758.5453;
          const o = off + (v - Math.floor(v) - 0.5) * half * 1.6;
          ctx[j ? 'lineTo' : 'moveTo'](c * t - s * o, s * t + c * o);
        }
      });
      ctx.stroke();
    }
  }

  // 거신이 외칠 때 어느 쪽으로 가야 하는지 화살표가 흘러간다 (밖으로 또는 보스 곁으로)
  function drawWay(ctx, inward, p) {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < (inward ? 3 : 2); j++) {
        const q = (j + p * 3 % 1) * 62;
        const r = inward ? 430 - q : 96 + q;
        const a = (i + 0.5) * TAU / 10;
        const tip = inward ? -11 : 11;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(c * (r - tip) - s * 17, s * (r - tip) + c * 17);
        ctx.lineTo(c * (r + tip), s * (r + tip));
        ctx.lineTo(c * (r - tip) + s * 17, s * (r - tip) - c * 17);
      }
    }
    ctx.stroke();
  }

  // 거신의 망치 충격파: 보스에서 겨눈 쪽으로 동그라미가 차례로 뻗어 나간다. delay는 뒤따르는 시간(초)
  function quakeLine(boss, angle, worldW, worldH) {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const d = boss.radius + 58 + i * 112;
      const x = boss.x + Math.cos(angle) * d;
      const y = boss.y + Math.sin(angle) * d;
      if (x < 85 || y < 85 || x > worldW - 85 || y > worldH - 85) break;
      out.push({ x, y, radius: 64, delay: i * 0.15 });
    }
    return out;
  }

  // 거신은 박자마다 외치는 말이 다르다. 다른 보스는 처음 한 번만 알린다
  const banner = (atk) => (KINDS[atk.style].lines ? KINDS[atk.style].lines[atk.turn] : KINDS[atk.style].banner);
  const speaks = (atk) => !!KINDS[atk.style].lines;

  const api = { KINDS, PACE, ladderOf, FLASH, inside, hits, strikes, spinAngle, begin, step, botGoal, areaOf, burstSpots, crowdOf, rushOf, quakeLine, draw, banner, speaks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.Starlight = root.Starlight || {}; root.Starlight.FloorAttacks = api; }
})(typeof window !== 'undefined' ? window : null);
