// 별빛 아레나 — 강화 카드 목록과 규칙 (함께하기 전용).
// 경기가 끝날 때마다 카드 3장 중 1장을 고른다. 서버를 끄거나 선생님이 초기화할 때까지 쌓인다.
// 서버(server/raid_sim.js)와 학생·교사 화면이 이 파일 하나를 같이 쓴다. v: 1·2·3단계의 값
(function (root) {
  const pct = (n) => `${Math.round(n * 100)}%`;
  const TAGS = {
    power: { id: 'power', icon: '⚔️', name: '화력', color: '#ff7043' },
    guard: { id: 'guard', icon: '🛡️', name: '수호', color: '#42a5f5' },
    wind: { id: 'wind', icon: '⚡', name: '질풍', color: '#26c69a' },
    wisdom: { id: 'wisdom', icon: '📚', name: '지혜', color: '#ab68ff' }
  };

  const SYNERGIES = {
    power: [
      { need: 2, label: '치명타(1.3배) 10%', critChance: 0.10, critMult: 1.3 },
      { need: 4, label: '치명타(1.3배) 20%', critChance: 0.20, critMult: 1.3 }
    ],
    guard: [
      { need: 2, label: '자동 회복 +25%', regenBonus: 0.25 },
      { need: 4, label: '자동 회복 +25% · 체력 +10%', regenBonus: 0.25, hpBonus: 0.10 }
    ],
    wind: [
      { need: 2, label: '이동 속도 +4%', speedBonus: 0.04 },
      { need: 4, label: '이속 +4% · 공격 시 가속 +8%', speedBonus: 0.04, attackHaste: 0.08 }
    ],
    wisdom: [
      { need: 2, label: '퀴즈 쿨타임 -6초', quizCdCut: 6 },
      { need: 4, label: '쿨 -6초 · 정답 시 팀 궁극기 +15%', quizCdCut: 6, teamSuperOnQuiz: 15 }
    ]
  };

  const LIST = [
    // 능력치
    { id: 'power', type: 'stat', tag: 'power', name: '힘', v: [0.05, 0.10, 0.15], text: (v) => `공격력과 치료량이 ${pct(v)} 늘어요` },
    { id: 'tough', type: 'stat', tag: 'guard', name: '튼튼', v: [0.06, 0.12, 0.18], text: (v) => `최대 체력이 ${pct(v)} 늘어요` },
    { id: 'swift', type: 'stat', tag: 'wind', name: '날쌘 발', v: [0.04, 0.08, 0.12], text: (v) => `${pct(v)} 더 빨리 움직여요` },
    { id: 'reload', type: 'stat', tag: 'power', name: '빠른 장전', v: [0.08, 0.16, 0.24], text: (v) => `탄이 ${pct(v)} 더 빨리 차요` },
    { id: 'charge', type: 'stat', tag: 'wisdom', name: '별빛 충전', v: [0.08, 0.16, 0.24], text: (v) => `궁극기가 ${pct(v)} 더 빨리 차요` },
    { id: 'reach', type: 'stat', tag: 'wind', name: '긴 팔', v: [0.05, 0.10, 0.15], text: (v) => `공격이 ${pct(v)} 더 멀리 닿아요` },
    { id: 'superpow', type: 'stat', tag: 'wisdom', name: '궁극기 힘', v: [0.08, 0.16, 0.24], text: (v) => `궁극기의 피해와 회복이 ${pct(v)} 늘어요` },
    // 특수
    { id: 'tumbler', type: 'skill', tag: 'wind', name: '오뚝이', v: [2, 2.7, 3.4], text: (v) => `체력이 적어지면 ${v}초 동안 빨라져요` },
    { id: 'regen', type: 'skill', tag: 'guard', name: '빠른 회복', v: [2, 1.6, 1.2], text: (v) => `맞지 않으면 ${v}초 만에 회복이 시작돼요` },
    { id: 'patience', type: 'skill', tag: 'guard', name: '참을성', v: [24, 36, 48], text: (v) => `체력의 절반을 잃으면 궁극기가 ${v / 2}% 차요` },
    { id: 'cheer', type: 'skill', tag: 'wisdom', name: '응원단', v: [10, 16, 22], where: 'friends', text: (v) => `내가 궁극기를 쓰면 가까운 친구의 궁극기가 ${v}% 차요` },
    { id: 'rescuer', type: 'skill', tag: 'guard', name: '구조대', v: [0.15, 0.30, 0.45], where: 'raid', text: (v) => `갇힌 친구를 ${pct(v)} 더 빨리 구해요` },
    { id: 'quizzer', type: 'skill', tag: 'wisdom', name: '퀴즈 박사', v: [0.3, 0.6, 0.9], text: (v) => `퀴즈로 받은 힘이 ${pct(v)} 더 오래가요` },
    { id: 'bigshot', type: 'skill', tag: 'power', name: '큰 탄환', v: [0.12, 0.24, 0.36], text: (v) => `총알이 ${pct(v)} 커져서 잘 맞아요` },
    { id: 'crisis', type: 'skill', tag: 'power', name: '위기의 힘', v: [0.15, 0.25, 0.35], text: (v) => `체력이 30% 아래면 공격력이 ${pct(v)} 올라요` },
    { id: 'comeback', type: 'skill', tag: 'wind', name: '다시 일어서기', v: [0.15, 0.25, 0.35], where: 'friends', text: (v) => `다시 나오거나 구조되면 5초 동안 공격력이 ${pct(v)} 올라요` },
    { id: 'together', type: 'skill', tag: 'guard', name: '뭉치면 산다', v: [0.05, 0.09, 0.13], where: 'friends', text: (v) => `친구가 가까이 있으면 피해를 ${pct(v)} 덜 받아요` },
    { id: 'magnet', type: 'skill', tag: 'wind', name: '아이템 자석', v: [84, 112, 140], text: (v) => `${v / 56}칸 떨어진 아이템을 끌어당겨요 (별은 빼고)` },
    { id: 'lastshot', type: 'skill', tag: 'power', name: '마지막 한 발', v: [0.2, 0.35, 0.5], text: (v) => `탄을 가득 채웠다가 쏘는 마지막 한 발이 ${pct(v)} 더 세요` },
    { id: 'giant', type: 'skill', tag: 'power', name: '거인 사냥꾼', v: [0.06, 0.10, 0.14], text: (v) => `나보다 체력이 많은 상대에게 ${pct(v)} 더 아프게 때려요` },
    { id: 'crate', type: 'skill', tag: 'wind', name: '상자 전문가', v: [0.25, 0.5, 0.75], where: 'royale', text: (v) => `쇼다운에서 상자에 주는 피해가 ${pct(v)} 늘어요` },
    { id: 'barrier', type: 'skill', tag: 'guard', name: '궁극기 보호막', v: [0.12, 0.20, 0.30], text: (v) => `궁극기를 쓰면 3초 동안 피해를 ${pct(v)} 덜 받아요` },
    { id: 'share', type: 'skill', tag: 'wisdom', name: '나눔 퀴즈', v: [0.08, 0.12, 0.16], where: 'friends', text: (v) => `퀴즈를 맞히면 가까운 친구의 체력도 ${pct(v)} 차요` },
    { id: 'calm', type: 'skill', tag: 'wisdom', name: '여유만만', v: [0.06, 0.10, 0.14], text: (v) => `체력이 80% 이상이면 공격력이 ${pct(v)} 올라요` },
    // 전설 (한 번만)
    { id: 'fourth', type: 'legend', tag: 'power', name: '네 번째 탄', v: [4], text: () => '탄이 3발에서 4발로 늘어요' },
    { id: 'echo', type: 'legend', tag: 'wisdom', name: '궁극기 메아리', v: [25], text: (v) => `궁극기를 쓰면 바로 ${v}%를 돌려받아요` },
    { id: 'firework', type: 'legend', tag: 'power', name: '별 폭죽', v: [340], text: () => '공격을 여섯 번 맞힐 때마다 별이 터져요' },
    { id: 'guardian', type: 'legend', tag: 'guard', name: '수호별', v: [1], text: () => '한 판에 한 번, 쓰러질 공격을 체력 1로 버텨요' },
    { id: 'orbit', type: 'legend', tag: 'wind', name: '꼬마 별', v: [340], text: () => '작은 별이 내 둘레를 돌며 닿은 상대를 때려요' },
    { id: 'lastblast', type: 'legend', tag: 'guard', name: '마지막 불꽃', v: [1200], text: () => '체력이 25% 아래로 떨어지면 주변을 밀치며 터지고, 쓰러질 때도 크게 터져요' },
    { id: 'second', type: 'legend', tag: 'wisdom', name: '두 번째 패시브', v: [1], text: () => '고르지 않은 패시브도 함께 켜져요' },
    { id: 'twin', type: 'legend', tag: 'wind', name: '쌍둥이 공격', v: [0.4], text: () => '네 번 공격할 때마다 한 번 더 나가요' }
  ];
  const BY_ID = Object.fromEntries(LIST.map((c) => [c.id, c]));
  const TYPE_NAME = { stat: '능력치', skill: '특수', legend: '전설' };
  const WHERE_NAME = { raid: '보스전에서만', friends: '보스전·팀전에서', royale: '쇼다운에서만' }; // 적지 않은 카드는 모든 경기에서 쓸모 있다

  // 카드가 작동하는 데 쓰는 나머지 값
  const RULE = {
    legendEvery: 3, // 세 번째마다 전설 카드
    minSec: 20, // 이보다 짧게 끝난 경기는 카드를 주지 않는다(초)
    quizForRedraw: 2, // 한 경기에서 퀴즈를 이만큼 맞히면 한 번 다시 뽑을 수 있다
    low: 0.3, // 오뚝이와 위기의 힘이 켜지는 체력 비율
    high: 0.8, // 여유만만이 켜지는 체력 비율
    barrierSec: 3, // 궁극기 보호막이 이어지는 시간(초)
    shareRange: 300, // 나눔 퀴즈가 닿는 거리
    twinEvery: 4, twinDelay: 0.3, // 쌍둥이 공격: 몇 번째마다, 얼마 뒤에 한 번 더 나가는지(초)
    tumblerWait: 10, // 오뚝이가 다시 켜질 때까지(초)
    cheerRange: 300,
    togetherRange: 220,
    comebackSec: 5,
    fireworkHits: 6, // 이만큼 맞히면 터진다
    fireworkGap: 0.4, // 한 번에 쏜 여러 발은 한 번으로 친다(초)
    fireworkRadius: 110,
    orbitRange: 125, orbitSize: 18, orbitTurn: 4.8, // 꼬마 별: 도는 거리, 크기, 1초에 도는 각도(라디안)
    orbitGap: 0.9, // 같은 상대를 다시 때리기까지(초)
    lastBlastRadius: 160,
    lastBlastLowRatio: 0.25,
    lastBlastLowCd: 15,
    lastBlastLowDamage: 700,
    offModeDmg: 0.03, // 다른 모드 전용 카드 1단계당 대체 공격력 보정
    offModeSpd: 0.02, // 다른 모드 전용 카드 1단계당 대체 이동속도 보정
    guardSec: 1, // 수호별이 버틴 직후 다치지 않는 시간(초)
    // 보스전: 우리 반이 모은 카드 수(한 사람 평균)만큼 보스도 강해진다
    bossHp: 0.045, bossDamage: 0.025, bossCap: 15
  };

  // 별 조각: 잘한 만큼 받고, 다 모으면 보너스 카드 1장
  const SHARD = {
    need: 5, // 카드 1장에 드는 조각
    maxBonus: 3, // 한 사람이 받을 수 있는 보너스 카드
    top: 3, // 딜·치료·구조(처치)·퀴즈에서 몇 등까지 (학생이 적으면 4명에 1등씩)
    minHeal: 300, // 이보다 적게 치료하면 순위에 넣지 않는다
    beat: 1.05, // 내 최고 기록을 이만큼 넘어야 한다
    finisher: 3000 // 구조나 처치 한 번을 활약 점수 몇 점으로 칠지
  };

  const maxLv = (id) => BY_ID[id].v.length;
  const value = (id, lv) => (lv > 0 ? BY_ID[id].v[Math.min(lv, maxLv(id)) - 1] : 0);
  const describe = (id, lv) => BY_ID[id].text(value(id, Math.max(1, lv)));
  const isLegendPick = (no) => no % RULE.legendEvery === 0; // no: 이번이 몇 번째로 고르는 카드인지 (1부터)

  const fitsMode = (c, mode) => {
    if (!mode || !c.where) return true;
    if (c.where === 'raid') return mode === 'boss_raid';
    if (c.where === 'royale') return mode === 'battle_royale';
    if (c.where === 'friends') return mode !== 'battle_royale';
    return true;
  };

  // 서로 다른 카드 3장을 뽑는다. lv: 가진 카드의 단계, avoid: 다시 뽑을 때 되도록 빼는 카드, mode: 현재 게임 모드
  function draw(lv, no, avoid = [], rand = Math.random, mode = '') {
    let left = LIST.filter((c) => (lv[c.id] || 0) < c.v.length && fitsMode(c, mode));
    if (left.length < 3) left = LIST.filter((c) => (lv[c.id] || 0) < c.v.length);
    const out = [];
    const take = (n, ok) => {
      while (n > 0) {
        let pool = left.filter((c) => ok(c) && !out.includes(c.id) && !avoid.includes(c.id));
        if (!pool.length) pool = left.filter((c) => ok(c) && !out.includes(c.id));
        if (!pool.length) return;
        out.push(pool[Math.floor(rand() * pool.length)].id);
        n -= 1;
      }
    };
    if (isLegendPick(no)) take(3, (c) => c.type === 'legend');
    else { take(1, (c) => c.type === 'stat'); take(2, (c) => c.type === 'skill'); }
    take(3 - out.length, (c) => c.type !== 'legend');
    take(3 - out.length, () => true);
    return out;
  }

  // 속성별 누적 카드 단계 합계
  function countTags(lv) {
    const out = { power: 0, guard: 0, wind: 0, wisdom: 0 };
    if (!lv) return out;
    for (const c of LIST) {
      const n = lv[c.id] || 0;
      if (n > 0 && c.tag) out[c.tag] = (out[c.tag] || 0) + n;
    }
    return out;
  }

  // 활성화된 시너지 효과 합산 (2단계/4단계)
  function activeSynergies(lv) {
    const counts = countTags(lv);
    const active = {};
    const stats = { critChance: 0, critMult: 1.3, regenBonus: 0, hpBonus: 0, speedBonus: 0, attackHaste: 0, quizCdCut: 0, teamSuperOnQuiz: 0 };
    for (const tag of Object.keys(SYNERGIES)) {
      const n = counts[tag] || 0;
      let best = null;
      for (const tier of SYNERGIES[tag]) if (n >= tier.need) best = tier;
      if (best) {
        active[tag] = best;
        if (best.critChance) stats.critChance = best.critChance;
        if (best.critMult) stats.critMult = best.critMult;
        if (best.regenBonus) stats.regenBonus = best.regenBonus;
        if (best.hpBonus) stats.hpBonus = best.hpBonus;
        if (best.speedBonus) stats.speedBonus = best.speedBonus;
        if (best.attackHaste) stats.attackHaste = best.attackHaste;
        if (best.quizCdCut) stats.quizCdCut = best.quizCdCut;
        if (best.teamSuperOnQuiz) stats.teamSuperOnQuiz = best.teamSuperOnQuiz;
      }
    }
    return { counts, active, stats };
  }

  // 현재 모드와 맞지 않는 모드 전용 카드의 총 단계 수 (대체 능력치 보정용)
  function offModeLevels(lv, mode) {
    if (!lv || !mode) return 0;
    let sum = 0;
    for (const c of LIST) {
      const n = lv[c.id] || 0;
      if (n > 0 && c.where && !fitsMode(c, mode)) sum += n;
    }
    return sum;
  }

  const api = { LIST, BY_ID, TYPE_NAME, WHERE_NAME, TAGS, SYNERGIES, RULE, SHARD, maxLv, value, describe, isLegendPick, fitsMode, countTags, activeSynergies, offModeLevels, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.Starlight = root.Starlight || {};
    root.Starlight.PowerCards = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
