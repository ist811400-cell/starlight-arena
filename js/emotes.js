// 감정 표현 그림 (학생·교사 화면 공용). 별 얼굴 여섯 가지. 보내는 규칙은 server/raid_sim.js의 sendEmote
(function () {
  const INK = '#2a2136';
  const STAR = 'M50 9 L61.5 35 L90 38 L68.5 57 L75 85 L50 70.5 L25 85 L31.5 57 L10 38 L38.5 35 Z';
  const line = (d, w = 5) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const eye = (x, y, r = 4.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + 1.6}" cy="${y - 1.8}" r="1.6" fill="#fff"/>`;
  const cheeks = '<ellipse cx="32" cy="55" rx="5" ry="3.2" fill="#ff8f7a" opacity=".8"/><ellipse cx="68" cy="55" rx="5" ry="3.2" fill="#ff8f7a" opacity=".8"/>';
  const mouth = (d) => `<path d="${d}" fill="#8e2440" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
  const FACES = [
    ['하하', '#ffd34d', '#ffab1f', `${line('M34 47 Q39 40 44 47')}${line('M56 47 Q61 40 66 47')}${mouth('M39 54 Q50 57 61 54 Q59 68 50 68 Q41 68 39 54 Z')}${cheeks}`, ''],
    ['최고!', '#ffd34d', '#ffab1f', `${eye(39, 46)}${line('M56 47 Q61 41 66 47')}${line('M41 57 Q50 65 59 57', 4.5)}${cheeks}`,
      `<g transform="translate(66 54) rotate(-8)"><path d="M3 16 h7 l5 -14 q1 -5 6 -3 q4 2 3 7 l-2 8 h9 q5 0 5 5 q0 3 -2 4 q2 5 -3 7 q1 5 -4 6 q0 4 -5 4 h-13 l-6 -3 h-3 Z" fill="#ffe9c4" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></g>`],
    ['으앙', '#ffe08a', '#f7b84a', `${line('M33 44 Q39 50 45 44')}${line('M55 44 Q61 50 67 44')}${mouth('M41 66 Q42 55 50 55 Q58 55 59 66 Q50 62 41 66 Z')}`,
      `<path d="M37 50 q-9 13 -8 20 q1 6 7 6 q6 0 6 -7 Z M63 50 q9 13 8 20 q-1 6 -7 6 q-6 0 -6 -7 Z" fill="#6cc8ff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`],
    ['깜짝!', '#ffd34d', '#ffab1f', `<circle cx="38" cy="46" r="8" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="62" cy="46" r="8" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="38" cy="46" r="3" fill="${INK}"/><circle cx="62" cy="46" r="3" fill="${INK}"/><ellipse cx="50" cy="63" rx="5.5" ry="7" fill="#8e2440" stroke="${INK}" stroke-width="4"/>`,
      `<path d="M83 8 l-3 17 M81 34 l-.5 1.5" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M83 8 l-3 17 M81 34 l-.5 1.5" stroke="#ff5d4d" stroke-width="7" stroke-linecap="round"/>`],
    ['힘내자!', '#ffbd3d', '#ff7f2a', `${line('M32 39 L44 44')}${line('M68 39 L56 44')}${eye(39, 49)}${eye(61, 49)}${line('M41 60 Q50 67 59 60', 4.5)}`,
      `<path d="M17 30 q-9 -11 1 -23 q1 8 7 9 q-1 -6 3 -10 q10 14 1 24 Z M83 30 q9 -11 -1 -23 q-1 8 -7 9 q1 -6 -3 -10 q-10 14 -1 24 Z" fill="#ff5d3d" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`],
    ['고마워', '#ffd34d', '#ffab1f', `${line('M34 46 Q39 40 44 46')}${line('M56 46 Q61 40 66 46')}${line('M42 56 Q50 63 58 56', 4.5)}${cheeks}`,
      `<path d="M50 96 q-17 -11 -17 -20 q0 -8 8 -8 q6 0 9 6 q3 -6 9 -6 q8 0 8 8 q0 9 -17 20 Z" fill="#ff5f86" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`]
  ];
  const svg = ([, a, b, face, extra], i) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="160" height="160" aria-hidden="true"><defs><linearGradient id="em${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path d="${STAR}" fill="${INK}" stroke="${INK}" stroke-width="17" stroke-linejoin="round"/><path d="${STAR}" fill="url(#em${i})" stroke="url(#em${i})" stroke-width="8" stroke-linejoin="round"/>${face}${extra}</svg>`;
  const LIST = FACES.map((f, i) => ({ name: f[0], svg: svg(f, i), img: null }));

  // 머리 위에 그린다. n: 1부터, age: 나온 뒤 흐른 시간(초)
  function draw(ctx, n, x, y, size, age) {
    const e = LIST[n - 1];
    if (!e) return;
    if (!e.img) {
      e.img = new Image();
      e.img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(e.svg)}`;
    }
    if (!e.img.complete || !e.img.naturalWidth) return;
    const t = Math.min(1, age / 0.26);
    const pop = t < 1 ? 1.25 * Math.sin(t * Math.PI * 0.62) : 1; // 톡 튀어나온다
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.rotate(Math.sin(age * 7) * 0.09 * Math.max(0, 1 - age / 1.6));
    ctx.drawImage(e.img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  window.Starlight = window.Starlight || {};
  window.Starlight.Emotes = { LIST, draw };
})();
