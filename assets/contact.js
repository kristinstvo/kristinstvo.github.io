const footer = document.querySelector('.contact');
const mark = footer.querySelector('.wordmark');
const links = footer.querySelectorAll('.contact-links a');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const context = document.createElement('canvas').getContext('2d');

function measure(text) {
  const style = getComputedStyle(text);
  context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
  context.letterSpacing = style.letterSpacing;
  const metrics = context.measureText(text.textContent);
  if (metrics.actualBoundingBoxLeft !== 0 || metrics.actualBoundingBoxRight !== metrics.width) {
    return metrics;
  }

  // WebKit can report the full advance, including blank side bearings. Trace
  // the intact string so the SVG keeps the font's own kerning and tracking.
  const canvas = document.createElement('canvas');
  const scale = text instanceof SVGTextElement ? 4 : 8;
  const baseline = Math.ceil(metrics.actualBoundingBoxAscent) + 2;
  canvas.width = Math.ceil((metrics.width + 16) * scale);
  canvas.height = Math.ceil((baseline + metrics.actualBoundingBoxDescent + 2) * scale);
  const ctx = canvas.getContext('2d');
  ctx.font = context.font;
  ctx.letterSpacing = style.letterSpacing;
  ctx.scale(scale, scale);
  ctx.fillText(text.textContent, 8, baseline);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let left = canvas.width, right = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 8) continue;
    const x = Math.floor(i / 4) % canvas.width;
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
  }
  if (right <= left) return metrics;
  return {
    rasterized: true,
    actualBoundingBoxLeft: 8 - left / scale,
    actualBoundingBoxRight: right / scale - 8,
    actualBoundingBoxAscent: metrics.actualBoundingBoxAscent,
    actualBoundingBoxDescent: metrics.actualBoundingBoxDescent,
  };
}

// Read the horizontal guides even when the header has scrolled offscreen.
function alignMark() {
  const star = document.querySelector('header .brand svg').getBoundingClientRect();
  const lastLink = document.querySelector('header nav a:last-child');
  const icon = lastLink.querySelector('svg').getBoundingClientRect();
  const label = lastLink.querySelector('span');
  const metrics = icon.width ? null : measure(label);
  // The envelope outline is inset 2 units with a 1.9-unit stroke in a 24-unit icon.
  const right = icon.width
    ? icon.right - icon.width * (2 - 1.9 / 2) / 24
    : label.getBoundingClientRect().left + metrics.actualBoundingBoxRight;
  const scale = metrics?.rasterized ? devicePixelRatio : 1;
  footer.style.setProperty('--mark-left', Math.round(star.left) + 'px');
  footer.style.setProperty('--mark-right', footer.clientWidth - Math.round(right * scale) / scale + 'px');
}

// Fit the viewBox to the loaded glyphs and trace the same outline for the links.
function letterTops() {
  const text = mark.querySelector('text');
  const canvas = context.canvas;
  canvas.width = 1000;
  canvas.height = 164;
  const metrics = measure(text);
  const left = -metrics.actualBoundingBoxLeft;
  const top = -metrics.actualBoundingBoxAscent - 2;
  const width = metrics.actualBoundingBoxRight - left;
  const height = metrics.actualBoundingBoxDescent - top + 2;
  mark.setAttribute('viewBox', [left, top, width, height].join(' '));
  context.scale(canvas.width / width, canvas.height / height);
  context.fillText(text.textContent, -left, -top);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return Array.from({length: canvas.width}, (_, x) => {
    let y = 0;
    while (y < canvas.height && pixels[4 * (x + y * canvas.width) + 3] < 128) y++;
    return y / canvas.height;
  });
}

// A pill is a line with a circular cap at each end. Find the lowest position
// where neither the straight edge nor the caps intersect the lettering.
function landing(tops, x, angle, radius, halfLine) {
  const a = angle * Math.PI / 180;
  const dx = halfLine * Math.cos(a);
  const dy = halfLine * Math.sin(a);
  const shift = radius * Math.sin(a);
  const slope = Math.tan(a);
  const offset = radius / Math.cos(a);
  const limit = Math.min(tops.length - 1, x + dx + radius);
  let y = Infinity;
  for (let i = Math.max(0, Math.ceil(x - dx - radius)); i <= limit; i++) {
    const d = i - x;
    const edge = Math.abs(d + shift) <= dx
      ? d * slope + offset
      : Math.sign(d + shift) * dy + Math.sqrt(Math.max(0, radius ** 2 - (Math.abs(d) - dx) ** 2));
    y = Math.min(y, tops[i] - edge);
  }
  return y;
}

let outline;
let entered = false;
function drop(animate) {
  if (!footer.offsetWidth) return;
  outline ??= letterTops();
  const bounds = mark.getBoundingClientRect();
  const unit = bounds.width / outline.length;
  const tops = outline.map(y => y * bounds.height / unit);
  const height = footer.querySelector('.contact-links').offsetHeight / unit;
  links.forEach((link, index) => {
    const radius = link.offsetHeight / (2 * unit);
    const halfLine = link.offsetWidth / (2 * unit) - radius;
    const floor = (x, angle) => landing(tops, x, angle, radius, halfLine);
    // Use each link's untransformed position in the flex row as its landing point.
    const x = (link.offsetLeft + link.offsetWidth / 2) / unit;
    // Settle at the most stable angle between neighboring ascenders.
    let tilt = 0, lowest = floor(x, 0);
    for (let a = -36; a <= 36; a++) {
      const y = floor(x, a);
      if (y > lowest) {
        tilt = a;
        lowest = y;
      }
    }
    const pose = (at, angle, y = floor(at, angle)) =>
      'translateY(50%) translate(' + (at - x) * unit + 'px,' + y * unit + 'px) rotate(' + angle + 'deg)';
    const rest = pose(x, tilt, lowest);
    link.getAnimations().filter(animation => animation.id === 'fall').forEach(animation => animation.cancel());
    link.style.transform = rest;
    if (!animate || reduced.matches || link.matches(':focus-visible')) return;

    // Each impact changes both the spin and the horizontal velocity.
    const direction = Math.sign(index - (links.length - 1) / 2);
    const drift = direction * Math.min(95, Math.min(x, 1000 - x) - halfLine - radius);
    const first = x + drift * .58;
    const rebound = x + drift * .23;
    const lift = Math.min(height * .15, radius * 1.4);
    link.animate([
      {offset: 0, transform: pose(x + drift, index % 2 ? 32 : -46, -height - radius * 3), easing: 'ease-in'},
      {offset: .46, transform: pose(first, index ? -12 : 24), easing: 'ease-out'},
      {offset: .63, transform: pose(rebound, tilt - 9, floor(rebound, tilt - 9) - lift), easing: 'ease-in'},
      {offset: .79, transform: pose(x, tilt + 6), easing: 'ease-out'},
      {offset: .89, transform: pose(x, tilt - 2, floor(x, tilt - 2) - lift * .17), easing: 'ease-in'},
      {offset: 1, transform: rest}
    ], {id: 'fall', duration: index % 2 ? 1640 : 1330, delay: index * 210, fill: 'backwards'});
  });
}

document.fonts.ready.then(() => {
  const trigger = .48;
  let initialSize = true;
  new ResizeObserver(() => {
    if (!footer.offsetWidth) return;
    alignMark();
    if (!initialSize || !entered) drop(false);
    initialSize = false;
  }).observe(footer);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) entered = false;
    if (!entered && entry.intersectionRatio >= trigger) {
      entered = true;
      drop(true);
    }
  }, {threshold: [0, trigger]}).observe(footer);
});
footer.addEventListener('focusin', () => drop(false));
reduced.addEventListener('change', () => drop(false));
