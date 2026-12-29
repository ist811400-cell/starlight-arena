// 별빛 아레나 — 바닥 속성별 살아있는 질감(불꽃·빙판·점액·감전·소용돌이·꽃밭·페인트) & 탄환 이징·트레일·형태 렌더러 공용 모듈
window.Starlight = window.Starlight || {};

window.Starlight.FX = (() => {
  // 게임용 글꼴 (css/font.css에서 불러온다. 없는 화면에서는 기본 글꼴로 나온다)
  const GF = "'Starlight Jua', sans-serif";

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function starPath(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = -Math.PI / 2;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  // 유기적 일렁이는 슬라임/페인트 외곽선 경로
  function organicBlobPath(ctx, cx, cy, r, lobes, amp, phase, timeSpeed = 0) {
    const steps = 36;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * 2 * i) / steps;
      const wobble = Math.sin(a * lobes + phase) * amp + Math.cos(a * (lobes + 2) - phase * 1.3 + timeSpeed) * (amp * 0.45);
      const rr = r * (1 + wobble);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // 각진 빙판 다각형 경로
  function crystalPolyPath(ctx, cx, cy, r, sides, seed) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides + seed;
      const rr = r * (0.9 + 0.14 * Math.sin(i * 2.7 + seed * 3));
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawBadge(ctx, x, y, text, bg, stroke, fg) {
    ctx.save();
    ctx.font = '900 12.5px ' + GF;
    const w = Math.max(80, text.length * 11 + 22);
    ctx.fillStyle = bg;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    roundRect(ctx, x - w / 2, y - 13, w, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  // =====================================================================
  // 1. 바닥 장판 시인성 & 레이어 분리 (vfx_sheet.png 2×2 링 + 속성 질감)
  // z: { x, y, radius, kind, style, team, color, icon, alpha, simplified }
  // =====================================================================
  // 밝은 바닥에서도 색이 살도록 스킬 영역, 총알, 위험 표시 밑에 까는 어두운 받침
  function shadeDisc(ctx, x, y, r, alpha) {
    ctx.fillStyle = `rgba(16, 20, 52, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const PAINT_VARIANT = { '#a78bfa': 0, '#f43f5e': 1, '#f59e0b': 2, '#10b981': 3, '#3b82f6': 4, '#a855f7': 5, '#9333ea': 0 }; // 뒤의 둘은 포포 궁극기 물감
  const ZONE_BADGE = {
    slime: ['💧 점액 위험', 'rgba(76, 5, 25, 0.9)', '#fb7185'], storm: ['⚡ 감전 위험', 'rgba(69, 10, 10, 0.9)', '#fde047'],
    lava: ['🔥 용암 위험', 'rgba(69, 10, 10, 0.9)', '#fb923c'], frost: ['❄️ 빙판 위험', 'rgba(12, 74, 110, 0.92)', '#fb7185'],
    dragon: ['🐉 암흑 위험', 'rgba(59, 7, 100, 0.92)', '#facc15']
  };
  const zoneBorn = new Map(); // 자리 -> { born, seen }. 장판이 깔린 때를 기억해 퍼지는 그림을 처음에만 보여 준다

  function zoneAge(z, time) {
    const key = `${z.kind}|${z.x}|${z.y}|${z.radius}`;
    let e = zoneBorn.get(key);
    if (!e || time < e.seen || time - e.seen > 0.4) {
      if (zoneBorn.size > 80) for (const [k, v] of zoneBorn) if (time < v.seen || time - v.seen > 1) zoneBorn.delete(k);
      e = { born: time, seen: time };
      zoneBorn.set(key, e);
    }
    e.seen = time;
    return time - e.born;
  }

  const zoneArtOf = (z) => (z.kind === 'heal_garden' ? 'garden' : z.kind === 'paint' ? 'paint' : hazardStyle(z));
  const hazardStyle = (z) => (ZONE_BADGE[z.style] ? z.style
    : ({ '🔥': 'lava', '❄️': 'frost', '💧': 'slime', '🐉': 'dragon' })[z.icon] || 'storm');

  // 장판 그림. 모양은 js/zone_art.js에 있다
  function drawZonePicture(ctx, z, time, alpha) {
    const art = zoneArtOf(z);
    window.Starlight.ZoneArt.draw(ctx, art, art === 'paint' ? PAINT_VARIANT[z.color] || 0 : 0, zoneAge(z, time), time, z.x, z.y, z.radius, alpha);
  }

  // 가장자리가 흐려지는 둥근 빛. 색마다 한 번만 그려 두고 늘려 쓴다. rgb: '190, 18, 60'
  const softDiscs = {};
  function softDisc(ctx, x, y, r, rgb, alpha) {
    let c = softDiscs[rgb];
    if (!c) {
      c = softDiscs[rgb] = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, `rgba(${rgb}, 1)`); grad.addColorStop(0.68, `rgba(${rgb}, 0.8)`); grad.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  // 그림 장판: 테두리 없이 그림 모양과 부드러운 빛으로만 보여 준다. 위험한 장판은 붉은 빛
  function drawPictureZone(ctx, z, time, isDanger, a) {
    const { x, y, radius: r, kind } = z;
    const heal = kind === 'heal_garden';
    ctx.save();
    ctx.globalAlpha = a;
    if (isDanger) softDisc(ctx, x, y, r * 1.12, '225, 29, 72', 0.62 + Math.sin(time * 7.5) * 0.1);
    else softDisc(ctx, x, y, r * 1.06, heal ? '34, 197, 94' : '16, 20, 52', (heal ? 0.26 : 0.2) * (z.fade || 1));
    drawZonePicture(ctx, z, time, z.fade || (z.simplified ? 0.5 : 0.95)); // fade: 함께하기의 학생 화면에서 정한 진하기
    if (isDanger) {
      const b = kind === 'paint' ? ['⚠️ 적 페인트', 'rgba(69, 10, 10, 0.9)', '#fde047'] : ZONE_BADGE[hazardStyle(z)];
      drawBadge(ctx, x, y, b[0], b[1], b[2], '#fef08a');
    } else if (heal) {
      if (z.bud > 0) drawGardenBud(ctx, x, y, r, z.bud, time);
      ctx.globalAlpha = a * (z.simplified ? 0.6 : 0.9);
      if (z.bud > 0) drawBadge(ctx, x, y + 34, '🌸 곧 활짝!', 'rgba(112, 26, 70, 0.88)', '#f9a8d4', '#fce7f3');
      else drawBadge(ctx, x, y, '💚 회복 +HP', 'rgba(5, 46, 22, 0.84)', '#4ade80', '#86efac');
    }
    ctx.restore();
    return true;
  }

  // 꽃잎 한 장 (오른쪽을 향함)
  function petal(ctx, len, wide, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wide, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wide, 0, 0);
    ctx.fill();
  }

  // 꽃밭이 끝나기 직전: 꽃잎이 가운데로 모이며 꽃봉오리가 부푼다. p: 0..1
  function drawGardenBud(ctx, x, y, r, p, time) {
    ctx.save();
    ctx.translate(x, y);
    softDisc(ctx, 0, 0, r * (0.35 + p * 0.35), '253, 224, 71', 0.25 + p * 0.45);
    for (let i = 0; i < 14; i++) {
      const k = (p * 1.7 + i * 0.137) % 1;
      const a = i * 2.4 + k * 2.2;
      const d = r * (1 - k) * 0.95;
      ctx.save();
      ctx.translate(Math.cos(a) * d, Math.sin(a) * d);
      ctx.rotate(a + time * 3);
      petal(ctx, 15, 6, i % 2 ? '#fbcfe8' : '#f472b6');
      ctx.restore();
    }
    const s = (14 + p * 26) * (1 + Math.sin(time * 16) * 0.05 * (1 + p));
    ctx.translate(0, -4);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(-Math.PI / 2 + (i - 2) * 0.34);
      petal(ctx, s * 1.35, s * 0.46, i % 2 ? '#f9a8d4' : '#ec4899');
      ctx.restore();
    }
    ctx.restore();
  }

  // 스플래시가 내려앉을 곳: 물웅덩이 그림자와 통통 튀는 화살표. o: { x, y, mine, foe }
  function drawLandingMark(ctx, o, time) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.globalAlpha = o.mine || o.foe ? 1 : 0.45;
    softDisc(ctx, 0, 6, 46, o.foe ? '225, 29, 72' : '2, 132, 199', 0.75);
    ctx.strokeStyle = o.foe ? '#fecdd3' : '#e0f2fe';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const k = (time * 1.6 + i * 0.5) % 1;
      ctx.globalAlpha = (o.mine || o.foe ? 0.9 : 0.4) * (1 - k);
      ctx.beginPath(); ctx.ellipse(0, 6, 10 + k * 28, 5 + k * 13, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (o.mine) {
      ctx.globalAlpha = 1;
      ctx.translate(0, -16 - Math.abs(Math.sin(time * 9)) * 8);
      ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(11, -12); ctx.lineTo(0, 4); ctx.closePath(); ctx.stroke(); ctx.fill();
    }
    ctx.restore();
  }

  function drawTexturedZone(ctx, z, time) {
    const { x, y, radius: r, kind, alpha } = z;
    const seed = (x * 0.017 + y * 0.023) % 6.28;
    const isDanger = kind === 'hazard' || (kind === 'paint' && z.team === 'red');
    const Sprites = window.Starlight.Sprites;
    const clampedA = Math.max(0, Math.min(1, alpha));

    if (drawPictureZone(ctx, z, time, isDanger, clampedA)) return;
    // 여기부터는 그림을 못 불러왔을 때 쓰는 예전 도형

    // 1) 아군 스킬 영역(회복 꽃밭 / 아군 페인트): 좌하 아군 링(0,1)을 투명도 0.5 이하로 천천히 회전!
    if (!isDanger) {
      const ringAlpha = (z.simplified ? 0.5 : 0.62) * clampedA;
      ctx.save();
      shadeDisc(ctx, x, y, r, (kind === 'heal_garden' ? 0.24 : 0.34) * clampedA);
      ctx.globalAlpha = (z.simplified ? 0.2 : 0.26) * clampedA;
      ctx.fillStyle = kind === 'heal_garden' ? '#22c55e' : (z.color || '#38bdf8');
      ctx.beginPath();
      ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const drewRing = Sprites && Sprites.drawVfxCell(ctx, 0, 1, x, y, r * 2.16, time * 0.45 + seed, ringAlpha);
      if (!drewRing) {
        ctx.save();
        ctx.globalAlpha = ringAlpha;
        ctx.strokeStyle = kind === 'heal_garden' ? '#4ade80' : '#38bdf8';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      if (kind === 'heal_garden') {
        // 떠오르는 '+' 치유 반짝임 (가벼운 4개 루프)
        ctx.save();
        ctx.fillStyle = '#dcfce7';
        ctx.font = '900 16px ' + GF;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 4; i++) {
          const ph = (time * 0.85 + i * 0.25) % 1;
          const px = x + Math.cos(seed + i * 1.6) * r * 0.48;
          const py = y + Math.sin(seed + i * 1.6) * r * 0.38 - ph * 16;
          ctx.globalAlpha = (1 - ph) * 0.72 * clampedA;
          ctx.fillText('+', px, py);
        }
        ctx.globalAlpha = clampedA * 0.88;
        drawBadge(ctx, x, y, '💚 회복 +HP', 'rgba(5, 46, 22, 0.84)', '#4ade80', '#86efac');
        ctx.restore();
      } else if (!z.simplified) {
        ctx.save();
        ctx.globalAlpha = clampedA * 0.78;
        drawBadge(ctx, x, y, '🎨 아군 영역', 'rgba(12, 74, 110, 0.78)', '#38bdf8', '#bae6fd');
        ctx.restore();
      }
      return;
    }

    // 2) 보스 위험 장판(항상 아군 장판 위 레이어!): 속성 내부 질감 + 우하 보스 경고 링(1,1) 역회전·맥동!
    ctx.save();
    ctx.globalAlpha = clampedA;
    if (isDanger) {
      const style = z.style || (z.icon === '🔥' ? 'lava' : (z.icon === '❄️' ? 'frost' : (z.icon === '💧' ? 'slime' : (z.icon === '🐉' ? 'dragon' : 'storm'))));

      if (style === 'lava') {
        // 🔥 화산 용암 지대: 검은 화산암 크러스트 + 붉은 마그마 균열 + 활활 타오르는 불꽃 + 불티!
        organicBlobPath(ctx, x, y, r, 7, 0.06, seed);
        const grad = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
        grad.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
        grad.addColorStop(0.55, 'rgba(220, 38, 38, 0.58)');
        grad.addColorStop(1, 'rgba(69, 10, 10, 0.72)');
        ctx.fillStyle = grad;
        ctx.fill();

        // 갈라진 마그마 균열선
        ctx.save();
        organicBlobPath(ctx, x, y, r, 7, 0.06, seed);
        ctx.clip();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 2.6;
        for (let i = 0; i < 6; i++) {
          const a = seed + (Math.PI * 2 * i) / 6;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a + 0.18) * r * 0.48, y + Math.sin(a + 0.18) * r * 0.48);
          ctx.lineTo(x + Math.cos(a - 0.12) * r * 0.95, y + Math.sin(a - 0.12) * r * 0.95);
          ctx.stroke();
        }
        ctx.restore();

        // 테두리 (화염 오렌지-레드)
        organicBlobPath(ctx, x, y, r, 7, 0.06, seed);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4.5;
        ctx.stroke();

        // 활활 타오르는 애니메이션 불꽃 7개!
        for (let i = 0; i < 7; i++) {
          const a = seed + i * 0.95;
          const dist = i === 0 ? 0 : r * (0.35 + (i % 3) * 0.17);
          const fx = x + Math.cos(a) * dist;
          const fy = y + Math.sin(a) * dist + 6;
          const flick = Math.sin(time * 14 + i * 2.1);
          const fh = 20 + flick * 7;
          const fw = 9 + (i % 2) * 3;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.fillStyle = 'rgba(249, 115, 22, 0.88)';
          ctx.beginPath();
          ctx.moveTo(-fw, 0);
          ctx.quadraticCurveTo(-fw * 0.7, -fh * 0.55, flick * 3.5, -fh);
          ctx.quadraticCurveTo(fw * 0.7, -fh * 0.55, fw, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(-fw * 0.48, 0);
          ctx.quadraticCurveTo(0, -fh * 0.45, flick * 2, -fh * 0.65);
          ctx.quadraticCurveTo(fw * 0.4, -fh * 0.35, fw * 0.48, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 날아오르는 불티(Ember)
        for (let i = 0; i < 5; i++) {
          const ph = (time * 1.1 + i * 0.21) % 1;
          const ex = x + Math.cos(seed + i * 1.4) * r * 0.6 + Math.sin(time * 6 + i) * 6;
          const ey = y + Math.sin(seed + i * 1.4) * r * 0.4 - ph * 34;
          ctx.fillStyle = '#fde047';
          ctx.globalAlpha = (1 - ph) * alpha;
          ctx.beginPath();
          ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = alpha;
        drawBadge(ctx, x, y + 6, '🔥 용암 위험', 'rgba(69, 10, 10, 0.9)', '#fb923c', '#fef08a');
      } else if (style === 'frost') {
        // ❄️ 빙결 빙판 지대: 각진 얼음 결정 다각형 + 유리빛 빙판 광택 + 균열 + 회전 눈꽃!
        crystalPolyPath(ctx, x, y, r, 8, seed);
        const grad = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r);
        grad.addColorStop(0, 'rgba(224, 242, 254, 0.65)');
        grad.addColorStop(0.55, 'rgba(34, 211, 238, 0.42)');
        grad.addColorStop(1, 'rgba(14, 116, 144, 0.56)');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.save();
        crystalPolyPath(ctx, x, y, r, 8, seed);
        ctx.clip();
        // 빙판 대각선 유리 광택
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.moveTo(x - r, y - r * 0.2);
        ctx.lineTo(x + r * 0.2, y - r);
        ctx.lineTo(x + r * 0.55, y - r);
        ctx.lineTo(x - r, y + r * 0.25);
        ctx.closePath();
        ctx.fill();

        // 서리 결정 균열선
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = seed + (Math.PI * i) / 3;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
          ctx.stroke();
        }
        ctx.restore();

        // 위험 빨강 + 얼음 시안 이중 결정 테두리
        crystalPolyPath(ctx, x, y, r, 8, seed);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        crystalPolyPath(ctx, x, y, r - 5, 8, seed);
        ctx.strokeStyle = '#a5f3fc';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 반짝이는 눈꽃 4개
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const a = seed + i * 1.57 + time * 0.4;
          const sx = x + Math.cos(a) * r * 0.54;
          const sy = y + Math.sin(a) * r * 0.54;
          for (let k = 0; k < 3; k++) {
            const ka = time * 1.2 + (Math.PI * k) / 3;
            ctx.beginPath();
            ctx.moveTo(sx - Math.cos(ka) * 8, sy - Math.sin(ka) * 8);
            ctx.lineTo(sx + Math.cos(ka) * 8, sy + Math.sin(ka) * 8);
            ctx.stroke();
          }
        }
        drawBadge(ctx, x, y, '❄️ 빙판 위험', 'rgba(12, 74, 110, 0.92)', '#fb7185', '#fef08a');
      } else if (style === 'slime') {
        // 💧 슬라임 점액 늪: 꿈틀거리는 아메바 외곽 + 보글보글 터지는 거품!
        organicBlobPath(ctx, x, y, r, 6, 0.09, seed + time * 1.6, time * 2.2);
        const grad = ctx.createRadialGradient(x - r * 0.15, y - r * 0.15, r * 0.1, x, y, r);
        grad.addColorStop(0, 'rgba(244, 63, 94, 0.58)');
        grad.addColorStop(0.65, 'rgba(190, 18, 60, 0.48)');
        grad.addColorStop(1, 'rgba(136, 19, 55, 0.62)');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 4.5;
        ctx.stroke();

        // 끈적한 광택 하이라이트 + 보글보글 솟아 터지는 방울 6개
        for (let i = 0; i < 6; i++) {
          const ph = (time * 0.85 + i * 0.17) % 1;
          const a = seed + i * 1.05;
          const bx = x + Math.cos(a) * r * (0.28 + (i % 3) * 0.18);
          const by = y + Math.sin(a) * r * (0.28 + (i % 3) * 0.18);
          const br = ph < 0.82 ? (4 + ph * 11) : (13 + (ph - 0.82) * 28);
          ctx.save();
          ctx.globalAlpha = (ph < 0.82 ? 0.85 : (1 - (ph - 0.82) / 0.18)) * alpha;
          if (ph < 0.82) {
            ctx.fillStyle = 'rgba(253, 164, 175, 0.52)';
            ctx.strokeStyle = '#fecdd3';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.25, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.restore();
        }
        drawBadge(ctx, x, y, '💧 점액 위험', 'rgba(76, 5, 25, 0.9)', '#fb7185', '#fef08a');
      } else if (style === 'dragon') {
        // 🐉 별빛 암흑 소용돌이: 회전하는 우주 성운 나선 팔 + 블랙홀 코어!
        const grad = ctx.createRadialGradient(x, y, 6, x, y, r);
        grad.addColorStop(0, 'rgba(15, 7, 36, 0.88)');
        grad.addColorStop(0.55, 'rgba(126, 34, 206, 0.54)');
        grad.addColorStop(1, 'rgba(225, 29, 72, 0.35)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

        // 4가닥 회전 소용돌이 나선
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-time * 2.1);
        for (let arm = 0; arm < 4; arm++) {
          ctx.rotate(Math.PI / 2);
          ctx.strokeStyle = arm % 2 === 0 ? 'rgba(250, 204, 21, 0.72)' : 'rgba(244, 63, 94, 0.75)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          for (let s = 0; s <= 12; s++) {
            const t = s / 12;
            const ang = t * 2.1;
            const rad = t * r * 0.92;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();

        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
        drawBadge(ctx, x, y, '🐉 암흑 위험', 'rgba(59, 7, 100, 0.92)', '#facc15', '#fef08a');
      } else {
        // ⚡ 번개 감전 지대 (storm 및 적 위험 기본): 지직거리는 고압 전기 아크!
        const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
        grad.addColorStop(0, 'rgba(30, 27, 75, 0.65)');
        grad.addColorStop(0.7, 'rgba(220, 38, 38, 0.42)');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0.22)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

        // 지직거리는 라이브 전기 아크 4줄기!
        const tick = Math.floor(time * 16);
        for (let i = 0; i < 4; i++) {
          const a1 = seed + i * 1.57 + Math.sin(tick * 1.7 + i) * 0.5;
          const a2 = a1 + 1.8 + Math.cos(tick * 1.3 + i) * 0.4;
          const sx = x + Math.cos(a1) * r * 0.85;
          const sy = y + Math.sin(a1) * r * 0.85;
          const ex = x + Math.cos(a2) * r * 0.85;
          const ey = y + Math.sin(a2) * r * 0.85;
          ctx.strokeStyle = i % 2 === 0 ? '#fde047' : '#38bdf8';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          for (let s = 1; s < 5; s++) {
            const t = s / 5;
            const jx = (Math.sin(tick * 5 + s * 3 + i) * 12);
            const jy = (Math.cos(tick * 4 + s * 2 + i) * 12);
            ctx.lineTo(sx + (ex - sx) * t + jx, sy + (ey - sy) * t + jy);
          }
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }

        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
        drawBadge(ctx, x, y, z.kind === 'paint' ? '⚠️ 적 페인트' : '⚡ 감전 위험', 'rgba(69, 10, 10, 0.9)', '#fde047', '#fef08a');
      }
      // 보스 지속 위험 장판 외곽에 vfx_sheet 우하 경고 링(1,1) 역회전 + 맥동 오버레이!
      const dangerPulse = 1 + Math.sin(time * 7.5 + seed) * 0.035;
      if (Sprites) {
        Sprites.drawVfxCell(ctx, 1, 1, x, y, r * 2.18 * dangerPulse, -time * 1.1 + seed, clampedA * 0.86);
      }
    }

    ctx.restore();
  }

  // =====================================================================
  // 1-B. 보스 위험 예고 장판 (아군 장판보다 항상 위 레이어!)
  // 우하 경고 링(1,1) 역회전 + 맥동 + 발동 직전 안쪽 붉은 원(chargeRatio) 차오름!
  // =====================================================================
  function drawBossWarningTelegraph(ctx, tg, time) {
    const r = tg.radius;
    const chargeRatio = Math.max(0, Math.min(1, tg.chargeRatio || 0));
    const pulse = 1 + Math.sin(time * 14) * (0.03 + chargeRatio * 0.045);
    const Sprites = window.Starlight.Sprites;

    ctx.save();
    // 1) 어두운 위험 영역 바탕
    ctx.fillStyle = chargeRatio > 0.78 ? 'rgba(220, 38, 38, 0.28)' : 'rgba(127, 29, 29, 0.22)';
    ctx.beginPath();
    ctx.arc(tg.x, tg.y, r, 0, Math.PI * 2);
    ctx.fill();

    // 2) 발동 직전 안쪽 붉은 원(chargeRatio) 부드럽게 차오름!
    ctx.fillStyle = chargeRatio > 0.78
      ? `rgba(239, 68, 68, ${0.42 + chargeRatio * 0.28})`
      : `rgba(239, 68, 68, ${0.24 + chargeRatio * 0.34})`;
    ctx.beginPath();
    ctx.arc(tg.x, tg.y, Math.max(4, r * chargeRatio), 0, Math.PI * 2);
    ctx.fill();

    // 안쪽 차오름 경계 링
    ctx.strokeStyle = chargeRatio > 0.78 ? '#fef08a' : 'rgba(254, 202, 202, 0.85)';
    ctx.lineWidth = chargeRatio > 0.78 ? 3.5 : 2;
    ctx.beginPath();
    ctx.arc(tg.x, tg.y, Math.max(4, r * chargeRatio), 0, Math.PI * 2);
    ctx.stroke();

    // 3) vfx_sheet.png 우하 보스 경고 링(1,1) 역회전 + 맥동!
    const drewRing = Sprites && Sprites.drawVfxCell(
      ctx, 1, 1, tg.x, tg.y,
      r * 2.22 * pulse,
      -time * (1.8 + chargeRatio * 1.4),
      0.78 + chargeRatio * 0.22
    );
    if (!drewRing) {
      ctx.strokeStyle = chargeRatio > 0.78 ? '#fef08a' : '#ef4444';
      ctx.lineWidth = chargeRatio > 0.78 ? 4.5 : 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, r * pulse, -time * 2.2, -time * 2.2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4) 중앙 위험 아이콘
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 22px ' + GF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tg.icon || '⚡', tg.x, tg.y);
    ctx.restore();
  }

  // =====================================================================
  // 1-A. 픽셀 효과 그림판 (assets/vfx/pixelfx). 그림을 못 불러오면 예전 도형 효과가 대신 나온다.
  // w·h: 한 컷 크기, px·py: 효과의 중심, cols: 한 줄의 컷 수, frames: 색 하나의 컷 수
  // =====================================================================
  const PIXEL_FX = {
    hit: { w: 104, h: 68, px: 24, py: 35, cols: 19, frames: 8, fps: 20 },      // 총알 명중 (캐릭터 6색)
    crit: { w: 158, h: 124, px: 63, py: 62, cols: 12, frames: 17, fps: 20 },   // 궁극기 명중
    pick: { w: 74, h: 81, px: 34, py: 48, cols: 27, frames: 20, fps: 20 },     // 아이템 먹기 (초록·금·파랑·빨강)
    poof: { w: 82, h: 81, px: 38, py: 45, cols: 24, frames: 26, fps: 20 },     // 쓰러진 뒤 연기
    beam: { w: 110, h: 158, px: 55, py: 136, cols: 18, frames: 16, fps: 20 },  // 부활 빛기둥 (파랑·빨강)
    bloom: { w: 224, h: 114, px: 112, py: 73, cols: 9, frames: 34, fps: 24 }   // 블룸 궁극기 (반지름 104 기준)
  };
  const HIT_VARIANT = {
    splash: 0, spark: 1, bloom: 2, dash: 3, popo: 4, volt: 5, nabi: 0, snow: 0, luna: 4, '#e0e7ff': 4, '#818cf8': 4,
    '#bae6fd': 0, '#fef08a': 1, '#fbcfe8': 2, '#a7f3d0': 3, '#ddd6fe': 4, '#fed7aa': 5, '#4ade80': 3, '#cbd5e1': 0, '#e2e8f0': 0, '#e3efff': 0
  };
  const PICK_VARIANT = { '#4ade80': 0, '#facc15': 1, '#fde047': 1, '#38bdf8': 2, '#fb7185': 3 };
  const POOF_AT = 0.75; // 쓰러지고 나서 연기가 터지는 때(초)
  const SPAWN_IN_SEC = 0.8;

  function pixelFxSheet(key) {
    const S = window.Starlight.Sprites;
    return S && S.getPixelFx ? S.getPixelFx(key) : null;
  }

  function pixelFxDur(key) {
    return PIXEL_FX[key].frames / PIXEL_FX[key].fps;
  }

  // 그림이 있으면 그 효과의 길이, 없으면 예전 효과의 길이
  function fxLife(key, oldLife) {
    return pixelFxSheet(key) ? pixelFxDur(key) : oldLife;
  }

  // t초 때의 컷을 그린다. angle은 오른쪽을 0으로 한 방향이고, 왼쪽을 볼 때는 위아래가 뒤집히지 않게 한다.
  function drawPixelFx(ctx, key, variant, t, x, y, scale, alpha = 1, angle = 0) {
    const sheet = pixelFxSheet(key);
    if (!sheet) return false;
    const m = PIXEL_FX[key];
    const f = Math.floor(t * m.fps);
    if (f < 0 || f >= m.frames || alpha <= 0) return true;
    const n = variant * m.frames + f;
    ctx.save();
    ctx.translate(x, y);
    if (angle) {
      ctx.rotate(angle);
      if (Math.cos(angle) < 0) ctx.scale(1, -1);
    }
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, (n % m.cols) * m.w, Math.floor(n / m.cols) * m.h, m.w, m.h, -m.px * scale, -m.py * scale, m.w * scale, m.h * scale);
    ctx.restore();
    return true;
  }

  // 명중 효과 하나. dir은 총알이 날아간 방향, ch는 쏜 캐릭터
  function makeHitSpark({ x, y, dir, ch, color, size, alphaMult }) {
    const life = fxLife('hit', 0.2);
    return {
      x, y, angle: Math.random() * Math.PI * 2, dir, color, size, alphaMult,
      variant: HIT_VARIANT[ch] ?? HIT_VARIANT[color] ?? 1, life, maxLife: life
    };
  }

  function makePickBurst(x, y, color, alphaMult) {
    const life = pixelFxDur('pick');
    return { kind: 'pick_burst', x, y, color, alphaMult, life, maxLife: life };
  }

  // 부활: 빛기둥 속에서 발부터 나타난다. drawBody는 캐릭터를 그리는 함수
  function drawSpawnIn(ctx, t, team, x, y, drawBody) {
    const footY = y + 21;
    if (!drawPixelFx(ctx, 'beam', team === 'red' ? 1 : 0, t, x, footY, 1.5)) return drawBody();
    const k = Math.max(0, Math.min(1, (t - 0.05) / 0.475));
    if (k >= 1) return drawBody();
    const shown = 69 * 0.5 * (1 - Math.cos(Math.PI * k)) + 4;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 60, footY - shown, 120, shown + 24);
    ctx.clip();
    drawBody();
    ctx.restore();
  }

  function fallDur() {
    return pixelFxSheet('poof') ? POOF_AT + pixelFxDur('poof') : 1.7;
  }

  // =====================================================================
  // 1-C. vfx_sheet.png 좌상(0,0) 타격 스파크 (0.2초간 랜덤 각도 확대·페이드아웃!)
  // =====================================================================
  function drawVfxHitSpark(ctx, sp) {
    if (sp.dir !== undefined && drawPixelFx(ctx, 'hit', sp.variant, sp.maxLife - sp.life, sp.x, sp.y, (sp.size || 26) > 30 ? 1.8 : 1.45, sp.alphaMult ?? 1, sp.dir)) return;
    const prog = 1 - Math.max(0, sp.life / Math.max(0.01, sp.maxLife));
    const scale = 0.55 + prog * 0.88;
    const alpha = Math.max(0, 1 - prog) * (sp.alphaMult ?? 1);
    const sz = (sp.size || 32) * 2.25 * scale;
    const Sprites = window.Starlight.Sprites;

    if (Sprites && Sprites.drawVfxCell(ctx, 0, 0, sp.x, sp.y, sz, sp.angle || 0, alpha)) {
      return;
    }
    // 로딩 전 경량 폴백
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.angle || 0);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = sp.color || '#fde047';
    starPath(ctx, 0, 0, 4, sp.size || 24, (sp.size || 24) * 0.24);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    starPath(ctx, 0, 0, 4, (sp.size || 24) * 0.62, (sp.size || 24) * 0.16);
    ctx.fill();
    ctx.restore();
  }

  // =====================================================================
  // 1-D. vfx_sheet.png 우상(1,0) 번개 이펙트 (번개 공격·패턴 적중 시!)
  // =====================================================================
  function drawVfxLightning(ctx, lt) {
    const prog = 1 - Math.max(0, lt.life / Math.max(0.01, lt.maxLife));
    const scale = 0.65 + prog * 0.68;
    const alpha = Math.max(0, 1 - prog * prog) * (lt.alphaMult ?? 1);
    const sz = (lt.size || 78) * scale;
    const Sprites = window.Starlight.Sprites;

    if (Sprites && Sprites.drawVfxCell(ctx, 1, 0, lt.x, lt.y, sz, lt.angle || 0, alpha)) {
      return;
    }
    ctx.save();
    ctx.translate(lt.x, lt.y);
    ctx.rotate(lt.angle || 0);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#38bdf8';
    starPath(ctx, 0, 0, 6, sz * 0.48, sz * 0.14);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    starPath(ctx, 0, 0, 6, sz * 0.3, sz * 0.08);
    ctx.fill();
    ctx.restore();
  }

  // =====================================================================
  // 1-E. 3~6단계 보스 2페이즈(HP 50% 이하) 발밑 반투명 오라 원 (무블러 경량 렌더!)
  // =====================================================================
  function drawBossPhase2Aura(ctx, radius, aura, time) {
    if (!aura) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.2);
    const outerR = radius + 24 + pulse * 10;
    const innerR = radius + 10 + (1 - pulse) * 6;
    ctx.save();
    // 바깥 반투명 오라 원
    ctx.fillStyle = aura.outer || 'rgba(249, 115, 22, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.42, outerR * 1.12, outerR * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
    // 안쪽 밝은 열기/에너지 코어 원
    ctx.fillStyle = aura.inner || 'rgba(253, 224, 71, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.42, innerR * 1.05, innerR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    // 회전 맥동 오라 테두리 링
    ctx.strokeStyle = aura.ring || 'rgba(251, 146, 60, 0.78)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.42, outerR * 1.12, outerR * 0.54, 0, time * 2.2, time * 2.2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // =====================================================================
  // 2. 탄환 이징 스쿼시-스트레치 + 속도감 꼬리 트레일 + 10종 고유 형태
  // p: { x, y, angle, radius, color, glow, shape, isEnemy, alpha, prog, trail, simplified }
  // =====================================================================
  // 톱니바퀴 모양 (바깥 반지름 r, 이 n개)
  function gearPath(ctx, r, n) {
    const step = (Math.PI * 2) / n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = i * step;
      ctx.arc(0, 0, r, a, a + step * 0.42);
      ctx.arc(0, 0, r * 0.74, a + step * 0.55, a + step * 0.88);
    }
    ctx.closePath();
  }

  // 로봇 그림 한 칸. 발이 (0, 13)쯤에 오도록 그린다
  function drawRobotBody(ctx, size, firing, flash) {
    const S = window.Starlight.Sprites;
    const img = S && S.getRobot ? S.getRobot(flash) : null;
    if (img) {
      const cell = (img.naturalHeight || img.height);
      ctx.drawImage(img, firing ? cell : 0, 0, cell, cell, -size * 0.42, -size * 0.62, size, size);
    } else {
      ctx.fillStyle = flash ? '#ffffff' : '#e2e8f0';
      ctx.beginPath(); ctx.arc(0, -4, size * 0.36, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ===== 볼트의 로봇 '너트' (혼자 하기·함께하기 공용) =====
  // o: { x, y, left(왼쪽을 보는지), fire(방금 쏘았으면 0보다 큼), flash, age(선 뒤 흐른 시간), hp, life(남은 비율 0~1), ring(바닥 고리 색), mine }
  // 곧 터질 너트 둘레의 위험 표시. o: { x, y, t(남은 초), foe(내가 다치는지), alpha }
  function drawRobotWarning(ctx, o, time) {
    const { count, radius } = window.Starlight.Supers.NUT;
    const p = 1 - Math.max(0, Math.min(1, o.t / count));
    const pulse = 0.5 + 0.5 * Math.sin(time * (8 + p * 14));
    ctx.save();
    ctx.globalAlpha = o.alpha ?? 1;
    shadeDisc(ctx, o.x, o.y, radius, 0.24);
    ctx.fillStyle = o.foe ? 'rgba(239, 68, 68, 0.34)' : 'rgba(251, 146, 60, 0.3)';
    ctx.beginPath(); ctx.arc(o.x, o.y, radius * p, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = o.foe ? '#ef4444' : '#fb923c';
    ctx.lineWidth = 3 + pulse * 2;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath(); ctx.arc(o.x, o.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawRobot(ctx, o, time) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath(); ctx.ellipse(0, 14, 20, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 14, 23, 11, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = o.ring; ctx.lineWidth = o.mine ? 3.4 : 2.6; ctx.stroke();

    // 내려앉으며 통통, 서 있을 때는 숨 쉬듯, 쏠 때는 뒤로 움찔
    const land = o.age < 0.32 ? Math.sin((o.age / 0.32) * Math.PI) * 0.26 : 0;
    const hum = Math.sin(time * 5 + o.x) * 0.02;
    const kick = o.fire > 0 ? 3.5 : 0;
    const boom = o.boom > 0 ? 1 - o.boom / window.Starlight.Supers.NUT.count : -1; // 폭발 준비가 얼마나 됐는지
    const swell = boom >= 0 ? (0.5 + 0.5 * Math.sin(time * (10 + boom * 22))) * (0.08 + boom * 0.2) : 0;
    ctx.save();
    ctx.translate(boom >= 0 ? Math.sin(time * 60) * (0.6 + boom * 2) : 0, 0);
    ctx.scale(o.left ? -1 : 1, 1);
    ctx.translate(-kick, 14);
    ctx.scale(1 + land + hum + swell, 1 - land - hum + swell);
    ctx.translate(0, -14);
    drawRobotBody(ctx, 48, o.fire > 0, false);
    if (o.flash > 0) { ctx.globalAlpha = 0.8; drawRobotBody(ctx, 48, o.fire > 0, true); }
    else if (swell > 0.06 + boom * 0.1) { ctx.globalAlpha = 0.55; drawRobotBody(ctx, 48, o.fire > 0, true); }
    ctx.restore();
    ctx.globalAlpha = 1;

    // 체력 막대와 남은 시간 막대
    const w = 34;
    const y = -40;
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, -w / 2 - 1.5, y - 1.5, w + 3, 10, 3); ctx.fill();
    ctx.fillStyle = o.mine ? '#22c55e' : o.ring;
    ctx.fillRect(-w / 2, y, w * Math.max(0, Math.min(1, o.hp)), 4.5);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-w / 2, y + 5.5, w * Math.max(0, Math.min(1, o.life)), 1.8);
    if (boom >= 0) {
      // 3, 2, 1: 숫자가 바뀔 때마다 크게 튀어나온다
      const f = 1 - (Math.ceil(o.boom) - o.boom);
      const s = 1 + Math.max(0, f - 0.7) * 2.2;
      ctx.translate(0, y - 22);
      ctx.scale(s, s);
      itemLabel(ctx, String(Math.ceil(o.boom)), 0, 34, o.boom <= 1 ? '#f87171' : '#fde047');
    }
    ctx.restore();
  }

  // =====================================================================
  // 별빛 난사 · 피버 별 (혼자 하기·함께하기 공용)
  // =====================================================================
  function itemLabel(ctx, text, y, size, fill) {
    ctx.font = `900 ${size}px ${GF}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4; ctx.strokeText(text, 0, y);
    ctx.fillStyle = fill; ctx.fillText(text, 0, y);
  }

  // 가운데가 밝고 바깥으로 사라지는 금빛 빛살. 한 번만 그려 두고 돌려 쓴다
  let sunburst = null;
  function drawSunburst(ctx, radius, rot, alpha) {
    if (!sunburst) {
      sunburst = document.createElement('canvas');
      sunburst.width = sunburst.height = 256;
      const g = sunburst.getContext('2d');
      const soft = g.createRadialGradient(128, 128, 6, 128, 128, 128);
      soft.addColorStop(0, 'rgba(255, 214, 90, 0.95)'); soft.addColorStop(0.45, 'rgba(255, 170, 40, 0.42)'); soft.addColorStop(1, 'rgba(255, 140, 20, 0)');
      g.fillStyle = soft; g.fillRect(0, 0, 256, 256);
      const ray = g.createRadialGradient(128, 128, 10, 128, 128, 128);
      ray.addColorStop(0, 'rgba(255, 240, 180, 0.9)'); ray.addColorStop(0.6, 'rgba(255, 205, 80, 0.55)'); ray.addColorStop(1, 'rgba(255, 180, 50, 0)');
      g.fillStyle = ray;
      for (let k = 0; k < 9; k++) {
        const a = (Math.PI * 2 * k) / 9;
        g.beginPath(); g.moveTo(128, 128);
        g.lineTo(128 + Math.cos(a - 0.17) * 128, 128 + Math.sin(a - 0.17) * 128);
        g.lineTo(128 + Math.cos(a + 0.17) * 128, 128 + Math.sin(a + 0.17) * 128);
        g.fill();
      }
    }
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(rot);
    ctx.drawImage(sunburst, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }

  // 작은 지도에 피버 별이 떨어질 자리
  function drawMinimapLanding(ctx, x, y, time) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fde047';
    ctx.beginPath(); ctx.arc(x, y, 5 + 4 * (0.5 + 0.5 * Math.sin(time * 6)), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  // 바닥에 놓인 별빛 난사: 꼬리를 끌며 날아가는 별 세 개
  function drawBlitzItem(ctx, x, y, time) {
    const bob = Math.sin(time * 4.4 + x * 0.05) * 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath(); ctx.ellipse(0, 17, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -8 + bob);
    drawSunburst(ctx, 46, time * 0.9, 0.85);
    ctx.fillStyle = '#7c2d12'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(-3, -4, 16, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(-0.5);
    ctx.lineJoin = 'round';
    for (const [sx, sy, r] of [[-3, -10, 5], [-3, 10, 5], [5, 0, 9]]) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath(); ctx.moveTo(sx, sy - r * 0.6); ctx.lineTo(sx - r * 2, sy); ctx.lineTo(sx, sy + r * 0.6); ctx.closePath(); ctx.fill();
      starPath(ctx, sx, sy, 5, r, r * 0.5);
      ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.fillStyle = '#fffbeb'; ctx.fill();
    }
    ctx.rotate(0.5);
    itemLabel(ctx, '별빛 난사', 38 - bob, 14, '#fef08a');
    ctx.restore();
  }

  const FEVER_COLORS = ['#fb7185', '#fb923c', '#fde047', '#4ade80', '#38bdf8', '#a78bfa'];

  // 가운데에 떨어진 피버 별: 무지개 고리와 빛기둥을 두른 큰 별
  function drawFeverItem(ctx, x, y, time) {
    const bob = Math.sin(time * 3.6) * 6;
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255, 170, 40, 0.2)';
    ctx.beginPath(); ctx.moveTo(-30, 14); ctx.lineTo(-46, -210); ctx.lineTo(46, -210); ctx.lineTo(30, 14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-15, 14); ctx.lineTo(-23, -210); ctx.lineTo(23, -210); ctx.lineTo(15, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.3)';
    ctx.beginPath(); ctx.ellipse(0, 18, 46, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -18 + bob);
    drawSunburst(ctx, 88, time * 0.7, 1);
    ctx.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const a = time * 1.6 + (Math.PI * 2 * i) / 6;
      ctx.strokeStyle = FEVER_COLORS[i];
      ctx.beginPath(); ctx.arc(0, 0, 37, a, a + Math.PI / 3 + 0.03); ctx.stroke();
    }
    const s = 1 + Math.sin(time * 6) * 0.05;
    ctx.scale(s, s);
    ctx.rotate(Math.sin(time * 2.2) * 0.14);
    ctx.lineJoin = 'round';
    starPath(ctx, 0, 0, 5, 31, 15.5);
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = '#fbbf24'; ctx.fill();
    starPath(ctx, -1.5, -3, 5, 20, 10);
    ctx.fillStyle = '#fef9c3'; ctx.fill();
    ctx.rotate(-Math.sin(time * 2.2) * 0.14);
    itemLabel(ctx, '피버 별', 54, 19, '#fef9c3');
    ctx.restore();
  }

  // 피버 별이 떨어질 자리: 줄어드는 고리와 남은 초
  function drawFeverLanding(ctx, x, y, left, time) {
    const sec = Math.ceil(left);
    const q = sec - left; // 이번 1초에서 흐른 비율
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255, 170, 40, 0.32)';
    ctx.beginPath(); ctx.ellipse(0, 0, 58, 40, 0, 0, Math.PI * 2); ctx.fill();
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -time * 40;
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, 58, 40, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1 - q * 0.7;
    ctx.strokeStyle = '#fffbeb'; ctx.lineWidth = 4;
    const k = 1.9 - q * 0.9;
    ctx.beginPath(); ctx.ellipse(0, 0, 58 * k, 40 * k, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    itemLabel(ctx, String(sec), 0, 40, '#fef08a');
    ctx.restore();
  }

  // 별빛 난사 중인 캐릭터를 두르는 빛. (0, 0)이 몸 가운데. left가 1초 아래면 옅어진다
  function drawBlitzAura(ctx, r, time, left, mine) {
    const a = Math.min(1, 0.35 + left * 0.65) * (mine ? 1 : 0.85);
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(0, -4);
    drawSunburst(ctx, r + 34, time * 2.4, 0.9);
    ctx.strokeStyle = '#fff7cc'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, r + 13 + Math.sin(time * 9) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const t = time * 5 + (Math.PI * 2 * i) / 3;
      starPath(ctx, Math.cos(t) * (r + 18), Math.sin(t) * (r + 18) * 0.62, 5, 7, 3.4);
      ctx.fillStyle = '#fffbeb'; ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // 내가 별빛 난사 중일 때 화면 가장자리에 두르는 금빛 테두리
  function drawBlitzFrame(ctx, width, height, left, time) {
    const a = Math.min(1, left) * (0.8 + 0.2 * Math.sin(time * 8));
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, c] of [[52, 'rgba(255, 140, 20, 0.1)'], [36, 'rgba(255, 150, 30, 0.12)'], [22, 'rgba(255, 170, 40, 0.18)'], [10, 'rgba(255, 215, 110, 0.6)']]) {
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.strokeRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // 스파크 궁극기: 휘두르는 별빛 레이저
  // b: { x, y, angle, len, age(켜진 뒤 초), fade(꺼지는 중이면 1→0), isEnemy, alpha }
  function drawBeam(ctx, b, time) {
    const { start, radius } = window.Starlight.Supers.BEAM;
    const len = b.len - start;
    if (len < 6) return;
    const open = Math.min(1, (b.age ?? 1) / 0.1) * (b.fade ?? 1);
    if (open <= 0.02) return;
    const r = radius * (0.35 + 0.65 * open) * (1 + Math.sin(time * 46) * 0.06);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.translate(start, 0);
    ctx.globalAlpha = b.alpha ?? 1;
    // 밝은 바닥에서도 또렷하게 보이도록 깔아 주는 그림자
    ctx.fillStyle = 'rgba(16, 20, 52, 0.34)';
    roundRect(ctx, 4, -r * 1.25, len, r * 2.5, r * 1.2); ctx.fill();
    // 바깥 빛 → 금색 몸통 → 하얀 심지
    ctx.fillStyle = b.isEnemy ? 'rgba(244, 63, 94, 0.62)' : 'rgba(245, 158, 11, 0.55)';
    roundRect(ctx, 0, -r * 1.12, len + 6, r * 2.24, r * 1.1); ctx.fill();
    ctx.fillStyle = b.isEnemy ? '#fb923c' : '#facc15';
    roundRect(ctx, 0, -r * 0.74, len + 3, r * 1.48, r * 0.74); ctx.fill();
    ctx.fillStyle = '#fffbeb';
    roundRect(ctx, 0, -r * 0.36, len, r * 0.72, r * 0.36); ctx.fill();
    // 몸통을 감고 흐르는 줄 두 가닥
    ctx.lineWidth = 3;
    for (let h = 0; h < 2; h++) {
      ctx.strokeStyle = h === 0 ? '#fef9c3' : (b.isEnemy ? '#fda4af' : '#7dd3fc');
      ctx.beginPath();
      for (let d = 0; d <= len; d += 14) {
        const y = Math.sin(d * 0.045 - time * 30 + h * Math.PI) * r * 0.92;
        if (d === 0) ctx.moveTo(d, y); else ctx.lineTo(d, y);
      }
      ctx.stroke();
    }
    // 앞으로 날아가는 별
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const d = ((time * 900 + i * len / 4) % len);
      starPath(ctx, d, Math.sin(i * 2.3 + time * 9) * r * 0.5, 4, r * 0.5, r * 0.14);
      ctx.fill();
    }
    // 쏘는 곳과 닿는 끝의 불꽃
    ctx.save();
    ctx.rotate(time * 5);
    ctx.fillStyle = '#fef08a';
    starPath(ctx, 0, 0, 8, r * 1.25, r * 0.62); ctx.fill();
    ctx.restore();
    ctx.translate(len, 0);
    ctx.rotate(-time * 9);
    ctx.fillStyle = b.isEnemy ? '#fda4af' : '#fde047';
    starPath(ctx, 0, 0, 7, r * (1.7 + Math.sin(time * 38) * 0.25), r * 0.72); ctx.fill();
    ctx.fillStyle = '#ffffff';
    starPath(ctx, 0, 0, 7, r * 0.95, r * 0.42); ctx.fill();
    ctx.restore();
  }

  // ⛄ 눈꽃의 눈덩이: 굴러가는 하얀 공과 뒤로 흩날리는 눈가루. 밝은 바닥에서도 보이게 짙은 테두리를 두른다
  function drawSnowball(ctx, p, r, alpha, time) {
    ctx.save();
    ctx.globalAlpha = p.simplified ? 0.5 : alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#4f7fb0'; ctx.lineWidth = 1.2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.arc(-r - i * 7, Math.sin(i * 2.4 + time * 20) * r * 0.42, 3.8 - i * 0.8, 0, Math.PI * 2); ctx.stroke(); ctx.fill();
    }
    ctx.rotate(time * 11);
    ctx.fillStyle = p.isEnemy ? '#b91c1c' : '#2f5f96';
    ctx.beginPath(); ctx.arc(0, 0, r + 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a9c8f0'; ctx.lineWidth = r * 0.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.74, 0.4, 2.3); ctx.stroke();
    ctx.fillStyle = '#a9c8f0';
    ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.3, r * 0.15, 0, Math.PI * 2); ctx.arc(r * 0.3, -r * 0.18, r * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 초승달 모양 (오른쪽이 볼록하다)
  function moonPath(ctx, r) {
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.quadraticCurveTo(r * 0.62, 0, Math.cos(Math.PI * 0.62) * r, -Math.sin(Math.PI * 0.62) * r);
    ctx.closePath();
  }

  // 🌙 루나의 탄환 그림 두 장. 바닥에서 또렷하도록 테두리를 둘러 한 번만 만들어 둔다 (우리 편 남색, 상대 편 빨강)
  const LUNA_ART = {
    shot: { src: 'assets/sprites/fx/luna_shot.webp', cx: 242, cy: 40, o: 5 }, // cx, cy: 맞는 자리(그림 안의 점)
    meteor: { src: 'assets/sprites/fx/luna_meteor.webp', cx: 340, cy: 81, o: 6 }
  };
  function lunaArt(kind, foe) {
    const a = LUNA_ART[kind];
    if (!a.img) { a.img = new Image(); a.img.src = a.src; a.cv = {}; }
    const key = foe ? 'foe' : 'ours';
    if (a.cv[key]) return a.cv[key];
    if (!a.img.complete || !a.img.naturalWidth) return null;
    const w = a.img.naturalWidth, h = a.img.naturalHeight, o = a.o;
    const mask = document.createElement('canvas');
    mask.width = w; mask.height = h;
    const m = mask.getContext('2d');
    m.drawImage(a.img, 0, 0);
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = foe ? '#e11d48' : '#2a2670';
    m.fillRect(0, 0, w, h);
    const cv = document.createElement('canvas');
    cv.width = w + o * 2; cv.height = h + o * 2;
    const c = cv.getContext('2d');
    c.globalAlpha = 0.5;
    for (let i = 0; i < 16; i++) c.drawImage(mask, o + Math.cos(i * Math.PI / 8) * o * 0.8, o + Math.sin(i * Math.PI / 8) * o * 0.8);
    c.globalAlpha = 1;
    c.drawImage(a.img, o, o);
    a.cv[key] = { cv, x: -(a.cx + o), y: -(a.cy + o), w: cv.width, h: cv.height };
    return a.cv[key];
  }

  // 루나의 저격탄: 초승달 로켓 화살. 멀리 날아갈수록 크고 환해진다
  function drawMoonShot(ctx, p, r, prog, alpha, time) {
    const art = lunaArt('shot', p.isEnemy);
    if (!art) return;
    const k = (0.44 + 0.22 * prog) * (r / 9.5);
    const base = p.simplified ? 0.5 : alpha;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (!p.simplified) {
      ctx.globalAlpha = base * (0.12 + 0.4 * prog);
      ctx.fillStyle = p.isEnemy ? '#fecdd3' : '#bae6fd';
      ctx.beginPath(); ctx.ellipse(4, 0, 34 * k + 14, 24 * k + 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = base;
    ctx.scale(k * (1 + Math.sin(time * 40) * 0.025), k);
    ctx.drawImage(art.cv, art.x, art.y);
    ctx.restore();
  }

  // 🌙 루나의 유성: 벽도 뚫고 가는 커다란 별과 불꽃 같은 꼬리
  function drawMeteor(ctx, p, r, alpha, time) {
    const art = lunaArt('meteor', p.isEnemy);
    if (!art) return;
    const k = 0.62 * (r / 24);
    const base = p.simplified ? 0.62 : alpha;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    // 뒤에 남는 빛줄기
    const tail = (w, l, c, a) => { ctx.globalAlpha = base * a; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-20, -w); ctx.lineTo(-l, Math.sin(time * 30) * 4); ctx.lineTo(-20, w); ctx.closePath(); ctx.fill(); };
    tail(r * 1.1, 330, p.isEnemy ? '#be123c' : '#4338ca', 0.45);
    tail(r * 0.6, 290, p.isEnemy ? '#fda4af' : '#a5f3fc', 0.6);
    ctx.globalAlpha = base;
    ctx.fillStyle = '#fff7c2';
    for (let i = 0; i < 6; i++) {
      const t = (time * 2.4 + i / 6) % 1;
      starPath(ctx, -60 - t * 240, Math.sin(i * 2.6) * r * (0.7 + t * 0.6), 4, 9 * (1 - t) + 1, 3 * (1 - t) + 0.4); ctx.fill();
    }
    ctx.scale(k * (1 + Math.sin(time * 36) * 0.02), k * (1 + Math.sin(time * 29) * 0.03));
    ctx.drawImage(art.cv, art.x, art.y);
    ctx.restore();
  }

  // 유성이 날아갈 길: 끝으로 갈수록 가늘어지는 달빛과 끝의 초승달
  function drawLunaLane(ctx, o, time) {
    const len = o.len;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.globalAlpha *= o.alpha ?? 1;
    const beam = (w, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(22, -w); ctx.lineTo(len, -w * 0.45); ctx.lineTo(len, w * 0.45); ctx.lineTo(22, w); ctx.closePath(); ctx.fill(); };
    beam(17, 'rgba(24, 20, 70, 0.42)');
    beam(12, o.foe ? 'rgba(251, 113, 133, 0.55)' : 'rgba(147, 197, 253, 0.6)');
    beam(3.5, '#ecfeff');
    ctx.fillStyle = '#fff7c2';
    for (let d = 40 + ((time * 420) % 90); d < len - 30; d += 90) { starPath(ctx, d, 0, 4, 10, 4); ctx.fill(); }
    ctx.translate(len, 0);
    ctx.lineJoin = 'round';
    moonPath(ctx, 17 + Math.sin(time * 18) * 1.5);
    ctx.strokeStyle = o.foe ? '#9f1239' : '#312e81'; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.fill();
    ctx.restore();
  }

  // ===== 눈꽃의 이글루 =====
  // 벽돌 무늬와 금은 한 번만 그려 두고 다시 쓴다. crack: 금 간 정도 0~2
  const iglooArts = new Map();
  function iglooDome(c, R) {
    c.beginPath();
    c.moveTo(-R, 0);
    c.bezierCurveTo(-R, -R * 1.62, R, -R * 1.62, R, 0);
    c.ellipse(0, 0, R, R * 0.7, 0, 0, Math.PI);
    c.closePath();
  }
  function iglooArt(foe, crack) {
    const key = `${foe ? 1 : 0}${crack}`;
    if (iglooArts.has(key)) return iglooArts.get(key);
    const R = window.Starlight.Supers.SNOW.radius;
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.ceil(R * 2 + 24) * 2;
    const c = cv.getContext('2d');
    c.scale(2, 2);
    c.translate(R + 12, R * 1.22 + 10);
    // 안에 있는 사람이 보이게 가운데는 맑고 가장자리로 갈수록 하얗다
    iglooDome(c, R);
    const g = c.createRadialGradient(0, -R * 0.18, R * 0.35, 0, -R * 0.18, R * 1.12);
    const tint = foe ? '255, 214, 222' : '214, 234, 255';
    g.addColorStop(0, `rgba(${tint}, 0.12)`);
    g.addColorStop(0.62, `rgba(${tint}, 0.42)`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
    c.fillStyle = g; c.fill();
    c.save();
    c.clip();
    // 눈 벽돌: 가로줄은 둥글게 휘고 세로줄은 꼭대기로 모인다
    c.strokeStyle = foe ? 'rgba(178, 72, 96, 0.5)' : 'rgba(62, 112, 168, 0.5)';
    c.lineWidth = 2;
    const rows = [0.7, 0.42, 0.1, -0.24, -0.58, -0.92];
    const half = (y) => (y > 0 ? Math.sqrt(Math.max(0, 1 - (y / 0.7) ** 2)) : Math.sqrt(Math.max(0, 1 - (y / 1.215) ** 2))) * R;
    for (let i = 1; i < rows.length; i++) {
      const w = half(rows[i]);
      c.beginPath(); c.ellipse(0, rows[i] * R - R * 0.1, w * 1.02, R * 0.17, 0, 0.05, Math.PI - 0.05); c.stroke();
    }
    for (let i = 0; i + 1 < rows.length; i++) {
      const a = half(rows[i] - 0.05), b = half(rows[i + 1]);
      for (let k = -3; k <= 3; k++) {
        const u = (k + (i % 2 ? 0.5 : 0)) / 3.3;
        if (Math.abs(u) > 0.98) continue;
        const dip = Math.sqrt(1 - u * u) * R * 0.17 - R * 0.1;
        c.beginPath(); c.moveTo(u * a, rows[i] * R + dip); c.lineTo(u * b, rows[i + 1] * R + dip); c.stroke();
      }
    }
    // 빛나는 왼쪽 위
    c.strokeStyle = 'rgba(255, 255, 255, 0.95)'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.ellipse(0, 0, R * 0.8, R * 0.98, 0, Math.PI * 1.14, Math.PI * 1.34); c.stroke();
    // 금
    c.lineJoin = 'round';
    const cracks = [[[-0.62, -0.72], [-0.42, -0.5], [-0.52, -0.3], [-0.3, -0.12]], [[0.66, -0.55], [0.44, -0.42], [0.5, -0.18], [0.3, 0.02], [0.42, 0.2]], [[0.05, -1.15], [0.12, -0.9], [-0.05, -0.74], [0.1, -0.55]], [[-0.85, 0.1], [-0.6, 0.12], [-0.48, 0.32], [-0.2, 0.36]]];
    for (const line of cracks.slice(0, crack * 2)) {
      c.beginPath(); line.forEach(([x, y]) => c.lineTo(x * R, y * R));
      c.strokeStyle = 'rgba(255, 255, 255, 0.9)'; c.lineWidth = 6; c.stroke();
      c.strokeStyle = foe ? '#8f2f48' : '#2c5585'; c.lineWidth = 2.6; c.stroke();
    }
    c.restore();
    iglooDome(c, R);
    c.strokeStyle = 'rgba(255, 255, 255, 0.9)'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = foe ? '#c2415f' : '#3a70a8'; c.lineWidth = 3.2; c.stroke();
    const art = { cv, ox: R + 12, oy: R * 1.22 + 10 };
    iglooArts.set(key, art);
    return art;
  }

  // 이글루가 깔고 앉은 눈밭 (캐릭터 아래에 그린다)
  function drawIglooFloor(ctx, o) {
    const R = window.Starlight.Supers.SNOW.radius * Math.min(1, 0.4 + (o.age / 0.22) * 0.6);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(20, 34, 66, 0.28)';
    ctx.beginPath(); ctx.ellipse(0, R * 0.08, R * 1.08, R * 0.76, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(240, 248, 255, 0.82)';
    ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // o: { x, y, age(초), hp(0~1), left(남은 시간, 초), flash, foe, mine }
  function drawIgloo(ctx, o, time) {
    const S = window.Starlight.Supers.SNOW;
    const q = Math.min(1, o.age / S.rise);
    const k = q < 1 ? q * (1 + 0.42 * Math.sin(q * Math.PI)) : 1;
    const art = iglooArt(o.foe, o.hp < 0.34 ? 2 : o.hp < 0.67 ? 1 : 0);
    const melt = o.left < 1.2 ? 0.55 + 0.45 * Math.abs(Math.sin(time * 9)) : 1; // 곧 사라질 때는 깜빡인다
    ctx.save();
    ctx.translate(o.x + (o.flash > 0 ? Math.sin(time * 90) * 2.6 : 0), o.y);
    ctx.scale(1 + (1 - Math.min(1, k)) * 0.15, k);
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * melt;
    ctx.drawImage(art.cv, -art.ox, -art.oy, art.cv.width / 2, art.cv.height / 2);
    if (o.flash > 0) {
      iglooDome(ctx, S.radius);
      ctx.globalAlpha = base * Math.min(0.55, o.flash * 5);
      ctx.fillStyle = '#ffffff'; ctx.fill();
    }
    ctx.globalAlpha = base;
    ctx.restore();
    // 남은 힘 막대
    const w = 74, y = o.y - S.radius * 1.22 - 16;
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, o.x - w / 2 - 2, y - 2, w + 4, 11, 4); ctx.fill();
    ctx.fillStyle = o.foe ? '#fb7185' : '#8fd8ff';
    roundRect(ctx, o.x - w / 2, y, w * Math.max(0.03, Math.min(1, o.hp)), 7, 3); ctx.fill();
  }

  function drawStyledProjectile(ctx, p, time) {
    const r = p.radius || 9;
    const prog = p.prog ?? 0.4;
    const shape = p.shape || 'orb';
    const baseAlpha = p.alpha ?? 1;

    // 바닥 그림자: 밝은 바닥에서도 날아가는 총알이 떠 보이게 한다
    if (shape !== 'laser') {
      ctx.fillStyle = `rgba(16, 20, 52, ${0.42 * Math.min(1, baseAlpha * 1.6)})`;
      ctx.beginPath();
      ctx.ellipse(p.x + 1, p.y + r * 0.7 + 3, r * 1.35, r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (shape === 'snowball') { drawSnowball(ctx, p, r, baseAlpha, time); return; }
    if (shape === 'crescent_snipe') { drawMoonShot(ctx, p, r, prog, baseAlpha, time); return; }
    if (shape === 'meteor_pierce') { drawMeteor(ctx, p, r, baseAlpha, time); return; }

    // 30명 난전 최적화: 다른 동료의 일반 탄막은 투명도 0.35 + 초경량 2-콜 단순 도형으로 렌더!
    if (p.simplified && !p.isEnemy && shape !== 'laser') {
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.glow || p.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.52);
      ctx.lineTo(-r * 2.1, 0);
      ctx.lineTo(0, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.1, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.globalAlpha = baseAlpha;

    // 1) 매끄러운 유선형 모션 트레일(꼬리 잔상) — 부드러운 2중 테이퍼드 꼬리로 비행감 극대화!
    if (p.trail && p.trail.length >= 2) {
      for (let i = 1; i < p.trail.length; i++) {
        const t = i / p.trail.length;
        ctx.strokeStyle = p.glow || p.color;
        ctx.globalAlpha = baseAlpha * t * t * 0.42;
        ctx.lineWidth = Math.max(2.2, r * 1.55 * t);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = baseAlpha * t * t * 0.24;
        ctx.lineWidth = Math.max(1.2, r * 0.62 * t);
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
    } else {
      const tailLen = shape === 'laser' ? 64 : (shape.startsWith('boss_') ? r * 3.8 : r * 3.4);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = baseAlpha * 0.6;
      ctx.fillStyle = p.glow || p.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.quadraticCurveTo(-tailLen * 0.55, -r * 0.28, -tailLen, 0);
      ctx.quadraticCurveTo(-tailLen * 0.55, r * 0.28, 0, r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = baseAlpha * 0.42;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.34);
      ctx.lineTo(-tailLen * 0.68, 0);
      ctx.lineTo(0, r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.globalAlpha = baseAlpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // 2) 발사 직후 탄성 스트레치 이징 (Pop-in Squash & Stretch!)
    const pop = prog < 0.16 ? (1 - prog / 0.16) : 0;
    const stretchX = 1 + pop * 0.42;
    const stretchY = 1 - pop * 0.26;
    ctx.scale(stretchX, stretchY);

    if (shape === 'laser') {
      // ✨ 스파크 궁극기: 초거대 별빛 메가 캐논! (이중 회전 나선 에너지 + 백열 코어 + 별빛 충격원뿔!)
      const len = 148;
      // 바깥쪽 거대 오라 + 후방 충격 원뿔
      const auraGrad = ctx.createLinearGradient(-len * 0.72, 0, len * 0.45, 0);
      auraGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      auraGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.52)');
      auraGrad.addColorStop(1, 'rgba(254, 240, 138, 0.92)');
      ctx.fillStyle = auraGrad;
      roundRect(ctx, -len * 0.72, -r * 1.45, len * 1.18, r * 2.9, r * 1.45);
      ctx.fill();

      // 충격파 원뿔 링 2개
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(len * 0.1, 0, r * 0.45, r * 1.45, 0, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-len * 0.18, 0, r * 0.38, r * 1.15, 0, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();

      // 이중 회전 에너지 나선(Helix)
      for (let h = 0; h < 2; h++) {
        ctx.strokeStyle = h === 0 ? '#fef08a' : '#38bdf8';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let s = 0; s <= 14; s++) {
          const t = s / 14;
          const hx = -len * 0.65 + t * (len * 1.02);
          const hy = Math.sin(t * Math.PI * 3.2 - time * 26 + h * Math.PI) * r * 0.95;
          if (s === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
        }
        ctx.stroke();
      }

      // 주 황금 빔 바디 & 눈부신 백열 코어 창
      ctx.fillStyle = p.color;
      roundRect(ctx, -len * 0.58, -r * 0.75, len * 0.96, r * 1.5, r * 0.75);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(len * 0.48, 0);
      ctx.lineTo(len * 0.15, -r * 0.58);
      ctx.lineTo(-len * 0.52, 0);
      ctx.lineTo(len * 0.15, r * 0.58);
      ctx.closePath();
      ctx.fill();

      // 선두 별빛 십자 섬광!
      ctx.fillStyle = '#ffffff';
      starPath(ctx, len * 0.34, 0, 4, r * 1.25, r * 0.25);
      ctx.fill();
    } else if (shape === 'droplet') {
      // 💧 스플래시: 날렵한 물방울 탄환 + 광택
      ctx.fillStyle = p.glow;
      ctx.beginPath();
      ctx.moveTo(r * 1.55, 0);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.15, -r * 1.2, 0);
      ctx.quadraticCurveTo(r * 0.2, r * 1.15, r * 1.55, 0);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.quadraticCurveTo(r * 0.1, -r * 0.85, -r * 0.9, 0);
      ctx.quadraticCurveTo(r * 0.1, r * 0.85, r * 1.25, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(r * 0.2, -r * 0.22, r * 0.42, r * 0.18, -0.2, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'star') {
      // ⭐ 스파크: 고속 회전 별빛 수리검!
      ctx.rotate(time * 14);
      ctx.fillStyle = p.glow;
      starPath(ctx, 0, 0, 5, r + 4.5, (r + 4.5) * 0.46);
      ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; // 노란 모래 위에서도 보이게
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = p.color;
      starPath(ctx, 0, 0, 5, r + 0.5, (r + 0.5) * 0.46);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'petal') {
      // 🌸 블룸: 빙글빙글 흩날리는 벚꽃잎!
      ctx.rotate(Math.sin(time * 12) * 0.45);
      ctx.fillStyle = p.glow;
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.bezierCurveTo(r * 0.5, -r * 0.95, -r * 0.9, -r * 0.65, -r * 1.1, 0);
      ctx.bezierCurveTo(-r * 0.9, r * 0.65, r * 0.5, r * 0.95, r * 1.2, 0);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(r * 0.95, 0);
      ctx.bezierCurveTo(r * 0.4, -r * 0.68, -r * 0.7, -r * 0.45, -r * 0.85, 0);
      ctx.bezierCurveTo(-r * 0.7, r * 0.45, r * 0.4, r * 0.68, r * 0.95, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(r * 0.25, 0, r * 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'crescent') {
      // 💨 대시: 날카로운 바람 초승달 검기!
      ctx.strokeStyle = p.glow;
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-4, 0, r * 1.05, -1.15, 1.15); ctx.stroke();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(-4, 0, r * 1.05, -1.1, 1.1); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(-2, 0, r * 1.05, -0.7, 0.7); ctx.stroke();
    } else if (shape === 'gear') {
      // 🔧 볼트: 빙글빙글 도는 톱니바퀴!
      ctx.rotate(time * 13);
      gearPath(ctx, r + 2.5, 8);
      ctx.fillStyle = '#7c2d12';
      ctx.fill();
      gearPath(ctx, r + 0.5, 8);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = p.glow;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'bolt') {
      // 🤖 로봇 너트: 하늘색 전기 탄
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.45, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(r * 0.25, 0, r * 0.8, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'boss_storm') {
      // ⚡ 번개 대왕 탄환: 지직거리는 번개 화살!
      const jitter = Math.sin(time * 42 + p.x) * 3.5;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 1.5, 0); ctx.lineTo(-r * 0.3, -jitter - 4); ctx.lineTo(r * 0.4, jitter + 4); ctx.lineTo(r * 1.6, 0);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (shape === 'boss_frost') {
      // ❄️ 얼음 예티 탄환: 날카로운 고드름 얼음 창!
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(r * 1.8, 0); ctx.lineTo(-r * 0.3, -r * 0.95); ctx.lineTo(-r * 1.4, 0); ctx.lineTo(-r * 0.3, r * 0.95);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(r * 1.55, 0); ctx.lineTo(-r * 0.25, -r * 0.72); ctx.lineTo(-r * 1.15, 0); ctx.lineTo(-r * 0.25, r * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ecfeff';
      ctx.beginPath();
      ctx.moveTo(r * 1.4, 0); ctx.lineTo(-r * 0.1, -r * 0.32); ctx.lineTo(-r * 0.7, 0); ctx.lineTo(-r * 0.1, r * 0.32);
      ctx.closePath(); ctx.fill();
    } else if (shape === 'boss_lava') {
      // 🔥 용암 골렘 탄환: 불꽃 꼬리 활활 타는 화염구(파이어볼)!
      const fl = Math.sin(time * 28 + p.y) * 4;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.quadraticCurveTo(0, -r * 1.35, -r * 2.1, fl * 0.6);
      ctx.quadraticCurveTo(0, r * 1.35, r * 1.2, 0);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.95, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(r * 0.3, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'boss_dragon') {
      // 🐉 별빛 드래곤 탄환: 회전하는 암흑-황금 성운 표창!
      ctx.rotate(time * 11);
      ctx.fillStyle = '#dc2626';
      starPath(ctx, 0, 0, 4, r * 1.45, r * 0.55);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      starPath(ctx, 0, 0, 4, r * 1.15, r * 0.42);
      ctx.fill();
      ctx.fillStyle = '#581c87';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'boss_giant') {
      // 🔨 천둥 거신 탄환: 금테를 두른 하늘빛 번개 구슬
      const s = r * (1 + Math.sin(time * 22 + p.x) * 0.08);
      for (const [c, k] of [['#dc2626', 1.42], ['#facc15', 1.18], ['#38bdf8', 0.94]]) {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(0, 0, s * k, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (const [a, b] of [[0.2, -0.8], [-0.5, 0.12], [-0.06, 0.12], [-0.2, 0.8], [0.5, -0.12], [0.06, -0.12]]) ctx.lineTo(a * r, b * r);
      ctx.closePath(); ctx.fill();
    } else if (shape === 'boss_slime') {
      // ☁️ 슬라임 보스 탄환: 출렁이는 젤리 슬라임 방울!
      const sq = 1 + Math.sin(time * 18 + p.x) * 0.14;
      ctx.scale(sq, 2 - sq);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.25, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.color || '#38bdf8';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.98, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(r * 0.25, -r * 0.28, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else {
      // 기본 폴백 (적 탄환 강조 외곽선 포함)
      if (p.isEnemy) {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.58)';
        ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = p.glow || '#fff';
      ctx.beginPath(); ctx.arc(0, 0, r + 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.color || '#fff';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  // =====================================================================
  // 3. 투척체(포포 페인트 풍선 / 블룸 치유 화분) 부드러운 포물선 + 탄성 찌그러짐
  // =====================================================================
  // ===== 포포 궁극기의 물감 =====
  // 포포의 보라색 하나로 맞추고 다른 그림처럼 짙은 테두리를 두른다 (무지개색은 배경에서 붕 떠 보였다)
  const PAINT = { ink: '#2a1458', deep: '#5b21b6', main: '#8b46ea', lite: '#c79bff', shine: '#f6edff' };

  // 울퉁불퉁한 물감 덩어리. bump: 튀어나온 정도, n: 튀어나온 곳의 수
  function paintBlob(ctx, r, n, bump, spin) {
    ctx.beginPath();
    for (let i = 0; i <= n * 8; i++) {
      const a = (i / (n * 8)) * Math.PI * 2;
      const lobe = Math.pow(0.5 + 0.5 * Math.cos(a * n), 1.05) * (0.7 + 0.3 * Math.sin(Math.round(a * n / (Math.PI * 2)) % n * 2.3 + 1));
      const d = r * (1 - bump + bump * 1.5 * lobe);
      ctx.lineTo(Math.cos(a + spin) * d, Math.sin(a + spin) * d);
    }
    ctx.closePath();
  }

  // 날아가는 물감 방울. ang: 날아가는 방향. 왕풍선은 왕관이 늘 위에 오게 세워 둔다
  function drawPaintDrop(ctx, r, time, ang, king) {
    const wob = Math.sin(time * 13) * 0.06;
    if (king) ang = 0;
    ctx.save();
    ctx.rotate(ang);
    ctx.scale(1.08 + wob, 1 - wob);
    ctx.lineJoin = 'round';
    const body = (k, ox, oy) => { // 뒤로 꼬리가 흐르는 방울
      const q = r * k;
      ctx.beginPath();
      if (king) { // 아래로 물감이 뚝뚝 흐르는 둥근 풍선
        ctx.arc(ox, oy, q, Math.PI * 0.86, Math.PI * 0.14);
        for (let i = 0; i < 4; i++) {
          const x1 = ox + q * (0.9 - i * 0.45), x2 = x1 - q * 0.45, low = oy + q * (1.02 + (i % 2 ? 0.17 : 0.03) + 0.05 * Math.sin(time * 9 + i * 1.9));
          ctx.bezierCurveTo(x1, low + q * 0.12, x2, low + q * 0.12, x2, oy + q * 0.78);
        }
        ctx.closePath();
        return;
      }
      ctx.arc(ox, oy, q, -1.9, 1.9);
      ctx.bezierCurveTo(ox - q * 0.9, oy + q * 1.02, ox - q * 1.15, oy + q * 0.42, ox - q * 1.65, oy + Math.sin(time * 17) * q * 0.16);
      ctx.bezierCurveTo(ox - q * 1.15, oy - q * 0.3, ox - q * 0.9, oy - q * 1.02, ox + Math.cos(-1.9) * q, oy + Math.sin(-1.9) * q);
      ctx.closePath();
    };
    body(1, 0, 0);
    ctx.strokeStyle = PAINT.ink; ctx.lineWidth = king ? 7 : 5; ctx.stroke();
    ctx.fillStyle = PAINT.deep; ctx.fill();
    ctx.rotate(-ang); ctx.translate(-r * 0.09, -r * 0.13); ctx.rotate(ang); // 빛은 늘 왼쪽 위에서 온다
    body(0.84, 0, 0); ctx.fillStyle = PAINT.main; ctx.fill();
    ctx.restore();
    ctx.fillStyle = PAINT.lite;
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.42, r * 0.27, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAINT.shine;
    ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.45, r * 0.2, r * 0.11, -0.7, 0, Math.PI * 2); ctx.fill();
    if (!king) return;
    // 왕관
    ctx.save();
    ctx.rotate(Math.sin(time * 5) * 0.12); ctx.translate(0, -r * 0.9);
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = PAINT.ink; ctx.fillStyle = '#f5b82e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, 0); ctx.lineTo(-r * 0.54, -r * 0.5); ctx.lineTo(-r * 0.24, -r * 0.26); ctx.lineTo(0, -r * 0.62);
    ctx.lineTo(r * 0.24, -r * 0.26); ctx.lineTo(r * 0.54, -r * 0.5); ctx.lineTo(r * 0.46, 0); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#ffe48a'; ctx.fillRect(-r * 0.4, -r * 0.13, r * 0.8, r * 0.07);
    ctx.restore();
  }

  // 바닥에 철퍽: 물감이 둥글게 퍼지고 방울이 솟았다 떨어진다
  function drawPaintSplat(ctx, R, prog, alpha, king) {
    const open = 1 - Math.pow(1 - Math.min(1, prog * 2.6), 3);
    const n = king ? 13 : 9, r = R * (0.3 + 0.78 * open);
    ctx.globalAlpha = alpha;
    paintBlob(ctx, r, n, 0.19, 0.2);
    ctx.lineJoin = 'round'; ctx.lineWidth = king ? 9 : 6; ctx.strokeStyle = PAINT.ink; ctx.stroke();
    ctx.fillStyle = PAINT.deep; ctx.fill();
    ctx.save(); ctx.translate(-r * 0.03, -r * 0.05);
    paintBlob(ctx, r * 0.88, n, 0.19, 0.2); ctx.fillStyle = PAINT.main; ctx.fill();
    ctx.restore();
    ctx.globalAlpha = alpha * Math.max(0, 1 - prog * 1.7); // 가운데가 밝게 터졌다가 가라앉는다
    ctx.fillStyle = PAINT.lite; paintBlob(ctx, r * 0.66, n, 0.22, 0.5); ctx.fill();
    ctx.fillStyle = PAINT.shine; paintBlob(ctx, r * 0.42, n, 0.24, 0.9); ctx.fill();
    ctx.globalAlpha = alpha;
    const m = king ? 20 : 10;
    for (const pass of [0, 1, 2]) {
      ctx.fillStyle = pass === 0 ? PAINT.ink : pass === 1 ? PAINT.main : PAINT.shine;
      ctx.beginPath();
      for (let i = 0; i < m; i++) {
        const a = (Math.PI * 2 * i) / m + 0.3 + (i % 3) * 0.12;
        const d = R * (0.3 + open * (0.62 + (i % 4) * 0.14));
        const up = Math.sin(Math.min(1, prog * 1.12) * Math.PI) * R * (0.42 + (i % 3) * 0.16);
        const s = R * (0.05 + (i % 3) * 0.022) * (1 - prog * 0.35);
        const cx = Math.cos(a) * d, cy = Math.sin(a) * d * 0.86 - up;
        const q = pass === 0 ? s + 3 : pass === 1 ? s : s * 0.34, o = pass === 2 ? s * 0.32 : 0;
        ctx.moveTo(cx - o + q, cy - o); ctx.arc(cx - o, cy - o, q, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  // 스플래시가 착지한 자리에서 솟는 물기둥. t: 0..1 (끝나면 geyser_burst로 쏟아진다)
  function drawGeyser(ctx, x, y, t, time) {
    const up = 1 - Math.pow(1 - Math.min(1, t * 1.5), 3);
    const h = 185 * up;
    const w = 34 + 10 * Math.sin(t * Math.PI);
    ctx.translate(x, y);
    softDisc(ctx, 0, 6, 74, '2, 132, 199', 0.7);
    const body = (k, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-w * k * 1.35, 8);
      for (let i = 1; i <= 6; i++) ctx.lineTo(-w * k * (1.1 - i * 0.05) + Math.sin(time * 26 + i * 1.7) * 4, 8 - (h * i) / 6);
      for (let i = 6; i >= 1; i--) ctx.lineTo(w * k * (1.1 - i * 0.05) + Math.sin(time * 26 + i * 1.7 + 2) * 4, 8 - (h * i) / 6);
      ctx.lineTo(w * k * 1.35, 8);
      ctx.closePath(); ctx.fill();
    };
    body(1, '#0369a1'); body(0.8, '#0ea5e9'); body(0.42, '#bae6fd');
    // 꼭대기와 바닥의 물거품
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      ctx.beginPath(); ctx.arc(-Math.cos(a) * w * 1.05, 6 - h - Math.sin(a) * 15 + Math.sin(time * 22 + i) * 3, 9 + (i % 3) * 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-Math.cos(a) * w * 1.6, 10 + Math.sin(a) * 9, 6 + (i % 2) * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#7dd3fc';
    for (let i = 0; i < 9; i++) {
      const k = (time * 2.1 + i * 0.21) % 1;
      const s = i % 2 ? 1 : -1;
      ctx.beginPath(); ctx.arc(s * (w + k * (38 + (i % 4) * 12)), -h - 18 + k * k * 95, 5.5 - k * 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawStyledLobbed(ctx, lb, time) {
    const t = Math.min(1, lb.p);
    // Ease-in-out 보간으로 포물선 비행의 묵직한 체공감 표현!
    const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const x = lb.sx + (lb.tx - lb.sx) * easeT;
    const y = lb.sy + (lb.ty - lb.sy) * easeT;
    const z = Math.sin(t * Math.PI) * lb.ah;

    ctx.save();
    if (lb.alphaMult !== undefined && lb.alphaMult < 1) ctx.globalAlpha = lb.alphaMult;
    if (lb.k === 'geyser') {
      drawGeyser(ctx, lb.tx, lb.ty, t, time);
      ctx.restore();
      return;
    }
    // 떨어질 자리에는 물감·꽃밭 그림이 자라난다 (둥근 테두리는 그리지 않는다)
    const isHeal = lb.k === 'heal_garden';
    const isRobot = lb.k === 'robot';
    if (!isRobot) {
      const art = isHeal ? 'garden' : 'paint';
      window.Starlight.ZoneArt.draw(ctx, art, isHeal ? 0 : PAINT_VARIANT[lb.c] || 0, 9, 0, lb.tx, lb.ty, lb.r * (0.3 + 0.7 * t), 0.38);
    }

    // 분리된 바닥 그림자
    const sScale = Math.max(0.42, 1 - z / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    const sw = lb.king ? 46 : 13;
    ctx.beginPath(); ctx.ellipse(x, y + 6, sw * sScale, sw * 0.46 * sScale, 0, 0, Math.PI * 2); ctx.fill();

    // 공중에서 회전하며 날아가는 풍선 / 치유 씨앗!
    ctx.translate(x, y - z);
    if (isRobot) {
      ctx.rotate((lb.tx < lb.sx ? -1 : 1) * t * Math.PI * 2);
      ctx.scale(lb.tx < lb.sx ? -1 : 1, 1);
      drawRobotBody(ctx, 48, false, false);
      ctx.restore();
      return;
    }
    if (lb.king || lb.c === '#a855f7' || lb.c === '#9333ea') { // 포포 궁극기
      const dx = (lb.tx - lb.sx) * (t < 0.5 ? 4 * t : 4 * (1 - t)), dy = (lb.ty - lb.sy) * (t < 0.5 ? 4 * t : 4 * (1 - t)) - Math.cos(t * Math.PI) * Math.PI * lb.ah;
      for (const pass of [0, 1]) { // 지나온 길에 흩어지는 작은 방울
        ctx.fillStyle = pass ? PAINT.main : PAINT.ink;
        ctx.beginPath();
        for (let i = 1; i <= 5; i++) {
          const u = Math.max(0, t - i * (lb.king ? 0.045 : 0.07)), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const q = (lb.king ? 17 : 6.5) * (1 - i * 0.15) + (pass ? 0 : 2.5), side = Math.sin(i * 2.6) * (lb.king ? 17 : 5);
          const px = lb.sx + (lb.tx - lb.sx) * e - x + side, py = lb.sy + (lb.ty - lb.sy) * e - Math.sin(u * Math.PI) * lb.ah - (y - z) + side * 0.5;
          if (u > 0) { ctx.moveTo(px + q, py); ctx.arc(px, py, q, 0, Math.PI * 2); }
        }
        ctx.fill();
      }
      drawPaintDrop(ctx, lb.king ? 42 + z / 14 : 15 + z / 34, time, Math.atan2(dy, dx), !!lb.king);
      ctx.restore();
      return;
    }
    ctx.rotate(time * 9);
    const stretch = 1 + Math.abs(Math.cos(t * Math.PI)) * 0.22;
    ctx.scale(stretch, 2 - stretch);
    const sz = 11 + z / 30;
    ctx.fillStyle = lb.c || (isHeal ? '#4ade80' : '#a855f7');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    if (isHeal) {
      // 치유 씨앗 꽃봉오리
      starPath(ctx, 0, 0, 5, sz * 1.15, sz * 0.6);
      ctx.fill(); ctx.stroke();
    } else {
      // 통통 튀는 페인트 풍선
      ctx.beginPath(); ctx.ellipse(0, 0, sz * 1.1, sz * 0.92, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(-sz * 0.3, -sz * 0.25, sz * 0.28, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // =====================================================================
  // 5. 궁극기 대형 시그니처 이펙트 (보스 격파 연출은 js/boss_finale.js)
  // fx: { kind, x, y, angle, radius, color, accent, life, maxLife, label }
  // =====================================================================
  function drawSuperEffect(ctx, fx, time) {
    const age = fx.maxLife - fx.life;
    const vis = fx.alphaMult ?? 1;
    if (fx.kind === 'pick_burst') {
      drawPixelFx(ctx, 'pick', PICK_VARIANT[fx.color] ?? 1, age, fx.x, fx.y, 1.6, vis);
      return;
    }
    if (fx.kind === 'super_impact' && drawPixelFx(ctx, 'crit', 0, age, fx.x, fx.y, 2.7 * (fx.radius || 128) / 128, vis, fx.angle || 0)) return;
    if (fx.kind === 'bloom_mandala' && drawPixelFx(ctx, 'bloom', 0, age, fx.x, fx.y + 12, (fx.radius || 150) / 104, vis)) return;
    const prog = 1 - Math.max(0, fx.life / Math.max(0.01, fx.maxLife));
    const easeOut = 1 - Math.pow(1 - prog, 3);
    const alpha = Math.max(0, 1 - prog) * (fx.alphaMult ?? 1);

    ctx.save();
    ctx.translate(fx.x, fx.y);

    if (fx.kind === 'cast_burst') {
      // ⚡ 모든 궁극기 발동 순간: 12각 황금 별빛 폭발 + 회전 필살 문양!
      const r = 24 + easeOut * 95;
      ctx.globalAlpha = alpha * 0.9;
      ctx.save();
      ctx.rotate(time * 5);
      ctx.fillStyle = fx.color || '#facc15';
      starPath(ctx, 0, 0, 10, r, r * 0.44);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      starPath(ctx, 0, 0, 10, r * 0.62, r * 0.22);
      ctx.fill();
      ctx.restore();

      // 외곽 회전 필살 링
      ctx.strokeStyle = fx.accent || '#fef08a';
      ctx.lineWidth = Math.max(2, 7 * alpha);
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, time * 7, time * 7 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (fx.kind === 'rod_swing') {
      // 🎣 나비의 휘두르기: 낚싯대 끝이 지나간 자리에 초승달 모양 바람이 남고, 앞쪽에 빨판이 달려간다
      const half = (window.Starlight.getCharacterById('nabi').aimSpread || 1.9) / 2;
      const sweep = Math.min(1, prog / 0.5);
      const head = -half + 2 * half * (1 - Math.pow(1 - sweep, 2));
      const tail = Math.max(-half, head - half * 1.5) + (prog > 0.5 ? (prog - 0.5) * 2 * half : 0);
      const R = fx.radius || 165;
      ctx.rotate(fx.angle || 0);
      if (Math.cos(fx.angle || 0) < 0) ctx.scale(1, -1); // 왼쪽을 볼 때도 위에서 아래로 휘두른다
      ctx.globalAlpha = (fx.alphaMult ?? 1) * (prog < 0.5 ? 1 : (1 - prog) * 2);
      if (head > tail) {
        const crescent = (outer, inner) => {
          ctx.beginPath();
          ctx.arc(0, 0, outer, tail, head);
          ctx.quadraticCurveTo(Math.cos((head + tail) / 2) * inner * 0.86, Math.sin((head + tail) / 2) * inner * 0.86, Math.cos(tail) * outer, Math.sin(tail) * outer);
          ctx.closePath();
        };
        crescent(R, R * 1.02); ctx.fillStyle = 'rgba(30, 41, 59, 0.5)'; ctx.fill();
        crescent(R - 3, R * 1.08); ctx.fillStyle = 'rgba(203, 213, 225, 0.9)'; ctx.fill();
        crescent(R - 6, R * 1.14); ctx.fillStyle = '#ffffff'; ctx.fill();
      }
      if (prog < 0.55) {
        const hx = Math.cos(head) * (R - 12), hy = Math.sin(head) * (R - 12);
        ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(Math.cos(head) * 34, Math.sin(head) * 34); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.6; ctx.stroke();
        suckerPath(ctx, hx, hy, head, 1.2);
      }
    } else if (fx.kind === 'moon_burst') {
      // 🌙 루나 궁극기: 유성을 쏘는 순간 별이 사방으로 튄다
      const R = (fx.radius || 80) * (0.35 + 0.8 * easeOut);
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      starPath(ctx, 0, 0, 8, R * (1 - prog * 0.5), R * 0.3 * (1 - prog));
      ctx.fillStyle = '#7dd3fc'; ctx.fill();
      starPath(ctx, 0, 0, 8, R * 0.6 * (1 - prog), R * 0.22 * (1 - prog));
      ctx.fillStyle = '#ffffff'; ctx.fill();
      for (let i = 0; i < 9; i++) {
        const a = (Math.PI * 2 * i) / 9 + 0.3;
        const d = R * (0.9 + (i % 3) * 0.22);
        starPath(ctx, Math.cos(a) * d, Math.sin(a) * d, 5, (11 + (i % 3) * 3) * (1 - prog * 0.7), 5 * (1 - prog * 0.7));
        ctx.strokeStyle = '#312e81'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = i % 2 ? '#fde047' : '#e0e7ff'; ctx.fill();
      }
    } else if (fx.kind === 'igloo_rise') {
      // ⛄ 눈꽃 궁극기: 눈보라가 빙 돌며 이글루가 솟는다
      const R = (fx.radius || 95) * (0.7 + 0.65 * easeOut);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 12 * (1 - prog) + 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, 6, R, R * 0.7, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + prog * 2.2;
        const s = (9 + (i % 3) * 3) * (1 - prog * 0.7);
        ctx.beginPath(); ctx.arc(Math.cos(a) * R, Math.sin(a) * R * 0.7 - Math.sin(prog * Math.PI) * (22 + (i % 4) * 14), s, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#5b8fc4'; ctx.fill(); ctx.stroke();
      }
    } else if (fx.kind === 'igloo_break') {
      // 이글루가 와르르 무너진다: 눈 벽돌이 튀어 오른다
      const R = fx.radius || 95;
      ctx.globalAlpha = Math.min(1, alpha * 1.8);
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 13; i++) {
        const a = (Math.PI * 2 * i) / 13 + 0.3;
        const d = R * (0.45 + easeOut * (0.5 + (i % 3) * 0.16));
        ctx.save();
        ctx.translate(Math.cos(a) * d, Math.sin(a) * d * 0.72 - R * 0.35 * (1 - prog) - Math.sin(prog * Math.PI) * (30 + (i % 4) * 13));
        ctx.rotate(prog * (i % 2 ? 7 : -6) + i);
        const s = 11 + (i % 3) * 4;
        roundRect(ctx, -s, -s * 0.62, s * 2, s * 1.24, 4);
        ctx.fillStyle = i % 3 ? '#ffffff' : '#cfe3fb'; ctx.strokeStyle = '#3a70a8'; ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    } else if (fx.kind === 'robot_land') {
      // 🔧 볼트 궁극기: 로봇이 쿵 내려앉으며 먼지 고리와 톱니바퀴가 튄다!
      const R = (fx.radius || 46) * (0.6 + 1.25 * easeOut);
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 9 * (1 - prog) + 1.5;
      ctx.beginPath(); ctx.ellipse(0, 12, R, R * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * (1 - prog) + 1;
      ctx.beginPath(); ctx.ellipse(0, 12, R * 0.72, R * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = Math.min(1, alpha * 1.5);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + 0.4;
        ctx.save();
        ctx.translate(Math.cos(a) * R * 1.05, Math.sin(a) * R * 0.62 - Math.sin(prog * Math.PI) * 26);
        ctx.rotate(time * 9 + i);
        gearPath(ctx, 8 + (i % 2) * 3, 7);
        ctx.fillStyle = i % 2 ? '#fbbf24' : '#94a3b8';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    } else if (fx.kind === 'tsunami_crown') {
      // 💧 스플래시 궁극기 착지: 8갈래 거대 쓰나미 물기둥 왕관 + 하얀 파도 거품!
      const maxR = (fx.radius || 135) * 1.18;
      const curR = maxR * (0.28 + 0.72 * easeOut);

      // 푸른 해일 바닥 소용돌이
      const wGrad = ctx.createRadialGradient(0, 0, curR * 0.2, 0, 0, curR);
      wGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      wGrad.addColorStop(0.62, `rgba(14, 165, 233, ${0.52 * alpha})`);
      wGrad.addColorStop(0.88, `rgba(224, 242, 254, ${0.85 * alpha})`);
      wGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = wGrad;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.fill();

      // 8개 솟구치는 파도 왕관 아치!
      const waveH = (1 - prog * 0.4) * 58 * Math.sin(Math.min(1, prog * 1.4) * Math.PI * 0.75);
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + 0.2;
        const wx = Math.cos(a) * curR * 0.72;
        const wy = Math.sin(a) * curR * 0.72;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(a);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(-12, -18);
        ctx.quadraticCurveTo(waveH * 0.9, -22, waveH * 1.1, 0);
        ctx.quadraticCurveTo(waveH * 0.9, 22, -12, 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(waveH * 0.75, 0, 9 * alpha + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (fx.kind === 'mega_cannon_muzzle') {
      // ✨ 스파크 궁극기 발사 포구 폭발: 거대 별빛 섬광 + 전방 광선 반동!
      ctx.rotate(fx.angle || 0);
      ctx.globalAlpha = alpha;
      const len = 120 + easeOut * 140;
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#fde047');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(len, -48 * alpha);
      ctx.lineTo(len * 1.15, 0);
      ctx.lineTo(len, 48 * alpha);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      starPath(ctx, 12, 0, 8, 52 * alpha + 12, 14 * alpha + 4);
      ctx.fill();
    } else if (fx.kind === 'bloom_mandala') {
      // 🌸 블룸 궁극기 만개: 거대 8겹 생명의 연꽃 만다라 + 치유 빛기둥!
      const maxR = (fx.radius || 150) * 1.1;
      const curR = maxR * (0.2 + 0.8 * easeOut);
      ctx.globalAlpha = alpha * 0.9;
      ctx.save();
      ctx.rotate(prog * 1.1);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 114, 182, 0.52)' : 'rgba(74, 222, 128, 0.48)';
        ctx.strokeStyle = '#fbcfe8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(curR * 0.55, -curR * 0.34, curR, 0);
        ctx.quadraticCurveTo(curR * 0.55, curR * 0.34, 0, 0);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#fef08a';
      starPath(ctx, 0, 0, 6, curR * 0.34, curR * 0.14);
      ctx.fill();
    } else if (fx.kind === 'wind_slashes') {
      // 💨 대시 궁극기: 하늘을 가르는 3연속 거대 질풍 참격(X·초승달 검기)!
      ctx.rotate(fx.angle || 0);
      ctx.globalAlpha = alpha;
      // 전방 소닉붐 충격 원뿔
      const sLen = 90 + easeOut * 165;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 8 * alpha + 2;
      ctx.beginPath();
      ctx.moveTo(sLen, 0);
      ctx.lineTo(sLen - 95, -52);
      ctx.moveTo(sLen, 0);
      ctx.lineTo(sLen - 95, 52);
      ctx.stroke();

      // 3개의 거대 교차 검기 아크!
      const slashOffsets = [
        { x: 40 + easeOut * 90, y: -12, rot: -0.55, r: 62 },
        { x: 95 + easeOut * 110, y: 12, rot: 0.55, r: 74 },
        { x: 145 + easeOut * 125, y: 0, rot: 0, r: 86 }
      ];
      slashOffsets.forEach((sl, idx) => {
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.rot);
        ctx.strokeStyle = idx === 2 ? '#ffffff' : '#6ee7b7';
        ctx.lineWidth = (11 - idx) * alpha + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-18, 0, sl.r, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 * alpha + 1;
        ctx.beginPath();
        ctx.arc(-14, 0, sl.r, -0.75, 0.75);
        ctx.stroke();
        ctx.restore();
      });
    } else if (fx.kind === 'rainbow_splat' || fx.kind === 'king_splat') {
      drawPaintSplat(ctx, fx.radius || 82, prog, alpha, fx.kind === 'king_splat');
    } else if (fx.kind === 'geyser_burst') {
      // 물기둥이 무너지며 사방으로 쏟아진다
      const R = fx.radius || 195;
      const out = R * (0.25 + 0.8 * easeOut);
      ctx.globalAlpha = alpha * 0.8;
      ctx.fillStyle = '#0284c7'; starPath(ctx, 0, 0, 16, out, out * 0.8); ctx.fill();
      ctx.fillStyle = '#7dd3fc'; starPath(ctx, 0, 0, 14, out * 0.8, out * 0.6); ctx.fill();
      ctx.globalAlpha = alpha * Math.max(0, 1 - prog * 1.5);
      ctx.fillStyle = '#ffffff'; starPath(ctx, 0, 0, 12, out * 0.6, out * 0.4); ctx.fill();
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 20; i++) {
        const a = (Math.PI * 2 * i) / 20 + (i % 3) * 0.1;
        const d = R * easeOut * (0.62 + (i % 4) * 0.13);
        const y = Math.sin(a) * d - (1 - prog) * (1 - prog) * (150 - (i % 5) * 18) - Math.sin(prog * Math.PI) * 18;
        ctx.fillStyle = i % 3 ? '#e0f2fe' : '#38bdf8';
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * d, y, 5 + (i % 3) * 2, 8 + (i % 3) * 3, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (fx.kind === 'garden_bloom') {
      // 꽃밭의 마지막: 커다란 꽃이 활짝 피고 꽃잎과 하트가 날아오른다
      const R = fx.radius || 150;
      const open = 1 - Math.pow(1 - Math.min(1, prog * 2.2), 3);
      ctx.globalAlpha = alpha;
      softDisc(ctx, 0, 0, R * 1.25, '253, 224, 71', 0.55);
      [[10, 1, '#ec4899'], [10, 0.78, '#f9a8d4'], [8, 0.52, '#fdf2f8']].forEach(([n, k, c], j) => {
        for (let i = 0; i < n; i++) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * i) / n + j * 0.3 + (1 - open) * 0.9);
          petal(ctx, R * k * (0.2 + 0.8 * open), R * 0.23 * k * open, c);
          ctx.restore();
        }
      });
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(0, 0, R * 0.16 * open, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4;
        const d = R * (0.35 + 0.75 * easeOut) * (0.6 + (i % 4) * 0.13);
        ctx.save();
        ctx.translate(Math.cos(a) * d, Math.sin(a) * d * 0.8 - prog * (46 + (i % 3) * 22));
        if (i % 3 === 0) {
          ctx.fillStyle = '#4ade80'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.rect(-4, -11, 8, 22); ctx.rect(-11, -4, 22, 8); ctx.stroke(); ctx.fill();
        } else {
          ctx.rotate(a + prog * 5);
          petal(ctx, 20, 8, i % 2 ? '#fbcfe8' : '#f472b6');
        }
        ctx.restore();
      }
    } else if (fx.kind === 'nut_boom') {
      // 너트 폭발: 하얀 섬광 → 주황 불꽃 → 톱니와 볼트가 튄다
      const R = fx.radius || 160;
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = '#ea580c';
      starPath(ctx, 0, 0, 15, R * (0.45 + 0.65 * easeOut), R * (0.32 + 0.46 * easeOut)); ctx.fill();
      ctx.fillStyle = '#facc15';
      starPath(ctx, 0, 0, 12, R * (0.35 + 0.48 * easeOut), R * (0.24 + 0.32 * easeOut)); ctx.fill();
      ctx.globalAlpha = alpha * Math.max(0, 1 - prog * 1.7);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, R * (0.3 + 0.35 * easeOut), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fed7aa'; ctx.lineWidth = 9 * (1 - prog) + 1;
      ctx.beginPath(); ctx.arc(0, 0, R * (0.4 + 0.66 * easeOut), 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 9; i++) {
        const a = (Math.PI * 2 * i) / 9 + 0.4;
        const d = R * (0.2 + easeOut * (0.75 + (i % 3) * 0.2));
        ctx.save();
        ctx.translate(Math.cos(a) * d, Math.sin(a) * d - Math.sin(prog * Math.PI) * 46);
        ctx.rotate(prog * 9 + i);
        ctx.fillStyle = i % 2 ? '#cbd5e1' : '#64748b'; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2;
        starPath(ctx, 0, 0, 8, 12, 8.5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (fx.kind === 'super_impact') {
      // 궁극기 명중: 하얀 별 모양 폭발 + 맞은 방향으로 뻗는 줄 + 굵은 고리
      const q = 1 - Math.max(0, fx.life / Math.max(0.01, fx.maxLife));
      const out = 1 - Math.pow(1 - q, 3);
      const R = fx.radius || 120;
      ctx.save();
      ctx.globalAlpha = (fx.alphaMult ?? 1) * Math.max(0, 1 - q * q);
      ctx.save();
      ctx.rotate(fx.angle || 0);
      const star = (len, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          const long = i % 4 === 0 ? 1 : 0.62;
          const rr = i % 2 === 0 ? len * long * (i === 0 ? 1.45 : 1) : len * 0.27;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
      };
      const shrink = q < 0.3 ? 1 : Math.max(0, 1 - (q - 0.3) / 0.7);
      star(R * (0.55 + 0.45 * out) * shrink, fx.color || '#fde047');
      star(R * (0.38 + 0.34 * out) * shrink, '#ffffff');
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6 + 0.26;
        const fwd = 1 + 0.45 * Math.cos(a);
        const r1 = R * (0.35 + 0.75 * out) * fwd;
        const r2 = r1 + R * 0.42 * (1 - q) * fwd;
        ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : (fx.color || '#fde047');
        ctx.lineWidth = 6 * (1 - q) + 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 13 * (1 - q) + 1;
      ctx.beginPath(); ctx.arc(0, 0, R * (0.3 + 0.95 * out), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // =====================================================================
  // 6. 궁극기 발동 시 아케이드 컷인 배너 (화면 상단-중단 슬라이드 인!)
  // callout: { text, charId, color, timer, maxTimer }
  // =====================================================================
  // ===== 쓰러지는 모션 (혼자 하기·함께하기 공용) =====
  // t: 쓰러지기 시작한 뒤 흐른 시간(초). 튕겨 오르며 넘어가고, 바닥에 닿으며 한 번 찌그러진다.
  const FALL_DOWN_SEC = 0.42;
  function computeFall(t) {
    const p = Math.max(0, Math.min(1, t / FALL_DOWN_SEC));
    const after = t - FALL_DOWN_SEC;
    const z = after < 0 ? Math.sin(Math.PI * p) * 24 : (after < 0.16 ? Math.sin((Math.PI * after) / 0.16) * 6 : 0);
    const land = after > 0 && after < 0.18 ? Math.sin((Math.PI * after) / 0.18) : 0;
    return { lean: p * p * (3 - 2 * p), z, land };
  }

  // 구름 거품에 갇힌 캐릭터: 몸 가운데를 중심으로 넘어가 거품 안에 누워 떠 있는다
  function applyDownPose(ctx, t, dir, size, time) {
    const k = computeFall(t);
    const cy = -size * 0.17;
    ctx.translate(0, cy + k.lean * (-4 - cy) - k.z + (t > FALL_DOWN_SEC ? Math.sin(time * 2.6) * 2 : 0));
    ctx.rotate((dir || 1) * 1.4 * k.lean);
    ctx.translate(0, -cy);
  }

  // ===== 자동 회복 중 표시: 발밑에서 초록 고리가 퍼지며 올라온다 =====
  function drawRegenGlow(ctx, r, time, strong) {
    ctx.save();
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * (strong ? 0.32 : 0.2);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(0, r - 3, r + 12, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = strong ? 3.5 : 2.2;
    ctx.strokeStyle = '#86efac';
    for (let i = 0; i < 2; i++) {
      const q = (time * 0.9 + i * 0.5) % 1;
      ctx.globalAlpha = base * (strong ? 0.95 : 0.5) * Math.sin(Math.PI * q);
      ctx.beginPath();
      ctx.ellipse(0, r - 3 - q * 40, r + 10 - q * 6, r * 0.6 - q * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 켜진 패시브를 몸 둘레에 작게 보여 준다. bits: 1 빨라짐, 2 피해를 덜 받음, 4 느려짐, 8 다음 공격이 세짐
  function drawPassive(ctx, r, time, bits) {
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (bits & 1) {
      // 발밑을 스치는 바람 세 줄
      for (let i = 0; i < 3; i++) {
        const q = (time * 2.4 + i / 3) % 1;
        const x = (1 - q * 2) * (r + 10);
        const y = r - 7 + i * 6;
        ctx.globalAlpha = base * Math.sin(Math.PI * q) * 0.9;
        ctx.strokeStyle = '#1f6f5c'; ctx.lineWidth = 5.5;
        ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.lineTo(x + 11, y); ctx.stroke();
        ctx.strokeStyle = '#c9ffe9'; ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    if (bits & 4) {
      // 젖어서 흘러내리는 물방울
      for (let i = 0; i < 3; i++) {
        const q = (time * 1.3 + i * 0.37) % 1;
        const x = (i - 1) * r * 0.75;
        const y = -r * 0.5 + q * r * 1.5;
        ctx.globalAlpha = base * Math.min(1, (1 - q) * 3);
        ctx.fillStyle = '#5cc8f7'; ctx.strokeStyle = '#17466f'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.quadraticCurveTo(x + 7, y + 3, x, y + 5); ctx.quadraticCurveTo(x - 7, y + 3, x, y - 8); ctx.fill(); ctx.stroke();
      }
    }
    if (bits & 2) {
      // 어깨 옆의 작은 방패
      const y = -r * 0.35 + Math.sin(time * 5) * 1.5;
      ctx.globalAlpha = base;
      ctx.translate(-r - 7, y);
      ctx.fillStyle = '#8fd8ff'; ctx.strokeStyle = '#1b3a63'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, -6); ctx.quadraticCurveTo(9, 6, 0, 11); ctx.quadraticCurveTo(-9, 6, -9, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#effbff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-4.5, -4); ctx.lineTo(-4, 2); ctx.stroke();
      ctx.translate(r + 7, -y);
    }
    if (bits & 8) {
      // 어깨 옆에서 반짝이는 별: 다음 공격이 세다
      const s = 9 + Math.sin(time * 9) * 1.8;
      ctx.globalAlpha = base;
      ctx.translate(r + 8, -r * 0.5);
      ctx.rotate(Math.sin(time * 4) * 0.2);
      ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#5a3208'; ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * i) / 4 - Math.PI / 2;
        const d = i % 2 ? s * 0.42 : s * 1.25;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFallenActor(ctx, f, time) {
    const Sprites = window.Starlight.Sprites;
    const k = computeFall(f.t);
    const r = f.radius || 20;
    const size = r * 3.5;
    const slide = 1 - Math.pow(1 - Math.min(1, f.t / 0.5), 3);
    const x = f.x + (f.tx - f.x) * slide;
    const y = f.y + (f.ty - f.y) * slide;
    const cy = -size * 0.17;
    const poof = f.t >= POOF_AT && !!pixelFxSheet('poof');
    if (poof && f.t >= POOF_AT + 0.08) { // 몸이 연기로 바뀌었다
      drawPixelFx(ctx, 'poof', 0, f.t - POOF_AT, x, y + 2, 1.5, (f.dur - f.t) / 0.3);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.max(0, Math.min(1, (f.dur - f.t) / 0.45));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, r - 2, r + 5 + k.lean * 9, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, cy + k.lean * (r * 0.36 - cy) - k.z);
    ctx.scale(1 + k.land * 0.14, 1 - k.land * 0.2);
    ctx.rotate((f.dir || 1) * 1.45 * k.lean);
    ctx.scale(f.facingLeft ? -1 : 1, 1);
    const sheet = Sprites && Sprites.getCharSheet ? Sprites.getCharSheet(f.charId) : null;
    const flash = Sprites && Sprites.getCharSheetFlash ? Sprites.getCharSheetFlash(f.charId) : null;
    const sprite = Sprites ? Sprites.getChar(f.charId) : null;
    if (sheet) {
      Sprites.drawPoseCell(ctx, sheet, 0, -size / 2, -size / 2, size, size);
      if (f.t < 0.1 && flash) Sprites.drawPoseCell(ctx, flash, 0, -size / 2, -size / 2, size, size);
    } else if (sprite) {
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 머리 위를 도는 어질어질 별
    if (f.t > FALL_DOWN_SEC + 0.05) {
      const hx = (f.dir || 1) * size * 0.27;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const a = time * 6.5 + (i * Math.PI * 2) / 3;
        const sx = hx + Math.cos(a) * 17;
        const sy = -r * 0.55 + Math.sin(a) * 6;
        ctx.beginPath();
        for (let j = 0; j < 10; j++) {
          const sa = -Math.PI / 2 + (j * Math.PI) / 5;
          const sr = j % 2 === 0 ? 6 : 2.6;
          if (j === 0) ctx.moveTo(sx + Math.cos(sa) * sr, sy + Math.sin(sa) * sr);
          else ctx.lineTo(sx + Math.cos(sa) * sr, sy + Math.sin(sa) * sr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
    if (poof) drawPixelFx(ctx, 'poof', 0, f.t - POOF_AT, x, y + 2, 1.5);
  }

  // ===== 쇼다운 시작 카운트다운 (3 · 2 · 1 · 시작!) =====
  function drawStartCountdown(ctx, width, height, left, go) {
    if (!(left > 0) && !(go > 0)) return;
    const counting = left > 0;
    const n = Math.ceil(left);
    const q = counting ? n - left : 1 - go / 0.9; // 숫자 하나가 나온 뒤 흐른 비율 0~1
    const pop = 1 - Math.pow(1 - Math.min(1, q / 0.24), 3);
    const fade = q > 0.72 ? Math.max(0, 1 - (q - 0.72) / 0.28) : 1;
    const cy = height * 0.33;
    const base = Math.min(height * 0.28, width * 0.24, 190);
    ctx.save();
    if (counting) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.translate(width / 2, cy);
    ctx.globalAlpha = counting ? 0.35 + 0.65 * fade : fade;
    const s = 1 + (1 - pop) * 0.85;
    ctx.scale(s, s);
    ctx.font = `900 ${Math.round(counting ? base : base * 0.72)}px ${GF}`;
    const text = counting ? String(n) : '시작!';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = base * 0.11;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = counting ? (n >= 3 ? '#7dd3fc' : (n === 2 ? '#fde047' : '#fb7185')) : '#fef08a';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // 시작 카운트다운 아래의 지도 이름과 한 줄 설명. age: 나온 뒤 흐른 시간(초)
  function drawMapTitle(ctx, width, height, name, tip, age, alpha = 1) {
    if (!name) return;
    const pop = 1 - Math.pow(1 - Math.min(1, age / 0.35), 3);
    const base = Math.max(22, Math.min(height * 0.085, width * 0.055, 64));
    const cy = height * 0.7, bh = base * (tip ? 2.75 : 1.7);
    ctx.save();
    ctx.globalAlpha = alpha * pop;
    const fade = ctx.createLinearGradient(0, 0, width, 0);
    const edge = ctx.createLinearGradient(0, 0, width, 0);
    for (const [at, a] of [[0, 0], [0.24, 1], [0.76, 1], [1, 0]]) { fade.addColorStop(at, `rgba(26, 20, 58, ${a * 0.86})`); edge.addColorStop(at, `rgba(250, 204, 92, ${a})`); }
    ctx.fillStyle = fade; ctx.fillRect(0, cy - bh / 2, width, bh);
    ctx.fillStyle = edge; ctx.fillRect(0, cy - bh / 2, width, 4); ctx.fillRect(0, cy + bh / 2 - 4, width, 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.translate(width / 2 - (1 - pop) * width * 0.06, cy - (tip ? base * 0.42 : 0));
    ctx.font = `900 ${Math.round(base)}px ${GF}`;
    ctx.strokeStyle = '#1b1430'; ctx.lineWidth = base * 0.16;
    ctx.strokeText(name, 0, 0);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(name, 0, 0);
    if (tip) {
      ctx.font = `700 ${Math.round(Math.max(17, base * 0.46))}px "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      ctx.fillStyle = '#ffffff'; ctx.fillText(tip, 0, base * 1.02);
    }
    ctx.restore();
  }

  // ===== 내 필살기 한 번의 합계 =====
  // 같은 필살기(id)의 합계가 늘어날 때마다 부른다. best는 이번 경기에서 지금까지의 최고 기록
  // guard: 막아 준 양을 heal로 받는 눈꽃인지
  function feedSuperTotal(st, id, dmg, heal, hits, best, guard = false) {
    if (!st || st.id !== id) st = { id, dmg: 0, heal: 0, hits: 0, shown: 0, pop: 0, idle: 0, best, isBest: false };
    st.dmg = dmg;
    st.heal = heal;
    st.guard = guard;
    st.hits = hits;
    st.idle = 0;
    st.pop = 1;
    st.isBest = st.best > 0 && Math.max(dmg, heal) > st.best;
    return st;
  }

  function tickSuperTotal(st, dt) {
    if (!st) return null;
    const goal = Math.max(st.dmg, st.heal);
    st.shown = Math.min(goal, st.shown + Math.max((goal - st.shown) * dt * 11, dt * 700));
    st.pop = Math.max(0, st.pop - dt * 4.5);
    st.idle += dt;
    return st.idle < 2.4 ? st : null;
  }

  function drawSuperTotal(ctx, width, height, st) {
    if (!st || st.shown <= 0) return;
    const isHeal = st.heal > st.dmg;
    const num = Math.round(st.shown).toLocaleString();
    const size = Math.max(34, Math.min(58, width * 0.045));
    const sub = [];
    if (st.hits > 1) sub.push(isHeal ? `${st.hits}명 ${st.guard ? '지킴' : '회복'}` : `적 ${st.hits}명 명중`);
    if (st.isBest) sub.push('🏅 내 최고 기록!');
    const fade = Math.min(1, (2.4 - st.idle) / 0.45);
    const p = st.pop;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.translate(width / 2, Math.min(height * 0.24, 152) + 78);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';

    ctx.font = '900 17px ' + GF;
    ctx.lineWidth = 6;
    const label = isHeal ? (st.guard ? '이글루가 막아 준 피해' : '내 필살기 회복량') : '내 필살기 피해량';
    ctx.strokeText(label, 0, -size * 0.78);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 0, -size * 0.78);

    ctx.save();
    ctx.scale(1 + p * p * 0.2, 1 + p * p * 0.2);
    ctx.font = `900 ${size}px ${GF}`;
    ctx.lineWidth = 11;
    ctx.strokeText(num, 0, 0);
    ctx.fillStyle = isHeal ? '#4ade80' : (st.isBest ? '#fb923c' : '#fde047');
    ctx.fillText(num, 0, 0);
    ctx.restore();

    if (sub.length) {
      ctx.font = '900 16px ' + GF;
      ctx.lineWidth = 6;
      const line = sub.join('  ');
      ctx.strokeText(line, 0, size * 0.82);
      ctx.fillStyle = st.isBest ? '#fed7aa' : '#e2e8f0';
      ctx.fillText(line, 0, size * 0.82);
    }
    ctx.restore();
  }

  // ===== 얼굴 등장(컷인): 궁극기를 쓰면 내 캐릭터가 왼쪽에서, 보스가 큰 기술을 쓰면 보스가 오른쪽에서 들어온다 =====
  const cutArts = new Map();
  // 큰 얼굴 그림. 처음 부르면 불러오기 시작하고, 다 불러오면 흰 테두리를 두른 그림을 돌려준다
  function cutArt(id) {
    let a = cutArts.get(id);
    if (!a) {
      a = { img: new Image(), cv: null };
      a.img.src = `assets/sprites/cutin/${id}.webp`;
      cutArts.set(id, a);
    }
    if (a.cv || !a.img.complete || !a.img.naturalWidth) return a.cv;
    const w = a.img.naturalWidth, h = a.img.naturalHeight, o = 5;
    const mask = document.createElement('canvas');
    mask.width = w; mask.height = h;
    const m = mask.getContext('2d');
    m.drawImage(a.img, 0, 0);
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = '#fff';
    m.fillRect(0, 0, w, h);
    const cv = document.createElement('canvas');
    cv.width = w + o * 2; cv.height = h + o;
    const c = cv.getContext('2d');
    for (let i = 0; i < 20; i++) c.drawImage(mask, o + Math.cos(i * Math.PI / 10) * o, o + Math.sin(i * Math.PI / 10) * o);
    c.drawImage(a.img, o, o);
    a.cv = cv;
    return cv;
  }

  // me: 화면에서 내 캐릭터가 있는 자리. 얼굴에 가려지면 얼굴이 곧 비쳐 보인다
  function drawCutIn(ctx, W, H, c, me) {
    const u = Math.max(0.55, Math.min(1.6, Math.min(W / 1366, H / 650)));
    const age = c.maxTimer - c.timer;
    const k = Math.min(1, age / 0.2) - 1;
    const enter = 1 + 2.2 * k * k * k + 1.2 * k * k; // 살짝 지나쳤다가 제자리로
    const leave = Math.max(0, 1 - c.timer / 0.17);
    const boss = !!c.lines;
    const len = Math.min(W * (boss ? 0.6 : 0.43), (boss ? 800 : 585) * u);
    const top = -132 * u;
    const dir = boss ? -1 : 1;
    ctx.save();
    const base = H - (boss ? 178 : 138) * u;
    const over = me && (boss ? me.x > W - len - 40 * u : me.x < len + 40 * u) && me.y > base - 330 * u && me.y < base + 60 * u;
    ctx.globalAlpha = (1 - leave * 0.6) * (over ? Math.max(0.3, 1 - Math.max(0, age - 0.45) * 3.5) : 1);
    ctx.translate((boss ? W : 0) - dir * (len + 90 * u) * (1 - enter + leave * leave), base);
    ctx.rotate(-0.035);
    // 띠: 바깥 끝은 화면 밖까지, 안쪽 끝은 비스듬히 자른다
    const band = (grow) => {
      ctx.beginPath();
      ctx.moveTo(-dir * 90 * u, top - grow);
      ctx.lineTo(dir * (len + (boss ? 0 : 46 * u) + grow), top - grow);
      ctx.lineTo(dir * (len + (boss ? 46 * u : 0) + grow), grow);
      ctx.lineTo(-dir * 90 * u, grow);
      ctx.closePath();
    };
    band(8 * u); ctx.fillStyle = '#1b1838'; ctx.fill();
    band(4.5 * u); ctx.fillStyle = '#ffc83a'; ctx.fill();
    band(0);
    const g = ctx.createLinearGradient(0, 0, dir * len, 0);
    g.addColorStop(0, '#1b1838');
    g.addColorStop(0.42, c.color || '#f59e0b');
    g.addColorStop(1, '#2a2350');
    ctx.fillStyle = g; ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 13; i++) { // 스쳐 지나가는 빛줄기
      const w = (150 + (i * 67) % 210) * u;
      const run = ((i * 0.377 + age * (1.5 + (i % 4) * 0.45)) % 1) * (len + w * 2) - w;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.13 + (i % 3) * 0.09})`;
      ctx.fillRect(dir > 0 ? run - w : -run, top + ((i * 41) % 128) * u, w, (2 + (i % 3) * 2) * u);
    }
    ctx.restore();
    const art = cutArt(c.charId);
    let artW = 0;
    if (art) {
      const h = (boss ? 318 : 292) * u;
      artW = h * art.width / art.height;
      const drift = Math.min(1, age / c.maxTimer) * 16 * u - Math.max(0, artW - 350 * u) * 0.75; // 옆으로 넓은 그림은 뒤쪽을 화면 밖으로 조금 민다
      ctx.save();
      ctx.beginPath(); // 아래쪽은 띠의 아래 선에서 잘린다
      ctx.rect(-W, -h * 2, W * 2.5, h * 2);
      ctx.clip();
      ctx.drawImage(art, dir > 0 ? 4 * u + drift : -artW - 6 * u - drift, -h, artW, h);
      ctx.restore();
    }
    const words = (text, x, y, size, max, fill) => {
      ctx.font = `900 ${size * u}px ${GF}`;
      const s = Math.min(1, max / Math.max(1, ctx.measureText(text).width));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.lineWidth = size * u * 0.24;
      ctx.strokeStyle = '#1b1838';
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = fill;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    ctx.lineJoin = 'round';
    ctx.textBaseline = 'alphabetic';
    if (boss) {
      ctx.textAlign = 'left';
      const left = -len + 4 * u;
      const max = Math.max(200 * u, len - artW * 0.86);
      words(c.title, left, top + 30 * u, 21, max, '#ffe58a');
      c.lines.forEach((text, i) => {
        const on = Math.min(1, Math.max(0, (age - 0.2 - i * 0.5) / 0.12));
        if (!on) return;
        ctx.save();
        ctx.globalAlpha *= on;
        words(text, left + (1 - on) * 30 * u, top + (70 + i * 41) * u, 34, max, '#ffffff');
        ctx.restore();
      });
    } else {
      ctx.textAlign = 'right';
      const pop = 1 + Math.max(0, 1 - (age - 0.14) / 0.16) * 0.5;
      if (age > 0.14) {
        words(c.name, len + 6 * u, -62 * u, 23, len * 0.4, '#ffffff');
        words(`${c.title}!`, len + 22 * u, -17 * u, 45 * Math.min(1.5, pop), len * 0.74, '#ffe066');
      }
    }
    if (age < 0.16) { band(0); ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * (1 - age / 0.16)})`; ctx.fill(); }
    ctx.restore();
  }

  // 놓는 궁극기가 차면 놓일 자리를 미리 보여 준다. x, y: 나와의 거리
  function drawSuperSpot(ctx, charId, x, y, radius, color, time) {
    ctx.save();
    ctx.translate(x, y);
    const robot = charId === 'volt';
    const r = robot ? 44 : radius;
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    const a = (robot ? 0.36 : 0.17) + Math.sin(time * 5) * 0.05; // 위험 구역처럼 보이지 않게 옅게
    ctx.globalAlpha = a;
    g.addColorStop(0, color);
    g.addColorStop(0.72, color);
    g.addColorStop(1, `${color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    const img = robot && window.Starlight.Sprites.getRobot();
    if (img) {
      ctx.globalAlpha = 0.72;
      ctx.drawImage(img, 0, 0, img.width / 2, img.height, -36, -50 + Math.sin(time * 5) * 3, 72, 72); // 그림 두 칸 가운데 첫 칸
    }
    ctx.restore();
  }

  function drawSuperCallout(ctx, width, height, callout, me) {
    if (!callout || callout.timer <= 0) return;
    if (callout.big) return drawCutIn(ctx, width, height, callout, me);
    const prog = 1 - Math.max(0, callout.timer / Math.max(0.01, callout.maxTimer));
    const slideIn = prog < 0.16 ? (1 - Math.pow(1 - prog / 0.16, 3)) : 1;
    const fadeOut = prog > 0.78 ? Math.max(0, 1 - (prog - 0.78) / 0.22) : 1;
    const cx = width / 2 + (1 - slideIn) * -140;
    const cy = Math.min(height * 0.24, 152);
    const bw = Math.min(460, width - 36);
    const bh = 54;

    ctx.save();
    ctx.globalAlpha = fadeOut;
    ctx.translate(cx, cy);

    // 대각선 에너지 스트라이프 배너 배경
    ctx.beginPath();
    ctx.moveTo(-bw / 2 + 16, -bh / 2);
    ctx.lineTo(bw / 2, -bh / 2);
    ctx.lineTo(bw / 2 - 16, bh / 2);
    ctx.lineTo(-bw / 2, bh / 2);
    ctx.closePath();
    const grad = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.94)');
    grad.addColorStop(0.5, callout.color || '#f59e0b');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.94)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 캐릭터 스프라이트 아이콘
    const Sprites = window.Starlight.Sprites;
    const sp = Sprites && callout.charId ? Sprites.getChar(callout.charId) : null;
    if (sp) {
      ctx.drawImage(sp, -bw / 2 + 18, -32, 60, 60);
    }

    ctx.font = '900 20px ' + GF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#0f172a';
    const tx = sp ? 24 : 0;
    ctx.strokeText(callout.text, tx, 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(callout.text, tx, 2);
    ctx.restore();
  }

  // =====================================================================
  // 6. 경량 절차적 애니메이션 4종 (대기 호흡 / 이동 바운스·±4° 기울기·좌우반전 / 공격 6~10px 런지 / 0.08초 피격 찌그러짐)
  // 무블러 순수 변환만 사용해 30명 60fps 유지!
  // =====================================================================
  const MAX_WALK_TILT_RAD = (4 * Math.PI) / 180; // ±4도

  function computeLungeOffset(timer, dur, dx, dy, amp) {
    if (!timer || timer <= 0 || !amp) return { x: 0, y: 0 };
    const total = Math.max(0.01, dur || 0.16);
    const prog = 1 - Math.max(0, Math.min(1, timer / total));
    const ease = prog < 0.30
      ? Math.sin((prog / 0.30) * (Math.PI / 2))
      : Math.max(0, 1 - Math.pow((prog - 0.30) / 0.70, 2));
    return { x: dx * amp * ease, y: dy * amp * ease };
  }

  function computeProceduralPose(st, time, opts = null) {
    const isBoss = !!(opts && opts.isBoss);
    const phaseSeed = (opts && opts.phaseSeed) || 0;
    const walkBlend = Math.max(0, Math.min(1, st.walkBlend || 0));
    const walkPhase = st.walkPhase || 0;
    const facingLeft = !!st.facingLeft;

    // 1) 대기(Idle): Math.sin으로 세로 스케일 0.96 ~ 1.04 사이 호흡!
    const idleWave = Math.sin(time * 3.8 + phaseSeed);
    const idleScaleY = 1 + idleWave * 0.04 * (1 - walkBlend * 0.7);
    const idleScaleX = 1 - idleWave * 0.018 * (1 - walkBlend * 0.7);

    // 2) 이동(Walk): 통통 튀는 바운스 + 좌우 ±4도 기울기 + 이동 방향 좌우 반전!
    const bounceAmp = isBoss ? 6.0 : 5.5;
    const walkBob = Math.abs(Math.sin(walkPhase)) * bounceAmp * walkBlend;
    const walkTilt = Math.sin(walkPhase) * MAX_WALK_TILT_RAD * walkBlend;

    // 3) 공격(Attack): 타겟 방향 6~10px 짧게 튀어나갔다 복귀하는 런지!
    const lunge = computeLungeOffset(st.lungeTimer, st.lungeDur, st.lungeDx || 0, st.lungeDy || 0, st.lungeAmp || 0);

    // 4) 피격(Hit): 0.08초간 순간 찌그러짐 (scaleX: 1.15, scaleY: 0.85)!
    const hitSq = Math.max(0, Math.min(1, st.hitSquash || 0));
    const hitScaleX = 1 + 0.15 * hitSq;
    const hitScaleY = 1 - 0.15 * hitSq;

    const flipX = facingLeft ? -1 : 1;
    return {
      lungeX: lunge.x,
      lungeY: lunge.y,
      walkBob,
      walkTilt,
      idleScaleY,
      hitScaleX,
      hitScaleY,
      scaleX: flipX * idleScaleX * hitScaleX,
      scaleY: idleScaleY * hitScaleY
    };
  }

  // =====================================================================
  // 8. 독가스: 옅은 보라 안개 위에 뭉게뭉게한 구름 덩어리가 돋아난다
  // =====================================================================
  const GAS_CELL = 66;
  const gasRnd = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
  let gasPuffs = null;

  // 구름 덩어리 여섯 가지를 한 번만 그려 두고 계속 쓴다
  function getGasPuffs() {
    if (gasPuffs) return gasPuffs;
    gasPuffs = [];
    for (let n = 0; n < 6; n++) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 176;
      const g = cv.getContext('2d');
      g.translate(88, 92);
      const lobes = [[0, 2, 36]];
      const count = 5 + n % 3;
      for (let i = 0; i < count; i++) {
        const a = (i + gasRnd(n, i, 1) * 0.6) * Math.PI * 2 / count;
        const d = 27 + gasRnd(n, i, 2) * 11;
        lobes.push([Math.cos(a) * d * 1.15, Math.sin(a) * d * 0.82, 19 + gasRnd(n, i, 3) * 11]);
      }
      const layer = (color, dx, dy, grow) => {
        g.fillStyle = color;
        g.beginPath();
        for (const [x, y, r] of lobes) { g.moveTo(x + dx + r + grow, y + dy); g.arc(x + dx, y + dy, Math.max(2, r + grow), 0, Math.PI * 2); }
        g.fill();
      };
      layer('#6f35b5', 0, 6, 1);     // 아래 그늘
      layer('#ab6ce8', 0, 0, 0);     // 몸
      layer('#c18df5', -2, -5, -6);  // 밝은 윗면
      g.fillStyle = '#dcb8ff';       // 덩어리마다 작은 빛
      g.beginPath();
      for (const [x, y, r] of lobes) if (y < 8) { g.moveTo(x - r * 0.25 + r * 0.34, y - r * 0.42); g.ellipse(x - r * 0.25, y - r * 0.42, r * 0.34, r * 0.22, -0.4, 0, Math.PI * 2); }
      g.fill();
      gasPuffs.push(cv);
    }
    return gasPuffs;
  }

  // me: 내 캐릭터 자리. 가스 안에 있어도 내가 보이게 가까운 구름은 비친다
  function drawPoisonCloudBoundary(ctx, worldW, worldH, inset, time, tileSize = 56, me = null) {
    if (!inset || inset < 6) return;
    const ins = Math.min(Math.min(worldW, worldH) * 0.46, tileSize + inset);
    const puffs = getGasPuffs();
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.fillStyle = `rgba(139, 72, 214, ${(0.36 + 0.03 * Math.sin(time * 1.6)).toFixed(3)})`;
    ctx.beginPath();
    ctx.rect(0, 0, worldW, worldH);
    ctx.rect(ins, ins, worldW - ins * 2, worldH - ins * 2);
    ctx.fill('evenodd');

    // 지금 화면에 보이는 곳만 그린다
    const m = ctx.getTransform();
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const vx0 = -m.e / m.a - 80, vx1 = (cw - m.e) / m.a + 80, vy0 = -m.f / m.d - 80, vy1 = (ch - m.f) / m.d + 80;
    const puff = (x, y, size, kind, seed) => {
      if (size < 6 || x < vx0 || x > vx1 || y < vy0 || y > vy1) return;
      const near = me ? Math.max(0, 1 - Math.hypot(me.x - x, me.y - y) / 120) : 0;
      ctx.globalAlpha = base * (0.9 - near * 0.62);
      const s = size * (1 + 0.05 * Math.sin(time * 1.7 + seed * 9));
      const w = s * (1 + 0.03 * Math.sin(time * 2.1 + seed * 5));
      ctx.drawImage(puffs[kind], x - w / 2 + Math.sin(time * 0.8 + seed * 7) * 4, y - s / 2 + Math.cos(time * 0.9 + seed * 6) * 3, w, s);
    };

    // 안쪽: 가스가 덮은 칸마다 하나씩 돋아난다. 가장자리는 빽빽하고 깊은 곳은 듬성듬성하다
    const cols = Math.ceil(worldW / GAS_CELL);
    const rows = Math.ceil(worldH / GAS_CELL);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.2 + gasRnd(c, r, 1) * 0.6) * GAS_CELL;
        const y = (r + 0.2 + gasRnd(c, r, 2) * 0.6) * GAS_CELL;
        const deep = ins - Math.min(x, y, worldW - x, worldH - y);
        if (deep <= 20) continue;
        const keep = gasRnd(c, r, 3);
        const thin = Math.min(1, Math.max(0, (deep - 90) / 90)); // 깊어질수록 절반쯤 사라진다
        const grow = Math.min(1, (deep - 20) / 34) * (keep < 0.5 ? 1 - thin : 1);
        puff(x, y, (92 + gasRnd(c, r, 4) * 52) * grow, Math.floor(gasRnd(c, r, 5) * 6), keep);
      }
    }
    // 가장자리: 다치기 시작하는 선을 따라 줄지어 밀려온다
    const edge = (x1, y1, x2, y2, nx, ny, side) => {
      const n = Math.max(2, Math.round((Math.abs(x2 - x1) + Math.abs(y2 - y1)) / 54));
      for (let i = 0; i <= n; i++) {
        const q = gasRnd(i, side, 6);
        const back = 20 + q * 14;
        puff(x1 + (x2 - x1) * i / n - nx * back, y1 + (y2 - y1) * i / n - ny * back, 80 + q * 28, (i + side) % 6, q + i);
      }
    };
    edge(ins, ins, worldW - ins, ins, 0, 1, 1);
    edge(ins, ins, ins, worldH - ins, 1, 0, 3);
    edge(worldW - ins, ins, worldW - ins, worldH - ins, -1, 0, 4);
    edge(ins, worldH - ins, worldW - ins, worldH - ins, 0, -1, 2);
    ctx.restore();
  }

  // =====================================================================
  // 10. 4포즈(2×2) 모션 상태 머신 & 동작 동기화 보정 (0:대기 / 1:이동 / 2:공격·예고 / 3:필살기·발동)
  // =====================================================================
  const ANIM_STATE = {
    IDLE: 0,
    MOVE: 1,
    ATTACK: 2,
    SUPER: 3,
    WINDUP: 2,
    CAST: 3
  };

  function resolveActorAnimState(actor) {
    if (!actor) return 0;
    if (actor.trapped || actor.studyBubble) return 0;
    if (actor.superAnimTimer > 0 || actor.leap || actor.dash) return 3;
    if (actor.attackAnimTimer > 0) return 2;
    if (typeof actor.animState === 'number' && actor.animState >= 0 && actor.animState <= 3) {
      return actor.animState;
    }
    return (actor.walkBlend || 0) > 0.16 ? 1 : 0;
  }

  function resolveBossAnimState(boss) {
    if (!boss) return 0;
    if (boss.stunTimer > 0) return 0;
    if (boss.castAnimTimer > 0 || (boss.charge && boss.charge.phase === 'dash')) return 3;
    if (boss.windupAnimTimer > 0 || (boss.charge && boss.charge.phase === 'windup') || boss.quizShieldActive) return 2;
    if (typeof boss.animState === 'number' && boss.animState >= 0 && boss.animState <= 3) {
      return boss.animState;
    }
    return (boss.walkBlend || 0) > 0.14 ? 1 : 0;
  }

  function computeActionPoseOverlay(animState, isBoss, hasSheet, time) {
    const out = { scaleXMult: 1, scaleYMult: 1, offsetX: 0, offsetY: 0, tiltAdd: 0 };
    if (isBoss) {
      if (animState === 2) {
        // 보스 공격 예고(WINDUP): 살짝 웅크리며 기를 모으는 긴장감 (단일 PNG 폴백 보스는 진폭 강화!)
        const p = 0.5 + 0.5 * Math.sin(time * 22);
        out.scaleXMult = hasSheet ? (1.03 + p * 0.025) : (1.10 + p * 0.04);
        out.scaleYMult = hasSheet ? (0.97 - p * 0.02) : (0.90 - p * 0.035);
        out.offsetX = Math.sin(time * 52) * (hasSheet ? 1.5 : 3.2);
        out.offsetY = hasSheet ? 2 : 5;
      } else if (animState === 3) {
        // 보스 스킬 발동(CAST): 포효하며 솟구치는 강렬한 임팩트!
        out.scaleXMult = hasSheet ? 1.04 : 0.93;
        out.scaleYMult = hasSheet ? 1.05 : 1.13;
        out.offsetY = hasSheet ? -3 : -6;
      }
    } else {
      if (animState === 3) {
        // 히어로 필살기(SUPER): 살짝 확대된 영웅적 포즈 팝!
        const pop = 1.05 + Math.sin(time * 18) * 0.025;
        out.scaleXMult = pop;
        out.scaleYMult = pop;
        out.offsetY = -2;
      } else if (animState === 2) {
        out.scaleXMult = 1.02;
        out.scaleYMult = 0.99;
      }
    }
    return out;
  }

  // 보스 WINDUP(2) 시 발밑·몸 주변 무블러 충전 예고 링!
  function drawBossWindupGlow(ctx, radius, color, time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 16);
    ctx.save();
    ctx.strokeStyle = color || '#facc15';
    ctx.globalAlpha = 0.34 + pulse * 0.36;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, radius + 4, radius + 10 + pulse * 10, 20 + pulse * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ===== 나비의 낚싯대와 빨판 =====
  // 휘두르는 동안의 몸 기울기. t: 휘두른 뒤 지난 시간(초)
  function rodTilt(t) {
    if (!(t >= 0) || t > 0.34) return 0;
    if (t < 0.1) return -0.3 + (t / 0.1) * 0.5;
    return 0.2 * (1 - (t - 0.1) / 0.24);
  }

  // 빨판 하나. angle은 붙는 쪽
  function suckerPath(ctx, x, y, angle, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -3); ctx.lineTo(-3, -4);
    ctx.quadraticCurveTo(1, -10, 7, -11);
    ctx.lineTo(7, 11);
    ctx.quadraticCurveTo(1, 10, -3, 4);
    ctx.lineTo(-9, 3); ctx.closePath();
    ctx.fillStyle = '#dc2f38'; ctx.fill();
    ctx.strokeStyle = '#2a1512'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(7, 0, 2.8, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8f1720'; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-1, -4.5); ctx.quadraticCurveTo(1.5, -7.5, 4, -8.2); ctx.stroke();
    ctx.restore();
  }

  // 던지기 전에 바닥에 보이는 길. 끝으로 갈수록 화살 무늬가 흘러간다
  function drawHookLane(ctx, h, time) {
    const len = Math.hypot(h.tx - h.x, h.ty - h.y);
    if (len < 30) return;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.angle);
    ctx.globalAlpha *= h.alpha ?? 1;
    ctx.fillStyle = h.foe ? 'rgba(244, 63, 94, 0.3)' : 'rgba(226, 232, 240, 0.26)';
    ctx.fillRect(20, -15, len - 20, 30);
    ctx.strokeStyle = 'rgba(16, 20, 52, 0.45)'; ctx.lineWidth = 5;
    const edge = () => { ctx.beginPath(); ctx.moveTo(20, -15); ctx.lineTo(len, -15); ctx.moveTo(20, 15); ctx.lineTo(len, 15); ctx.stroke(); };
    edge();
    ctx.strokeStyle = h.foe ? '#fb7185' : '#f8fafc'; ctx.lineWidth = 2.5;
    edge();
    ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let d = 34 + ((time * 260) % 44); d < len - 8; d += 44) {
      ctx.beginPath(); ctx.moveTo(d - 7, -8); ctx.lineTo(d, 0); ctx.lineTo(d - 7, 8); ctx.stroke();
    }
    ctx.restore();
  }

  // 낚싯대 끝에서 빨판까지 이어진 줄. x, y는 캐릭터 자리, tx, ty는 빨판 자리, stuck이면 상대에게 붙어 있다
  function drawHookLine(ctx, h) {
    const x0 = h.x + (h.facingLeft ? -1 : 1) * h.r * 1.98;
    const y0 = h.y - h.r * 1.19;
    const a = Math.atan2(h.ty - y0, h.tx - x0);
    let tx = h.tx, ty = h.ty;
    if (h.stuck) { tx -= Math.cos(a) * 14; ty -= Math.sin(a) * 14; }
    else {
      // 막 던졌을 때는 몸이 아니라 낚싯대 끝에서 나온다
      const k = Math.max(0, 1 - Math.hypot(h.tx - h.x, h.ty - h.y) / 130);
      tx += (x0 - tx) * k; ty += (y0 - ty) * k;
    }
    ctx.save();
    ctx.globalAlpha *= h.alpha ?? 1;
    const sag = h.stuck ? 0 : 10;
    const line = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + tx) / 2, (y0 + ty) / 2 + sag, tx, ty); ctx.stroke(); };
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 5; line();
    ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 2.2; line();
    suckerPath(ctx, tx, ty, h.angle ?? a, 1.35);
    ctx.restore();
  }

  return {
    drawLunaLane,
    loadLunaArt: () => { lunaArt('shot'); lunaArt('meteor'); },
    ANIM_STATE,
    rodTilt,
    drawHookLane,
    drawHookLine,
    drawTexturedZone,
    drawBossWarningTelegraph,
    drawBossWindupGlow,
    SPAWN_IN_SEC,
    pixelFxSheet,
    pixelFxDur,
    fxLife,
    makeHitSpark,
    makePickBurst,
        drawSpawnIn,
    fallDur,
    drawVfxHitSpark,
    drawVfxLightning,
    drawBossPhase2Aura,
    drawStyledProjectile,
    drawIglooFloor,
    drawIgloo,
    drawBeam,
    drawStyledLobbed,
    drawZonePicture,
    drawRobot,
    drawRobotWarning,
    drawLandingMark,
    softDisc,
    drawBlitzItem,
    drawFeverItem,
    drawFeverLanding,
    drawMinimapLanding,
    drawBlitzAura,
    drawBlitzFrame,
    drawSuperEffect,
    drawSuperCallout,
    drawSuperSpot,
    cutArt,
    feedSuperTotal,
    tickSuperTotal,
    drawSuperTotal,
    computeFall,
    applyDownPose,
    drawFallenActor,
    drawRegenGlow,
    drawPassive,
    drawStartCountdown,
    drawMapTitle,
    drawPoisonCloudBoundary,
    computeLungeOffset,
    computeProceduralPose,
    resolveActorAnimState,
    resolveBossAnimState,
    computeActionPoseOverlay
  };
})();
