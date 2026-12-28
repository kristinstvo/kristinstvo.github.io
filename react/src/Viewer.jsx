import { useLayoutEffect, useRef, useState } from 'react';

const scales = [1, 1.5, 2, 3, 4];
const clamp = (value, limit) => Math.max(-limit, Math.min(value, limit));

function Print({ photo, level, step }) {
  const viewport = useRef(null);
  const image = useRef(null);
  const pan = useRef({ x: 0, y: 0 });
  const drag = useRef(null);
  const [source, setSource] = useState(() => {
    const thumb = document.getElementById(photo.id).querySelector('img');
    return thumb.naturalWidth ? thumb.currentSrc : photo.view || photo.img.src;
  });
  // Print is keyed by frame. Start the largest file on open, independently of zoom.
  useLayoutEffect(() => {
    const initial = image.current.src;
    const maximum = new URL(photo.href, document.baseURI).href;
    if (initial === maximum) return;

    let active = true;
    let best = 0;
    const pending = new Set();
    async function load(url, quality) {
      const next = new Image();
      pending.add(next);
      next.fetchPriority = quality === 2 ? 'high' : 'auto';
      next.src = url;
      try {
        await next.decode();
        if (active && quality > best) {
          best = quality;
          setSource(next.src);
        }
      } catch {
        // Keep the current resolution if a download fails or the visitor moves on.
      } finally {
        pending.delete(next);
      }
    }
    load(maximum, 2);
    // The local intermediate can arrive before the cloud file, never replace it.
    if (photo.view) {
      const intermediate = new URL(photo.view, document.baseURI).href;
      if (intermediate !== initial && intermediate !== maximum) load(intermediate, 1);
    }
    return () => {
      active = false;
      for (const request of pending) request.removeAttribute('src');
    };
  }, [photo]);
  function position() {
    const box = viewport.current,
      img = image.current;
    const { clientWidth: w, clientHeight: h } = box;
    const aspect = photo.img.width / photo.img.height;
    const scale = scales[level];
    const p = pan.current;
    p.x = clamp(p.x, Math.max(0, (Math.min(w, h * aspect) * scale - w) / 2));
    p.y = clamp(p.y, Math.max(0, (Math.min(h, w / aspect) * scale - h) / 2));
    img.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) scale(' + scale + ')';
  }
  useLayoutEffect(() => {
    const p = pan.current,
      scale = scales[level];
    p.x *= scale / (p.scale || 1);
    p.y *= scale / (p.scale || 1);
    p.scale = scale;
    position();
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    return () => {
      window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position);
    };
  }, [level]);
  function start(e) {
    if (!e.isPrimary || e.button !== 0 || (!level && e.pointerType !== 'touch')) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, origin: { ...pan.current } };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (level) e.currentTarget.classList.add('panning');
  }
  function move(e) {
    const d = drag.current;
    if (!level || d?.id !== e.pointerId) return;
    pan.current.x = d.origin.x + e.clientX - d.x;
    pan.current.y = d.origin.y + e.clientY - d.y;
    position();
  }
  function finish(e) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    e.currentTarget.classList.remove('panning');
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!level && e.type === 'pointerup' && Math.abs(dx) > Math.max(40, Math.abs(dy)))
      step(dx < 0 ? 1 : -1);
  }
  return (
    <div
      className={'photo-viewport zoom-transition' + (level ? ' zoomed' : '')}
      ref={viewport}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onLostPointerCapture={finish}
    >
      <img ref={image} src={source} alt={photo.caption} draggable={false} onLoad={position} />
    </div>
  );
}

export function Viewer({ photo, index, count, step, close }) {
  const dialog = useRef(null);
  const [level, setLevel] = useState(0);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => setLevel(0), [photo]);
  function zoom(delta) {
    setLevel((n) => Math.max(0, Math.min(scales.length - 1, n + delta)));
  }
  function keys(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
    if (e.key === '+' || e.key === '=') zoom(1);
    if (e.key === '-') zoom(-1);
    if (e.key === '0') setLevel(0);
  }
  return (
    <dialog
      ref={dialog}
      aria-label="photo viewer"
      onKeyDown={keys}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="viewer-tools">
        {[-1, 1].map((delta) => {
          const label = delta > 0 ? 'zoom in' : 'zoom out';
          return (
            <button
              key={delta}
              className={label.replace(' ', '-')}
              aria-label={label}
              title={label}
              aria-disabled={delta > 0 ? level === scales.length - 1 : !level}
              onClick={() => zoom(delta)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10" cy="10" r="7.5" />
                <path d={'m15.5 15.5 6 6M6.5 10h7' + (delta > 0 ? 'M10 6.5v7' : '')} />
              </svg>
            </button>
          );
        })}
        <button className="close" aria-label="close" onClick={close} autoFocus>
          ×
        </button>
      </div>
      <Print key={photo.id} photo={photo} level={level} step={step} />
      <div className="viewer-nav">
        <button className="prev" aria-label="previous photo" onClick={() => step(-1)}>
          ←
        </button>
        <span aria-live="polite">
          {index + 1} / {count}
        </span>
        <button className="next" aria-label="next photo" onClick={() => step(1)}>
          →
        </button>
      </div>
    </dialog>
  );
}
