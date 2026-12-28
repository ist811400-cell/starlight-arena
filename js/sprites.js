// 별빛 아레나 — 커스텀 스프라이트 + 1~5단계 2×2 타일 시트 + VFX 시트 로더 & 흰색 피격 플래시 캐시
window.Starlight = window.Starlight || {};

window.Starlight.Sprites = (() => {
  const MAP = {
    // 8종 스타 브롤러
    char_splash: 'assets/sprites/char_splash.png',
    char_spark:  'assets/sprites/char_spark.png',
    char_bloom:  'assets/sprites/char_bloom.png',
    char_dash:   'assets/sprites/char_dash.png',
    char_popo:   'assets/sprites/char_popo.png',
    char_volt:   'assets/sprites/char_volt.png',
    char_nabi:   'assets/sprites/char_nabi.png',
    char_snow:   'assets/sprites/char_snow.png',
    char_luna:   'assets/sprites/char_luna.png',
    // 볼트의 로봇 '너트' (한 칸 256px, 왼쪽: 서기 / 오른쪽: 쏘기)
    robot_nut:   'assets/sprites/robot_nut.png',
    // 6종 단계별 보스 얼굴 그림. 움직이는 그림은 js/boss_art.js
    boss_slime:  'assets/sprites/boss/slime.png',
    boss_storm:  'assets/sprites/boss/storm.png',
    boss_lava:   'assets/sprites/boss/turtle.png',
    boss_yeti:   'assets/sprites/boss/yeti.png',
    boss_dragon: 'assets/sprites/boss/dragon.png',
    boss_giant:  'assets/sprites/boss/giant.png',
    // 1~5단계 2×2 타일 시트 (TL=상자, TR=덤불, BL=벽, BR=바닥)
    stage1_tiles: 'assets/tiles/stage1_tiles.png',
    stage2_tiles: 'assets/tiles/stage2_tiles.png',
    stage3_tiles: 'assets/tiles/stage3_tiles.png',
    stage4_tiles: 'assets/tiles/stage4_tiles.png',
    stage5_tiles: 'assets/tiles/stage5_tiles.png',
    // 2×2 VFX 시트 (TL=타격, TR=번개, BL=아군 링, BR=보스 경고 링)
    vfx_sheet: 'assets/vfx/vfx_sheet.png',
    // 픽셀 효과 그림판 (pixelfx, MIT). 컷 크기와 순서는 fx_shapes.js의 PIXEL_FX
    pfx_hit: 'assets/vfx/pixelfx/hit.png',
    pfx_crit: 'assets/vfx/pixelfx/crit.png',
    pfx_pick: 'assets/vfx/pixelfx/pick.png',
    pfx_poof: 'assets/vfx/pixelfx/poof.png',
    pfx_beam: 'assets/vfx/pixelfx/beam.png',
    pfx_bloom: 'assets/vfx/pixelfx/bloom.png'
  };

  // 4포즈 2×2 모션 스프라이트 시트 (0:좌상 대기 / 1:우상 이동 / 2:좌하 공격·예고 / 3:우하 필살기·발동)
  const SHEET_MAP = {
    char_splash: 'assets/sprites/sheets/char_splash_sheet.png',
    char_spark:  'assets/sprites/sheets/char_spark_sheet.png',
    char_bloom:  'assets/sprites/sheets/char_bloom_sheet.png',
    char_dash:   'assets/sprites/sheets/char_dash_sheet.png',
    char_popo:   'assets/sprites/sheets/char_popo_sheet.png',
    char_volt:   'assets/sprites/sheets/char_volt_sheet.png',
    char_nabi:   'assets/sprites/sheets/char_nabi_sheet.png',
    char_snow:   'assets/sprites/sheets/char_snow_sheet.png',
    char_luna:   'assets/sprites/sheets/char_luna_sheet.png'
  };

  // 달리기 전용 시트 (한 칸 256px, 왼쪽 위부터 순서대로 재생)
  // frames: 컷 수, steps: 그 컷들이 담고 있는 걸음 수 (걸음 1번 = walkPhase π)
  const RUN_MAP = {
    char_splash: { src: 'assets/sprites/run/char_splash_run.png', cols: 3, rows: 1, frames: 3, steps: 1 },
    char_spark:  { src: 'assets/sprites/run/char_spark_run.png',  cols: 2, rows: 2, frames: 4, steps: 2 },
    char_bloom:  { src: 'assets/sprites/run/char_bloom_run.png',  cols: 3, rows: 1, frames: 3, steps: 1 },
    char_dash:   { src: 'assets/sprites/run/char_dash_run.png',   cols: 3, rows: 1, frames: 3, steps: 1 },
    char_popo:   { src: 'assets/sprites/run/char_popo_run.png',   cols: 3, rows: 1, frames: 3, steps: 1 },
    char_volt:   { src: 'assets/sprites/run/char_volt_run.png',   cols: 3, rows: 1, frames: 3, steps: 1 },
    char_nabi:   { src: 'assets/sprites/run/char_nabi_run.png',   cols: 2, rows: 2, frames: 4, steps: 2 },
    char_snow:   { src: 'assets/sprites/run/char_snow_run.png',   cols: 3, rows: 1, frames: 3, steps: 1 },
    char_luna:   { src: 'assets/sprites/run/char_luna_run.png',   cols: 3, rows: 1, frames: 3, steps: 1 }
  };

  // 달리며 쏘기 시트: 공격 그림의 윗몸 + 달리기 그림의 다리. 컷 순서와 나눔은 RUN_MAP과 같다
  Object.keys(RUN_MAP).forEach((key) => {
    RUN_MAP[`${key}_shoot`] = Object.assign({}, RUN_MAP[key], { src: `assets/sprites/run/${key}_runshoot.png` });
  });

  const BOSS_ID_TO_KEY = {
    slime: 'boss_slime',
    storm_king: 'boss_storm',
    lava_golem: 'boss_lava',
    magma_king: 'boss_lava',
    frost_yeti: 'boss_yeti',
    frost_emperor: 'boss_yeti',
    star_dragon: 'boss_dragon',
    thunder_giant: 'boss_giant'
  };

  const images = {};
  const mapPending = {};
  const flashMasks = {};
  const sheetImages = {};
  const sheetPending = {};
  const sheetFlashMasks = {};
  const runSheets = {}; // key -> { img, flash, cols, rows, frames, steps }
  const runPending = {};
  let tileSheetVersion = 0;

  function buildFlashMask(img) {
    if (!img || !img.naturalWidth) return null;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 256;
      c.height = img.naturalHeight || 256;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      return c;
    } catch (e) {
      return null;
    }
  }

  function ensureMap(key) {
    if (images[key]) return images[key];
    if (!MAP[key] || mapPending[key] || typeof Image === 'undefined') return null;
    mapPending[key] = true;
    const img = new Image();
    img.onload = () => {
      images[key] = img;
      delete mapPending[key];
      if (key.endsWith('_tiles')) tileSheetVersion++;
    };
    img.onerror = () => { delete mapPending[key]; };
    img.src = MAP[key];
    return null;
  }

  function ensureSheet(key) {
    if (sheetImages[key]) return sheetImages[key];
    if (!SHEET_MAP[key] || sheetPending[key] || typeof Image === 'undefined') return null;
    sheetPending[key] = true;
    const img = new Image();
    img.onload = () => {
      sheetImages[key] = img;
      delete sheetPending[key];
    };
    img.onerror = () => { delete sheetPending[key]; };
    img.src = SHEET_MAP[key];
    return null;
  }

  function ensureRun(key) {
    if (runSheets[key]) return runSheets[key];
    if (!RUN_MAP[key] || runPending[key] || typeof Image === 'undefined') return null;
    runPending[key] = true;
    const img = new Image();
    img.onload = () => {
      runSheets[key] = Object.assign({ img, flash: null }, RUN_MAP[key]);
      delete runPending[key];
    };
    img.onerror = () => { delete runPending[key]; };
    img.src = RUN_MAP[key].src;
    return null;
  }

  // 초기 접속 시 51개 PNG 동시 폭주 방지: 대기실 초상화 8종 + VFX 시트만 먼저 받고, 나머지는 경기 시작/사용 시점에 지연 로드!
  function preloadInitial() {
    if (typeof Image === 'undefined') return;
    Object.keys(MAP).forEach((key) => {
      if (key.startsWith('char_') || key === 'vfx_sheet') ensureMap(key);
    });
  }

  // 경기 시작 시 실제로 등장하는 캐릭터·보스·타일·이펙트만 선행 로드
  function preloadBattle(charIds = [], stageNum = 1) {
    ensureMap('robot_nut');
    ensureMap(`stage${((Math.max(1, Math.floor(stageNum || 1)) - 1) % 5) + 1}_tiles`);
    ['pfx_hit', 'pfx_crit', 'pfx_pick', 'pfx_poof', 'pfx_beam', 'pfx_bloom'].forEach(ensureMap);
    (charIds || []).forEach((cid) => {
      const k = `char_${cid}`;
      ensureMap(k);
      ensureSheet(k);
      ensureRun(k);
      ensureRun(`${k}_shoot`);
    });
  }

  preloadInitial();

  // 큰 그림을 매번 줄여 그리면 느리다. 화면에 나오는 크기로 한 번 줄여 둔 칸을 다시 쓴다
  const TILE_BAKE = 80;
  const bakedTiles = new WeakMap(); // 시트 -> { 칸: 캔버스 }
  function bakedTile(sheet, col, row, padX, padY, cellW, cellH, padRatio) {
    let cells = bakedTiles.get(sheet);
    if (!cells) bakedTiles.set(sheet, cells = {});
    const key = `${col},${row},${padRatio}`;
    if (!cells[key]) {
      const c = cells[key] = document.createElement('canvas');
      c.width = c.height = TILE_BAKE;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(sheet, col * cellW + padX, row * cellH + padY, cellW - padX * 2, cellH - padY * 2, 0, 0, TILE_BAKE, TILE_BAKE);
    }
    return cells[key];
  }

  // 2×2 타일 시트에서 각 셀 안쪽 8% 패딩을 보정해 크롭·렌더링!
  function drawTileCell(ctx, sheetImg, cellCol, cellRow, dx, dy, dw, dh, padRatio = 0.08) {
    if (!sheetImg || !sheetImg.width || !sheetImg.height) return false;
    const cellW = sheetImg.width / 2;
    const cellH = sheetImg.height / 2;
    const padX = cellW * padRatio;
    const padY = cellH * padRatio;
    if (dw <= TILE_BAKE && dh <= TILE_BAKE) {
      ctx.drawImage(bakedTile(sheetImg, cellCol, cellRow, padX, padY, cellW, cellH, padRatio), dx, dy, dw, dh);
      return true;
    }
    ctx.drawImage(
      sheetImg,
      cellCol * cellW + padX,
      cellRow * cellH + padY,
      cellW - padX * 2,
      cellH - padY * 2,
      dx,
      dy,
      dw,
      dh
    );
    return true;
  }

  // 2×2 vfx_sheet.png 셀 렌더링 (TL=타격, TR=번개, BL=아군 링, BR=보스 경고 링)
  function drawVfxCell(ctx, cellCol, cellRow, x, y, size, angle = 0, alpha = 1) {
    const sheet = images.vfx_sheet;
    if (!sheet || !sheet.width || !sheet.height) return false;
    const cellW = sheet.width / 2;
    const cellH = sheet.height / 2;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.drawImage(
      sheet,
      cellCol * cellW,
      cellRow * cellH,
      cellW,
      cellH,
      -size / 2,
      -size / 2,
      size,
      size
    );
    ctx.restore();
    return true;
  }

  // 2×2 4포즈 모션 시트에서 포즈 인덱스(0:좌상 대기, 1:우상 이동, 2:좌하 공격/예고, 3:우하 필살기/발동) 크롭 렌더!
  function drawPoseCell(ctx, sheetImg, poseIndex, dx, dy, dw, dh) {
    if (!sheetImg || !sheetImg.width || !sheetImg.height) return false;
    const idx = Math.max(0, Math.min(3, Math.floor(poseIndex || 0)));
    const col = idx & 1;
    const row = (idx >> 1) & 1;
    const cw = sheetImg.width / 2;
    const ch = sheetImg.height / 2;
    ctx.drawImage(sheetImg, col * cw, row * ch, cw, ch, dx, dy, dw, dh);
    return true;
  }

  // 달리기 시트에서 걸음 위상(walkPhase)에 맞는 컷 하나를 그린다. flash가 true면 흰색 피격 마스크를 필요 시 생성해 그린다.
  function drawRunFrame(ctx, run, walkPhase, dx, dy, dw, dh, flash = false) {
    if (!run) return false;
    if (flash && !run.flash && run.img) run.flash = buildFlashMask(run.img);
    const src = flash ? run.flash : run.img;
    if (!src || !src.width || !src.height) return false;
    const cycle = (((walkPhase || 0) / Math.PI / run.steps) % 1 + 1) % 1;
    const idx = Math.min(run.frames - 1, Math.floor(cycle * run.frames));
    const cw = src.width / run.cols;
    const ch = src.height / run.rows;
    ctx.drawImage(src, (idx % run.cols) * cw, Math.floor(idx / run.cols) * ch, cw, ch, dx, dy, dw, dh);
    return true;
  }

  // 나비의 낚싯대와 눈꽃의 눈집게, 루나의 총은 길어서, 공격과 필살기 그림의 몸이 칸 가운데보다 왼쪽에 있다. 그만큼(그림 크기에 대한 비율) 옮겨 그린다
  const POSE_SHIFT = { nabi: 37 / 256, snow: 10 / 256, luna: 12 / 256 };
  function poseShift(charId, animState) {
    return animState >= 2 ? POSE_SHIFT[charId] || 0 : 0;
  }

  return {
    poseShift,
    preloadBattle,
    getPath(key) {
      return MAP[key] || '';
    },
    getSheetPath(key) {
      return SHEET_MAP[key] || '';
    },
    getCharPath(charId) {
      return MAP[`char_${charId}`] || MAP.char_spark;
    },
    getBossPath(bossId) {
      const k = BOSS_ID_TO_KEY[bossId] || 'boss_slime';
      return MAP[k];
    },
    getChar(charId) {
      return ensureMap(`char_${charId}`);
    },
    getCharFlash(charId) {
      const k = `char_${charId}`;
      if (!flashMasks[k]) {
        const img = ensureMap(k);
        if (img) flashMasks[k] = buildFlashMask(img);
      }
      return flashMasks[k] || null;
    },
    getCharSheet(charId) {
      return ensureSheet(`char_${charId}`);
    },
    getCharSheetFlash(charId) {
      const k = `char_${charId}`;
      if (!sheetFlashMasks[k]) {
        const img = ensureSheet(k);
        if (img) sheetFlashMasks[k] = buildFlashMask(img);
      }
      return sheetFlashMasks[k] || null;
    },
    // 지금 써야 할 달리기 시트: 이동 중이면 달리기, 이동하며 공격 중이면 달리며 쏘기, 그 밖에는 null(기본 포즈)
    getMoveSheet(charId, animState, legsRun) {
      if (animState === 1) return ensureRun(`char_${charId}`);
      if (animState === 2 && legsRun) return ensureRun(`char_${charId}_shoot`);
      return null;
    },
    getRobot(flash = false) {
      const img = ensureMap('robot_nut');
      if (!flash) return img;
      if (!flashMasks.robot_nut && img) flashMasks.robot_nut = buildFlashMask(img);
      return flashMasks.robot_nut || null;
    },
    getBoss(bossId) {
      const k = BOSS_ID_TO_KEY[bossId] || 'boss_slime';
      return ensureMap(k);
    },
    getBossFlash(bossId) {
      const k = BOSS_ID_TO_KEY[bossId] || 'boss_slime';
      if (!flashMasks[k]) {
        const img = ensureMap(k);
        if (img) flashMasks[k] = buildFlashMask(img);
      }
      return flashMasks[k] || null;
    },
    getStageTiles(stageNum = 1) {
      const idx = ((Math.max(1, Math.floor(stageNum)) - 1) % 5) + 1;
      return ensureMap(`stage${idx}_tiles`);
    },
    getPixelFx(key) {
      return ensureMap(`pfx_${key}`);
    },
    getVfxSheet() {
      return ensureMap('vfx_sheet');
    },
    getTileSheetVersion() {
      return tileSheetVersion;
    },
    drawTileCell,
    drawVfxCell,
    drawPoseCell,
    drawRunFrame
  };
})();
