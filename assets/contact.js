const footer = document.querySelector('.contact');
const mark = footer.querySelector('.wordmark');
const links = footer.querySelectorAll('.contact-links a');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const context = document.createElement('canvas').getContext('2d');

function measure(text) {
  const style = getComputedStyle(text);
  context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
  context.letterSpacing = style.letterSpacing;
  return context.measureText(text.textContent);
}

// Read the horizontal guides even when the header has scrolled offscreen.
function alignMark() {
  const star = document.querySelector('header .brand svg').getBoundingClientRect();
  const photos = document.querySelector('header nav a:last-child');
  const icon = photos.querySelector('svg').getBoundingClientRect();
  const label = photos.querySelector('span');
  // The camera outline is inset 2 units with a 1.9-unit stroke in a 24-unit icon.
  const right = icon.width
    ? icon.right - icon.width * (2 - 1.9 / 2) / 24
    : label.getBoundingClientRect().left + measure(label).actualBoundingBoxRight;
  footer.style.setProperty('--mark-left', Math.round(star.left) + 'px');
  footer.style.setProperty('--mark-right', footer.clientWidth - Math.round(right) + 'px');
}

// Fit the viewBox to the loaded glyphs and trace the same outline for the links.
function letterTops() {
  const text = mark.querySelector('text');
  const canvas = context.canvas;
  canvas.width = 1000;
  canvas.height = 164;
  const metrics = measure(text);
  // Optical gaps between ink bounds in the 216-unit wordmark. The diagonal of v
  // can share horizontal space with the curve of o, but needs room beside t.
  const gaps = {kr: 10.5, ri: 10.5, is: 10.5, st: 4.5, ti: 10.5, in: 11, ns: 11, tv: 10.5, vo: -4};
  const letters = Array.from(text.textContent);
  let width = 0;
  const positions = letters.map((letter, i) => {
    const glyph = context.measureText(letter);
    if (i) width += gaps[letters[i - 1] + letter] ?? 10;
    const x = width + glyph.actualBoundingBoxLeft;
    width = x + glyph.actualBoundingBoxRight;
    return x;
  });
  text.setAttribute('x', positions.join(' '));
  const top = -metrics.actualBoundingBoxAscent - 2;
  const height = metrics.actualBoundingBoxDescent - top + 2;
  mark.setAttribute('viewBox', [0, top, width, height].join(' '));
  context.scale(canvas.width / width, canvas.height / height);
  letters.forEach((letter, i) => context.fillText(letter, positions[i], -top));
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
