const page = document.querySelector('#photos');
const header = document.querySelector('header');
const fallback = page.querySelector('.album-link');
const navLink = header.querySelector('[href="#photos"]');

// Both routes use the same album markup. Leave the direct link if it cannot load.
async function loadAlbums() {
  const response = await fetch(fallback.href);
  if (!response.ok) throw new Error('Album list unavailable');
  const source = new DOMParser().parseFromString(await response.text(), 'text/html');
  const content = source.querySelector('#photos');
  if (!content?.querySelector('.albums')) throw new Error('Missing albums');
  page.replaceChildren(...content.children);
}

if (fallback) await loadAlbums().catch(error => console.warn(error));
if (page.querySelector('.albums')) setupAlbums();

function setupAlbums() {
  const list = page.querySelector('.albums');
  const preview = page.querySelector('.preview');
  const albums = Array.from(list.children);
  let active;
  let pointerY;
  let drag;

  const covers = albums.map((album, i) => {
    album.dataset.index = i;
    const cover = new Image();
    cover.alt = '';
    cover.loading = 'lazy';
    cover.src = album.dataset.cover;
    preview.append(cover);
    return cover;
  });

  function select(index) {
    if (index === active) return;
    const album = albums[index];
    document.body.style.setProperty('--album-color', album.dataset.color);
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
  const groups = [list, repeat(), repeat()];
  list.after(groups[1], groups[2]);
  if (!fallback) {
    groups.unshift(repeat(), repeat());
    list.before(groups[0], groups[1]);
    if (!window.scrollY) window.scrollTo(0, 2 * list.getBoundingClientRect().height);
  }
  page.classList.add('loop');
  preview.hidden = false;

  function onScroll() {
    const sectionTop = page.getBoundingClientRect().top;
    const top = groups[0].offsetTop;
    const cycle = list.getBoundingClientRect().height;
    if (fallback) {
      // Ease in as Photos enters the viewport, and reverse along the same curve.
      const progress = Math.max(0, Math.min(1, 1 - sectionTop / innerHeight));
      const mix = progress * progress * (3 - 2 * progress);
      document.body.style.setProperty('--photos-mix', (mix * 100).toFixed(2) + '%');
      const atPhotos = sectionTop <= 1;
      if (atPhotos !== header.classList.contains('on-photos')) {
        header.classList.toggle('on-photos', atPhotos);
        if (atPhotos) navLink.setAttribute('aria-current', 'location');
        else navLink.removeAttribute('aria-current');
      }
      if (!atPhotos) {
        if (active === undefined) select(Math.floor(albums.length / 2));
        return;
      }
      // Only loop forwards on the homepage, so scrolling back reaches About.
      if (-sectionTop > cycle * 1.5) window.scrollBy(0, -cycle);
    } else {
      if (scrollY < cycle) window.scrollBy(0, 2 * cycle);
      else if (scrollY > cycle * 3) window.scrollBy(0, -2 * cycle);
    }

    const rect = list.getBoundingClientRect();
    const focused = list.querySelector(':focus-visible');
    if (focused && pointerY === undefined) {
      const bounds = focused.getBoundingClientRect();
      if (bounds.top >= top - 1 && bounds.bottom <= innerHeight + 1) {
        select(Number(focused.dataset.index));
        return;
      }
    }
    const rowHeight = cycle / albums.length;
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
    const row = event.target.closest('.albums [data-index]');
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
    const frameTop = preview.parentElement.getBoundingClientRect().top;
    const y = Math.max(groups[0].offsetTop, Math.min(rect.top + dy - frameTop, innerHeight - rect.height));
    preview.style.translate = (x - preview.offsetLeft) + 'px ' + (y - preview.offsetTop) + 'px';
  });
  preview.addEventListener('lostpointercapture', () => {
    if (drag?.moved) preview.addEventListener('click', event => event.preventDefault(), {once: true});
    drag = null;
  });
}
