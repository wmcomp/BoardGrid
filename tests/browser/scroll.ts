import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import {
  afterPaint,
  cardGeometry,
  drag,
  fixture,
  openApp,
} from './fixtures.ts';

for (const [layout, css, dx, dy, x] of [
  [
    'centered',
    'main{width:410px!important}main>section{max-width:400px;margin-inline:auto}',
    47,
    65,
    0,
  ],
  ['RTL', 'main{direction:rtl}', 55, 65, 1],
  ['vertically centered', 'main{display:grid;align-content:center}', 0, 100, 0],
] as const) {
  test(`${layout} grids commit the visible cell after scrollbar reflow`, async (t) => {
    const page = await openApp(t, fixture, '?case=reflow');
    await page.addStyleTag({
      content: `main::-webkit-scrollbar{width:17px}${css}`,
    });
    const tile = page.locator('[data-board-card="a"]');
    const grid = page.locator('[data-board-grid]');
    const before = await grid.boundingBox();
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      dx,
      dy,
    );
    await afterPaint(page);
    const after = await grid.boundingBox();
    assert.ok(before && after && before.width > after.width);
    assert.ok(before.x !== after.x || before.y !== after.y);
    const preview = await cardGeometry(tile);
    assert.deepEqual(preview, [x, 1, 1, 1]);
    await page.mouse.up();
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), preview);
    assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
  });
}

for (const change of ['border', 'resize']) {
  test(`an external ${change} cancels a growing preview`, async (t) => {
    const page = await openApp(t, fixture, '?case=reflow');
    await page.addStyleTag({ content: 'main::-webkit-scrollbar{width:17px}' });
    const port = page.locator('main');
    if (change === 'border')
      await port.evaluate((node) => {
        node.style.height = '400px';
      });
    const tile = page.locator('[data-board-card="a"]');
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      0,
      65,
    );
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [0, 1, 1, 1]);
    assert.equal(
      await port.evaluate((node) => node.scrollHeight > node.clientHeight),
      change === 'resize',
    );
    await port.evaluate((node, action) => {
      if (action === 'border') node.style.borderLeft = '10px solid';
      else node.style.width = '410px';
    }, change);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await port.getAttribute('data-sent'), '0');
    assert.deepEqual(await cardGeometry(tile), [0, 0, 1, 1]);
  });
}

for (const mode of ['move', 'resize']) {
  const resizing = mode === 'resize';
  const field = resizing ? 'h' : 'y';
  const variable = resizing ? '--board-card-height' : '--board-card-position-y';
  async function start(page: Page, dy: number) {
    await page.addStyleTag({ content: 'main::-webkit-scrollbar{width:16px}' });
    const handle = resizing
      ? page.locator('[data-resize="s"]')
      : page.getByRole('button', { name: 'Переместить a' });
    await drag(page, handle, 0, dy);
  }
  test(`a scrollbar appearing during ${mode} preserves the preview on release`, async (t) => {
    for (const suffix of ['', '&stable', '&pixels', '&pixels&responsive']) {
      const page = await openApp(t, fixture, `?case=scroll${suffix}`);
      await afterPaint(page);
      await start(page, 65);
      await afterPaint(page);
      const main = page.locator('main');
      const tile = page.locator('[data-board-card="a"]');
      assert.equal(
        await tile.getAttribute('data-board-active'),
        'pointer',
        suffix,
      );
      assert.ok(
        await main.evaluate(
          (el) =>
            el.scrollHeight > el.clientHeight &&
            el.clientWidth < el.getBoundingClientRect().width,
        ),
      );
      await page.mouse.up();
      await afterPaint(page);
      assert.equal(
        await main.getAttribute(`data-${field}`),
        resizing ? '2' : '1',
        suffix,
      );
    }
  });
  test(`a real resize after a scrollbar during ${mode} still cancels pixel grid edits`, async (t) => {
    const page = await openApp(t, fixture, '?case=scroll&pixels');
    await afterPaint(page);
    await start(page, 65);
    await afterPaint(page);
    const tile = page.locator('[data-board-card="a"]');
    assert.equal(await tile.getAttribute('data-board-active'), 'pointer');
    await page.locator('main').evaluate((node) => {
      node.style.width = '450px';
    });
    await afterPaint(page);
    assert.equal(await tile.getAttribute('data-board-active'), null);
    await page.mouse.up();
    assert.deepEqual(await cardGeometry(tile), [0, 0, 1, 1]);
  });
  test(`wheel scrolling during ${mode} previews the committed geometry before release`, async (t) => {
    const page = await openApp(t, fixture, '?case=wheel');
    const tile = page.locator('[data-board-card="a"]');
    const preview = () =>
      tile.evaluate((el, prop) => el.style.getPropertyValue(prop), variable);
    await start(page, 100);
    await afterPaint(page);
    assert.equal(await preview(), resizing ? '2' : '1');
    await page.mouse.wheel(0, 200);
    await page.waitForFunction(
      () => document.querySelector('main')?.scrollTop === 200,
    );
    await afterPaint(page);
    const shown = await preview();
    assert.equal(shown, resizing ? '4' : '3');
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(
      await page.locator('main').getAttribute(`data-${field}`),
      shown,
    );
  });
}
