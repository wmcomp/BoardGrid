import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { afterPaint, cardGeometry, openApp, openDemo } from './fixtures.ts';

async function openFeatures(t: TestContext) {
  const page = await openApp(t, 'dist', '/?example=features', {
    viewport: { height: 900, width: 1280 },
  });
  await page.getByText(/6 колонок · [1-9]/).waitFor();
  return page;
}

test('the feature example returns to the selected preset with its query and hash', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/?view=sales#summary');
  await page.getByLabel('Пресет').selectOption({ label: 'С группами' });
  await page.getByRole('heading', { name: 'Финансы' }).waitFor();
  const dashboard = page.url();
  const url = await page
    .getByRole('link', { name: /Возможности сетки/ })
    .getAttribute('href');
  assert.ok(url);
  await page.goto(url);
  await page.getByRole('button', { name: 'К дашборду' }).click();
  await page.getByRole('heading', { name: 'Финансы' }).waitFor();
  assert.equal(page.url(), dashboard);
});

test('adding from the catalog reserves the visible cells after horizontal packing', async (t) => {
  const page = await openFeatures(t);
  const revenue = page.locator('[data-board-card="revenue"]');
  const orders = page.locator('[data-board-card="orders"]');
  for (const tile of [orders, revenue]) {
    const handle = tile.locator('[data-board-drag]');
    await handle.press('Enter');
    await handle.press('ArrowRight');
    if (tile === revenue) await handle.press('ArrowRight');
    await handle.press('Enter');
  }
  assert.deepEqual(await cardGeometry(revenue), [2, 0, 2, 2]);
  assert.deepEqual(await cardGeometry(orders), [4, 0, 2, 2]);
  await page.getByLabel('Уплотнение').selectOption('horizontal');
  await page.getByLabel('При столкновении').selectOption('prevent');
  const first = await cardGeometry(revenue);
  const second = await cardGeometry(orders);
  assert.deepEqual(first, [0, 0, 2, 2]);
  assert.deepEqual(second, [2, 0, 2, 2]);
  await page.getByRole('button', { name: 'Добавить «Посетители»' }).click();
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="extra-5"]')),
    [4, 0, 2, 2],
  );
  assert.deepEqual(await cardGeometry(revenue), first);
  assert.deepEqual(await cardGeometry(orders), second);
});

test('changing the breakpoint cancels the native catalog drag but accepts a new one', async (t) => {
  const page = await openFeatures(t);
  const container = page.locator('[data-example-board]');
  const board = container.locator('[data-board-grid]');
  const cards = board.locator('[data-board-card]');
  const preview = board.locator('[data-board-placeholder]');
  const source = page.locator('[data-example-catalog="sources"]');
  const box = await board.boundingBox();
  assert.ok(box);
  await source.hover();
  await page.mouse.down();
  // Keep the pointer within the grid at both widths until the native drop.
  await page.mouse.move(box.x + 70, box.y + 50, { steps: 10 });
  await preview.waitFor();
  await container.evaluate((node) => {
    node.style.width = '600px';
  });
  await page.getByText(/2 колонки/).waitFor();
  await preview.waitFor({ state: 'detached' });
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await cards.count(), 4);
  assert.equal(await board.getAttribute('data-board-drop'), null);
  await source.dragTo(board, { targetPosition: { x: 70, y: 50 } });
  await board.locator('[data-board-card="extra-5"]').waitFor();
  assert.equal(await cards.count(), 5);
});

test('the feature example edits each width independently without writing dashboard storage', async (t) => {
  const page = await openDemo(t, { viewport: { height: 900, width: 1280 } });
  const url = await page
    .getByRole('link', { name: /Возможности сетки/ })
    .getAttribute('href');
  assert.ok(url?.endsWith('?example=features') && url);
  await page.goto(url);
  const board = page.locator('[data-example-board] [data-board-grid]');
  const control = page.getByLabel('При столкновении');
  const packing = page.getByLabel('Уплотнение');
  const source = page.locator('[data-example-catalog="sources"]');
  const cards = board.locator('[data-board-card]');
  await page.getByRole('heading', { name: 'Возможности сетки' }).waitFor();
  assert.equal(await cards.count(), 4);
  await page.getByLabel('Без встроенных стилей').check();
  assert.equal(await board.getAttribute('data-board-styleless'), '');
  await packing.selectOption('horizontal');
  await afterPaint(page);
  assert.deepEqual(
    await cardGeometry(board.locator('[data-board-card="orders"]')),
    [2, 0, 2, 2],
  );
  await control.selectOption('overlap');
  assert.ok(await packing.isDisabled());
  await source.dragTo(board, { targetPosition: { x: 70, y: 50 } });
  await afterPaint(page);
  assert.deepEqual(
    await cardGeometry(board.locator('[data-board-card="extra-5"]')),
    [0, 0, 2, 2],
  );
  await control.selectOption('prevent');
  await afterPaint(page);
  assert.equal(await cards.count(), 5);
  await page.setViewportSize({ height: 850, width: 375 });
  await page.getByText(/2 колонки/).waitFor();
  assert.equal(await cards.count(), 4);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await source.click();
  assert.equal(await cards.count(), 5);
  await page.getByRole('button', { name: 'Сбросить пример' }).click();
  assert.equal(await cards.count(), 4);
  assert.equal(await board.getAttribute('data-board-styleless'), null);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await page.getByRole('button', { name: 'К дашборду' }).click();
  await page.getByLabel('Пресет').waitFor();
});
