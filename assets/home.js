const nameButton = document.querySelector('.name');
const photos = document.querySelector('#photos');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function reveal(open) {
  nameButton.setAttribute('aria-expanded', String(open));
  if (!open) {
    photos.style.removeProperty('--dx');
    photos.style.removeProperty('--dy');
    photos.style.removeProperty('--tilt');
  }
}

nameButton.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') reveal(true);
});
nameButton.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse') reveal(false);
});
nameButton.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  const x = event.clientX / innerWidth - .5;
  const y = Math.max(-.12, Math.min(.12, event.clientY / innerHeight - .5));
  photos.style.setProperty('--dx', -x * 5 + 'vw');
  photos.style.setProperty('--dy', -y * 12 + 'vh');
  photos.style.setProperty('--tilt', x * 7 + 'deg');
});
nameButton.addEventListener('click', () => {
  reveal(nameButton.getAttribute('aria-expanded') !== 'true');
});
nameButton.addEventListener('blur', () => reveal(false));
document.addEventListener('pointerdown', event => {
  if (!nameButton.contains(event.target)) reveal(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') reveal(false);
});

for (const button of document.querySelectorAll('nav button')) {
  const dialog = document.getElementById(button.getAttribute('aria-controls'));
  button.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
