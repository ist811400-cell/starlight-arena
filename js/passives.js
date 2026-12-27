// 별빛 아레나 — 캐릭터 패시브 (함께하기 전용).
// 캐릭터마다 두 가지 중 하나를 대기실에서 고른다. 경기 중에는 바꿀 수 없다.
// 서버(server/raid_sim.js)와 학생 화면이 이 파일 하나를 같이 쓴다. 세기는 RULE의 숫자로 맞춘다
(function (root) {
  const RULE = {
    bossHp: 1.02, // 모두가 패시브를 가진 만큼 보스 체력도 올린다
    armorBelow: 0.5, armor: 0.15, // 물 갑옷: 체력이 이 비율 아래면 피해를 이만큼 덜 받는다
    soakSec: 1, soak: 0.82, // 흠뻑: 느려지는 시간(초)과 남는 속도
    focus: 1.25, focusSec: 4, // 집중 사격: 다음 공격의 피해 배율, 기다려 주는 시간(초)
    nimbleSec: 1, nimble: 1.08, // 치고 빠지기
    breezeSec: 2, breeze: 1.1, // 봄바람
    thorn: 0.75, thornDamage: 80, // 가시 꽃밭: 남는 속도, 0.5초마다 더 주는 피해
    windSec: 1.5, wind: 0.25, // 바람막이: 돌진이 끝난 뒤의 시간(초)과 덜 받는 피해
    slide: 1.25, slideSec: 1.5, // 물감 미끄럼: 속도 배율, 물감에서 나온 뒤에도 이어지는 시간(초)
    thick: 1.35, // 진한 물감: 물감이 남는 시간 배율
    sturdy: 1.35, // 튼튼한 너트: 로봇 체력 배율
    garage: 1.3, garageRange: 180, // 정비소: 장전 속도 배율과 로봇까지의 거리
    catch: 1.3, catchSec: 5, // 월척: 다음 휘두르기의 피해 배율, 기다려 주는 시간(초)
    chill: 2, // 꽁꽁 눈덩이: 느려지는 시간(초)
    cozy: 130, // 포근한 이글루: 1초에 차는 체력
    fullMoon: 1.22, fullMoonMin: 0.8, // 만월 조준: 탄이 가득할 때 첫 발의 피해 배율, 가까워도 쳐주는 거리 비율
    moonStepDist: 380, moonStepSpd: 1.2, moonStepSec: 2, moonStepAmmo: 0.45, // 달빛 발걸음: 이만큼 멀리서 맞히면 빨라지는 배율과 시간(초), 바로 차는 탄
    sneak: 1.25, sneakHide: 0.6, sneakSec: 2 // 살금살금: 피해 배율, 숨어 있어야 하는 시간, 덤불에서 나온 뒤 기다려 주는 시간(초)
  };

  // 캐릭터마다 [첫 번째, 두 번째]. 첫 번째가 처음부터 골라져 있다
  const LIST = {
    splash: [
      { id: 'armor', icon: 'shield', name: '물 갑옷', text: '체력이 절반 아래면 피해를 덜 받아요' },
      { id: 'soak', icon: 'speed', name: '흠뻑', text: '물방울에 맞은 상대가 잠깐 느려져요' }
    ],
    spark: [
      { id: 'focus', icon: 'shot', name: '집중 사격', text: '3발을 다 맞히면 다음 공격이 더 세요' },
      { id: 'nimble', icon: 'speed', name: '치고 빠지기', text: '공격을 맞히면 잠깐 빨라져요' }
    ],
    bloom: [
      { id: 'breeze', icon: 'speed', name: '봄바람', text: '내가 치료한 사람이 잠깐 빨라져요' },
      { id: 'thorn', icon: 'power', name: '가시 꽃밭', text: '꽃밭에 들어온 상대가 느려지고 아파요' }
    ],
    dash: [
      { id: 'hunter', icon: 'shot', name: '사냥꾼', text: '쓰러뜨리거나 친구를 구하면 탄이 가득 차요' },
      { id: 'wind', icon: 'shield', name: '바람막이', text: '돌진이 끝나면 잠깐 피해를 덜 받아요' }
    ],
    popo: [
      { id: 'slide', icon: 'speed', name: '물감 미끄럼', text: '내 물감을 밟으면 빨라져요' },
      { id: 'thick', icon: 'clock', name: '진한 물감', text: '물감이 더 오래 남아요' }
    ],
    volt: [
      { id: 'sturdy', icon: 'heart', name: '튼튼한 너트', text: '로봇 너트의 체력이 늘어요' },
      { id: 'garage', icon: 'shot', name: '정비소', text: '너트 곁에 있으면 탄이 빨리 차요' }
    ],
    nabi: [
      { id: 'catch', icon: 'power', name: '월척', text: '빨판을 맞히면 다음 휘두르기가 더 세요' },
      { id: 'sneak', icon: 'power', name: '살금살금', text: '덤불에 숨었다가 처음 휘두르면 더 세요' }
    ],
    snow: [
      { id: 'chill', icon: 'clock', name: '꽁꽁 눈덩이', text: '눈덩이에 맞은 상대가 더 오래 느려져요' },
      { id: 'cozy', icon: 'heart', name: '포근한 이글루', text: '이글루 안에 있으면 체력이 조금씩 차요' }
    ],
    luna: [
      { id: 'fullmoon', icon: 'shot', name: '만월 조준', text: '탄이 가득할 때 첫 발이 세고, 가까워도 강해요' },
      { id: 'moonstep', icon: 'speed', name: '달빛 발걸음', text: '멀리서 맞히면 빨라지고 탄이 조금 차요' }
    ]
  };

  const clean = (pick) => (pick === 1 ? 1 : 0);
  // 고른 패시브의 id. pick이 -1이면 패시브 없이 시험한다
  const idOf = (charId, pick) => { const p = LIST[charId] && LIST[charId][pick]; return p ? p.id : ''; };

  const api = { RULE, LIST, clean, idOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.Starlight = root.Starlight || {}).Passives = api;
})(typeof window === 'undefined' ? globalThis : window);
