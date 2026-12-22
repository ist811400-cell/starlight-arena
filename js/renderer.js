// 별빛 아레나 — 커스텀 스프라이트 + 5종 테마 2.5D + 15종 게임 주스 HTML5 Canvas 렌더러
window.Starlight = window.Starlight || {};

window.Starlight.Renderer = class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.staticCache = null;
    this.staticCacheKey = '';
    this.resize();
  }

  resize() {
    // 4K 전자칠판 과부하 방지: DPR 최대 1.25 제한!
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  getStageNum(engine) {
    return engine.mode === window.Starlight.CONFIG.MODES.BOSS_RAID ? (engine.bossStage || 1) : 1;
  }

  // 스테이지 시작·테마 변경·타일 시트 로드 완료 시 바닥 타일 + 고정 벽을 OffscreenCanvas에 1회만 미리 그려 캐싱!
  ensureStaticLayer(engine, theme) {
    if (!engine.map) return null;
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const w = engine.map.cols * TILE_SIZE;
    const h = engine.map.rows * TILE_SIZE;
    const tv = window.Starlight.Sprites ? window.Starlight.Sprites.getTileSheetVersion() : 0;
    const key = `${theme.id}:${engine.mode}:${engine.bossStage}:${tv}:${w}x${h}`;
    if (this.staticCache && this.staticCacheKey === key) return this.staticCache;

    let off = null;
    if (typeof OffscreenCanvas !== 'undefined') {
      off = new OffscreenCanvas(w, h);
    } else if (typeof document !== 'undefined' && document.createElement) {
      off = document.createElement('canvas');
      off.width = w;
      off.height = h;
    }
    if (!off) return null;
    const octx = off.getContext('2d');
    if (!octx) return null;

    this.drawFloor(octx, engine, theme);
    this.drawFixedWalls(octx, engine, theme);
    this.staticCache = off;
    this.staticCacheKey = key;
    return off;
  }

  screenToWorld(sx, sy, engine) {
    const cam = this.getCameraOrigin(engine);
    return {
      x: (sx - this.width / 2) / cam.zoom + cam.centerX,
      y: (sy - this.height / 2) / cam.zoom + cam.centerY
    };
  }

  getWidescreenZoom() {
    // 16:9 와이드 화면에서 전투 맵 비중을 키워 몰입감 극대화!
    return (this.width / Math.max(1, this.height)) >= 1.55 ? 1.08 : 1.0;
  }

  getCameraOrigin(engine) {
    const { TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT } = window.Starlight.CONFIG;
    const worldW = engine.map ? engine.map.cols * TILE_SIZE : WORLD_WIDTH;
    const worldH = engine.map ? engine.map.rows * TILE_SIZE : WORLD_HEIGHT;
    const brZoom = (engine.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) ? 1.06 : 1.0;
    const zoom = (engine.cameraZoom || 1) * this.getWidescreenZoom() * brZoom;
    const viewW = this.width / zoom;
    const viewH = this.height / zoom;
    let centerX = engine.camera.x;
    let centerY = engine.camera.y;

    if (worldW <= viewW) centerX = worldW / 2;
    else centerX = Math.max(viewW / 2, Math.min(worldW - viewW / 2, centerX));

    if (worldH <= viewH) centerY = worldH / 2;
    else centerY = Math.max(viewH / 2, Math.min(worldH - viewH / 2, centerY));

    centerX += (engine.cameraKickX || 0);
    centerY += (engine.cameraKickY || 0);
    if (engine.shake > 0.2) {
      centerX += (Math.random() - 0.5) * engine.shake;
      centerY += (Math.random() - 0.5) * engine.shake;
    }
    return { x: centerX - viewW / 2, y: centerY - viewH / 2, centerX, centerY, zoom };
  }

  getArenaTheme(engine) {
    if (engine.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE) {
      return {
        id: 'showdown',
        outerBg: '#1c1917',
        floor: ['#e7c98e', '#dcba7c'],
        wallFront: '#78350f',
        wallTop: '#b45309',
        wallTrim: '#fde68a',
        bushDark: '#166534',
        bushMid: '#22c55e',
        bushLight: '#86efac'
      };
    }
    const isRaid = engine.mode === window.Starlight.CONFIG.MODES.BOSS_RAID;
    if (!isRaid) {
      return {
        id: 'meadow',
        outerBg: '#0f3d24',
        floor: ['#7be495', '#6ad886'],
        wallFront: '#475569',
        wallTop: '#94a3b8',
        wallTrim: '#cbd5e1',
        bushDark: '#15803d',
        bushMid: '#22c55e',
        bushLight: '#86efac'
      };
    }
    const style = engine.boss && engine.boss.spec ? engine.boss.spec.patternStyle : 'slime';
    const themes = {
      slime: {
        id: 'slime', outerBg: '#0c2748',
        floor: ['#1e3a6e', '#1a3363'],
        wallFront: '#0369a1', wallTop: '#38bdf8', wallTrim: '#bae6fd',
        bushDark: '#0f766e', bushMid: '#14b8a6', bushLight: '#5eead4'
      },
      storm: {
        id: 'storm', outerBg: '#190b36',
        floor: ['#2b1457', '#24104b'],
        wallFront: '#3b0764', wallTop: '#7c3aed', wallTrim: '#ddd6fe',
        bushDark: '#065f46', bushMid: '#10b981', bushLight: '#6ee7b7'
      },
      frost: {
        id: 'frost', outerBg: '#082f49',
        floor: ['#164e63', '#124356'],
        wallFront: '#0e7490', wallTop: '#67e8f9', wallTrim: '#ecfeff',
        bushDark: '#0f766e', bushMid: '#2dd4bf', bushLight: '#99f6e4'
      },
      lava: {
        id: 'lava', outerBg: '#270a02',
        floor: ['#3f1708', '#351206'],
        wallFront: '#431407', wallTop: '#7c2d12', wallTrim: '#fb923c',
        bushDark: '#365314', bushMid: '#65a30d', bushLight: '#bef264'
      },
      dragon: {
        id: 'dragon', outerBg: '#0f0724',
        floor: ['#1e1142', '#170d36'],
        wallFront: '#311042', wallTop: '#6b21a8', wallTrim: '#facc15',
        bushDark: '#1e3a8a', bushMid: '#3b82f6', bushLight: '#93c5fd'
      }
    };
    return themes[style] || themes.slime;
  }

  render(engine, input) {
    const ctx = this.ctx;
    const isRaid = engine.mode === window.Starlight.CONFIG.MODES.BOSS_RAID;
    const theme = this.getArenaTheme(engine);

    ctx.fillStyle = theme.outerBg;
    ctx.fillRect(0, 0, this.width, this.height);

    if (!engine.map) return;

    const cam = this.getCameraOrigin(engine);
    ctx.save();
    if (Math.abs(cam.zoom - 1) > 0.002) {
      ctx.translate(this.width / 2, this.height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-Math.round(cam.centerX), -Math.round(cam.centerY));
    } else {
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
    }

    // 정적 바닥 타일 + 고정 벽 OffscreenCanvas 캐시 1회 drawImage() 복사!
    const staticLayer = this.ensureStaticLayer(engine, theme);
    if (staticLayer) {
      ctx.drawImage(staticLayer, 0, 0);
    } else {
      this.drawFloor(ctx, engine, theme);
      this.drawFixedWalls(ctx, engine, theme);
    }
    this.drawDecals(ctx, engine);
    this.drawZones(ctx, engine);
    this.drawSlams(ctx, engine);
    this.drawTelegraphs(ctx, engine);
    this.drawBeamTelegraphs(ctx, engine);
    this.drawBossChargeTelegraph(ctx, engine);
    if (engine.mode === window.Starlight.CONFIG.MODES.STAR_GRAB) this.drawGemMine(ctx, engine);
    this.drawCrates(ctx, engine);
    this.drawAimPreview(ctx, engine, input);
    this.drawLeapLandingTargets(ctx, engine);
    this.drawGems(ctx, engine);
    this.drawPickups(ctx, engine);
    this.drawAfterimages(ctx, engine);

    // 궁극기를 쓰는 순간 바닥만 어두워져 캐릭터가 도드라진다
    if (engine.superDim > 0) {
      ctx.fillStyle = `rgba(2, 6, 23, ${Math.min(0.58, engine.superDim * 2)})`;
      ctx.fillRect(cam.centerX - this.width, cam.centerY - this.height, this.width * 2, this.height * 2);
    }

    const viewerTeam = engine.player ? engine.player.team : 'blue';
    const drawables = [];
    for (const fl of engine.fallen || []) {
      drawables.push({ y: fl.y, fn: () => window.Starlight.FX.drawFallenActor(ctx, fl, engine.time) });
    }
    for (const a of engine.actors) {
      if (a.dead) continue;
      if (!engine.isVisibleToTeam(a, viewerTeam)) continue;
      const body = () => this.drawActor(ctx, a, engine);
      drawables.push({ y: a.y, fn: a.spawnT !== undefined ? () => window.Starlight.FX.drawSpawnIn(ctx, a.spawnT, a.team, a.x, a.y, body) : body });
    }
    const showDefeatingBoss = engine.boss && engine.bossDefeatTimer > 0 && !engine.bossDefeatClimaxDone;
    if (engine.boss && (!engine.boss.dead || showDefeatingBoss)) {
      drawables.push({ y: engine.boss.y, fn: () => this.drawBoss(ctx, engine.boss, engine) });
    }
    for (const m of engine.minions) {
      if (!m.dead) drawables.push({ y: m.y, fn: () => this.drawMinion(ctx, m) });
    }
    for (const rb of engine.robots) {
      const mine = rb.owner.isPlayer;
      const ring = mine ? '#22d3ee' : rb.team === viewerTeam ? '#38bdf8' : '#ff5a5f';
      drawables.push({ y: rb.y, fn: () => window.Starlight.FX.drawRobot(ctx, { x: rb.x, y: rb.y, left: rb.left, fire: rb.fire, flash: rb.flash, age: rb.age, hp: rb.hp / rb.maxHp, life: rb.timer / rb.maxTimer, ring, mine }, engine.time) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();

    this.drawProjectiles(ctx, engine);
    this.drawMuzzleFlashes(ctx, engine);
    this.drawLobbed(ctx, engine);
    this.drawBushes(ctx, engine, theme);
    this.drawDebris(ctx, engine);
    this.drawParticles(ctx, engine);
    this.drawSuperEffects(ctx, engine);
    this.drawShockwaves(ctx, engine);
    this.drawImpactSparks(ctx, engine);
    this.drawLightningFx(ctx, engine);
    this.drawHitMarkers(ctx, engine);
    this.drawFloaters(ctx, engine);
    this.drawStormBoundary(ctx, engine);

    ctx.restore();

    // 16:9 와이드 화면 좌우 은은한 시네마틱 비네팅 (중앙 아레나 집중!)
    this.drawSideVignette(ctx);

    // 대필살기 폭발 화면 플래시
    if (engine.ultFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(0.45, engine.ultFlash * 0.65)})`;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // 독구름/폭풍 구역 진입 시 화면 테두리 비네팅 펄스!
    if (engine.stormVignette > 0.02) {
      this.drawStormVignette(ctx, engine);
    }

    // 내 피격 플래시 & 저체력(28% 이하) 위험 테두리 경고!
    if (engine.player && !engine.player.dead && engine.player.blitzTimer > 0) window.Starlight.FX.drawBlitzFrame(ctx, this.width, this.height, engine.player.blitzTimer, engine.time);
    this.drawDamageVignette(ctx, engine);

    // 궁극기 골든 에너지 플래시 & 보스 K.O. 클라이맥스 화이트아웃 플래시!
    if (engine.superFlash > 0) {
      const a = Math.min(0.42, engine.superFlash * 1.4);
      const grad = ctx.createRadialGradient(this.width / 2, this.height / 2, Math.min(this.width, this.height) * 0.28, this.width / 2, this.height / 2, Math.max(this.width, this.height) * 0.72);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      grad.addColorStop(1, `rgba(250, 204, 21, ${a})`);
      ctx.save(); ctx.fillStyle = grad; ctx.fillRect(0, 0, this.width, this.height); ctx.restore();
    }
    if (engine.superHitFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${engine.superHitFlash * 2.4})`;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (engine.koWhiteFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 252, 235, ${Math.min(0.75, engine.koWhiteFlash * 2.4)})`;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (engine.superCallout && window.Starlight.FX) {
      window.Starlight.FX.drawSuperCallout(ctx, this.width, this.height, engine.superCallout);
    }
    if (engine.superTotal && window.Starlight.FX) {
      window.Starlight.FX.drawSuperTotal(ctx, this.width, this.height, engine.superTotal);
    }

    this.drawOffscreenIndicators(ctx, engine, cam);
    this.drawMinimap(ctx, engine);
    this.drawRespawnNotice(ctx, engine);
    if (window.Starlight.FX) {
      window.Starlight.FX.drawStartCountdown(ctx, this.width, this.height, engine.startCountdown, engine.goTimer);
    }
  }

  drawSideVignette(ctx) {
    if (this.width / Math.max(1, this.height) < 1.45) return;
    const edgeW = Math.min(130, this.width * 0.085);
    ctx.save();
    const lg = ctx.createLinearGradient(0, 0, edgeW, 0);
    lg.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
    lg.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, edgeW, this.height);

    const rg = ctx.createLinearGradient(this.width, 0, this.width - edgeW, 0);
    rg.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
    rg.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(this.width - edgeW, 0, edgeW, this.height);
    ctx.restore();
  }

  drawFloor(ctx, engine, theme) {
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const { rows, cols } = engine.map;
    const Sprites = window.Starlight.Sprites;
    const sheet = Sprites ? Sprites.getStageTiles(this.getStageNum(engine)) : null;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (sheet && Sprites.drawTileCell(ctx, sheet, 1, 1, x, y, TILE_SIZE, TILE_SIZE, 0.08)) {
          if ((r + c) % 2 === 1) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          }
          continue;
        }
        ctx.fillStyle = (r + c) % 2 === 0 ? theme.floor[0] : theme.floor[1];
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // 테마별 바닥 디테일 패턴 (타일 시트 로드 전 폴백)
        if (theme.id === 'dragon' && ((r * 7 + c * 13) % 11 === 0)) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
          ctx.beginPath();
          ctx.arc(x + 20, y + 26, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.id === 'frost' && ((r * 5 + c * 9) % 7 === 0)) {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + 12, y + 14);
          ctx.lineTo(x + 34, y + 36);
          ctx.stroke();
        } else if (theme.id === 'lava' && ((r * 3 + c * 11) % 9 === 0)) {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 28);
          ctx.lineTo(x + 26, y + 18);
          ctx.lineTo(x + 44, y + 30);
          ctx.stroke();
        }
      }
    }

    const cx = (cols * TILE_SIZE) / 2;
    const cy = (rows * TILE_SIZE) / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 136, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, TILE_SIZE);
    ctx.lineTo(cx, (rows - 1) * TILE_SIZE);
    ctx.stroke();
  }

  // 보스가 내려찍은 자리: 장판보다 위, 경고 표시와 캐릭터보다 아래
  drawSlams(ctx, engine) {
    for (const dc of engine.decals || []) {
      if (dc.slam) window.Starlight.FX.drawGroundSlam(ctx, dc.x, dc.y, dc.slam, dc.maxLife - dc.life);
    }
  }

  drawDecals(ctx, engine) {
    for (const dc of engine.decals || []) {
      if (dc.slam) continue; // 장판 위에 따로 그린다 (drawSlams)
      const alpha = Math.min(1, dc.life / 1.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(dc.x, dc.y);
      ctx.rotate(dc.rot);
      ctx.fillStyle = dc.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, dc.radius, dc.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      if (dc.kind === 'splinter') {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.5)';
        ctx.fillRect(-10, -3, 18, 4);
        ctx.fillRect(-4, 5, 14, 3);
      }
      ctx.restore();
    }
  }

  drawGemMine(ctx, engine) {
    const mp = engine.map.minePos;
    const pulse = 0.5 + 0.5 * Math.sin(engine.time * 3.6);
    const prog = 1 - Math.max(0, engine.mineTimer / window.Starlight.CONFIG.COMBAT.GEM_SPAWN_INTERVAL);

    ctx.save();
    ctx.translate(mp.x, mp.y);
    ctx.fillStyle = 'rgba(192, 132, 252, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, 48 + pulse * 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4c1d95';
    ctx.beginPath(); ctx.arc(0, 5, 35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath(); ctx.arc(0, 0, 31, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e1065';
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
    ctx.stroke();

    ctx.fillStyle = '#f5d0fe';
    this.drawStarShape(ctx, 0, 0, 5, 11 + pulse * 2, 5);
    ctx.fill();
    ctx.restore();
  }

  // 1~5단계 타일 시트 좌하(0,1) 고정 벽 + 부드러운 사각 접지 그림자 (OffscreenCanvas 캐싱!)
  drawFixedWalls(ctx, engine, theme) {
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    const { rows, cols, grid } = engine.map;
    const Sprites = window.Starlight.Sprites;
    const sheet = Sprites ? Sprites.getStageTiles(this.getStageNum(engine)) : null;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== TILE.WALL) continue;
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (sheet) {
          ctx.fillStyle = 'rgba(4, 9, 20, 0.42)';
          ctx.fillRect(x + 3, y + 7, TILE_SIZE - 4, TILE_SIZE - 2);
          Sprites.drawTileCell(ctx, sheet, 0, 1, x, y, TILE_SIZE, TILE_SIZE, 0.08);
          continue;
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        this.roundRect(ctx, x + 3, y + 12, TILE_SIZE - 2, TILE_SIZE - 4, 9);
        ctx.fill();

        ctx.fillStyle = theme.wallFront;
        this.roundRect(ctx, x + 2, y + 7, TILE_SIZE - 4, TILE_SIZE - 6, 9);
        ctx.fill();

        ctx.fillStyle = theme.wallTop;
        this.roundRect(ctx, x + 2, y, TILE_SIZE - 4, TILE_SIZE - 15, 9);
        ctx.fill();

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 2;
        this.roundRect(ctx, x + 2, y, TILE_SIZE - 4, TILE_SIZE - 15, 9);
        ctx.stroke();

        ctx.fillStyle = theme.wallTrim;
        ctx.globalAlpha = theme.id === 'lava' ? 0.65 : 0.35;
        this.roundRect(ctx, x + 8, y + 5, TILE_SIZE - 16, 7, 3);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  // 파괴 가능한 상자: 타일 시트 좌상(0,0) + 반투명 어두운 사각 접지 그림자 + 배틀로얄 파워 상자 별 엠블럼 & HP바!
  drawCrates(ctx, engine) {
    const { TILE, TILE_SIZE, MODES } = window.Starlight.CONFIG;
    const { rows, cols, grid } = engine.map;
    const Sprites = window.Starlight.Sprites;
    const sheet = Sprites ? Sprites.getStageTiles(this.getStageNum(engine)) : null;
    const isBR = engine.mode === MODES.BATTLE_ROYALE;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== TILE.CRATE) continue;
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const crateInfo = isBR && engine.crateHpMap ? engine.crateHpMap.get(`${c},${r}`) : null;
        if (sheet) {
          ctx.fillStyle = 'rgba(4, 9, 20, 0.38)';
          ctx.fillRect(x + 5, y + 9, TILE_SIZE - 8, TILE_SIZE - 6);
          Sprites.drawTileCell(ctx, sheet, 0, 0, x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2, 0.08);
        } else {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
          this.roundRect(ctx, x + 6, y + 13, TILE_SIZE - 8, TILE_SIZE - 8, 8);
          ctx.fill();
          ctx.fillStyle = '#92400e';
          this.roundRect(ctx, x + 5, y + 9, TILE_SIZE - 10, TILE_SIZE - 10, 8);
          ctx.fill();
          ctx.fillStyle = '#f59e0b';
          this.roundRect(ctx, x + 5, y + 2, TILE_SIZE - 10, TILE_SIZE - 17, 8);
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + 12, y + 8);
          ctx.lineTo(x + TILE_SIZE - 12, y + TILE_SIZE - 20);
          ctx.moveTo(x + TILE_SIZE - 12, y + 8);
          ctx.lineTo(x + 12, y + TILE_SIZE - 20);
          ctx.stroke();
        }

        if (isBR) {
          const cx = x + TILE_SIZE * 0.5;
          const cy = y + TILE_SIZE * 0.44;
          if (crateInfo && crateInfo.hitFlash > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            this.roundRect(ctx, x + 3, y + 2, TILE_SIZE - 6, TILE_SIZE - 6, 8);
            ctx.fill();
          }
          // 황금 파워 상자 별 문양
          ctx.fillStyle = '#fef08a';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          this.drawStarShape(ctx, cx, cy, 5, 11, 5);
          ctx.fill();
          ctx.stroke();
          // 손상된 파워 상자 HP 바
          if (crateInfo && crateInfo.hp < crateInfo.maxHp) {
            const bw = TILE_SIZE - 10;
            const bx = x + 5;
            const by = y - 8;
            const ratio = Math.max(0, crateInfo.hp / Math.max(1, crateInfo.maxHp));
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            this.roundRect(ctx, bx - 1, by - 1, bw + 2, 8, 3);
            ctx.fill();
            ctx.fillStyle = '#facc15';
            if (ratio > 0) {
              this.roundRect(ctx, bx, by, bw * ratio, 6, 2);
              ctx.fill();
            }
          }
        }
      }
    }
  }

  // 부쉬 러슬(Wobble) + 프록시미티 페이드 + 타일 시트 우상(1,0) & 반투명 사각 접지 그림자
  drawBushes(ctx, engine, theme) {
    const { TILE, TILE_SIZE } = window.Starlight.CONFIG;
    const { rows, cols, grid } = engine.map;
    const ambientSway = Math.sin(engine.time * 2.2) * 1.6;
    const p = engine.player;
    const Sprites = window.Starlight.Sprites;
    const sheet = Sprites ? Sprites.getStageTiles(this.getStageNum(engine)) : null;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== TILE.BUSH) continue;
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const cx = x + TILE_SIZE * 0.5;
        const cy = y + TILE_SIZE * 0.5;
        const distP = p && !p.dead ? Math.hypot(p.x - cx, p.y - cy) : 999;
        const alpha = distP < 105 ? Math.max(0.40, (distP - 28) / 77) : 0.97;

        const wb = engine.bushWobble ? engine.bushWobble.get(`${c},${r}`) : null;
        const rustle = wb ? Math.sin(wb.phase) * 7 * wb.amp : 0;
        const sx = ambientSway + rustle;

        ctx.save();
        ctx.globalAlpha = alpha;
        if (sheet) {
          ctx.fillStyle = 'rgba(4, 9, 20, 0.34)';
          ctx.fillRect(x + 5, y + 10, TILE_SIZE - 10, TILE_SIZE - 8);
          Sprites.drawTileCell(ctx, sheet, 1, 0, x - 2 + sx * 0.55, y - 3, TILE_SIZE + 4, TILE_SIZE + 4, 0.08);
          ctx.restore();
          continue;
        }
        ctx.fillStyle = theme.bushDark;
        ctx.beginPath(); ctx.arc(cx, cy + 5, 24, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = theme.bushMid;
        ctx.beginPath();
        ctx.arc(cx - 10 + sx * 0.6, cy - 2, 16, 0, Math.PI * 2);
        ctx.arc(cx + 11 + sx * 0.6, cy - 1, 15, 0, Math.PI * 2);
        ctx.arc(cx + sx, cy - 10, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = theme.bushLight;
        ctx.beginPath();
        ctx.arc(cx - 4 + sx, cy - 10, 8, 0, Math.PI * 2);
        ctx.arc(cx + 8 + sx, cy - 4, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 장판 레이어 엄격 분리: (1) 아군 스킬 영역 먼저(좌하 아군 링 ≤0.5) → (2) 보스 위험 장판 항상 위 레이어!
  drawZones(ctx, engine) {
    const FX = window.Starlight.FX;
    const isDangerZone = (z) => z.kind === 'hazard' || (z.kind === 'paint' && z.team === 'red');
    // Pass 1: 아군 스킬 영역
    for (const z of engine.zones) {
      if (isDangerZone(z)) continue;
      const isAllyOther = z.team === 'blue' && z.owner && !z.owner.isPlayer;
      FX.drawTexturedZone(ctx, {
        x: z.x,
        y: z.y,
        radius: z.radius,
        kind: z.kind,
        style: z.style || '',
        team: z.team || 'blue',
        color: z.color,
        icon: z.icon || '',
        alpha: Math.min(1, z.timer / 0.6),
        simplified: isAllyOther
      }, engine.time);
    }
    // Pass 2: 보스/적 위험 장판 (항상 아군 장판 위 레이어!)
    for (const z of engine.zones) {
      if (!isDangerZone(z)) continue;
      FX.drawTexturedZone(ctx, {
        x: z.x,
        y: z.y,
        radius: z.radius,
        kind: z.kind,
        style: z.style || '',
        team: z.team || 'red',
        color: z.color,
        icon: z.icon || '',
        alpha: Math.min(1, z.timer / 0.6),
        simplified: false
      }, engine.time);
    }
  }

  // 보스 위험 예고 장판 (항상 아군 장판 위 레이어! 우하 경고 링 역회전·맥동 + chargeRatio 붉은 원!)
  drawTelegraphs(ctx, engine) {
    const FX = window.Starlight.FX;
    for (const tg of engine.telegraphs) {
      FX.drawBossWarningTelegraph(ctx, {
        x: tg.x,
        y: tg.y,
        radius: tg.radius,
        chargeRatio: Math.min(1, tg.elapsed / Math.max(0.01, tg.duration)),
        icon: tg.icon || '⚡'
      }, engine.time);
    }
  }

  drawBeamTelegraphs(ctx, engine) {
    for (const bt of engine.beamTelegraphs) {
      ctx.save();
      ctx.translate(bt.x, bt.y);
      const prog = Math.min(1, bt.elapsed / bt.duration);
      for (const ang of bt.angles) {
        ctx.save();
        ctx.rotate(ang);
        if (!bt.fired) {
          if (window.Starlight.FX && window.Starlight.FX.drawBossBeamLaneTelegraph) {
            window.Starlight.FX.drawBossBeamLaneTelegraph(ctx, bt.length, bt.width, prog, bt.style || 'storm', engine.time);
          }
        } else {
          const alpha = Math.max(0, bt.flashTimer / 0.4);
          const style = bt.style || 'storm';
          ctx.globalAlpha = alpha;
          if (style === 'storm') {
            // ⚡ 번개 대왕: 강렬한 전기 외광 + 지그재그 번개 줄기 + 전기 스파크!
            ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
            ctx.fillRect(10, -bt.width * 0.65, bt.length, bt.width * 1.3);
            const drawBolt = (col, lw, amp, seed) => {
              ctx.strokeStyle = col;
              ctx.lineWidth = lw;
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(10, 0);
              const steps = 16;
              for (let s = 1; s < steps; s++) {
                const bx = 10 + (bt.length * s) / steps;
                const jitter = Math.sin(s * 2.9 + seed + engine.time * 48) * amp;
                ctx.lineTo(bx, jitter);
              }
              ctx.lineTo(10 + bt.length, 0);
              ctx.stroke();
            };
            drawBolt('#38bdf8', bt.width * 0.42, bt.width * 0.28, 1.1);
            drawBolt('#fde047', bt.width * 0.22, bt.width * 0.22, 3.7);
            drawBolt('#ffffff', bt.width * 0.12, bt.width * 0.14, 6.2);
          } else if (style === 'frost') {
            // ❄️ 눈보라 예티: 결정체 얼음 광선 + 서리 다이아몬드 파편!
            ctx.fillStyle = 'rgba(34, 211, 238, 0.5)';
            ctx.fillRect(10, -bt.width * 0.58, bt.length, bt.width * 1.16);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(10, -bt.width * 0.22, bt.length, bt.width * 0.44);
            ctx.fillStyle = '#ffffff';
            for (let x = 40; x < bt.length; x += 56) {
              const s = 12 + (x % 3) * 4;
              ctx.beginPath();
              ctx.moveTo(x + s, 0); ctx.lineTo(x, -s * 0.7);
              ctx.lineTo(x - s, 0); ctx.lineTo(x, s * 0.7);
              ctx.closePath(); ctx.fill();
            }
          } else if (style === 'dragon') {
            // 🐉 암흑 별빛 드래곤: 우주 보라-황금 별빛 코어 광선!
            ctx.fillStyle = 'rgba(168, 85, 247, 0.55)';
            ctx.fillRect(10, -bt.width * 0.66, bt.length, bt.width * 1.32);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(10, -bt.width * 0.34, bt.length, bt.width * 0.68);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(10, -bt.width * 0.15, bt.length, bt.width * 0.3);
            ctx.fillStyle = '#fef08a';
            for (let x = 55; x < bt.length; x += 82) {
              this.drawStarShape(ctx, x, 0, 4, 15, 5);
              ctx.fill();
            }
          } else {
            ctx.fillStyle = bt.color || '#f43f5e';
            ctx.fillRect(10, -bt.width * 0.6, bt.length, bt.width * 1.2);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(10, -bt.width * 0.28, bt.length, bt.width * 0.56);
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  drawBossChargeTelegraph(ctx, engine) {
    const b = engine.boss;
    if (!b || b.dead || !b.charge || b.charge.phase !== 'windup') return;
    const ch = b.charge;
    const len = Math.hypot(ch.targetX - ch.startX, ch.targetY - ch.startY);
    const prog = 1 - Math.max(0, ch.timer / ch.maxTimer);

    ctx.save();
    ctx.translate(ch.startX, ch.startY);
    ctx.rotate(ch.angle);
    if (window.Starlight.FX && window.Starlight.FX.drawBossChargeLaneTelegraph) {
      window.Starlight.FX.drawBossChargeLaneTelegraph(ctx, len, ch.width, prog, engine.time);
    }
    ctx.restore();
  }

  // 브롤스타즈식 고품질 에임 인디케이터 (직선/부채꼴/포물선+착탄원)
  drawAimPreview(ctx, engine, input) {
    const p = engine.player;
    if (!p || p.dead || p.trapped || p.leap) return;

    const angle = p.aimAngle;
    const ch = p.char;
    const superGlow = p.superCharge >= 100;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = superGlow ? 'rgba(253, 224, 71, 0.17)' : 'rgba(255, 255, 255, 0.15)';
    ctx.strokeStyle = superGlow ? 'rgba(253, 224, 71, 0.58)' : 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 2.5;

    if (ch.aimType === 'cone') {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, ch.attackRange, angle - ch.aimSpread / 2, angle + ch.aimSpread / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 중간 사거리 호
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ch.attackRange * 0.55, angle - ch.aimSpread / 2, angle + ch.aimSpread / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (ch.aimType === 'lob') {
      const rawDist = input && !engine.settings.autoAimMode && !input.usingTouch
        ? Math.hypot(input.aimWorldX - p.x, input.aimWorldY - p.y)
        : ch.attackRange * 0.72;
      const dist = Math.max(85, Math.min(ch.attackRange, rawDist));
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist;

      // 포물선 궤적 점선
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(tx * 0.5, ty * 0.5 - 52, tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      // 착탄 원 + 십자 마크
      ctx.beginPath(); ctx.arc(tx, ty, ch.aimRadius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.rotate(angle);
      const w = ch.aimWidth || 24;
      this.roundRect(ctx, 22, -w / 2, ch.attackRange - 22, w, w / 2);
      ctx.fill();
      ctx.stroke();
      // 끝단 화살표 촉
      const tip = ch.attackRange - 4;
      ctx.beginPath();
      ctx.moveTo(tip - 12, -w * 0.35);
      ctx.lineTo(tip, 0);
      ctx.lineTo(tip - 12, w * 0.35);
      ctx.stroke();
      if (ch.id === 'volt' && superGlow && input && !engine.settings.autoAimMode && !input.usingTouch) {
        // 궁극기가 준비되면 로봇이 설 자리를 함께 보여 준다
        const d = Math.max(56, Math.min(ch.superRange, Math.hypot(input.aimWorldX - p.x, input.aimWorldY - p.y)));
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(d, 0, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  drawGems(ctx, engine) {
    for (const g of engine.gems) {
      const arcZ = g.elapsed < g.flightDur
        ? Math.sin((g.elapsed / g.flightDur) * Math.PI) * 34
        : Math.sin(g.bobPhase) * 4;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath(); ctx.ellipse(0, 10, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(0, -arcZ);
      ctx.fillStyle = '#d946ef';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(12, 0); ctx.lineTo(0, 14); ctx.lineTo(-12, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fae8ff';
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(5, -1); ctx.lineTo(0, 3); ctx.lineTo(-5, -1); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 커스텀 히어로 4포즈(2×2) 스프라이트 시트 + 고대비 팀 구분 링 + 절차적 모션 4종 + 주연/조연 시인성 분리
  drawActor(ctx, a, engine) {
    const Sprites = window.Starlight.Sprites;
    const FX = window.Starlight.FX;
    const sheet = Sprites && Sprites.getCharSheet ? Sprites.getCharSheet(a.char.id) : null;
    const sheetFlash = Sprites && Sprites.getCharSheetFlash ? Sprites.getCharSheetFlash(a.char.id) : null;
    const sprite = Sprites ? Sprites.getChar(a.char.id) : null;
    const flashMask = Sprites ? Sprites.getCharFlash(a.char.id) : null;
    const animState = FX && FX.resolveActorAnimState ? FX.resolveActorAnimState(a) : 0;
    const act = FX && FX.computeActionPoseOverlay ? FX.computeActionPoseOverlay(animState, false, !!sheet, engine.time) : { scaleXMult: 1, scaleYMult: 1, offsetX: 0, offsetY: 0, tiltAdd: 0 };
    const isBR = engine.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE;
    const isEnemy = isBR ? !a.isPlayer : (a.team === 'red');
    const isAllyOther = !isBR && !a.isPlayer && a.team === 'blue';

    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.globalAlpha = a.bushFade ?? 1;

    // 1. 반투명 타원형 접지 그림자 (공중에 뜰수록 그림자만 바닥에 남아 축소!)
    const shadowScale = Math.max(0.42, 1 - a.z / 220);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, a.radius - 2, (a.radius + 5) * shadowScale, a.radius * 0.56 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (a.wasRegening && !a.trapped) FX.drawRegenGlow(ctx, a.radius, engine.time, a.isPlayer);

    // 2. 고대비 팀 구분 링 (내 캐릭터: 고대비 시안색 / 적: 코랄 레드 / 동료 AI: 은은한 보조 링)
    if (a.isPlayer) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, a.radius - 3, a.radius + 8, a.radius * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, a.radius - 3, a.radius + 5, a.radius * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isEnemy) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.ellipse(0, a.radius - 3, a.radius + 6, a.radius * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ff5a5f';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, a.radius - 4, a.radius + 5, a.radius * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (a.superCharge >= 100 && !a.trapped) {
      ctx.save();
      ctx.globalAlpha *= isAllyOther ? 0.42 : 1;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = a.isPlayer ? 4.5 : 3;
      ctx.setLineDash([11, 7]);
      ctx.beginPath();
      ctx.ellipse(0, a.radius - 4, a.radius + 14, a.radius * 0.84, 0, engine.time * 4.2, engine.time * 4.2 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (a.magnetTimer > 0) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 56 + Math.sin(engine.time * 10) * 6, 0, Math.PI * 2); ctx.stroke();
    }

    // 3. 절차적 모션 4종 (대기 0.96~1.04 호흡 / 이동 바운스·±4° 기울기·좌우반전 / 공격 6~10px 런지 / 0.08초 피격 플래시·찌그러짐)
    const pose = FX.computeProceduralPose(a, engine.time, { isBoss: false, phaseSeed: (a.id || 1) * 1.37 });
    // 달리는 중에는 다리가 움직이는 달리기 시트를 쓴다 (다리가 움직이므로 통통 튐은 줄이고 좌우 기울기는 뺀다)
    const run = (animState === 1 && Sprites && Sprites.getCharRun) ? Sprites.getCharRun(a.char.id) : null;
    if (run) { pose.walkBob *= 0.4; pose.walkTilt = 0; }
    ctx.save();
    const airScale = a.z > 0 ? 1 + a.z / 220 : 1;
    const bodyOffX = (a.flinchX || 0) + pose.lungeX;
    const bodyOffY = (a.flinchY || 0) + pose.lungeY - a.z - (a.z === 0 && !a.trapped ? pose.walkBob : 0);
    ctx.translate(bodyOffX, bodyOffY);

    // 스폰 무적 보호막(점멸) / 퀴즈 황금 버프 실드 / 질주·광폭 아이템 오라
    const hasTeamGold = a.quizBuffTimer > 0 || (a.team === 'blue' && engine.teamBuffTimer > 0);
    if (a.blitzTimer > 0) FX.drawBlitzAura(ctx, a.radius, engine.time, a.blitzTimer, a.isPlayer);
    if (a.furyBuffTimer > 0) {
      const fp = 0.5 + 0.5 * Math.sin(engine.time * 14);
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${0.14 + fp * 0.1})`;
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -4, a.radius + 16 + fp * 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (a.speedBuffTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.ellipse(0, a.radius - 2, a.radius + 16, a.radius * 0.78, 0, engine.time * 6, engine.time * 6 + Math.PI * 1.4); ctx.stroke();
      ctx.restore();
    }
    if (a.shieldTimer > 0 || hasTeamGold) {
      const blink = (engine.royaleTruce > 3 && a.shieldTimer > 3) ? 0.6 : a.shieldTimer > 0 ? (0.45 + 0.45 * Math.sin(engine.time * 16)) : 0.7;
      ctx.save();
      ctx.globalAlpha *= blink * (isAllyOther ? 0.55 : 1);
      ctx.fillStyle = hasTeamGold ? 'rgba(250, 204, 21, 0.22)' : 'rgba(56, 189, 248, 0.26)';
      ctx.strokeStyle = hasTeamGold ? '#fde047' : '#7dd3fc';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, -4, a.radius + 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (sheet) {
      const size = a.radius * 3.55;
      ctx.save();
      ctx.translate(act.offsetX, act.offsetY);
      if (a.trapped) FX.applyDownPose(ctx, engine.time - (a.downAt || 0), a.fallDir, size, engine.time);
      else if (a.z === 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * act.scaleXMult * airScale, pose.scaleY * act.scaleYMult * airScale);
      if (run) Sprites.drawRunFrame(ctx, run, a.walkPhase, -size / 2, -size * 0.67, size, size);
      else Sprites.drawPoseCell(ctx, sheet, animState, -size / 2, -size * 0.67, size, size);
      if (a.hitFlash > 0 && sheetFlash) {
        ctx.globalAlpha = 0.9;
        if (run) Sprites.drawRunFrame(ctx, run, a.walkPhase, -size / 2, -size * 0.67, size, size, true);
        else Sprites.drawPoseCell(ctx, sheetFlash, animState, -size / 2, -size * 0.67, size, size);
      }
      ctx.restore();
    } else if (sprite) {
      const size = a.radius * 3.45;
      ctx.save();
      ctx.translate(act.offsetX, act.offsetY);
      if (a.trapped) FX.applyDownPose(ctx, engine.time - (a.downAt || 0), a.fallDir, size, engine.time);
      else if (a.z === 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * act.scaleXMult * airScale, pose.scaleY * act.scaleYMult * airScale);
      ctx.drawImage(sprite, -size / 2, -size * 0.62, size, size);
      if (a.hitFlash > 0 && flashMask) {
        ctx.globalAlpha = 0.9;
        ctx.drawImage(flashMask, -size / 2, -size * 0.62, size, size);
      }
      ctx.restore();
    } else {
      ctx.save();
      if (!a.trapped && a.z === 0) ctx.rotate(pose.walkTilt);
      ctx.scale(Math.abs(pose.scaleX) * airScale, pose.scaleY * airScale);
      ctx.fillStyle = a.hitFlash > 0 ? '#ffffff' : a.char.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, 0, a.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 구름 거품 (갇힘 상태)
    const bubble = a.trapped ? Math.max(0, Math.min(1, (engine.time - (a.downAt || 0) - 0.4) / 0.2)) : 0; // 쓰러진 다음에 거품이 감싼다
    if (bubble > 0) {
      ctx.globalAlpha *= bubble;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.5)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -4, (a.radius + 17) * (0.6 + 0.4 * bubble), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const prog = a.rescueProgress / window.Starlight.CONFIG.COMBAT.RESCUE_TIME;
      if (prog > 0) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, -4, a.radius + 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('🆘 구해줘!', 0, -a.radius - 32);
      ctx.fillText('🆘 구해줘!', 0, -a.radius - 32);
    }
    ctx.restore();

    // 4. 다이제틱 오버헤드 바 (주연: 선명·노란 ▼ 마커 / 동료 AI 조연: 이름표 축소·투명도 낮춤 · 수풀 반투명 유지!)
    const baseBushAlpha = a.bushFade ?? 1;
    ctx.globalAlpha = baseBushAlpha * (isAllyOther ? 0.65 : 1);
    if (!a.trapped) {
      const barW = a.isPlayer ? 60 : (isAllyOther ? 42 : 54);
      const barH = a.isPlayer ? 10 : (isAllyOther ? 6.5 : 9);
      const barY = -a.radius - 34 - a.z;
      ctx.font = a.isPlayer ? '900 13.5px sans-serif' : (isAllyOther ? '600 9.5px sans-serif' : '700 11.5px sans-serif');
      ctx.textAlign = 'center';
      ctx.lineWidth = a.isPlayer ? 4 : 2.6;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(a.name, 0, barY - 6);
      ctx.fillStyle = a.isPlayer ? '#fef08a' : (isEnemy ? '#fecdd3' : '#bae6fd');
      ctx.fillText(a.name, 0, barY - 6);

      // 내 캐릭터(나)가 배틀로얄/팀전 수풀 은신 중일 때 직관적인 은신 배지 표시!
      if (a.isPlayer && a.inBush && a.revealTimer <= 0 && (isBR || engine.mode === window.Starlight.CONFIG.MODES.STAR_GRAB)) {
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = 'rgba(20, 83, 45, 0.90)';
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 2;
        this.roundRect(ctx, -32, a.radius + 10, 64, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 10.5px sans-serif';
        ctx.fillStyle = '#dcfce7';
        ctx.textAlign = 'center';
        ctx.fillText('🌿 은신 중', 0, a.radius + 22.5);
        ctx.restore();
      }

      // 내 캐릭터(나) 머리 위 위아래로 움직이는 노란 역삼각형 마커 (▼)
      const hasOverheadBadge = (a.gems > 0) || ((a.powerStars || 0) > 0);
      if (a.isPlayer) {
        const bounce = Math.sin(engine.time * 6.5) * 4.5;
        const myY = (hasOverheadBadge ? barY - 40 : barY - 25) + bounce;
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, myY + 10);
        ctx.lineTo(-9, myY - 4);
        ctx.lineTo(9, myY - 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(0, myY + 5);
        ctx.lineTo(-4.5, myY - 2);
        ctx.lineTo(4.5, myY - 2);
        ctx.closePath();
        ctx.fill();
      }

      if ((a.powerStars || 0) > 0) {
        const pillW = 46;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        this.roundRect(ctx, -pillW / 2, barY - 36, pillW, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 12px sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(`⭐ ${a.powerStars}`, 0, barY - 23);
      } else if (a.gems > 0) {
        ctx.font = '900 13px sans-serif';
        ctx.strokeText(`⭐ ${a.gems}`, 0, barY - 22);
        ctx.fillStyle = '#f0abfc';
        ctx.fillText(`⭐ ${a.gems}`, 0, barY - 22);
      }

      // HP 트랙 + 데미지 잔상 바 + 현재 HP
      ctx.fillStyle = '#0f172a';
      this.roundRect(ctx, -barW / 2 - 1, barY, barW + 2, barH, 3.5);
      ctx.fill();
      const lagRatio = Math.max(0, Math.min(1, (a.displayHp ?? a.hp) / a.maxHp));
      const hpRatio = Math.max(0, a.hp / a.maxHp);
      if (lagRatio > hpRatio) {
        ctx.fillStyle = '#fef08a';
        this.roundRect(ctx, -barW / 2, barY + 1, barW * lagRatio, barH - 2, 2.5);
        ctx.fill();
      }
      ctx.fillStyle = isEnemy ? '#ff5a5f' : (a.isPlayer ? '#22c55e' : '#38bdf8');
      if (hpRatio > 0) {
        this.roundRect(ctx, -barW / 2, barY + 1, barW * hpRatio, barH - 2, 2.5);
        ctx.fill();
      }

      // 플레이어 3칸 다이제틱 탄약 바
      if (a.isPlayer) {
        const slotW = (barW - 4) / 3;
        const ammoY = barY + barH + 2;
        for (let i = 0; i < 3; i++) {
          const fill = Math.max(0, Math.min(1, a.ammo - i));
          const sx = -barW / 2 + i * (slotW + 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(sx, ammoY, slotW, 5.5);
          ctx.fillStyle = fill >= 1 ? '#fb923c' : '#fde68a';
          ctx.fillRect(sx, ammoY, slotW * fill, 5.5);
        }
      }
    }
    ctx.restore();
  }

  // 5종 커스텀 보스 4포즈(2×2) 시트·동작 동기화 + 코랄 레드 고대비 링 + 절차적 모션 4종!
  drawBoss(ctx, b, engine) {
    const spec = b.spec;
    const Sprites = window.Starlight.Sprites;
    const FX = window.Starlight.FX;
    const sheet = Sprites && Sprites.getBossSheet ? Sprites.getBossSheet(spec.id) : null;
    const sheetFlash = Sprites && Sprites.getBossSheetFlash ? Sprites.getBossSheetFlash(spec.id) : null;
    const sprite = Sprites ? Sprites.getBoss(spec.id) : null;
    const flashMask = Sprites ? Sprites.getBossFlash(spec.id) : null;
    const pose = FX.computeProceduralPose(b, engine.time, { isBoss: true, phaseSeed: 0.7 });
    const animState = FX && FX.resolveBossAnimState ? FX.resolveBossAnimState(b) : 0;
    const act = FX && FX.computeActionPoseOverlay ? FX.computeActionPoseOverlay(animState, true, !!sheet, engine.time) : { scaleXMult: 1, scaleYMult: 1, offsetX: 0, offsetY: 0, tiltAdd: 0 };

    const isDefeating = engine.bossDefeatTimer > 0 && !engine.bossDefeatClimaxDone;
    const defProg = isDefeating ? Math.min(1, Math.max(0, (engine.bossDefeatDuration - engine.bossDefeatTimer) / Math.max(0.2, engine.bossDefeatBuildSec || 1.45))) : 0;
    const jx = (isDefeating ? (Math.random() - 0.5) * (10 + defProg * 24) : 0) + (b.flinchX || 0);
    const jy = (isDefeating ? (Math.random() - 0.5) * (10 + defProg * 24) : 0) + (b.flinchY || 0);

    ctx.save();
    ctx.translate(b.x + jx, b.y + jy);

    // 1. 거대 반투명 타원형 접지 그림자
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, b.radius + 10, b.radius + 18, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 보스 고대비 코랄 레드(#ff5a5f) 구분 링 (모든 페이즈 상시 표시!)
    if (!isDefeating) {
      ctx.fillStyle = 'rgba(255, 90, 95, 0.14)';
      ctx.beginPath();
      ctx.ellipse(0, b.radius + 6, b.radius + 16, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.76)';
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.strokeStyle = '#ff5a5f';
      ctx.lineWidth = 4.5;
      ctx.stroke();
    }

    // 3~5단계 보스 2페이즈(HP 50% 이하) 발밑 반투명 오라 원 (무블러 경량 렌더!)
    if (b.phase >= 2 && spec.phase2Aura && !isDefeating && FX) {
      FX.drawBossPhase2Aura(ctx, b.radius, spec.phase2Aura, engine.time);
    }

    // 보스 공격 예고(WINDUP) 시 발밑 충전 글로우 링!
    if (animState === 2 && !isDefeating && FX && FX.drawBossWindupGlow) {
      FX.drawBossWindupGlow(ctx, b.radius, spec.strokeColor || '#facc15', engine.time);
    }

    // 3페이즈 격노 오라 링
    if (b.phase >= 3 && !isDefeating) {
      const rp = 0.5 + 0.5 * Math.sin(engine.time * 8);
      ctx.strokeStyle = `rgba(255, 90, 95, ${0.48 + rp * 0.42})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, b.radius + 6, b.radius + 24 + rp * 8, 31, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. 보스 본체 절차적 모션 4종 (대기 호흡 0.96~1.04 / 이동 좌우반전·바운스·±4° 기울기 / 공격 9px 런지 / 0.08초 피격 플래시·찌그러짐)
    const lungeX = isDefeating ? 0 : pose.lungeX;
    const lungeY = isDefeating ? 0 : pose.lungeY;
    const walkBob = (isDefeating || b.stunTimer > 0) ? 0 : pose.walkBob;
    ctx.translate(lungeX, lungeY - walkBob);

    if (sheet) {
      const size = b.radius * 3.55 * (isDefeating ? (1 + defProg * 0.22) : 1);
      ctx.save();
      ctx.translate(isDefeating ? 0 : act.offsetX, isDefeating ? 0 : act.offsetY);
      if (!isDefeating && b.stunTimer <= 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * (isDefeating ? 1 : act.scaleXMult), pose.scaleY * (isDefeating ? 1 : act.scaleYMult));
      Sprites.drawPoseCell(ctx, sheet, isDefeating ? 3 : animState, -size / 2, -size * 0.62, size, size);
      const blinkFlash = isDefeating && Math.floor(engine.time * 24) % 2 === 0;
      if ((b.hitFlash > 0 || blinkFlash) && sheetFlash) {
        ctx.globalAlpha = isDefeating ? (0.45 + defProg * 0.5) : 0.9;
        Sprites.drawPoseCell(ctx, sheetFlash, isDefeating ? 3 : animState, -size / 2, -size * 0.62, size, size);
      }
      ctx.restore();
    } else if (sprite) {
      const size = b.radius * 3.45 * (isDefeating ? (1 + defProg * 0.22) : 1);
      ctx.save();
      ctx.translate(isDefeating ? 0 : act.offsetX, isDefeating ? 0 : act.offsetY);
      if (!isDefeating && b.stunTimer <= 0) ctx.rotate(pose.walkTilt + act.tiltAdd);
      ctx.scale(pose.scaleX * (isDefeating ? 1 : act.scaleXMult), pose.scaleY * (isDefeating ? 1 : act.scaleYMult));
      ctx.drawImage(sprite, -size / 2, -size * 0.56, size, size);
      const blinkFlash = isDefeating && Math.floor(engine.time * 24) % 2 === 0;
      if ((b.hitFlash > 0 || blinkFlash) && flashMask) {
        ctx.globalAlpha = isDefeating ? (0.45 + defProg * 0.5) : 0.9;
        ctx.drawImage(flashMask, -size / 2, -size * 0.56, size, size);
      }
      ctx.restore();
    } else {
      ctx.save();
      if (!isDefeating && b.stunTimer <= 0) ctx.rotate(pose.walkTilt);
      ctx.scale(Math.abs(pose.scaleX), pose.scaleY);
      ctx.fillStyle = (b.hitFlash > 0 || isDefeating) ? '#ffffff' : spec.bodyColor;
      ctx.strokeStyle = spec.strokeColor;
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, b.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 🎬 1막 보스 격파 빛줄기(God-Rays) + 균열 스파크!
    if (isDefeating && window.Starlight.FX) {
      window.Starlight.FX.drawBossDefeatRays(ctx, 0, 0, b.radius, defProg, spec.strokeColor, engine.time);
    }

    // 🛡️ 대필살기 퀴즈 보호막 & 카운트다운 링
    if (b.quizShieldActive) {
      const pulse = 0.5 + 0.5 * Math.sin(engine.time * 7);
      const ultProg = 1 - Math.max(0, b.ultimateTimer / Math.max(1, b.ultimateMaxTimer));
      ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + pulse * 0.1})`;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, b.radius + 32 + pulse * 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, b.radius + 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ultProg); ctx.stroke();

      // 중앙 시야 확보: 긴 텍스트 박스 대신 보스 머리 위 초간결 카운트다운만 표시 (경고 문구는 상단 배너!)
      const secLeft = Math.max(1, Math.ceil(b.ultimateTimer));
      ctx.font = '900 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#020617';
      const label = `🚨 ${secLeft}초`;
      ctx.strokeText(label, 0, -b.radius - 46);
      ctx.fillStyle = secLeft <= 4 ? '#fb7185' : '#fde047';
      ctx.fillText(label, 0, -b.radius - 46);
    }

    // 💫 기절 별 회전 (초간결 타이머만 표시해 중앙 시야 방해 제거)
    if (b.stunTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const a = engine.time * 4.5 + (Math.PI * 2 * i) / 3;
        ctx.fillStyle = '#fde047';
        this.drawStarShape(ctx, Math.cos(a) * 48, -b.radius - 24 + Math.sin(a) * 12, 5, 10, 4.5);
        ctx.fill();
      }
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#020617';
      ctx.strokeText(`💫 기절 ${b.stunTimer.toFixed(1)}s`, 0, -b.radius - 44);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`💫 기절 ${b.stunTimer.toFixed(1)}s`, 0, -b.radius - 44);
    }

    ctx.restore();
  }

  drawMinion(ctx, m) {
    const sq = Math.max(0, Math.min(1, m.hitSquash || 0));
    ctx.save();
    ctx.translate(m.x + (m.flinchX || 0), m.y + (m.flinchY || 0));
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, m.radius, m.radius + 3, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 90, 95, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, m.radius - 1, m.radius + 4, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.scale(1 + sq * 0.15, 1 - sq * 0.15);
    ctx.fillStyle = m.hitFlash > 0 ? '#ffffff' : (m.color || '#6d28d9');
    ctx.strokeStyle = m.stroke || '#e9d5ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
    ctx.arc(-10, 4, 10, 0, Math.PI * 2);
    ctx.arc(10, 4, 10, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(-5, -2, 3, 0, Math.PI * 2); ctx.arc(5, -2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const ratio = Math.max(0, m.hp / m.maxHp);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-16, -m.radius - 11, 32, 5);
    ctx.fillStyle = '#f43f5e'; ctx.fillRect(-15, -m.radius - 10, 30 * ratio, 3);
    ctx.restore();
  }

  drawProjectiles(ctx, engine) {
    const FX = window.Starlight.FX;
    const isBR = engine.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE;
    for (const p of engine.projectiles) {
      const isAllyOther = !isBR && p.team === 'blue' && p.owner && !p.owner.isPlayer;
      const isEnemy = isBR ? !(p.owner && p.owner.isPlayer) : (p.team === 'red');
      FX.drawStyledProjectile(ctx, {
        x: p.x, y: p.y, angle: p.angle, radius: p.radius,
        color: p.color, glow: p.glow, shape: p.shape,
        isEnemy,
        alpha: isAllyOther ? 0.35 : 1,
        simplified: isAllyOther,
        prog: Math.min(1, p.distTraveled / Math.max(1, p.range)),
        trail: isAllyOther ? null : p.trail
      }, engine.time);
    }
  }

  // 투척 스킬 필업 착탄 예고 링 + 이징 포물선 비행 (동료 AI 투척체는 투명도 낮춤)
  drawLobbed(ctx, engine) {
    const FX = window.Starlight.FX;
    for (const lb of engine.lobbed) {
      const isAllyOther = lb.owner && !lb.owner.isPlayer && lb.owner.team === 'blue';
      FX.drawStyledLobbed(ctx, {
        sx: lb.startX, sy: lb.startY, tx: lb.targetX, ty: lb.targetY,
        p: Math.min(1, lb.elapsed / lb.duration),
        ah: lb.arcHeight, r: lb.radius, c: lb.color, k: lb.kind,
        alphaMult: isAllyOther ? 0.42 : 1
      }, engine.time);
    }
  }

  // 전장 보급품 (보스전: ❤️ 회복 열매 / ⚡ 궁극기 별, 배틀로얄: ⭐ 파워 스타!)
  drawPickups(ctx, engine) {
    const PFX = window.Starlight.FX;
    const { FEVER } = window.Starlight.CONFIG.COMBAT;
    if (engine.fever && engine.fever.wait !== null && engine.fever.wait <= FEVER.warn) {
      const { spot } = engine.fever;
      PFX.drawFeverLanding(ctx, spot.x, spot.y, engine.fever.wait, engine.time);
    }
    for (const pk of engine.pickups || []) {
      if (pk.kind === 'fever_star') { PFX.drawFeverItem(ctx, pk.x, pk.y, engine.time); continue; }
      if (pk.kind === 'star_blitz') {
        ctx.save();
        if (pk.life < 4 && Math.sin(engine.time * 12) > 0) ctx.globalAlpha = 0.5;
        PFX.drawBlitzItem(ctx, pk.x, pk.y, engine.time);
        ctx.restore();
        continue;
      }
      const bob = Math.sin(pk.bob) * 5;
      const isPowerStar = pk.kind === 'power_star';
      const isHeal = pk.kind === 'heal_berry';
      const col = isPowerStar ? '#facc15' : (isHeal ? '#4ade80' : '#facc15');
      const pulse = 0.5 + 0.5 * Math.sin(engine.time * 5.8);
      const blink = pk.life < 4 && Math.floor(engine.time * 10) % 2 === 0;
      ctx.save();
      ctx.globalAlpha = blink ? 0.45 : 1;
      ctx.translate(pk.x, pk.y);

      if (isPowerStar) {
        // 배틀로얄 파워 스타 (황금 후광 + 회전 다이아 + 반짝 별!)
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.beginPath(); ctx.arc(0, 2, 22 + pulse * 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 2, 19 + pulse * 3, 0, Math.PI * 2); ctx.stroke();

        ctx.save();
        ctx.translate(0, -4 + bob);
        ctx.rotate(Math.sin(engine.time * 3.2) * 0.2);
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        this.roundRect(ctx, -14, -14, 28, 28, 8);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fde047';
        this.drawStarShape(ctx, 0, 0, 5, 11, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        this.drawStarShape(ctx, 0, 0, 5, 5, 2.5);
        ctx.fill();
        ctx.restore();

        ctx.font = '900 10.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a';
        ctx.strokeText('파워 +1', 0, 24);
        ctx.fillStyle = '#fef08a';
        ctx.fillText('파워 +1', 0, 24);
        ctx.restore();
        continue;
      }

      const itemStyles = {
        heal_berry:    { col: '#4ade80', bg: 'rgba(34, 197, 94, 0.24)',  icon: '❤️', lbl: '회복 열매', txt: '#bbf7d0' },
        super_star:    { col: '#facc15', bg: 'rgba(250, 204, 21, 0.25)', icon: '⚡', lbl: '궁극기 별', txt: '#fef08a' },
        speed_boots:   { col: '#38bdf8', bg: 'rgba(56, 189, 248, 0.26)', icon: '⚡', lbl: '질주 부츠', txt: '#bae6fd' },
        golden_shield: { col: '#facc15', bg: 'rgba(250, 204, 21, 0.26)', icon: '🛡️', lbl: '황금 방패', txt: '#fef08a' },
        power_fury:    { col: '#fb7185', bg: 'rgba(244, 63, 94, 0.26)',  icon: '🔥', lbl: '광폭 물약', txt: '#fecdd3' }
      };
      const st = itemStyles[pk.kind] || itemStyles.super_star;

      ctx.fillStyle = st.bg;
      ctx.beginPath(); ctx.arc(0, 4, 24 + pulse * 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = st.col; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 4, 22 + pulse * 4, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = st.col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -4 + bob, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(st.icon, 0, -3 + bob);

      ctx.font = '900 11px sans-serif';
      ctx.lineWidth = 3; ctx.strokeStyle = '#0f172a';
      ctx.strokeText(st.lbl, 0, 26);
      ctx.fillStyle = st.txt;
      ctx.fillText(st.lbl, 0, 26);
      ctx.restore();
    }
  }

  drawDebris(ctx, engine) {
    for (const d of engine.debris || []) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.life / 0.35);
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(d.x, d.y + 4, d.w * 0.5, d.h * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      // 회전하는 파편·크리스탈·별빛 축포·리본
      ctx.translate(d.x, d.y - d.z);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      if (d.shape === 'star') {
        this.drawStarShape(ctx, 0, 0, 5, 9, 4);
        ctx.fill();
      } else if (d.shape === 'crystal') {
        ctx.beginPath();
        ctx.moveTo(d.w * 0.75, 0); ctx.lineTo(0, -d.h * 0.65); ctx.lineTo(-d.w * 0.75, 0); ctx.lineTo(0, d.h * 0.65);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
      } else if (d.shape === 'confetti') {
        ctx.scale(1, Math.cos(d.rot * 2) * 0.8 + 0.25);
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      } else {
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
        ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
      }
      ctx.restore();
    }
  }

  // 스플래시 쓰나미 점프 착지 예정 지점 표시
  drawLeapLandingTargets(ctx, engine) {
    for (const a of engine.actors) {
      if (!a.leap) continue;
      const lp = a.leap;
      const t = Math.min(1, lp.elapsed / lp.duration);
      ctx.save();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.2)';
      ctx.beginPath(); ctx.arc(lp.targetX, lp.targetY, lp.radius * t, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 3.5; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(lp.targetX, lp.targetY, lp.radius, engine.time * 4, engine.time * 4 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // 대시 궁극기 잔상 실루엣(Afterimages)
  drawAfterimages(ctx, engine) {
    const Sprites = window.Starlight.Sprites;
    for (const ai of engine.afterimages || []) {
      const a = Math.max(0, ai.life / ai.maxLife) * 0.55;
      const sp = Sprites ? Sprites.getChar(ai.charId) : null;
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.globalAlpha = a;
      if (ai.facingLeft) ctx.scale(-1, 1);
      if (sp) ctx.drawImage(sp, -34, -40, 68, 68);
      else { ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  }

  // 궁극기 대형 시그니처 이펙트 & 보스 K.O. 초신성
  drawSuperEffects(ctx, engine) {
    const FX = window.Starlight.FX;
    if (!FX) return;
    for (const fx of engine.superFx || []) {
      FX.drawSuperEffect(ctx, fx, engine.time);
    }
  }

  drawParticles(ctx, engine) {
    for (const p of engine.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.kind === 'plus') {
        // 회복 펄스 초록 '+' 기호!
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 2.5;
        ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText('+', p.x, p.y);
        ctx.fillText('+', p.x, p.y);
      } else if (p.kind === 'spark') {
        // 벽 도탄 스파크 선분
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      } else if (p.kind === 'leaf') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 8);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 'dust' ? p.radius * (1.25 - a * 0.3) : p.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  // 총알 명중·폭발 쇼크웨이브 링!
  drawShockwaves(ctx, engine) {
    for (const sw of engine.shockwaves || []) {
      const prog = 1 - Math.max(0, sw.life / sw.maxLife);
      const ease = 1 - Math.pow(1 - prog, 3);
      const r = 6 + (sw.maxR - 6) * ease;
      const alpha = Math.max(0, 1 - prog) * (sw.alphaMult ?? 1);

      ctx.save();
      // 안쪽 반투명 번쩍임 (초반 35%만)
      if (prog < 0.35) {
        ctx.globalAlpha = (1 - prog / 0.35) * 0.42 * (sw.alphaMult ?? 1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(sw.x, sw.y, r * 0.65, 0, Math.PI * 2); ctx.fill();
      }
      // 퍼지는 쇼크웨이브 컬러 링
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1.2, sw.lineWidth * (1 - prog * 0.72));
      ctx.beginPath(); ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2); ctx.stroke();

      // 선명한 흰색 코어 링
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, sw.lineWidth * 0.38 * (1 - prog * 0.7));
      ctx.beginPath(); ctx.arc(sw.x, sw.y, r * 0.88, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  // 발사 순간 방향성 총구 섬광(Muzzle Flash)
  drawMuzzleFlashes(ctx, engine) {
    for (const mf of engine.muzzleFlashes || []) {
      const t = Math.max(0, mf.life / mf.maxLife);
      const s = mf.size * (0.65 + 0.55 * t);
      ctx.save();
      ctx.translate(mf.x, mf.y);
      ctx.rotate(mf.angle);
      ctx.globalAlpha = t * 0.92 * (mf.alphaMult ?? 1);
      ctx.fillStyle = mf.color;
      ctx.beginPath();
      ctx.moveTo(s * 1.35, 0);
      ctx.lineTo(0, -s * 0.52);
      ctx.lineTo(-s * 0.3, 0);
      ctx.lineTo(0, s * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * 0.25, 0, s * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // vfx_sheet.png 좌상(0,0) 타격 스파크 (0.2초간 랜덤 각도 확대·페이드아웃!)
  drawImpactSparks(ctx, engine) {
    const FX = window.Starlight.FX;
    for (const sp of engine.impactSparks || []) {
      FX.drawVfxHitSpark(ctx, sp);
    }
  }

  // vfx_sheet.png 우상(1,0) 번개 이펙트 (번개 공격·패턴 적중 시!)
  drawLightningFx(ctx, engine) {
    const FX = window.Starlight.FX;
    for (const lt of engine.lightningFx || []) {
      FX.drawVfxLightning(ctx, lt);
    }
  }

  drawHitMarkers(ctx, engine) {
    for (const hm of engine.hitMarkers || []) {
      const a = Math.max(0, hm.life / hm.maxLife);
      const s = 10 + (1 - a) * 6;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(hm.x, hm.y);
      ctx.strokeStyle = hm.isBushHit ? '#fde047' : '#ffffff';
      ctx.lineWidth = hm.isBushHit ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(-s, -s); ctx.lineTo(-4, -4);
      ctx.moveTo(s, -s); ctx.lineTo(4, -4);
      ctx.moveTo(-s, s); ctx.lineTo(-4, 4);
      ctx.moveTo(s, s); ctx.lineTo(4, 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 안전구역 / 몰려오는 입체 독구름 장벽 (점선 제거 -> 보라·라임 3중 독구름!)
  drawStormBoundary(ctx, engine) {
    if (!engine.stormInset || engine.stormInset < 6) return;
    const { TILE_SIZE } = window.Starlight.CONFIG;
    const worldW = engine.map ? engine.map.cols * TILE_SIZE : window.Starlight.CONFIG.WORLD_WIDTH;
    const worldH = engine.map ? engine.map.rows * TILE_SIZE : window.Starlight.CONFIG.WORLD_HEIGHT;
    if (window.Starlight.FX && window.Starlight.FX.drawPoisonCloudBoundary) {
      window.Starlight.FX.drawPoisonCloudBoundary(ctx, worldW, worldH, engine.stormInset, engine.time, TILE_SIZE);
    }
  }

  drawStormVignette(ctx, engine) {
    const v = engine.stormVignette * (0.65 + 0.35 * Math.sin(engine.time * 7));
    const grad = ctx.createRadialGradient(
      this.width / 2, this.height / 2, Math.min(this.width, this.height) * 0.32,
      this.width / 2, this.height / 2, Math.max(this.width, this.height) * 0.72
    );
    grad.addColorStop(0, 'rgba(126, 34, 206, 0)');
    grad.addColorStop(1, `rgba(147, 51, 234, ${Math.min(0.55, v * 0.55)})`);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  // 피격 붉은 섬광 + 저체력(28% 이하) 심장박동 위험 테두리 경고!
  drawDamageVignette(ctx, engine) {
    const p = engine.player;
    const hitA = engine.playerHitVignette || 0;
    const lowHp = p && !p.dead && !p.trapped && (p.hp / Math.max(1, p.maxHp)) <= 0.28;
    const lowA = lowHp ? (0.3 + 0.25 * Math.sin(engine.time * 8.5)) : 0;
    const strength = Math.max(hitA * 0.65, lowA);
    if (strength <= 0.02) return;

    const grad = ctx.createRadialGradient(
      this.width / 2, this.height / 2, Math.min(this.width, this.height) * 0.34,
      this.width / 2, this.height / 2, Math.max(this.width, this.height) * 0.72
    );
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(1, `rgba(220, 38, 38, ${Math.min(0.62, strength)})`);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  // 오프스크린 화면 가장자리 화살표 인디케이터 (보스 / 갇힌 아군 / 보석 샘)
  drawOffscreenIndicators(ctx, engine, cam) {
    const targets = [];
    if (engine.boss && !engine.boss.dead) {
      targets.push({ x: engine.boss.x, y: engine.boss.y, color: '#c084fc', icon: engine.boss.spec.emoji, label: '보스' });
    }
    for (const a of engine.actors) {
      if (a.team === 'blue' && a.trapped && !a.isPlayer) {
        targets.push({ x: a.x, y: a.y, color: '#38bdf8', icon: '🆘', label: '구출!' });
      }
    }
    const fever = engine.fever;
    if (fever && ((fever.wait !== null && fever.wait <= window.Starlight.CONFIG.COMBAT.FEVER.warn) || engine.pickups.some((pk) => pk.kind === 'fever_star'))) {
      const { spot } = fever;
      targets.push({ x: spot.x, y: spot.y, color: '#fde047', icon: '🌟', label: '피버 별' });
    } else if (engine.mode === window.Starlight.CONFIG.MODES.STAR_GRAB && engine.map) {
      targets.push({ x: engine.map.minePos.x, y: engine.map.minePos.y, color: '#f0abfc', icon: '⭐', label: '보석샘' });
    }
    if (engine.mode === window.Starlight.CONFIG.MODES.BATTLE_ROYALE && engine.player && !engine.player.dead) {
      const { TILE_SIZE } = window.Starlight.CONFIG;
      const worldW = engine.getWorldWidth();
      const worldH = engine.getWorldHeight();
      const me = engine.player;
      if (engine.stormInset > 14) {
        const edge = TILE_SIZE + engine.stormInset + 110;
        const nearGas = me.x < edge || me.x > worldW - edge || me.y < edge || me.y > worldH - edge;
        if (nearGas) {
          targets.push({ x: worldW / 2, y: worldH / 2, color: '#a3e635', icon: '🛡️', label: '안전지대' });
        }
      }
      let bestPk = null;
      let bestD = 560;
      for (const pk of engine.pickups || []) {
        if (pk.kind === 'fever_star') continue;
        const d = Math.hypot(pk.x - me.x, pk.y - me.y);
        if (d < bestD) { bestD = d; bestPk = pk; }
      }
      if (bestPk) {
        const pkMeta = {
          power_star: { c: '#facc15', i: '⭐' },
          speed_boots: { c: '#38bdf8', i: '⚡' },
          golden_shield: { c: '#fde047', i: '🛡️' },
          power_fury: { c: '#fb7185', i: '🔥' },
          star_blitz: { c: '#fde047', i: '💫' },
          heal_berry: { c: '#4ade80', i: '❤️' }
        }[bestPk.kind] || { c: '#facc15', i: '⭐' };
        targets.push({ x: bestPk.x, y: bestPk.y, color: pkMeta.c, icon: pkMeta.i, label: '보급' });
      }
    }

    const pad = 42;
    for (const t of targets) {
      const sx = (t.x - cam.centerX) * cam.zoom + this.width / 2;
      const sy = (t.y - cam.centerY) * cam.zoom + this.height / 2;
      if (sx >= 24 && sx <= this.width - 24 && sy >= 24 && sy <= this.height - 24) continue;

      const cx = this.width / 2;
      const cy = this.height / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const maxX = this.width / 2 - pad;
      const maxY = this.height / 2 - pad;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const scale = Math.min(
        Math.abs(cos) > 0.001 ? maxX / Math.abs(cos) : 9999,
        Math.abs(sin) > 0.001 ? maxY / Math.abs(sin) : 9999
      );
      const px = cx + cos * scale;
      const py = cy + sin * scale;

      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // 방향 삼각형 촉
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = t.color;
      ctx.beginPath(); ctx.moveTo(29, 0); ctx.lineTo(19, -8); ctx.lineTo(19, 8); ctx.closePath(); ctx.fill();
      ctx.restore();

      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.icon, 0, 1);
      ctx.restore();
    }
  }

  drawFloaters(ctx, engine) {
    for (const f of engine.floaters) {
      const prog = 1 - Math.max(0, f.life / f.maxLife);
      const pop = prog < 0.16 ? (1.48 - (prog / 0.16) * 0.48) : 1.0;
      const alpha = (prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1) * (f.alphaMult ?? 1);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${f.size}px 'Pretendard', 'Noto Sans KR', sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = f.isCrit ? 5 : 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  drawMinimap(ctx, engine) {
    if (this.width < 580) return;
    const { TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT, MODES } = window.Starlight.CONFIG;
    const worldW = engine.map ? engine.map.cols * TILE_SIZE : WORLD_WIDTH;
    const worldH = engine.map ? engine.map.rows * TILE_SIZE : WORLD_HEIGHT;
    const mw = 148;
    const mh = Math.round((worldH / worldW) * mw);
    const mx = this.width - mw - 16;
    const my = 76;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, mx, my, mw, mh, 10);
    ctx.fill(); ctx.stroke();

    const sx = mw / worldW;
    const sy = mh / worldH;

    // 독구름 수축 안전지대 미니맵 표시
    if (engine.stormInset > 8) {
      const ins = TILE_SIZE + engine.stormInset;
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mx + ins * sx, my + ins * sy, Math.max(6, (worldW - ins * 2) * sx), Math.max(6, (worldH - ins * 2) * sy));
    }

    const viewerTeam = engine.player ? engine.player.team : 'blue';
    const isBR = engine.mode === MODES.BATTLE_ROYALE;
    // 배틀로얄 파워 상자 위치(은은한 호박색 점)
    if (isBR && engine.crateHpMap && engine.crateHpMap.size > 0) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.72)';
      for (const key of engine.crateHpMap.keys()) {
        const [cs, rs] = key.split(',');
        const cx = (Number(cs) + 0.5) * TILE_SIZE;
        const cy = (Number(rs) + 0.5) * TILE_SIZE;
        ctx.fillRect(mx + cx * sx - 1.2, my + cy * sy - 1.2, 2.4, 2.4);
      }
    }
    ctx.fillStyle = '#e879f9';
    for (const g of engine.gems) {
      ctx.beginPath(); ctx.arc(mx + g.x * sx, my + g.y * sy, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    // 배틀로얄 파워 스타 & 단발/지속 보급 아이템 위치 표시
    const pkColMap = { power_star: '#facc15', speed_boots: '#38bdf8', golden_shield: '#fde047', power_fury: '#fb7185', heal_berry: '#4ade80', super_star: '#facc15' };
    if (engine.fever && engine.fever.wait !== null && engine.fever.wait <= window.Starlight.CONFIG.COMBAT.FEVER.warn) {
      window.Starlight.FX.drawMinimapLanding(ctx, mx + engine.fever.spot.x * sx, my + engine.fever.spot.y * sy, engine.time);
    }
    for (const pk of engine.pickups || []) {
      if (pk.kind === 'fever_star' || pk.kind === 'star_blitz') {
        this.drawStarShape(ctx, mx + pk.x * sx, my + pk.y * sy, 5, pk.kind === 'fever_star' ? 9 : 6, pk.kind === 'fever_star' ? 4.5 : 3);
        ctx.fillStyle = '#fef08a'; ctx.fill(); ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 1.5; ctx.stroke();
        continue;
      }
      ctx.fillStyle = pkColMap[pk.kind] || '#facc15';
      ctx.beginPath(); ctx.arc(mx + pk.x * sx, my + pk.y * sy, pk.kind === 'power_star' ? 2.4 : 2.8, 0, Math.PI * 2); ctx.fill();
    }
    if (engine.boss && !engine.boss.dead) {
      ctx.fillStyle = engine.boss.quizShieldActive ? '#facc15' : '#a855f7';
      ctx.beginPath(); ctx.arc(mx + engine.boss.x * sx, my + engine.boss.y * sy, 6, 0, Math.PI * 2); ctx.fill();
    }
    for (const a of engine.actors) {
      if (a.dead || !engine.isVisibleToTeam(a, viewerTeam)) continue;
      ctx.fillStyle = a.trapped ? '#fb7185' : (a.isPlayer ? '#fef08a' : (isBR ? '#ff5a5f' : (a.team === 'blue' ? '#38bdf8' : '#f43f5e')));
      ctx.beginPath(); ctx.arc(mx + a.x * sx, my + a.y * sy, a.isPlayer ? 4.5 : 3.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawRespawnNotice(ctx, engine) {
    const p = engine.player;
    if (!p || !p.dead || p.eliminated) return;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    this.roundRect(ctx, this.width / 2 - 165, this.height / 2 - 42, 330, 84, 18);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`💫 잠시 휴식 중... ${Math.ceil(p.respawnTimer)}초 후 복귀!`, this.width / 2, this.height / 2 + 6);
    ctx.restore();
  }

  drawStarShape(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
};
