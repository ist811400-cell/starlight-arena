// 별빛 아레나 — 대기실의 조작 연습장
// 서버의 전투 계산(server/raid_sim.js)을 처음 한 번 내려받아 이 기기 안에서 돌린다. 연습하는 동안에는 서버와 아무것도 주고받지 않는다
window.Starlight = window.Starlight || {};

window.Starlight.Practice = (() => {
  // # 벽, C 상자, B 수풀, 1 내 자리, 2 허수아비 자리
  const ROOM = [
    '#########################',
    '#BB...................BB#',
    '#B.....................B#',
    '#.......................#',
    '#...........2...........#',
    '#..............C........#',
    '#.......................#',
    '#.......2...1....2......#',
    '#.......................#',
    '#..............##.......#',
    '#...........2...........#',
    '#.......................#',
    '#B.....................B#',
    '#BB...................BB#',
    '#########################'
  ];
  const DUMMY = 'dummy_';
  const REFILL = 16;       // 궁극기가 1초에 차는 양(%). 여러 번 써 볼 수 있게 저절로 찬다
  const RISE = 1.6;        // 쓰러진 허수아비가 다시 서는 시간(초)

  let loading = null;
  function load() {
    loading = loading || fetch('/server/raid_sim.js').then((r) => {
      if (!r.ok) throw new Error(`연습장을 받지 못했어요 (${r.status})`);
      return r.text();
    }).then((src) => {
      const S = window.Starlight;
      const parts = {
        supers: S.Supers, terrain: S.Terrain, floor_attacks: S.FloorAttacks, boss_charge: S.BossCharge,
        boss_moves: S.BossMoves, power_cards: S.PowerCards, passives: S.Passives, boss_finale: S.BossFinale
      };
      const mod = { exports: {} };
      new Function('require', 'module', 'exports', `${src}\n//# sourceURL=practice_raid_sim.js`)((p) => parts[/(\w+)\.js$/.exec(p)[1]], mod, mod.exports);
      return mod.exports.ClassroomRaidSim;
    }).catch((e) => { loading = null; throw e; });
    return loading;
  }

  // o: { Sim, id, name, charId, pick, onSnap(msg), onFail() }
  function start(o) {
    let id = o.id;
    const sim = new o.Sim({ getSubjects: () => ['전체'], getAll: () => [] }, { broadcast() {}, sendToPlayer() {} });
    sim._pickMapVariant = () => ({ name: '연습장', layout: ROOM });
    // 봇을 더 부르지 않고, 점수·보급품·피버도 없다
    sim._addTempBot = () => {};
    sim._updateKillRush = sim._updateFever = () => {};
    sim.updateSettings({ gameMode: 'team_kill', tempo: 'calm', quizEnabled: false });

    const me = sim.addPlayer(id, o.name || '나', o.charId, false, o.pick);
    me.seat = 'blue';
    const dummies = [0, 1, 2, 3].map((i) => {
      const d = sim.addPlayer(DUMMY + i, '허수아비', 'splash', true, 1); // 1: 맞아도 단단해지지 않는 쪽 패시브
      d.seat = 'red';
      return d;
    });
    const homes = new Map();
    const place = sim._placeAtBase.bind(sim);
    sim._placeAtBase = (p, seat) => {
      place(p, seat);
      if (!homes.has(p.id)) homes.set(p.id, { x: p.homeX, y: p.homeY });
      if (p !== me) Object.assign(p, homes.get(p.id));
    };
    // 허수아비는 공격하지 않는다. 밀려나면 제자리로 돌아오고, 맨 아래 하나는 좌우로 움직인다
    sim._updateBotPlayer = (d, dt) => {
      const h = homes.get(d.id), k = Math.min(1, dt * 4);
      const x = h.x + (d === dummies[3] ? Math.sin(sim.time * 1.3) * 120 : 0);
      d.x += (x - d.x) * k;
      d.y += (h.y - d.y) * k;
      d.shieldTimer = 0;
    };
    sim.startMatch();
    sim.startCountdown = 0;
    me.shieldTimer = 0;

    let last = performance.now(), first = true, stopped = false;
    const safely = (fn) => { if (stopped) return; try { fn(); } catch (e) { console.error('[연습장]', e); stop(); o.onFail(); } };
    const step = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      sim.timeLeft = 999;
      sim.pickupTimer = 999;
      if (!me.eliminated) me.superCharge = Math.min(100, me.superCharge + REFILL * dt);
      for (const d of dummies) d.respawnTimer = Math.min(d.respawnTimer, RISE);
      sim.tick(dt);
    };
    const snap = () => {
      const msg = JSON.parse(JSON.stringify(sim.getSnapshotBundle().buildStudent(first)));
      first = false;
      delete msg.rk; // 순위판은 띄우지 않는다
      for (const p of msg.pl) if (p.id.startsWith(DUMMY)) p.dm = 1;
      for (const ev of msg.ev || []) if (ev.k === 'fall' && String(ev.pid).startsWith(DUMMY)) ev.dm = 1;
      guide.see(msg.ev, id);
      o.onSnap(msg);
    };
    const timers = [setInterval(() => safely(step), 33), setInterval(() => safely(snap), 60)];
    function stop() { stopped = true; timers.forEach(clearInterval); }
    return {
      map: Object.assign(sim.getStaticMapInfo(), { practice: true }),
      input(d) { sim.setPlayerInput(id, d); guide.input(d); },
      // 와이파이가 다시 이어지면 내 번호가 바뀐다
      rename(next) {
        sim.players.delete(id);
        me.id = next;
        sim.players.set(next, me);
        sim._rekeyPlayerRefs(id, next);
        id = next;
      },
      stop
    };
  }

  // ===== 조작키 안내: 키를 하나씩 눌러 보며 확인한다 =====
  const guide = (() => {
    const KEYBOARD = [
      { t: '움직이기', d: '네 키를 하나씩 눌러 걸어 보세요', keys: [['KeyW', 'W'], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D']], pad: true },
      { t: '공격하기', d: '허수아비가 있는 쪽 방향키를 눌러요. 네 쪽 모두 쏴 보세요', keys: [['ArrowUp', '↑'], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']], pad: true },
      { t: '계속 쏘기', d: '꾹 누르고 있으면 가까운 상대를 알아서 겨눠 쏴요', keys: [['KeyJ', 'J']] },
      { t: '커서로 겨누기', d: '커서를 옮겨 겨눈 다음 클릭해요', keys: [['Click', '클릭']] },
      { t: '궁극기', d: '별이 100%가 되면 눌러요. 여기서는 금방 다시 차요', keys: [['Space', 'Space']] },
      { t: '상대 바꾸기', d: '눌러서 다른 허수아비를 겨눠 보세요', keys: [['KeyE', 'E']] },
      { t: '자동 조준', d: '한 번 누르면 꺼지고, 또 누르면 켜져요. 두 번 눌러 보세요', keys: [['KeyR', 'R']] },
      { t: '퀴즈', d: '경기에서 누르면 퀴즈가 열려요. 지금은 눌러만 보세요', keys: [['KeyQ', 'Q']], quiz: true }
    ];
    const TOUCH = [
      { t: '움직이기', d: '왼쪽 아래 동그라미를 끌어요', keys: [['tMove', '끌기']] },
      { t: '공격하기', d: '공격 단추를 톡 누르면 알아서 겨눠 쏴요', keys: [['tTap', '톡']] },
      { t: '직접 겨누기', d: '공격 단추나 빈 화면을 끌었다가 떼요. 끈 쪽으로 그대로 날아가요', keys: [['tDrag', '끌고 떼기']] },
      { t: '궁극기', d: '별이 100%가 되면 궁극기 단추를 눌러요', keys: [['Space', '톡']] }
    ];
    const el = (id) => document.getElementById(id);
    let on = false, touch = false, quiz = false, done = new Set(), down = new Set(), aimPress = 0, held = 0, waitTimer = 0, shown = 0, sound = null;

    const steps = () => (touch ? TOUCH : KEYBOARD.filter((s) => quiz || !s.quiz));
    const ok = (s) => s.keys.every(([k]) => done.has(k));
    const caps = (s) => s.keys.map(([k, n]) => `<kbd class="pg-key${done.has(k) ? ' ok' : ''}${down.has(k) ? ' down' : ''}" data-k="${k}">${n}</kbd>`).join('');

    function draw() {
      const list = steps(), s = list[shown];
      el('pg-now').innerHTML = s
        ? `<p class="pg-no">${shown + 1} / ${list.length}</p><h2 class="sl-ink">${s.t}</h2><div class="pg-keys${s.pad ? ' pad' : ''}">${caps(s)}</div><p class="pg-tip">${s.d}</p>`
        : '<h2 class="sl-ink">조작 끝!</h2><p class="pg-tip">모두 눌러 봤어요. 이제 마음껏 연습해요!</p>';
      el('pg-now').classList.toggle('all', !s);
      el('pg-now').classList.toggle('good', !!s && ok(s));
      el('pg-list').innerHTML = list.map((x, i) => `<li class="${ok(x) ? 'ok' : ''}${i === shown ? ' now' : ''}"><b>${x.keys.map(([, n]) => n).join(' ')}</b><span>${x.t}</span></li>`).join('');
      el('pg-again').classList.toggle('hidden', !!s);
    }
    function mark(k) {
      if (done.has(k)) return;
      done.add(k);
      const s = steps()[shown];
      if (s && ok(s) && !waitTimer) {
        if (sound) sound();
        waitTimer = setTimeout(() => { waitTimer = 0; next(); }, 700); // 다 누른 모습을 잠깐 보여 준다
      }
      draw();
    }
    // 아직 해 보지 않은 첫 조작으로 간다
    function next() {
      const i = steps().findIndex((s) => !ok(s));
      shown = i < 0 ? steps().length : i;
      draw();
    }
    function reset() {
      clearTimeout(waitTimer);
      waitTimer = aimPress = held = 0;
      done = new Set();
      down = new Set();
      next();
    }
    const light = (k, isDown) => {
      if (isDown) down.add(k); else down.delete(k);
      document.querySelectorAll(`.pg-key[data-k="${k}"]`).forEach((n) => n.classList.toggle('down', isDown));
    };
    window.addEventListener('keydown', (e) => {
      if (!on || e.repeat) return;
      light(e.code, true);
      if (e.code === 'KeyJ') held = 0;
      else if (e.code === 'KeyR') { if (++aimPress >= 2) mark('KeyR'); }
      else if (/^(Key[WASDEQ]|Arrow\w+)$/.test(e.code)) mark(e.code);
    });
    window.addEventListener('keyup', (e) => { if (on) light(e.code, false); });
    window.addEventListener('blur', () => { if (on) { down.clear(); draw(); } });
    el('game-canvas').addEventListener('mousedown', (e) => { if (on && e.button === 0) { light('Click', true); mark('Click'); } });
    window.addEventListener('mouseup', () => { if (on) light('Click', false); });
    el('pg-again').addEventListener('click', () => { el('pg-again').blur(); reset(); });

    return {
      open(o) { on = true; quiz = o.quiz; touch = o.touch; sound = o.sound; reset(); el('practice-guide').classList.remove('hidden'); },
      close() { on = false; clearTimeout(waitTimer); waitTimer = 0; el('practice-guide').classList.add('hidden'); },
      setTouch(t) { if (on && t !== touch) { touch = t; clearTimeout(waitTimer); waitTimer = 0; next(); } },
      setJoined(yes) { el('pg-note').textContent = yes ? '선생님이 시작하면 바로 경기로 가요' : '아직 입장 전이에요. 연습이 끝나면 입장하기를 눌러요!'; },
      input(d) {
        if (!on || !touch) return;
        if (d.mx || d.my) mark('tMove');
        if (d.shot === 1) mark('tTap');
        if (d.shot === 2) mark('tDrag');
      },
      // 실제로 나간 공격과 궁극기로 확인한다
      see(events, id) {
        for (const ev of events || []) {
          if (ev.k !== 'sfx' || (ev.to !== id && ev.ow !== id)) continue;
          if (ev.n.startsWith('super_')) mark('Space');
          else if (ev.n.startsWith('shoot_') && down.has('KeyJ') && ++held >= 2) mark('KeyJ');
        }
      }
    };
  })();

  return { load, start, guide };
})();
