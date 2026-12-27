// 별빛 아레나 — 보스전 단계별 지형 그림. 모양은 js/terrain.js의 판정과 똑같다 (혼자 하기와 함께하기 공용)
// 배경과 어울리도록 점을 찍지 않고 매끈한 선과 색으로 그린다
window.Starlight = window.Starlight || {};

window.Starlight.TerrainArt = (() => {
  const TAU = Math.PI * 2;
  const GATE = [ // 짝이 되는 문은 같은 색: [짙은 색, 가운데 색, 밝은 색, 빛 'r, g, b']
    ['#0e5a78', '#22c3e6', '#c9f7ff', '34, 211, 238'],
    ['#8a1650', '#f062a8', '#ffe0ef', '244, 114, 182']
  ];

  const rnd = (a, b, s) => { const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };
  // 부드러운 얼룩 (0~1)
  function noise(x, y, s) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = x - ix, v = y - iy;
    const f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v);
    const a = rnd(ix, iy, s), b = rnd(ix + 1, iy, s), c = rnd(ix, iy + 1, s), d = rnd(ix + 1, iy + 1, s);
    return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
  }
  const C = {};
  const col = (h) => C[h] || (C[h] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  // 바닥색 위에 색을 k만큼 덮는다
  const over = (c, h, k) => { const q = col(h); for (let i = 0; i < 3; i++) c[i] += (q[i] - c[i]) * k; };
  const inside = (d, edge) => Math.max(0, Math.min(1, edge - d + 0.5)); // 가장자리 한 점만 흐리게 해서 계단이 안 보인다

  // 여러 원을 이어 붙인 모양(늪, 얼음)은 판정 거리 d로 색을 정한다. 안쪽이 음수
  const PAINT = {
    swamp(c, d, x, y) {
      over(c, '#7d6238', inside(d, -4));
      over(c, '#a5874f', inside(d, -5) * step(0.45, 0.75, noise(x / 22, y / 16, 2)) * 0.6);
      over(c, '#3f3a1e', inside(d, -10));
      over(c, '#56642f', inside(d, -14));
      const n = noise(x / 46, y / 15, 3) * 0.75 + noise(x / 20, y / 9, 4) * 0.25; // 가로로 늘어진 끈적한 물결
      const w = inside(d, -15);
      over(c, '#444f26', w * step(0.4, 0.34, n));
      over(c, '#71803d', w * step(0.56, 0.6, n));
      over(c, '#98a556', w * step(0.7, 0.74, n));
      return '#2f2616';
    },
    ice(c, d, x, y) {
      over(c, '#f1fbff', inside(d, -4));
      over(c, '#5bb2ea', inside(d, -9));
      const w = inside(d, -10);
      over(c, '#83cbf4', w * step(0.35, 0.75, noise(x / 60, y / 40, 6)));
      over(c, '#3f97d8', w * step(-26, -10, d) * 0.55); // 가장자리 안쪽이 조금 깊어 보이게
      const s = (((x + y * 0.9) % 104) + 104) % 104; // 비스듬한 광택
      over(c, '#e6f8ff', w * 0.8 * (step(0, 2, s) * step(13, 11, s) + step(19, 21, s) * step(26, 24, s)));
      return '#1d5f9e';
    }
  };

  const EDGE_COLOR = { swamp: '#2f2616', ice: '#1d5f9e' };

  function raster(ctx, t, b) {
    const x0 = Math.floor(b.box[0]), y0 = Math.floor(b.box[1]);
    const w = Math.ceil(b.box[2]) - x0, h = Math.ceil(b.box[3]) - y0;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const im = g.createImageData(w, h);
    const edge = EDGE_COLOR[t.id] || '#2f2616';
    const paint = PAINT[t.id];
    const baseRgb = col(edge);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const wx = x0 + x + 0.5, wy = y0 + y + 0.5;
        const d = t.dist(b, wx, wy);
        if (d > 1) continue;
        const i = (y * w + x) * 4;
        const px = [baseRgb[0], baseRgb[1], baseRgb[2]];
        paint(px, d, wx, wy);
        im.data[i] = px[0]; im.data[i + 1] = px[1]; im.data[i + 2] = px[2]; im.data[i + 3] = 255 * inside(d, 0);
      }
    }
    g.putImageData(im, 0, 0);
    ctx.drawImage(c, x0, y0);
  }

  const disc = (ctx, x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); };
  const glow = (ctx, x, y, r, stops) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const [at, c] of stops) g.addColorStop(at, c);
    disc(ctx, x, y, r, g);
  };

  // 옅은 민트빛 바람길. 테두리 없이 가장자리가 스르르 사라진다
  function windBase(ctx, b, i, open) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const road = (w, color) => {
      ctx.beginPath();
      b.circles.forEach((c, i) => (i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1])));
      if (!open) ctx.closePath();
      ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
    };
    for (let i = 0; i < 9; i++) road(b.r * 2 - i * 5, 'rgba(178, 246, 220, 0.105)');
    road(b.r * 0.9, 'rgba(236, 255, 247, 0.16)');
    ctx.restore();
  }

  // 가운데에 용암이 고인 갈라진 바위. 가장자리는 울퉁불퉁하지만 실제 범위(r)를 벗어나지 않는다
  function ventBase(ctx, b, i) {
    const { x, y, r } = b;
    const rock = (k, dy, fill) => {
      const n = 17;
      const pts = Array.from({ length: n }, (_, q) => { const a = q / n * TAU; const d = r * k * (0.94 + rnd(q, i, 21) * 0.08); return [x + Math.cos(a) * d, y + dy + Math.sin(a) * d]; });
      ctx.beginPath();
      for (let q = 0; q <= n; q++) {
        const a = pts[q % n], e = pts[(q + 1) % n];
        const mx = (a[0] + e[0]) / 2, my = (a[1] + e[1]) / 2;
        if (q) ctx.quadraticCurveTo(a[0], a[1], mx, my); else ctx.moveTo(mx, my);
      }
      ctx.fillStyle = fill; ctx.fill();
    };
    rock(1.02, 0, '#3f2621');
    rock(0.95, -2, '#6b4a42');
    rock(0.72, -1, '#5a3b35');
    rock(0.68, -2, '#7b564c');
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cracks = [];
    for (let k = 0; k < 6; k++) { // 꺾이고 갈라지는 틈
      let a = (k / 6) * TAU + i * 0.9 + (rnd(i, k, 1) - 0.5) * 0.6;
      let px = x + Math.cos(a) * r * 0.3, py = y + Math.sin(a) * r * 0.3;
      const parts = 2 + Math.floor(rnd(i, k, 4) * 3);
      for (let q = 0; q < parts; q++) {
        const go = a + (rnd(i * 9 + q, k, 2) - 0.5) * 1.5;
        const len = r * (0.12 + rnd(i * 9 + q, k, 3) * 0.08);
        const nx = px + Math.cos(go) * len, ny = py + Math.sin(go) * len;
        cracks.push([px, py, nx, ny, 1 - q / (parts + 0.6)]);
        px = nx; py = ny;
      }
    }
    for (const [w, color] of [[9, '#331510'], [4.6, '#e2570f'], [2, '#ffc95c']]) {
      ctx.strokeStyle = color;
      for (const [ax, ay, bx, by, k] of cracks) { ctx.lineWidth = w * (0.35 + k * 0.65); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
    }
    ctx.restore();
    rock(0.45, 0, '#331510');
    rock(0.41, -3, '#8d5442');
    rock(0.35, 0, '#2c0f09');
    rock(0.31, 2, '#e2570f');
    glow(ctx, x, y + 3, r * 0.27, [[0, '#ffe58a'], [0.55, '#ffb03a'], [1, 'rgba(238, 90, 18, 0)']]);
  }

  // 빛나는 문. 검은 구멍으로 보이지 않게 가운데가 가장 밝다
  function portalBase(ctx, b, i) {
    const { x, y, r } = b;
    const g = GATE[i >> 1];
    glow(ctx, x, y, r + 14, [[0, `rgba(${g[3]}, 0.55)`], [0.78, `rgba(${g[3]}, 0.4)`], [1, `rgba(${g[3]}, 0)`]]);
    disc(ctx, x, y, r, '#2b2a63');
    disc(ctx, x, y, r - 3.5, g[2]);
    disc(ctx, x, y, r - 7.5, g[1]);
    disc(ctx, x, y, r - 11, g[0]);
    glow(ctx, x, y, r - 12, [[0, '#ffffff'], [0.22, g[2]], [0.6, g[1]], [1, g[0]]]);
    for (let k = 0; k < 8; k++) { // 테두리에 박힌 작은 별빛
      const a = (k / 8) * TAU;
      disc(ctx, x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6), 2.6, '#ffffff');
    }
  }

  // 금테를 두른 신전 돌판. 가운데에 번개 무늬가 새겨져 있다
  function bolt(ctx, x, y, r) {
    ctx.beginPath();
    [[0.14, -0.6], [-0.34, 0.08], [-0.04, 0.08], [-0.16, 0.6], [0.34, -0.12], [0.04, -0.12], [0.3, -0.6]]
      .forEach(([u, v], i) => (i ? ctx.lineTo(x + u * r, y + v * r) : ctx.moveTo(x + u * r, y + v * r)));
    ctx.closePath();
  }
  function padBase(ctx, b) {
    const { x, y, r } = b;
    disc(ctx, x, y, r, '#3a3355');
    disc(ctx, x, y, r - 4, '#d99f2f');
    disc(ctx, x, y - 1, r - 6, '#ffdf85');
    disc(ctx, x, y, r - 10, '#6b5320');
    glow(ctx, x, y - r * 0.15, r - 12, [[0, '#6b7ba9'], [1, '#48557e']]);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30, 38, 66, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.stroke();
    bolt(ctx, x, y, r * 0.92);
    ctx.strokeStyle = '#4b3a12'; ctx.lineWidth = 7; ctx.stroke();
    ctx.fillStyle = '#fff0a6'; ctx.fill();
    ctx.restore();
  }

  const BASE = { wind: windBase, vent: ventBase, portal: portalBase, pad: padBase };
  // 바닥 그림에 한 번만 그려 둔다 (매 프레임 그리지 않는다)
  function drawBase(ctx, t) {
    if (!t) return;
    t.blobs.forEach((b, i) => (BASE[t.id] ? BASE[t.id](ctx, b, i, t.open) : raster(ctx, t, b)));
  }

  const star = (ctx, x, y, s) => { // 네 갈래 반짝임
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s);
    ctx.fill();
  };

  // 곧은 바람길을 따라 흐르는 바람 줄기. 양 끝에서는 옅어진다
  function windLane(ctx, cs, time, seed) {
    const [x0, y] = cs[0], x1 = cs[cs.length - 1][0];
    const len = Math.abs(x1 - x0), dir = Math.sign(x1 - x0), r = cs[0][2];
    const n = Math.round(len / 90);
    for (let i = 0; i < n; i++) {
      const at = (i * 90 + time * 150 + rnd(i, seed, 3) * 50) % len;
      const off = (rnd(i, seed, 1) - 0.5) * r * 1.3;
      const show = Math.min(1, at / 160, (len - at) / 160) * (0.55 + 0.25 * Math.sin(time * 3 + i * 2));
      const wave = (d) => y + off + Math.sin(d / 46 + i) * 4;
      for (let k = 0; k < 6; k++) {
        const a = at - 78 + k * 13;
        if (a < 0) continue;
        ctx.globalAlpha = Math.max(0, show) * (0.3 + k * 0.13);
        ctx.lineWidth = 1.2 + k * 0.5;
        ctx.beginPath(); ctx.moveTo(x0 + dir * a, wave(a)); ctx.lineTo(x0 + dir * (a + 13), wave(a + 13)); ctx.stroke();
      }
    }
  }

  // 살아 움직이는 부분만 매 프레임 그린다. shut(i)가 참이면 그 별빛 문은 닫힌 모습으로 그린다
  function drawLive(ctx, t, time, shut) {
    if (!t) return;
    ctx.save();
    ctx.lineCap = 'round';
    if (t.id === 'swamp') {
      // 보글보글 올라오는 거품
      t.blobs.forEach((b, i) => b.circles.forEach((c, j) => {
        for (let k = 0; k < 2; k++) {
          const life = time * 0.42 + rnd(i, j, k);
          const p = life % 1;
          const seed = Math.floor(life) + k * 7;
          const a = rnd(seed, j, i) * TAU, r = c[2] * 0.6 * rnd(seed, i, j + 3);
          const x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r;
          const s = p < 0.75 ? 2 + p * 9 : 8.75 + (p - 0.75) * 14;
          ctx.globalAlpha = p < 0.75 ? 0.9 : (1 - p) * 3.6;
          if (p < 0.75) disc(ctx, x, y, s, '#8b9a4b');
          ctx.strokeStyle = '#d5dc92'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.stroke();
          if (p < 0.75) disc(ctx, x - s * 0.35, y - s * 0.35, s * 0.22, '#f4f7cf');
        }
      }));
    } else if (t.id === 'wind' && t.open) {
      ctx.strokeStyle = '#ffffff';
      t.blobs.forEach((b, i) => windLane(ctx, b.circles, time, i));
    } else if (t.id === 'wind') {
      // 길을 따라 흐르는 바람 줄기. 뒤로 갈수록 가늘어진다
      const cs = t.blobs[0].circles;
      const n = cs.length;
      ctx.strokeStyle = '#ffffff';
      for (let i = 0; i < 16; i++) {
        const at = (i / 16) * n + time * 5;
        const off = (rnd(i, 2, 1) - 0.5) * 52;
        const show = 0.35 + 0.35 * Math.sin(time * 3 + i * 2);
        const pts = [];
        for (let k = 0; k <= 8; k++) {
          const q = (at + k * 0.36) % n, m = Math.floor(q), f = q - m;
          const a = cs[m], b = cs[(m + 1) % n];
          const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
          pts.push([a[0] + tx * f - (ty / l) * off, a[1] + ty * f + (tx / l) * off]);
        }
        for (let k = 0; k < 8; k++) {
          ctx.globalAlpha = show * (0.25 + k * 0.1);
          ctx.lineWidth = 1 + k * 0.4;
          ctx.beginPath(); ctx.moveTo(pts[k][0], pts[k][1]); ctx.lineTo(pts[k + 1][0], pts[k + 1][1]); ctx.stroke();
        }
      }
    } else if (t.id === 'ice') {
      // 가끔 반짝이는 빛
      ctx.fillStyle = '#ffffff';
      t.blobs.forEach((b, i) => b.circles.forEach((c, j) => {
        const p = (time * 0.5 + rnd(i, j, 5)) % 1;
        if (p > 0.4) return;
        star(ctx, c[0] + (rnd(i, j, 6) - 0.5) * c[2], c[1] + (rnd(i, j, 7) - 0.5) * c[2], Math.sin((p / 0.4) * Math.PI) * 15);
      }));
    } else if (t.id === 'vent') {
      // 구멍 속 용암이 숨 쉬듯 밝아진다
      t.blobs.forEach((b, i) => {
        const k = 0.5 + 0.5 * Math.sin(time * 2.6 + i * 1.7);
        ctx.globalAlpha = 0.35 + k * 0.45;
        glow(ctx, b.x, b.y, b.r * 0.5, [[0, 'rgba(255, 214, 102, 0.95)'], [0.5, 'rgba(255, 140, 40, 0.5)'], [1, 'rgba(255, 110, 20, 0)']]);
        for (let q = 0; q < 2; q++) {
          const p = (time * 0.6 + i * 0.37 + q * 0.5) % 1;
          ctx.globalAlpha = 1 - p;
          disc(ctx, b.x + Math.sin(i * 5 + q * 2 + p * 4) * 12, b.y - p * 42, 3.4 * (1 - p) + 0.8, '#fde68a');
        }
      });
    } else if (t.id === 'portal') {
      // 천천히 도는 빛의 소용돌이와 떠오르는 별빛
      t.blobs.forEach((b, i) => {
        const g = GATE[i >> 1];
        const R = b.r - 13;
        if (shut && shut(i)) { // 독구름에 덮여 닫힌 문
          ctx.globalAlpha = 1;
          disc(ctx, b.x, b.y, b.r, '#2b2a4a');
          disc(ctx, b.x, b.y, b.r - 7, '#4a4868');
          disc(ctx, b.x, b.y, b.r - 12, '#383653');
          return;
        }
        ctx.lineCap = 'butt';
        for (const [w, color, alpha] of [[7, g[0], 0.35], [4, '#ffffff', 0.85]]) {
          ctx.strokeStyle = color;
          for (let arm = 0; arm < 3; arm++) {
            let last = null;
            for (let k = 0; k <= 9; k++) {
              const q = k / 9;
              const a = arm * TAU / 3 + q * 2.3 - time * 1.6;
              const r = R * (1 - q * 0.82);
              const at = [b.x + Math.cos(a) * r, b.y + Math.sin(a) * r];
              if (last) {
                ctx.globalAlpha = alpha * Math.sin(Math.min(1, q * 1.15) * Math.PI);
                ctx.lineWidth = w * (0.4 + Math.sin(q * Math.PI) * 0.8);
                ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(at[0], at[1]); ctx.stroke();
              }
              last = at;
            }
          }
        }
        ctx.fillStyle = '#ffffff';
        for (let k = 0; k < 4; k++) {
          const p = (time * 0.45 + k / 4 + i * 0.13) % 1;
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
          star(ctx, b.x + Math.sin(k * 2.4 + i) * R * 0.7, b.y + R * 0.35 - p * 52, 6);
        }
      });
    } else if (t.id === 'pad') {
      // 발판에서 전기가 피어오른다
      t.blobs.forEach((b, i) => {
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(time * 3 + i);
        glow(ctx, b.x, b.y, b.r * 0.8, [[0, 'rgba(253, 224, 71, 0.75)'], [1, 'rgba(253, 224, 71, 0)']]);
        ctx.lineWidth = 3;
        for (let k = 0; k < 6; k++) {
          const p = (time * 0.7 + rnd(i, k, 13)) % 1;
          const a = rnd(i, k, 14) * TAU, r = b.r * 0.72 * Math.sqrt(rnd(i, k, 15));
          const x = b.x + Math.cos(a) * r, y = b.y + Math.sin(a) * r - p * 34;
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.95;
          ctx.strokeStyle = k % 2 ? '#fef08a' : '#bae6fd';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 8 * (1 - p) + 1); ctx.stroke();
        }
      });
    }
    ctx.restore();
  }

  return { drawBase, drawLive };
})();
