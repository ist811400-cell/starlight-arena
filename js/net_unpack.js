// 서버가 직접 압축해 보낸 글 풀기.
// Render 같은 중간 통로는 브라우저의 통신 압축 약속을 지워 버린다. 그래서 풀 수 있는 브라우저는 주소에 ?z=1을 붙여 접속하고,
// 서버(server/ws.js)는 약속이 지워졌을 때만 압축한 글을 바이너리로 보낸다. 못 푸는 옛 브라우저는 압축 없이 받는다.
(() => {
  let ok = false;
  try { new DecompressionStream('deflate-raw'); ok = true; } catch (e) { /* 옛 브라우저 */ }

  function attach(sock, onText) {
    let writer = null;
    let dead = false;
    const fail = () => {
      if (dead) return;
      dead = true;
      try { sock.close(); } catch (e) { /* 이미 닫힘 */ } // 다시 접속하면 처음부터 새로 받는다
    };
    const start = () => {
      const ds = new DecompressionStream('deflate-raw');
      const reader = ds.readable.getReader();
      const dec = new TextDecoder();
      let rest = '';
      (async () => {
        for (;;) {
          const { value, done } = await reader.read();
          if (done || dead) return;
          const parts = (rest + dec.decode(value, { stream: true })).split('\n');
          rest = parts.pop();
          for (const t of parts) {
            try { onText(t); } catch (e) { console.error(e); }
          }
        }
      })().catch(fail);
      return ds.writable.getWriter();
    };
    sock.binaryType = 'arraybuffer';
    sock.addEventListener('message', (ev) => {
      if (typeof ev.data === 'string') { onText(ev.data); return; }
      if (dead) return;
      if (!writer) writer = start();
      writer.write(new Uint8Array(ev.data)).catch(fail);
    });
    sock.addEventListener('close', () => {
      dead = true;
      if (writer) writer.abort().catch(() => {});
    });
  }

  window.Starlight = window.Starlight || {};
  window.Starlight.NetUnpack = { query: ok ? '/?z=1' : '', attach };
})();
