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
    }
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
    const key = `${kind.id}:${cols}x${rows}`;
    if (cache.has(key)) return cache.get(key);
    const blend = kind.id === 'wind' ? 0 : 26;
    const blobs = map[kind.id].map((list) => {
      const circles = list.map(([x, y, r]) => [x * TILE, y * TILE, r * TILE]);
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y, r] of circles) {
        box[0] = Math.min(box[0], x - r - 14); box[1] = Math.min(box[1], y - r - 14);
        box[2] = Math.max(box[2], x + r + 14); box[3] = Math.max(box[3], y + r + 14);
      }
      return { circles, box, x: circles[0][0], y: circles[0][1], r: circles[0][2] };
    });
    const t = { ...kind, key, blobs, ventCount: map.ventCount };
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

  // 별빛 문: 막 들어온 순간에만 짝이 되는 문의 자리를 돌려준다. who에 상태를 적어 둔다
  function portalStep(t, who, dt) {
    if (who.portalRest > 0) who.portalRest -= dt;
    if (!t || t.id !== 'portal') return null;
    const i = t.at(who.x, who.y);
    const was = who.inPortal;
    who.inPortal = i >= 0;
    if (i < 0 || was || who.portalRest > 0) return null;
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

  const api = { get, speedMult, chargeRate, grip, portalStep, ventStep, info: (stageNum) => KINDS[(Math.max(1, Math.floor(stageNum || 1)) - 1) % KINDS.length], VENT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.Starlight = root.Starlight || {}; root.Starlight.Terrain = api; }
})(typeof window !== 'undefined' ? window : null);
