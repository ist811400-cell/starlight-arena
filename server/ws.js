// 순수 Node.js 내장 모듈(http, crypto) 기반 경량 RFC 6455 WebSocket 서버 (외부 npm 설치 불필요!)
const crypto = require('crypto');
const zlib = require('zlib');
const EventEmitter = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const DEFAULT_MAX_MSG_BYTES = 64 * 1024;
const MAX_WS_CLIENTS = 64;

// 통신 압축(permessage-deflate). 기기마다 앞서 보낸 내용을 기억해 두고 달라진 부분 위주로 보내서
// 경기 화면 정보가 약 7분의 1로 줄어든다. 서버가 버거우면 환경 변수 WS_COMPRESS=0 으로 끌 수 있다.
// Render처럼 중간 통로가 이 약속(Sec-WebSocket-Extensions)을 지우는 곳에서는, 주소에 ?z=1을 붙여 온 기기에
// 같은 압축을 바이너리 글로 직접 담아 보낸다(selfPack). 푸는 쪽은 js/net_unpack.js, 글 사이는 줄바꿈으로 나눈다.
const COMPRESS = process.env.WS_COMPRESS !== '0';
const DEFLATE_LEVEL = 6;
const MIN_COMPRESS_BYTES = 48;
const DEFLATE_TAIL = Buffer.from([0x00, 0x00, 0xff, 0xff]);
const NEWLINE = Buffer.from('\n');

// 여러 기기에 똑같이 보낼 글: 압축을 못 쓰는 기기용 조각은 한 번만 만들어 나눠 쓴다
class SharedText {
  constructor(text) {
    this.raw = Buffer.from(text, 'utf8');
    this._frame = null;
  }
  get frame() {
    return this._frame || (this._frame = buildWSFrame(0x1, this.raw));
  }
}

// 브라우저가 압축을 제안했고 우리가 그대로 맞출 수 있을 때만 쓴다
function acceptsDeflate(header) {
  if (!COMPRESS || !header) return false;
  return String(header).split(',').some((offer) => {
    const parts = offer.split(';').map((x) => x.trim().toLowerCase());
    return parts[0] === 'permessage-deflate' &&
      !parts.some((x) => x.startsWith('server_max_window_bits') || x === 'server_no_context_takeover');
  });
}

class WSClient extends EventEmitter {
  constructor(socket, id, compress = false, selfPack = false) {
    super();
    this.socket = socket;
    this.id = id;
    this.alive = true;
    this.closed = false;
    this.replaced = false;
    this.maxMessageBytes = DEFAULT_MAX_MSG_BYTES;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentBytes = 0;
    this.fragmentOpcode = null;
    this.fragmentPacked = false;
    this.outbox = []; // 압축을 기다리는 글(맨 앞은 지금 압축하는 중). 보낸 차례가 바뀌지 않게 한 줄로 세운다
    this.packing = false;
    this.packed = [];
    this.deflater = null;
    this.selfPack = selfPack && !compress;
    if (compress || this.selfPack) {
      this.deflater = zlib.createDeflateRaw({ level: DEFLATE_LEVEL });
      this.deflater.on('data', (d) => this.packed.push(d));
      this.deflater.on('error', () => this._cleanup());
    }
    // 소켓당 메시지 속도 제한 (토큰 버킷: 초당 45회, 버스트 65회)
    this._rateTokens = 65;
    this._rateTs = Date.now();

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._cleanup());
    socket.on('end', () => this._cleanup());
    socket.on('error', () => this._cleanup());
  }

  allowMessage(cost = 1) {
    const now = Date.now();
    const dt = (now - this._rateTs) / 1000;
    this._rateTs = now;
    this._rateTokens = Math.min(65, this._rateTokens + dt * 45);
    if (this._rateTokens < cost) return false;
    this._rateTokens -= cost;
    return true;
  }

  _onData(chunk) {
    if (this.closed) return;
    this.alive = true; // 무엇이든 보내오면 살아 있는 것이다
    if (this.buffer.length + chunk.length > this.maxMessageBytes + 16 * 1024) {
      this.close(1009);
      return;
    }
    this.buffer = this.buffer.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buffer, chunk]);
    this._parseFrames();
  }

  _parseFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const packed = (b0 & 0x40) !== 0;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        const hi = this.buffer.readUInt32BE(2);
        const lo = this.buffer.readUInt32BE(6);
        payloadLen = hi * 0x100000000 + lo;
        offset = 10;
      }

      // 악의적 대용량 프레임 방지
      if (payloadLen > this.maxMessageBytes) {
        this.close(1009);
        return;
      }

      const maskSize = masked ? 4 : 0;
      const totalLen = offset + maskSize + payloadLen;
      if (this.buffer.length < totalLen) return;

      let payload = this.buffer.subarray(offset + maskSize, totalLen);
      if (masked) {
        const maskKey = this.buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ maskKey[i & 3];
        }
        payload = unmasked;
      } else {
        payload = Buffer.from(payload);
      }

      this.buffer = totalLen >= this.buffer.length ? Buffer.alloc(0) : this.buffer.subarray(totalLen);

      if (opcode === 0x8) {
        // Close frame
        this.close();
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        this._sendRaw(0xA, payload);
        continue;
      }
      if (opcode === 0xA) {
        // Pong
        this.alive = true;
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (packed && (!this.deflater || this.selfPack)) { // 압축하기로 약속하지 않은 기기가 압축해서 보냈다
          this.close(1002);
          return;
        }
        if (fin) {
          this._deliver(opcode, payload, packed);
          if (this.closed) return;
        } else {
          this.fragmentOpcode = opcode;
          this.fragmentPacked = packed;
          this.fragments = [payload];
          this.fragmentBytes = payload.length;
        }
      } else if (opcode === 0x0 && this.fragmentOpcode !== null) {
        this.fragmentBytes += payload.length;
        if (this.fragmentBytes > this.maxMessageBytes) {
          this.fragments = [];
          this.fragmentBytes = 0;
          this.fragmentOpcode = null;
          this.close(1009);
          return;
        }
        this.fragments.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragments);
          const op = this.fragmentOpcode;
          this.fragments = [];
          this.fragmentBytes = 0;
          this.fragmentOpcode = null;
          this._deliver(op, full, this.fragmentPacked);
          if (this.closed) return;
        }
      }
    }
  }

  _deliver(opcode, buf, packed = false) {
    if (packed) {
      try {
        buf = zlib.inflateRawSync(Buffer.concat([buf, DEFLATE_TAIL]), {
          finishFlush: zlib.constants.Z_SYNC_FLUSH,
          maxOutputLength: this.maxMessageBytes // 풀었을 때 지나치게 커지는 글은 받지 않는다
        });
      } catch (e) {
        this.close(e && e.code === 'ERR_BUFFER_TOO_LARGE' ? 1009 : 1007);
        return;
      }
    }
    if (opcode === 0x1) {
      this.emit('message', buf.toString('utf8'));
    } else {
      this.emit('message', buf);
    }
  }

  _sendRaw(opcode, payloadBuf) {
    if (this.closed || this.socket.destroyed) return;
    this.sendFrame(buildWSFrame(opcode, payloadBuf));
  }

  sendFrame(frameBuf) {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(frameBuf);
    } catch (e) {
      this._cleanup();
    }
  }

  // 아직 이 기기로 나가지 못하고 쌓여 있는 양(바이트)
  get backlog() {
    return this.socket.writableLength || 0;
  }

  // 느린 기기라 새 화면 정보를 건너뛰어야 하는가. 압축하면 같은 양에 화면이 더 많이 담기므로 기준을 낮춘다
  get behind() {
    return this.deflater
      ? this.outbox.length >= 3 || this.backlog >= 8 * 1024
      : this.backlog >= 32 * 1024;
  }

  send(data) {
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    this.sendShared(new SharedText(text));
  }

  sendShared(msg) {
    if (this.closed || this.socket.destroyed) return;
    if (!this.deflater) {
      this.sendFrame(msg.frame);
      return;
    }
    this.outbox.push(msg);
    this._pack();
  }

  _pack() {
    while (!this.packing && !this.closed && this.outbox.length > 0) {
      const msg = this.outbox[0];
      if (!this.selfPack && msg.raw.length < MIN_COMPRESS_BYTES) { // 직접 담을 때는 차례가 섞이지 않게 짧은 글도 함께 담는다
        this.outbox.shift();
        this.sendFrame(msg.frame);
        continue;
      }
      this.packing = true;
      this.deflater.write(msg.raw);
      if (this.selfPack) this.deflater.write(NEWLINE);
      this.deflater.flush(zlib.constants.Z_SYNC_FLUSH, () => {
        if (this.closed) return;
        const out = this.packed.length === 1 ? this.packed[0] : Buffer.concat(this.packed);
        this.packed = [];
        this.packing = false;
        this.outbox.shift();
        this.sendFrame(this.selfPack ? buildWSFrame(0x2, out) : buildWSFrame(0x1, out.subarray(0, out.length - 4), true));
        this._pack();
      });
    }
  }

  ping() {
    this._sendRaw(0x9, Buffer.alloc(0));
  }

  close(code = 1000) {
    if (this.closed) return;
    // 압축을 기다리던 글(내보내기 안내 등)은 압축하지 않고 먼저 보낸 뒤 닫는다
    const rest = this.outbox;
    this.outbox = [];
    for (const msg of rest) this.sendFrame(msg.frame);
    if (this.closed) return;
    const buf = Buffer.alloc(2);
    buf.writeUInt16BE(code, 0);
    this._sendRaw(0x8, buf);
    this._cleanup();
  }

  _cleanup() {
    if (this.closed) return;
    this.closed = true;
    this.outbox = [];
    this.packed = [];
    if (this.deflater) this.deflater.close();
    try { this.socket.destroy(); } catch (e) { /* ignore */ }
    this.emit('close');
  }
}

class MiniWSServer extends EventEmitter {
  constructor(httpServer) {
    super();
    this.clients = new Set();
    this.nextClientId = 1;

    httpServer.on('upgrade', (req, socket, head) => {
      const key = req.headers['sec-websocket-key'];
      if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }
      if (this.clients.size >= MAX_WS_CLIENTS) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
        socket.destroy();
        return;
      }
      const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
      const compress = acceptsDeflate(req.headers['sec-websocket-extensions']);
      const headers = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        ...(compress ? ['Sec-WebSocket-Extensions: permessage-deflate; client_no_context_takeover'] : [])
      ].join('\r\n') + '\r\n\r\n';
      socket.write(headers);

      const selfPack = COMPRESS && !compress && /[?&]z=1(&|$)/.test(req.url || '');
      const client = new WSClient(socket, `c${this.nextClientId++}`, compress, selfPack);
      this.clients.add(client);
      client.on('close', () => {
        this.clients.delete(client);
      });
      this.emit('connection', client, req);
      if (head && head.length > 0) client._onData(head);
    });

    // 6초마다 확인해 두 번 이어서 답이 없는 기기는 끊긴 것으로 본다 (Render 프록시 유휴 타임아웃 방지도 겸한다)
    this.heartbeat = setInterval(() => {
      for (const c of this.clients) {
        c.missed = c.alive ? 0 : (c.missed || 0) + 1;
        if (c.missed >= 2) {
          c.close();
          continue;
        }
        c.alive = false;
        c.ping();
      }
    }, 6000);
    this.heartbeat.unref();
  }

  broadcast(data, filterFn = null) {
    if (this.clients.size === 0) return;
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    const msg = new SharedText(text); // 글로 바꾸는 일은 한 번만 하고 모두에게 나눠 보낸다
    for (const c of this.clients) {
      if (!c.closed && (!filterFn || filterFn(c))) {
        c.sendShared(msg);
      }
    }
  }
}

function buildWSFrame(opcode, payloadBuf, packed = false) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeUInt32BE(Math.floor(len / 0x100000000), 2);
    header.writeUInt32BE(len >>> 0, 6);
  }
  if (packed) header[0] |= 0x40;
  return Buffer.concat([header, payloadBuf]);
}

module.exports = { MiniWSServer, WSClient, SharedText };
