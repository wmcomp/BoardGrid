import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import {
  afterPaint,
  cardGeometry,
  drag,
  openApp,
  openDemo,
} from './fixtures.ts';

async function openFeatures(t: TestContext) {
  const page = await openApp(t, 'dist', '/?example=features', {
    viewport: { height: 900, width: 1280 },
  });
  await page.getByText(/6 колонок · [1-9]/).waitFor();
  return page;
}

test('the editor toggles its grid and wraps cards in reading order', async (t) => {
  const page = await openFeatures(t);
  const layer = page.locator('[data-board-background="cells"]');
  await layer.waitFor();
  await page.getByText('Дополнительные настройки', { exact: true }).click();
  await page.getByLabel('Фоновая сетка').uncheck();
  assert.equal(await layer.count(), 0);
  await page.getByLabel('Перенос за заголовок').check();
  const revenue = page.locator('[data-board-card="revenue"]');
  await drag(page, revenue.locator('h2'), 180, 0);
  await page.mouse.up();
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(revenue), [1, 0, 2, 2]);
  await page.getByLabel('Уплотнение').selectOption('wrap');
  assert.deepEqual(await cardGeometry(revenue), [0, 0, 2, 2]);
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="conversion"]')),
    [0, 2, 2, 2],
  );
});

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

test('advanced grid options take effect immediately and reset with the example', async (t) => {
  const page = await openFeatures(t);
  const board = page.locator('[data-example-board] [data-board-grid]');
  const source = page.locator('[data-example-catalog="sources"]');
  const extra = board.locator('[data-board-card="extra-5"]');
  const revenue = board.locator('[data-board-card="revenue"]');
  const summary = page.getByText('Дополнительные настройки', { exact: true });
  const auto = page.getByLabel('Авторазмещение при переносе');
  const resize = page.getByLabel('Изменение размера');
  const virtual = page.getByLabel('Виртуализация');
  const transform = page.getByLabel('Позиционирование через transform');
  const targetPosition = { x: 70, y: 50 };

  assert.ok(await auto.isHidden());
  await summary.click();
  assert.ok(await auto.isChecked());
  assert.ok(await resize.isChecked());
  assert.ok(!(await virtual.isChecked()));
  assert.ok(!(await transform.isChecked()));
  await auto.uncheck();
  await resize.uncheck();
  await virtual.check();
  await transform.check();
  assert.equal(await board.locator('[data-resize]').count(), 0);
  assert.ok((await board.locator('[data-board-edge]').count()) > 0);
  assert.equal(await board.getAttribute('data-board-position'), 'transform');

  await summary.click();
  await source.dragTo(board, { targetPosition });
  await extra.waitFor();
  assert.deepEqual(await cardGeometry(extra), [0, 0, 2, 2]);
  assert.notDeepEqual(await cardGeometry(revenue), [0, 0, 2, 2]);

  await page.getByRole('button', { name: 'Сбросить пример' }).click();
  assert.equal(await extra.count(), 0);
  assert.equal(await board.locator('[data-resize]').count(), 4);
  assert.equal(await board.locator('[data-board-edge]').count(), 0);
  assert.equal(await board.getAttribute('data-board-position'), null);
  await source.dragTo(board, { targetPosition });
  await extra.waitFor();
  assert.deepEqual(await cardGeometry(revenue), [0, 0, 2, 2]);
  assert.notDeepEqual(await cardGeometry(extra), [0, 0, 2, 2]);
});

test('the feature example commits a catalog card on the first drag even if pointerup stops bubbling', async (t) => {
  const page = await openFeatures(t);
  const board = page.locator('[data-example-board] [data-board-grid]');
  const card = (id: string) => board.locator(`[data-board-card="${id}"]`);
  const move = async (id: string, dx: number, dy: number) => {
    await drag(page, card(id).locator('[data-board-drag]'), dx, dy);
    await page.mouse.up();
    await afterPaint(page);
  };
  await move('orders', -180, 0);
  await move('average', 540, -186);
  await move('conversion', -720, -62);
  await page.locator('[data-example-catalog="sources"]').dragTo(board, {
    targetPosition: { x: 906, y: 180 },
  });
  await move('extra-5', 0, 186);
  await page.locator('[data-example-catalog="categories"]').dragTo(board, {
    targetPosition: { x: 180, y: 366 },
  });
  const visitors = card('extra-5');
  assert.deepEqual(await cardGeometry(visitors), [4, 5, 2, 2]);
  assert.deepEqual(await cardGeometry(card('extra-6')), [0, 5, 2, 2]);

  // Release over empty space just to the right of the snapped card.
  const handle = visitors.locator('[data-board-drag]');
  await drag(page, handle, -300, -190, 10);
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(visitors), [2, 2, 2, 2]);
  await board.evaluate((node) => {
    node.addEventListener('pointerup', (event) => event.stopPropagation(), {
      once: true,
    });
  });
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await visitors.getAttribute('data-board-active'), null);
  assert.deepEqual(await cardGeometry(visitors), [2, 2, 2, 2]);
  assert.equal(
    await page.locator('main output').first().textContent(),
    'Посетители · столбец 3, строка 3',
  );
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
