// The cover is independent of the interactive WebGL demonstration below it.
(() => {
  'use strict';
  const sky = document.querySelector('.wind');
  const ctx = sky.getContext('2d');
  if (!ctx) return;
  const control = document.querySelector('.wind-control');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 760px)');
  const {sin, cos, min, PI} = Math;
  const cover = sky.parentElement;
  let width, height, ink, ember, rows;
  let pull = 0, targetPull = 0, bend = 0, targetBend = 0;
  cover.addEventListener('pointermove', event => {
    if (paused || reduced.matches || event.pointerType !== 'mouse') return;
    const rect = cover.getBoundingClientRect();
    targetPull = (event.clientX - rect.left) / rect.width - .5;
    targetBend = (event.clientY - rect.top) / rect.height - .5;
  });
  cover.addEventListener('pointerleave', () => { targetPull = targetBend = 0; });
  let visible = false, paused = false, frame = 0, last = 0, time = 0;
  try { paused = localStorage.getItem('shokunin:wind') === 'off'; } catch {}

  function resize() {
    width = sky.clientWidth;
    height = sky.clientHeight;
    const scale = min(1.5, devicePixelRatio);
    sky.width = Math.round(width * scale);
    sky.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    rows = narrow.matches ? 24 : 44;
    const style = getComputedStyle(sky);
    ink = style.getPropertyValue('--ink');
    ember = style.getPropertyValue('--signal');
    update();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    // The canvas covers only the upper 58% of the scene.
    const scene = height / .58;
    // Map the same pass to the full phone width when the text moves above it.
    const span = narrow.matches ? width * 1.73 : width;
    const left = width - span;
    const drift = time * .37;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      const breeze = sin(drift + 4*t);
      const lift = .038 * breeze + .055*bend;
      const crest = .75 + .075*t + .024*cos(drift*.7) + .12*pull;
      const warm = i % 13 === 4;
      const speed = 16 + 9*sin(i*8.2) + (warm ? 12 : 0);
      ctx.strokeStyle = warm ? ember : ink;
      ctx.globalAlpha = (.055 + .26*sin(PI*t)) * (warm ? 1.75 : .75+.25*cos(i*5));
      ctx.lineWidth = warm ? 1.55 : 1.1;
      ctx.setLineDash(warm ? [3, 83, .4, 17, .4, 173] : [.35, 5+i%4, .35, 6, 1.4, 9+i%3]);
      ctx.lineDashOffset = -time*speed - i*71.37;
      ctx.beginPath();
      ctx.moveTo(left, scene*(.29 - .25*t + lift));
      ctx.bezierCurveTo(
        left+span*.16, scene*(-.10 + .29*t),
        left+span*.31, scene*(.31 - .3*t - lift),
        left+span*.46, scene*(.12 + .04*t + lift)
      );
      ctx.bezierCurveTo(
        left+span*.55, scene*(-.01 + .39*t + lift*2),
        left+span*.61, scene*(.74 - .64*t),
        left+span*crest, scene*(.29 - .295*t - lift)
      );
      ctx.bezierCurveTo(
        left+span*(crest+.09), scene*(.09 - .21*t + lift),
        left+span*.92, scene*(.54 + .23*t + lift*3),
        width+2, scene*(.20 + .36*t + lift)
      );
      ctx.stroke();
    }
  }

  function tick(now) {
    frame = 0;
    if (now - last >= 1000/30 - 1) {
      const dt = min(now - last, 80) / 1000;
      const response = 1 - Math.exp(-dt * 5);
      pull += (targetPull - pull) * response;
      bend += (targetBend - bend) * response;
      time += dt;
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    control.hidden = reduced.matches;
    control.classList.toggle('paused', paused);
    const label = (paused ? 'Play' : 'Pause') + ' wind animation';
    control.setAttribute('aria-label', label);
    control.title = label;
    if (!visible || document.hidden || !width) return;
    draw();
    if (!paused && !reduced.matches) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  control.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('shokunin:wind', paused ? 'off' : 'on'); } catch {}
    update();
  });
  document.addEventListener('visibilitychange', update);
  document.addEventListener('themechange', resize);
  reduced.addEventListener('change', update);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(sky);
  else window.addEventListener('resize', resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(sky);
  } else visible = true;
  resize();
})();
