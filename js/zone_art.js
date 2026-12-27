// 별빛 아레나 — 바닥에 깔리는 장판 그림 (보스 위험 장판 다섯 가지, 포포 물감, 블룸 꽃밭). 혼자 하기와 함께하기 공용
// 모양은 한 번만 그려 두고(캐시) 늘려 쓴다. 움직이는 부분만 매 프레임 더한다
window.Starlight = window.Starlight || {};

window.Starlight.ZoneArt = (() => {
  const TAU = Math.PI * 2;
  const R = 150; // 그려 둘 때의 실제 범위 반지름
  const HALF = 190; // 그려 둔 그림의 절반 크기
  const rnd = (a, s) => { const x = Math.sin(a * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const PAINTS = [ // [테두리, 바탕, 밝은 곳, 어두운 곳, 방울]
    ['#3b1a86', '#7c3aed', '#a78bfa', '#5b21b6', '#fbbf24'], ['#881337', '#f43f5e', '#fda4af', '#be123c', '#38bdf8'],
    ['#7c2d12', '#f59e0b', '#fde68a', '#d97706', '#a855f7'], ['#064e3b', '#10b981', '#6ee7b7', '#047857', '#fb7185'],
    ['#1e3a8a', '#3b82f6', '#93c5fd', '#1d4ed8', '#fbbf24'], ['#581c87', '#a855f7', '#d8b4fe', '#7e22ce', '#fbbf24']
  ];

  // 점들을 지나는 매끈한 닫힌 곡선
  function smooth(g, pts) {
    const n = pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = mid(pts[n - 1], pts[0]);
    g.beginPath();
    g.moveTo(s[0], s[1]);
    for (let i = 0; i < n; i++) { const m = mid(pts[i], pts[(i + 1) % n]); g.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
    g.closePath();
  }
  const ring = (n, f) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; const r = f(i, a); return [Math.cos(a) * r, Math.sin(a) * r]; });
  const disc = (g, x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); };
  const radial = (g, x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [t, c] of stops) q.addColorStop(t, c); return q; };

  function flower(g, x, y, s, color, heart) {
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU - 1.57; disc(g, x + Math.cos(a) * s * 0.62, y + Math.sin(a) * s * 0.62 + 1.5, s * 0.56, 'rgba(6, 60, 34, 0.55)'); }
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU - 1.57; disc(g, x + Math.cos(a) * s * 0.62, y + Math.sin(a) * s * 0.62, s * 0.5, color); }
    disc(g, x, y, s * 0.36, heart);
  }

  const DRAW = {
    slime(g) {
      const edge = (k) => ring(14, (i) => R * k * (0.93 + rnd(i, 3) * 0.12));
      smooth(g, edge(1)); g.fillStyle = '#5b0a33'; g.fill();
      smooth(g, edge(0.955)); g.fillStyle = '#c21e63'; g.fill();
      g.save(); g.clip();
      g.fillStyle = radial(g, -30, -40, R * 1.3, [[0, 'rgba(244, 90, 150, 0.95)'], [0.55, 'rgba(206, 34, 106, 0.6)'], [1, 'rgba(131, 16, 68, 0.9)']]);
      g.fillRect(-HALF, -HALF, HALF * 2, HALF * 2);
      for (const [x, y, w, h, t] of [[50, 36, 40, 20, 0.4], [-56, 48, 30, 16, -0.4], [28, -60, 28, 13, 0.1]]) { g.beginPath(); g.ellipse(x, y, w, h, t, 0, TAU); g.fillStyle = 'rgba(126, 15, 65, 0.42)'; g.fill(); }
      g.restore();
      g.lineCap = 'round'; g.strokeStyle = 'rgba(255, 214, 231, 0.9)'; g.lineWidth = 9; // 왼쪽 위 광택
      g.beginPath(); g.arc(0, 0, R * 0.78, 3.45, 4.35); g.stroke();
      g.beginPath(); g.arc(0, 0, R * 0.78, 4.55, 4.66); g.stroke();
    },
    storm(g) {
      const edge = (k) => ring(18, (i) => R * k * (i % 2 ? 0.93 : 1.03));
      smooth(g, edge(1)); g.fillStyle = '#17123f'; g.fill();
      smooth(g, edge(0.95)); g.fillStyle = radial(g, 0, 0, R, [[0, '#6d5bd0'], [0.45, '#41339a'], [1, '#251c63']]); g.fill();
      for (let i = 0; i < 9; i++) { // 뭉게뭉게한 먹구름 결
        const a = i / 9 * TAU + 0.2; const r = R * (0.5 + rnd(i, 5) * 0.2);
        disc(g, Math.cos(a) * r, Math.sin(a) * r, R * (0.17 + rnd(i, 6) * 0.09), 'rgba(129, 113, 222, 0.28)');
      }
    },
    lava(g) {
      const edge = (k) => ring(15, (i) => R * k * (0.94 + rnd(i, 8) * 0.1));
      smooth(g, edge(1)); g.fillStyle = '#641608'; g.fill();
      smooth(g, edge(0.95)); g.fillStyle = radial(g, 0, 0, R, [[0, '#ffe27a'], [0.5, '#ffa62e'], [1, '#ec5a10']]); g.fill();
      // 용암 위에 떠 있는 굳은 바위 조각
      const seeds = [[6, -4]];
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3 + (rnd(i, 9) - 0.5) * 0.4; const q = 66 + (rnd(i, 10) - 0.5) * 16; seeds.push([Math.cos(a) * q, Math.sin(a) * q]); }
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + (rnd(i, 12) - 0.5) * 0.25; const q = 120 + (rnd(i, 13) - 0.5) * 14; seeds.push([Math.cos(a) * q, Math.sin(a) * q]); }
      g.lineJoin = 'round';
      seeds.forEach(([x, y], n) => { // 이웃과 만나는 선까지 채워 금이 간 바위처럼 맞물린다
        const pts = [];
        for (let i = 0; i < 40; i++) {
          const a = i / 40 * TAU, c = Math.cos(a), q = Math.sin(a);
          let far = 60;
          seeds.forEach(([u, v], m) => { if (m === n) return; const dx = u - x, dy = v - y; const f = dx * c + dy * q; if (f > 1) far = Math.min(far, (dx * dx + dy * dy) / 2 / f); });
          const b = x * c + y * q; // 장판 밖으로 나가지 않게
          far = Math.min(far, -b + Math.sqrt(Math.max(0, b * b - x * x - y * y + (R * 0.92) ** 2)));
          far = Math.max(3, far - 9);
          pts.push([x + c * far, y + q * far]);
        }
        const plate = (dy, k) => { g.beginPath(); pts.forEach(([u, v], i) => { const px = x + (u - x) * k, py = y + (v - y) * k + dy; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); };
        plate(0, 1); g.fillStyle = g.strokeStyle = '#3d150c'; g.lineWidth = 5; g.fill(); g.stroke();
        plate(-2, 0.84); g.fillStyle = g.strokeStyle = n % 3 ? '#6d3324' : '#7d3d2b'; g.lineWidth = 4; g.fill(); g.stroke();
      });
    },
    frost(g) {
      const n = 13;
      const tips = Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * TAU; const r = R * (i % 2 ? 0.8 + rnd(i, 4) * 0.06 : 0.98 + rnd(i, 2) * 0.1); return [Math.cos(a) * r, Math.sin(a) * r]; });
      const path = (k) => { g.beginPath(); tips.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k))); g.closePath(); };
      g.lineJoin = 'round';
      path(1); g.fillStyle = '#1f6ea8'; g.fill(); g.strokeStyle = '#1f6ea8'; g.lineWidth = 7; g.stroke();
      path(0.97); g.fillStyle = '#8fd3f5'; g.fill();
      for (let i = 0; i < n * 2; i++) { // 빛을 다르게 받는 얼음 면
        const a = tips[i], b = tips[(i + 1) % (n * 2)];
        const c = [Math.cos((i + 0.5) / (n * 2) * TAU) * R * 0.3 * (i % 3 ? 1 : 0.5), Math.sin((i + 0.5) / (n * 2) * TAU) * R * 0.3 * (i % 3 ? 1 : 0.5)];
        g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(a[0] * 0.96, a[1] * 0.96); g.lineTo(b[0] * 0.96, b[1] * 0.96); g.closePath();
        g.fillStyle = ['rgba(255, 255, 255, 0.55)', 'rgba(96, 184, 232, 0.55)', 'rgba(214, 241, 253, 0.6)', 'rgba(62, 150, 208, 0.4)'][Math.floor(rnd(i, 11) * 4)]; g.fill();
      }
      disc(g, -8, -10, R * 0.34, 'rgba(236, 250, 255, 0.55)');
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)'; g.lineWidth = 3; path(0.95); g.stroke();
    },
    dragon(g) { // 가운데가 밝은 별 소용돌이. 보스의 블랙홀 공격과 헷갈리지 않게 한다
      disc(g, 0, 0, R, '#1c0f4a');
      disc(g, 0, 0, R - 7, radial(g, 0, 0, R, [[0, '#f5d0fe'], [0.16, '#c084fc'], [0.48, '#5b2bb0'], [1, '#2a1568']]));
      g.lineCap = 'round';
      for (const [w, c, o] of [[30, 'rgba(168, 85, 247, 0.38)', 0], [17, 'rgba(232, 121, 249, 0.6)', 0.08], [7, 'rgba(255, 226, 140, 0.9)', 0.14]]) {
        g.strokeStyle = c;
        for (let arm = 0; arm < 3; arm++) {
          for (let k = 0; k < 26; k++) {
            const at = (q) => { const a = arm * TAU / 3 + o + q * 3.1; const r = R * (0.14 + q * 0.74); return [Math.cos(a) * r, Math.sin(a) * r]; };
            const q = k / 26;
            g.lineWidth = w * Math.sin((0.12 + q * 0.88) * Math.PI);
            const p = at(q), e = at((k + 1) / 26);
            g.globalAlpha = 1;
            g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(e[0], e[1]);
            if (w > 20) g.lineCap = 'butt'; else g.lineCap = 'round';
            g.stroke();
          }
        }
      }
      for (let i = 0; i < 26; i++) { const a = rnd(i, 1) * TAU, r = R * (0.25 + rnd(i, 2) * 0.65); disc(g, Math.cos(a) * r, Math.sin(a) * r, 1.4 + rnd(i, 3) * 2.2, 'rgba(255, 255, 255, 0.85)'); }
      disc(g, 0, 0, R * 0.13, '#ffffff');
    },
    paint(g, v) {
      const [line, base, light, dark, dot] = PAINTS[v] || PAINTS[0];
      const splat = (grow) => { // 둥근 몸통에 굵기가 다른 물감 줄기가 튀어 나간 모양
        g.beginPath();
        g.arc(0, 0, R * 0.74 + grow, 0, TAU);
        for (let i = 0; i < 13; i++) {
          const a = i / 13 * TAU + rnd(i, 21) * 0.24;
          const far = R * (0.78 + rnd(i, 22) * 0.2), s = R * (0.07 + rnd(i, 23) * 0.1);
          const c = Math.cos(a), q = Math.sin(a), w = s * 1.5;
          g.moveTo(c * R * 0.6 + q * w, q * R * 0.6 - c * w);
          g.lineTo(c * far + q * (s * 0.8 + grow), q * far - c * (s * 0.8 + grow));
          g.lineTo(c * far - q * (s * 0.8 + grow), q * far + c * (s * 0.8 + grow));
          g.lineTo(c * R * 0.6 - q * w, q * R * 0.6 + c * w);
          g.closePath();
          g.moveTo(c * far + s + grow, q * far); g.arc(c * far, q * far, s + grow, 0, TAU);
        }
        g.fill('nonzero');
      };
      g.fillStyle = line; splat(6);
      g.fillStyle = base; splat(0);
      g.fillStyle = radial(g, -26, -34, R, [[0, light], [0.5, base], [1, base]]); g.globalAlpha = 0.55; g.beginPath(); g.arc(0, 0, R * 0.73, 0, TAU); g.fill(); g.globalAlpha = 1;
      g.fillStyle = dark; g.globalAlpha = 0.4;
      for (const [x, y, w, h, t] of [[34, 56, 50, 20, -0.4], [-60, 34, 24, 13, 0.7]]) { g.beginPath(); g.ellipse(x, y, w, h, t, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
      for (const [x, y, r] of [[40, -34, 9], [62, 6, 6], [-22, 56, 8], [-66, -6, 6], [6, 80, 5]]) disc(g, x, y, r, dot);
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)'; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, R * 0.58, 3.5, 4.3); g.stroke();
      g.beginPath(); g.arc(0, 0, R * 0.58, 4.5, 4.58); g.stroke();
    },
    garden(g) {
      const leafy = (k, c, off) => { g.beginPath(); for (let i = 0; i < 20; i++) { const a = (i + off) / 20 * TAU; const x = Math.cos(a) * R * 0.88 * k, y = Math.sin(a) * R * 0.88 * k; g.moveTo(x + R * 0.15, y); g.arc(x, y, R * 0.15, 0, TAU); } g.moveTo(R * 0.9 * k, 0); g.arc(0, 0, R * 0.9 * k, 0, TAU); g.fillStyle = c; g.fill('nonzero'); };
      leafy(1, '#0f5a36', 0); leafy(0.965, '#2f9e58', 0);
      disc(g, 0, 0, R * 0.92, radial(g, -20, -30, R, [[0, '#6fd487'], [0.6, '#41b368'], [1, 'rgba(47, 158, 88, 0)']]));
      g.strokeStyle = 'rgba(17, 103, 58, 0.55)'; g.lineWidth = 3; g.lineCap = 'round'; // 풀잎
      for (let i = 0; i < 42; i++) { const a = rnd(i, 31) * TAU, r = R * 0.88 * Math.sqrt(rnd(i, 32)); const x = Math.cos(a) * r, y = Math.sin(a) * r; g.beginPath(); g.moveTo(x - 5, y - 6); g.quadraticCurveTo(x - 2, y - 1, x, y + 3); g.quadraticCurveTo(x + 2, y - 1, x + 6, y - 5); g.stroke(); }
    },
    flowers(g) {
      const tone = [['#ff8fb8', '#fff3b0'], ['#ffffff', '#ffc83d'], ['#ffd15c', '#e8590c'], ['#c9a2ff', '#fff3b0'], ['#ff6f91', '#ffe58a']];
      const spots = [];
      for (let i = 0; i < 400 && spots.length < 34; i++) {
        const a = rnd(i, 41) * TAU, r = R * 0.92 * Math.sqrt(rnd(i, 42)); const p = [Math.cos(a) * r, Math.sin(a) * r];
        if (spots.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 34)) spots.push(p);
      }
      spots.sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => flower(g, x, y, 13 + rnd(i, 43) * 5, ...tone[i % 5]));
    }
  };

  const cache = {};
  function sheet(art, variant) {
    const key = art + variant;
    if (!cache[key]) {
      const c = cache[key] = document.createElement('canvas');
      c.width = c.height = HALF * 2;
      const g = c.getContext('2d');
      g.translate(HALF, HALF);
      DRAW[art](g, variant);
    }
    return cache[key];
  }

  const pop = (t) => { const u = Math.max(0, Math.min(1, t)) - 1; return 1 + 2.2 * u * u * u + 1.2 * u * u; }; // 살짝 넘쳤다가 제자리로

  const sparkle = (ctx, x, y, s) => {
    ctx.beginPath(); ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
  };

  // 움직이는 부분. 단위는 그려 둘 때와 같다 (반지름 R)
  const LIVE = {
    slime(ctx, time, s) {
      for (let i = 0; i < 6; i++) {
        const life = time * 0.55 + rnd(i, 51); const p = life % 1; const n = Math.floor(life) * 7 + i;
        const a = rnd(n, 52) * TAU, r = R * 0.68 * Math.sqrt(rnd(n, 53)); const q = p < 0.8 ? 4 + p * 17 : 17.6 + (p - 0.8) * 30;
        const x = Math.cos(a) * r, y = Math.sin(a) * r; ctx.globalAlpha = s * (p < 0.8 ? 0.9 : (1 - p) * 4.5);
        if (p < 0.8) disc(ctx, x, y, q, '#ec5a96');
        ctx.strokeStyle = '#ffc2dc'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y, q, 0, TAU); ctx.stroke();
        if (p < 0.8) disc(ctx, x - q * 0.35, y - q * 0.35, q * 0.24, '#ffffff');
      }
    },
    storm(ctx, time, s) {
      const n = Math.floor(time * 7); // 번개 모양은 1초에 일곱 번만 바뀐다
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const [w, c] of [[11, 'rgba(253, 224, 71, 0.35)'], [4.5, '#fff3a6']]) {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.globalAlpha = s; ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = i / 4 * TAU + rnd(n, i + 60) * 1.2; ctx.moveTo(0, 0);
          for (let k = 1; k <= 4; k++) { const b = a + (rnd(n * 5 + k, i + 70) - 0.5) * 0.6; ctx.lineTo(Math.cos(b) * R * 0.21 * k, Math.sin(b) * R * 0.21 * k); }
        }
        ctx.stroke();
      }
      ctx.globalAlpha = s; disc(ctx, 0, 0, 10, '#fffbe0');
    },
    lava(ctx, time, s) {
      ctx.globalAlpha = s * (0.22 + 0.16 * Math.sin(time * 4));
      disc(ctx, 0, 0, R * 0.94, radial(ctx, 0, 0, R * 0.94, [[0, 'rgba(255, 220, 110, 0.9)'], [1, 'rgba(255, 120, 20, 0.35)']]));
      for (let i = 0; i < 6; i++) { const p = (time * 0.7 + rnd(i, 81)) % 1; const a = rnd(i, 82) * TAU, r = R * 0.75 * Math.sqrt(rnd(i, 83)); ctx.globalAlpha = s * (1 - p); disc(ctx, Math.cos(a) * r + Math.sin(p * 5 + i) * 8, Math.sin(a) * r - p * 60, 7 * (1 - p) + 1.5, '#ffe58a'); }
    },
    frost(ctx, time, s) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) { const p = (time * 0.6 + rnd(i, 91)) % 1; if (p > 0.5) continue; const a = rnd(i, 92) * TAU, r = R * 0.75 * Math.sqrt(rnd(i, 93)); ctx.globalAlpha = s; sparkle(ctx, Math.cos(a) * r, Math.sin(a) * r, Math.sin(p * TAU) * 26); }
    }
  };

  // art: 장판 이름, age: 깔린 뒤 지난 시간(초), x·y·r: 자리와 실제 범위의 반지름
  function draw(ctx, art, variant, age, time, x, y, r, alpha) {
    const s = Math.max(0, Math.min(1, alpha));
    const k = r / R;
    ctx.save();
    ctx.globalAlpha *= s;
    const base = ctx.globalAlpha;
    ctx.translate(x, y);
    const grow = 0.25 + 0.75 * pop(age / 0.32);
    ctx.scale(k * grow, k * grow);
    if (art === 'dragon') { ctx.save(); ctx.rotate(-time * 0.9); ctx.drawImage(sheet(art, 0), -HALF, -HALF); ctx.restore(); }
    else ctx.drawImage(sheet(art, variant || 0), -HALF, -HALF);
    if (art === 'garden' && age > 0.22) { const f = pop((age - 0.22) / 0.35); ctx.scale(f, f); ctx.rotate(Math.sin(time * 1.6) * 0.012); ctx.drawImage(sheet('flowers', 0), -HALF, -HALF); }
    if (LIVE[art] && age > 0.25) LIVE[art](ctx, time + x * 0.013, base);
    ctx.restore();
  }

  return { draw };
})();
