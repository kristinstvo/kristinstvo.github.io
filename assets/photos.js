import './contact.js?v=4';

const page = document.querySelector('#photos');
const header = document.querySelector('header');
const fallback = page.querySelector('.album-link');
const navLink = header.querySelector('[href="#photos"]');

// Both routes use the same album markup. Leave the direct link if it cannot load.
async function loadAlbums() {
  const response = await fetch(fallback.href, {cache: 'no-cache'});
  if (!response.ok) throw new Error('Album list unavailable');
  const source = new DOMParser().parseFromString(await response.text(), 'text/html');
  const content = source.querySelector('#photos');
  if (!content?.querySelector('.albums')) throw new Error('Missing albums');
  return content;
}

const albumSource = fallback ? await loadAlbums().catch(error => console.warn(error)) : page;
if (albumSource) {
  // A direct #contact visit can reach the footer before the album list arrives.
  const contact = document.querySelector('#contact:target');
  const keepContact = contact && Math.abs(contact.getBoundingClientRect().top) < 1;
  if (fallback) page.replaceChildren(...albumSource.children);
  setupAlbums();
  if (keepContact) contact.scrollIntoView();
}

function setupAlbums() {
  const frame = page.querySelector('.photo-frame');
  const tablist = page.querySelector('.album-tabs');
  const tabs = Array.from(tablist.children);
  const preview = page.querySelector('.preview');
  const soon = preview.querySelector('#album-soon');
  let list;
  let active;
  let pointerY;
  let drag;

  const covers = new Map();
  // Let the CSS layout decide whether to load covers, including after rotation.
  function prepareCovers() {
    if (covers.size || !preview.getClientRects().length) return;
    for (const album of page.querySelectorAll('.albums a')) {
      const cover = new Image();
      cover.alt = '';
      cover.loading = 'lazy';
      cover.src = album.dataset.cover;
      preview.append(cover);
      covers.set(album, cover);
    }
    if (active) updatePreview(active);
  }

  function updatePreview(album) {
    if (album.href) preview.href = album.href;
    else preview.removeAttribute('href');
    // Upcoming albums share a single card, so it stays still between them.
    const current = covers.get(album) ?? soon;
    const previous = preview.querySelector('.selected');
    if (current !== previous) {
      preview.querySelector('.previous')?.classList.remove('previous');
      previous?.classList.replace('selected', 'previous');
      current.classList.add('selected');
    }
  }

  function select(album) {
    if (album === active) return;
    document.body.style.setProperty('--album-color', album.dataset.color);
    if (covers.size) updatePreview(album);
    active?.classList.remove('selected');
    album.classList.add('selected');
    active = album;
  }

  function showCategory(tab) {
    if (list && tab.getAttribute('aria-selected') !== 'true' && page.getBoundingClientRect().top < 0) {
      page.scrollIntoView();
    }
    for (const button of tabs) {
      const selected = button === tab;
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      panel.hidden = !selected;
      if (selected) list = panel;
    }
    pointerY = undefined;
    preview.style.translate = '';
    select(list.firstElementChild);
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => showCategory(tab));
    tab.addEventListener('keydown', event => {
      const next = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      showCategory(tabs[next]);
      tabs[next].focus({preventScroll: true});
    });
  });
  const category = new URLSearchParams(location.search).get('category');
  preview.hidden = false;
  prepareCovers();
  showCategory(tabs.find(tab => tab.getAttribute('aria-controls') === category) ?? tabs[0]);
  tablist.hidden = false;

  function onScroll() {
    // Let the fixed header leave with the sticky tabs at the end of the albums.
    const frameTop = frame.getBoundingClientRect().top;
    header.style.translate = frameTop < 0 ? `0 ${frameTop}px` : '';

    if (fallback) {
      const sectionTop = page.getBoundingClientRect().top;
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
        if (sectionTop >= innerHeight - 1) {
          pointerY = undefined;
          select(list.firstElementChild);
        }
        return;
      }
    }

    if (covers.size) {
      const overlap = Math.max(0, innerHeight - page.getBoundingClientRect().bottom);
      preview.style.setProperty('--footer-overlap', overlap + 'px');
    }
    const top = list.offsetTop;
    const albums = list.children;
    const focused = list.querySelector(':focus-visible');
    if (focused && pointerY === undefined) {
      const bounds = focused.getBoundingClientRect();
      if (bounds.top >= top - 1 && bounds.bottom <= innerHeight + 1) {
        select(focused);
        return;
      }
    }
    // A name can wrap, so each row has its own height.
    const y = pointerY ?? top + list.firstElementChild.offsetHeight / 2;
    const row = Array.from(albums).find(album => album.getBoundingClientRect().bottom > y);
    select(row ?? list.lastElementChild);
  }

  window.addEventListener('scroll', onScroll, {passive: true});
  window.addEventListener('resize', () => {
    pointerY = undefined;
    preview.style.translate = '';
    prepareCovers();
    onScroll();
  });
  onScroll();

  document.addEventListener('pointermove', event => {
    if (drag || event.pointerType === 'touch') return;
    const row = event.target.closest('.albums > *');
    pointerY = row ? event.clientY : undefined;
    if (row) select(row);
  });
  document.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') pointerY = undefined;
  });
  page.addEventListener('focusin', event => {
    if (!event.target.matches('.albums > :focus-visible')) return;
    pointerY = undefined;
    select(event.target);
  });
  page.addEventListener('click', event => {
    const upcoming = event.target.closest('.albums button');
    if (upcoming) select(upcoming);
  });
  page.addEventListener('keydown', event => {
    if (!list.contains(event.target) || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling;
    next?.focus();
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
    const y = Math.max(list.offsetTop, Math.min(rect.top + dy - frameTop, innerHeight - rect.height));
    preview.style.translate = (x - preview.offsetLeft) + 'px ' + (y - preview.offsetTop) + 'px';
  });
  preview.addEventListener('lostpointercapture', () => {
    if (drag?.moved) preview.addEventListener('click', event => event.preventDefault(), {once: true});
    drag = null;
  });
}
