// 초경량 오프라인 QR 코드 Canvas 렌더러 (ISO/IEC 18004 Byte Mode, Version 1~5, ECC Level L)
// 외부 인터넷·CDN 없이 교실 로컬 Wi-Fi에서도 100% 동작!
window.Starlight = window.Starlight || {};

window.Starlight.QRCode = (() => {
  // Version 1~5 ECC Level L 사양: [size, dataCodewords, ecCodewordsPerBlock, alignmentCenters]
  const VERSIONS = [
    null,
    { size: 21, dataBytes: 19, ecBytes: 7,  align: [] },
    { size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
    { size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
    { size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
    { size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] }
  ];

  // GF(256) 연산 (원시 다항식 0x11d)
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGenerator(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const factor = res[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], factor);
        }
      }
    }
    return res.subarray(data.length);
  }

  function encodeMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    let ver = 1;
    while (ver <= 5 && bytes.length + 2 > VERSIONS[ver].dataBytes) ver++;
    if (ver > 5) return null; // 106바이트 초과 URL은 깨진 QR을 만들지 않고 호출부에 알린다
    const spec = VERSIONS[ver];
    const maxPayload = spec.dataBytes - 2;
    const clipped = bytes.subarray(0, maxPayload);

    // 1. 비트스트림 구성 (Byte mode 0100 + 8-bit length + bytes + terminator + pad)
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(clipped.length, 8);
    for (const b of clipped) pushBits(b, 8);
    pushBits(0, Math.min(4, spec.dataBytes * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const data = new Uint8Array(spec.dataBytes);
    for (let i = 0; i < bits.length / 8; i++) {
      let byte = 0;
      for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
      data[i] = byte;
    }
    const pads = [0xec, 0x11];
    let padIdx = 0;
    for (let i = bits.length / 8; i < spec.dataBytes; i++) {
      data[i] = pads[padIdx++ & 1];
    }

    const ec = rsEncode(data, spec.ecBytes);
    const codewords = new Uint8Array(data.length + ec.length);
    codewords.set(data);
    codewords.set(ec, data.length);

    // 2. 모듈 매트릭스 배치
    const n = spec.size;
    const mod = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
    const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

    const setFunc = (r, c, val) => {
      if (r >= 0 && r < n && c >= 0 && c < n) {
        mod[r][c] = val ? 1 : 0;
        isFunc[r][c] = 1;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r0 + dr, c0 + dc, on);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    // 타이밍 패턴
    for (let i = 8; i < n - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // 정렬 패턴 (V2+)
    for (const r of spec.align) {
      for (const c of spec.align) {
        if (isFunc[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const on = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setFunc(r + dr, c + dc, on);
          }
        }
      }
    }

    // 포맷 영역 예약 + 다크 모듈
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) { setFunc(8, i, 0); setFunc(i, 8, 0); }
    }
    for (let i = n - 8; i < n; i++) { setFunc(8, i, 0); setFunc(i, 8, 0); }
    setFunc(n - 8, 8, 1);

    // 3. 데이터 지그재그 채우기 (Mask 0: (r + c) % 2 === 0)
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let col = n - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < n; step++) {
        const row = upward ? n - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (isFunc[row][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          if ((row + c) % 2 === 0) bit ^= 1; // Mask 0
          mod[row][c] = bit;
        }
      }
      upward = !upward;
    }

    // 4. 포맷 정보 기록 (ECC L = 01, Mask 0 = 000 -> 15-bit BCH + XOR 0x5412 = 0x77c4)
    const fmt = 0x77c4;
    const fmtBits = [];
    for (let i = 14; i >= 0; i--) fmtBits.push((fmt >> i) & 1);

    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    const coords2 = [
      [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
      [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1]
    ];
    for (let i = 0; i < 15; i++) {
      mod[coords1[i][0]][coords1[i][1]] = fmtBits[i];
      mod[coords2[i][0]][coords2[i][1]] = fmtBits[i];
    }

    return mod;
  }

  function renderToCanvas(canvas, text, pxSize = 180) {
    const matrix = encodeMatrix(text);
    if (!matrix) return false;
    const n = matrix.length;
    const quiet = 4; // ISO/IEC 18004 표준 여백 4모듈 (전자칠판 빛 반사 환경 인식률 개선)
    const total = n + quiet * 2;
    const cell = Math.floor(pxSize / total);
    const realSize = cell * total;
    canvas.width = realSize;
    canvas.height = realSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, realSize, realSize);
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
    }
    return true;
  }

  return { encodeMatrix, renderToCanvas };
})();
