const story = document.querySelector('.photo-story');
const prints = story.querySelectorAll('img');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let photoTimer;
let step = 0;
let picturesVisible = false;

// Fetch a few frames ahead instead of downloading the whole album on arrival.
function preparePrint(index) {
  const print = prints[index];
  if (!print?.dataset.src) return;
  print.src = print.dataset.src;
  print.removeAttribute('data-src');
}

// Build the pile, then lift the same prints off in reverse order.
function changePrint() {
  const adding = step < prints.length;
  const print = prints[adding ? step : 2 * prints.length - step - 1];
  if (adding && !print.complete) return;
  print.classList.toggle('shown', adding && print.naturalWidth > 0);
  if (adding) preparePrint(step + 3);
  step = (step + 1) % (2 * prints.length);
}

const root = document.documentElement;
const pictures = document.querySelector('#pictures');
const about = document.querySelector('#about');
const header = document.querySelector('header');
let distance;
let progress;
let frame;
let lastTime;

function updateHeader() {
  const paperTop = about.getBoundingClientRect().top;
  const navCenter = header.offsetTop + header.offsetHeight / 2;
  header.classList.toggle('on-paper', paperTop <= navCenter);
  // Shade the navigation while the bright prints and captions pass underneath.
  const overlap = Math.min(window.innerHeight - paperTop, paperTop - navCenter);
  header.style.setProperty('--stack-shade', Math.max(0, Math.min(1, overlap / (2 * navCenter))));
}

function updatePlayback() {
  clearInterval(photoTimer);
  if (!picturesVisible || reducedMotion.matches) return;
  preparePrint(1);
  preparePrint(2);
  // Give the portrait the first beat, then place new prints over it.
  if (!story.classList.contains('ready')) return;
  photoTimer = setInterval(changePrint, 1000);
}

// Preload on entry and keep our place when scrolling past the stack to About.
reducedMotion.addEventListener('change', updatePlayback);
new IntersectionObserver(entries => {
  const visible = entries.at(-1).intersectionRatio >= .001;
  if (visible === picturesVisible) return;
  picturesVisible = visible;
  updatePlayback();
}, { threshold: .001 }).observe(pictures);

function zoomTarget() {
  // Finish the landing even if scrolling stops midway through the transition.
  const fraction = Math.max(0, window.scrollY / distance);
  return fraction >= .44 ? 1 : fraction / .55;
}

function drawZoom(time) {
  const target = zoomTarget();
  // Smooth fast wheel and Page Down jumps without intercepting scrolling.
  const elapsed = Math.max(0, time - lastTime);
  progress += (target - progress) * (1 - Math.exp(-elapsed / 85));
  if (Math.abs(target - progress) < .0005) progress = target;
  lastTime = time;
  const zoom = progress * progress * (3 - 2 * progress);
  root.style.setProperty('--zoom', zoom);
  const scrolled = Math.max(0, Math.min(window.scrollY, distance));
  root.style.setProperty('--scrolled', scrolled + 'px');
  root.style.setProperty('--sky-offset', (scrolled - distance) + 'px');
  const ready = zoom > .8;
  if (ready !== story.classList.contains('ready')) {
    story.classList.toggle('ready', ready);
    updatePlayback();
  }
  // Only start a fresh pile when returning to the full-size portrait.
  if (zoom < .3 && step !== 0) {
    step = 0;
    for (const print of prints) print.classList.remove('shown');
  }
  frame = progress === target ? null : requestAnimationFrame(drawZoom);
}

function onScroll() {
  if (frame) return;
  lastTime = performance.now();
  frame = requestAnimationFrame(drawZoom);
}

function setupZoom() {
  cancelAnimationFrame(frame);
  frame = null;
  root.classList.toggle('zoom', !reducedMotion.matches);
  window.removeEventListener('scroll', onScroll);
  if (reducedMotion.matches) return;
  distance = pictures.offsetTop;
  progress = zoomTarget();
  lastTime = performance.now();
  drawZoom(lastTime);
  window.addEventListener('scroll', onScroll, { passive: true });
}

story.addEventListener('focus', () => {
  if (story.matches(':focus-visible')) pictures.scrollIntoView();
});
reducedMotion.addEventListener('change', setupZoom);
window.addEventListener('resize', setupZoom);
setupZoom();
window.addEventListener('scroll', updateHeader, { passive: true });
window.addEventListener('resize', updateHeader);
updateHeader();

const projects = document.querySelector('.projects');
const views = document.querySelectorAll('.views button');
for (const view of views) {
  view.addEventListener('click', () => {
    projects.dataset.view = view.dataset.view;
    for (const option of views) option.setAttribute('aria-pressed', String(option === view));
  });
}

for (const button of document.querySelectorAll('[aria-haspopup="dialog"]')) {
  const dialog = document.getElementById(button.getAttribute('aria-controls'));
  const cover = button.querySelector('.cover');
  if (cover) dialog.prepend(cover.cloneNode(true));

  button.addEventListener('click', () => {
    dialog.showModal();
    button.setAttribute('aria-expanded', 'true');
  });
  dialog.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
