// 별빛 아레나 — 경기장 바깥 풍경. 단계와 경기에 맞는 풍경을 코드로 한 번만 그려 두고, 화면에는 붙이기만 한다
window.Starlight = window.Starlight || {};

window.Starlight.ArenaOutside = (() => {
  const INK = '#241c33';
  const TAU = Math.PI * 2;

  // ===== 그리기 도구 =====
  const oval = (g, x, y, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill(); };
  function poly(g, pts, fill, line = 3) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    if (line) { g.strokeStyle = INK; g.lineWidth = line * 2; g.lineJoin = 'round'; g.stroke(); }
    g.fillStyle = fill; g.fill();
  }
  // 동그라미 여러 개를 한 덩어리로: 뒤에 테두리를 먼저 깔고 색을 겹친다. list: [x, y, r]
  function blob(g, list, dark, mid, light, line = 3) {
    if (line) for (const [x, y, r] of list) oval(g, x, y, r + line, r + line, INK);
    for (const [x, y, r] of list) oval(g, x, y, r, r, dark);
    for (const [x, y, r] of list) oval(g, x - r * 0.08, y - r * 0.16, r * 0.84, r * 0.8, mid);
    for (const [x, y, r] of list) oval(g, x - r * 0.26, y - r * 0.4, r * 0.42, r * 0.3, light);
  }
  const shade = (g, w, h = w * 0.4, y = 0) => oval(g, 5, y + 3, w, h, 'rgba(8, 8, 28, 0.34)');
  function glow(g, x, y, r, rgb, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb}, ${a})`); gr.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function star(g, x, y, r, c, n = 4, inner = 0.3) {
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.fill();
  }

  // ===== 풍경 조각. (0, 0)이 바닥에 닿는 자리, R()은 0~1 =====
  const tree = (dark, mid, light, trunk = '#6b4630') => (g) => {
    shade(g, 34, 13);
    poly(g, [[-6, 0], [-5, -22], [5, -22], [6, 0]], trunk);
    blob(g, [[-15, -30, 17], [15, -30, 17], [0, -44, 21]], dark, mid, light);
  };
  const bush = (dark, mid, light, dot) => (g, R) => {
    shade(g, 28, 10);
    blob(g, [[-13, -9, 12], [13, -9, 12], [0, -16, 15]], dark, mid, light);
    if (dot) for (let i = 0; i < 5; i++) oval(g, -16 + i * 8, -10 - R() * 14, 3, 3, dot);
  };
  const rock = (dark, mid, light) => (g) => {
    shade(g, 32, 11);
    poly(g, [[-27, 0], [-22, -20], [-6, -31], [14, -26], [27, -9], [25, 2]], mid);
    poly(g, [[-27, 0], [-20, -8], [4, -6], [25, 2]], dark, 0);
    poly(g, [[-18, -19], [-6, -28], [9, -24], [-4, -16]], light, 0);
  };
  const pine = (snow) => (g) => {
    shade(g, 28, 10);
    poly(g, [[-5, 0], [-5, -10], [5, -10], [5, 0]], '#5b4033');
    for (const [y, w] of [[-8, 27], [-26, 22], [-43, 16]]) {
      poly(g, [[-w, y], [0, y - 28], [w, y]], '#1f6b70');
      poly(g, [[-w * 0.62, y - 10], [0, y - 28], [w * 0.62, y - 10], [w * 0.2, y - 13], [-w * 0.15, y - 8]], snow, 0);
    }
  };
  const crystal = (dark, mid, light) => (g) => {
    shade(g, 26, 9);
    for (const [x, h, w] of [[-14, 27, 8], [14, 32, 9], [0, 50, 12]]) {
      poly(g, [[x - w, 0], [x - w, -h * 0.68], [x, -h], [x + w, -h * 0.68], [x + w, 0]], mid);
      poly(g, [[x, 0], [x, -h], [x + w, -h * 0.68], [x + w, 0]], dark, 0);
      poly(g, [[x - w * 0.7, -4], [x - w * 0.7, -h * 0.64], [x - w * 0.25, -h * 0.8], [x - w * 0.25, -4]], light, 0);
    }
  };
  const cloud = (dark, mid, light, line = 3) => (g) => blob(g, [[-30, -8, 16], [30, -8, 16], [-13, -20, 21], [14, -18, 19], [0, -7, 19]], dark, mid, light, line);
  const bolt = (c) => (g) => poly(g, [[4, -48], [-14, -18], [-3, -18], [-9, 4], [14, -26], [3, -26], [14, -48]], c);
  const cactus = (g) => {
    shade(g, 24, 9);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, c] of [[19, INK], [13, '#3f8f57'], [4, '#7cc987']]) {
      const dx = w === 4 ? -2.5 : 0;
      g.strokeStyle = c; g.lineWidth = w;
      g.beginPath(); g.moveTo(dx, -4); g.lineTo(dx, -50); g.moveTo(dx - 1, -18); g.lineTo(dx - 19, -22); g.lineTo(dx - 19, -36); g.moveTo(dx + 1, -25); g.lineTo(dx + 19, -29); g.lineTo(dx + 19, -44); g.stroke();
    }
    oval(g, 0, -58, 6, 5, '#ff8fb0');
  };
  const palm = (g) => {
    shade(g, 30, 10);
    g.lineCap = 'round';
    for (const [w, c] of [[15, INK], [9, '#a9713f']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, -2); g.quadraticCurveTo(3, -30, 10, -52); g.stroke(); }
    for (const a of [-2.7, -0.45, -2.1, -1.05, -3.35, 0.2]) {
      const x = 10 + Math.cos(a) * 34, y = -52 + Math.sin(a) * 22 + 9;
      g.beginPath(); g.moveTo(10, -53); g.quadraticCurveTo(10 + Math.cos(a) * 22, -64 + Math.sin(a) * 20, x, y); g.quadraticCurveTo(10 + Math.cos(a) * 14, -48 + Math.sin(a) * 10, 10, -53); g.closePath();
      g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#4c9f5a'; g.fill();
    }
  };
  const reeds = (g, R) => {
    for (let i = 0; i < 6; i++) {
      const x = -16 + i * 6.5, h = 26 + R() * 20, l = (R() - 0.5) * 12;
      g.lineCap = 'round'; g.strokeStyle = '#2d7a55'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x, -h * 0.6, x + l, -h); g.stroke();
      if (i % 2) { g.strokeStyle = '#7a4d2c'; g.lineWidth = 8; g.beginPath(); g.moveTo(x + l * 0.8, -h + 5); g.lineTo(x + l, -h - 6); g.stroke(); }
    }
  };
  const lily = (g, R) => {
    for (const [x, y, r] of [[-16, 0, 15], [15, 7, 12], [8, -12, 10]]) {
      oval(g, x + 2, y + 3, r, r * 0.66, 'rgba(4, 30, 36, 0.5)');
      g.fillStyle = '#4fae6c'; g.beginPath(); g.ellipse(x, y, r, r * 0.66, 0, 0.35, TAU - 0.25); g.lineTo(x, y); g.fill();
      oval(g, x - r * 0.25, y - r * 0.2, r * 0.4, r * 0.18, 'rgba(210, 255, 200, 0.5)');
    }
    if (R() < 0.6) { star(g, -16, -5, 10, '#ffd3e6', 6, 0.55); oval(g, -16, -5, 3, 3, '#ffd35c'); }
  };
  const vent = (g) => { // 작은 화산
    glow(g, 0, -40, 62, '255, 150, 50', 0.5);
    shade(g, 46, 14);
    poly(g, [[-42, 0], [-14, -44], [14, -44], [42, 0]], '#5b3f3a');
    poly(g, [[4, 0], [10, -44], [14, -44], [42, 0]], '#432c2b', 0);
    oval(g, 0, -44, 15, 5, '#ffd27a');
    poly(g, [[-10, -44], [-13, -20], [-5, -27], [-1, -10], [5, -26], [9, -44]], '#ff9a3c', 0);
  };
  const lava = (g, R) => {
    const pts = [];
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, r = 0.78 + R() * 0.3; pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.55]); }
    glow(g, 0, 0, 70, '255, 140, 40', 0.38);
    for (const [k, c] of [[46, '#2a1918'], [38, '#f07a26'], [27, '#ffb347'], [13, '#ffe08a']]) poly(g, pts.map(([x, y]) => [x * k, y * k]), c, 0);
  };
  const floe = (g, R) => {
    const pts = [];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, r = 30 + R() * 14; pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.6]); }
    poly(g, pts.map(([x, y]) => [x, y + 8]), '#5fa9cc', 0);
    poly(g, pts, '#d9f1fb', 0);
    poly(g, pts.map(([x, y]) => [x * 0.55 - 5, y * 0.55 - 3]), '#ffffff', 0);
  };
  const planet = (g, R) => {
    const [a, b, c] = [['#c2607e', '#f59ab0', '#ffd0d8'], ['#3f78b8', '#7cb8ee', '#cfeaff'], ['#b98336', '#f3c065', '#ffeab0']][Math.floor(R() * 3)];
    const r = 20 + R() * 12;
    glow(g, 0, -r, r * 2.1, '180, 160, 255', 0.28);
    oval(g, 0, -r, r + 3, r + 3, INK); oval(g, 0, -r, r, r, a);
    g.save(); g.beginPath(); g.arc(0, -r, r, 0, TAU); g.clip();
    oval(g, -r * 0.2, -r * 1.2, r * 0.95, r * 0.9, b); oval(g, r * 0.1, -r * 0.6, r * 1.1, r * 0.12, a); oval(g, -r * 0.4, -r * 1.5, r * 0.36, r * 0.24, c);
    g.restore();
    if (R() < 0.6) for (const [w, col] of [[9, INK], [4.5, '#ffe3a3']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(0, -r, r * 1.6, r * 0.42, -0.3, -0.35, Math.PI + 0.35); g.stroke(); }
  };
  const pillar = (g, R) => {
    const h = 44 + R() * 26;
    shade(g, 26, 9);
    poly(g, [[-19, 0], [-19, -9], [19, -9], [19, 0]], '#cbb98d');
    poly(g, [[-12, -9], [-12, -h], [-3, -h - 7], [5, -h + 2], [12, -h - 3], [12, -9]], '#e6d8b2');
    poly(g, [[4, -9], [4, -h + 2], [12, -h - 3], [12, -9]], '#a9966c', 0);
    for (const x of [-7, -1]) { g.fillStyle = 'rgba(122, 104, 70, 0.55)'; g.fillRect(x, -h + 4, 2.4, h - 15); }
    g.fillStyle = '#f0b93c'; g.fillRect(-19, -9, 38, 3.5);
  };

  // ===== 풍경 묶음. base: 바탕색 [위, 아래], spots: 바닥 얼룩, props: [그리는 법, 자주 나오는 정도, 크기] =====
  const SCENES = {
    garden: {
      base: ['#4a8b4c', '#3b7647'], spots: ['rgba(120, 186, 96, 0.34)', 'rgba(26, 84, 58, 0.34)'],
      props: [[tree('#2b7446', '#43a05a', '#8ad884'), 5, 1.15], [tree('#c05c86', '#f192b4', '#ffd0de'), 2, 1.05], [bush('#2b7446', '#4aa85e', '#94dd8b', '#ffe27a'), 4, 1], [rock('#7d8794', '#a9b3bd', '#dbe2e6'), 1, 0.8]]
    },
    desert: {
      base: ['#cf9f5f', '#b98549'], spots: ['rgba(240, 206, 144, 0.42)', 'rgba(142, 92, 48, 0.26)'],
      props: [[cactus, 4, 1.1], [palm, 3, 1.15], [rock('#9c5a3a', '#c98054', '#efb78a'), 4, 1.1], [bush('#6d7a3a', '#96a350', '#c9d184'), 2, 0.75]]
    },
    swamp: {
      base: ['#1f5f5c', '#17504f'], spots: ['rgba(62, 146, 122, 0.36)', 'rgba(8, 44, 52, 0.4)'],
      props: [[tree('#1d5c4a', '#2f8a63', '#79cf95', '#4c3a30'), 5, 1.2], [lily, 4, 1.15], [reeds, 3, 1.15], [rock('#4c6a68', '#719590', '#a9cdc2'), 1, 0.85]]
    },
    cloud: {
      base: ['#4b3f8c', '#352c6d'], spots: ['rgba(142, 124, 212, 0.34)', 'rgba(30, 22, 74, 0.36)'],
      props: [[cloud('#7466b4', '#a99ae0', '#ddd4ff'), 6, 1.2], [cloud('#4a3f86', '#685aa9', '#9384d2'), 4, 1.05], [bolt('#ffd64a'), 1.4, 0.9]]
    },
    volcano: {
      base: ['#4b3733', '#382826'], spots: ['rgba(110, 82, 74, 0.4)', 'rgba(24, 15, 17, 0.42)'],
      props: [[rock('#3b2a2b', '#69504b', '#98796c'), 5, 1.15], [lava, 4, 1.05], [vent, 3, 1.05]]
    },
    ice: {
      base: ['#3f8db4', '#2e739c'], spots: ['rgba(146, 212, 236, 0.3)', 'rgba(20, 76, 116, 0.32)'],
      props: [[pine('#f4fbff'), 5, 1.1], [floe, 4, 1.05], [crystal('#4fa9d6', '#93dcf5', '#e6fbff'), 3, 0.95]]
    },
    night: {
      base: ['#1f1750', '#140f38'], spots: ['rgba(116, 74, 190, 0.3)', 'rgba(52, 108, 190, 0.22)'], stars: true,
      props: [[planet, 3, 1.1], [rock('#3c3466', '#5d5290', '#8e82c4'), 3, 0.85], [crystal('#6a4cc0', '#a98cf0', '#e6dcff'), 2, 0.85], [(g) => star(g, 0, -16, 16, '#ffe07a'), 3, 0.8]]
    },
    temple: {
      base: ['#3c4b78', '#2a3560'], spots: ['rgba(122, 144, 194, 0.3)', 'rgba(16, 22, 52, 0.36)'],
      props: [[pillar, 4, 1.15], [cloud('#54648f', '#8393bd', '#c1cde8'), 5, 1.15], [bolt('#ffd64a'), 2, 1], [rock('#7c7056', '#b3a57f', '#e2d7b4'), 2, 0.85]]
    }
  };

  function paint(sceneId, ww, wh, m, k) {
    const sc = SCENES[sceneId];
    const c = document.createElement('canvas');
    c.width = Math.ceil((ww + m * 2) * k); c.height = Math.ceil((wh + m * 2) * k);
    const g = c.getContext('2d');
    g.scale(k, k); g.translate(m, m);
    let seed = 7;
    const R = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xfffff) / 0x100000; };

    const bg = g.createLinearGradient(0, -m, 0, wh + m);
    bg.addColorStop(0, sc.base[0]); bg.addColorStop(1, sc.base[1]);
    g.fillStyle = bg; g.fillRect(-m, -m, ww + m * 2, wh + m * 2);
    const outside = (x, y, pad) => x < -pad || x > ww + pad || y < -pad || y > wh + pad;
    const area = (ww + m * 2) * (wh + m * 2) - ww * wh;
    for (let i = 0; i < area / 9000; i++) {
      const x = -m + R() * (ww + m * 2), y = -m + R() * (wh + m * 2), r = 40 + R() * 80, col = sc.spots[i % 2];
      if (outside(x, y, -60)) oval(g, x, y, r, r * 0.5, col);
    }
    if (sc.stars) for (let i = 0; i < area / 2600; i++) {
      const x = -m + R() * (ww + m * 2), y = -m + R() * (wh + m * 2);
      if (outside(x, y, 0)) star(g, x, y, 1.5 + R() * R() * 7, R() < 0.3 ? '#ffe9a8' : 'rgba(224, 218, 255, 0.85)');
    }

    // 조각 놓기: 경기장과 서로를 피해 흩뿌리고, 위쪽 것부터 그린다
    const total = sc.props.reduce((s, p) => s + p[1], 0);
    const put = [];
    const place = (x, y, sc0) => {
      let q = R() * total, p = sc.props[0];
      for (const o of sc.props) { q -= o[1]; if (q <= 0) { p = o; break; } }
      const s = p[2] * sc0 * (0.85 + R() * 0.35), half = 38 * s, tall = 66 * s;
      const hitsArena = x + half > -10 && x - half < ww + 10 && y > -12 && y - tall < wh + 34;
      if (hitsArena || put.some((o) => Math.hypot(o.x - x, (o.y - y) * 1.35) < (o.half + half) * 0.86)) return;
      put.push({ x, y, s, half, draw: p[0] });
    };
    // 학생 화면에는 경기장 둘레만 보이므로 그 줄부터 채운다
    for (let y = -30; y < wh + 60; y += 34) for (const x of [-58, ww + 58]) place(x + (R() - 0.5) * 14, y, 0.95);
    for (let x = -30; x < ww + 60; x += 44) { place(x, -18 - R() * 14, 0.8); place(x, wh + 108 + R() * 16, 0.95); }
    for (let i = 0; i < area / 2600; i++) place(-m + R() * (ww + m * 2), -m + R() * (wh + m * 2), 1.1 + R() * 0.3);
    put.sort((a, b) => a.y - b.y);
    for (const o of put) {
      g.save(); g.translate(o.x, o.y); g.scale(R() < 0.5 ? -o.s : o.s, o.s); o.draw(g, R); g.restore();
    }

    // 멀어질수록 어둡게 해서 눈길은 경기장에 머물게 한다
    g.fillStyle = 'rgba(10, 10, 36, 0.2)'; g.fillRect(-m, -m, ww + m * 2, wh + m * 2);
    // 경기장 받침: 둘레 그림자와 아래쪽 벽면
    for (let i = 5; i > 0; i--) { g.fillStyle = 'rgba(6, 6, 24, 0.11)'; g.fillRect(-i * 5, -i * 4, ww + i * 10, wh + 26 + i * 9); }
    g.fillStyle = INK; g.fillRect(-5, -5, ww + 10, wh + 34);
    return c;
  }

  // 지금 화면에 필요한 만큼만 넉넉히 그려 두고 다시 쓴다
  let cur = null;
  // ctx는 경기장 좌표로 맞춰 둔 상태여야 한다
  function draw(ctx, mode, stageNum, ww, wh) {
    const { id: sceneId, wall } = window.Starlight.ArenaLook.sceneOf(mode, stageNum);
    if (!SCENES[sceneId]) return;
    const t = ctx.getTransform();
    const view = { x0: -t.e / t.a, y0: -t.f / t.d, x1: (ctx.canvas.width - t.e) / t.a, y1: (ctx.canvas.height - t.f) / t.d };
    if (view.x0 >= 0 && view.y0 >= 0 && view.x1 <= ww && view.y1 <= wh) return;
    const need = Math.min(1600, Math.max(-view.x0, -view.y0, view.x1 - ww, view.y1 - wh) + 30);
    const key = `${sceneId}:${ww}x${wh}`;
    if (!cur || cur.key !== key || cur.m < need) {
      const m = Math.ceil(Math.max(need, cur && cur.key === key ? cur.m : 0) / 200) * 200;
      const k = Math.min(1, Math.sqrt(2.6e6 / ((ww + m * 2) * (wh + m * 2))));
      cur = { key, m, k, img: paint(sceneId, ww, wh, m, k) };
    }
    const { m, k, img } = cur;
    const strip = (x0, y0, x1, y1) => {
      x0 = Math.max(x0, view.x0 - 2, -m); y0 = Math.max(y0, view.y0 - 2, -m); x1 = Math.min(x1, view.x1 + 2, ww + m); y1 = Math.min(y1, view.y1 + 2, wh + m);
      if (x1 - x0 < 1 || y1 - y0 < 1) return;
      ctx.drawImage(img, (x0 + m) * k, (y0 + m) * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
    };
    strip(-m, -m, ww + m, 0); strip(-m, wh, ww + m, wh + m); strip(-m, 0, 0, wh); strip(ww, 0, ww + m, wh);
    if (view.y1 > wh) {
      ctx.fillStyle = wall[1]; ctx.fillRect(0, wh, ww, 24);
      ctx.fillStyle = wall[0]; ctx.fillRect(0, wh, ww, 7);
    }
  }

  return { draw, paint, SCENES };
})();
