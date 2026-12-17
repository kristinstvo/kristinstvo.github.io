const nameButton = document.querySelector('.name');
const reveal = open => nameButton.setAttribute('aria-expanded', String(open));

nameButton.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') reveal(true);
});
nameButton.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse') reveal(false);
});
nameButton.addEventListener('click', event => {
  if (event.pointerType === 'mouse') return;
  reveal(nameButton.getAttribute('aria-expanded') !== 'true');
});
nameButton.addEventListener('blur', () => reveal(false));
document.addEventListener('pointerdown', event => {
  if (!nameButton.contains(event.target)) reveal(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') reveal(false);
});

const projects = document.querySelector('.projects');
const views = document.querySelectorAll('.views button');
for (const view of views) {
  view.addEventListener('click', () => {
    projects.dataset.view = view.dataset.view;
    for (const option of views) option.setAttribute('aria-pressed', String(option === view));
  });
}

for (const button of document.querySelectorAll('[aria-haspopup="dialog"]')) {
  const dialog = document.getElementById(button.getAttribute('aria-controls'));
  const cover = button.querySelector('.cover');
  if (cover) dialog.prepend(cover.cloneNode(true));

  button.addEventListener('click', () => {
    dialog.showModal();
    button.setAttribute('aria-expanded', 'true');
  });
  dialog.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
