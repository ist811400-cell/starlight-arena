// 별빛 아레나 — 궁극기 규칙(대시 연속 돌진, 스파크 휘두르는 레이저, 포포 왕풍선, 볼트 너트 폭발,
// 스플래시 물기둥, 블룸 마지막 꽃, 나비 빨판 던지기, 눈꽃 이글루, 루나 유성 관통탄). 나비의 휘두르기, 눈꽃의 눈덩이, 루나의 저격탄도 여기에 있다.
// 혼자 하기(js/engine.js)와 서버(server/raid_sim.js)가 이 파일 하나를 같이 쓴다.
(function (root) {
  const TAU = Math.PI * 2;

  // 대시: 돌진이 상대를 맞히면 잠깐 멈췄다가 가까운 상대에게 바로 또 돌진한다
  const DASH = {
    legs: 3, // 최대 횟수
    wait: 0.09, // 돌진 사이 숨 고르기(초)
    reach: 300, // 이 거리 안에 상대가 있어야 이어진다
    past: 110, // 상대를 지나쳐 더 가는 거리
    first: 290, // 첫 돌진 거리
    speed: 900,
    pad: 20, // 몸이 이만큼 가까우면 맞은 것으로 친다
    botRange: 240, // 봇은 이 거리 안에서만 쓴다
    mult: [0.7, 0.6, 0.8] // 몇 번째 돌진인지에 따른 피해 배율
  };
  // 스파크: 레이저를 쏘는 동안 겨누는 쪽으로 천천히 돌아간다
  const BEAM = {
    sec: 1.5,
    tick: 0.15, // 피해를 주는 간격(초)
    first: 0.06,
    mult: 0.16, // 한 번 닿을 때의 피해 배율
    radius: 24,
    start: 24, // 몸에서 떨어져 시작하는 거리
    turn: 3.4, // 1초에 돌 수 있는 각도(라디안)
    turnBot: 1.5,
    move: 0.6, // 쏘는 동안 걸음 배율
    crate: 0.5 // 한 번 닿을 때 상자가 잃는 체력 비율 (두 번이면 부서진다)
  };

  // 포포: 작은 풍선 5개가 터진 뒤 왕풍선이 떨어진다
  const KING = {
    delay: 1.5, // 던진 뒤 떨어질 때까지(초)
    radius: 145,
    small: 300, // 작은 풍선 한 개의 피해
    damage: 800,
    zone: 3 // 물감이 남는 시간(초)
  };
  // 볼트: 너트가 돌아갈 시간이 되면 3, 2, 1을 세고 터진다. 그 전에 부서지면 1초 뒤에 약하게 터진다
  const NUT = {
    count: 3,
    radius: 160,
    damage: 900,
    walk: 190, // 세는 동안 가까운 상대에게 다가가는 속도
    fuse: 1, // 부서진 뒤 터질 때까지(초)
    brokenMult: 0.6, // 부서졌을 때 폭발 세기
    replaced: 1 // 새 너트를 세우면 먼저 있던 너트는 이만큼 뒤에 터진다(초)
  };

  // 스플래시: 공중에서 이동 키로 착지할 곳을 옮긴다. 착지한 뒤 물기둥이 솟았다가 더 넓게 쏟아진다
  const SPLASH = {
    air: 0.9, // 떠 있는 시간(초)
    height: 125,
    steer: 240, // 이동 키로 착지할 곳을 옮기는 속도
    steerBot: 130,
    damage: 1200, // 착지 피해
    lift: 105, // 맞은 상대가 떠오르는 높이
    liftSec: 0.45,
    geyserDelay: 0.55, // 물기둥이 솟았다가 쏟아질 때까지(초)
    geyserRadius: 195,
    geyserDamage: 500
  };
  // 블룸: 꽃밭이 끝날 때 꽃이 활짝 피며 한꺼번에 회복시킨다
  const GARDEN = {
    warn: 1.2, // 이만큼 남으면 꽃봉오리가 모인다(초)
    slow: 0.75, // 깔려 있는 동안의 회복 배율 (마지막 회복이 생긴 만큼 줄였다)
    burst: 2.6 // 마지막 회복: 1초 회복량의 몇 배인지
  };

  // 나비의 기본 공격: 낚싯대를 짧고 넓게 휘두른다. 사거리와 벌어진 각도는 캐릭터 정보에 있다
  const ROD = {
    delay: 0.1, // 누른 뒤 맞을 때까지(초)
    damage: 1100,
    gain: 22 // 한 번 맞혔을 때 차는 궁극기 (여러 명을 맞혀도 한 번만)
  };
  // 나비의 궁극기: 던질 방향을 잠깐 보여 준 뒤 빨판을 던져, 처음 닿은 상대를 내 앞으로 끌어온다
  const HOOK = {
    aim: 0.35, // 방향을 보여 주는 시간(초)
    speed: 1050, // 빨판이 날아가는 속도
    radius: 18,
    pull: 0.32, // 끌려오는 시간(초)
    gap: 14, // 끌려온 상대와 나 사이의 틈
    back: 0.24, // 못 맞혔을 때 줄을 감는 시간(초)
    move: 0.6, // 던지는 동안 걸음 배율
    damage: 900,
    boss: 2400, // 보스는 끌려오지 않는 대신 큰 피해를 받는다
    friendMin: 120 // 자동 조준은 이보다 멀리 갇힌 친구만 겨눈다
  };

  // 팀전(함께하기)의 나비: 다가가다 먼저 쓰러지지 않게 낚싯대가 길고, 가까운 상대에게는 덜 다친다
  const ROD_TEAM = { range: 195, near: 200, hurt: 0.65 };
  const reach = (ch, team) => (team && ch.id === 'nabi' ? ROD_TEAM.range : ch.attackRange);

  // 눈꽃의 눈덩이와 이글루. 이글루는 서 있는 자리에 생겨, 안에 있는 우리 편이 밖에서 오는 공격을 맞을 때 대신 맞아 준다.
  // 정해진 만큼 맞거나 시간이 지나면 사라진다. 안으로 들어온 상대의 공격은 못 막는다
  const SNOW = {
    damage: 900, gain: 20, speed: 560, size: 14, // 눈덩이의 피해, 차는 궁극기, 속도, 크기
    keep: 0.68, sec: 1.2, // 눈덩이에 맞은 상대에게 남는 속도와 느려지는 시간(초)
    radius: 95, // 이글루의 크기
    hp: 4000, hpRaid: 6000, // 이글루가 대신 맞아 주는 양 (겨루는 모드, 보스전)
    time: 6, timeRaid: 8, // 서 있는 시간(초)
    rise: 0.22 // 다 솟는 데 걸리는 시간(초). 이때도 막아 준다
  };

  // 루나의 저격탄과 유성 관통탄. 저격탄은 멀리 날아갈수록 세진다
  const LUNA = {
    minDmg: 620, addDmg: 860, curve: 0.9, // 바로 앞의 피해, 끝까지 날아갔을 때 더해지는 피해, 세지는 모양
    speed: 980, radius: 9.5,
    gain: 18, farDist: 420, farGain: 8, // 차는 궁극기, 이만큼 멀리서 맞히면 더 차는 양
    windup: 0.42, windupMove: 0.5, // 유성을 쏘기 전 겨누는 시간(초)과 그동안의 걸음 배율
    superSpeed: 1150, superRadius: 24, superDmg: 1650,
    revealBand: 120, revealSec: 2.5, // 유성이 지나간 길에서 이만큼 안의 상대가 이 시간(초) 동안 보인다
    backstep: 130, backstepSec: 0.28, backstepH: 42 // 쏜 뒤 물러나는 거리, 시간(초), 높이
  };
  // least: 가까워도 이만큼은 날아온 것으로 친다 (만월 조준)
  function lunaDamage(dist, range, least = 0) {
    return Math.round(LUNA.minDmg + LUNA.addDmg * Math.pow(Math.max(least, Math.min(1, dist / Math.max(1, range))), LUNA.curve));
  }
  // 유성이 지나갈 길 옆에 있는지
  function lunaSees(x, y, angle, range, t) {
    const along = (t.x - x) * Math.cos(angle) + (t.y - y) * Math.sin(angle);
    const off = Math.abs((t.y - y) * Math.cos(angle) - (t.x - x) * Math.sin(angle));
    return along > -20 && along < range + 40 && off <= LUNA.revealBand;
  }
  // 뒤로 물러나는 한 걸음. 다 내려오면 true
  function backstepMove(p, b, dt) {
    b.el += dt;
    const t = Math.min(1, b.el / LUNA.backstepSec);
    const k = 1 - (1 - t) * (1 - t);
    p.x = b.sx + (b.tx - b.sx) * k;
    p.y = b.sy + (b.ty - b.sy) * k;
    p.z = t < 1 ? Math.sin(t * Math.PI) * LUNA.backstepH : 0;
    return t >= 1;
  }
  // 자동 조준과 봇: 다친 상대와 멀리 있는 상대를 먼저 겨눈다 (작을수록 먼저)
  const lunaPick = (d, t) => d - (t.hp / t.maxHp <= 0.35 ? 220 : 0) - (d >= 350 ? 140 : 0);

  // t를 지켜 주는 이글루. from: 공격이 온 자리(보스는 null), ours(이글루): 우리 편 이글루인지
  function shelter(list, t, from, ours) {
    for (const ig of list) {
      if (ig.dead || !ours(ig) || Math.hypot(t.x - ig.x, t.y - ig.y) > SNOW.radius) continue;
      if (from && Math.hypot(from.x - ig.x, from.y - ig.y) <= SNOW.radius) continue; // 안에서 때린다
      return ig;
    }
    return null;
  }

  // 밖에서 날아와 방금 이글루 벽을 지난 탄을 막는 이글루. (px, py): 바로 전 자리
  function wallHit(list, px, py, x, y, foes) {
    for (const ig of list) {
      if (!ig.dead && Math.hypot(x - ig.x, y - ig.y) <= SNOW.radius && Math.hypot(px - ig.x, py - ig.y) > SNOW.radius && foes(ig)) return ig;
    }
    return null;
  }

  // 봇: 이글루를 세울 때인지. 내가 다쳤거나, 곁의 친구가 많이 다쳤거나 갇혔을 때 쓴다
  function wantsIgloo(me, foeDist, friends) {
    if (foeDist > 420) return false;
    if (me.hp < me.maxHp * 0.7) return true;
    return friends.some((f) => f !== me && Math.hypot(f.x - me.x, f.y - me.y) <= SNOW.radius && (f.trapped || f.hp < f.maxHp * 0.5));
  }

  // 휘두른 낚싯대에 둥근 몸이 닿는지
  function rodHits(x, y, angle, range, spread, t) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d - t.radius > range) return false;
    if (d <= t.radius + 12) return true;
    const off = Math.atan2(t.y - y, t.x - x) - angle;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= spread / 2 + Math.asin(Math.min(1, t.radius / d));
  }

  // 빨판 던지기 한 걸음. env.len(각도): 벽까지의 거리, env.touch(x, y): 상대가 닿았으면 그 상대,
  // env.thrown(): 던지는 순간, env.wall(x, y): 벽이나 끝에 닿은 순간. 다 끝나면 true
  function hookStep(p, h, dt, env) {
    if (h.phase === 0) {
      h.wait -= dt;
      h.len = env.len(h.angle);
      h.x = p.x + Math.cos(h.angle) * h.len;
      h.y = p.y + Math.sin(h.angle) * h.len;
      if (h.wait > 0) return false;
      h.phase = 1;
      h.ox = h.x = p.x; h.oy = h.y = p.y; h.d = p.radius;
      env.thrown();
      return false;
    }
    if (h.phase === 1) {
      const goal = Math.min(h.len, h.d + HOOK.speed * dt);
      do {
        h.d = Math.min(goal, h.d + 10);
        h.x = h.ox + Math.cos(h.angle) * h.d;
        h.y = h.oy + Math.sin(h.angle) * h.d;
        const t = env.touch(h.x, h.y);
        if (t) {
          h.phase = 2; h.target = t; h.back = h.backMax = HOOK.pull;
          return false;
        }
      } while (h.d < goal);
      if (h.d >= h.len) {
        h.phase = 2; h.back = h.backMax = HOOK.back; h.fx = h.x; h.fy = h.y;
        env.wall(h.x, h.y);
      }
      return false;
    }
    h.back -= dt;
    if (h.target) { h.x = h.target.x; h.y = h.target.y; }
    else {
      const k = Math.max(0, h.back / h.backMax);
      h.x = p.x + (h.fx - p.x) * k;
      h.y = p.y + (h.fy - p.y) * k;
    }
    return h.back <= 0;
  }

  // 끌려온 상대가 설 자리 (이미 가까우면 null)
  function hookSpot(p, t) {
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    const stop = p.radius + t.radius + HOOK.gap;
    if (d <= stop) return null;
    return { x: p.x + ((t.x - p.x) / d) * stop, y: p.y + ((t.y - p.y) / d) * stop };
  }

  const leapEase = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  // 점프 한 걸음. mx, my는 착지할 곳을 옮기는 방향과 세기(1초에 몇 칸 픽셀). 다 내려오면 true
  function leapStep(p, lp, dt, mx, my, worldW, worldH, tile) {
    const e0 = leapEase(Math.min(1, lp.elapsed / lp.duration));
    lp.elapsed += dt;
    const t = Math.min(1, lp.elapsed / lp.duration);
    const pad = tile + p.radius;
    lp.targetX = Math.max(pad, Math.min(worldW - pad, lp.targetX + mx * dt));
    lp.targetY = Math.max(pad, Math.min(worldH - pad, lp.targetY + my * dt));
    const f = e0 >= 1 ? 1 : (leapEase(t) - e0) / (1 - e0);
    p.x += (lp.targetX - p.x) * f;
    p.y += (lp.targetY - p.y) * f;
    p.z = Math.sin(t * Math.PI) * SPLASH.height;
    return t >= 1;
  }
  // 봇: 착지할 곳에서 가장 가까운 상대 쪽으로 옮긴다
  function leapAim(lp, foes) {
    let best = null;
    let bestD = 260;
    for (const f of foes) {
      const d = Math.hypot(f.x - lp.targetX, f.y - lp.targetY);
      if (d < bestD) { bestD = d; best = f; }
    }
    if (!best || bestD < 12) return [0, 0];
    return [((best.x - lp.targetX) / bestD) * SPLASH.steerBot, ((best.y - lp.targetY) / bestD) * SPLASH.steerBot];
  }

  // 다음 돌진 상대: 아직 안 맞힌 상대 중 가까운 쪽, 없으면 방금 맞힌 상대
  function nextDash(list, x, y, hitIds, clear) {
    let best = null;
    let bestD = Infinity;
    for (const t of list) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d - t.radius > DASH.reach) continue;
      const score = d + (hitIds.has(t.id) ? 1000 : 0);
      if (score < bestD && clear(x, y, t.x, t.y)) { bestD = score; best = t; }
    }
    if (!best) return null;
    const d = Math.hypot(best.x - x, best.y - y);
    const len = Math.max(150, Math.min(260, d + DASH.past));
    return { angle: d > 1 ? Math.atan2(best.y - y, best.x - x) : 0, len };
  }

  function turnTo(angle, want, step) {
    const d = ((want - angle) % TAU + TAU + Math.PI) % TAU - Math.PI;
    return Math.abs(d) <= step ? want : angle + Math.sign(d) * step;
  }

  // 벽에 닿을 때까지의 레이저 길이. onTile(칸x, 칸y)가 true면 거기서 막힌다
  function rayLen(x, y, angle, max, tileSize, onTile) {
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    let pc = null;
    let pr = null;
    for (let d = 0; d <= max; d += 8) {
      const c = Math.floor((x + cx * d) / tileSize);
      const r = Math.floor((y + cy * d) / tileSize);
      if (c === pc && r === pr) continue;
      pc = c; pr = r;
      if (onTile(c, r)) return d;
    }
    return max;
  }

  // 레이저가 둥근 몸에 닿는지
  function beamHits(x, y, angle, len, t) {
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    const dx = t.x - x;
    const dy = t.y - y;
    const along = Math.max(0, Math.min(len, dx * cx + dy * cy));
    return Math.hypot(dx - cx * along, dy - cy * along) <= t.radius + BEAM.radius;
  }

  // 놓는 궁극기(볼트 로봇, 블룸 꽃밭, 포포 풍선, 스플래시 점프)를 알맞은 자리에 놓아 준다. 마우스로 자리를 짚기 어려운 크롬북을 위한 것
  // me: 쓰는 사람, range: 던질 수 있는 거리, radius: 닿는 넓이, foes: 보이는 상대 [{x, y, w: 중요한 정도}],
  // allies: 같은 편(나 포함) [{x, y, need: 회복이 필요한 정도}], fits(x, y): 로봇이 설 수 있는지, clear: 사이에 벽이 없는지
  const PLACED = { volt: 1, bloom: 1, popo: 1, splash: 1 };
  const ROBOT_RANGE = 340;
  function spot(id, me, range, radius, foes, allies, fits, clear) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const reach = (t, max) => { // t 쪽으로 max까지만
      const d = dist(t, me);
      return d <= max ? { x: t.x, y: t.y } : { x: me.x + ((t.x - me.x) / d) * max, y: me.y + ((t.y - me.y) / d) * max };
    };
    const ahead = (d) => ({ x: me.x + Math.cos(me.aimAngle || 0) * d, y: me.y + Math.sin(me.aimAngle || 0) * d });
    let best = null;
    let top = -Infinity;
    const take = (at, score) => { if (score > top) { top = score; best = at; } };
    if (id === 'bloom') {
      // 다친 친구가 가장 많이 들어오는 자리. 아무도 안 다쳤으면 내 발밑
      const near = allies.filter((a) => dist(a, me) <= range + radius * 0.5);
      const spots = [{ x: me.x, y: me.y }];
      for (const a of near) spots.push(reach(a, range), reach({ x: (a.x + me.x) / 2, y: (a.y + me.y) / 2 }, range));
      for (const at of spots) {
        let score = -dist(at, me) / 4000;
        for (const a of near) if (dist(a, at) <= radius - 12) score += 0.12 + a.need;
        for (const f of foes) if (f.w > 2 && dist(f, at) < 150) score -= 0.5; // 보스 발밑은 피한다
        take(at, score);
      }
      return best;
    }
    const target = foes.reduce((b, f) => (!b || dist(f, me) < dist(b, me) ? f : b), null);
    if (id === 'volt') {
      // 로봇이 상대를 쏠 수 있으면서 너무 붙지 않는 자리
      const face = target ? Math.atan2(target.y - me.y, target.x - me.x) : me.aimAngle || 0;
      for (const off of [0, 0.5, -0.5, 1.05, -1.05, 1.6, -1.6, 2.4, -2.4]) {
        for (let d = 70; d <= range; d += 46) {
          const at = { x: me.x + Math.cos(face + off) * d, y: me.y + Math.sin(face + off) * d };
          if (!fits(at.x, at.y)) continue;
          let score = -d / 600 - Math.abs(off) * 0.12;
          if (target) {
            const far = dist(target, at);
            score -= Math.abs(far - 190) / 150 + (far > ROBOT_RANGE - 20 ? 2 : 0);
            if (clear(at.x, at.y, target.x, target.y)) score += 3;
          }
          take(at, score);
        }
      }
      return best || { x: me.x, y: me.y };
    }
    // 포포와 스플래시: 상대가 가장 많이 맞는 자리
    for (const f of foes) {
      const at = reach(f, range);
      if (dist(at, f) > radius) continue;
      let score = -dist(at, me) / 3000;
      for (const o of foes) if (dist(o, at) <= radius) score += o.w;
      take(at, score);
    }
    return best || (target ? reach(target, range) : ahead(range * 0.6));
  }

  const api = { PLACED, spot, DASH, BEAM, KING, NUT, SPLASH, GARDEN, ROD, ROD_TEAM, HOOK, SNOW, LUNA, lunaDamage, lunaSees, backstepMove, lunaPick, shelter, wallHit, wantsIgloo, reach, rodHits, hookStep, hookSpot, leapStep, leapAim, nextDash, turnTo, rayLen, beamHits };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.Starlight = root.Starlight || {};
    root.Starlight.Supers = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
