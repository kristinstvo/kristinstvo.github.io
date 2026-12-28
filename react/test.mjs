// Run against the local or hybrid preview, with desktop Chrome installed.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const baseURL = 'http://127.0.0.1:' + (process.env.PORT || 4302);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function pageFor(width) {
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: width < 500 ? 812 : 900 },
    isMobile: width < 500,
    hasTouch: width < 500,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(6000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  return page;
}

async function checkPreview(page) {
  const card = page.locator('.preview');
  const last = page.locator('#places > :last-child');
  const footer = page.locator('#contact');
  const scroll = (y) =>
    page.evaluate(async (y) => {
      window.scrollTo(0, y);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, y);
  const { height } = page.viewportSize();
  const base = await page.evaluate(() => scrollY);
  const start = await card.boundingBox();
  const row = await last.boundingBox();
  const footerTop = (await footer.boundingBox()).y;
  const release = base + footerTop - height;
  assert(Math.abs(start.y + start.height - height * .97) < 1);
  assert(footerTop - row.y - row.height > 12);
  if (base > 0) {
    // The cover enters beside Bali, then sticks before the tabs reach the top.
    const first = page.locator('#places > :first-child');
    const enter = base + (await first.boundingBox()).y - start.y;
    await scroll(enter - 40);
    assert(Math.abs((await card.boundingBox()).y - (await first.boundingBox()).y) < 1);
    await scroll(enter + 40);
    assert.deepEqual(await card.boundingBox(), start);
  }
  await scroll((base + release) / 2);
  assert.deepEqual(await card.boundingBox(), start);
  await scroll(release - 2);
  assert.deepEqual(await card.boundingBox(), start);
  assert(await last.evaluate((el) => el.classList.contains('selected')));
  assert.equal(await card.getAttribute('href'), null);
  assert(await card.locator('#album-soon.selected').isVisible());
  await scroll(release + 100);
  assert(Math.abs((await footer.boundingBox()).y - height + 100) < 1);
  assert(Math.abs((await card.boundingBox()).y - start.y + 100) < 1);
  assert(Math.abs((await last.boundingBox()).y - row.y + release + 100 - base) < 1);
  await scroll(base);
  assert.deepEqual(await card.boundingBox(), start);
  assert.equal(await card.evaluate((el) => el.pathname), '/bali/');
  await page.click('#people-tab');
  assert((await footer.boundingBox()).y < height);
  await page.click('#people button');
  assert(await card.locator('#album-soon.selected').isVisible());
  assert.equal(await card.getAttribute('href'), null);
  await page.click('#places-tab');
}

try {
  for (const width of [390, 1440]) {
    const p = await pageFor(width);
    await p.goto('/#photos');
    await p.waitForSelector('#places .selected');
    assert.deepEqual(await p.locator('#places button').allTextContents(), [
      'seoul', 'hong kong', 'sri lanka', 'dubai', 'erevan', 'tokyo', 'tbilisi',
    ]);
    assert.deepEqual(await p.locator('#people button').allTextContents(), ['kostya']);
    const position = () => p.evaluate(() => [performance.timeOrigin, scrollY]);
    if (width === 1440) await checkPreview(p);
    const before = await position();
    let allow;
    const gate = new Promise((r) => {
      allow = r;
    });
    const hold = async (route) => {
      await gate;
      await route.continue();
    };
    await p.route('**/media/**', hold);
    await p.click('#places a[href="/china/"]');
    await p.waitForSelector('.gallery picture[data-status="loading"]');
    const geometry = () =>
      p
        .locator('.gallery picture')
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
    const grid = await geometry();
    assert.equal(grid.length, 20);
    assert(grid.every((r) => r.height > 0 && r.width > 0));
    allow();
    await p.waitForSelector('.gallery picture[data-status="ready"]');
    await p.unroute('**/media/**', hold);
    assert.deepEqual(await geometry(), grid);
    assert.equal(await p.locator('nav:visible, .brand:visible').count(), 0);
    const header = p.locator('.album-page header');
    const start = await header.boundingBox();
    assert.equal(start.y, 0);
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    assert((await position())[1] > 0);
    assert.deepEqual(await header.boundingBox(), start);
    assert.equal((await p.locator('.album-page footer span').boundingBox()).x, start.x);
    await p.evaluate(() => window.scrollTo(0, 0));
    await p
      .locator('.gallery a')
      .first()
      .click({ position: { x: 10, y: 10 } });
    await p.waitForSelector('dialog[open]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.locator('dialog span').textContent(), '2 / 20');
    await p.click('.zoom-in');
    await p.waitForSelector('.zoomed');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'detached' });
    await p.click('.back');
    await p.waitForSelector('#places:visible');
    assert.deepEqual(await position(), before);
    await p.goForward();
    await p.waitForSelector('.gallery');
    await p.goBack();
    await p.waitForSelector('#places:visible');
    await p.click('#people-tab');
    await p.click('#people a');
    await p.waitForSelector('.gallery');
    await p.click('.back');
    await p.waitForSelector('#people:visible');
    assert.equal((await position())[0], before[0]);
    await p.click('#people a');
    await p.waitForSelector('.gallery');
    await p.reload();
    await p.click('.back');
    await p.waitForSelector('#people .selected');
    assert(await p.locator('#places').isHidden());

    // Enter an album before the list reaches the top, then change viewport height.
    await p.click('#places-tab');
    await p.evaluate(() => window.scrollBy(0, -250));
    assert((await p.locator('#photos').boundingBox()).y > 200);
    await p.click('#places a[href="/bali/"]');
    await p.waitForSelector('.gallery');
    await p.setViewportSize({ width, height: 1040 });
    await p.goBack();
    await p.waitForSelector('#places:visible');
    assert(Math.abs((await p.locator('#photos').boundingBox()).y) <= 1);
    assert.equal(await p.locator('#photos .album-link').count(), 0);
    await p.click('header a[href="#contact"]');
    await p.waitForSelector('header.on-contact');
    // The light About background must not cover the dark footer photo.
    const nav = p.locator('header nav');
    assert.equal(await nav.evaluate((el) => getComputedStyle(el).color), 'rgb(255, 255, 255)');
    assert.equal(await p.locator('header').evaluate((el) => getComputedStyle(el, '::before').opacity), '0');
    await p.click('header a[href="#photos"]');
    await p.waitForSelector('header.on-photos:not(.on-contact)');
    assert.equal(await nav.evaluate((el) => getComputedStyle(el).color), 'rgb(16, 16, 16)');
    await p.close();
    console.log(width, 'stable layout, SPA, viewer, back/forward, categories OK');
  }
  const p = await pageFor(1280);
  await p.goto('/photos/');
  await p.waitForSelector('#places .selected');
  await p.evaluate(() => document.fonts.ready);
  await checkPreview(p);
  const paths = await p.locator('.albums a').evaluateAll((links) => links.map((link) => link.pathname));
  await p.click('header nav a[href="#about"]');
  await p.waitForSelector('#about:visible');
  assert.equal(new URL(p.url()).pathname, '/');
  for (const path of paths) {
    await p.goto(path);
    await p.waitForSelector('picture[data-status="ready"]');
    assert.equal(await p.locator('header nav').count(), 0);
    assert(await p.locator('header.intro h1').isVisible());
    assert.equal((await p.locator('.album-page footer').innerText()).trim(), '© kristina popova');
    assert.equal(await p.locator('.album-page footer a').count(), 0);
    assert.equal(
      await p.locator('link[rel=canonical]').getAttribute('href'),
      'https://kristinstvo.com' + path,
    );
    assert.equal(
      await p.locator('.gallery a').count(),
      Number((await p.locator('.intro p').textContent()).match(/\d+/)[0]),
    );
    await p.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 1280]) {
      await p.setViewportSize({ width, height: 900 });
      const fits = await p.locator('header.intro').evaluate((header) => {
        const title = document.createRange();
        title.selectNodeContents(header.querySelector('h1'));
        const caption = header.querySelector('p');
        const details = caption.getBoundingClientRect();
        const arrow = header.querySelector('.back svg').getBoundingClientRect();
        const centerY = (rect) => rect.top + rect.height / 2;
        const gallery = document.querySelector('.gallery').getBoundingClientRect();
        return (
          title.getClientRects().length === 1 &&
          title.getBoundingClientRect().right < details.left &&
          getComputedStyle(caption).textAlign === 'right' &&
          Math.abs(centerY(details) - centerY(arrow)) < 1 &&
          details.bottom < gallery.top &&
          Math.abs(details.right - gallery.right) < 1 &&
          document.documentElement.scrollWidth <= innerWidth
        );
      });
      assert(fits, path + ' header at ' + width);
    }
  }
  await p.goto('/bangkok/#piece-5744');
  await p.waitForSelector('dialog[open]');
  await p.click('dialog .close');
  await p.waitForSelector('dialog', { state: 'detached' });
  assert.equal(new URL(p.url()).hash, '');
  await p.click('.back');
  await p.waitForSelector('#places .selected');
  assert.equal(new URL(p.url()).pathname, '/photos/');
  await p.route('**/media/bangkok-hq/5744-*', (r) => r.abort());
  await p.click('#places a[href="/bangkok/"]');
  await p.waitForSelector('#piece-5744 picture[data-status="failed"]');
  await p.unroute('**/media/bangkok-hq/5744-*');
  await p.click('#piece-5744');
  await p.waitForSelector('#piece-5744 picture[data-status="ready"]');

  // Substitute local WebPs for the cloud URLs so tests can run offline.
  await p.goto('/istanbul/');
  await p.waitForSelector('#piece-6218 picture[data-status="ready"]');
  const original = (id) => p.locator('#piece-' + id).evaluate((a) => a.href);
  const first = await original(6218);
  const second = await original(6304);
  const viewerShows = (suffix) =>
    p.waitForFunction((suffix) => {
      const img = document.querySelector('dialog img');
      return img?.naturalWidth && img.currentSrc.endsWith(suffix);
    }, suffix);
  const fixture = (url) =>
    fileURLToPath(
      new URL(
        '..' + url.slice(url.indexOf('/media/')).replace('-zoom.webp', '-1920.webp'),
        import.meta.url,
      ),
    );
  let release;
  const delayed = new Promise((resolve) => {
    release = resolve;
  });
  await p.route(first, async (route) => {
    await delayed;
    await route.fulfill({ path: fixture(first), contentType: 'image/webp' });
  });
  await p.route(second, (route) => route.fulfill({ path: fixture(second), contentType: 'image/webp' }));
  const started = p.waitForRequest(first);
  await p.click('#piece-6218');
  await started;
  await viewerShows('/6218-1920.webp');
  await p.keyboard.press('ArrowRight');
  await viewerShows(second);
  release();
  await p.click('.zoom-in');
  await p.click('.zoom-out');
  await viewerShows(second);
  await p.keyboard.press('ArrowLeft');
  await viewerShows(first);
  assert.equal(await p.locator('dialog img').evaluate((img) => img.naturalWidth), 1920);
  await p.click('dialog .close');
  await p.waitForSelector('dialog', { state: 'detached' });
  // Use a fresh frame so Chrome cannot reuse the previously decoded original.
  const third = await original(6417);
  await p.route(third, (route) => route.abort());
  const failed = p.waitForEvent('requestfailed', (request) => request.url() === third);
  await p.click('#piece-6417');
  await failed;
  await viewerShows('/6417-1920.webp');
  // A direct album should return to the correct list even before its controls load.
  let resumeTabs;
  const tabsReady = new Promise((resolve) => {
    resumeTabs = resolve;
  });
  await p.route('**/assets/photos.js*', async (route) => {
    await tabsReady;
    await route.continue();
  });
  await p.goto('/album/');
  await p.click('.back');
  await p.waitForSelector('#people a:visible');
  assert(await p.locator('#places').isHidden());
  assert.equal((await p.locator('#photos').boundingBox()).y, 0);
  resumeTabs();
  await p.waitForSelector('#people .selected');
  console.log('Full resolution on open, fast navigation, zoom and offline fallback OK');
  assert.deepEqual(errors, []);
  console.log(paths.length, 'albums, direct links and retry OK');
} finally {
  await browser.close();
}
