// 별빛 아레나 — 16인+ 실시간 학급 협동 보스 레이드 HTTP + WebSocket 서버 (Render 클라우드 & 교실 LAN 완벽 지원)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { MiniWSServer } = require('./server/ws');
const { ServerQuizStore } = require('./server/quiz_data');
const { ClassroomRaidSim } = require('./server/raid_sim');

const PORT = Number(process.env.PORT) || 3000;
const TEACHER_PIN = String(process.env.TEACHER_PIN || '1111').trim();
const ROOT_DIR = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.bin': 'application/octet-stream'
};

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

// 예상하지 못한 오류가 나도 반 전체의 게임이 꺼지지 않게 한다. 오류는 창에 남기고 계속한다
let errorCount = 0;
function logError(where, err) {
  errorCount += 1;
  if (errorCount <= 30) console.error(`⚠️ ${where}에서 오류가 났지만 계속합니다:`, err && err.stack ? err.stack : err);
}
function guard(where, fn) {
  try {
    fn();
    return true;
  } catch (err) {
    logError(where, err);
    return false;
  }
}
process.on('uncaughtException', (err) => logError('서버', err));
process.on('unhandledRejection', (err) => logError('서버', err));

const quizStore = new ServerQuizStore();
const clientById = new Map();
let wss = null;
let sim = null;

const httpServer = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  // Render 헬스체크 엔드포인트
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      ok: true,
      state: sim ? sim.state : 'booting',
      players: sim ? sim.players.size : 0
    }));
    return;
  }

  // 학생용 짧은 접속 주소 정보 (QR 코드가 더 크고 빠르게 인식되도록 루트 '/' 주소 사용!)
  if (urlPath === '/api/server-info') {
    const ips = getLanAddresses();
    const hostHeader = req.headers.host || `localhost:${PORT}`;
    const isLocalHost = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
    const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
    const joinUrl = isLocalHost && ips.length > 0
      ? `http://${ips[0]}:${PORT}`
      : `${proto}://${hostHeader}`;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ port: PORT, lanIps: ips, joinUrl }));
    return;
  }

  // 루트 '/' 접속 시 바로 학생 화면(play.html) 제공 — 초등학생이 짧은 주소만 쳐도 바로 입장!
  let relPath = urlPath === '/' ? '/play.html' : urlPath;
  if (relPath === '/teacher') relPath = '/teacher.html';
  relPath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(ROOT_DIR, relPath);

  if (!fullPath.startsWith(ROOT_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const mimeType = MIME[ext] || 'application/octet-stream';
  const stat = fs.statSync(fullPath);
  const isMedia = ext === '.mp3' || ext === '.ogg' || ext === '.wav';
  const isAsset = relPath.replace(/\\/g, '/').startsWith('/assets/');
  const cacheHeader = isAsset ? 'public, max-age=86400' : 'no-cache';

  // 오디오(MP3/OGG) 매끄러운 스트리밍 & 무끊김 루프를 위한 HTTP 206 Range 요청 지원
  if (isMedia && req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (match) {
      const total = stat.size;
      const start = match[1] ? parseInt(match[1], 10) : Math.max(0, total - (parseInt(match[2], 10) || 0));
      const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
      if (start <= end && start < total) {
        res.writeHead(206, {
          'Content-Type': mimeType,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': (end - start) + 1,
          'Cache-Control': cacheHeader
        });
        fs.createReadStream(fullPath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': mimeType,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheHeader
  });
  fs.createReadStream(fullPath).pipe(res);
});

wss = new MiniWSServer(httpServer);

sim = new ClassroomRaidSim(quizStore, {
  broadcast(msg) {
    wss.broadcast(msg);
  },
  sendToPlayer(id, msg) {
    const c = clientById.get(id);
    if (c && !c.closed) c.send(msg);
  }
});

function broadcastQuizBankToTeachers() {
  wss.broadcast(
    { type: 'quiz_bank', quizzes: quizStore.getAll(), subjects: quizStore.getSubjects() },
    (c) => c.role === 'teacher'
  );
  sim.broadcastLobby();
}

wss.on('connection', (client) => {
  client.role = 'unknown';
  clientById.set(client.id, client);

  client.send({
    type: 'welcome',
    clientId: client.id,
    map: sim.getStaticMapInfo(),
    lobby: sim.getLobbyPayload()
  });

  client.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || !msg.type) return;
    guard(`신호(${String(msg.type).slice(0, 30)})`, () => onMessage(client, msg));
  });

  client.on('close', () => {
    clientById.delete(client.id);
    if (client.role === 'student') guard('학생 나가기', () => sim.removePlayer(client.id));
  });
});

// 같은 학생의 예전 연결이 아직 남아 있으면 정리한다 (와이파이가 끊긴 줄 서버가 아직 모를 때)
function dropOldConnection(client, key) {
  if (!key) return;
  for (const old of clientById.values()) {
    if (old === client || old.role !== 'student' || old.key !== key) continue;
    old.send({ type: 'replaced' });
    old.close();
  }
}

function onMessage(client, msg) {

    // 교사 화면 PIN 인증 (장난꾸러기 학생의 교사 화면 접근 차단!)
    if (msg.type === 'join_teacher') {
      const provided = String(msg.pin || '').trim();
      if (provided !== TEACHER_PIN) {
        client.send({ type: 'teacher_auth_fail', message: '교사 PIN 번호가 일치하지 않습니다. 다시 확인해 주세요!' });
        return;
      }
      client.role = 'teacher';
      client.send({ type: 'teacher_auth_ok' });
      client.send({ type: 'quiz_bank', quizzes: quizStore.getAll(), subjects: quizStore.getSubjects() });
      client.send(sim.getLobbyPayload());
      if (sim.state === 'boss_intro' && sim.bossIntroInfo) {
        client.send({ ...sim.bossIntroInfo, duration: sim.bossIntroManual ? 0 : Math.max(0.5, Number(sim.bossIntroTimer.toFixed(1))) });
      }
      return;
    }

    if (msg.type === 'join_student') {
      client.role = 'student';
      if (sim.players.has(client.id)) {
        sim.updatePlayerSelection(client.id, msg.name, msg.charId, msg.pick);
      } else {
        const key = String(msg.key || '').slice(0, 40);
        client.key = key;
        dropOldConnection(client, key);
        if (!sim.resumePlayer(client.id, key, msg.name)) sim.addPlayer(client.id, msg.name, msg.charId, false, msg.pick, key);
      }
      const me = sim.players.get(client.id);
      client.send({ type: 'joined_ok', playerId: client.id, state: sim.state, charId: me.char.id });
      sim._sendCards(sim.players.get(client.id));
      if (sim.state === 'boss_intro' && sim.bossIntroInfo) {
        client.send({ ...sim.bossIntroInfo, duration: sim.bossIntroManual ? 0 : Math.max(0.5, Number(sim.bossIntroTimer.toFixed(1))) });
      }
      sim.sendScene(client.id);
      return;
    }

    if (msg.type === 'input' && client.role === 'student') {
      sim.setPlayerInput(client.id, msg);
      return;
    }

    if (msg.type === 'open_personal_quiz' && client.role === 'student') {
      sim.openPersonalQuiz(client.id);
      return;
    }

    if (msg.type === 'answer_personal_quiz' && client.role === 'student') {
      sim.answerPersonalQuiz(client.id, msg.quizId, Number(msg.choiceIdx));
      return;
    }

    if (msg.type === 'answer_global_quiz' && client.role === 'student') {
      sim.answerGlobalQuiz(client.id, Number(msg.choiceIdx));
      return;
    }

    if (msg.type === 'vote_upgrade' && client.role === 'student') {
      sim.castUpgradeVote(client.id, msg.upgradeId);
      return;
    }

    if (msg.type === 'pick_team' && client.role === 'student') {
      sim.pickSeat(client.id, msg.team);
      return;
    }

    if (msg.type === 'guess_winner' && client.role === 'student') {
      sim.guessWinner(client.id, String(msg.id));
      return;
    }

    if (msg.type === 'pick_card' && client.role === 'student') {
      sim.pickCard(client.id, String(msg.id), Number(msg.no));
      return;
    }

    if (msg.type === 'redraw_cards' && client.role === 'student') {
      sim.redrawCards(client.id, Number(msg.no));
      return;
    }

    // 교사 전용 제어 명령 (PIN 인증된 teacher만 허용)
    if (msg.type === 'host_cmd' && client.role === 'teacher') {
      const cmd = msg.cmd;
      if (cmd === 'start_match') sim.startMatch();
      else if (cmd === 'retry_stage') sim.retryStage();
      else if (cmd === 'skip_boss_intro') sim.skipBossIntro();
      else if (cmd === 'toggle_pause') sim.togglePause();
      else if (cmd === 'finish_match') sim.finishMatchNow();
      else if (cmd === 'return_lobby') sim.returnToLobby();
      else if (cmd === 'add_bots') sim.addTestBots(Number(msg.count) || 5);
      else if (cmd === 'clear_bots') sim.clearTestBots();
      else if (cmd === 'kick_player' && msg.targetId) {
        const tc = clientById.get(msg.targetId);
        sim.removePlayer(msg.targetId, true);
        if (tc) { tc.send({ type: 'kicked' }); tc.close(); }
      } else if (cmd === 'set_team') {
        sim.setSeat(msg.targetId, msg.team);
      } else if (cmd === 'unlock_team') {
        sim.unlockSeat(msg.targetId);
      } else if (cmd === 'shuffle_teams') {
        sim.shuffleSeats();
      } else if (cmd === 'update_settings') {
        sim.updateSettings(msg.settings || {});
      } else if (cmd === 'force_next_stage') {
        sim.finalizeUpgradeVote();
      } else if (cmd === 'add_quiz') {
        quizStore.addQuiz(msg.quiz);
        broadcastQuizBankToTeachers();
      } else if (cmd === 'bulk_add_quizzes') {
        const added = quizStore.bulkAdd(msg.quizzes);
        broadcastQuizBankToTeachers();
        client.send({ type: 'toast', message: `✅ ${added}개의 퀴즈를 서버에 일괄 추가했습니다!` });
      } else if (cmd === 'replace_quizzes') {
        if (quizStore.replaceAll(msg.quizzes)) {
          broadcastQuizBankToTeachers();
          client.send({ type: 'toast', message: `☁️ 브라우저 백업 퀴즈(${quizStore.getAll().length}문항)를 서버에 복원했습니다!` });
        }
      } else if (cmd === 'delete_quiz') {
        quizStore.removeQuiz(Number(msg.index));
        broadcastQuizBankToTeachers();
      } else if (cmd === 'reset_quizzes') {
        quizStore.resetDefaults();
        broadcastQuizBankToTeachers();
      } else if (cmd === 'reset_cards') {
        sim.resetCards();
      } else if (cmd === 'reset_record') {
        sim.bestRecord = { clearedStages: 0, reachedStage: 0 };
        sim.broadcastLobby();
      }
    }
}

// 물리 시뮬레이션 루프(30Hz)와 스냅샷 브로드캐스트(16.7Hz / 60ms) 분리!
const SIM_DT = 1 / 30;
const SNAP_INTERVAL_MS = 60; // 16.7Hz (15~20Hz / 50~66ms 대역 최적화)
let lastSim = Date.now();
let tickFails = 0;
// 화면 정보가 이만큼(약 3장) 밀린 기기에는 새 화면을 건너뛴다. 밀린 것을 모두 보내면 점점 더 늦은 장면을 보게 된다
const SNAP_BACKLOG = 24 * 1024;
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.05, (now - lastSim) / 1000);
  lastSim = now;
  tickFails = guard('경기 계산', () => sim.tick(dt)) ? 0 : tickFails + 1;
  if (tickFails === 90) { // 3초 동안 계속 실패하면 경기를 이어 갈 수 없으니 모두 대기실로 돌아간다
    guard('대기실로 돌아가기', () => sim.returnToLobby());
    wss.broadcast({ type: 'toast', message: '경기에 문제가 생겨 대기실로 돌아왔어요. 다시 시작해 주세요.' }, (c) => c.role === 'teacher');
  }
}, Math.round(SIM_DT * 1000));

setInterval(() => {
  if (wss.clients.size === 0) return;
  if (sim.state === 'boss_intro' || sim.state === 'playing' || sim.state === 'paused' || sim.state === 'global_quiz' || sim.state === 'stage_clear') {
    guard('화면 정보', () => wss.broadcast(sim.getSnapshot(), (c) => c.backlog < SNAP_BACKLOG));
  }
}, SNAP_INTERVAL_MS);

httpServer.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `❌ ${PORT}번 자리를 이미 다른 서버가 쓰고 있어요. 먼저 켜 둔 서버를 꺼 주세요.` : `❌ 서버를 열지 못했어요: ${err.message}`);
  process.exit(1);
});

httpServer.listen(PORT, '0.0.0.0', () => {
  const ips = getLanAddresses();
  console.log('\n==============================================================');
  console.log(' ⭐ 별빛 아레나 — 16인+ 실시간 학급 협동 보스 레이드 서버 실행 중!');
  console.log('==============================================================');
  console.log(` 📺 교사 전자칠판 화면 : http://localhost:${PORT}/teacher.html  (PIN: ${TEACHER_PIN})`);
  console.log(` 🎮 학생 입장 기본 주소: http://localhost:${PORT}/`);
  if (ips.length > 0) {
    ips.forEach((ip) => {
      console.log(` 📡 같은 Wi-Fi 접속    : http://${ip}:${PORT}`);
    });
  }
  console.log(` 💚 헬스체크           : http://localhost:${PORT}/health`);
  console.log('==============================================================\n');
});
