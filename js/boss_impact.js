// 별빛 아레나 — 보스 공격이 바닥에 닿을 때의 효과 (혼자하기·함께하기 공용)
// 슬라임 물 왕관, 먹구름 번지는 전기, 거북 용암과 갈라진 바닥, 설인 얼음 조각, 용 별가루, 거신 돌조각.
// 운석처럼 여러 개가 한꺼번에 떨어져도 가볍도록, 보스마다 한 번만 그려 두고 컷으로 재생한다.
window.Starlight = window.Starlight || {};

window.Starlight.BossImpact = (() => {
  const SEC = 0.9;          // 효과 길이(초)
  const LANDING = { size: 160, foot: 56 }; // 돌진 뒤 착지: 피해 범위가 없는 장식이라, 큰 몸에 가리지 않게 발밑에 넓게 그린다
  const FRAMES = 27, COLS = 6, R0 = 104, ZOOM = 1.2; // 반지름 104 기준으로 그려 두고 공격 범위에 맞춰 늘이거나 줄인다
  const BOX = { l: 140, t: 140, w: 280, h: 232 };    // 한 컷의 크기. l, t는 닿은 곳의 자리
  const ID = { slime: 'slime', storm_king: 'storm', lava_golem: 'turtle', magma_king: 'turtle', frost_yeti: 'yeti', frost_emperor: 'yeti', star_dragon: 'dragon', thunder_giant: 'giant' };
  const SOOT = { storm: true, turtle: true, giant: true }; // 바닥에 그을음이 남는 보스

  const TAU = Math.PI * 2, INK = '#17243f', SQ = 0.55;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), outk = (k) => 1 - (1 - clamp(k)) ** 3;
  const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const STARC = ['#fff6c8', '#ffd76a', '#ff9ad5', '#b99bff'];
  let g = null; // 지금 그리고 있는 그림판

  // k는 효과의 진행(0~1), 모든 좌표는 닿은 곳이 (0,0)
  const poly = (p, c, w = 1.8, ink = INK) => { g.beginPath(); p.forEach((q) => g.lineTo(q[0], q[1])); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (w) { g.lineWidth = w; g.lineJoin = 'round'; g.strokeStyle = ink; g.stroke(); } };
  const at = (x, y, a, z, fn) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(z, z); fn(); g.restore(); };
  function parts(k, R, n, hi, fn, sd = 0, near = 0.35) { // 흩어지며 떠올랐다 떨어지는 조각들
    n = Math.max(1, Math.round(n)); 
    for (let i = 0; i < n; i++) {
      const q = (k - 0.05 * rnd(i + sd + 5)) / (0.68 + 0.27 * rnd(i + sd + 6)); if (q <= 0 || q >= 1) continue;
      const a = (i + 0.8 * rnd(i + sd)) / n * TAU, d = R * (near + (1 - near) * rnd(i + sd + 40)), v = hi * (0.45 + 0.55 * rnd(i + sd + 80)), r = 0.15 + 0.85 * outk(q);
      const vx = Math.cos(a) * d * (1 - q) ** 2 * 2.5, vy = Math.sin(a) * d * SQ * (1 - q) ** 2 * 2.5 - v * 4 * (1 - 2 * q);
      fn(Math.cos(a) * d * r, Math.sin(a) * d * SQ * r - v * 4 * q * (1 - q), Math.atan2(vy, vx), q > 0.72 ? (1 - q) / 0.28 : Math.min(1, 0.4 + q * 6), i, q);
    }
  }
  function crackPath(a, L, w, sd) { // 끝으로 갈수록 가늘어지는 금
    const n = 5, A = [], B = [], c = Math.cos(a), s = Math.sin(a); for (let i = 0; i <= n; i++) { const u = i / n, o = i && i < n ? (i % 2 ? 1 : -1) * L * (0.05 + 0.07 * rnd(sd + i)) : 0, W = w * (1 - u) + 0.3, px = c * L * u - s * o, py = s * L * u + c * o; A.push([px - s * W, py + c * W]); B.unshift([px + s * W, py - c * W]); } return A.concat(B);
  }
  function cracks(R, n, w, k, fills, sd = 0) { // 바닥에 누운 금. fills: 바깥 색부터 안쪽 색까지
    const L = outk(k * 4), a = Math.min(1, (1 - k) * 2.4); g.save(); g.scale(1, SQ); g.globalAlpha = a;
    for (const [c, m] of fills) for (let i = 0; i < n; i++) { const an = (i + 0.55 * rnd(i + sd)) / n * TAU, l = R * (0.62 + 0.38 * rnd(i + sd + 20)) * L; poly(crackPath(an, l, w * m, i * 7 + sd), c, 0); const c2 = Math.cos(an) * l * 0.45, s2 = Math.sin(an) * l * 0.45; g.save(); g.translate(c2, s2); poly(crackPath(an + (i % 2 ? 0.75 : -0.7), l * 0.38, w * m * 0.55, i * 5 + sd + 3), c, 0); g.restore(); }
    g.restore();
  }
  function stain(R, k, c, a = 0.5, sd = 0, wob = 0.1) { const r = R * outk(k * 3.5); g.globalAlpha = a * Math.min(1, (1 - k) * 2.2); g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 40; i++) { const q = i / 40 * TAU, z = r * (1 + wob * (Math.sin(q * 5 + sd) * 0.6 + Math.sin(q * 3 + sd * 2) * 0.5)); g.lineTo(Math.cos(q) * z, Math.sin(q) * z * SQ); } g.closePath(); g.fill(); g.globalAlpha = 1; }
  function wave(R, k, c, w, d = 0) { const q = clamp(k * 1.7 - d); if (q <= 0 || q >= 1) return; const r = R * (0.3 + 0.7 * outk(q)), t = w * (1 - q); g.globalAlpha = Math.min(1, (1 - q) * 2); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r, r * SQ, 0, 0, TAU); g.ellipse(0, -t * 0.25, Math.max(1, r - t), Math.max(1, (r - t) * SQ), 0, 0, TAU, true); g.fill('evenodd'); g.globalAlpha = 1; }
  function flash(R, k, c, sd = 0) { if (k > 0.2) return; const q = k / 0.2, r = R * 0.62 * (0.45 + 0.55 * outk(q * 1.6)), z = 1 - q * q; for (const [m, f] of [[1, c], [0.68, '#ffffff']]) { const p = []; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, l = r * m * (i % 2 ? 0.42 * z : (0.75 + 0.4 * rnd(i + sd))) ; p.push([Math.cos(a) * l, Math.sin(a) * l * 0.62 - 4]); } g.globalAlpha = Math.min(1, z * 1.6); poly(p, f, 0); } g.globalAlpha = 1; }
  function cloud(x, y, r, c, hi, a = 1) { // 뭉게뭉게 만화 구름
    if (r < 0.8) return; const C = [[-0.62, 0.12, 0.56], [0.6, 0.14, 0.54], [0, -0.28, 0.72], [0.05, 0.22, 0.62]]; g.save(); g.globalAlpha = a; g.translate(x, y); g.fillStyle = INK; g.beginPath(); C.forEach(([a1, b1, z]) => { g.moveTo(a1 * r + z * r + 1.8, b1 * r); g.arc(a1 * r, b1 * r, z * r + 1.8, 0, TAU); }); g.fill(); g.fillStyle = c; g.beginPath(); C.forEach(([a1, b1, z]) => { g.moveTo(a1 * r + z * r, b1 * r); g.arc(a1 * r, b1 * r, z * r, 0, TAU); }); g.fill(); g.fillStyle = hi; g.beginPath(); g.arc(-0.1 * r, -0.42 * r, 0.42 * r, 0, TAU); g.arc(-0.66 * r, -0.02 * r, 0.26 * r, 0, TAU); g.fill(); g.restore();
  }
  const ringClouds = (R, k, n, r, c, hi, sd = 0) => { n = Math.max(3, Math.round(n)); const L = [...Array(n)].map((_, i) => (i + 0.5 * rnd(i + sd)) / n * TAU).sort((p, q) => Math.sin(p) - Math.sin(q)); L.forEach((a, i) => { const q = clamp(k * (1.05 + 0.25 * rnd(i + sd + 9))); if (q <= 0 || q >= 1) return; const d = R * (0.3 + 0.62 * outk(q)); cloud(Math.cos(a) * d, Math.sin(a) * d * SQ - 12 * q, r * (0.7 + 0.5 * rnd(i + sd + 3)) * (q < 0.25 ? 0.4 + 2.4 * q : 1.333 * (1 - q)), c, hi); }); };
  const drop = (r, c, hi) => { g.beginPath(); g.arc(0, 0, r, 0.9, TAU - 0.9); g.quadraticCurveTo(-r * 0.2 + r * 1.2, -r * 0.5, r * 2.1, 0); g.quadraticCurveTo(r, r * 0.5, Math.cos(0.9) * r, Math.sin(0.9) * r); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 1.8; g.strokeStyle = INK; g.stroke(); g.fillStyle = hi; g.beginPath(); g.ellipse(-r * 0.25, -r * 0.35, r * 0.34, r * 0.22, -0.5, 0, TAU); g.fill(); };
  const rock = (r, c, hi, sd) => { const p = [...Array(6)].map((_, i) => { const a = i / 6 * TAU + 0.3, l = r * (0.78 + 0.4 * rnd(i + sd)); return [Math.cos(a) * l, Math.sin(a) * l]; }); poly(p, c, 2); poly([p[3], p[4], p[5], [0, -r * 0.05]], hi, 0); };
  const shard = (l, w) => { poly([[l, 0], [l * 0.15, -w], [-l * 0.8, -w * 0.3], [-l * 0.55, w * 0.8], [l * 0.2, w]], '#8fdcfa', 1.8, '#1b5a86'); poly([[l, 0], [l * 0.15, -w], [-l * 0.8, -w * 0.3], [0, 0]], '#eefcff', 0); };
  const star4 = (r, c) => { const p = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, R = i % 2 ? r * 0.36 : r; p.push([Math.cos(a) * R, Math.sin(a) * R]); } poly(p, c, 0); };
  const star5 = (r, c) => { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, R = i % 2 ? r * 0.5 : r; p.push([Math.cos(a) * R, Math.sin(a) * R]); } poly(p, c, 1.7, '#5b3a86'); };
  function zap(a, L, w, sd, al) { const n = 6; for (const [c, m] of [['rgba(150,96,240,.75)', w + 6], ['#ffd23d', w + 2.4], ['#fffbe0', w]]) { g.beginPath(); g.moveTo(0, 0); for (let i = 1; i <= n; i++) { const u = i / n, o = i < n ? (i % 2 ? 1 : -1) * L * (0.05 + 0.08 * rnd(sd + i * 3)) : 0; g.lineTo((Math.cos(a) * u) * L - Math.sin(a) * o, ((Math.sin(a) * u) * L + Math.cos(a) * o) * SQ); } g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = m; g.lineJoin = 'miter'; g.lineCap = 'round'; g.stroke(); } g.lineCap = 'butt'; g.globalAlpha = 1; }

  const HIT = {
    slime(R, k, n, z) { // 물 왕관
      stain(R * 0.92, k, '#1d8fd6', 0.75, 1, 0.16); stain(R * 0.74, k, '#7fd9ff', 0.6, 1, 0.16);
      const u = clamp(k / 0.5), H = Math.sin(u * Math.PI) * 36 * z, r = R * (0.26 + 0.34 * outk(u)); if (u < 1) for (const rear of [true, false]) { // 뒤쪽 물벽을 먼저, 앞쪽은 낮게
        const m = 5, P = (a, h, f = 1) => [Math.cos(a) * r * f, Math.sin(a) * r * SQ * f - h], A0 = rear ? Math.PI : 0, h0 = H * (rear ? 0.55 : 0.34), h1 = H * (rear ? 1.25 : 0.8), top = []; for (let i = 0; i <= m * 12; i++) { const v = i / (m * 12), c = 0.5 - 0.5 * Math.cos(v * m * TAU), q = c ** 2.2 * (0.75 + 0.45 * rnd(Math.floor(v * m * 0.999) + (rear ? 9 : 0))); top.push(P(A0 + v * Math.PI, h0 + (h1 - h0) * q, 1.06 + 0.2 * q)); }
        g.beginPath(); top.forEach((q) => g.lineTo(...q)); for (let i = 12; i >= 0; i--) g.lineTo(...P(A0 + i / 12 * Math.PI, 0)); g.closePath(); g.fillStyle = rear ? '#2aa3e6' : '#74d5ff'; g.fill(); g.beginPath(); top.forEach((q) => g.lineTo(...q)); g.lineWidth = 2; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke();
        for (let i = 0; i < m; i++) { const [X, Y] = top[i * 12 + 6], e = (3 + 2.4 * rnd(i + 3)) * z * Math.min(1, u * 4); g.beginPath(); g.arc(X, Y - 3 * z - 9 * z * u, e, 0, TAU); g.fillStyle = '#c9f1ff'; g.fill(); g.lineWidth = 1.8; g.stroke(); }
      }
      parts(k, R, n * 0.8, 40 * z, (x, y, a, s, i) => at(x, y, a + Math.PI, s, () => { g.scale(-1, 1); at(0, 0, Math.PI, 1, () => drop((4 + 5 * rnd(i + 9)) * z, i % 3 ? '#5cc8fb' : '#c9f1ff', '#ffffff')); }));
    },
    storm(R, k, n, z) { // 바닥을 타고 번지는 전기
      stain(R * 0.62, k, '#1a1030', 0.62, 2, 0.2); flash(R, k, '#ffe06a'); const fl = Math.floor(k * 13), L = R * outk(k * 5); if (k < 0.72) { const m = Math.max(3, Math.round(7)); for (let i = 0; i < m; i++) if (rnd(i * 3 + fl * 7) > 0.22) { const a = (i + 0.6 * rnd(i)) / m * TAU, l = L * (0.7 + 0.35 * rnd(i + 4)), al = Math.min(1, (0.72 - k) * 4); zap(a, l, 2.4 * z, i * 11 + fl * 3, al); g.save(); g.translate(Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5 * SQ); zap(a + (i % 2 ? 0.8 : -0.8), l * 0.36, 1.4 * z, i * 5 + fl, al); g.restore(); } }
      parts(k, R * 0.9, n * 0.55, 34 * z, (x, y, a, s, i) => at(x, y, a * 0.6, s, () => star4((6 + 5 * rnd(i + 2)) * z, i % 3 ? '#ffe45c' : '#d9c2ff')), 3);
    },
    turtle(R, k, n, z) { // 갈라진 바닥에서 튀는 용암
      stain(R * 0.6, k, '#2a0f08', 0.6, 3, 0.16); cracks(R, 8, 5.5 * z, k, [['#3a120a', 1.7], ['#ff6a1c', 1], ['#ffe07a', 0.42]], 2); flash(R, k, '#ffa83a');
      parts(k, R, n * 0.42, 50 * z, (x, y, a, s, i, q) => at(x, y, q * 9 + i, s, () => rock((6 + 5 * rnd(i + 2)) * z, '#5a3a34', '#8d6052', i)), 7);
      parts(k, R * 0.95, n * 0.7, 56 * z, (x, y, a, s, i, q) => at(x, y, a + Math.PI, s, () => { const r = (3.5 + 4.5 * rnd(i + 9)) * z; g.beginPath(); g.arc(0, 0, r, 0.8, TAU - 0.8); g.lineTo(r * 2.5, 0); g.closePath(); g.fillStyle = q < 0.55 ? '#ff8a1f' : '#e2461a'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#6b1a08'; g.stroke(); g.fillStyle = q < 0.55 ? '#fff0a0' : '#ffb347'; g.beginPath(); g.arc(-r * 0.1, 0, r * 0.5, 0, TAU); g.fill(); }), 21);
    },
    yeti(R, k, n, z) { // 서리 무늬와 얼음 조각
      { g.save(); g.scale(1, SQ); g.globalAlpha = 0.9 * Math.min(1, (1 - k) * 2.2); const l = R * 0.95 * outk(k * 4); for (const [c, w] of [['rgba(60,160,220,.65)', 7 * z], ['#f2fdff', 2.8 * z]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.26, C = Math.cos(a), Q = Math.sin(a); g.moveTo(0, 0); g.lineTo(C * l, Q * l); for (const u of [0.45, 0.7]) for (const e of [0.75, -0.75]) { g.moveTo(C * l * u, Q * l * u); g.lineTo(C * l * u + Math.cos(a + e) * l * 0.24, Q * l * u + Math.sin(a + e) * l * 0.24); } } g.stroke(); } g.restore(); }
      flash(R, k, '#9be8ff'); ringClouds(R * 0.95, k, 8, 13 * z, '#cfeefc', '#ffffff', 4);
      parts(k, R, n * 0.75, 48 * z, (x, y, a, s, i, q) => at(x, y, a + q * 2 * (i % 2 ? 1 : -1), s, () => shard((9 + 8 * rnd(i + 9)) * z, (3.4 + 2 * rnd(i + 3)) * z)), 11);
    },
    dragon(R, k, n, z) { // 별가루
      wave(R, k, 'rgba(255,214,118,.9)', 13 * z); wave(R * 0.8, k, 'rgba(214,139,255,.9)', 10 * z, 0.18);
      { g.save(); g.scale(1, SQ); g.globalAlpha = 0.8 * Math.min(1, (1 - k) * 2); g.rotate(k * 0.7); const r = R * 0.6 * outk(k * 4); g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, l = i % 2 ? r * 0.42 : i % 4 ? r * 0.72 : r; g.lineTo(Math.cos(a) * l, Math.sin(a) * l); } g.closePath(); g.lineJoin = 'round'; g.fillStyle = 'rgba(255,190,235,.5)'; g.fill(); g.strokeStyle = '#fff3c4'; g.lineWidth = 3 * z; g.stroke(); g.restore(); }
      flash(R, k, '#ffb3e6'); parts(k, R, n * 0.55, 62 * z, (x, y, a, s, i, q) => at(x, y, q * 5 * (i % 2 ? 1 : -1), s, () => star5((7 + 6 * rnd(i + 9)) * z, STARC[i % 4])), 15);
      parts(k, R * 1.1, n * 0.9, 74 * z, (x, y, a, s, i, q) => { g.globalAlpha = 0.6 + 0.4 * Math.sin(q * 30 + i); at(x, y, 0, s, () => star4((3.5 + 4 * rnd(i + 5)) * z, i % 2 ? '#ffffff' : '#ffe9a8')); g.globalAlpha = 1; }, 33);
    },
    giant(R, k, n, z) { // 갈라진 바닥과 돌조각
      stain(R * 0.6, k, '#141a30', 0.5, 5, 0.18); cracks(R, 9, 5.5 * z, k, [['#141a30', 1.5], ['#ffcf3d', 0.62], ['#fff7cf', 0.25]], 5); flash(R, k, '#bfe6ff'); ringClouds(R, k, 9, 15 * z, '#b9bfd8', '#e9ecf8', 6);
      parts(k, R, n * 0.75, 58 * z, (x, y, a, s, i, q) => at(x, y, q * 8 * (i % 2 ? 1 : -1) + i, s, () => rock((6 + 7 * rnd(i + 2)) * z, i % 4 ? '#7a83ad' : '#d9a93a', i % 4 ? '#b9c1e2' : '#ffe07a', i * 3)), 19);
    }
  };

  let last = null; // 지금 보스의 그림판만 둔다 (크롬북 메모리를 아낀다)
  function sheetOf(bossId) {
    const key = ID[bossId];
    if (!key || typeof document === 'undefined') return null;
    if (last && last.key === key) return last;
    const c = document.createElement('canvas'), cw = Math.ceil(BOX.w * ZOOM), ch = Math.ceil(BOX.h * ZOOM);
    c.width = cw * COLS; c.height = ch * Math.ceil(FRAMES / COLS);
    g = c.getContext('2d');
    for (let i = 0; i < FRAMES; i++) {
      g.save();
      g.beginPath(); g.rect((i % COLS) * cw, Math.floor(i / COLS) * ch, cw, ch); g.clip();
      g.translate((i % COLS) * cw, Math.floor(i / COLS) * ch); g.scale(ZOOM, ZOOM); g.translate(BOX.l, BOX.t);
      HIT[key](R0, (i + 0.5) / FRAMES, 18, 1);
      g.restore();
    }
    g = null;
    return (last = { key, c, cw, ch });
  }

  // radius는 실제 공격 범위, t는 닿은 뒤 지난 시간(초). 자리에 따라 좌우를 뒤집어 똑같아 보이지 않게 한다
  function draw(ctx, bossId, x, y, radius, t) {
    const s = sheetOf(bossId), i = Math.floor(t / SEC * FRAMES);
    if (!s || i < 0 || i >= FRAMES) return;
    const z = Math.max(0.6, radius / R0);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.round(x + y) % 2 ? -z : z, z);
    ctx.drawImage(s.c, (i % COLS) * s.cw, Math.floor(i / COLS) * s.ch, s.cw, s.ch, -BOX.l, -BOX.t, s.cw / ZOOM, s.ch / ZOOM);
    ctx.restore();
  }

  return { SEC, LANDING, prepare: sheetOf, draw, leavesSoot: (bossId) => !!SOOT[ID[bossId]] };
})();
