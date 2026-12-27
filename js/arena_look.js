// 별빛 아레나 — 경기별 바닥 분위기. 새 그림 없이 타일 그림의 색만 바꿔 쓴다 (혼자 하기와 함께하기 공용)
window.Starlight = window.Starlight || {};

window.Starlight.ArenaLook = (() => {
  // 분위기: floor·wall·bush는 그 칸의 평균 색, stage는 바탕으로 쓸 타일 그림(없으면 1단계), gain은 기본 밝기 배율
  const THEMES = {
    garden: { floor: [136, 170, 104], wall: [200, 184, 152], bush: [40, 112, 66], deco: 'flower' },
    desert: { floor: [218, 186, 130], wall: [184, 112, 66], bush: [62, 138, 78], deco: 'pebble' },
    // 보스전은 단계마다 보스에 어울리는 바닥. stage는 그 단계의 상자와 덤불 그림
    swamp: { stage: 1, floor: [128, 172, 146], wall: [104, 146, 134], bush: [34, 116, 92], deco: 'dew' },
    cloud: { stage: 2, floor: [170, 160, 208], wall: [118, 102, 168], bush: [88, 84, 164], deco: 'puff' },
    volcano: { stage: 3, floor: [158, 142, 136], wall: [112, 70, 62], bush: [120, 84, 54], deco: 'ember' },
    ice: { stage: 4, gain: 1.16, deco: 'snow' },
    night: { stage: 5, floor: [118, 114, 172], wall: [74, 62, 134], deco: 'star' },
    temple: { stage: 5, floor: [128, 138, 172], wall: [204, 186, 146], bush: [64, 104, 140], deco: 'mark' }
  };
  // 경기마다 쓰는 분위기. bright: 밝기 올림(%), deco: 바닥 칸 가운데 장식이 놓이는 비율(%)
  const TEAM = { theme: 'garden', bright: 10, deco: 28 };
  const LOOKS = {
    star_grab: TEAM, team_star: TEAM, team_kill: TEAM, team_zone: TEAM,
    battle_royale: { theme: 'desert', bright: 15, deco: 24 },
    // 함께하기 팀전·쇼다운의 2번, 3번 지도 (server/raid_sim.js의 지도에서 look으로 고른다)
    map_night: { theme: 'night', bright: 18, deco: 24 },
    map_ice: { theme: 'ice', bright: 25, deco: 16 },
    map_cloud: { theme: 'cloud', bright: 10, deco: 20 },
    map_temple: { theme: 'temple', bright: 12, deco: 14 },
    boss_raid: [
      { theme: 'swamp', bright: 10, deco: 22 },
      { theme: 'cloud', bright: 8, deco: 18 },
      { theme: 'volcano', bright: 6, deco: 20 },
      { theme: 'ice', bright: 25, deco: 16 },
      { theme: 'night', bright: 10, deco: 26 },
      { theme: 'temple', bright: 8, deco: 14 }
    ]
  };
  const TEAM_SIDE_ALPHA = 0.30; // 팀 진영 색 진하기
  const WALL_LIFT = 13;         // 벽 앞면 높이(px)

  function lookOf(mode, stageNum) {
    const look = LOOKS[mode] || LOOKS.boss_raid;
    return Array.isArray(look) ? look[(Math.max(1, Math.floor(stageNum || 1)) - 1) % look.length] : look;
  }
  // 경기장 바깥 풍경의 이름과 받침 벽 색 [밝은, 어두운]
  function sceneOf(mode, stageNum) {
    const id = lookOf(mode, stageNum).theme;
    const c = THEMES[id].wall || [128, 190, 222];
    const tone = (k) => `rgb(${c.map((v) => Math.round(v * k)).join(', ')})`;
    return { id, wall: [tone(0.86), tone(0.5)] };
  }
  const cache = new Map(); // 분위기 -> { src, sheet }

  // 칸 하나의 색을 바꾼다. tint가 없으면 밝기만 올린다
  function recolor(g, x, y, w, h, tint, gain) {
    const im = g.getImageData(x, y, w, h);
    const d = im.data;
    const lum = (i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    let sum = 0, n = 0;
    if (tint) for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200) { sum += lum(i); n++; }
    const mean = Math.max(1, sum / Math.max(1, n));
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const k = tint ? (1 + (lum(i) / mean - 1) * 0.72) * gain : gain;
      d[i] = (tint ? tint[0] : d[i]) * k;
      d[i + 1] = (tint ? tint[1] : d[i + 1]) * k;
      d[i + 2] = (tint ? tint[2] : d[i + 2]) * k;
    }
    g.putImageData(im, x, y);
  }

  // 이 경기에서 쓸 2×2 타일 시트. 원본 그림이 아직 안 왔으면 null (그동안은 예전 단색 바닥이 나온다)
  function getTiles(mode, stageNum) {
    const Sprites = window.Starlight.Sprites;
    const look = lookOf(mode, stageNum);
    const th = THEMES[look.theme];
    const src = Sprites ? Sprites.getStageTiles(th.stage || 1) : null;
    if (!src) return null;
    const hit = cache.get(look);
    if (hit && hit.src === src) return hit.sheet;
    let sheet = src;
    try {
      const w = src.width / 2, h = src.height / 2;
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, 0, 0);
      const gain = th.gain || 1;
      const soft = gain * (1 + look.bright / 200); // 벽과 덤불은 바닥의 절반만 밝힌다
      recolor(g, w, h, w, h, th.floor, gain * (1 + look.bright / 100));
      recolor(g, 0, h, w, h, th.wall, soft);
      recolor(g, w, 0, w, h, th.bush, soft);
      // 매 프레임 그릴 때 빠르도록 읽기용이 아닌 캔버스로 옮긴다
      const out = document.createElement('canvas');
      out.width = c.width; out.height = c.height;
      out.getContext('2d').drawImage(c, 0, 0);
      sheet = out;
    } catch (e) { /* 색을 못 바꾸면 원래 그림을 쓴다 */ }
    cache.set(look, { src, sheet });
    return sheet;
  }

  const rnd = (a, b, s) => { const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };
  const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const oval = (ctx, x, y, w, h) => { ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2); ctx.fill(); };

  // 바닥의 작은 장식. 자리는 늘 같다. map: { tileSize, cols, rows, grid }
  function drawDeco(ctx, mode, map, stageNum) {
    const look = lookOf(mode, stageNum);
    const kind = THEMES[look.theme].deco;
    const { tileSize: t, cols, rows, grid } = map;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[y][x] !== 0 || rnd(x, y, 1) > look.deco / 100) continue;
        const k = 0.75 + rnd(x, y, 4) * 0.6;
        ctx.save();
        ctx.translate((x + 0.2 + rnd(x, y, 2) * 0.6) * t, (y + 0.2 + rnd(x, y, 3) * 0.6) * t);
        ctx.scale(k, k);
        if (kind === 'flower' && rnd(x, y, 5) < 0.45) {
          ctx.strokeStyle = 'rgba(66, 104, 48, 0.75)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
          for (const a of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(a * 0.4, 5); ctx.quadraticCurveTo(a * 0.6, -1, a, a ? -6 : -9); ctx.stroke(); }
        } else if (kind === 'flower') {
          ctx.fillStyle = ['rgba(255, 255, 255, 0.85)', 'rgba(255, 214, 120, 0.9)', 'rgba(255, 182, 206, 0.9)'][Math.floor(rnd(x, y, 6) * 3)];
          for (let i = 0; i < 5; i++) dot(ctx, Math.cos(i * 1.257) * 4, Math.sin(i * 1.257) * 4, 3);
          ctx.fillStyle = 'rgba(214, 140, 40, 0.95)'; dot(ctx, 0, 0, 2.4);
        } else if (kind === 'pebble') {
          for (const [a, b, w] of [[-6, 1, 6], [4, -3, 4.4], [6, 5, 3.2]]) {
            ctx.fillStyle = 'rgba(40, 28, 20, 0.28)'; oval(ctx, a + 1, b + 2, w, w * 0.62);
            ctx.fillStyle = 'rgba(172, 136, 88, 0.95)'; oval(ctx, a, b, w, w * 0.62);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'; oval(ctx, a - w * 0.2, b - w * 0.2, w * 0.5, w * 0.24);
          }
        } else if (kind === 'dew') {
          ctx.fillStyle = 'rgba(38, 104, 92, 0.5)'; oval(ctx, 0, 1.5, 11, 6.5); oval(ctx, 9, 6, 4, 2.6);
          ctx.fillStyle = 'rgba(150, 224, 214, 0.95)'; oval(ctx, 0, 0, 10, 5.6); oval(ctx, 9, 5, 3.4, 2.1);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'; oval(ctx, -3.5, -1.6, 3.4, 1.3);
        } else if (kind === 'puff') {
          ctx.fillStyle = 'rgba(86, 72, 146, 0.3)'; oval(ctx, 1, 5, 13, 4);
          ctx.fillStyle = 'rgba(240, 236, 255, 0.82)'; dot(ctx, -6, 1, 4.6); dot(ctx, 0, -2, 6); dot(ctx, 6.5, 1, 4.4); ctx.fillRect(-6, 0, 12.5, 5.4);
        } else if (kind === 'ember') {
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const [w, c] of [[5, 'rgba(72, 34, 30, 0.7)'], [2.2, 'rgba(255, 166, 70, 0.95)']]) {
            ctx.strokeStyle = c; ctx.lineWidth = w;
            ctx.beginPath(); ctx.moveTo(-11, 3); ctx.lineTo(-4, -2); ctx.lineTo(2, 2); ctx.lineTo(10, -4); ctx.moveTo(2, 2); ctx.lineTo(4, 8); ctx.stroke();
          }
        } else if (kind === 'mark') { // 신전 바닥에 새긴 네모 소용돌이 무늬
          ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
          for (const [dx, c] of [[1.4, 'rgba(48, 54, 88, 0.55)'], [0, 'rgba(236, 200, 112, 0.85)']]) {
            ctx.strokeStyle = c; ctx.lineWidth = 2.6;
            ctx.beginPath();
            for (const [a, b] of [[-10, 9], [-10, -9], [10, -9], [10, 6], [-3, 6], [-3, -2], [4, -2]]) ctx.lineTo(a + dx, b + dx);
            ctx.stroke();
          }
        } else if (kind === 'star') {
          const big = rnd(x, y, 5) < 0.4;
          ctx.fillStyle = big ? 'rgba(255, 224, 130, 0.95)' : 'rgba(226, 220, 255, 0.85)';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) { const r = i % 2 ? 1.8 : big ? 9 : 5.5; ctx.lineTo(Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r); }
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) { const r = i % 2 ? 2.2 : 8; ctx.lineTo(Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r); }
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // 앞면과 그림자가 있는 높은 벽. 부딪히는 자리는 그대로이고 그림만 위로 올라간다
  function drawWalls(ctx, sheet, map) {
    const { tileSize: t, cols, rows, grid } = map;
    const wall = (x, y) => !!grid[y] && grid[y][x] === 1;
    const draw = window.Starlight.Sprites.drawTileCell;
    ctx.fillStyle = 'rgba(4, 9, 30, 0.30)';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (wall(x, y)) ctx.fillRect(x * t + 4, y * t + 10, t + 6, t + 4);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!wall(x, y)) continue;
        const px = x * t, py = y * t;
        draw(ctx, sheet, 0, 1, px, py - WALL_LIFT, t, t, 0.08);
        if (!wall(x, y + 1)) {
          draw(ctx, sheet, 0, 1, px, py + t - WALL_LIFT, t, WALL_LIFT, 0.08);
          ctx.fillStyle = 'rgba(12, 14, 44, 0.46)'; ctx.fillRect(px, py + t - WALL_LIFT, t, WALL_LIFT);
          ctx.fillStyle = 'rgba(12, 14, 44, 0.55)'; ctx.fillRect(px, py + t - 2.5, t, 2.5);
        }
        if (!wall(x, y - 1)) { ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'; ctx.fillRect(px + 2, py - WALL_LIFT + 1, t - 4, 3); }
      }
    }
  }

  // 맞았을 때 화면 가장자리만 붉게 물들인다. 한 번 만든 그림을 늘려 그려서 가볍다
  let edge = null;
  function drawHurtEdge(ctx, w, h, alpha) {
    if (!edge) {
      edge = document.createElement('canvas');
      edge.width = 256; edge.height = 128;
      const g = edge.getContext('2d');
      const im = g.createImageData(256, 128);
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 256; x++) {
          const u = Math.abs(x - 127.5) / 127.5, v = Math.abs(y - 63.5) / 63.5;
          const a = Math.max(0, Math.min(1, (Math.pow(Math.pow(u, 5) + Math.pow(v, 5), 0.2) - 0.8) / 0.34));
          im.data.set([232, 30, 52, 255 * a * a * (3 - 2 * a)], (y * 256 + x) * 4);
        }
      }
      g.putImageData(im, 0, 0);
    }
    ctx.save();
    ctx.globalAlpha = Math.min(0.7, alpha);
    ctx.drawImage(edge, 0, 0, w, h);
    ctx.restore();
  }

  return { TEAM_SIDE_ALPHA, sceneOf, getTiles, drawDeco, drawWalls, drawHurtEdge };
})();
