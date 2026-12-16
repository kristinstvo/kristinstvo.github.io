const photos = document.querySelector('#photos');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let x = 0, y = 0, targetX = 0, targetY = 0;
let frame, previousTime;

function movePhotos(time) {
  // Keep the same easing on standard and high refresh rate screens.
  const ease = 1 - Math.exp(-(time - previousTime) / 240);
  previousTime = time;
  x += (targetX - x) * ease;
  y += (targetY - y) * ease;
  const settled = Math.hypot(targetX - x, targetY - y) < .05;
  if (settled || reducedMotion.matches) {
    x = targetX;
    y = targetY;
    frame = null;
  } else {
    frame = requestAnimationFrame(movePhotos);
  }
  photos.style.setProperty('--x', x + 'px');
  photos.style.setProperty('--y', y + 'px');
}

function follow(x, y) {
  targetX = x;
  targetY = y;
  if (frame == null) {
    previousTime = performance.now();
    frame = requestAnimationFrame(movePhotos);
  }
}

function track(event) {
  if (reducedMotion.matches || !event.isPrimary) return;
  follow((event.clientX - innerWidth / 2) * .095, (event.clientY - innerHeight / 2) * .075);
}

function center() { follow(0, 0); }

document.addEventListener('pointermove', track);
document.addEventListener('pointerdown', track);
document.documentElement.addEventListener('pointerleave', center);
document.addEventListener('pointercancel', center);
window.addEventListener('blur', center);
window.addEventListener('resize', center);
reducedMotion.addEventListener('change', center);

for (const button of document.querySelectorAll('nav button')) {
  const dialog = document.getElementById(button.getAttribute('aria-controls'));
  button.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
