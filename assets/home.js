const story = document.querySelector('.photo-story');
const prints = story.querySelectorAll('img');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let photoTimer;
let step = 0;
let paused = false;

// Scrolling the stack under a stationary cursor shouldn't pause the first frame.
story.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse') paused = true;
});
story.addEventListener('pointerleave', () => { paused = false; });

// Fetch a few frames ahead instead of downloading the whole album on arrival.
function preparePrint(index) {
  const print = prints[index];
  if (!print?.dataset.src) return;
  print.src = print.dataset.src;
  print.removeAttribute('data-src');
}

// Build the pile, then lift the same prints off in reverse order.
function changePrint() {
  if (paused || story.matches(':focus-visible')) return;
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
  const onPaper = about.getBoundingClientRect().top <= header.offsetTop + header.offsetHeight / 2;
  header.classList.toggle('on-paper', onPaper);
}

function setStackReady(ready) {
  if (ready === story.classList.contains('ready')) return;
  story.classList.toggle('ready', ready);
  clearInterval(photoTimer);
  if (ready) {
    preparePrint(1);
    preparePrint(2);
    // Let the portrait settle between the brackets before covering it.
    photoTimer = setTimeout(() => {
      changePrint();
      photoTimer = setInterval(changePrint, 1000);
    }, 1050);
  } else {
    step = 0;
    paused = false;
    for (const print of prints) print.classList.remove('shown');
  }
}

function drawZoom(time) {
  const target = Math.max(0, Math.min(1, window.scrollY / distance));
  // Smooth fast wheel and Page Down jumps without intercepting scrolling.
  const elapsed = Math.max(0, time - lastTime);
  progress += (target - progress) * (1 - Math.exp(-elapsed / 85));
  if (Math.abs(target - progress) < .0005) progress = target;
  lastTime = time;
  const zoom = progress * progress * (3 - 2 * progress);
  root.style.setProperty('--zoom', zoom);
  root.style.setProperty('--scrolled', Math.min(window.scrollY, distance) + 'px');
  setStackReady(zoom > .995 && about.getBoundingClientRect().top > 1);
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
  if (reducedMotion.matches) {
    setStackReady(false);
    return;
  }
  distance = pictures.offsetTop;
  progress = Math.max(0, Math.min(1, window.scrollY / distance));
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
