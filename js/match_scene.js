// 경기 시작 소개와 끝 장면 (학생·교사 화면 공용). 모양은 css/match_scene.css
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TITLES = { battle_royale: '별빛 쇼다운', team_star: '별 모으기 팀전', team_kill: '처치 대결 팀전', team_zone: '별빛 거점 점령전' };
  const COUNT = 310; // 숫자를 세기 시작하는 때 (스냅샷의 cd, 1/100초). 여기까지 소개를 보여 준다
  const TIME = { splash: 2000, star: 3000, introMax: 7000 };

  const box = document.createElement('div');
  box.className = 'ms hidden';
  box.id = 'match-scene';
  document.body.appendChild(box);

  let timer = 0;
  let introOn = false;
  let next = null; // 끝 장면에서 다음으로 넘기기

  const pic = (ch) => `assets/sprites/char_${esc(ch)}.png`;
  const face = (p, cls = '', tag = '') => `<div class="ms-face ${cls}">${tag ? `<em>${tag}</em>` : ''}<img src="${pic(p.ch)}" alt="" /><b>${esc(p.n)}</b></div>`;

  function show(cls, html) {
    clearTimeout(timer);
    box.className = `ms ${cls}`;
    box.innerHTML = `<div class="ms-rays" aria-hidden="true"></div>${html}`;
  }

  function close() {
    clearTimeout(timer);
    introOn = false;
    next = null;
    box.className = 'ms hidden';
    box.innerHTML = '';
  }

  // msg: 서버의 match_intro. myId: 학생 화면의 나 (교사 화면은 없음)
  function intro(msg, myId) {
    const sides = msg.sides || [];
    const mine = myId ? sides.findIndex((s) => s.some((p) => p.id === myId)) : -1;
    const title = `<h2 class="ms-title sl-ink">${msg.duo ? '2인 ' : ''}${TITLES[msg.gameMode] || ''}</h2><p class="ms-map">${esc(msg.map)}</p>`;
    let body;
    if (msg.gameMode !== 'battle_royale') {
      const side = (i) => {
        const team = [...sides[i]].sort((a, b) => (b.id === myId) - (a.id === myId));
        return `<section class="ms-side ${i ? 'red' : 'blue'}" data-size="${team.length > 9 ? 's' : team.length > 4 ? 'm' : 'l'}"><h3 class="sl-ink">${i ? '빨강' : '파랑'} 팀${mine === i ? '<small>우리 팀</small>' : ''}${msg.hp && msg.hp[i] > 1.005 ? `<small>인원이 적어 체력 +${Math.round((msg.hp[i] - 1) * 100)}%</small>` : ''}</h3><div class="ms-faces">${team.map((p) => face(p, p.id === myId ? 'me' : '')).join('')}</div></section>`;
      };
      body = `<div class="ms-versus">${side(0)}<b class="ms-vs sl-ink">VS</b>${side(1)}</div>`;
    } else {
      const rest = sides.filter((_, i) => i !== mine);
      const small = `<div class="ms-rest" data-size="${mine < 0 ? 'l' : 's'}">${rest.map((s) => `<div class="ms-pair">${s.map((p) => face(p)).join('')}</div>`).join('')}</div>`;
      const me = mine < 0 ? '' : `<div class="ms-mine">${[...sides[mine]].sort((a, b) => (b.id === myId) - (a.id === myId)).map((p) => face(p, 'big', p.id === myId ? '나' : '내 짝')).join('')}</div>`;
      const line = mine < 0 ? `${sides.length}${msg.duo ? '팀' : '명'}이 겨뤄요!` : `${rest.length}${msg.duo ? '팀' : '명'}과 겨뤄요!`;
      body = `${me}<p class="ms-line sl-ink">${line}</p>${small}`;
    }
    show(`intro${msg.gameMode === 'battle_royale' ? ' br' : ' team'}`, `${title}${body}`);
    introOn = true;
    timer = setTimeout(close, TIME.introMax); // 연결이 끊겨도 화면을 가린 채 남지 않게
  }

  // 스냅샷이 올 때마다: 숫자를 셀 때가 되면 소개를 걷는다
  function tick(cd) {
    if (!introOn || cd > COUNT) return;
    introOn = false;
    clearTimeout(timer);
    box.classList.add('out');
    timer = setTimeout(close, 320);
  }

  const WHY = {
    damage: () => '가장 힘차게 공격했어요!',
    heal: () => '체력을 많이 채워 줬어요!',
    kill: (n) => `상대를 ${n}번 쓰러뜨렸어요!`,
    rescue: (n) => `친구를 ${n}번 구했어요!`,
    quiz: (n) => `퀴즈를 ${n}개 맞혔어요!`
  };

  // 끝 장면: 결과 한마디 → 오늘의 별 → done(). 누르면 다음으로 넘어간다
  // o: { word, sub, tone('win'|'good'|'end'), heroes: [캐릭터], today, myId, onStar }. word가 없으면 바로 오늘의 별로 간다
  function outro(o, done) {
    const steps = [];
    if (o.word) {
      steps.push(() => {
        show(`outro ${o.tone}`, `<div class="ms-heroes">${(o.heroes || []).slice(0, 3).map((ch) => `<img src="${pic(ch)}" alt="" />`).join('')}</div><h2 class="ms-word sl-ink">${esc(o.word)}</h2><p class="ms-sub sl-ink">${esc(o.sub)}</p>`);
        return TIME.splash;
      });
    }
    const t = o.today;
    if (t) {
      steps.push(() => {
        const mine = t.id === o.myId;
        show('outro star', `<h2 class="ms-title sl-ink">${mine ? '내가 오늘의 별!' : '오늘의 별'}</h2><div class="ms-spot"><img src="${pic(t.charId)}" alt="" /></div><b class="ms-name sl-ink">${esc(t.name)}</b><p class="ms-sub sl-ink">${WHY[t.why] ? WHY[t.why](t.n) : '골고루 잘했어요!'}</p>`);
        if (o.onStar) o.onStar();
        return TIME.star;
      });
    }
    let i = 0;
    next = () => {
      clearTimeout(timer);
      if (i < steps.length) timer = setTimeout(next, steps[i++]());
      else { next = null; done(); }
    };
    introOn = false;
    next();
  }

  box.addEventListener('click', () => { if (next) next(); });

  window.Starlight.MatchScene = { intro, tick, outro, close,
    get covers() { return box.classList.contains('outro'); } }; // 끝 장면이 경기 화면을 다 가렸는지 (그동안 경기 그림은 쉰다)
})();
