const frames = Array.from(document.querySelectorAll('.gallery a'));
const viewer = document.querySelector('dialog');
const viewport = viewer.querySelector('.photo-viewport');
const counter = viewer.querySelector('span');
const zoomIn = viewer.querySelector('.zoom-in');
const zoomOut = viewer.querySelector('.zoom-out');
const scales = [1, 1.5, 2, 3, 4];
let image;
let loadingPreview = false;
let current;
let level = 0;
let x = 0;
let y = 0;
let drag;

function clamp(value, limit) {
  return Math.max(-limit, Math.min(value, limit));
}

function updatePhotoSource() {
  if (loadingPreview) return;
  const frame = frames[current];
  const zoomed = level > 0 || window.visualViewport?.scale > 1.05;
  // Use the full file for zoom and for screens that exceed the smaller view.
  const thumb = frame.querySelector('img');
  const fit = Math.min(viewport.clientWidth / Number(thumb.getAttribute('width')),
                       viewport.clientHeight / Number(thumb.getAttribute('height')));
  const full = zoomed || fit * devicePixelRatio > 1;
  const src = !full && frame.dataset.view ? new URL(frame.dataset.view, document.baseURI).href : frame.href;
  if (src === image.src) return;
  image.setAttribute('aria-busy', 'true');
  image.src = src;
}

function positionImage() {
  if (!level || !image.naturalWidth) {
    image.style.transform = '';
    return;
  }
  // Bound movement by the actual photo, excluding the margins from object-fit.
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const scale = scales[level];
  x = clamp(x, Math.max(0, (image.naturalWidth * fit * scale - width) / 2));
  y = clamp(y, Math.max(0, (image.naturalHeight * fit * scale - height) / 2));
  image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}

function setZoom(next, animate = true) {
  if (next < 0 || next >= scales.length) return;
  const ratio = scales[next] / scales[level];
  x = next ? x * ratio : 0;
  y = next ? y * ratio : 0;
  level = next;
  drag = null;
  viewport.classList.remove('panning');
  viewport.classList.toggle('zoom-transition', animate);
  viewport.classList.toggle('zoomed', level > 0);
  zoomOut.setAttribute('aria-disabled', String(level === 0));
  zoomIn.setAttribute('aria-disabled', String(level === scales.length - 1));
  updatePhotoSource();
  positionImage();
}

zoomIn.onclick = () => setZoom(level + 1);
zoomOut.onclick = () => setZoom(level - 1);

// Capture only events from the photo still in the viewer.
function finishLoad(event) {
  positionImage();
  if (loadingPreview) {
    loadingPreview = false;
    updatePhotoSource();
    return;
  }
  const frame = frames[current];
  const thumbnail = frame.querySelector('img');
  if (event.type === 'load') {
    image.removeAttribute('aria-busy');
  } else if (frame.dataset.view && image.src === frame.href) {
    image.src = frame.dataset.view;
  } else if (thumbnail.currentSrc && image.src !== thumbnail.currentSrc) {
    image.src = thumbnail.currentSrc;
  } else {
    image.removeAttribute('aria-busy');
  }
}
viewport.addEventListener('load', finishLoad, true);
viewport.addEventListener('error', finishLoad, true);

function resizeViewer() {
  if (!viewer.open) return;
  if (frames[current]?.dataset.view) updatePhotoSource();
  positionImage();
}
window.addEventListener('resize', resizeViewer);
window.visualViewport?.addEventListener('resize', resizeViewer);

function show(index) {
  current = (index + frames.length) % frames.length;
  const frame = frames[current];
  // Reusing an img can leave the last photo visible until the new file loads.
  // Start with the selected gallery image while its larger version downloads.
  const thumb = frame.querySelector('img');
  image = new Image();
  image.draggable = false;
  image.alt = frame.textContent.trim();
  loadingPreview = Boolean(thumb.naturalWidth && thumb.currentSrc);
  if (loadingPreview) image.src = thumb.currentSrc;
  viewport.replaceChildren(image);
  counter.textContent = (current + 1) + ' / ' + frames.length;
  if (!viewer.open) viewer.showModal();
  setZoom(0, false);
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
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
  if (event.key === '+' || event.key === '=') setZoom(level + 1);
  if (event.key === '-') setZoom(level - 1);
  if (event.key === '0') setZoom(0);
});

// At full view a swipe changes photos. When zoomed, it moves the same photo.
viewport.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  if (!level && event.pointerType !== 'touch') return;
  drag = {id: event.pointerId, startX: event.clientX, startY: event.clientY, x, y};
  viewport.setPointerCapture(event.pointerId);
  if (level) viewport.classList.add('panning');
});
viewport.addEventListener('pointermove', event => {
  if (!level || drag?.id !== event.pointerId) return;
  x = drag.x + event.clientX - drag.startX;
  y = drag.y + event.clientY - drag.startY;
  positionImage();
});
viewport.addEventListener('pointerup', event => {
  if (level || drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (Math.abs(dx) > Math.max(40, Math.abs(dy))) step(dx < 0 ? 1 : -1);
});
viewport.addEventListener('lostpointercapture', event => {
  if (drag?.id !== event.pointerId) return;
  drag = null;
  viewport.classList.remove('panning');
});

window.addEventListener('hashchange', syncViewer);
syncViewer();
