// 별빛 아레나 — 1~6단계 보스의 자세 그림과 움직임 (함께하기·혼자하기 공용)
// 그림은 assets/sprites/boss/. 좌표는 발이 닿는 곳이 (0,0)이고, 모든 그림은 오른쪽을 본다.
window.Starlight = window.Starlight || {};

window.Starlight.BossArt = (() => {
  const ZOOM = 1.75; // 그림 묶음은 게임 크기의 1.75배로 저장돼 있다
  // f: 자세 이름 -> [묶음 안 x, y, 너비, 높이, 발 기준 x, y]
  const ART = {
    slime: {"src":"slime","style":"hop","r":48,"top":108,"f":{"idle":[2,492,270,191,-77.0,-108.0],"walk":[2,2,143,280,-40.8,-158.8],"ready":[2,687,279,145,-79.6,-81.9],"hit":[2,286,283,202,-85.8,-113.8],"ult":[149,2,298,258,-85.0,-146.5]}},
    storm_king: {"src":"storm","style":"float","r":52,"top":190,"f":{"idle":[333,366,295,335,-82.9,-189.9],"walk":[2,713,298,335,-69.4,-189.9],"walk2":[304,713,297,335,-71.1,-189.9],"ready":[333,2,311,345,-88.6,-195.4],"hit":[2,366,327,343,-63.8,-191.0],"ult":[2,2,327,360,-93.1,-204.0]}},
    lava_golem: {"src":"turtle","style":"crawl","r":56,"top":153,"f":{"idle":[2,603,357,289,-103.9,-153.0],"w1":[727,2,371,292,-103.9,-154.7],"w2":[742,603,363,286,-102.7,-153.0],"w3":[358,896,356,280,-102.1,-154.7],"w4":[2,896,352,283,-102.7,-155.8],"w5":[2,307,348,292,-103.9,-154.7],"w6":[714,307,347,290,-104.4,-153.5],"w7":[354,307,356,292,-105.0,-154.7],"w8":[360,2,363,294,-104.4,-155.8],"ready":[718,896,366,277,-109.0,-146.7],"hit":[363,603,375,288,-92.4,-152.4],"charge":[2,1183,365,272,-108.4,-143.8],"ult":[2,2,354,301,-102.1,-159.8],"puff0":[371,1183,90,93,0,0],"puff1":[465,1183,90,87,0,0]},"crater":[-2,-142],"mouth":[92,-46]},
    frost_yeti: {"src":"yeti","style":"ape","r":58,"top":197,"f":{"idle":[388,733,365,355,-101.7,-196.8],"w1":[521,372,351,356,-97.7,-197.4],"w2":[876,372,350,356,-98.3,-197.4],"w3":[829,2,360,359,-99.4,-199.1],"w4":[454,2,371,361,-101.7,-200.2],"w5":[2,733,382,356,-104.6,-197.4],"w6":[2,1093,379,349,-106.3,-195.1],"w7":[749,1093,369,346,-103.4,-195.7],"w8":[385,1093,360,349,-100.6,-197.4],"ready":[2,2,448,366,-136.6,-207.1],"hit":[757,733,345,350,-90.9,-189.4],"charge":[2,1446,347,341,-98.3,-188.8],"ult":[2,372,515,357,-153.2,-201.9]}},
    star_dragon: {"src":"dragon","style":"serpent","r":60,"top":222,"f":{"idle":[2,846,313,386,-91.4,-222.1],"w1":[963,445,320,388,-93.1,-222.1],"w2":[2,445,322,397,-93.7,-223.2],"w3":[684,2,323,402,-94.3,-224.4],"w4":[360,2,320,403,-93.7,-224.4],"w5":[1011,2,316,399,-92.6,-223.8],"w6":[648,445,311,392,-90.9,-223.2],"w7":[319,846,309,383,-90.9,-222.1],"w8":[2,1236,309,375,-91.4,-220.9],"w9":[634,1236,310,371,-92.0,-220.9],"w10":[948,1236,313,370,-92.6,-220.4],"w11":[315,1236,315,374,-92.6,-220.9],"w12":[632,846,317,379,-92.6,-220.9],"ready":[328,445,316,394,-95.4,-228.9],"hit":[953,846,328,377,-97.7,-216.4],"charge":[2,1615,314,362,-95.4,-210.7],"ult":[2,2,354,439,-104.0,-244.4]},"mouth":[26,-134],"maw":[-14,-150]},
    thunder_giant: {"src":"giant","style":"stomp","r":72,"top":260,"f":{"idle":[452,2,392,459,-124.4,-259.7],"walk":[422,1103,453,411,-155.8,-233.2],"walk2":[2,1103,416,430,-126.7,-244.5],"ready":[2,2,446,641,-123.6,-363.0],"hit":[464,647,501,440,-131.2,-241.4],"ult":[2,647,458,452,-151.3,-255.8]}}
  };
  ART.magma_king = ART.lava_golem;
  ART.frost_emperor = ART.frost_yeti;

  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const ease = (k) => k * k * (3 - 2 * k);
  const back = (k) => { const q = clamp(k) - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; };
  const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  // 처음 부를 때 그림을 불러오고, 준비되면 돌려준다 (그 전에는 null)
  function get(bossId) {
    const a = ART[bossId] || ART.slime;
    if (!a.img && typeof Image !== 'undefined') {
      a.img = new Image();
      a.img.onload = () => { a.flash = whiteCopy(a.img); a.ready = true; };
      a.img.src = `assets/sprites/boss/${a.src}_moves.webp`;
    }
    return a.ready ? a : null;
  }

  function whiteCopy(img) { // 맞았을 때 겹치는 흰 그림. 메모리를 아끼려고 절반 크기로 만든다
    const c = document.createElement('canvas');
    c.width = Math.ceil(img.naturalWidth / 2); c.height = Math.ceil(img.naturalHeight / 2);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, img.naturalWidth / 2, img.naturalHeight / 2);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function sprite(ctx, a, name, white) {
    const f = a.f[name] || a.f.idle;
    ctx.drawImage(a.img, f[0], f[1], f[2], f[3], f[4], f[5], f[2] / ZOOM, f[3] / ZOOM);
    if (white > 0 && a.flash) {
      const keep = ctx.globalAlpha;
      ctx.globalAlpha = keep * white;
      ctx.drawImage(a.flash, f[0] / 2, f[1] / 2, f[2] / 2, f[3] / 2, f[4], f[5], f[2] / ZOOM, f[3] / ZOOM);
      ctx.globalAlpha = keep;
    }
  }

  function bolt(ctx, x0, y0, x1, y1, w, seed) {
    const n = 6, L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    for (let i = 1; i < n; i++) {
      const o = (i % 2 ? 1 : -1) * (1 + 11 * rnd(seed + i * 3.1));
      ctx.lineTo(x0 + (x1 - x0) * i / n + nx * o, y0 + (y1 - y0) * i / n + ny * o);
    }
    ctx.lineTo(x1, y1);
    for (const [c, k] of [['rgba(255,190,40,.45)', w + 8], ['#ffd23d', w + 3], ['#fffbe0', w]]) { ctx.strokeStyle = c; ctx.lineWidth = k; ctx.stroke(); }
  }

  function star(ctx, x, y, r, a, c) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const q = a + i / 8 * TAU, R = i % 2 ? r * 0.34 : r; ctx.lineTo(x + Math.cos(q) * R, y + Math.sin(q) * R); }
    ctx.closePath(); ctx.fillStyle = c; ctx.fill();
  }

  function ember(ctx, x, y, r, k) {
    ctx.fillStyle = k < 0.3 ? '#fff0a0' : k < 0.62 ? '#ffb02e' : '#e8481c';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }

  const frame8 = (p) => 'w' + (Math.floor(p * 8) % 8 + 1);
  const frame12 = (p) => 'w' + (Math.floor(p * 12) % 12 + 1);
  const shiver = (t, amp) => Math.sin(t * 55) * amp;

  // 각 함수는 한 순간의 자세를 돌려준다: 그림 이름 f, 앞으로 x, 떠 있는 높이 lift, 기울기 rot(앞이 +), 크기 sx·sy
  // q: { pose, age(이 자세가 된 지 몇 초), t, step(걸음 0~1), walk(걷는 정도 0~1) }
  const STYLE = {
    hop(q) { // 1단계: 통통 뛴다
      const { pose, age, t } = q;
      if (pose === 'walk') {
        const p = q.step, air = seg(p, 0.2, 0.8), lift = Math.sin(air * Math.PI) * 40 * q.walk;
        if (p < 0.2) return { f: 'ready', sy: 1 - 0.1 * Math.sin(p / 0.2 * Math.PI) };
        if (air < 0.42) return { f: 'walk', lift, rot: 0.1, sx: 1.06, sy: 0.9 };
        return air < 1 ? { f: 'idle', lift, sx: 0.95, sy: 1.06 } : { f: 'ready', sx: 1.02, sy: 0.95 };
      }
      if (pose === 'ready') { const k = seg(age, 0, 0.25); return { f: 'ready', x: k < 1 ? 0 : shiver(t, 1.4), sx: 1 + 0.07 * k, sy: 1 - 0.12 * k }; }
      if (pose === 'charge') { const k = ease(seg(age, 0, 0.8)); return { f: 'ready', x: shiver(t, 1.6 * k), sx: 1 - 0.06 * k, sy: 1 - 0.16 * k }; }
      if (pose === 'dash') { const k = seg(age, 0, 0.72), lift = Math.sin(k * Math.PI) * 66; return k < 0.35 ? { f: 'walk', lift, rot: 0.3, sx: 1.05, sy: 0.92 } : { f: 'hit', lift, rot: (k - 0.6) * 0.25 }; }
      if (pose === 'hit') { const k = back(seg(age, 0, 0.26)), w = Math.sin(age * 22) * 0.05 * Math.max(0, 1 - age * 1.6); return { f: 'ready', sx: 1.22 - 0.2 * k + w, sy: 0.7 + 0.28 * k - w }; }
      if (pose === 'ult') { const z = 0.75 + 0.35 * back(seg(age, 0, 0.28)), w = Math.sin(age * 22) * 0.045 * Math.max(0, 1 - age); return { f: 'ult', sx: z + w, sy: z - w }; }
      const s = Math.sin(t * 3.2) * 0.022; return { f: 'idle', sx: 1 - s, sy: 1 + s };
    },
    float(q) { // 2단계: 떠다니며 기울어 미끄러진다
      const { pose, age, t } = q, h = 13 + Math.sin(t * 2.6) * 5;
      if (pose === 'walk') return { f: q.walk < 0.5 ? 'idle' : Math.floor(t / 0.24) % 2 ? 'walk2' : 'walk', lift: h + 5 * q.walk, rot: 0.07 * q.walk };
      if (pose === 'dash') return { f: Math.floor(t / 0.1) % 2 ? 'walk2' : 'walk', lift: h, rot: 0.2 * seg(age, 0, 0.15) };
      if (pose === 'ready' || pose === 'charge') { const k = ease(seg(age, 0, 0.3)); return { f: 'ready', x: shiver(t, 1.3 * k), lift: h + 10 * k, rot: -0.05 * k }; }
      if (pose === 'hit') return { f: 'hit', x: 26 * back(seg(age, 0, 0.18)) * (1 - ease(seg(age, 0.65, 0.95))), lift: h };
      if (pose === 'ult') { const z = 0.95 + 0.1 * back(seg(age, 0, 0.25)); return { f: 'ult', lift: h + 12, sx: z, sy: z }; }
      return { f: 'idle', lift: h, rot: Math.sin(t * 1.7) * 0.02 };
    },
    crawl(q) { // 3단계: 네 발로 긴다
      const { pose, age, t } = q;
      if (pose === 'walk' || pose === 'dash') return { f: frame8(q.step), rot: pose === 'dash' ? 0.05 : 0 };
      if (pose === 'ready') { const k = seg(age, 0, 0.22); return { f: 'ready', x: shiver(t, 1.3 * k), sy: 1 - 0.03 * k }; }
      if (pose === 'charge') return { f: 'charge', x: shiver(t, 2 * seg(age, 0, 0.8)), white: 0.12 + 0.1 * Math.sin(t * 9) };
      if (pose === 'hit') return { f: 'hit', x: 18 * back(seg(age, 0, 0.18)) * (1 - ease(seg(age, 0.65, 0.95))) };
      if (pose === 'ult') { const k = back(seg(age, 0, 0.22)); return { f: 'ult', sx: 1.06 - 0.06 * k, sy: 0.9 + 0.1 * k }; }
      const k = Math.sin(t * 2.4) * 0.012; return { f: 'idle', sx: 1 - k, sy: 1 + k };
    },
    ape(q) { // 4단계: 주먹으로 땅을 짚고 걷는다
      const { pose, age, t } = q;
      if (pose === 'walk' || pose === 'dash') return { f: frame8(q.step), rot: pose === 'dash' ? 0.08 : 0 };
      if (pose === 'ready') { const k = ease(seg(age, 0, 0.22)); return { f: 'ready', x: shiver(t, 1.3 * k), sy: 0.95 + 0.05 * k }; }
      if (pose === 'charge') return { f: 'charge', x: shiver(t, 1.8 * seg(age, 0, 0.8)), white: 0.1 + 0.09 * Math.sin(t * 9) };
      if (pose === 'hit') { const k = seg(age, 0, 0.12); return { f: 'hit', x: 14 * k * (1 - ease(seg(age, 0.65, 0.95))), lift: Math.sin(k * Math.PI) * 14, sy: 0.92 + 0.08 * seg(age, 0.1, 0.3) }; }
      if (pose === 'ult') { const k = back(seg(age, 0, 0.22)); return { f: 'ult', sx: 0.94 + 0.08 * k, sy: 0.9 + 0.12 * k }; }
      const k = Math.sin(t * 2.6) * 0.014; return { f: 'idle', sx: 1 - k * 0.7, sy: 1 + k };
    },
    serpent(q) { // 5단계: 몸을 굽이치며 난다
      const { pose, age, t } = q, h = 12 + Math.sin(t * 2.2) * 6;
      if (pose === 'walk') return { f: frame12(t / 0.86 % 1), lift: h + 6 * q.walk, rot: 0.06 * q.walk };
      if (pose === 'dash') return { f: frame12(t / 0.42 % 1), lift: h, rot: 0.17 * seg(age, 0, 0.15) };
      if (pose === 'ready') return { f: 'ready', x: shiver(t, 1.1 * seg(age, 0, 0.4)), lift: h };
      if (pose === 'charge') return { f: 'charge', x: shiver(t, 1.5 * seg(age, 0, 0.8)), lift: h };
      if (pose === 'hit') return { f: 'hit', x: 18 * back(seg(age, 0, 0.18)) * (1 - ease(seg(age, 0.65, 0.95))), lift: h };
      if (pose === 'ult') { const k = back(seg(age, 0, 0.25)); return { f: 'ult', lift: h + 12, sx: 0.95 + 0.07 * k, sy: 0.93 + 0.09 * k }; }
      return { f: frame12(t / 1.5 % 1), lift: h };
    },
    stomp(q) { // 6단계: 한 발씩 쿵쿵 걷고, 돌진할 때는 높이 뛴다
      const { pose, age, t } = q;
      if (pose === 'walk') {
        const left = q.step >= 0.5, u = q.step * 2 % 1, up = seg(u, 0, 0.55), w = q.walk;
        if (up < 1) return { f: left ? 'walk2' : 'walk', lift: Math.sin(up * Math.PI) * 8 * w, rot: (left ? -0.03 : 0.03) * w };
        const d = Math.sin(seg(u, 0.55, 1) * Math.PI) * 0.04 * w; return { f: 'idle', sx: 1 + d, sy: 1 - d };
      }
      if (pose === 'dash') return q.air < 10 ? { f: 'hit', sx: 1.07, sy: 0.9 } : q.fall ? { f: 'hit', rot: 0.05, sx: 0.97, sy: 1.04 } : { f: 'ready', rot: -0.03, sx: 0.95, sy: 1.06 };
      if (pose === 'ready') { const k = ease(seg(age, 0, 0.3)); return { f: 'ready', x: shiver(t, 1.4 * k), sx: 1.04 - 0.04 * k, sy: 0.94 + 0.06 * k }; }
      if (pose === 'charge') return { f: 'ready', x: shiver(t, 1.8 * seg(age, 0, 0.8)), white: 0.1 + 0.09 * Math.sin(t * 9) };
      if (pose === 'hit') { const k = seg(age, 0, 0.1); return { f: 'hit', x: 14 * k * (1 - ease(seg(age, 0.65, 0.95))), lift: Math.sin(k * Math.PI) * 12, sx: 1.08 - 0.08 * seg(age, 0.08, 0.3), sy: 0.9 + 0.1 * seg(age, 0.08, 0.3) }; }
      if (pose === 'ult') { const k = back(seg(age, 0, 0.22)); return { f: 'ult', sx: 0.94 + 0.08 * k, sy: 0.9 + 0.12 * k }; }
      const k = Math.sin(t * 2.1) * 0.012; return { f: 'idle', sx: 1 - k * 0.6, sy: 1 + k };
    }
  };
  const STRIDE = { hop: 52, float: 60, crawl: 40, ape: 60, serpent: 60, stomp: 150 }; // 한 걸음 주기에 나아가는 거리

  // 몸에 붙은 효과. 뒤집기까지 끝난 좌표에서 그린다
  function extras(ctx, a, q, p) {
    const { pose, age, t } = q, up = -(p.lift || 0), px = p.x || 0;
    if (a.style === 'float' && ((pose === 'ready' || pose === 'charge') ? age > 0.2 : pose === 'ult')) {
      const n = Math.floor(t * 18);
      ctx.lineJoin = 'miter'; bolt(ctx, px - 62, up - 178, px + 62, up - 178, 2.2, n * 7);
    } else if (a.style === 'stomp' && ((pose === 'ready' || pose === 'charge') ? age > 0.25 : pose === 'ult')) { // 하늘에서 망치(필살기는 주먹)로 번개가 내리꽂힌다
      const [hx, hy] = pose === 'ult' ? [82, -238] : [22, -340], n = Math.floor(t * 16);
      ctx.lineJoin = 'miter';
      bolt(ctx, px + hx - 40 + 60 * rnd(n), up + hy - 150, px + hx, up + hy, 2.6, n * 7);
      if (pose !== 'ready') bolt(ctx, px + hx + 60 * rnd(n + 9), up + hy - 130, px + hx, up + hy, 1.8, n * 5 + 3);
    } else if (a.style === 'crawl') {
      const hot = pose === 'ult', cx = px + a.crater[0], cy = a.crater[1] + (pose === 'charge' ? 9 : hot ? -8 : 0), n = hot ? 7 : 5, big = hot ? 1.5 : 1;
      for (let i = 0; i < n; i++) { // 분화구 연기
        const k = (t * 0.42 + i / n) % 1, f = a.f[i % 2 ? 'puff1' : 'puff0'], z = (15 + 34 * k) * big, zh = z * f[3] / f[2];
        ctx.globalAlpha = Math.min(1, k * 7) * Math.min(1, (1 - k) * 1.7) * 0.92;
        ctx.drawImage(a.img, f[0], f[1], f[2], f[3], cx - k * 34 + Math.sin(k * 6 + i * 2) * 6 - z / 2, cy - 4 - k * 78 - zh / 2, z, zh);
      }
      if (hot) for (let i = 0; i < 44; i++) { // 솟구치는 용암
        const k = (t * 1.5 + i / 44) % 1, h = 100 + 80 * rnd(i + 30);
        if (age < k / 1.5) continue;
        ctx.globalAlpha = Math.min(1, (1 - k) * 3);
        ember(ctx, cx + (rnd(i + 7) - 0.5) * 24 + (rnd(i) - 0.5) * 120 * k, cy - h * (2.1 * k - 1.75 * k * k), (5 + 6 * rnd(i + 60)) * (1 - 0.45 * k), k);
      }
      ctx.globalAlpha = 1;
    } else if (a.style === 'serpent' && (pose === 'ready' || pose === 'charge')) {
      const mx = px + a.maw[0], my = up + a.maw[1], C = ['#fff6c8', '#ffd76a', '#ff9ad5', '#b99bff'];
      for (let i = 0; i < 9; i++) { // 입으로 모이는 별빛
        const k = (t * 1.9 + i / 9) % 1, n = i * 2.4;
        ctx.globalAlpha = k; star(ctx, mx + Math.cos(n) * 44 * (1 - k), my + Math.sin(n) * 44 * (1 - k), 2.5 + 4 * k, n + t * 5, C[i % 4]);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ctx의 원점은 보스 위치(x, y). o: { r, x, y, time, state(0 서기, 1 이동, 2 예고, 3 발동), walk, left, stun, dash, quiz, ult, defeat(0~1 또는 null), squash:[x,y], flash, lift(뛰어오른 높이) }
  function draw(ctx, a, o) {
    const s = a.now && o.time >= a.now.t && o.time - a.now.t < 0.6 ? a.now : (a.now = { t: o.time, x: o.x, y: o.y, step: 0, pose: '', at: o.time, ultEnd: 0, lift: 0 });
    const dt = o.time - s.t, moved = Math.hypot(o.x - s.x, o.y - s.y);
    s.t = o.time; s.x = o.x; s.y = o.y;
    const air = o.lift || 0, fall = air < s.lift;
    s.lift = air;
    if (o.ult) s.ultEnd = o.time + 1.1;
    const pose = o.defeat !== null ? 'ready' : o.stun ? 'stun' : o.quiz ? 'charge' : o.time < s.ultEnd ? 'ult'
      : o.state === 3 ? (o.dash ? 'dash' : 'hit') : o.state === 2 ? 'ready' : (o.state === 1 || o.walk > 0.14) ? 'walk' : 'idle';
    if (pose !== s.pose) {
      if (pose === 'walk' || pose === 'dash') s.step = 0;
      s.pose = pose; s.at = o.time;
    }
    s.step = (s.step + Math.min(moved / STRIDE[a.style], dt * (pose === 'dash' ? 3.2 : 1.7))) % 1;
    const q = { pose, age: o.time - s.at, t: o.time, step: s.step, walk: Math.max(o.walk, pose === 'walk' ? 0.4 : 0), air, fall };
    const p = STYLE[a.style](q), k = o.r / a.r * (o.defeat !== null ? 1 + o.defeat * 0.22 : 1), sq = o.squash || [1, 1];
    const wob = pose === 'stun' ? Math.sin(o.time * 7) * 0.06 : 0;
    ctx.save();
    ctx.translate(0, o.r + 14);
    ctx.scale(o.left ? -k : k, k);
    ctx.save();
    ctx.translate(p.x || 0, -(p.lift || 0));
    ctx.rotate((p.rot || 0) + wob);
    ctx.scale((p.sx || 1) * sq[0], (p.sy || 1) * sq[1]);
    sprite(ctx, a, p.f, Math.max(o.flash || 0, p.white || 0));
    ctx.restore();
    if (o.defeat === null && pose !== 'stun') extras(ctx, a, q, p);
    ctx.restore();
  }

  // 거신은 몸이 커서 뒤에 선 내 캐릭터를 가린다. 그때만 몸을 비치게 한다. now: 지금 진하기, me: 내 캐릭터 자리(없으면 null)
  function seeThrough(now, bossId, x, y, r, me) {
    const a = ART[bossId], k = a ? r / a.r : 1;
    const hidden = a && a.style === 'stomp' && me && Math.abs(me.x - x) < 105 * k && me.y < y && me.y > y - 235 * k;
    return now + ((hidden ? 0.45 : 1) - now) * 0.18;
  }

  return { get, draw, seeThrough, topOf: (a, r) => r + 14 - a.top * r / a.r, ids: Object.keys(ART) };
})();
