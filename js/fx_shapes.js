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
  function drawTexturedZone(ctx, z, time) {
    const { x, y, radius: r, kind, alpha } = z;
    const seed = (x * 0.017 + y * 0.023) % 6.28;
    const isDanger = kind === 'hazard' || (kind === 'paint' && z.team === 'red');
    const Sprites = window.Starlight.Sprites;
    const clampedA = Math.max(0, Math.min(1, alpha));

    // 1) 아군 스킬 영역(회복 꽃밭 / 아군 페인트): 좌하 아군 링(0,1)을 투명도 0.5 이하로 천천히 회전!
    if (!isDanger) {
      const ringAlpha = (z.simplified ? 0.35 : 0.48) * clampedA;
      ctx.save();
      ctx.globalAlpha = (z.simplified ? 0.1 : 0.16) * clampedA;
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
      const style = z.style || (z.icon === '🔥' ? 'lava' : (z.icon === '❄️' ? 'frost' : (z.icon === '🫧' || z.icon === '💧' ? 'slime' : (z.icon === '🐉' ? 'dragon' : 'storm'))));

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
        // 🫧 슬라임 점액 늪: 꿈틀거리는 아메바 외곽 + 보글보글 터지는 거품!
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
        drawBadge(ctx, x, y, '🫧 점액 위험', 'rgba(76, 5, 25, 0.9)', '#fb7185', '#fef08a');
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
    bloom: { w: 224, h: 114, px: 112, py: 73, cols: 9, frames: 34, fps: 24 },  // 블룸 궁극기 (반지름 104 기준)
    slam: { w: 230, h: 160, px: 115, py: 101, cols: 8, frames: 24, fps: 20 }   // 보스 내려찍기 (반지름 104 기준)
  };
  const HIT_VARIANT = {
    splash: 0, spark: 1, bloom: 2, dash: 3, popo: 4, volt: 5,
    '#bae6fd': 0, '#fef08a': 1, '#fbcfe8': 2, '#a7f3d0': 3, '#ddd6fe': 4, '#fed7aa': 5, '#4ade80': 3, '#cbd5e1': 0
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

  // 보스가 내려찍은 자리. 바닥에 깔아서 캐릭터와 다음 경고를 가리지 않는다.
  function drawGroundSlam(ctx, x, y, radius, t) {
    const dur = pixelFxDur('slam');
    drawPixelFx(ctx, 'slam', 0, t, x, y, Math.max(0.7, radius / 104), Math.min(1, (dur - t) / 0.35));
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
  // 1-E. 3~5단계 보스 2페이즈(HP 50% 이하) 발밑 반투명 오라 원 (무블러 경량 렌더!)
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
    // 시간이 거의 다 되면 깜빡인다
    if (o.life < 0.2 && Math.sin(time * 18) > 0.3) ctx.globalAlpha = 0.5;
    ctx.save();
    ctx.scale(o.left ? -1 : 1, 1);
    ctx.translate(-kick, 14);
    ctx.scale(1 + land + hum, 1 - land - hum);
    ctx.translate(0, -14);
    drawRobotBody(ctx, 48, o.fire > 0, false);
    if (o.flash > 0) { ctx.globalAlpha = 0.8; drawRobotBody(ctx, 48, o.fire > 0, true); }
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

  function drawStyledProjectile(ctx, p, time) {
    const r = p.radius || 9;
    const prog = p.prog ?? 0.4;
    const shape = p.shape || 'orb';
    const baseAlpha = p.alpha ?? 1;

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
      ctx.globalAlpha = baseAlpha * 0.34;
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
  function drawStyledLobbed(ctx, lb, time) {
    const t = Math.min(1, lb.p);
    // Ease-in-out 보간으로 포물선 비행의 묵직한 체공감 표현!
    const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const x = lb.sx + (lb.tx - lb.sx) * easeT;
    const y = lb.sy + (lb.ty - lb.sy) * easeT;
    const z = Math.sin(t * Math.PI) * lb.ah;

    ctx.save();
    if (lb.alphaMult !== undefined && lb.alphaMult < 1) ctx.globalAlpha = lb.alphaMult;
    // 착탄 예고 (회복 꽃밭 vs 페인트 물감)
    const isHeal = lb.k === 'heal_garden';
    const isRobot = lb.k === 'robot';
    ctx.fillStyle = isHeal ? 'rgba(74, 222, 128, 0.24)' : isRobot ? 'rgba(251, 146, 60, 0.26)' : 'rgba(168, 85, 247, 0.22)';
    ctx.beginPath(); ctx.arc(lb.tx, lb.ty, lb.r * t, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isHeal ? '#4ade80' : isRobot ? '#fdba74' : '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(lb.tx, lb.ty, lb.r, 0, Math.PI * 2); ctx.stroke();

    // 분리된 바닥 그림자
    const sScale = Math.max(0.42, 1 - z / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath(); ctx.ellipse(x, y + 6, 13 * sScale, 6 * sScale, 0, 0, Math.PI * 2); ctx.fill();

    // 공중에서 회전하며 날아가는 풍선 / 치유 씨앗!
    ctx.translate(x, y - z);
    if (isRobot) {
      ctx.rotate((lb.tx < lb.sx ? -1 : 1) * t * Math.PI * 2);
      ctx.scale(lb.tx < lb.sx ? -1 : 1, 1);
      drawRobotBody(ctx, 48, false, false);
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
  // 4. 보스 격파 1막: 균열 빛줄기(God-Rays) & 코믹 스파크 파열!
  // progress: 0..1 (1막 구간 0~1 진행도)
  // =====================================================================
  function drawBossDefeatRays(ctx, x, y, radius, progress, color, time) {
    const rayCount = 3 + Math.floor(progress * 8); // 3줄기 -> 최대 11줄기 빛기둥 폭발!
    const maxLen = radius * (2.6 + progress * 3.8);
    ctx.save();
    ctx.translate(x, y);

    // 솟구치는 황금·백색 빛줄기(God-Rays)
    for (let i = 0; i < rayCount; i++) {
      const a = (Math.PI * 2 * i) / rayCount + time * (0.9 + progress * 1.4) + (i % 2) * 0.25;
      const spread = 0.08 + progress * 0.07;
      const len = maxLen * (0.75 + 0.25 * Math.sin(time * 18 + i * 2.1));
      const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, len);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.45, i % 2 === 0 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(255, 255, 255, 0.5)');
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - spread) * len, Math.sin(a - spread) * len);
      ctx.lineTo(Math.cos(a + spread) * len, Math.sin(a + spread) * len);
      ctx.closePath();
      ctx.fill();
    }

    // 중심 과열 코어 섬광
    const coreR = radius * (0.35 + progress * 0.85);
    const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, coreR);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.82)');
    coreGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();

    // 보스 표면에서 톡톡 터지는 별빛 파열 스파크 (원형 대신 날카로운 4각 섬광!)
    for (let k = 0; k < 4; k++) {
      const ph = (time * 5 + k * 0.27) % 1;
      const sa = k * 1.7 + Math.floor(time * 5 + k * 0.27) * 2.1;
      const sx = Math.cos(sa) * radius * 0.72;
      const sy = Math.sin(sa) * radius * 0.72;
      const sr = (1 - ph) * 26;
      ctx.globalAlpha = 1 - ph;
      ctx.fillStyle = k % 2 === 0 ? '#ffffff' : (color || '#fde047');
      starPath(ctx, sx, sy, 4, sr, sr * 0.28);
      ctx.fill();
    }
    ctx.restore();
  }

  // =====================================================================
  // 5. 궁극기 5종 대형 시그니처 이펙트 & 보스 K.O. 초신성 피날레!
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
    } else if (fx.kind === 'rainbow_splat') {
      // 🎨 포포 궁극기 착탄: 10각 코믹 무지개 페인트 폭죽 스플랫!
      const r = (fx.radius || 82) * (0.35 + 0.85 * easeOut);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fx.color || '#ec4899';
      starPath(ctx, 0, 0, 10, r, r * 0.42);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      starPath(ctx, 0, 0, 10, r * 0.52, r * 0.2);
      ctx.fill();
      // 사방으로 튀는 페인트 방울 8개
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + 0.3;
        const d = r * (0.95 + prog * 0.45);
        ctx.fillStyle = i % 2 === 0 ? (fx.color || '#facc15') : '#fef08a';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 7 * alpha + 2, 0, Math.PI * 2);
        ctx.fill();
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
    } else if (fx.kind === 'boss_ko_burst') {
      // 🏆 보스 격파 2막 클라이맥스: 16광선 초신성 대폭발 + 집중선 + K.O.! 스탬프!
      const r = 65 + easeOut * 250;
      ctx.globalAlpha = Math.min(1, alpha * 1.4);

      // 16가닥 황금·무지개 초신성 광선
      ctx.save();
      ctx.rotate(prog * 0.8);
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16;
        const len = i % 2 === 0 ? r * 1.25 : r * 0.82;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.82)' : 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - 0.08) * len, Math.sin(a - 0.08) * len);
        ctx.lineTo(Math.cos(a + 0.08) * len, Math.sin(a + 0.08) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 중심 폭발 별
      ctx.fillStyle = '#ffffff';
      starPath(ctx, 0, 0, 12, r * 0.58 * alpha + 18, r * 0.22 * alpha + 8);
      ctx.fill();

      // 통통 튀어 오르는 아케이드 "✨ K.O.!! ✨" 스탬프
      const popScale = prog < 0.25 ? (0.4 + (prog / 0.25) * 0.9) : (1.3 - (prog - 0.25) * 0.22);
      ctx.save();
      ctx.scale(popScale, popScale);
      ctx.font = '900 34px ' + GF;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText('✨ K.O.!! ✨', 0, -14);
      ctx.fillStyle = '#fde047';
      ctx.fillText('✨ K.O.!! ✨', 0, -14);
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

  // ===== 내 필살기 한 번의 합계 =====
  // 같은 필살기(id)의 합계가 늘어날 때마다 부른다. best는 이번 경기에서 지금까지의 최고 기록
  function feedSuperTotal(st, id, dmg, heal, hits, best) {
    if (!st || st.id !== id) st = { id, dmg: 0, heal: 0, hits: 0, shown: 0, pop: 0, idle: 0, best, isBest: false };
    st.dmg = dmg;
    st.heal = heal;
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
    if (st.hits > 1) sub.push(isHeal ? `${st.hits}명 회복` : `적 ${st.hits}명 명중`);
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
    const label = isHeal ? '내 필살기 회복량' : '내 필살기 피해량';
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

  function drawSuperCallout(ctx, width, height, callout) {
    if (!callout || callout.timer <= 0) return;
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
  // 8. 살아 움직이며 몰려오는 입체 독구름 장벽 (점선 제거 · 무블러 60fps 경량 3중 구름층!)
  // =====================================================================
  function drawPoisonCloudBoundary(ctx, worldW, worldH, inset, time, tileSize = 56) {
    if (!inset || inset < 6) return;
    const ins = Math.min(Math.min(worldW, worldH) * 0.46, tileSize + inset);
    const safeW = Math.max(24, worldW - ins * 2);
    const safeH = Math.max(24, worldH - ins * 2);
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.8);

    ctx.save();
    // 1) 바깥쪽 짙은 독안개 장막 (4면 외곽)
    ctx.fillStyle = `rgba(38, 12, 66, ${0.52 + pulse * 0.08})`;
    ctx.fillRect(0, 0, worldW, ins);
    ctx.fillRect(0, worldH - ins, worldW, ins);
    ctx.fillRect(0, ins, ins, safeH);
    ctx.fillRect(worldW - ins, ins, ins, safeH);

    // 2) 외곽 내부 독기 초록빛 소용돌이 패치 (살아있는 안개 질감)
    ctx.fillStyle = `rgba(21, 128, 61, ${0.22 + pulse * 0.08})`;
    const band = Math.min(ins, 68);
    ctx.fillRect(Math.max(0, ins - band), Math.max(0, ins - band), worldW - Math.max(0, ins - band) * 2, band);
    ctx.fillRect(Math.max(0, ins - band), worldH - ins, worldW - Math.max(0, ins - band) * 2, band);
    ctx.fillRect(Math.max(0, ins - band), ins, band, safeH);
    ctx.fillRect(worldW - ins, ins, band, safeH);

    // 3) 4면 경계를 따라 몽글몽글 밀려오는 3중 입체 독구름 덩어리!
    const spacing = 54;
    const drawCloudLine = (x1, y1, x2, y2, nx, ny, seedOffset) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const count = Math.max(2, Math.ceil(len / spacing));
      // Layer A: 짙은 보라색 뒤쪽 구름 그림자 덩어리
      ctx.fillStyle = 'rgba(59, 7, 100, 0.86)';
      ctx.beginPath();
      for (let i = 0; i <= count; i++) {
        const f = i / count;
        const bx = x1 + (x2 - x1) * f;
        const by = y1 + (y2 - y1) * f;
        const drift = Math.sin(time * 1.9 + i * 1.15 + seedOffset) * 8;
        const rad = 34 + Math.sin(time * 2.4 + i * 1.7 + seedOffset) * 7;
        const px = bx - nx * 24 + (ny !== 0 ? drift : 0);
        const py = by - ny * 24 + (nx !== 0 ? drift : 0);
        ctx.moveTo(px + rad, py);
        ctx.arc(px, py, rad, 0, Math.PI * 2);
      }
      ctx.fill();

      // Layer B: 선명한 보라-초록 소용돌이 중간 구름층
      ctx.fillStyle = 'rgba(107, 33, 168, 0.78)';
      ctx.beginPath();
      for (let i = 0; i <= count; i++) {
        const f = i / count;
        const bx = x1 + (x2 - x1) * f;
        const by = y1 + (y2 - y1) * f;
        const sway = Math.cos(time * 2.2 + i * 1.4 + seedOffset) * 7;
        const rad = 26 + Math.cos(time * 2.8 + i * 2.1 + seedOffset) * 6;
        const px = bx - nx * 10 + (ny !== 0 ? sway : 0);
        const py = by - ny * 10 + (nx !== 0 ? sway : 0);
        ctx.moveTo(px + rad, py);
        ctx.arc(px, py, rad, 0, Math.PI * 2);
      }
      ctx.fill();

      // Layer C: 독성 라임그린 선두 구름 능선 + 톡톡 터지는 독기 방울!
      ctx.fillStyle = `rgba(132, 204, 22, ${0.42 + pulse * 0.16})`;
      ctx.beginPath();
      for (let i = 0; i <= count; i++) {
        const f = i / count;
        const bx = x1 + (x2 - x1) * f;
        const by = y1 + (y2 - y1) * f;
        const wisp = Math.sin(time * 3.1 + i * 1.9 + seedOffset) * 6;
        const rad = 16 + Math.sin(time * 3.4 + i * 1.3 + seedOffset) * 4.5;
        const px = bx - nx * 2 + (ny !== 0 ? wisp : 0);
        const py = by - ny * 2 + (nx !== 0 ? wisp : 0);
        ctx.moveTo(px + rad, py);
        ctx.arc(px, py, rad, 0, Math.PI * 2);
      }
      ctx.fill();

      // 선두 독기 거품(버블) 하이라이트
      ctx.fillStyle = `rgba(217, 249, 157, ${0.62 + pulse * 0.22})`;
      ctx.beginPath();
      for (let i = 1; i < count; i += 2) {
        const f = i / count;
        const bx = x1 + (x2 - x1) * f;
        const by = y1 + (y2 - y1) * f;
        const phase = (time * 0.9 + i * 0.37 + seedOffset) % 1;
        const br = (1 - phase) * 5.2 + 1.5;
        const px = bx + nx * (4 + phase * 14) + Math.sin(time * 4 + i) * 5;
        const py = by + ny * (4 + phase * 14) + Math.cos(time * 4 + i) * 5;
        ctx.moveTo(px + br, py);
        ctx.arc(px, py, br, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    // nx, ny는 안전구역 안쪽을 향하는 법선 벡터
    drawCloudLine(ins, ins, worldW - ins, ins, 0, 1, 0.2);               // 상단 벽 -> 아래로 밀려옴
    drawCloudLine(ins, worldH - ins, worldW - ins, worldH - ins, 0, -1, 1.7); // 하단 벽 -> 위로 밀려옴
    drawCloudLine(ins, ins, ins, worldH - ins, 1, 0, 3.1);               // 좌측 벽 -> 오른쪽으로 밀려옴
    drawCloudLine(worldW - ins, ins, worldW - ins, worldH - ins, -1, 0, 4.6); // 우측 벽 -> 왼쪽으로 밀려옴

    // 안전구역 내곽의 은은한 형광 라임 경계 글로우 (정확한 피격 경계 인지용)
    ctx.strokeStyle = `rgba(190, 242, 100, ${0.52 + pulse * 0.24})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(ins, ins, safeW, safeH);
    ctx.restore();
  }

  // =====================================================================
  // 9. 점선 없는 보스 광선 & 돌진 예고 (이중 실선 네온 레일 + 코너 브래킷 + 흐르는 쉐브론!)
  // =====================================================================
  function drawBossBeamLaneTelegraph(ctx, len, width, prog, style, time) {
    const p = Math.max(0, Math.min(1, prog || 0));
    const halfW = width / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * (8 + p * 12));
    const palettes = {
      storm:  { fill: 'rgba(239, 68, 68, 0.16)', charge: 'rgba(250, 204, 21, 0.36)', rail: '#fde047', outer: '#fb7185', chev: 'rgba(254, 240, 138, 0.78)' },
      frost:  { fill: 'rgba(14, 165, 233, 0.16)', charge: 'rgba(56, 189, 248, 0.38)', rail: '#67e8f9', outer: '#f43f5e', chev: 'rgba(224, 242, 254, 0.82)' },
      dragon: { fill: 'rgba(168, 85, 247, 0.18)', charge: 'rgba(244, 63, 94, 0.38)', rail: '#facc15', outer: '#e879f9', chev: 'rgba(254, 240, 138, 0.82)' }
    };
    const pal = palettes[style] || palettes.storm;

    // 1) 반투명 위험 레인 바탕 + 중앙에서 양쪽으로 차오르는 에너지 충전 바!
    ctx.fillStyle = pal.fill;
    ctx.fillRect(10, -halfW, len, width);

    const innerW = width * (0.14 + 0.86 * p);
    ctx.fillStyle = pal.charge;
    ctx.fillRect(10, -innerW / 2, len, innerW);

    // 발사 직전(p > 0.72) 밝은 중심 코어선!
    if (p > 0.65) {
      const hot = (p - 0.65) / 0.35;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.28 + hot * 0.45})`;
      ctx.fillRect(10, -(2 + hot * 4), len, 4 + hot * 8);
    }

    // 2) 양쪽 이중 실선 레일 (점선 완전 제거!)
    ctx.strokeStyle = pal.outer;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, -halfW); ctx.lineTo(10 + len, -halfW);
    ctx.moveTo(10, halfW);  ctx.lineTo(10 + len, halfW);
    ctx.stroke();

    ctx.strokeStyle = pal.rail;
    ctx.globalAlpha = 0.55 + pulse * 0.4;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, -halfW + 5); ctx.lineTo(10 + len, -halfW + 5);
    ctx.moveTo(10, halfW - 5);  ctx.lineTo(10 + len, halfW - 5);
    ctx.stroke();

    // 3) 끝단 코너 브래킷 (깔끔한 아케이드 타깃 마커)
    const endX = 10 + len;
    const br = Math.min(18, halfW * 0.6);
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(endX - br, -halfW); ctx.lineTo(endX, -halfW); ctx.lineTo(endX, -halfW + br);
    ctx.moveTo(endX - br, halfW);  ctx.lineTo(endX, halfW);  ctx.lineTo(endX, halfW - br);
    ctx.stroke();

    // 4) 방향을 따라 흐르는 쉐브론(>>>) 에너지 물결
    const step = 62;
    const offset = (time * (140 + p * 120)) % step;
    const chH = Math.min(18, halfW * 0.52);
    ctx.strokeStyle = pal.chev;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = 28 + offset; x < len - 18; x += step) {
      ctx.moveTo(x - 10, -chH);
      ctx.lineTo(x + 4, 0);
      ctx.lineTo(x - 10, chH);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawBossChargeLaneTelegraph(ctx, len, width, prog, time) {
    const p = Math.max(0, Math.min(1, prog || 0));
    const halfW = width / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * (9 + p * 10));

    // 1) 둥근 캡슐형 위험 경로 바탕 + 진행도 따라 앞으로 밀려오는 돌진 충전 바!
    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, -halfW); ctx.lineTo(len - 18, -halfW);
    ctx.quadraticCurveTo(len, -halfW, len, 0);
    ctx.quadraticCurveTo(len, halfW, len - 18, halfW);
    ctx.lineTo(0, halfW); ctx.closePath();
    ctx.fill();

    const fillLen = Math.max(16, len * p);
    ctx.fillStyle = `rgba(250, 204, 21, ${0.26 + p * 0.24})`;
    ctx.fillRect(0, -halfW + 4, fillLen, width - 8);

    // 충전 선두 밝은 빛 띠
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(Math.max(0, fillLen - 5), -halfW + 3, 5, width - 6);

    // 2) 양쪽 선명한 실선 경고 레일 (점선 없음!)
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -halfW); ctx.lineTo(len - 16, -halfW);
    ctx.moveTo(0, halfW);  ctx.lineTo(len - 16, halfW);
    ctx.stroke();

    ctx.strokeStyle = `rgba(253, 224, 71, ${0.6 + pulse * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -halfW + 6); ctx.lineTo(len - 20, -halfW + 6);
    ctx.moveTo(0, halfW - 6);  ctx.lineTo(len - 20, halfW - 6);
    ctx.stroke();

    // 3) 착지 지점 타깃 반원 마커
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(len - 16, 0, halfW * 0.85, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    // 4) 돌진 방향으로 흐르는 굵은 쉐브론(>>>) 물결
    const step = 58;
    const offset = (time * (165 + p * 110)) % step;
    const chH = Math.min(20, halfW * 0.54);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = 36 + offset; x < len - 28; x += step) {
      ctx.moveTo(x - 12, -chH);
      ctx.lineTo(x + 6, 0);
      ctx.lineTo(x - 12, chH);
    }
    ctx.stroke();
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

  return {
    ANIM_STATE,
    drawTexturedZone,
    drawBossWarningTelegraph,
    drawBossBeamLaneTelegraph,
    drawBossChargeLaneTelegraph,
    drawBossWindupGlow,
    SPAWN_IN_SEC,
    pixelFxSheet,
    pixelFxDur,
    fxLife,
    makeHitSpark,
    makePickBurst,
    drawGroundSlam,
    drawSpawnIn,
    fallDur,
    drawVfxHitSpark,
    drawVfxLightning,
    drawBossPhase2Aura,
    drawStyledProjectile,
    drawStyledLobbed,
    drawRobot,
    drawBlitzItem,
    drawFeverItem,
    drawFeverLanding,
    drawMinimapLanding,
    drawBlitzAura,
    drawBlitzFrame,
    drawBossDefeatRays,
    drawSuperEffect,
    drawSuperCallout,
    feedSuperTotal,
    tickSuperTotal,
    drawSuperTotal,
    computeFall,
    applyDownPose,
    drawFallenActor,
    drawRegenGlow,
    drawStartCountdown,
    drawPoisonCloudBoundary,
    computeLungeOffset,
    computeProceduralPose,
    resolveActorAnimState,
    resolveBossAnimState,
    computeActionPoseOverlay
  };
})();
