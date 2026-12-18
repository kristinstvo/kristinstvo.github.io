const footer = document.querySelector('.contact');
const mark = footer.querySelector('.wordmark');
const links = footer.querySelectorAll('.contact-links a');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Trace the top of each letter once in the SVG's own coordinates. This also
// accounts for devices that render the fallback font instead of Helvetica.
function letterTops() {
  const canvas = document.createElement('canvas');
  canvas.width = mark.viewBox.baseVal.width;
  canvas.height = mark.viewBox.baseVal.height;
  const ctx = canvas.getContext('2d');
  const text = mark.querySelector('text');
  const style = getComputedStyle(text);
  ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
  ctx.letterSpacing = style.letterSpacing;
  ctx.translate(text.x.baseVal[0].value, text.y.baseVal[0].value);
  ctx.scale(text.textLength.baseVal.value / ctx.measureText(text.textContent).width, 1);
  ctx.fillText(text.textContent, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return Array.from({length: canvas.width}, (_, x) => {
    let y = 0;
    while (y < canvas.height && pixels[4 * (x + y * canvas.width) + 3] < 128) y++;
    return y;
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

let tops;
let entered = false;
function drop(animate) {
  tops ??= letterTops();
  const unit = mark.getBoundingClientRect().width / tops.length;
  const height = footer.querySelector('.contact-links').offsetHeight / unit;
  links.forEach((link, index) => {
    const radius = link.offsetHeight / (2 * unit);
    const halfLine = link.offsetWidth / (2 * unit) - radius;
    const floor = (x, angle) => landing(tops, x, angle, radius, halfLine);
    const x = index ? 650 : Math.min(293, 420 - halfLine - radius);
    // Settle at the most stable angle between neighboring ascenders.
    let tilt = 0, lowest = floor(x, 0);
    for (let a = -36; a <= 36; a++) {
      const y = floor(x, a);
      if (y > lowest) {
        tilt = a;
        lowest = y;
      }
    }
    const pose = (x, angle, y = floor(x, angle)) =>
      'translate(-50%, -50%) translate(' + (x - 500) * unit + 'px,' + y * unit + 'px) rotate(' + angle + 'deg)';
    const rest = pose(x, tilt, lowest);
    link.getAnimations().filter(animation => animation.id === 'fall').forEach(animation => animation.cancel());
    link.style.transform = rest;
    if (!animate || reduced.matches || link.matches(':focus-visible')) return;

    // Each impact changes both the spin and the horizontal velocity.
    const direction = index ? 1 : -1;
    const first = x + direction * 55;
    const rebound = x + direction * 22;
    const lift = Math.min(height * .15, radius * 1.4);
    link.animate([
      {offset: 0, transform: pose(x + direction * 95, index ? 32 : -46, -height - radius * 3), easing: 'ease-in'},
      {offset: .46, transform: pose(first, index ? -12 : 24), easing: 'ease-out'},
      {offset: .63, transform: pose(rebound, tilt - 9, floor(rebound, tilt - 9) - lift), easing: 'ease-in'},
      {offset: .79, transform: pose(x, tilt + 6), easing: 'ease-out'},
      {offset: .89, transform: pose(x, tilt - 2, floor(x, tilt - 2) - lift * .17), easing: 'ease-in'},
      {offset: 1, transform: rest}
    ], {id: 'fall', duration: index ? 1640 : 1330, delay: index ? 210 : 0, fill: 'backwards'});
  });
}

document.fonts.ready.then(() => {
  const trigger = .48;
  let initialSize = true;
  new ResizeObserver(() => {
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
