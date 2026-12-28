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
try {
  for (const width of [390, 1440]) {
    const p = await pageFor(width);
    await p.goto('/#photos');
    await p.waitForSelector('#places .selected');
    const position = () => p.evaluate(() => [performance.timeOrigin, scrollY]);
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
    await p.close();
    console.log(width, 'stable layout, SPA, viewer, back/forward, categories OK');
  }
  const p = await pageFor(1280);
  await p.goto('/photos/');
  await p.waitForSelector('#places .selected');
  const paths = await p.locator('.albums a').evaluateAll((links) => links.map((link) => link.pathname));
  await p.click('header nav a[href="#about"]');
  await p.waitForSelector('#about:visible');
  assert.equal(new URL(p.url()).pathname, '/');
  for (const path of paths) {
    await p.goto(path);
    await p.waitForSelector('picture[data-status="ready"]');
    assert.equal(
      await p.locator('link[rel=canonical]').getAttribute('href'),
      'https://kristinstvo.com' + path,
    );
    assert.equal(
      await p.locator('.gallery a').count(),
      Number((await p.locator('.intro p').textContent()).match(/\d+/)[0]),
    );
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await p.goto('/bangkok/#piece-5744');
  await p.waitForSelector('dialog[open]');
  await p.click('dialog .close');
  await p.waitForSelector('dialog', { state: 'detached' });
  assert.equal(new URL(p.url()).hash, '');
  await p.click('.back');
  await p.waitForSelector('#places .selected');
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
  console.log('Full resolution on open, fast navigation, zoom and offline fallback OK');
  assert.deepEqual(errors, []);
  console.log(paths.length, 'albums, direct links and retry OK');
} finally {
  await browser.close();
}
