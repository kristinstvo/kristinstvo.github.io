for (const trigger of document.querySelectorAll('.brand, .name')) {
  const reveal = open => trigger.setAttribute('aria-expanded', String(open));
  trigger.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') reveal(true);
  });
  trigger.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') reveal(false);
  });
  trigger.addEventListener('click', event => {
    if (event.pointerType !== 'mouse') reveal(trigger.getAttribute('aria-expanded') !== 'true');
  });
  trigger.addEventListener('blur', () => reveal(false));
  document.addEventListener('pointerdown', event => {
    if (!trigger.contains(event.target)) reveal(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') reveal(false);
  });
}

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
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
