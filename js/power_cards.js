// 별빛 아레나 — 강화 카드 목록과 규칙 (함께하기 전용).
// 경기가 끝날 때마다 카드 3장 중 1장을 고른다. 서버를 끄거나 선생님이 초기화할 때까지 쌓인다.
// 서버(server/raid_sim.js)와 학생·교사 화면이 이 파일 하나를 같이 쓴다. v: 1·2·3단계의 값
(function (root) {
  const pct = (n) => `${Math.round(n * 100)}%`;
  const LIST = [
    // 능력치
    { id: 'power', type: 'stat', name: '힘', v: [0.05, 0.10, 0.15], text: (v) => `공격력과 치료량이 ${pct(v)} 늘어요` },
    { id: 'tough', type: 'stat', name: '튼튼', v: [0.06, 0.12, 0.18], text: (v) => `최대 체력이 ${pct(v)} 늘어요` },
    { id: 'swift', type: 'stat', name: '날쌘 발', v: [0.04, 0.08, 0.12], text: (v) => `${pct(v)} 더 빨리 움직여요` },
    { id: 'reload', type: 'stat', name: '빠른 장전', v: [0.08, 0.16, 0.24], text: (v) => `탄이 ${pct(v)} 더 빨리 차요` },
    { id: 'charge', type: 'stat', name: '별빛 충전', v: [0.08, 0.16, 0.24], text: (v) => `궁극기가 ${pct(v)} 더 빨리 차요` },
    { id: 'reach', type: 'stat', name: '긴 팔', v: [0.05, 0.10, 0.15], text: (v) => `공격이 ${pct(v)} 더 멀리 닿아요` },
    { id: 'superpow', type: 'stat', name: '궁극기 힘', v: [0.08, 0.16, 0.24], text: (v) => `궁극기의 피해와 회복이 ${pct(v)} 늘어요` },
    // 특수
    { id: 'tumbler', type: 'skill', name: '오뚝이', v: [2, 2.7, 3.4], text: (v) => `체력이 적어지면 ${v}초 동안 빨라져요` },
    { id: 'regen', type: 'skill', name: '빠른 회복', v: [2, 1.6, 1.2], text: (v) => `맞지 않으면 ${v}초 만에 회복이 시작돼요` },
    { id: 'patience', type: 'skill', name: '참을성', v: [12, 18, 24], text: (v) => `체력의 절반을 잃으면 궁극기가 ${v / 2}% 차요` },
    { id: 'cheer', type: 'skill', name: '응원단', v: [2, 3, 4], where: 'friends', text: (v) => `내가 궁극기를 쓰면 가까운 친구의 궁극기가 ${v}% 차요` },
    { id: 'rescuer', type: 'skill', name: '구조대', v: [0.15, 0.30, 0.45], where: 'raid', text: (v) => `갇힌 친구를 ${pct(v)} 더 빨리 구해요` },
    { id: 'quizzer', type: 'skill', name: '퀴즈 박사', v: [0.3, 0.6, 0.9], text: (v) => `퀴즈로 받은 힘이 ${pct(v)} 더 오래가요` },
    { id: 'bigshot', type: 'skill', name: '큰 탄환', v: [0.12, 0.24, 0.36], text: (v) => `총알이 ${pct(v)} 커져서 잘 맞아요` },
    { id: 'crisis', type: 'skill', name: '위기의 힘', v: [0.15, 0.25, 0.35], text: (v) => `체력이 30% 아래면 공격력이 ${pct(v)} 올라요` },
    { id: 'comeback', type: 'skill', name: '다시 일어서기', v: [0.15, 0.25, 0.35], where: 'friends', text: (v) => `다시 나오거나 구조되면 5초 동안 공격력이 ${pct(v)} 올라요` },
    { id: 'together', type: 'skill', name: '뭉치면 산다', v: [0.05, 0.09, 0.13], where: 'friends', text: (v) => `친구가 가까이 있으면 피해를 ${pct(v)} 덜 받아요` },
    { id: 'magnet', type: 'skill', name: '아이템 자석', v: [84, 112, 140], text: (v) => `${v / 56}칸 떨어진 아이템을 끌어당겨요 (별은 빼고)` },
    { id: 'lastshot', type: 'skill', name: '마지막 한 발', v: [0.2, 0.35, 0.5], text: (v) => `탄을 가득 채웠다가 쏘는 마지막 한 발이 ${pct(v)} 더 세요` },
    { id: 'giant', type: 'skill', name: '거인 사냥꾼', v: [0.06, 0.10, 0.14], text: (v) => `나보다 체력이 많은 상대에게 ${pct(v)} 더 아프게 때려요` },
    { id: 'crate', type: 'skill', name: '상자 전문가', v: [0.25, 0.5, 0.75], where: 'royale', text: (v) => `쇼다운에서 상자에 주는 피해가 ${pct(v)} 늘어요` },
    { id: 'barrier', type: 'skill', name: '궁극기 보호막', v: [0.12, 0.20, 0.30], text: (v) => `궁극기를 쓰면 3초 동안 피해를 ${pct(v)} 덜 받아요` },
    { id: 'share', type: 'skill', name: '나눔 퀴즈', v: [0.08, 0.12, 0.16], where: 'friends', text: (v) => `퀴즈를 맞히면 가까운 친구의 체력도 ${pct(v)} 차요` },
    { id: 'calm', type: 'skill', name: '여유만만', v: [0.06, 0.10, 0.14], text: (v) => `체력이 80% 이상이면 공격력이 ${pct(v)} 올라요` },
    // 전설 (한 번만)
    { id: 'fourth', type: 'legend', name: '네 번째 탄', v: [4], text: () => '탄이 3발에서 4발로 늘어요' },
    { id: 'echo', type: 'legend', name: '궁극기 메아리', v: [25], text: (v) => `궁극기를 쓰면 바로 ${v}%를 돌려받아요` },
    { id: 'firework', type: 'legend', name: '별 폭죽', v: [340], text: () => '공격을 여섯 번 맞힐 때마다 별이 터져요' },
    { id: 'guardian', type: 'legend', name: '수호별', v: [1], text: () => '한 판에 한 번, 쓰러질 공격을 체력 1로 버텨요' },
    { id: 'orbit', type: 'legend', name: '꼬마 별', v: [340], text: () => '작은 별이 내 둘레를 돌며 닿은 상대를 때려요' },
    { id: 'lastblast', type: 'legend', name: '마지막 불꽃', v: [1200], text: () => '내가 쓰러지는 순간 크게 터져요' },
    { id: 'second', type: 'legend', name: '두 번째 패시브', v: [1], text: () => '고르지 않은 패시브도 함께 켜져요' },
    { id: 'twin', type: 'legend', name: '쌍둥이 공격', v: [0.4], text: () => '네 번 공격할 때마다 한 번 더 나가요' }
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
    guardSec: 1, // 수호별이 버틴 직후 다치지 않는 시간(초)
    // 보스전: 우리 반이 모은 카드 수(한 사람 평균)만큼 보스도 강해진다
    bossHp: 0.025, bossDamage: 0.01, bossCap: 15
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

  // 서로 다른 카드 3장을 뽑는다. lv: 가진 카드의 단계, avoid: 다시 뽑을 때 되도록 빼는 카드
  function draw(lv, no, avoid = [], rand = Math.random) {
    const left = LIST.filter((c) => (lv[c.id] || 0) < c.v.length);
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

  const api = { LIST, BY_ID, TYPE_NAME, WHERE_NAME, RULE, SHARD, maxLv, value, describe, isLegendPick, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.Starlight = root.Starlight || {};
    root.Starlight.PowerCards = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
