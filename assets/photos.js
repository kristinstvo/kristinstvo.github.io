const page = document.documentElement;
const header = document.querySelector('header');
const list = document.querySelector('.albums');
const preview = document.querySelector('.preview');
const albums = Array.from(list.children);
let active;
let pointerY;
let drag;

const covers = albums.map((album, i) => {
  album.dataset.index = i;
  const cover = new Image();
  cover.alt = '';
  cover.src = album.dataset.cover;
  preview.append(cover);
  return cover;
});

function select(index) {
  if (index === active) return;
  const album = albums[index];
  page.style.setProperty('--paper', album.dataset.color);
  preview.href = album.href;
  // Keep the last photograph behind the incoming one during the fade.
  covers.forEach((cover, i) => {
    cover.classList.toggle('previous', i === active);
    cover.classList.toggle('selected', i === index);
  });
  for (const group of groups) {
    group.children[active]?.classList.remove('selected');
    group.children[index].classList.add('selected');
  }
  active = index;
}

// Duplicate the visual strip only. Keyboard and screen readers visit each album once.
function repeat() {
  const copy = list.cloneNode(true);
  copy.setAttribute('aria-hidden', 'true');
  for (const row of copy.children) row.tabIndex = -1;
  return copy;
}
const groups = [repeat(), repeat(), list, repeat(), repeat()];
list.before(groups[0], groups[1]);
list.after(groups[3], groups[4]);
page.classList.add('loop');
preview.hidden = false;
if (!window.scrollY) window.scrollTo(0, list.offsetTop - header.offsetHeight);

function onScroll() {
  const cycle = list.getBoundingClientRect().height;
  // Recenter on an identical copy before either end of the page is reached.
  if (scrollY < cycle) window.scrollBy(0, 2 * cycle);
  else if (scrollY > cycle * 3) window.scrollBy(0, -2 * cycle);

  const rect = list.getBoundingClientRect();
  const focused = list.querySelector(':focus-visible');
  if (focused && pointerY === undefined) {
    const bounds = focused.getBoundingClientRect();
    if (bounds.top >= header.offsetHeight - 1 && bounds.bottom <= innerHeight + 1) {
      select(Number(focused.dataset.index));
      return;
    }
  }
  const rowHeight = cycle / albums.length;
  const top = header.offsetHeight;
  const y = pointerY ?? top + Math.min(innerHeight - top, cycle) * .58;
  const index = Math.floor((y - rect.top) / rowHeight);
  select((index % albums.length + albums.length) % albums.length);
}

window.addEventListener('scroll', onScroll, {passive: true});
window.addEventListener('resize', () => {
  pointerY = undefined;
  preview.style.translate = '';
  onScroll();
});
onScroll();

document.addEventListener('pointermove', event => {
  if (drag || event.pointerType === 'touch') return;
  const row = event.target.closest('[data-index]');
  pointerY = row ? event.clientY : undefined;
  if (row) select(Number(row.dataset.index));
});
document.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') pointerY = undefined;
});
list.addEventListener('focusin', event => {
  if (!event.target.matches(':focus-visible')) return;
  pointerY = undefined;
  select(Number(event.target.dataset.index));
});
list.addEventListener('keydown', event => {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const delta = event.key === 'ArrowDown' ? 1 : -1;
  albums[(Number(event.target.dataset.index) + delta + albums.length) % albums.length].focus();
});

// A click opens the album. A drag repositions the print, as in the reference.
preview.addEventListener('dragstart', event => event.preventDefault());
preview.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.pointerType === 'touch') return;
  const rect = preview.getBoundingClientRect();
  drag = {x: event.clientX, y: event.clientY, rect};
  preview.setPointerCapture(event.pointerId);
});
preview.addEventListener('pointermove', event => {
  if (!drag) return;
  const {rect} = drag;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true;
  const x = Math.max(0, Math.min(rect.left + dx, innerWidth - rect.width));
  const y = Math.max(header.offsetHeight, Math.min(rect.top + dy, innerHeight - rect.height));
  preview.style.translate = (x - preview.offsetLeft) + 'px ' + (y - preview.offsetTop) + 'px';
});
preview.addEventListener('lostpointercapture', () => {
  if (drag?.moved) preview.addEventListener('click', event => event.preventDefault(), {once: true});
  drag = null;
});
