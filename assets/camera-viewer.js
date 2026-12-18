const canvas = document.querySelector('.camera-viewer');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const restTilt = .22;
const speed = .36; // radians per second

// Keep the renderer off the critical path of the portrait and photo stack.
const preload = new IntersectionObserver(async ([entry]) => {
  if (!entry.isIntersecting) return;
  preload.disconnect();
  try {
    const { createCamera } = await import('./fujifilm.js?v=2');
    startViewer(createCamera(canvas));
  } catch (error) {
    console.warn('Camera preview unavailable', error);
    canvas.hidden = true;
  }
}, { rootMargin: '50% 0px' });
preload.observe(canvas);

function startViewer({draw, resize}) {
  let yaw = -.66, tilt = restTilt;
  let spin = 0, pitch = 0;
  let drag, previous, frame;
  let visible = false, playing = !motion.matches;

  function requestDraw() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render);
  }

  function render(time) {
    frame = null;
    const dt = Math.min((time - previous) / 1000 || 0, .05);
    previous = time;
    if (!drag) {
      const ease = 1 - Math.exp(-4 * dt);
      spin += ((playing ? speed : 0) - spin) * ease;
      pitch *= 1 - ease;
      yaw += spin * dt;
      tilt = clamp(tilt + pitch * dt, 1.45);
      if (playing) tilt += (restTilt - tilt) * (1 - Math.exp(-.75 * dt));
    }
    draw(yaw, tilt);
    if (!drag && (playing || Math.abs(spin) + Math.abs(pitch) > .002)) requestDraw();
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    requestDraw();
  }).observe(canvas);
  new ResizeObserver(() => {
    resize();
    requestDraw();
  }).observe(canvas);
  document.addEventListener('visibilitychange', requestDraw);
  motion.addEventListener('change', () => {
    playing = !motion.matches;
    spin = pitch = 0;
    requestDraw();
  });

  canvas.addEventListener('pointerdown', e => {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
    spin = pitch = 0;
  });

  canvas.addEventListener('pointermove', e => {
    if (drag?.pointerId !== e.pointerId) return;
    const scale = Math.PI * 2 / canvas.clientWidth;
    const dx = (e.clientX - drag.clientX) * scale;
    const dy = (e.clientY - drag.clientY) * scale;
    yaw += dx;
    tilt = clamp(tilt + dy, 1.45);
    const dt = Math.max(e.timeStamp - drag.timeStamp, 12) / 1000;
    spin = clamp(dx / dt, 5);
    pitch = clamp(dy / dt, 3);
    drag = e;
    requestDraw();
  });

  function release(e) {
    if (drag?.pointerId !== e.pointerId) return;
    if (!playing || e.timeStamp - drag.timeStamp > 85 || e.type !== 'pointerup') spin = pitch = 0;
    drag = null;
    requestDraw();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('keydown', e => {
    switch (e.key) {
      case 'ArrowLeft': yaw -= .28; break;
      case 'ArrowRight': yaw += .28; break;
      case 'ArrowUp': tilt = clamp(tilt - .22, 1.45); break;
      case 'ArrowDown': tilt = clamp(tilt + .22, 1.45); break;
      case ' ': playing = !playing; break;
      default: return;
    }
    e.preventDefault();
    spin = pitch = 0;
    requestDraw();
  });
}
