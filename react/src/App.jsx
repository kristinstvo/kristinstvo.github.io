import { memo, useLayoutEffect, useRef, useState } from 'react';
import { albums, categories, home, meta } from 'site-data';
import { Gallery } from './Gallery.jsx';

export const routePath = (url) => url.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
const markup = (html) => ({ __html: html });

// Keep the camera, contact animation and album preview mounted across visits.
const Home = memo(function Home() {
  useLayoutEffect(() => {
    const modules = ['/assets/photos.js?v=40', '/assets/home.js', '/assets/camera-viewer.js'];
    for (const url of modules) import(url);
  }, []);
  return (
    <>
      <div className="fragment" dangerouslySetInnerHTML={markup(home.header)} />
      <main>
        <div className="sections" dangerouslySetInnerHTML={markup(home.sections)} />
        <section id="photos" aria-label="my photos">
          <div className="photo-frame">
            <div className="album-tabs" role="tablist" aria-label="album categories" hidden>
              {categories.map(({ id }, index) => (
                <button
                  key={id}
                  id={id + '-tab'}
                  role="tab"
                  aria-controls={id}
                  aria-selected={index === 0}
                  tabIndex={index === 0 ? 0 : -1}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
          <a className="preview" tabIndex={-1} aria-hidden="true" hidden>
            <span id="album-soon">soon</span>
          </a>
          {categories.map(({ id, rows }) => (
            <div className="albums" id={id} key={id} role="tabpanel" aria-labelledby={id + '-tab'}>
              {rows.map(({ props, name, count }) =>
                props.href ? (
                  <a {...props} key={name}>
                    <span>{name}</span>
                    <small>{count}</small>
                  </a>
                ) : (
                  <button {...props} key={name}>
                    <span>{name}</span>
                  </button>
                ),
              )}
            </div>
          ))}
        </section>
      </main>
      <footer className="contact" id="contact" dangerouslySetInnerHTML={markup(home.footer)} />
    </>
  );
});

function Album({ album }) {
  return (
    <div className="album-page">
      <header className="intro" dangerouslySetInnerHTML={markup(album.header)} />
      <main>
        <Gallery album={album} />
      </main>
      <footer dangerouslySetInnerHTML={markup(album.footer)} />
    </div>
  );
}

function applyRoute(path) {
  const kind = albums[path] ? 'album' : 'home';
  document.body.id = kind === 'home' ? 'top' : '';
  document.documentElement.classList.toggle('photos-only', path === '/photos/');
  for (const style of document.querySelectorAll('style[data-sheet]')) {
    style.media = [kind, 'shared'].includes(style.dataset.sheet) ? 'all' : 'not all';
  }
  document.head
    .querySelectorAll(
      'title,meta[name="description"],meta[name="theme-color"],meta[property],meta[name^="twitter:"],link[rel="canonical"],script[type="application/ld+json"]',
    )
    .forEach((el) => el.remove());
  document.head.insertAdjacentHTML('beforeend', meta[path]);
}

function savePosition(category = document.querySelector('.albums:not([hidden])')?.id) {
  history.replaceState({ ...history.state, y: scrollY, category }, '');
}

export function App({ initialPath }) {
  const [route, setRoute] = useState({ path: initialPath, initial: true });
  const { path } = route;
  const album = albums[path];
  const homeVisited = useRef(!album);

  useLayoutEffect(() => {
    if (!album) homeVisited.current = true;
    if (!route.initial) applyRoute(path);
    const restore = route.restore;
    if (!album) {
      const category = history.state?.category || new URLSearchParams(location.search).get('category');
      if (categories.some((c) => c.id === category)) {
        // On a fresh visit the tab listeners may still be loading.
        if (document.querySelector('.album-tabs').hidden) {
          for (const { id } of categories) document.getElementById(id).hidden = id !== category;
        } else document.getElementById(category + '-tab').click();
      }
    }
    const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    const photos = !album && albums[route.from] && document.getElementById('photos');
    const row = photos && restore && photos.querySelector('.albums:not([hidden]) a[href="' + route.from + '"]');
    if (photos) {
      // The list may have been only partly visible, or moved after a resize.
      const top = scrollY + photos.getBoundingClientRect().top;
      window.scrollTo(0, Math.max(top, restore?.y ?? 0));
      if (row) row.scrollIntoView({ block: 'nearest' });
    } else if (restore?.y != null) window.scrollTo(0, restore.y);
    else if (target && !album) target.scrollIntoView();
    else if (!route.initial) window.scrollTo(0, 0);
    if (!route.initial && !album) window.dispatchEvent(new Event('resize'));
    if (!route.initial) {
      const focus = album ? document.querySelector('.album-page h1') : row || photos || target;
      if (focus && !focus.closest('[hidden]')) {
        if (focus.tabIndex < 0) focus.tabIndex = -1;
        focus.focus({ preventScroll: true });
      }
    }
  }, [route]);

  useLayoutEffect(() => {
    function pop() {
      const next = routePath(location);
      // Photo hashes are handled by the viewer in the existing album.
      if (next === path && album) return;
      if (Object.hasOwn(meta, next)) setRoute({ path: next, restore: history.state, from: path });
    }
    function save() {
      if (!history.state?.fromGrid) savePosition();
    }
    addEventListener('popstate', pop);
    addEventListener('pagehide', save);
    return () => {
      removeEventListener('popstate', pop);
      removeEventListener('pagehide', save);
    };
  }, [path]);

  function navigate(event) {
    const a = event.target.closest('a[href]');
    if (
      !a ||
      a.target ||
      a.hasAttribute('download') ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const url = new URL(a.href);
    if (path === '/photos/' && ['#about', '#top'].includes(url.hash)) {
      url.pathname = '/';
      url.search = '';
    }
    const next = routePath(url);
    if (url.origin !== location.origin || !Object.hasOwn(meta, next)) return;
    if (path === next && !album) return;
    event.preventDefault();
    if (album && history.state?.fromList && a.matches('.back')) {
      history.back();
      return;
    }
    savePosition(a.closest('.albums')?.id);
    if (url.href !== location.href)
      history.pushState({ fromList: !album && Boolean(albums[next]) }, '', url);
    setRoute({ path: next, from: path });
  }

  return (
    <div onClick={navigate}>
      {(!album || homeVisited.current) && (
        <div hidden={Boolean(album)}>
          <Home />
        </div>
      )}
      {album && <Album key={path} album={album} />}
    </div>
  );
}
