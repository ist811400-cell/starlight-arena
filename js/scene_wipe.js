// 별빛 아레나 — 별 모양 장면 전환. 별이 오므라들어 화면을 덮으면 mid()로 장면을 바꾸고, 다시 별이 벌어진다.
window.Starlight = window.Starlight || {};

window.Starlight.SceneWipe = (() => {
  const CLOSE_MS = 240, OPEN_MS = 320;
  const NS = 'http://www.w3.org/2000/svg';
  let svg = null, cover = null, edge = null;
  let raf = 0, timer = 0, pendingMid = null;
  let open = 1; // 1 = 다 보임, 0 = 다 가려짐

  function build() {
    svg = document.createElementNS(NS, 'svg');
    svg.id = 'star-wipe';
    svg.setAttribute('aria-hidden', 'true');
    cover = document.createElementNS(NS, 'path');
    cover.setAttribute('fill', '#3a2486');
    cover.setAttribute('fill-rule', 'evenodd');
    edge = document.createElementNS(NS, 'path');
    edge.setAttribute('fill', 'none');
    edge.setAttribute('stroke', '#f2ab2e');
    edge.setAttribute('stroke-linejoin', 'round');
    svg.append(cover, edge);
    document.body.appendChild(svg);
  }

  function draw() {
    const w = window.innerWidth, h = window.innerHeight;
    // 안쪽 꼭짓점(0.52)까지 화면 밖으로 나가야 다 벌어졌을 때 가려지는 곳이 없다
    const r = open * Math.hypot(w, h) * 1.12;
    const turn = (1 - open) * 0.7;
    let star = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + turn + i * Math.PI / 5;
      const rr = i % 2 ? r * 0.52 : r;
      star += `${i ? 'L' : 'M'}${(w / 2 + Math.cos(a) * rr).toFixed(1)} ${(h / 2 + Math.sin(a) * rr).toFixed(1)}`;
    }
    star += 'Z';
    cover.setAttribute('d', `M0 0H${w}V${h}H0Z${star}`);
    edge.setAttribute('d', star);
    edge.setAttribute('stroke-width', String(Math.min(16, r * 0.12)));
  }

  function animate(to, ms, done) {
    const from = open, t0 = performance.now();
    cancelAnimationFrame(raf);
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      open = from + (to - from) * (to ? k * k : 1 - (1 - k) * (1 - k));
      draw();
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // 그림이 멈춰 있어도(다른 탭에 가 있는 때) 장면은 반드시 바뀌게 한다
    clearTimeout(timer);
    timer = setTimeout(done, ms + 20);
  }

  function run(mid) {
    if (document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { mid(); return; }
    if (!svg) build();
    svg.classList.add('on');
    pendingMid = mid;
    animate(0, CLOSE_MS, () => {
      const fn = pendingMid;
      pendingMid = null;
      cancelAnimationFrame(raf);
      open = 0; draw();
      try { fn(); } finally {
        animate(1, OPEN_MS, () => { cancelAnimationFrame(raf); open = 1; svg.classList.remove('on'); });
      }
    });
  }

  return { run };
})();
