// 별빛 아레나 — 16인+ 실시간 학급 협동 보스 레이드 HTTP + WebSocket 서버 (Render 클라우드 & 교실 LAN 완벽 지원)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const { MiniWSServer, SharedText } = require('./server/ws');
const { ServerQuizStore } = require('./server/quiz_data');
const { ClassroomRaidSim } = require('./server/raid_sim');

const PORT = Number(process.env.PORT) || 3000;
const TEACHER_PIN = String(process.env.TEACHER_PIN || '1111').trim();
const ROOT_DIR = path.resolve(__dirname);

// 전투 계산 파일은 대기실의 연습장(js/practice.js)이 받아 간다. 퀴즈 정답 같은 비밀은 들어 있지 않다. 다른 server/ 파일은 계속 막는다
const ALLOWED_ROOT_FILES = new Set(['/play.html', '/teacher.html', '/index.html', '/favicon.ico', '/server/raid_sim.js']);
const ALLOWED_PREFIXES = ['/js/', '/css/', '/assets/'];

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

// WSL·VirtualBox·Docker·Hyper-V·VPN 같은 가상 어댑터를 뒤로 밀어 실제 교실 LAN IP가 먼저 잡히게 한다
function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ranked = [];
  const virtualRe = /wsl|vethernet|virtualbox|vmware|docker|hyper-v|vbox|tailscale|zerotier|hamachi|loopback|tun|tap|vpn/i;
  for (const name of Object.keys(nets)) {
    const isVirtualName = virtualRe.test(name);
    for (const net of nets[name] || []) {
      if (net.family !== 'IPv4' || net.internal) continue;
      const addr = net.address;
      if (addr.startsWith('169.254.')) continue; // link-local 제외
      let score = 0;
      if (isVirtualName) score += 50;
      if (addr.startsWith('192.168.56.')) score += 40; // VirtualBox Host-Only 기본 대역
      else if (addr.startsWith('192.168.')) score += 0;
      else if (addr.startsWith('10.')) score += 5;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(addr)) score += 20;
      else score += 30;
      ranked.push({ addr, score });
    }
  }
  ranked.sort((a, b) => a.score - b.score);
  return ranked.map((x) => x.addr);
}

function pinMatches(provided, expected) {
  const a = Buffer.from(String(provided || ''), 'utf8');
  const b = Buffer.from(String(expected || ''), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// 예상하지 못한 오류가 나도 반 전체의 게임이 꺼지지 않게 한다. 처음 20건은 즉시, 이후에는 항목당 3초에 1회 기록
let errorCount = 0;
const lastErrAt = new Map();
function logError(where, err) {
  errorCount += 1;
  const now = Date.now();
  const prev = lastErrAt.get(where) || 0;
  if (errorCount <= 20 || now - prev >= 3000) {
    lastErrAt.set(where, now);
    console.error(`⚠️ ${where}에서 오류가 났지만 계속합니다(#${errorCount}):`, err && err.stack ? err.stack : err);
  }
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

function isAllowedStaticPath(cleanUrl) {
  if (!cleanUrl || cleanUrl.includes('\0') || cleanUrl.includes('..') || cleanUrl.includes('\\')) return false;
  // 숨김 파일(.git, .env 등) 차단
  if (cleanUrl.split('/').some((seg) => seg.startsWith('.'))) return false;
  if (ALLOWED_ROOT_FILES.has(cleanUrl)) return true;
  return ALLOWED_PREFIXES.some((prefix) => cleanUrl.startsWith(prefix));
}

// 그림은 같은 PNG를 줄여 둔 WebP(assets/webp)로 보낸다(약 4분의 1). 목록의 숫자는 줄일 때 쓴 PNG의 크기(바이트)라서,
// 나중에 PNG를 새 그림으로 바꾸면 크기가 달라져 옛 WebP 대신 새 PNG가 나간다
const WEBP_DIR = path.join(ROOT_DIR, 'assets', 'webp');
let webpList = new Map();
try {
  webpList = new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(WEBP_DIR, 'list.json'), 'utf8'))));
} catch (e) { /* 줄인 그림이 없으면 PNG를 그대로 보낸다 */ }

// 코드와 글 파일은 압축해서 보낸다(약 3분의 1). 한 번 압축한 것은 기억해 두고 다시 쓴다
const GZIP_EXT = new Set(['.html', '.css', '.js', '.json', '.svg']);
const gzipCache = new Map(); // 파일 경로 -> { etag, body }
async function gzipFile(fullPath, etag) {
  const hit = gzipCache.get(fullPath);
  if (hit && hit.etag === etag) return hit.body;
  const body = fs.promises.readFile(fullPath).then((raw) => new Promise((resolve, reject) => {
    zlib.gzip(raw, { level: 9 }, (err, out) => (err ? reject(err) : resolve(out)));
  }));
  gzipCache.set(fullPath, { etag, body });
  body.catch(() => gzipCache.delete(fullPath));
  return body;
}

const httpServer = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let urlPath = '/';
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  // Render 헬스체크 엔드포인트
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      ok: true,
      state: sim ? sim.state : 'booting',
      players: sim ? sim.players.size : 0,
      connections: wss ? wss.clients.size : 0,
      compressed: wss ? [...wss.clients].filter((c) => c.deflater).length : 0 // 통신 압축이 켜진 기기 수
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

  // 루트 '/' 접속 시 바로 학생 화면(play.html), '/teacher'는 교사 화면
  let cleanUrl = urlPath === '/' ? '/play.html' : urlPath;
  if (cleanUrl === '/teacher') cleanUrl = '/teacher.html';

  // 보안 화이트리스트: /server/*(raid_sim.js 제외), /render.yaml, /server.js, .git 등 서버·설정 파일 외부 열람 원천 차단!
  if (!isAllowedStaticPath(cleanUrl)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  let fullPath = path.resolve(ROOT_DIR, '.' + cleanUrl);
  if (!fullPath.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  let stat;
  try {
    stat = await fs.promises.stat(fullPath);
    if (!stat.isFile()) throw new Error('not file');
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const webpKey = cleanUrl.startsWith('/assets/') ? cleanUrl.slice(8) : '';
  const hasWebp = webpList.has(webpKey) && webpList.get(webpKey) === stat.size;
  if (hasWebp && /image\/webp/i.test(req.headers.accept || '')) {
    const small = path.join(WEBP_DIR, `${webpKey}.webp`);
    const smallStat = await fs.promises.stat(small).catch(() => null);
    if (smallStat && smallStat.isFile()) {
      fullPath = small;
      stat = smallStat;
    }
  }

  const ext = path.extname(fullPath).toLowerCase();
  const mimeType = MIME[ext] || 'application/octet-stream';
  const isMedia = ext === '.mp3' || ext === '.ogg' || ext === '.wav';
  const isAsset = cleanUrl.startsWith('/assets/');
  const isCode = cleanUrl.startsWith('/js/') || cleanUrl.startsWith('/css/');
  const cacheHeader = isAsset
    ? 'public, max-age=86400'
    : (isCode ? 'public, max-age=60, must-revalidate' : 'no-cache');
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

  const textFile = GZIP_EXT.has(ext);
  const vary = textFile ? { Vary: 'Accept-Encoding' } : hasWebp ? { Vary: 'Accept' } : {};
  if (!req.headers.range && req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheHeader, ...vary });
    res.end();
    return;
  }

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
          'Cache-Control': cacheHeader,
          ETag: etag
        });
        if (req.method === 'HEAD') { res.end(); return; }
        const rs = fs.createReadStream(fullPath, { start, end });
        rs.on('error', () => { if (!res.writableEnded) res.end(); });
        rs.pipe(res);
        return;
      }
    }
  }

  if (textFile && /\bgzip\b/i.test(req.headers['accept-encoding'] || '')) {
    const body = await gzipFile(fullPath, etag).catch(() => null);
    if (body) {
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Content-Encoding': 'gzip',
        'Content-Length': body.length,
        'Cache-Control': cacheHeader,
        ETag: etag,
        ...vary
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
  }

  res.writeHead(200, {
    ...vary,
    'Content-Type': mimeType,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheHeader,
    ETag: etag
  });
  if (req.method === 'HEAD') { res.end(); return; }
  const rs = fs.createReadStream(fullPath);
  rs.on('error', () => { if (!res.writableEnded) res.end(); });
  rs.pipe(res);
});

wss = new MiniWSServer(httpServer);

// 대기실 상태 브로드캐스트 쓰로틀 (학생 30명이 연속 닉네임 변경·팀 선택해도 120ms에 1회로 병합)
let lobbyTimer = null;
function flushLobbyNow() {
  if (lobbyTimer) { clearTimeout(lobbyTimer); lobbyTimer = null; }
  if (!sim || wss.clients.size === 0) return;
  wss.broadcast(sim.getLobbyPayload());
}
function scheduleLobbyBroadcast(immediate = false) {
  if (immediate) { flushLobbyNow(); return; }
  if (lobbyTimer) return;
  lobbyTimer = setTimeout(flushLobbyNow, 120);
}

sim = new ClassroomRaidSim(quizStore, {
  broadcast(msg) {
    if (msg && msg.type === 'lobby_state') {
      scheduleLobbyBroadcast(false);
      return;
    }
    wss.broadcast(msg);
  },
  broadcastImmediate(msg) {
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
  scheduleLobbyBroadcast(true);
}

wss.on('connection', (client) => {
  client.role = 'unknown';
  client.pinFails = 0;
  client.pinLockUntil = 0;
  client.lastSnapSent = 0;
  clientById.set(client.id, client);

  client.send({
    type: 'welcome',
    clientId: client.id,
    map: sim.getStaticMapInfo(),
    lobby: sim.getLobbyPayload()
  });

  client.on('message', (raw) => {
    if (!client.allowMessage()) return;
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg.type !== 'string') return;
    guard(`신호(${msg.type.slice(0, 30)})`, () => onMessage(client, msg));
  });

  client.on('close', () => {
    clientById.delete(client.id);
    if (client.role === 'student' && !client.replaced) {
      guard('학생 나가기', () => sim.removePlayer(client.id));
    }
  });
});

// 같은 학생의 예전 연결 찾기 (먼저 원자적으로 소켓을 승계한 뒤 닫아 경기 강제 종료·별 드롭을 막는다)
function findOldConnection(client, key) {
  if (!key) return null;
  for (const old of clientById.values()) {
    if (old !== client && old.role === 'student' && !old.closed && old.key === key) return old;
  }
  return null;
}

function onMessage(client, msg) {
  // 교사 화면 PIN 인증 (장난꾸러기 학생의 교사 화면 접근·무차별 대입 차단!)
  if (msg.type === 'join_teacher') {
    if (client.role === 'student') {
      client.send({ type: 'teacher_auth_fail', message: '학생으로 입장한 창에서는 교사 화면을 열 수 없어요.' });
      return;
    }
    const now = Date.now();
    if (client.pinLockUntil > now) {
      const wait = Math.ceil((client.pinLockUntil - now) / 1000);
      client.send({ type: 'teacher_auth_fail', message: `비밀번호를 여러 번 틀려 ${wait}초 동안 잠겼어요.` });
      return;
    }
    const provided = String(msg.pin || '').trim();
    if (!pinMatches(provided, TEACHER_PIN)) {
      client.pinFails = (client.pinFails || 0) + 1;
      const delayMs = client.pinFails >= 5 ? 60000 : Math.min(8000, 1000 * Math.pow(2, client.pinFails - 1));
      client.pinLockUntil = now + delayMs;
      const wait = Math.ceil(delayMs / 1000);
      if (client.pinFails >= 5) {
        wss.broadcast({ type: 'toast', message: '⚠️ 누군가 교사 PIN을 5회 이상 틀렸어요. 확인해 주세요.' }, (c) => c.role === 'teacher');
      }
      client.send({ type: 'teacher_auth_fail', message: `교사 PIN 번호가 일치하지 않습니다. (${wait}초 후 다시 시도)` });
      return;
    }
    client.pinFails = 0;
    client.pinLockUntil = 0;
    client.role = 'teacher';
    client.maxMessageBytes = 512 * 1024; // 교사 퀴즈 일괄 복원 허용
    client.needsFullSnap = true;
    // 다른 기기에서 교사 화면이 추가로 열리면 기존 전자칠판에 알림
    wss.broadcast({ type: 'toast', message: '📺 다른 기기에서 교사 화면에 접속했습니다.' }, (c) => c.role === 'teacher' && c !== client);
    client.send({ type: 'teacher_auth_ok' });
    client.send({ type: 'quiz_bank', quizzes: quizStore.getAll(), subjects: quizStore.getSubjects() });
    client.send(sim.getLobbyPayload());
    if (sim.state === 'boss_intro' && sim.bossIntroInfo) {
      client.send({ ...sim.bossIntroInfo, duration: sim.bossIntroManual ? 0 : Math.max(0.5, Number(sim.bossIntroTimer.toFixed(1))) });
    }
    return;
  }

  if (msg.type === 'join_student') {
    if (client.role === 'teacher') return;
    if (sim.players.has(client.id)) {
      sim.updatePlayerSelection(client.id, msg.name, msg.charId, msg.pick, msg.title);
    } else {
      const key = String(msg.key || '').slice(0, 40);
      const old = findOldConnection(client, key);
      if (old && sim.players.has(old.id)) {
        // 원자적 소켓 승계: old.close()로 removePlayer()가 호출되지 않게 막고 자리를 그대로 넘긴다
        old.replaced = true;
        client.role = 'student';
        client.key = key;
        sim.swapPlayerSocket(old.id, client.id, msg.name, msg.charId, msg.pick, msg.title);
        old.send({ type: 'replaced' });
        old.close();
      } else {
        const check = sim.canJoin(key, msg.name);
        if (!check.ok) {
          client.send({ type: 'join_denied', message: check.message });
          return;
        }
        client.role = 'student';
        client.key = key;
        if (!sim.resumePlayer(client.id, key, msg.name)) {
          sim.addPlayer(client.id, msg.name, msg.charId, false, msg.pick, key, msg.title);
        } else if (msg.title !== undefined) {
          sim.updatePlayerSelection(client.id, null, null, null, msg.title);
        }
      }
    }
    const me = sim.players.get(client.id);
    if (!me) {
      client.send({ type: 'join_denied', message: '입장에 실패했어요. 잠시 후 다시 시도해 주세요.' });
      return;
    }
    client.needsFullSnap = true;
    client.send({ type: 'joined_ok', playerId: client.id, state: sim.state, charId: me.char.id, name: me.name });
    sim._sendCards(me);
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

  if (msg.type === 'emote' && client.role === 'student') {
    sim.sendEmote(client.id, msg.kind);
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

  if (msg.type === 'set_title' && client.role === 'student') {
    sim.updatePlayerSelection(client.id, null, null, null, msg.title);
    return;
  }

  // 교사 전용 제어 명령 (PIN 인증된 teacher만 허용)
  if (msg.type === 'host_cmd' && client.role === 'teacher') {
    const cmd = msg.cmd;
    const block = cmd === 'start_match' ? sim.startBlock() : '';
    if (block) client.send({ type: 'toast', message: block });
    else if (cmd === 'start_match') { sim.startMatch(); for (const c of wss.clients) c.needsFullSnap = true; flushLobbyNow(); }
    else if (cmd === 'retry_stage') { sim.retryStage(); for (const c of wss.clients) c.needsFullSnap = true; flushLobbyNow(); }
    else if (cmd === 'skip_boss_intro') sim.skipBossIntro();
    else if (cmd === 'toggle_pause') { sim.togglePause(); flushLobbyNow(); }
    else if (cmd === 'finish_match') { sim.finishMatchNow(); flushLobbyNow(); }
    else if (cmd === 'return_lobby') { sim.returnToLobby(); flushLobbyNow(); }
    else if (cmd === 'toggle_lock') { sim.toggleRoomLock(); flushLobbyNow(); }
    else if (cmd === 'add_bots') { sim.addTestBots(Number(msg.count) || 5); flushLobbyNow(); }
    else if (cmd === 'clear_bots') { sim.clearTestBots(); flushLobbyNow(); }
    else if (cmd === 'kick_player' && msg.targetId) {
      const tc = clientById.get(msg.targetId);
      const targetPlayer = sim.players.get(msg.targetId);
      if (targetPlayer && targetPlayer.key) sim.recordKick(targetPlayer.key);
      sim.removePlayer(msg.targetId, true);
      if (tc) {
        tc.replaced = true; // close에서 중복 removePlayer 방지
        tc.send({ type: 'kicked', locked: sim.roomLocked });
        tc.close();
      }
      flushLobbyNow();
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
      if (quizStore.addQuiz(msg.quiz)) {
        broadcastQuizBankToTeachers();
      } else {
        client.send({ type: 'toast', message: '⚠️ 문제와 4개 보기를 모두 입력해 주세요.' });
      }
    } else if (cmd === 'bulk_add_quizzes') {
      const added = quizStore.bulkAdd(msg.quizzes);
      broadcastQuizBankToTeachers();
      client.send({ type: 'toast', message: added > 0 ? `✅ ${added}개의 퀴즈를 서버에 일괄 추가했습니다!` : '⚠️ 추가할 수 있는 올바른 문항이 없어요.' });
    } else if (cmd === 'replace_quizzes') {
      if (quizStore.replaceAll(msg.quizzes)) {
        broadcastQuizBankToTeachers();
        client.send({ type: 'toast', message: `☁️ 브라우저 백업 퀴즈(${quizStore.getAll().length}문항)를 서버에 복원했습니다!` });
      }
    } else if (cmd === 'delete_quiz') {
      if (quizStore.removeQuiz(Number(msg.index))) {
        broadcastQuizBankToTeachers();
      } else {
        client.send({ type: 'toast', message: '⚠️ 최소 1개의 퀴즈는 남겨 두어야 해요.' });
      }
    } else if (cmd === 'reset_quizzes') {
      quizStore.resetDefaults();
      broadcastQuizBankToTeachers();
    } else if (cmd === 'reset_cards') {
      sim.resetCards();
      flushLobbyNow();
    } else if (cmd === 'reset_record') {
      sim.bestRecord = { clearedStages: 0, reachedStage: 0 };
      scheduleLobbyBroadcast(true);
    }
  }
}

// 역할별·수풀 은신 필터링 스냅샷 전송 (교실 30대 Wi-Fi + 전송량 절감)
const SNAP_STATES = new Set(['boss_intro', 'playing', 'paused', 'global_quiz', 'stage_clear']);
const PLAYER_TOKEN = '"__PL__"';

function broadcastSnapshots() {
  const hasActive = [...wss.clients].some((c) => !c.closed && (c.role === 'teacher' || c.role === 'student'));
  if (!hasActive) {
    sim.drainIdleQueues();
    return;
  }
  if (!SNAP_STATES.has(sim.state)) return;

  const pack = sim.getSnapshotBundle();
  if (!pack) return;

  // 1) 교사 전자칠판: 전체 시야 + 실시간 중계판(bd) 포함
  let teacherFrame = null;
  let teacherFullFrame = null;

  // 2) 학생(비-PvP 보스전): 1회 직렬화 후 공유 전송 / 학생(PvP): 수풀 은신 상대 좌표 제거 후 전송
  let studentRaidFrame = null;
  let studentRaidFullFrame = null;
  let pvpParts = null;
  let pvpFullParts = null;

  const buildSplit = (baseObj) => {
    const placeholder = { ...baseObj, pl: '__PL__' };
    const raw = JSON.stringify(placeholder);
    const idx = raw.indexOf(PLAYER_TOKEN);
    return [raw.slice(0, idx), raw.slice(idx + PLAYER_TOKEN.length)];
  };

  for (const c of wss.clients) {
    if (c.closed || c.behind) continue;
    if (c.role !== 'teacher' && c.role !== 'student') continue;

    const full = !!c.needsFullSnap;
    c.needsFullSnap = false;

    if (c.role === 'teacher') {
      if (full) {
        if (!teacherFullFrame) teacherFullFrame = new SharedText(JSON.stringify(pack.buildTeacher(true)));
        c.sendShared(teacherFullFrame);
      } else {
        if (!teacherFrame) teacherFrame = new SharedText(JSON.stringify(pack.buildTeacher(false)));
        c.sendShared(teacherFrame);
      }
      continue;
    }

    // 학생 클라이언트
    if (!pack.isPvp) {
      if (full) {
        if (!studentRaidFullFrame) studentRaidFullFrame = new SharedText(JSON.stringify(pack.buildStudent(true)));
        c.sendShared(studentRaidFullFrame);
      } else {
        if (!studentRaidFrame) studentRaidFrame = new SharedText(JSON.stringify(pack.buildStudent(false)));
        c.sendShared(studentRaidFrame);
      }
    } else {
      // PvP(쇼다운·팀전): 수풀에 숨어 안 보이는 상대는 네트워크 패킷에서 아예 제외 (DevTools 치트 방지)
      const viewer = sim.players.get(c.id);
      // 2인 쇼다운에서 돌아오기를 기다리는 학생은 짝의 눈으로 본다. 숨은 상대를 짝에게 알려 줄 수 없다
      const mate = viewer && viewer.eliminated && viewer.duoWait > 0 ? sim._mateOf(viewer) : null;
      const eyes = mate || viewer;
      const canSeeAll = !viewer || (viewer.eliminated && !mate);
      if (full && !pvpFullParts) pvpFullParts = buildSplit(pack.buildStudentBase(true));
      if (!full && !pvpParts) pvpParts = buildSplit(pack.buildStudentBase(false));
      const [head, tail] = full ? pvpFullParts : pvpParts;

      let plJson;
      if (canSeeAll) {
        plJson = pack.allPlayerJson;
      } else {
        const visible = [];
        for (let i = 0; i < pack.playerEntries.length; i++) {
          const entry = pack.playerEntries[i];
          if (entry.p === viewer || !sim._isFoe(viewer, entry.p) || sim._isVisibleToPlayer(entry.p, eyes)) {
            visible.push(entry.json);
          }
        }
        plJson = '[' + visible.join(',') + ']';
      }
      c.sendShared(new SharedText(head + plJson + tail));
    }
  }
}

// 물리 시뮬레이션 루프(30Hz)와 스냅샷 브로드캐스트(16.7Hz / 60ms) 분리!
const SIM_DT = 1 / 30;
const SNAP_INTERVAL_MS = 60;
let lastSim = Date.now();
let tickFails = 0;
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
  guard('화면 정보', broadcastSnapshots);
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
  if (process.env.RENDER && TEACHER_PIN === '1111') {
    console.warn(' ⚠️  [보안 권고] Render 환경에서 교사 PIN이 기본값(1111)입니다. Render 대시보드 → Environment에서 TEACHER_PIN을 선생님 전용 번호로 설정하세요!');
  }
  console.log(` 📺 교사 전자칠판 화면 : http://localhost:${PORT}/teacher.html  (PIN 설정됨)`);
  console.log(` 🎮 학생 입장 기본 주소: http://localhost:${PORT}/`);
  if (ips.length > 0) {
    ips.forEach((ip) => {
      console.log(` 📡 같은 Wi-Fi 접속    : http://${ip}:${PORT}`);
    });
  }
  console.log(` 💚 헬스체크           : http://localhost:${PORT}/health`);
  console.log('==============================================================\n');
});
