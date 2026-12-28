const prints = document.querySelectorAll('.photo-stack img');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = document.querySelector('.hero-photo');

// Leave cached portraits and reduced-motion visits instant.
if (!portrait.complete && !reducedMotion.matches) {
  portrait.addEventListener('load', () => {
    portrait.animate([{opacity: 0}, {opacity: 1}], {duration: 480, easing: 'ease-out'});
  }, {once: true});
}

let photoTimer;
let step = 1; // The flower is already visible in the initial markup.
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

const pictures = document.querySelector('#pictures');
const about = document.querySelector('#about');
const header = document.querySelector('header');

function updateHeader() {
  if (!header.offsetHeight) return;
  const paperTop = about.getBoundingClientRect().top;
  const navCenter = header.offsetTop + header.offsetHeight / 2;
  header.classList.toggle('on-paper', paperTop <= navCenter);
  // Shade the navigation while the bright prints and captions pass underneath.
  const overlap = Math.min(Math.abs(pictures.getBoundingClientRect().top), paperTop - navCenter);
  header.style.setProperty('--stack-shade', Math.max(0, Math.min(1, overlap / (2 * navCenter))));
}

function updatePlayback() {
  clearInterval(photoTimer);
  if (!picturesVisible || reducedMotion.matches) return;
  preparePrint(1);
  preparePrint(2);
  preparePrint(3);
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
