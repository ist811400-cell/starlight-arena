// 별빛 아레나 — 보스를 쓰러뜨렸을 때의 연출 (혼자 하기·함께하기·서버 공용)
// 천천히 퍼, 퍼, 퍼펑 터지다가 → 빛이 한 점으로 모이고 → 크게 폭발한 뒤 불꽃놀이와 꽃가루가 쏟아진다.
// 시간과 그림이 모두 이 파일의 값에서 나온다. 화면은 흐른 시간 t(초)만 넘기면 된다.
(function (root) {
  const HIT = 0.2;       // 마지막 한 방 뒤 멈칫하는 시간
  const BOOMS = [0.22, 0.68, 1.1, 1.46, 1.77, 2.03, 2.25, 2.43, 2.57]; // 터지는 때: 처음은 느리게, 갈수록 빠르게
  const GATHER = 2.68;   // 빛이 모이기 시작하는 때
  const KO_AT = 3.1;     // 크게 터지는 때
  const TOTAL = 5.6;     // 다음 화면으로 넘어가는 때
  const FIREWORKS = [0.35, 0.68, 0.98, 1.3, 1.55, 1.8]; // 크게 터진 뒤 불꽃놀이가 피는 때

  const PAL = { // deep 연기, main 중간, light 밝은 곳, spark 빛줄기(r,g,b), up 몸 한가운데의 높이(반지름의 배수)
    slime: { deep: '#1f6fb8', main: '#4cc3f7', light: '#d9f6ff', spark: '125, 220, 255', up: 0.5 },
    storm: { deep: '#5b3aa8', main: '#a47bf0', light: '#fff3b0', spark: '255, 228, 110', up: 1.1 },
    lava: { deep: '#8f2a14', main: '#ff7a26', light: '#ffe08a', spark: '255, 176, 74', up: 0.55 },
    frost: { deep: '#2a7fae', main: '#8fdcfa', light: '#ffffff', spark: '190, 240, 255', up: 0.9 },
    dragon: { deep: '#6a35a8', main: '#e07bd0', light: '#fff0b8', spark: '255, 196, 240', up: 1.1 },
    giant: { deep: '#3c4a78', main: '#6fb9f5', light: '#fff2b0', spark: '255, 226, 128', up: 1.15 }
  };
  const TAU = Math.PI * 2, INK = '#17243f', GOLD = '255, 222, 110';
  const CONFETTI = ['#ffd23d', '#ff7a9c', '#5cc8fb', '#7be08a', '#b99bff', '#ffffff'];
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const out = (k) => 1 - (1 - clamp(k)) ** 3;
  const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  // 가장 최근에 터진 뒤 흐른 시간
  function sinceBoom(t) { let a = 9; for (const b of BOOMS) if (t >= b) a = t - b; return a; }
  // 보스 몸이 떨리는 크기(px): 터질 때마다 움찔한다
  const jitter = (t) => (t < GATHER ? 3 + 20 * Math.exp(-sinceBoom(t) / 0.1) : 5);
  // 보스 몸이 하얗게 되는 정도. 눈이 아프지 않게 빠르게 이어지는 뒤쪽 폭발에서는 번쩍이지 않는다
  function flash(t) {
    if (t >= GATHER) return 0.25 + 0.7 * clamp((t - GATHER) / (KO_AT - GATHER));
    const a = sinceBoom(t);
    return t < BOOMS[5] ? 0.6 * clamp(1 - a / 0.2) : 0.25;
  }
  // 보스 몸 크기: 조금씩 부풀다가 빛이 모일 때 줄어든다 (0이면 원래 크기, 1이면 22% 크게)
  const swell = (t) => (t < GATHER ? out(t / GATHER) : 1 - 2.1 * clamp((t - GATHER) / (KO_AT - GATHER)) ** 2);
  // 화면 확대
  const zoom = (t) => (t < KO_AT ? 1 + 0.42 * out(t / KO_AT) : 1.1);

  // ----- 그림 -----
  const rays = {};
  function raySprite(rgb) { // 끝으로 갈수록 흐려지는 빛줄기 한 가닥
    if (rays[rgb]) return rays[rgb];
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, `rgba(${rgb},.7)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 29); g.lineTo(256, 0); g.lineTo(256, 64); g.lineTo(0, 35); g.fill();
    return (rays[rgb] = c);
  }
  function ray(ctx, rgb, a, len, wide, alpha) {
    if (alpha <= 0 || len <= 1) return;
    ctx.save(); ctx.rotate(a); ctx.globalAlpha *= alpha; ctx.drawImage(raySprite(rgb), 0, -wide / 2, len, wide); ctx.restore();
  }
  const glows = {};
  function glow(ctx, rgb, x, y, r, alpha) {
    if (alpha <= 0 || r <= 1) return;
    let c = glows[rgb];
    if (!c) {
      c = glows[rgb] = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, `rgba(${rgb},.8)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.drawImage(c, x - r, y - r, r * 2, r * 2); ctx.restore();
  }
  function star(ctx, x, y, n, R, r, color, rot = 0) {
    ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / n, d = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    ctx.closePath(); ctx.fill();
  }
  // 만화처럼 테두리가 있는 뭉게 폭발. s: 크기, k: 진행(0~1)
  function burst(ctx, x, y, s, k, pal, sd, n = 9) {
    if (k < 0 || k >= 1) return;
    const spread = s * (0.22 + 0.62 * out(k * 1.5));
    // 덩어리마다 사라지는 때(end)가 달라서 한꺼번에 줄어들지 않는다
    const live = (end) => (k < 0.16 ? 0.5 + k * 3.1 : Math.max(0, 1 - ((k - 0.16) / (end - 0.16)) ** 2));
    const puffs = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.6 * rnd(i + sd)) / n) * TAU, d = spread * (0.72 + 0.4 * rnd(i + sd + 9));
      puffs.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86 - k * s * 0.22, s * 0.44 * live(0.6 + 0.4 * rnd(i + sd + 31)) * (0.6 + 0.75 * rnd(i + sd + 20))]);
    }
    puffs.push([x - s * 0.1, y - k * s * 0.2, s * 0.62 * live(0.72)]);
    const disc = (grow, ox, color) => { ctx.fillStyle = color; ctx.beginPath(); for (const [px, py, pr] of puffs) { const r = pr * grow + (ox === null ? 3.5 : 0); if (pr < 3) continue; const o = ox ? pr * ox : 0; ctx.moveTo(px - o + r, py - o); ctx.arc(px - o, py - o, r, 0, TAU); } ctx.fill(); };
    disc(1, null, INK);
    disc(1, 0, k < 0.14 ? pal.main : pal.deep);
    disc(0.8, 0.14, k < 0.14 ? pal.light : pal.main);
    if (k < 0.7) disc(0.42, 0.34, pal.light);
    if (k < 0.2) { const q = k / 0.2; star(ctx, x, y, 8, s * (0.75 + 0.75 * out(q)), s * 0.4 * (1 - q * 0.6), '#ffffff', sd); }
    // 튀는 불꽃 줄
    ctx.strokeStyle = pal.light; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.5, Math.min(9, s * 0.08) * (1 - k));
    ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = ((i + rnd(i + sd + 50)) / 9) * TAU, d = s * (0.6 + 1.15 * out(k * 1.3)), l = s * 0.4 * (1 - k); ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.lineTo(x + Math.cos(a) * (d + l), y + Math.sin(a) * (d + l)); }
    ctx.stroke();
  }
  // 불꽃놀이 한 송이. q: 0~1
  function firework(ctx, x, y, R, q, color, sd) {
    if (q <= 0 || q >= 1) return;
    const n = 16, d = R * out(q * 1.4), fall = 46 * q * q, a1 = q < 0.55 ? 1 : 1 - (q - 0.55) / 0.45;
    ctx.save(); ctx.globalAlpha *= a1; ctx.translate(x, y + fall); ctx.lineCap = 'round';
    if (q < 0.2) star(ctx, 0, 0, 8, R * 0.5 * (1 - q * 3), R * 0.14, '#ffffff', sd);
    for (const [w, c, m] of [[13, 'rgba(18, 24, 58, .55)', 1], [8, color, 1], [3, '#ffffff', 0.97]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w * (1 - q * 0.6); ctx.beginPath();
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + sd, e = d * m * (i % 2 ? 0.66 : 1), s = e * (0.5 + 0.34 * q); ctx.moveTo(Math.cos(a) * s, Math.sin(a) * s); ctx.lineTo(Math.cos(a) * e, Math.sin(a) * e); }
      ctx.stroke();
    }
    for (let i = 0; i < n; i += 2) { const a = (i / n) * TAU + sd; star(ctx, Math.cos(a) * d * 1.1, Math.sin(a) * d * 1.1, 4, 19 * (1 - q * 0.45), 6, i % 4 ? '#ffffff' : color, q * 4); }
    ctx.restore();
  }

  // 캐릭터와 보스 아래에 까는 그림. o: { x, y, r, style, t }
  function drawBack(ctx, o) {
    const { x, y, r, t } = o, pal = PAL[o.style] || PAL.storm, q = t - KO_AT;
    const end = clamp((TOTAL - t) / 0.35);
    ctx.save();
    ctx.fillStyle = `rgba(10, 12, 44, ${(q < 0 ? 0.46 * clamp((t - 0.05) / 0.5) : 0.46 - 0.16 * clamp(q / 0.5)) * end})`;
    ctx.fillRect(x - 2600, y - 2000, 5200, 4000);
    ctx.translate(x, y - r * pal.up);
    if (q < 0) {
      // 터질 때마다 몸에서 새는 빛줄기가 하나씩 늘어난다
      const pull = 1 - clamp((t - GATHER) / (KO_AT - GATHER)) ** 2 * 0.9;
      BOOMS.forEach((b, i) => {
        const a = t - b; if (a < 0) return;
        ray(ctx, pal.spark, i * 2.4 + t * 0.35, r * (2.6 + i * 0.28) * out(a / 0.3) * pull, r * (0.8 + 0.1 * i), 0.8);
        ray(ctx, GOLD, i * 2.4 + 1.1 + t * 0.35, r * (1.9 + i * 0.22) * out(a / 0.4) * pull, r * 0.5, 0.6);
      });
      glow(ctx, pal.spark, 0, 0, r * (1.5 + 1.6 * clamp(t / GATHER)), 0.75);
    } else {
      // 크게 터진 자리에서 퍼지는 금빛 햇살과 빛기둥
      const g = out(q / 0.35) * (0.85 + 0.15 * end), al = 0.75 * end;
      for (let i = 0; i < 14; i++) ray(ctx, i % 2 ? GOLD : pal.spark, (i / 14) * TAU + q * 0.22, (i % 2 ? 620 : 470) * g, 120, al * (i % 2 ? 0.8 : 0.6));
      const beam = clamp(1 - (q - 0.5) / 1.1);
      ray(ctx, GOLD, -Math.PI / 2, 760 * out(q / 0.2), 170 * (0.4 + 0.6 * beam), beam);
      glow(ctx, GOLD, 0, 0, 330 * g, 0.85 * end);
    }
    ctx.restore();
  }

  // 캐릭터와 보스 위에 그리는 그림
  function drawFront(ctx, o) {
    const { x, y, r, t } = o, pal = PAL[o.style] || PAL.storm, q = t - KO_AT;
    ctx.save();
    BOOMS.forEach((b, i) => { // 몸 여기저기에서 퍼, 퍼, 퍼펑
      const a = i * 2.4 + 0.7, d = r * (i ? 0.62 + 0.3 * rnd(i) : 0.1);
      burst(ctx, x + Math.cos(a) * d * 1.15, y - r * pal.up + Math.sin(a) * d * (0.7 + 0.4 * pal.up), r * (0.62 + 0.065 * i), (t - b) / 0.72, i % 3 === 2 ? { deep: '#c2571b', main: '#ffb02e', light: '#fff3b8' } : pal, i * 13 + 1);
    });
    if (t >= GATHER && q < 0) { // 빛이 한 점으로 모인다
      const k = (t - GATHER) / (KO_AT - GATHER);
      ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU + rnd(i), p = (k * 1.5 + rnd(i + 7)) % 1, d = r * (0.5 + 3.4 * (1 - p)), l = r * 0.55 * (1 - p * 0.5); ctx.moveTo(x + Math.cos(a) * d, y - r * pal.up + Math.sin(a) * d); ctx.lineTo(x + Math.cos(a) * (d + l), y - r * pal.up + Math.sin(a) * (d + l)); }
      ctx.stroke();
      glow(ctx, '255, 255, 255', x, y - r * pal.up, r * (0.8 + 1.7 * k), 0.35 + 0.65 * k);
    }
    if (q >= 0) {
      const cy = y - r * pal.up;
      for (const [d, w, c, z] of [[0, 34, '#ffffff', 480], [0.14, 22, `rgb(${pal.spark})`, 420]]) { // 퍼지는 충격파
        const k = clamp((q - d) / 0.75); if (k <= 0 || k >= 1) continue;
        ctx.globalAlpha = 1 - k * k; ctx.strokeStyle = c; ctx.lineWidth = w * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(x, cy, z * out(k), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
      burst(ctx, x, cy, r * 3.1, q / 1.5, pal, 5, 19);
      burst(ctx, x, cy, r * 2.1, (q - 0.08) / 1.2, { deep: '#e0701c', main: '#ffb02e', light: '#fff3b8' }, 31, 13);
      FIREWORKS.forEach((f, i) => { // 가운데 글자를 피해 양옆과 위에서 핀다
        const side = i % 2 ? 1 : -1;
        firework(ctx, x + side * (300 + 130 * rnd(i + 3)), cy - 190 + 250 * rnd(i + 8), 135 + 55 * rnd(i + 1), (q - f) / 0.95, CONFETTI[i % 5], i);
      });
      const fade = clamp((TOTAL - t) / 0.3);
      for (let i = 0; i < 64; i++) { // 꽃가루와 금별이 흩날린다
        const s = q - 0.2 - rnd(i + 90) * 0.9; if (s < 0) continue;
        const px = x + (rnd(i) - 0.5) * 1160 + Math.sin(s * 3 + i) * 26, py = cy - 430 + s * (260 + 170 * rnd(i + 30)), c = CONFETTI[i % 6];
        ctx.globalAlpha = fade;
        if (i % 4 === 0) star(ctx, px, py, 5, 17, 7.5, '#ffd23d', s * 2 + i);
        else { ctx.fillStyle = c; ctx.save(); ctx.translate(px, py); ctx.rotate(s * 4 + i); ctx.fillRect(-10, -6.5 * Math.cos(s * 7 + i), 20, 13 * Math.cos(s * 7 + i)); ctx.restore(); }
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  const api = { HIT, BOOMS, GATHER, KO_AT, TOTAL, FIREWORKS, jitter, flash, swell, zoom, drawBack, drawFront };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.Starlight = root.Starlight || {};
    root.Starlight.BossFinale = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
