// Run against the local or hybrid preview, with desktop Chrome installed.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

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
  assert.deepEqual(errors, []);
  console.log(paths.length, 'albums, direct links and retry OK');
} finally {
  await browser.close();
}
