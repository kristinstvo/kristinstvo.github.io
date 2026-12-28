import './contact.js?v=6';

const page = document.querySelector('#photos');
const header = document.querySelector('header');
const fallback = page.querySelector('.album-link');
const navLink = header.querySelector('[href="#photos"]');
const contactLink = header.querySelector('[href="#contact"]');

function markLocation(link, current) {
  if (link.hasAttribute('aria-current') === current) return;
  if (current) link.setAttribute('aria-current', 'location');
  else link.removeAttribute('aria-current');
}

function smoothstep(value) {
  const progress = Math.max(0, Math.min(1, value));
  return progress * progress * (3 - 2 * progress);
}

function sectionMix(top, distance = innerHeight) {
  return smoothstep(1 - top / distance);
}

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
  const star = header.querySelector('.brand svg');
  const credits = document.querySelector('.contact p');
  const tablist = page.querySelector('.album-tabs');
  const tabs = Array.from(tablist.children);
  const places = page.querySelector('#places');
  const preview = page.querySelector('.preview');
  const soon = preview.querySelector('#album-soon');
  let list;
  let active;
  let pointerY;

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
    select(list.firstElementChild);
    if (!tablist.hidden) onScroll();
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

  // Both tabs use the space beside the widest Places title and photo count.
  let wideRows = [];
  function layoutPreview() {
    page.style.removeProperty('--cover-limit');
    preview.style.removeProperty('--footer-overlap');
    wideRows = [];
    if (preview.offsetWidth) {
      if (places.hidden) places.classList.add('measuring');
      const {left, right} = preview.getBoundingClientRect();
      const gap = Math.max(12, innerWidth * .0155);
      let edge = left;
      for (const row of places.children) {
        const end = row.lastElementChild.getBoundingClientRect().right + gap;
        if (end > left) wideRows.push(row);
        edge = Math.max(edge, end);
      }
      places.classList.remove('measuring');
      if (wideRows.length) page.style.setProperty('--cover-limit', Math.floor(right - edge) + 'px');
    }
    onScroll();
  }

  function placePreview(section) {
    // The frame follows the section until it reaches the top of the viewport.
    const overlap = Math.max(0, innerHeight + Math.max(0, section.top) - section.bottom);
    preview.style.setProperty('--footer-overlap', overlap + 'px');
    // Keep the cover at the top of the compact People list.
    let upper = list !== places || section.top > -list.firstElementChild.offsetHeight / 2;
    if (!upper && wideRows.length && !overlap) {
      // Delay the usual slide until the long row approaches the upper corner.
      // On the way back, wait for it to approach the lower corner instead.
      const atTop = preview.classList.contains('upper');
      const limit = atTop ? list.offsetTop + preview.offsetHeight : preview.offsetTop;
      upper = wideRows.some(row => {
        const bounds = row.getBoundingClientRect();
        return (atTop ? bounds.top : bounds.bottom) > limit;
      });
    }
    preview.classList.toggle('upper', upper);
  }

  function onScroll() {
    const section = page.getBoundingClientRect();
    const navSpace = tablist.offsetTop;
    const tabHeight = tablist.offsetHeight;
    // Fade the tabs before the footer can push them into the fixed header.
    const opacity = Math.max(0, Math.min(1, (section.bottom - navSpace - tabHeight) / tabHeight));
    tablist.style.opacity = opacity;
    tablist.style.visibility = opacity ? '' : 'hidden';
    const atContact = section.bottom <= navSpace;
    // Ease the credits down over the last two header heights, without reversing their scroll.
    credits.style.setProperty('--credit-lift', smoothstep(section.bottom / (2 * navSpace)));
    const photosMix = fallback ? sectionMix(section.top) : 1;
    const brightness = 1 - photosMix + sectionMix(section.bottom, Math.min(innerHeight, section.height));
    star.style.filter = `brightness(${brightness.toFixed(4)})`;
    header.classList.toggle('on-contact', atContact);
    markLocation(contactLink, atContact);

    if (covers.size) placePreview(section);

    if (fallback) {
      const sectionTop = section.top;
      document.body.style.setProperty('--photos-mix', (100 * photosMix).toFixed(2) + '%');
      const atPhotos = sectionTop <= 1;
      header.classList.toggle('on-photos', atPhotos);
      markLocation(navLink, atPhotos && !atContact);
      if (sectionTop >= innerHeight - 1) {
        pointerY = undefined;
        select(list.firstElementChild);
        return;
      }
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
    prepareCovers();
    layoutPreview();
  });
  layoutPreview();
  document.fonts.ready.then(layoutPreview);

  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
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

  preview.addEventListener('dragstart', event => event.preventDefault());
}
