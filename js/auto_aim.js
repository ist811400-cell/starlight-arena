// 별빛 아레나 — 함께하기 학생 화면의 자동 조준
// 누구를 겨눌지 고르고, 움직이는 상대는 조금 앞을 겨눈다. 실제로 맞았는지는 언제나 서버가 정한다
window.Starlight = window.Starlight || {};

window.Starlight.AutoAim = (() => {
  // 캐릭터별 탄 속도 (server/raid_sim.js의 _tryFireBasic과 같은 값). 없는 캐릭터는 앞을 겨누지 않는다
  const SHOT_SPEED = { splash: 550, spark: 760, bloom: 520, dash: 600, volt: 580, snow: 560, luna: 980 };
  const LOB_SEC = 0.62;     // 포포의 물감이 날아가는 시간
  const LEAD = 0.7;         // 1이면 똑바로 달리는 상대를 늘 맞힌다. 피할 수 있게 조금 모자라게 둔다
  const LEAD_MAX = 90;
  const FAR = 130;          // 사거리보다 이만큼 멀리 있는 상대까지는 미리 겨눈다
  const STICK = 60;         // 겨누던 상대를 이만큼 더 가깝게 쳐서, 조준이 왔다 갔다 하지 않게 한다
  const CLICK = 45;         // 상대에게서 이만큼 떨어진 곳을 눌러도 고른 것으로 본다
  const HOLD = 400;         // 더 나은 상대가 이만큼(밀리초) 이어서 있어야 조준을 옮긴다
  const NEAR = 100;         // 이보다 가까이 온 상대에게는 기다리지 않고 바로 옮긴다
  const CONE = 0.56;        // 방향키로 쏠 때, 누른 쪽에서 이 각도(라디안, 약 32도) 안에 있는 상대에게 맞춰 준다
  const CONE_KEEP = 0.79;   // 이미 맞춰 주던 상대는 이 각도(약 45도)를 벗어날 때까지 놓지 않는다
  const HURT = { raid: 0.68, team: 0.55 }; // 블룸이 친구를 먼저 겨누는 체력

  let track = new Map(); // id -> { x, y, t, vx, vy }
  let current = null;    // 지금 겨누는 대상의 id
  let locked = null;     // 학생이 직접 고른 대상의 id
  let waitAt = 0;        // 더 나은 상대가 나타난 때 (0이면 없음)
  let arrowAt = null;    // 방향키로 상대를 맞춰 주고 있는 방향 (아니면 null)

  function reset() { track = new Map(); current = locked = arrowAt = null; waitAt = 0; }

  // 스냅샷이 올 때마다 불러서 상대가 움직이는 속도를 알아 둔다
  function observe(snap, now) {
    const seen = new Set();
    const see = (id, x, y) => {
      seen.add(id);
      const o = track.get(id);
      const dt = o ? (now - o.t) / 1000 : 0;
      if (!o || dt > 0.5 || Math.hypot(x - o.x, y - o.y) > 220) { track.set(id, { x, y, t: now, vx: 0, vy: 0 }); return; }
      if (dt < 0.02) return; // 한꺼번에 몰려온 스냅샷
      o.vx += ((x - o.x) / dt - o.vx) * 0.5;
      o.vy += ((y - o.y) / dt - o.vy) * 0.5;
      o.x = x; o.y = y; o.t = now;
    };
    for (const p of snap.pl || []) see(p.id, p.x, p.y);
    for (const m of snap.mn || []) see(`m${m.id}`, m.x, m.y);
    if (snap.b) see('boss', snap.b.x, snap.b.y);
    for (const id of track.keys()) if (!seen.has(id)) track.delete(id);
  }

  function clearShot(w, x1, y1, x2, y2, stop) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    for (let q = 16; q < d - stop; q += 16) {
      if (w.solid(Math.floor((x1 + (x2 - x1) * q / d) / w.tileSize), Math.floor((y1 + (y2 - y1) * q / d) / w.tileSize))) return false;
    }
    return true;
  }

  // 겨눌 수 있는 것들을 좋은 차례로. 작은 점수가 먼저다
  // w: { snap, me, x, y, char, range, firing(지금 쏘는지), shot(탄 빠르기 배율), tileSize, solid(c, r), visible(p) }
  function list(w) {
    const { snap, me } = w;
    const out = [];
    const lob = w.char.aimType === 'lob';
    const add = (id, x, y, r, tier, reach) => {
      const d = Math.max(0, Math.hypot(x - w.x, y - w.y) - r);
      if (d > reach) return;
      let score = tier + d;
      const blocked = !lob && !clearShot(w, w.x, w.y, x, y, tier === 1000 ? w.tileSize * 0.75 : 0);
      if (d > w.range) score += 3000;
      else if (blocked) score += 1500;
      if (id === current) score -= STICK;
      out.push({ id, x, y, r, d, score, blocked, crate: tier === 1000 });
    };
    const duo = !!(snap.du && me.du); // 2인 쇼다운
    const mateId = duo ? ((snap.pl || []).find((p) => p.du === me.du && p.id !== me.id) || {}).id : null;
    const friend = (p) => (snap.gm === 'team' ? p.tm === me.tm : duo && p.id === mateId);
    const hurt = duo ? HURT.team : HURT[snap.gm];
    const truce = snap.gm === 'br' && snap.tc > 0; // 공격 금지 시간에는 상자를 겨눈다
    if (snap.gm === 'raid') {
      for (const m of snap.mn || []) add(`m${m.id}`, m.x, m.y, m.r || 18, 0, w.range);
      if (snap.b && !snap.b.dead) add('boss', snap.b.x, snap.b.y, snap.b.r || 50, 0, Infinity);
    } else if (!truce) {
      for (const p of snap.pl || []) {
        if (p.id === me.id || p.el || p.tr || p.sb || p.lt || friend(p) || !w.visible(p)) continue;
        add(p.id, p.x, p.y, 20, 0, w.range + FAR);
      }
      for (const b of snap.rb || []) if (b.h && b.ow !== me.id && !(duo && b.ow === mateId) && (snap.gm !== 'team' || b.tm !== me.tm)) add(`r${b.id}`, b.x, b.y, 20, 400, w.range);
    }
    if (snap.gm !== 'raid') {
      const near = snap.gm === 'team' ? Math.min(130, w.range) : w.range; // 팀전에서는 길을 막은 상자만
      for (const c of snap.cr || []) add(`k${c[0]},${c[1]}`, (c[0] + 0.5) * w.tileSize, (c[1] + 0.5) * w.tileSize, 24, 1000, near);
    }
    if (w.char.id === 'bloom' && hurt) {
      for (const p of snap.pl || []) {
        const hp = p.hp / Math.max(1, p.mhp);
        if (p.id === me.id || p.el || p.tr || p.sb || hp >= hurt || (snap.gm !== 'raid' && !friend(p))) continue;
        if (Math.hypot(p.x - w.x, p.y - w.y) <= w.range + 30) out.push({ id: p.id, x: p.x, y: p.y, r: 20, d: 0, score: -5000 + hp * 100, friend: true });
      }
    }
    return out.sort((a, b) => a.score - b.score);
  }

  // 겨누던 상대(cur)를 조금 더 붙잡는다. 더 나은 상대(best)로는 HOLD만큼 지나야 옮긴다
  function settle(w, cur, best, now) {
    if (!cur || cur === best) { waitAt = 0; return best; }
    // 맞힐 수 있는 상대가 코앞에 왔거나, 겨누던 것이 상자이거나 사거리를 벗어났으면 바로 옮긴다. 다친 친구도 바로 겨눈다
    // 쏘는 중에 벽에 가렸을 때도 바로 옮긴다 (탄을 벽에 버리지 않게)
    const canHit = best && !best.blocked && best.d <= w.range;
    if (canHit && (best.d < NEAR || cur.d > w.range || (w.firing && cur.blocked) || (cur.crate && !best.crate) || (best.friend && !cur.friend))) { waitAt = 0; return best; }
    if (!waitAt) waitAt = now;
    if (now - waitAt < HOLD) return cur;
    waitAt = 0;
    return best;
  }

  // 지금 겨눌 방향. 겨눌 것이 없으면 null (그때는 커서 쪽으로 쏜다)
  function aim(w, now) {
    const all = list(w);
    let t = locked && all.find((o) => o.id === locked);
    if (t) waitAt = 0;
    else { locked = null; t = settle(w, all.find((o) => o.id === current), all[0], now); }
    arrowAt = null;
    current = t ? t.id : null;
    return t ? lead(w, t, now) : null;
  }

  // 누른 방향 근처에 맞힐 수 있는 것이 있으면 그쪽으로 맞춰 준다. 없으면 null (그때는 누른 방향 그대로 쏜다)
  function toward(w, angle, now) {
    const off = (o) => { const a = Math.atan2(o.y - w.y, o.x - w.x) - angle; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    const all = list(w);
    const held = arrowAt === angle ? all.find((o) => o.id === current && off(o) <= CONE_KEEP) : null;
    const t = settle(w, held, all.find((o) => !o.blocked && off(o) <= (o === held ? CONE_KEEP : CONE)), now);
    arrowAt = t ? angle : null;
    if (!t) return null;
    current = t.id;
    return lead(w, t, now);
  }

  // 움직이는 상대의 조금 앞
  function lead(w, t, now) {
    let { x, y } = t;
    const o = track.get(t.id);
    if (o) {
      const d = Math.hypot(x - w.x, y - w.y);
      const speed = SHOT_SPEED[w.char.id];
      const sec = (speed ? d / (speed * w.shot) : w.char.aimType === 'lob' ? LOB_SEC : 0) * LEAD + Math.min(0.15, (now - o.t) / 1000);
      const go = Math.hypot(o.vx, o.vy) * sec;
      const k = go > LEAD_MAX ? LEAD_MAX / go : 1;
      x += o.vx * sec * k;
      y += o.vy * sec * k;
    }
    return { angle: Math.atan2(y - w.y, x - w.x), dist: Math.hypot(x - w.x, y - w.y), target: { id: t.id, x: t.x, y: t.y, r: t.r, locked: locked === t.id, friend: !!t.friend } };
  }

  // 다음 상대로 바꾼다. 상대가 있으면 상자는 건너뛴다
  function next(w) {
    const all = list(w).filter((o) => !o.friend);
    const foes = all.filter((o) => !o.crate);
    const pool = foes.length ? foes : all;
    if (!pool.length) return;
    pool.sort((a, b) => Math.atan2(a.y - w.y, a.x - w.x) - Math.atan2(b.y - w.y, b.x - w.x)); // 둘러선 차례대로 돈다
    locked = pool[(pool.findIndex((o) => o.id === current) + 1) % pool.length].id;
  }

  // 화면에서 누른 자리에 상대가 있으면 그 상대를 고른다 (골랐으면 true)
  function pickAt(w, x, y) {
    let best = null, bestD = Infinity;
    for (const o of list(w)) {
      const d = Math.hypot(o.x - x, o.y - y) - o.r;
      if (d < CLICK && d < bestD) { bestD = d; best = o; }
    }
    if (best) locked = best.id;
    return !!best;
  }

  return { reset, observe, aim, toward, next, pickAt };
})();
