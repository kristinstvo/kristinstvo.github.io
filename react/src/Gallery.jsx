import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Viewer } from './Viewer.jsx';

const Frame = memo(function Frame({ photo, open }) {
  const [status, setStatus] = useState('loading');
  const [attempt, retry] = useState(0);
  const ref = useRef(null);
  const { id, className, style, href, img, caption, year, palette } = photo;
  useLayoutEffect(() => {
    const image = ref.current;
    let active = true;
    const ready = async () => {
      const url = image.currentSrc;
      try {
        await image.decode();
      } catch {
        /* Some browsers reject on srcset changes. */
      }
      if (active && image.currentSrc === url && image.naturalWidth) setStatus('ready');
    };
    const failed = () => setStatus('failed');
    if (image.complete) image.naturalWidth ? ready() : failed();
    image.addEventListener('load', ready);
    image.addEventListener('error', failed);
    return () => {
      active = false;
      image.removeEventListener('load', ready);
      image.removeEventListener('error', failed);
    };
  }, [attempt]);
  function select(e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (status === 'failed') {
      setStatus('loading');
      retry((n) => n + 1);
    } else open(photo);
  }
  return (
    <a
      id={id}
      href={href}
      aria-label={status === 'failed' ? 'Retry loading ' + caption : undefined}
      className={className}
      style={style}
      onClick={select}
    >
      <picture
        data-status={status}
        aria-busy={status === 'loading'}
        style={{
          aspectRatio: img.width + ' / ' + img.height,
          '--tl': palette[0],
          '--tr': palette[1],
          '--bl': palette[2],
          '--br': palette[3],
        }}
      >
        <img key={attempt} ref={ref} {...img} decoding="async" alt="" />
      </picture>
      <span>
        {caption} <small>{year}</small>
      </span>
    </a>
  );
});

export function Gallery({ album }) {
  const photos = useMemo(() => album.groups.flatMap((group) => group.frames), [album]);
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    function sync() {
      setIndex(photos.findIndex((photo) => '#' + photo.id === location.hash));
    }
    sync();
    addEventListener('hashchange', sync);
    return () => removeEventListener('hashchange', sync);
  }, [photos]);
  const open = useMemo(
    () => (photo) => {
      history.replaceState({ ...history.state, y: scrollY }, '');
      history.pushState({ ...history.state, fromGrid: true }, '', '#' + photo.id);
      setIndex(photos.indexOf(photo));
    },
    [photos],
  );
  function step(delta) {
    const next = (index + delta + photos.length) % photos.length;
    history.replaceState(history.state, '', '#' + photos[next].id);
    setIndex(next);
  }
  function close() {
    if (history.state?.fromGrid) history.back();
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      setIndex(-1);
    }
  }
  return (
    <>
      <section className="gallery" aria-label={album.label}>
        {album.groups.map(({ frames, ...layout }, i) => (
          <div {...layout} key={i}>
            {frames.map((photo) => (
              <Frame photo={photo} key={photo.id} open={open} />
            ))}
          </div>
        ))}
      </section>
      {index >= 0 && (
        <Viewer photo={photos[index]} index={index} count={photos.length} step={step} close={close} />
      )}
    </>
  );
}
