// 별빛 아레나 — 보스전 시작 전 패턴 그림(SVG 도식 + 보스 일러스트) 요약 인트로 모듈 (싱글·멀티 공용)
window.Starlight = window.Starlight || {};

window.Starlight.BossIntro = (() => {
  const DIAGRAMS = {
    charge: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <rect x="28" y="21" width="82" height="34" rx="10" fill="rgba(239,68,68,0.28)" stroke="#facc15" stroke-width="2" stroke-dasharray="5 3"/>
        <path d="M52 29 L62 38 L52 47 M70 29 L80 38 L70 47 M88 29 L98 38 L88 47" stroke="#fef08a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="24" cy="38" r="14" fill="#ef4444" stroke="#fef08a" stroke-width="2.5"/>
        <circle cx="78" cy="11" r="6" fill="#38bdf8" stroke="#fff" stroke-width="1.5"/>
        <path d="M78 24 L78 18" stroke="#4ade80" stroke-width="2.5" marker-end="none"/>
        <text x="90" y="14" fill="#86efac" font-size="9" font-weight="900">피해!</text>
      </svg>`,
    circle_drop: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <circle cx="46" cy="40" r="26" fill="rgba(239,68,68,0.22)" stroke="#fb7185" stroke-width="2.5" stroke-dasharray="5 3"/>
        <circle cx="46" cy="40" r="17" fill="rgba(250,204,21,0.45)"/>
        <text x="46" y="45" text-anchor="middle" font-size="16">☄️</text>
        <circle cx="96" cy="40" r="8" fill="#38bdf8" stroke="#fff" stroke-width="2"/>
        <path d="M72 40 L84 40" stroke="#4ade80" stroke-width="3" stroke-linecap="round"/>
        <text x="96" y="61" text-anchor="middle" fill="#86efac" font-size="9" font-weight="900">안전!</text>
      </svg>`,
    cross_beam: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <rect x="49" y="4" width="22" height="68" fill="rgba(244,63,94,0.42)" stroke="#fb7185" stroke-width="1.8" stroke-dasharray="4 3"/>
        <rect x="8" y="27" width="104" height="22" fill="rgba(244,63,94,0.42)" stroke="#fb7185" stroke-width="1.8" stroke-dasharray="4 3"/>
        <circle cx="60" cy="38" r="11" fill="#7c3aed" stroke="#fde047" stroke-width="2"/>
        <circle cx="24" cy="15" r="6" fill="#4ade80"/>
        <circle cx="96" cy="61" r="6" fill="#4ade80"/>
        <text x="24" y="18" text-anchor="middle" fill="#052e16" font-size="8" font-weight="900">O</text>
        <text x="96" y="64" text-anchor="middle" fill="#052e16" font-size="8" font-weight="900">O</text>
      </svg>`,
    x_beam: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <g transform="translate(60,38) rotate(45)">
          <rect x="-10" y="-44" width="20" height="88" fill="rgba(34,211,238,0.34)" stroke="#fb7185" stroke-width="1.8" stroke-dasharray="4 3"/>
          <rect x="-44" y="-10" width="88" height="20" fill="rgba(34,211,238,0.34)" stroke="#fb7185" stroke-width="1.8" stroke-dasharray="4 3"/>
        </g>
        <circle cx="60" cy="38" r="11" fill="#0f766e" stroke="#99f6e4" stroke-width="2"/>
        <circle cx="60" cy="11" r="6" fill="#4ade80"/>
        <circle cx="19" cy="38" r="6" fill="#4ade80"/>
        <circle cx="101" cy="38" r="6" fill="#4ade80"/>
      </svg>`,
    hazard_zone: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <circle cx="38" cy="38" r="24" fill="rgba(220,38,38,0.38)" stroke="#ef4444" stroke-width="3"/>
        <path d="M20 26 L50 56 M28 18 L58 48 M16 38 L38 60" stroke="rgba(15,23,42,0.55)" stroke-width="4"/>
        <text x="38" y="42" text-anchor="middle" fill="#fef08a" font-size="11" font-weight="900">⚠️위험</text>
        <circle cx="88" cy="38" r="22" fill="rgba(34,197,94,0.32)" stroke="#4ade80" stroke-width="3"/>
        <text x="88" y="42" text-anchor="middle" fill="#bbf7d0" font-size="11" font-weight="900">💚회복</text>
      </svg>`,
    star_8beam: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <g stroke="#f43f5e" stroke-width="6" stroke-opacity="0.55">
          <line x1="60" y1="4" x2="60" y2="72"/>
          <line x1="12" y1="38" x2="108" y2="38"/>
          <line x1="22" y1="10" x2="98" y2="66"/>
          <line x1="98" y1="10" x2="22" y2="66"/>
        </g>
        <circle cx="60" cy="38" r="12" fill="#6b21a8" stroke="#facc15" stroke-width="2.5"/>
        <circle cx="42" cy="14" r="5" fill="#4ade80"/>
        <circle cx="78" cy="62" r="5" fill="#4ade80"/>
      </svg>`,
    quiz_ult: `
      <svg viewBox="0 0 120 76" class="pat-svg" aria-hidden="true">
        <rect x="0" y="0" width="120" height="76" rx="10" fill="#0f172a"/>
        <circle cx="40" cy="38" r="22" fill="rgba(239,68,68,0.22)" stroke="#fde047" stroke-width="3"/>
        <text x="40" y="43" text-anchor="middle" font-size="18">🛡️</text>
        <path d="M65 38 L78 38" stroke="#4ade80" stroke-width="3.5" stroke-linecap="round"/>
        <rect x="81" y="21" width="30" height="34" rx="8" fill="#10b981" stroke="#a7f3d0" stroke-width="2"/>
        <text x="96" y="43" text-anchor="middle" fill="#022c22" font-size="14" font-weight="900">Q</text>
      </svg>`
  };

  const BOSS_GUIDES = {
    slime: [
      { svg: 'charge', title: '점프 예고 돌진', desc: '노란 화살표(>>>) 경로 밖으로 옆으로 피하세요!' },
      { svg: 'circle_drop', title: '점액 낙하 & 장판', desc: '빨간 원이 차오르기 전에 밖으로 이동!' },
      { svg: 'quiz_ult', title: '대필살기 [Q] 저지', desc: '체력 50%에서 퀴즈를 맞히면 보스가 기절해요!' }
    ],
    storm_king: [
      { svg: 'cross_beam', title: '십자(+) 번개 레인', desc: '긴 빨간 십자 길을 피해 모서리 안전구역으로!' },
      { svg: 'charge', title: '고속 번개 돌진', desc: '화살표 예고 후 상자를 부수며 빠르게 돌진해요!' },
      { svg: 'quiz_ult', title: '천둥 대벼락 저지', desc: '2번 발동! 제한시간 안에 퀴즈로 막아내세요!' }
    ],
    lava_golem: [
      { svg: 'circle_drop', title: '연쇄 화산 운석 & 마그마', desc: '붉은 경고 링이 차오르기 전에 피하세요! 용암 지대가 남아요!' },
      { svg: 'charge', title: '화염 돌진 + 50% 오라 각성', desc: '체력 50% 이하 2페이즈! 주황 마그마 오라와 함께 공격이 빨라져요!' },
      { svg: 'quiz_ult', title: '화산 대폭발 저지', desc: '2번 발동! 반 친구들과 힘을 합쳐 퀴즈로 기절시키세요!' }
    ],
    frost_yeti: [
      { svg: 'x_beam', title: 'X자·십자(+) 교차 빙결 광선', desc: '2페이즈 서리 오라 각성! X자와 십자 광선이 번갈아 뻗어요!' },
      { svg: 'charge', title: '2연속 빙결 급습 돌진', desc: '체력 50% 이하에서 돌진을 2번 연속 시전해요! 끝까지 피하세요!' },
      { svg: 'quiz_ult', title: '절대영도 빙하 폭풍 저지', desc: '3번 발동! 2연속 나선 창 탄막과 빙판을 피해 버티세요!' }
    ],
    star_dragon: [
      { svg: 'star_8beam', title: '8방향 회전 별빛 광선', desc: '2페이즈 성운 오라 폭주! 8방향 교차 광선 + 번개 낙뢰가 쏟아져요!' },
      { svg: 'charge', title: '2연속 급습 + 별빛 폭발', desc: '초고속 2연속 돌진 착지마다 8방향 별빛 탄막이 터집니다!' },
      { svg: 'quiz_ult', title: '초신성 대필살기 3연 저지', desc: '외곽 폭풍도 조여와요! 협동 퀴즈로 기절시키고 마무리하세요!' }
    ]
  };

  function getGuideForBoss(bossId) {
    return BOSS_GUIDES[bossId] || BOSS_GUIDES.slime;
  }

  function renderInto(container, info) {
    const Sprites = window.Starlight.Sprites;
    const bossImg = Sprites ? Sprites.getBossPath(info.bossId) : 'assets/sprites/boss_slime.png';
    const guide = getGuideForBoss(info.bossId);
    const cardsHtml = guide.map((g) => `
      <div class="bi-pat-card">
        <div class="bi-svg-box">${DIAGRAMS[g.svg] || ''}</div>
        <div class="bi-pat-title">${g.title}</div>
        <div class="bi-pat-desc">${g.desc}</div>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="bi-header">
        <div class="bi-boss-portrait">
          <img src="${bossImg}" alt="${info.bossName}" />
        </div>
        <div class="bi-boss-meta">
          <div class="bi-stage-tag">🏰 ${info.stage}단계 보스 등장!</div>
          <h2 class="bi-boss-name">${info.bossName}</h2>
          <div class="bi-boss-sub">${info.subtitle || ''} · HP <strong>${Number(info.maxHp || 0).toLocaleString()}</strong></div>
        </div>
      </div>

      <div class="bi-section-label">👀 전투 전 패턴 한눈에 보기!</div>
      <div class="bi-pat-grid">${cardsHtml}</div>

      <div class="bi-legend-bar">
        <span class="bi-leg leg-heal">💚 초록 꽃밭 = 우리 팀 회복</span>
        <span class="bi-leg leg-ally">🎨 페인트 물감 = 아군(안전)</span>
        <span class="bi-leg leg-danger">🔥❄️⚡ 불꽃·빙판·감전·점액 = 위험!</span>
      </div>

      ${info.manualHold
        ? `<div class="bi-timer-row">
             <div id="bi-countdown-text" class="bi-countdown-text" style="color:#7dd3fc;">
               ${info.allowSkip
                 ? '👩‍🏫 패턴을 충분히 확인한 뒤 아래 버튼(또는 Space/Enter)으로 시작하세요!'
                 : '👀 보스 패턴을 잘 읽어 두세요! 선생님이 [전투 시작]을 누르면 출발합니다!'}
             </div>
           </div>`
        : `<div class="bi-timer-row">
             <div class="bi-timer-track"><div id="bi-timer-fill" class="bi-timer-fill" style="width:100%;"></div></div>
             <div id="bi-countdown-text" class="bi-countdown-text">${Math.ceil(info.duration || 10)}초 후 전투 시작!</div>
           </div>`}
      ${info.allowSkip ? '<div style="margin-top:12px;"><button id="btn-bi-skip" class="btn-primary" style="padding:11px 28px;font-size:16px;">🚀 패턴 확인 완료! 전투 시작!</button></div>' : ''}
    `;
  }

  return { renderInto, getGuideForBoss };
})();
