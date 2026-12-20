// 별빛 아레나 — 맵 레이아웃 (24 x 18 타일)
// 범례: '.' 바닥, '#' 돌벽, 'B' 덤불(은신), 'C' 파괴 가능한 나무상자, '~' 연못(통과불가·탄환통과),
//       'M' 별빛 보석 샘, '1' 아군 스폰, '2' 적군 스폰, 'X' 보스 스폰
window.Starlight = window.Starlight || {};

window.Starlight.MAPS = {
  star_grab: {
    id: 'star_grab',
    name: '별빛 정원 아레나',
    theme: 'meadow',
    layout: [
      '########################',
      '#....BBB........BBB....#',
      '#..1.BBB..C..C..BBB.2..#',
      '#....B...#....#...B....#',
      '#..#.....#....#.....#..#',
      '#1.#.CC....BB....CC.#.2#',
      '#....C....BBBB....C....#',
      '#..BB...#......#...BB..#',
      '#..BB......M.......BB..#',
      '#..BB......M.......BB..#',
      '#..BB...#......#...BB..#',
      '#....C....BBBB....C....#',
      '#1.#.CC....BB....CC.#.2#',
      '#..#.....#....#.....#..#',
      '#....B...#....#...B....#',
      '#..1.BBB..C..C..BBB.2..#',
      '#....BBB........BBB....#',
      '########################'
    ]
  },

  boss_raid: {
    id: 'boss_raid',
    name: '먹구름 성채 레이드',
    theme: 'citadel',
    layout: [
      '########################',
      '#......................#',
      '#..#..BB........BB..#..#',
      '#..#..BB..C..C..BB..#..#',
      '#.........#..#.........#',
      '#....CC..........CC....#',
      '#..BB..............BB..#',
      '#..BB...#......#...BB..#',
      '#..........X...........#',
      '#......................#',
      '#..BB...#......#...BB..#',
      '#..BB..............BB..#',
      '#....CC..........CC....#',
      '#....1....#..#....1....#',
      '#..#.1....C..C....1.#..#',
      '#..#....1......1....#..#',
      '#......................#',
      '########################'
    ]
  },

  battle_royale: {
    id: 'battle_royale',
    name: '별빛 쇼다운 대아레나',
    theme: 'showdown',
    layout: [
      '################################################',
      '#..............................................#',
      '#..1...CC...BBBB......1.......BBBB...CC....1...#',
      '#...........BBBB..............BBBB.............#',
      '#...###..C........###....###........C..###.....#',
      '#...#....................................#.....#',
      '#........1...BBBB...C....C...BBBB...1..........#',
      '#..C.........BBBB............BBBB.........C....#',
      '#.....##..............##..............##.......#',
      '#.1...#...C....BBBB...##...BBBB....C...#....1..#',
      '#..............BBBB........BBBB................#',
      '#...BBBB....##..................##....BBBB.....#',
      '#...BBBB....#....C...BBBB...C....#....BBBB.....#',
      '#.......C.......B...B.CC.B...B.......C.........#',
      '#..##..........B...B.C..C.B...B..........##....#',
      '#..#...1...BB..B....C....C....B..BB...1...#....#',
      '#..........BB.......C....C.......BB............#',
      '#..1....C..BB......C......C......BB..C....1....#',
      '#..1....C..BB......C......C......BB..C....1....#',
      '#..........BB.......C....C.......BB............#',
      '#..#...1...BB..B....C....C....B..BB...1...#....#',
      '#..##..........B...B.C..C.B...B..........##....#',
      '#.......C.......B...B.CC.B...B.......C.........#',
      '#...BBBB....#....C...BBBB...C....#....BBBB.....#',
      '#...BBBB....##..................##....BBBB.....#',
      '#..............BBBB........BBBB................#',
      '#.1...#...C....BBBB...##...BBBB....C...#....1..#',
      '#.....##..............##..............##.......#',
      '#..C.........BBBB............BBBB.........C....#',
      '#........1...BBBB...C....C...BBBB...1..........#',
      '#...#....................................#.....#',
      '#...###..C........###....###........C..###.....#',
      '#...........BBBB..............BBBB.............#',
      '#..1...CC...BBBB......1.......BBBB...CC....1...#',
      '#..............................................#',
      '################################################'
    ]
  }
};

window.Starlight.parseMap = function (mode) {
  const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
  const spec = window.Starlight.MAPS[mode] || window.Starlight.MAPS.star_grab;
  const rows = spec.layout.length;
  const cols = spec.layout[0].length;
  const grid = [];
  const blueSpawns = [];
  const redSpawns = [];
  let minePos = { x: (cols * TILE_SIZE) / 2, y: (rows * TILE_SIZE) / 2 };
  let bossSpawn = { x: (cols * TILE_SIZE) / 2, y: (rows * TILE_SIZE) / 2 };
  const mineTiles = [];

  for (let r = 0; r < rows; r++) {
    const rowArr = [];
    for (let c = 0; c < cols; c++) {
      const ch = spec.layout[r][c];
      const cx = (c + 0.5) * TILE_SIZE;
      const cy = (r + 0.5) * TILE_SIZE;
      let t = TILE.FLOOR;
      if (ch === '#') t = TILE.WALL;
      else if (ch === 'B') t = TILE.BUSH;
      else if (ch === 'C') t = TILE.CRATE;
      else if (ch === '~') t = TILE.WATER;
      else if (ch === 'M') {
        t = TILE.MINE;
        mineTiles.push({ x: cx, y: cy });
      } else if (ch === '1') {
        blueSpawns.push({ x: cx, y: cy });
      } else if (ch === '2') {
        redSpawns.push({ x: cx, y: cy });
      } else if (ch === 'X') {
        bossSpawn = { x: cx, y: cy };
      }
      rowArr.push(t);
    }
    grid.push(rowArr);
  }

  if (mineTiles.length > 0) {
    const sum = mineTiles.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    minePos = { x: sum.x / mineTiles.length, y: sum.y / mineTiles.length };
  }

  return {
    id: spec.id,
    name: spec.name,
    theme: spec.theme,
    rows,
    cols,
    grid,
    blueSpawns,
    redSpawns,
    minePos,
    bossSpawn
  };
};
