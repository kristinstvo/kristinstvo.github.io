const frames = Array.from(document.querySelectorAll('.gallery a'));
const viewer = document.querySelector('dialog');
const image = viewer.querySelector('img');
const counter = viewer.querySelector('span');
let current;

function show(index) {
  current = (index + frames.length) % frames.length;
  const frame = frames[current];
  image.alt = frame.textContent.trim();
  image.src = frame.href;
  counter.textContent = (current + 1) + ' / ' + frames.length;
  if (!viewer.open) viewer.showModal();
}

function step(direction) {
  show(current + direction);
  history.replaceState(history.state, '', '#' + frames[current].id);
}

// Keep the original #piece links working, including visits via /share/.
function syncViewer() {
  const index = frames.findIndex(frame => '#' + frame.id === location.hash);
  if (index >= 0) show(index);
  else viewer.close();
}

function closeViewer() {
  if (history.state?.fromGrid) {
    history.back();
  } else {
    history.replaceState(null, '', location.pathname + location.search);
    viewer.close();
  }
}

frames.forEach((frame, index) => {
  frame.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({fromGrid: true}, '', '#' + frame.id);
    show(index);
  });
});

viewer.querySelector('.prev').onclick = () => step(-1);
viewer.querySelector('.next').onclick = () => step(1);
viewer.querySelector('.close').onclick = closeViewer;
viewer.addEventListener('cancel', event => {
  event.preventDefault();
  closeViewer();
});
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
});

let start;
image.addEventListener('touchstart', event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
});
image.addEventListener('touchend', event => {
  if (!start) return;
  const dx = event.changedTouches[0].clientX - start.clientX;
  const dy = event.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > Math.max(40, Math.abs(dy))) step(dx < 0 ? 1 : -1);
  start = null;
});

window.addEventListener('hashchange', syncViewer);
syncViewer();
