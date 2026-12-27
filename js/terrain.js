// 별빛 아레나 — 보스전 단계별 지형. 학생 화면, 혼자 하기, 서버(server/raid_sim.js)가 이 파일 하나를 같이 쓴다.
// 지형은 원 여러 개를 이어 붙인 모양이고, 그림도 판정도 같은 함수(dist)로 계산해서 보이는 곳이 곧 효과가 나는 곳이다.
(function (root) {
  const TILE = 56;

  // 단계마다 규칙은 하나씩만 둔다
  const KINDS = [
    { id: 'swamp', icon: '🐸', name: '진흙 늪', tip: '늪에 들어가면 걸음이 느려져요. 돌아서 가세요!', speed: 0.7 },
    { id: 'wind', icon: '💨', name: '바람길', tip: '바람길 위에서는 빨라져요. 번개를 피할 때 타세요!', speed: 1.3 },
    { id: 'vent', icon: '🌋', name: '용암 구멍', tip: '구멍에 빨간 원이 차오르면 용암이 솟아요. 얼른 비키세요!' },
    { id: 'ice', icon: '🧊', name: '얼음판', tip: '파란 얼음판 위에서만 미끄러워요. 미리 방향을 잡으세요!', go: 5, stop: 2.4 },
    { id: 'portal', icon: '🌀', name: '별빛 문', tip: '문에 들어가면 같은 색 문으로 순간이동해요!' },
    { id: 'pad', icon: '🔋', name: '번개 발판', tip: '발판 위에 서면 궁극기가 빨리 차요! 공격이 오면 바로 피하세요!', charge: 4 }
  ];
  const VENT = { first: 7, every: 10, warn: 1.8, lava: 2, damageMult: 0.6 };
  const PORTAL_REST = 1.5; // 한 번 지나간 뒤 다시 쓸 수 있을 때까지(초)

  // 왼쪽 위에 그린 원을 좌우·상하로 뒤집어 네 곳에 놓는다. 단위는 칸
  function mirror(list, W, H) {
    const out = [];
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      out.push(list.map(([x, y, r]) => [fx ? W - x : x, fy ? H - y : y, r]));
    }
    return out;
  }
  // 경기장 가운데를 도는 고리 모양 길
  function loop(cx, cy, rx, ry, r) {
    const out = [];
    const n = 56;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, r]);
    }
    return [out];
  }

  const MAPS = {
    // 함께하기 보스전 (32 x 24칸)
    '32x24': {
      swamp: mirror([[11.4, 8.5, 1.25], [12.8, 8.0, 1.0], [10.5, 9.4, 0.8], [13.8, 8.4, 0.6]], 32, 24),
      wind: loop(16, 12, 6.1, 3.05, 0.78),
      vent: [[12, 8.4], [20, 8.4], [12, 15.6], [20, 15.6], [16, 9.4], [16, 14.6], [10.4, 12], [21.6, 12]].map(([x, y]) => [[x, y, 1.3]]),
      ventCount: 3,
      ice: [
        [[11.2, 11.0, 1.2], [10.9, 12.6, 1.35], [11.9, 13.4, 0.8]],
        [[20.8, 13.0, 1.2], [21.1, 11.4, 1.35], [20.1, 10.6, 0.8]],
        [[15.0, 9.3, 1.0], [16.4, 9.2, 1.1], [17.6, 9.5, 0.75]],
        [[17.0, 14.7, 1.0], [15.6, 14.8, 1.1], [14.4, 14.5, 0.75]]
      ],
      portal: [[[6.3, 12, 0.85]], [[25.7, 12, 0.85]], [[16, 4.8, 0.85]], [[16, 19.2, 0.85]]],
      pad: [[11.4, 9.6], [20.6, 9.6], [11.4, 14.4], [20.6, 14.4], [6, 12], [26, 12]].map(([x, y]) => [[x, y, 1]])
    },
    // 혼자 하기 보스전 (24 x 18칸)
    '24x18': {
      swamp: mirror([[8.0, 5.9, 1.0], [9.2, 6.2, 0.85], [7.1, 6.6, 0.6]], 24, 18),
      wind: loop(12, 9, 5.3, 3.5, 0.72),
      vent: [[9.4, 6], [14.6, 6], [9.4, 12], [14.6, 12], [6.7, 9], [17.3, 9]].map(([x, y]) => [[x, y, 1.2]]),
      ventCount: 2,
      ice: [
        [[6.9, 8.4, 1.05], [6.6, 9.6, 1.1]],
        [[17.1, 9.6, 1.05], [17.4, 8.4, 1.1]],
        [[11.4, 6.0, 0.9], [12.8, 6.2, 0.9]],
        [[12.6, 12.0, 0.9], [11.2, 11.8, 0.9]]
      ],
      portal: [[[4.6, 9, 0.8]], [[19.4, 9, 0.8]], [[12, 4.6, 0.8]], [[12, 13.6, 0.8]]],
      pad: [[9.4, 6], [14.6, 6], [9.4, 12], [14.6, 12]].map(([x, y]) => [[x, y, 0.95]])
    },
    // 팀전 (38 x 24칸 — 랜덤 지형 변이 규칙용)
    '38x24': {
      swamp: mirror([[12.8, 7.6, 1.1], [14.0, 7.2, 0.9]], 38, 24),
      wind: loop(19, 12, 7.8, 4.3, 0.82),
      vent: [[13, 8], [25, 8], [13, 16], [25, 16], [19, 6], [19, 18]].map(([x, y]) => [[x, y, 1.2]]),
      ventCount: 2,
      ice: mirror([[13.4, 8.8, 1.15], [14.7, 9.2, 1.0], [12.6, 9.8, 0.85]], 38, 24),
      portal: [[[7.2, 12, 0.85]], [[30.8, 12, 0.85]], [[19, 4.5, 0.85]], [[19, 19.5, 0.85]]],
      pad: [[13, 12], [25, 12], [19, 5.5], [19, 18.5]].map(([x, y]) => [[x, y, 1.0]])
    },
    // 쇼다운 (48 x 36칸 — 랜덤 지형 변이 규칙용)
    '48x36': {
      swamp: mirror([[14.5, 11.5, 1.3], [16.0, 11.0, 1.1]], 48, 36),
      wind: loop(24, 18, 11.5, 8.2, 0.92),
      vent: [[16, 12], [32, 12], [16, 24], [32, 24], [24, 9], [24, 27]].map(([x, y]) => [[x, y, 1.3]]),
      ventCount: 3,
      ice: mirror([[14.8, 12.2, 1.35], [16.2, 11.6, 1.15], [13.8, 13.4, 0.95]], 48, 36),
      portal: [[[10.5, 18, 0.92]], [[37.5, 18, 0.92]], [[24, 7.5, 0.92]], [[24, 28.5, 0.92]]],
      pad: [[15, 18], [33, 18], [24, 10], [24, 26]].map(([x, y]) => [[x, y, 1.1]])
    }
  };

  // 두 점을 잇는 곧은 길
  function lane(x0, x1, y, r) {
    const n = Math.round(Math.abs(x1 - x0) / 0.4);
    return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y, r]);
  }
  // 함께하기 팀전·쇼다운 지도마다 하나씩 있는 장치. 자리는 그 지도의 벽과 상자를 피해 잡았다 (server/raid_sim.js의 지도에서 land로 고른다)
  const LANDS = {
    // 쇼다운 '사방 수풀 미로' (48 x 36칸): 대각선으로 마주 보는 문끼리 짝
    maze: { kind: 'portal', spots: [[[13.2, 9.6, 0.92]], [[34.8, 26.4, 0.92]], [[34.8, 9.6, 0.92]], [[13.2, 26.4, 0.92]]] },
    // 쇼다운 '십자 요새 아레나': 피해서 다닐 수 있는 작은 얼음판. 마지막에 모이는 한가운데에는 두지 않는다
    fortress: {
      kind: 'ice',
      spots: [
        ...mirror([[13.7, 9.7, 1.05], [14.5, 10.6, 0.95], [13.1, 10.6, 0.6]], 48, 36),
        [[22.5, 7.6, 0.95], [24, 7.9, 1.15], [25.5, 7.6, 0.95]],
        [[22.5, 28.4, 0.95], [24, 28.1, 1.15], [25.5, 28.4, 0.95]],
        [[11.6, 17, 0.9], [12, 18, 1.1], [11.6, 19, 0.9]],
        [[36.4, 17, 0.9], [36, 18, 1.1], [36.4, 19, 0.9]]
      ]
    },
    // 팀전 '쌍둥이 다리 격전지' (38 x 24칸): 위아래로 나란한 두 줄의 바람 다리
    bridge: { kind: 'wind', open: true, spots: [lane(7, 31, 8.5, 0.68), lane(31, 7, 15.5, 0.68)] },
    // 팀전 '비밀 수풀 정원': 정원 양쪽을 잇는 문. 두 팀에서 똑같이 멀다
    garden: { kind: 'portal', spots: [[[10.6, 5.1, 0.85]], [[27.4, 18.9, 0.85]], [[27.4, 5.1, 0.85]], [[10.6, 18.9, 0.85]]] }
  };

  // 원들의 바깥선까지의 거리(px). 안쪽이면 음수. 이어진 자리는 매끈하게 붙인다
  function blobDist(circles, x, y, blend) {
    let d = Infinity;
    for (const c of circles) {
      const e = Math.hypot(x - c[0], y - c[1]) - c[2];
      if (!blend || d === Infinity) { d = Math.min(d, e); continue; }
      const h = Math.max(0, 1 - Math.abs(d - e) / blend);
      d = Math.min(d, e) - h * h * blend * 0.25;
    }
    return d;
  }

  const cache = new Map();
  // 이 단계의 지형. 보스전이 아니거나 지도가 다르면 null
  function get(stageNum, cols, rows) {
    const map = MAPS[`${cols}x${rows}`];
    if (!map || !stageNum) return null;
    const kind = KINDS[(Math.max(1, Math.floor(stageNum)) - 1) % KINDS.length];
    return build(`${kind.id}:${cols}x${rows}`, kind, map[kind.id], map.ventCount, false);
  }
  // 팀전·쇼다운 지도에 딸린 장치. 없는 지도면 null
  function ofMap(land) {
    const l = LANDS[land];
    return l ? build(`map:${land}`, KINDS.find((k) => k.id === l.kind), l.spots, 0, !!l.open) : null;
  }

  function build(key, kind, spots, ventCount, open) {
    if (cache.has(key)) return cache.get(key);
    const blend = kind.id === 'wind' ? 0 : 26;
    const blobs = spots.map((list) => {
      const circles = list.map(([x, y, r]) => [x * TILE, y * TILE, r * TILE]);
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y, r] of circles) {
        box[0] = Math.min(box[0], x - r - 14); box[1] = Math.min(box[1], y - r - 14);
        box[2] = Math.max(box[2], x + r + 14); box[3] = Math.max(box[3], y + r + 14);
      }
      return { circles, box, x: circles[0][0], y: circles[0][1], r: circles[0][2] };
    });
    const t = { ...kind, key, blobs, ventCount, open };
    t.dist = (blob, x, y) => blobDist(blob.circles, x, y, blend);
    // 발이 닿은 지형 덩어리의 번호. 없으면 -1
    t.at = (x, y) => {
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i].box;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
        if (t.dist(blobs[i], x, y) <= 0) return i;
      }
      return -1;
    };
    cache.set(key, t);
    return t;
  }

  // 걷는 속도 배율. 이미 느려진 상태면 늪이 더 느리게 만들지 않는다
  function speedMult(t, x, y, slowed) {
    if (!t || !t.speed || (slowed && t.speed < 1)) return 1;
    return t.at(x, y) >= 0 ? t.speed : 1;
  }
  // 번개 발판 위에서 1초에 차는 궁극기 양(%). 발판이 아니면 0
  const chargeRate = (t, x, y) => (t && t.charge && t.at(x, y) >= 0 ? t.charge : 0);
  // 출발(누를 때)과 멈춤(뗄 때)이 붙는 빠르기. 얼음판 위에서만 작아져 미끄러진다
  function grip(t, x, y, pressing) {
    if (t && t.go && t.at(x, y) >= 0) return pressing ? t.go : t.stop;
    return pressing ? 30 : 40;
  }

  // 쇼다운 독구름이 짝 가운데 하나라도 덮으면 두 문이 함께 닫힌다. gas: { inset, w, h } (없으면 늘 열림)
  function gateShut(t, i, gas) {
    if (!gas || !(gas.inset > 14) || !t || t.id !== 'portal') return false;
    const e = TILE + gas.inset;
    return [t.blobs[i], t.blobs[i ^ 1]].some((b) => b.x - b.r < e || b.x + b.r > gas.w - e || b.y - b.r < e || b.y + b.r > gas.h - e);
  }

  // 별빛 문: 막 들어온 순간에만 짝이 되는 문의 자리를 돌려준다. who에 상태를 적어 둔다
  function portalStep(t, who, dt, gas) {
    if (who.portalRest > 0) who.portalRest -= dt;
    if (!t || t.id !== 'portal') return null;
    const i = t.at(who.x, who.y);
    const was = who.inPortal;
    who.inPortal = i >= 0;
    if (i < 0 || was || who.portalRest > 0 || gateShut(t, i, gas)) return null;
    who.portalRest = PORTAL_REST;
    const to = t.blobs[i ^ 1];
    return { from: t.blobs[i], to };
  }

  // 용암 구멍: 때가 되면 이번에 솟을 구멍 목록을 돌려준다. host에 남은 시간을 적어 둔다
  // hold: 보스의 낙하 예고가 떠 있는 동안에는 겹치지 않게 기다린다
  function ventStep(t, host, dt, hold) {
    if (!t || t.id !== 'vent') return [];
    host.ventTimer = (host.ventTimer ?? VENT.first) - dt;
    if (host.ventTimer > 0 || hold) return [];
    host.ventTimer = VENT.every;
    const pool = t.blobs.slice();
    const out = [];
    while (out.length < t.ventCount && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }

  const api = { get, ofMap, gateShut, speedMult, chargeRate, grip, portalStep, ventStep, info: (stageNum) => KINDS[(Math.max(1, Math.floor(stageNum || 1)) - 1) % KINDS.length], VENT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.Starlight = root.Starlight || {}; root.Starlight.Terrain = api; }
})(typeof window !== 'undefined' ? window : null);
