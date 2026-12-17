const story = document.querySelector('.photo-story');
const prints = story.querySelectorAll('img:not(:first-child)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let photoTimer;
let step = 0;
let paused = false;

// Scrolling the stack under a stationary cursor shouldn't pause the first frame.
story.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse') paused = true;
});
story.addEventListener('pointerleave', () => { paused = false; });

// Build the pile, then lift the same prints off in reverse order.
function changePrint() {
  if (paused || story.matches(':focus-visible')) return;
  const adding = step < prints.length;
  const print = prints[adding ? step : 2 * prints.length - step - 1];
  if (adding && !print.complete) return;
  print.classList.toggle('shown', adding && print.naturalWidth > 0);
  step = (step + 1) % (2 * prints.length);
}

let inView = false;
function updatePlayback() {
  clearInterval(photoTimer);
  if (inView && !reducedMotion.matches) photoTimer = setInterval(changePrint, 550);
}
reducedMotion.addEventListener('change', updatePlayback);
new IntersectionObserver(([entry]) => {
  inView = entry.intersectionRatio >= .75;
  updatePlayback();
}, { threshold: .75 }).observe(story);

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
