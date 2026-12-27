// 순수 Node.js 내장 모듈(http, crypto) 기반 경량 RFC 6455 WebSocket 서버 (외부 npm 설치 불필요!)
const crypto = require('crypto');
const EventEmitter = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

class WSClient extends EventEmitter {
  constructor(socket, id) {
    super();
    this.socket = socket;
    this.id = id;
    this.alive = true;
    this.closed = false;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentOpcode = null;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._cleanup());
    socket.on('end', () => this._cleanup());
    socket.on('error', () => this._cleanup());
  }

  _onData(chunk) {
    if (this.closed) return;
    this.alive = true; // 무엇이든 보내오면 살아 있는 것이다
    this.buffer = Buffer.concat([this.buffer, chunk]);
    this._parseFrames();
  }

  _parseFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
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

      // 악의적 대용량 프레임 방지 (512KB 제한)
      if (payloadLen > 512 * 1024) {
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

      this.buffer = this.buffer.subarray(totalLen);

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
        if (fin) {
          this._deliver(opcode, payload);
        } else {
          this.fragmentOpcode = opcode;
          this.fragments = [payload];
        }
      } else if (opcode === 0x0 && this.fragmentOpcode !== null) {
        this.fragments.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragments);
          const op = this.fragmentOpcode;
          this.fragments = [];
          this.fragmentOpcode = null;
          this._deliver(op, full);
        }
      }
    }
  }

  _deliver(opcode, buf) {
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

  send(data) {
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    this._sendRaw(0x1, Buffer.from(text, 'utf8'));
  }

  ping() {
    this._sendRaw(0x9, Buffer.alloc(0));
  }

  close(code = 1000) {
    if (this.closed) return;
    const buf = Buffer.alloc(2);
    buf.writeUInt16BE(code, 0);
    this._sendRaw(0x8, buf);
    this._cleanup();
  }

  _cleanup() {
    if (this.closed) return;
    this.closed = true;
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
      const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
      const headers = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`
      ].join('\r\n') + '\r\n\r\n';
      socket.write(headers);

      const client = new WSClient(socket, `c${this.nextClientId++}`);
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
    // 30명 동시 브로드캐스트 시 WebSocket 프레임을 1회만 직렬화해 메모리 할당·GC 대폭 절감!
    const frameBuf = buildWSFrame(0x1, Buffer.from(text, 'utf8'));
    for (const c of this.clients) {
      if (!c.closed && (!filterFn || filterFn(c))) {
        c.sendFrame(frameBuf);
      }
    }
  }
}

function buildWSFrame(opcode, payloadBuf) {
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
  return Buffer.concat([header, payloadBuf]);
}

module.exports = { MiniWSServer, WSClient };
