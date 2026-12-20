/* Headless gameplay smoke test. Start the API and Vite first.
   From frontend: node tests/gameplay-smoke.cjs
*/
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const base = process.env.BEATFORGE_URL || 'http://localhost:5173';
const api = process.env.BEATFORGE_API_URL || 'http://localhost:3000';
const screenshots = fs.mkdtempSync(path.join(os.tmpdir(), 'beatforge-gameplay-'));

async function openHard(page) {
  await page.route('https://www.youtube.com/**', (route) => route.abort());
  await page.goto(base);
  await page.getByRole('button', { name: /Neon Ensemble Overdrive/ }).click();
  await page.getByRole('button', { name: 'Hard', exact: true }).click();
  const part = page.getByLabel('Band part');
  const listing = await (await fetch(api + '/beatmaps?search=Neon%20Ensemble')).json();
  const seed = listing.data.find((item) => item.title === 'Neon Ensemble Overdrive');
  assert.ok(seed, 'Seed song is required');
  const map = await (await fetch(api + '/beatmaps/' + seed.id)).json();
  const chart = map.charts.find((c) => c.difficulty === 'HARD');
  if (await part.count()) await part.selectOption(chart.bandPart);
  await page.getByRole('button', { name: /Play solo/ }).click();
  await page.getByRole('heading', { name: 'Ready to play?' }).waitFor();
  await page.getByLabel('Audio', { exact: true }).selectOption('click');
  return chart;
}

async function checkWidth(page) {
  const size = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(size.content <= size.viewport, 'Horizontal overflow ' + JSON.stringify(size));
}
async function inViewport(locator) {
  const box = await locator.boundingBox();
  const viewport = locator.page().viewportSize();
  assert.ok(
    box && viewport && box.y >= 0 && box.y + box.height <= viewport.height,
    'Control must fit vertically in the viewport',
  );
}

async function runChart(page, chart, touch) {
  const { prepareNotes, EIGHT_KEYS, FALL_MS } = await import('../src/gameplay.ts');
  const notes = prepareNotes(chart, true);
  assert.equal(new Set(notes.map((n) => n.lane)).size, 8);
  const events = notes
    .flatMap((n) => [
      { time: n.timeMs, lane: n.lane, down: true },
      { time: n.timeMs + Math.max(20, n.durationMs), lane: n.lane, down: false },
    ])
    .sort((a, b) => a.time - b.time);
  // Freeze the browser clock before starting so input timestamps are deterministic.
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.getByRole('button', { name: 'Start session' }).dispatchEvent('click');
  const lanes = page.locator('.play-lane');
  await lanes.first().waitFor();
  assert.equal(await lanes.count(), 8);
  if (touch) {
    await page.screenshot({ path: path.join(screenshots, 'portrait-play.png') });
    await page.setViewportSize({ width: 812, height: 375 });
    await checkWidth(page);
    assert.equal(await lanes.count(), 8, 'Rotation must preserve the session');
    await page.screenshot({ path: path.join(screenshots, 'landscape-play.png') });
    await page.setViewportSize({ width: 375, height: 812 });
  } else {
    await page.screenshot({ path: path.join(screenshots, 'desktop-play.png') });
  }
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const points = new Map();
  async function input(lane, down) {
    if (!touch) {
      if (down) await page.keyboard.down(EIGHT_KEYS[lane]);
      else await page.keyboard.up(EIGHT_KEYS[lane]);
      return;
    }
    if (down) {
      const box = await lanes.nth(lane).boundingBox();
      assert.ok(box, 'Lane must be visible');
      points.set(lane, { x: box.x + box.width / 2, y: box.y + box.height * 0.8, id: lane });
    } else points.delete(lane);
    await cdp.send('Input.dispatchTouchEvent', {
      type: down ? 'touchStart' : 'touchEnd',
      touchPoints: [...points.values()],
    });
  }
  let elapsed = -FALL_MS;
  let paused = false;
  let rotated = false;
  for (const event of events) {
    await page.clock.runFor(event.time - elapsed);
    elapsed = event.time;
    await input(event.lane, event.down);
    if (!paused && elapsed >= 1200) {
      await page.keyboard.press('Escape');
      await page.getByRole('heading', { name: 'Paused' }).waitFor();
      const before = await page.locator('.play-stat').first().innerText();
      await page.clock.runFor(1000);
      assert.equal(await page.locator('.play-stat').first().innerText(), before);
      await page.getByRole('button', { name: 'Resume', exact: true }).dispatchEvent('click');
      paused = true;
    }
    if (touch && !rotated && elapsed >= 1200 && !event.down) {
      await page.screenshot({ path: path.join(screenshots, 'portrait-midgame.png') });
      await page.setViewportSize({ width: 812, height: 375 });
      await checkWidth(page);
      assert.equal(await lanes.count(), 8, 'Rotation must preserve the session');
      await inViewport(page.locator('.play-hitline'));
      await inViewport(page.getByRole('button', { name: /Pause/ }));
      await page.screenshot({ path: path.join(screenshots, 'landscape-midgame.png') });
      await page.setViewportSize({ width: 375, height: 812 });
      rotated = true;
    }
  }
  await page.clock.runFor(600);
  await page.getByText('Solo results').waitFor();
  const perfect = await page
    .locator('.play-counts span')
    .filter({ hasText: 'perfect' })
    .innerText();
  assert.equal(Number(perfect.match(/\d+/)?.[0]), notes.length, 'All notes should be perfect');
  if (cdp) await cdp.detach();
}

(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'msedge',
    headless: true,
  });
  try {
    for (const touch of [false, true]) {
      const context = await browser.newContext({
        viewport: touch ? { width: 375, height: 812 } : { width: 1440, height: 900 },
        isMobile: touch,
        hasTouch: touch,
      });
      const page = await context.newPage();
      const chart = await openHard(page);
      await checkWidth(page);
      await page.screenshot({
        path: path.join(screenshots, touch ? 'portrait-ready.png' : 'desktop-ready.png'),
      });
      if (touch) {
        await page.setViewportSize({ width: 812, height: 375 });
        await checkWidth(page);
        await inViewport(page.getByRole('button', { name: 'Start session' }));
        await page.screenshot({ path: path.join(screenshots, 'landscape-ready.png') });
        await page.setViewportSize({ width: 375, height: 812 });
      }
      await runChart(page, chart, touch);
      await checkWidth(page);
      await page.screenshot({
        path: path.join(screenshots, touch ? 'portrait-results.png' : 'desktop-results.png'),
      });
      await context.close();
    }
    console.log('Gameplay smoke passed. Screenshots:', screenshots);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
