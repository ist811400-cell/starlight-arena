// 별빛 아레나 — 학생 화면의 강화 카드 고르기와 내 카드 보기 (모양은 css/cards.css, 목록은 js/power_cards.js)
window.Starlight = window.Starlight || {};

window.Starlight.CardScene = (() => {
  const Cards = window.Starlight.PowerCards;
  const INK = '#2a2136';
  const O = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`;
  // 다른 화면에 없는 그림만 여기서 만든다
  const ART = {
    card: `<g ${O}><rect x="3.5" y="7" width="15" height="21" rx="2.5" fill="#8b5cf6" transform="rotate(-12 11 17)"/><rect x="12" y="4" width="16" height="23" rx="2.5" fill="#fff6dc" transform="rotate(9 20 15)"/></g><path d="m20.500 8.500 2 4.300 4.600.7-3.500 3.200.7 4.700-4-2.300-4.300 1.900 1.100-4.600-3-3.500 4.700-.3Z" fill="#ffc83a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,
    tumbler: `<circle cx="16" cy="20.500" r="10" fill="#ff6f61" ${O}/><path d="M9.500 22a6.500 6.500 0 0 0 13 0Z" fill="#fff6dc"/><circle cx="16" cy="9" r="6.300" fill="#ffe0bd" ${O}/><circle cx="13.700" cy="8.800" r="1.200" fill="${INK}"/><circle cx="18.300" cy="8.800" r="1.200" fill="${INK}"/><path d="M2.500 13.500c-1 4 0 8 2 10.500M29.500 13.500c1 4 0 8-2 10.500" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
    patience: `<circle cx="15" cy="17" r="12" fill="#ffd25a" ${O}/><path d="m7.500 12.500 5 2M22.500 12.500l-5 2" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><rect x="9" y="19.500" width="12" height="5" rx="2" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M13 19.500v5M17 19.500v5" stroke="${INK}" stroke-width="1.500"/><path d="M27 3c-2.500 3.500-3 5-3 6.200a3 3 0 0 0 6 0C30 8 29.500 6.500 27 3Z" fill="#6fd0ff" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/>`,
    cheer: `<g ${O}><path d="m8 19 3 9.500 5-1.500-3-8.500Z" fill="#f2ab2e"/><path d="M3 12.500 8 11l13-8v21L8 20.500l-5-1.500Z" fill="#ff7bb0"/><path d="M8 11v9.500" /></g><path d="m24.500 9 4-2.500M25.500 13.700H30M24.500 18.500l4 2.500" stroke="#ffe08a" stroke-width="2.800" stroke-linecap="round"/>`,
    crisis: `<path d="M16 29C4 20 3 13.500 4 10 5.500 5 12 4 16 9.500 20 4 26.500 5 28 10c1 3.500 0 10-12 19Z" fill="#c9264a" ${O}/><path d="m18.500 6-8 11h5l-3 9.500L22 14h-5.500Z" fill="#ffe08a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    comeback: `<path d="M3 28.500a13 9 0 0 1 26 0Z" fill="#ff9a3d" ${O}/><path d="M16 2.500 27 14h-6v9.500H11V14H5Z" fill="#5ee9a8" ${O}/><path d="M16 6 9.500 12.700" stroke="#e8fff5" stroke-width="2.200" stroke-linecap="round"/>`,
    magnet: `<g fill="none"><path d="M8 27V14a8 8 0 0 1 16 0v13" stroke="${INK}" stroke-width="11.500"/><path d="M8 25.500V14a8 8 0 0 1 16 0v11.500" stroke="#f0475e" stroke-width="7"/><path d="M8 25.500v-5M24 25.500v-5" stroke="#eef3fb" stroke-width="7"/></g>`,
    fourth: `<g ${O}>${[1.8, 9.2, 16.6].map((x) => `<path d="M${x} 27V14c0-3 2.200-6 3-6s3 3 3 6v13Z" fill="#ff8a2a"/>`).join('')}<path d="M24 27V10.500c0-4 2.200-7.500 3-7.500s3 3.500 3 7.500V27Z" fill="#ffe08a"/></g><path d="M1.800 22h6M9.200 22h6M16.600 22h6M24 22h6" stroke="${INK}" stroke-width="2"/>`,
    echo: `<path d="M25.500 9.500A11.500 11.500 0 1 0 27.500 17" fill="none" stroke="${INK}" stroke-width="7.500"/><path d="M25.500 9.500A11.500 11.500 0 1 0 27.500 17" fill="none" stroke="#58d8f3" stroke-width="3.200"/><path d="m29.500 3-1 9.500-8.500-3.500Z" fill="#58d8f3" ${O}/><path d="m16 9.500 2.100 4.700 5.100.6-3.800 3.400 1 5-4.400-2.500-4.400 2.500 1-5-3.800-3.400 5.100-.6Z" fill="#ffc83a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    firework: `<g stroke="${INK}" stroke-width="5.500" stroke-linecap="round"><path d="M16 3v5M16 24v5M3 16h5M24 16h5M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3"/></g><g stroke-width="2.600" stroke-linecap="round"><path d="M16 3v5M16 24v5M3 16h5M24 16h5" stroke="#ff7bb0"/><path d="m7 7 3 3M22 22l3 3M25 7l-3 3M10 22l-3 3" stroke="#58d8f3"/></g><path d="m16 9.500 2.100 4.700 5.100.6-3.800 3.400 1 5-4.400-2.500-4.400 2.500 1-5-3.800-3.400 5.100-.6Z" fill="#ffc83a" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/>`,
    guardian: `<path d="M16 2 29 6.500V15c0 8-5.500 12.500-13 15.500C8.500 27.500 3 23 3 15V6.500Z" fill="#4aa8f5" ${O}/><path d="M16 5.500 26 9v6c0 6-4 9.500-10 12Z" fill="#8fd0ff"/><path d="m16 8.500 2.400 5.300 5.800.7-4.300 3.900 1.200 5.700-5.100-2.900-5.100 2.900 1.200-5.700-4.300-3.900 5.800-.7Z" fill="#ffc83a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    lastshot: `<g fill="none" stroke="${INK}" stroke-width="2.2" stroke-dasharray="3 2.4"><path d="M2 27V15c0-3 2-5.500 3-5.500S8 12 8 15v12Z"/><path d="M10 27V15c0-3 2-5.500 3-5.500s3 2.500 3 5.500v12Z"/></g><path d="M18.500 28.500V12c0-5 3.300-9 5-9s5 4 5 9v16.500Z" fill="#ffc83a" ${O}/><path d="M18.500 22h10" stroke="${INK}" stroke-width="2.200"/><path d="M22 13c0-2.500.7-4.300 1.500-5.500" fill="none" stroke="#fff6dc" stroke-width="2.200" stroke-linecap="round"/>`,
    giant: `<path d="M4 29V15C4 7 9 2.500 16 2.500S28 7 28 15v14Z" fill="#9b7be0" ${O}/><path d="m8.500 11 5 2.500M23.500 11l-5 2.500" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/><path d="M11 25.500h10" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/><circle cx="16" cy="17.500" r="7" fill="none" stroke="#fff" stroke-width="5"/><circle cx="16" cy="17.500" r="7" fill="none" stroke="#f0475e" stroke-width="2.600"/><path d="M16 8v5M16 22v5M6.500 17.500h5M20.500 17.500h5" stroke="#f0475e" stroke-width="2.600" stroke-linecap="round"/>`,
    crate: `<rect x="3" y="8" width="26" height="21" rx="2.500" fill="#c98645" ${O}/><path d="M3 14.500h26M3 22.500h26" stroke="${INK}" stroke-width="2"/><path d="m17 8-3 6.500 4.500 3-3.500 5 2 6.500" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="m16 1 2.100 4.700 5.100.6-3.800 3.400 1 5-4.400-2.500-4.400 2.500 1-5-3.800-3.400 5.100-.6Z" fill="#ffc83a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    orbit: `<ellipse cx="16" cy="18" rx="13" ry="7.500" fill="none" stroke="${INK}" stroke-width="5.500"/><ellipse cx="16" cy="18" rx="13" ry="7.500" fill="none" stroke="#e6fbff" stroke-width="2.200"/><circle cx="15" cy="16.500" r="6.500" fill="#ff8a2a" ${O}/><path d="m24.500 3.500 2 4.300 4.700.6-3.500 3.200 1 4.700-4.200-2.300-4.200 2.300 1-4.700-3.500-3.200 4.700-.6Z" fill="#58d8f3" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    reach: `<path d="M4.500 24.500 8 19l2.500 6 4-6.500 2.500 5.500" fill="none" stroke="${INK}" stroke-width="6.500" stroke-linejoin="round" stroke-linecap="round"/><path d="M4.500 24.500 8 19l2.500 6 4-6.500 2.500 5.500" fill="none" stroke="#dfe8f5" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round"/><path d="M14 17.500 18 6.500C19.500 3 24 2 27 4.500s3.500 7 1.500 10.500l-5.500 9Z" fill="#ff5c5c" ${O}/><path d="M14 17.500 23 24l-2.500 4.500-9.500-7Z" fill="#fff6dc" ${O}/><path d="M20.500 9c.7-1.700 2-2.500 3.500-2.500" fill="none" stroke="#ffd0d0" stroke-width="2.200" stroke-linecap="round"/>`,
    superpow: `<path transform="translate(14 19) scale(1.2)" d="m0-10 2.900 6.200 6.800.8-5 4.600 1.300 6.700L0 5l-6 3.300 1.300-6.700-5-4.600 6.800-.8Z" fill="#ffc83a" stroke="${INK}" stroke-width="2.0" stroke-linejoin="round"/><path d="M25 2 31 9.500h-3.500V17h-5V9.500H19Z" fill="#5ee9a8" ${O}/>`,
    barrier: `<circle cx="16" cy="16" r="13.500" fill="#8fdcff" ${O}/><circle cx="16" cy="16" r="10.500" fill="#c9f0ff"/><path transform="translate(16 17) scale(0.82)" d="m0-10 2.900 6.200 6.800.8-5 4.600 1.300 6.700L0 5l-6 3.300 1.300-6.700-5-4.600 6.800-.8Z" fill="#ffc83a" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M6 13c1-3.500 3.500-6 6.500-7" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round"/>`,
    share: `<path d="M16 27.500C12 24.500 7 24 2.500 25V11c4.500-1 9.500-.5 13.500 2.500 4-3 9-3.500 13.500-2.500v14c-4.500-1-9.500-.5-13.500 2.500Z" fill="#fff6dc" ${O}/><path d="M16 13.500v14" stroke="${INK}" stroke-width="2.200"/><path d="M6 16.500c2-.2 4 .1 6 1M6 20.500c2-.2 4 .1 6 1M26 20.500c-2-.2-4 .1-6 1" fill="none" stroke="#b79a6a" stroke-width="1.800" stroke-linecap="round"/><path d="M21 15.500c-6.500-4.500-7-8-6.400-10C15.500 2.700 19 2.300 21 5.200c2-2.900 5.500-2.500 6.400.3.600 2 .1 5.500-6.400 10Z" fill="#ff5c84" ${O}/>`,
    calm: `<path d="M16 29.500C4 21 2.500 14 3.500 10 5 4.500 12 3.500 16 9c4-5.500 11-4.500 12.500 1 1 4-.5 11-12.500 19.500Z" fill="#ff7bb0" ${O}/><path d="M8.500 14.500c.8-1.600 3-1.600 3.800 0M19.700 14.500c.8-1.600 3-1.600 3.800 0M11.500 18.500c2 3.300 7 3.300 9 0" fill="none" stroke="${INK}" stroke-width="2.200" stroke-linecap="round"/><path d="M7 9.500c.7-1.200 1.700-1.800 3-1.800" fill="none" stroke="#ffe0ee" stroke-width="2.200" stroke-linecap="round"/>`,
    second: `<path d="M10.500 2.500 18.500 6v7c0 5-3.500 7.800-8 9.500-4.500-1.700-8-4.500-8-9.500V6Z" fill="#8b5cf6" ${O}/><path d="M20.500 9 29 12.500V20c0 5-3.800 8.300-8.500 10-4.700-1.700-8.500-5-8.500-10v-7.500Z" fill="#ffc83a" ${O}/><path d="M20.500 14v11M15 19.500h11" stroke="${INK}" stroke-width="6.500" stroke-linecap="round"/><path d="M20.500 14v11M15 19.500h11" stroke="#fff" stroke-width="2.800" stroke-linecap="round"/>`,
    twin: `<path d="M1.500 27.500 8 21M12.500 30l5-5" stroke="${INK}" stroke-width="5.500" stroke-linecap="round"/><path d="M1.500 27.500 8 21M12.500 30l5-5" stroke="#ffe08a" stroke-width="2.200" stroke-linecap="round"/><path transform="translate(12 12.5) scale(0.98)" d="m0-10 2.900 6.200 6.800.8-5 4.600 1.300 6.700L0 5l-6 3.300 1.300-6.700-5-4.600 6.800-.8Z" fill="#58d8f3" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path transform="translate(22 19) scale(0.86)" d="m0-10 2.900 6.200 6.800.8-5 4.600 1.300 6.700L0 5l-6 3.300 1.300-6.700-5-4.600 6.800-.8Z" fill="#ffc83a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`,
    lastblast: `<path d="M16 1.500c1.500 5 9.500 8.500 9.500 17A9.500 10.500 0 0 1 16 30a9.500 10.500 0 0 1-9.500-11.500c0-3.500 2-6 3.500-7.500.5 2 1.500 3 2.500 3.500C12 9.500 13.500 5 16 1.500Z" fill="#f4512c" ${O}/><path d="m16 13.500 2 4.300 4.700.6-3.500 3.200 1 4.700-4.200-2.300-4.200 2.300 1-4.700-3.500-3.200 4.700-.6Z" fill="#ffe08a" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/>`
  };
  const ICON = {
    power: 'i-power', tough: 'i-heart', swift: 'i-speed', reload: 'i-auto', charge: 'i-super',
    regen: 'i-support', rescuer: 'i-hand', quizzer: 'i-book', bigshot: 'i-shot', together: 'i-people'
  };
  const icon = (id) => `<svg class="sl-ico" aria-hidden="true"><use href="#${ICON[id] || `c-${id}`}"/></svg>`;

  let root = null;
  let opt = {}; // { send, sound, onChange }
  let st = { lv: {}, no: 1, left: 0, offer: null, redraw: 0, shards: 0, bonus: 0, gain: null };
  let mode = ''; // '' 닫힘 | 'pick' 고르기 | 'view' 내 카드 보기
  let chosen = null;
  let sent = false; // 고른 카드를 보내고 답을 기다리는 중
  let busy = 0; // 받은 카드를 보여 주는 동작의 타이머
  let autoTimer = 0;
  const $ = (s) => root.querySelector(s);

  function build() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = Object.entries(ART).map(([id, d]) => `<symbol id="c-${id}" viewBox="0 0 32 32">${d}</symbol>`).join('');
    root = document.createElement('div');
    root.id = 'card-scene';
    root.className = 'card-scene hidden';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-labelledby', 'cs-title');
    root.innerHTML = `
      <div class="cs-rays" aria-hidden="true"></div>
      <h2 class="res-title sl-ink"><svg class="sl-ico" aria-hidden="true"><use href="#c-card"/></svg><span id="cs-title"></span></h2>
      <p class="cs-sub sl-ink" role="status"></p>
      <div class="cs-synergy" aria-label="카드 시너지 세트"></div>
      <div class="cs-cards"></div>
      <div class="cs-foot">
        <button class="cs-btn cs-later sl-ink"></button>
        <button class="sl-start cs-ok"><i aria-hidden="true"></i><b class="sl-ink">이 카드로!</b></button>
        <button class="cs-btn cs-redraw sl-ink"><svg class="sl-ico" aria-hidden="true"><use href="#i-swap"/></svg><span>다시 뽑기</span></button>
      </div>`;
    document.body.append(svg, root);
    $('.cs-later').addEventListener('click', () => { opt.sound('click'); close(); });
    $('.cs-ok').addEventListener('click', confirm);
    $('.cs-redraw').addEventListener('click', () => {
      if (busy || sent || !st.redraw) return;
      opt.sound('click');
      opt.send({ type: 'redraw_cards', no: st.no });
    });
    $('.cs-cards').addEventListener('click', (e) => {
      const b = e.target.closest('.pc');
      if (!b || mode !== 'pick' || busy || sent) return;
      opt.sound('click');
      chosen = b.dataset.id;
      root.querySelectorAll('.pc').forEach((n) => {
        n.classList.toggle('on', n === b);
        n.setAttribute('aria-pressed', String(n === b));
      });
      renderSynergy(chosen);
      $('.cs-ok').classList.remove('wait');
    });
  }

  // 카드 한 장. lv: 이 카드를 받으면(또는 가진 것이면 지금) 몇 단계인지
  function cardHtml(id, lv, tag) {
    const c = Cards.BY_ID[id];
    const t = Cards.TAGS && c.tag ? Cards.TAGS[c.tag] : null;
    const gems = c.type === 'legend' ? '' : `<span class="pc-gems" aria-label="${lv}단계">${c.v.map((_, i) => `<i class="${i < lv ? 'on' : ''}${tag === 'button' && i === lv - 1 ? ' new' : ''}"></i>`).join('')}</span>`;
    return `<${tag} class="pc ${c.type}" data-id="${id}"${tag === 'button' ? ' aria-pressed="false"' : ''}>
      <span class="pc-face"><span class="pc-head-tags"><span class="pc-type">${Cards.TYPE_NAME[c.type]}</span>${t ? `<span class="pc-tag tag-${t.id}">${t.icon} ${t.name}</span>` : ''}</span>
      <span class="pc-art">${icon(id)}</span>
      <b class="pc-name sl-ink">${c.name}</b>${gems}
      <span class="pc-text">${Cards.describe(id, lv)}</span>
      ${c.where ? `<span class="pc-where">${Cards.WHERE_NAME[c.where]}</span>` : ''}</span></${tag}>`;
  }

  function renderSynergy(previewCardId) {
    const box = $('.cs-synergy');
    if (!box || !Cards.TAGS || !Cards.activeSynergies) return;
    const simLv = { ...st.lv };
    let previewTag = '';
    if (previewCardId && Cards.BY_ID[previewCardId]) {
      simLv[previewCardId] = (simLv[previewCardId] || 0) + 1;
      previewTag = Cards.BY_ID[previewCardId].tag || '';
    }
    const syn = Cards.activeSynergies(simLv);
    box.innerHTML = Object.values(Cards.TAGS).map((t) => {
      const n = syn.counts[t.id] || 0;
      const act = syn.active[t.id];
      const tiers = Cards.SYNERGIES[t.id];
      const target = n >= 2 ? 4 : 2;
      const cls = `syn-pill tag-${t.id}${act ? (act.need >= 4 ? ' tier4' : ' tier2') : ''}${previewTag === t.id ? ' preview' : ''}`;
      const tip = act ? act.label : `${tiers[0].need}장: ${tiers[0].label}`;
      return `<span class="${cls}" title="${t.name} 시너지 (${tip})"><b>${t.icon} ${t.name} ${n}/${target}</b><em>${tip}</em></span>`;
    }).join('');
  }

  const legendNow = () => Cards.isLegendPick(st.no);

  function render() {
    const pick = mode === 'pick';
    root.classList.toggle('view', !pick);
    root.classList.toggle('legend', pick && legendNow());
    root.classList.remove('got');
    chosen = null;
    sent = false;
    const list = pick ? st.offer : Cards.LIST.filter((c) => st.lv[c.id]).map((c) => c.id);
    $('#cs-title').textContent = pick ? (legendNow() ? '전설 카드가 나왔어요!' : '강화 카드를 골라요!') : '내 강화 카드';
    $('.cs-sub').textContent = pick
      ? (st.left > 1 ? `한 장을 골라요. 고를 카드가 ${st.left}번 남았어요` : '한 장을 골라요. 같은 속성 2장·4장이 모이면 세트 효과가 켜져요!')
      : (st.bonus >= Cards.SHARD.maxBonus ? '별 조각 보너스 카드를 모두 받았어요!' : `별 조각 ${st.shards}/${Cards.SHARD.need} · 다 모으면 보너스 카드 1장`);
    renderSynergy(null);
    $('.cs-cards').innerHTML = list.map((id) => cardHtml(id, (st.lv[id] || 0) + (pick ? 1 : 0), pick ? 'button' : 'div')).join('');
    $('.cs-cards').dataset.n = list.length > 12 ? 'many' : (list.length > 3 ? 'some' : 'few');
    $('.cs-ok').classList.toggle('hidden', !pick);
    $('.cs-ok').classList.add('wait');
    $('.cs-redraw').classList.toggle('hidden', !pick);
    $('.cs-redraw').classList.toggle('off', !st.redraw);
    $('.cs-redraw span').textContent = st.redraw ? '다시 뽑기' : '퀴즈 2개 맞히면 다시 뽑기';
    $('.cs-later').textContent = pick ? '나중에' : '닫기';
  }

  function open(want) {
    clearTimeout(autoTimer);
    if (!root) return;
    mode = want || (st.offer ? 'pick' : 'view');
    render();
    root.classList.remove('hidden');
    if (mode === 'pick') opt.sound(legendNow() ? 'legend' : 'deal');
  }

  function close() {
    clearTimeout(autoTimer);
    clearTimeout(busy);
    busy = 0;
    mode = '';
    if (root) root.classList.add('hidden');
  }

  function confirm() {
    if (!chosen || busy || sent) return;
    sent = true;
    $('.cs-ok').classList.add('wait');
    opt.send({ type: 'pick_card', id: chosen, no: st.no });
  }

  // 서버가 알려 준 내 카드 상태
  function onState(msg) {
    const before = st;
    st = { lv: msg.lv || {}, no: msg.no, left: msg.left, offer: msg.offer, redraw: msg.redraw, shards: msg.shards || 0, bonus: msg.bonus || 0, gain: msg.gain || null };
    opt.onChange(st);
    if (mode === 'pick') {
      if (sent && st.no > before.no) {
        // 고른 카드가 커지며 내 것이 된다
        const id = chosen;
        root.classList.add('got');
        root.querySelectorAll('.pc').forEach((n) => n.classList.toggle('won', n.dataset.id === id));
        $('.cs-sub').textContent = `${Cards.BY_ID[id].name} 획득!`;
        opt.sound('got');
        busy = setTimeout(() => {
          busy = 0;
          if (st.offer) open('pick'); else close();
        }, 1250);
      } else if (!st.offer) close();
      else if (!busy && String(st.offer) !== String(before.offer)) open('pick');
    } else if (mode === 'view') render();
  }

  // 결과나 대기실이 자리를 잡은 뒤 저절로 펼친다. ok(): 지금 펼쳐도 되는지
  function autoOpen(delay, ok) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => { if (st.offer && !mode && ok()) open('pick'); }, delay);
  }

  // 결과 돌판의 별 조각 칸: 받은 까닭과 모은 조각, 1분 활약 점수
  const KIND = { damage: '딜', heal: '치료', rescue: '구조', kill: '처치', quiz: '퀴즈' };
  function shardHtml() {
    const g = st.gain;
    if (!g) return '';
    const S = Cards.SHARD;
    const why = g.why.map((w) => (
      w.k === 'win' ? '승리'
      : w.k === 'best' ? '내 최고 기록!'
      : w.k === 'guess' ? '우승 맞힘!'
      : w.k === 'streak' ? '퀴즈 3연속!'
      : w.k === 'cheer' ? '응원 퀴즈!'
      : `${KIND[w.kind]} ${w.n}등`
    ));
    const plus = g.full ? 0 : why.length;
    const slots = g.full ? '' : `<span class="rs-slots" aria-label="별 조각 ${st.shards}개">${Array.from({ length: S.need }, (_, i) => `<i class="${g.card || i < st.shards ? 'on' : ''}${g.card || (i < st.shards && i >= st.shards - plus) ? ' new' : ''}"></i>`).join('')}</span>`;
    const head = g.card ? '보너스 카드 1장!' : (g.full ? '보너스 카드를 모두 받았어요' : `별 조각 ${st.shards}/${S.need}`);
    const chips = why.map((t) => `<em>${t}${g.full ? '' : ' <b>+1</b>'}</em>`).join('') || '<small>이기거나, 3등 안에 들거나, 내 최고 기록을 넘으면 받아요</small>';
    const n = (v) => v.toLocaleString();
    const rec = !g.old ? '첫 기록이에요!' : (g.score >= g.goal ? `예전 최고 ${n(g.old)}` : `${n(g.goal)}을 넘으면 최고 기록`);
    const today = g.today ? '<div class="rs-today"><svg class="sl-ico" aria-hidden="true"><use href="#i-star"/></svg>내가 오늘의 별! 다음 판에 별을 달아요</div>' : '';
    return `${today}<div class="rs-top"><strong>${head}</strong>${slots}</div><div class="rs-why">${chips}</div><p>1분 활약 점수 <b>${n(g.score)}</b> · ${rec}</p>`;
  }

  // 결과 화면 아래에 놓는 작은 그림 줄
  const strip = () => Cards.LIST.filter((c) => st.lv[c.id])
    .map((c) => `<span class="cs-mini ${c.type}" title="${c.name}">${icon(c.id)}${c.type === 'legend' ? '' : `<b>${st.lv[c.id]}</b>`}</span>`).join('');

  function init(options) {
    opt = options;
    build();
  }

  return { init, onState, open, close, autoOpen, strip, shardHtml, get state() { return st; }, get isOpen() { return !!mode; } };
})();
