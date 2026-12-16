import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import type { Page } from 'playwright-core';
import { storageKey } from './constant.ts';
import {
  afterPaint,
  cardGeometry,
  checkDemoTarget,
  closeGridSettings,
  drag,
  openApp,
  openDemo,
  openGridSettings,
} from './fixtures.ts';

async function openCatalog(t: TestContext) {
  const page = await openDemo(t, { viewport: { height: 960, width: 1280 } });
  await page.getByRole('button', { exact: true, name: 'Каталог' }).click();
  const board = page.locator('[data-board-grid=""]');
  const source = page.locator('[data-catalog-kind="visits"]');
  await source.waitFor();
  return {
    board,
    page,
    revenue: board.locator('[data-board-card="revenue"]'),
    source,
    visitors: board.locator(
      '[data-board-card]:has(article[data-kind="visits"])',
    ),
  };
}

async function dashboardAction(page: Page, name: string) {
  await page.getByRole('button', { name: 'Настройки дашборда' }).click();
  await page.getByRole('button', { name }).click();
}

test('one dashboard combines groups, catalog, layout, styling, scrolling and preview on the original URL', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/?view=sales#summary', {
    viewport: { height: 970, width: 1280 },
  });
  const url = page.url();
  const board = page.locator('[data-board-grid=""]');
  const catalog = page.getByRole('region', { name: 'Каталог виджетов' });
  const panel = page.getByRole('complementary', { name: 'Настройки сетки' });
  await panel.waitFor();
  const boardBox = await board.boundingBox();
  const panelBox = await panel.boundingBox();
  assert.ok(boardBox && panelBox && boardBox.x + boardBox.width <= panelBox.x);
  assert.equal(
    await panel.getByRole('button', { name: 'Применить' }).count(),
    0,
  );
  await panel.getByRole('button', { name: 'Сгруппировать виджеты' }).click();
  for (const name of [
    'Каталог над доской',
    'Фоновая сетка',
    'Без встроенных стилей',
    'Позиционирование через transform',
    'Перенос за заголовок',
    'Виртуализация',
    'Автоматически увеличивать высоту групп',
    'Рост группы при изменении размера',
    'Прокрутка в блоке',
  ]) {
    await page.getByRole('checkbox', { name }).check();
  }
  await page.getByLabel('Уплотнение').selectOption('wrap');
  await page.getByLabel('Запас строк').fill('0');
  await panel.getByLabel('Добавить групп').fill('3');
  const groupNumber = page.getByLabel('Группа', { exact: true });
  assert.equal(await groupNumber.getAttribute('max'), '2');
  await panel.getByRole('button', { name: 'Добавить группы' }).click();
  await catalog.waitFor();
  await board
    .locator('[data-board-group="finance"] [data-board-card="revenue"]')
    .waitFor();
  assert.equal(await board.count(), 1);
  assert.equal(await board.getAttribute('data-board-position'), 'transform');
  assert.equal(await board.getAttribute('data-board-styleless'), '');
  await board.locator('[data-board-background="cells"]').first().waitFor();
  await page.locator('[data-virtual-board][data-contained]').waitFor();
  assert.equal(await groupNumber.getAttribute('max'), '5');
  await page.getByRole('button', { exact: true, name: 'Отменить' }).click();
  assert.equal(await groupNumber.getAttribute('max'), '2');
  assert.ok(await panel.getByLabel('Виртуализация').isChecked());
  assert.ok(await catalog.isVisible());
  await page.getByRole('button', { exact: true, name: 'Повторить' }).click();
  assert.equal(await groupNumber.getAttribute('max'), '5');
  await page.getByRole('button', { name: 'Просмотр' }).click();
  assert.equal(
    await board.locator('[data-board-drag], [data-resize]').count(),
    0,
  );
  assert.equal(await catalog.count(), 0);
  await page
    .getByRole('button', { exact: true, name: 'Редактировать' })
    .click();
  await board.locator('[data-board-drag]').first().waitFor();
  await catalog.waitFor();
  assert.equal(page.url(), url);
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [
    storageKey,
  ]);
  await closeGridSettings(page);
  await page.reload();
  await catalog.waitFor();
  await board.locator('[data-board-group="finance"]').waitFor();
  assert.ok(await panel.isVisible());
  assert.equal(await page.getByLabel('Запас строк').inputValue(), '0');
  assert.equal(await page.getByLabel('Уплотнение').inputValue(), 'wrap');
  assert.equal(await page.getByLabel('Добавить групп').inputValue(), '0');
  assert.equal(page.url(), url);
});

test('heading drag, grid background and wrapping work on cards added to a cleared dashboard', async (t) => {
  const { page, board, source, visitors } = await openCatalog(t);
  await dashboardAction(page, 'Очистить дашборд');
  await openGridSettings(page);
  await page.getByLabel('Фоновая сетка').check();
  await page.getByLabel('Перенос за заголовок').check();
  await source.dragTo(board, { targetPosition: { x: 50, y: 40 } });
  await visitors.waitFor();
  const layer = board.locator('[data-board-background="cells"]');
  await layer.waitFor();
  const box = await board.boundingBox();
  assert.ok(box);
  await drag(page, visitors.locator('h2'), (box.width + 18) / 6, 0);
  await page.mouse.up();
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(visitors), [2, 0, 3, 2]);
  await page.getByLabel('Фоновая сетка').uncheck();
  await page.getByLabel('Уплотнение').selectOption('wrap');
  assert.equal(await layer.count(), 0);
  assert.deepEqual(await cardGeometry(visitors), [0, 0, 3, 2]);
});

test('auto placement, resizing and transforms take effect immediately and reset with the dashboard', async (t) => {
  const { page, board, source, visitors, revenue } = await openCatalog(t);
  const auto = page.getByLabel('Авторазмещение при переносе');
  const resize = page.getByLabel('Изменение размера');
  const transform = page.getByLabel('Позиционирование через transform');
  const targetPosition = { x: 70, y: 50 };
  await openGridSettings(page);
  assert.ok(await auto.isChecked());
  assert.ok(await resize.isChecked());
  assert.ok(!(await transform.isChecked()));
  await auto.uncheck();
  await resize.uncheck();
  await transform.check();
  assert.equal(await board.locator('[data-resize]').count(), 0);
  assert.equal(await board.getAttribute('data-board-position'), 'transform');
  await source.dragTo(board, { targetPosition });
  await visitors.waitFor();
  assert.deepEqual(await cardGeometry(visitors), [0, 0, 3, 2]);
  assert.notDeepEqual(await cardGeometry(revenue), [0, 0, 3, 2]);

  await dashboardAction(page, 'Восстановить пример');
  assert.equal(await visitors.count(), 0);
  assert.equal(await board.locator('[data-resize]').count(), 8);
  assert.equal(await board.getAttribute('data-board-position'), null);
  await page.getByRole('button', { exact: true, name: 'Каталог' }).click();
  await source.dragTo(board, { targetPosition });
  await visitors.waitFor();
  assert.deepEqual(await cardGeometry(revenue), [0, 0, 3, 2]);
  assert.notDeepEqual(await cardGeometry(visitors), [0, 0, 3, 2]);
});

for (const width of [375, 1366]) {
  test(`the rightmost resize handle is usable while the block scrollbar is visible at ${width}px`, async (t) => {
    const page = await openDemo(t, { viewport: { height: 680, width } });
    await page.getByLabel('Прокрутка в блоке').check();
    await page.getByRole('button', { name: 'В конец' }).click();
    await afterPaint(page);
    const chart = page.locator('[data-board-card="categories"]');
    const corner = chart.locator('[data-resize="se"]');
    await checkDemoTarget(corner);
    await drag(page, corner, 0, -82, 8);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal((await cardGeometry(chart))[3], 3);
  });
}

test('a catalog card commits its first move even if pointerup stops bubbling', async (t) => {
  const { page, board, source, visitors } = await openCatalog(t);
  await dashboardAction(page, 'Очистить дашборд');
  await source.dragTo(board, { targetPosition: { x: 50, y: 40 } });
  await visitors.waitFor();
  // Playwright WebKit can finish the native drop with the pointer still down.
  if (process.env.BOARD_GRID_BROWSER === 'webkit') await page.mouse.up();
  const output = page
    .getByRole('region', { name: 'Каталог виджетов' })
    .locator('output');
  assert.equal(await output.textContent(), 'Добавлен виджет «Посетители»');
  const box = await board.boundingBox();
  assert.ok(box);
  const column = (box.width + 18) / 12;
  await drag(page, visitors.locator('[data-board-drag]'), column * 2.35, 0, 10);
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(visitors), [2, 0, 3, 2]);
  await board.evaluate((node) => {
    node.addEventListener('pointerup', (event) => event.stopPropagation(), {
      once: true,
    });
  });
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await visitors.getAttribute('data-board-active'), null);
  assert.deepEqual(await cardGeometry(visitors), [2, 0, 3, 2]);
  assert.equal(await output.textContent(), 'Посетители · столбец 3, строка 1');
});

test('undo clears the catalog report and deleting the last widget returns focus to the catalog', async (t) => {
  const { page, source, visitors } = await openCatalog(t);
  await dashboardAction(page, 'Очистить дашборд');
  const output = page.locator('.catalog-caption output');
  const hint = await output.textContent();
  for (const virtualize of [false, true]) {
    await page.getByLabel('Виртуализация').setChecked(virtualize);
    await source.press('Enter');
    await visitors.waitFor();
    assert.equal(await output.textContent(), 'Добавлен виджет «Посетители»');
    await page.getByRole('button', { exact: true, name: 'Отменить' }).click();
    assert.equal(await output.textContent(), hint);
    await page.getByRole('button', { name: 'Повторить' }).click();
    await visitors.locator('[data-card-action]').press('Enter');
    await page.getByRole('button', { name: 'Удалить виджет' }).press('Enter');
    await visitors.waitFor({ state: 'detached' });
    await afterPaint(page);
    const first = page.locator('[data-catalog-kind]').first();
    assert.ok(await first.evaluate((el) => el === document.activeElement));
    await checkDemoTarget(first);
  }
});

test('catalog coordinates are cleared when the sidebar changes the column count', async (t) => {
  const { page, board } = await openCatalog(t);
  await closeGridSettings(page);
  await page.setViewportSize({ height: 960, width: 1100 });
  await afterPaint(page);
  const output = page.locator('.catalog-caption output');
  const hint = await output.textContent();
  const handle = board.locator(
    '[data-board-card="conversion"] [data-board-drag]',
  );
  await handle.press('Enter');
  await handle.press('ArrowDown');
  await handle.press('Enter');
  assert.match(await output.innerText(), /столбец 10/);
  await openGridSettings(page);
  await page.getByText(/^2 колонки ·/).waitFor();
  assert.equal(await output.textContent(), hint);
  await closeGridSettings(page);
  assert.equal(await output.textContent(), hint);
});

test('long names in live catalog feedback do not move the grid or hide the coordinates', async (t) => {
  const { page, board, revenue } = await openCatalog(t);
  const name = 'W'.repeat(64);
  await page.getByRole('button', { name: 'Настроить «Выручка»' }).click();
  await page.getByLabel('Название').fill(name);
  await page.getByRole('button', { name: 'Сохранить' }).click();
  const handle = revenue.locator('[data-board-drag]');
  const output = page.locator('.catalog-caption output');
  const top = () =>
    board.evaluate((node) => node.getBoundingClientRect().top + scrollY);
  for (const width of [375, 1280]) {
    await page.setViewportSize({ height: 960, width });
    await afterPaint(page);
    const before = await top();
    await handle.press('Enter');
    await afterPaint(page);
    assert.equal(await output.textContent(), `${name} · столбец 1, строка 1`);
    assert.equal(await top(), before);
    assert.ok(
      await output.evaluate((node) => node.scrollWidth <= node.clientWidth),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await handle.press('Escape');
  }
});

test('adding from the catalog reserves the visible cells after horizontal packing', async (t) => {
  const { page, board, source, visitors } = await openCatalog(t);
  await dashboardAction(page, 'Очистить дашборд');
  await page.locator('[data-catalog-kind="revenue"]').click();
  await page.locator('[data-catalog-kind="orders"]').click();
  const orders = board.locator(
    '[data-board-card]:has(article[data-kind="orders"])',
  );
  const first = board.locator(
    '[data-board-card]:has(article[data-kind="revenue"])',
  );
  for (const tile of [orders, first]) {
    const handle = tile.locator('[data-board-drag]');
    await handle.press('Enter');
    await handle.press('ArrowRight');
    await handle.press('Enter');
  }
  assert.deepEqual(await cardGeometry(first), [1, 0, 3, 2]);
  assert.deepEqual(await cardGeometry(orders), [4, 0, 3, 2]);
  await openGridSettings(page);
  await page.getByLabel('Уплотнение').selectOption('horizontal');
  await page.getByLabel('При столкновении').selectOption('prevent');
  await closeGridSettings(page);
  await source.press('Enter');
  assert.deepEqual(await cardGeometry(first), [0, 0, 3, 2]);
  assert.deepEqual(await cardGeometry(orders), [3, 0, 3, 2]);
  assert.deepEqual(await cardGeometry(visitors), [6, 0, 3, 2]);
});

test('changing the breakpoint cancels the native catalog drag but accepts a new one', async (t) => {
  const { page, board, visitors } = await openCatalog(t);
  const source = page.locator('[data-catalog-kind="average"]');
  const cards = board.locator('[data-board-card]');
  const preview = board.locator('[data-board-placeholder]');
  const box = await board.boundingBox();
  assert.ok(box);
  await source.hover();
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 110, { steps: 10 });
  // Crossing a new child at every step can emit only dragenter. Stay over
  // the final target for dragover before testing breakpoint cancellation.
  await page.mouse.move(box.x + 70, box.y + 110);
  await preview.waitFor({ state: 'attached' });
  await page.setViewportSize({ height: 960, width: 800 });
  await page.getByText(/2 колонки/).waitFor();
  await preview.waitFor({ state: 'detached' });
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await cards.count(), 8);
  assert.equal(await board.getAttribute('data-board-drop'), null);
  await page
    .locator('[data-catalog-kind="visits"]')
    .dragTo(board, { targetPosition: { x: 70, y: 50 } });
  await visitors.waitFor();
  assert.equal(await cards.count(), 9);
});

test('overlap is reversible across both widths and survives reloading the same dashboard', async (t) => {
  const { page, board, source, revenue, visitors } = await openCatalog(t);
  const control = page.getByLabel('При столкновении');
  const packing = page.getByLabel('Уплотнение');
  const cards = board.locator('[data-board-card]');
  await openGridSettings(page);
  await page.getByLabel('Без встроенных стилей').check();
  await packing.selectOption('horizontal');
  await control.selectOption('overlap');
  assert.ok(await packing.isDisabled());
  await closeGridSettings(page);
  await source.dragTo(board, { targetPosition: { x: 70, y: 50 } });
  await visitors.waitFor();
  assert.deepEqual(await cardGeometry(visitors), await cardGeometry(revenue));
  await openGridSettings(page);
  await control.selectOption('prevent');
  assert.notDeepEqual(
    await cardGeometry(visitors),
    await cardGeometry(revenue),
  );
  await page.getByRole('button', { exact: true, name: 'Отменить' }).click();
  assert.equal(await control.inputValue(), 'overlap');
  assert.deepEqual(await cardGeometry(visitors), [0, 0, 3, 2]);
  await page.reload();
  await visitors.waitFor();
  assert.deepEqual(await cardGeometry(visitors), await cardGeometry(revenue));
  await openGridSettings(page);
  assert.equal(await control.inputValue(), 'overlap');
  await control.selectOption('prevent');
  assert.equal(await packing.inputValue(), 'horizontal');
  await closeGridSettings(page);
  assert.equal(await cards.count(), 9);
  assert.notDeepEqual(
    await cardGeometry(visitors),
    await cardGeometry(revenue),
  );
  await page.setViewportSize({ height: 850, width: 375 });
  await page.getByText(/2 колонки/).waitFor();
  assert.equal(await cards.count(), 9);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await source.click();
  assert.equal(await cards.count(), 10);
  await page.setViewportSize({ height: 900, width: 1280 });
  await page.getByText(/12 колонок/).waitFor();
  assert.equal(await cards.count(), 10);
  assert.equal(await board.getAttribute('data-board-styleless'), '');
});

test('catalog drops into a pinned group fit both layouts and survive reload', async (t) => {
  const { page, board, source } = await openCatalog(t);
  await dashboardAction(page, 'Очистить дашборд');
  await page.getByRole('button', { name: 'Создать группу' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Создать группу' })
    .click();
  await page
    .getByRole('button', { name: 'Настроить группу «Группа 1»' })
    .click();
  await page.getByRole('button', { name: 'Закрепить' }).click();
  const target = board.locator('[data-board-group] [data-board-grid]');
  await source.dragTo(target, { targetPosition: { x: 70, y: 50 } });
  const added = target.locator('article[data-kind="visits"]');
  await added.waitFor();
  await page.setViewportSize({ height: 800, width: 375 });
  await page.reload();
  await added.waitFor();
  assert.deepEqual(
    await cardGeometry(target.locator('[data-board-card]')),
    [0, 0, 1, 2],
  );
});

for (const [width, height] of [
  [320, 568],
  [375, 760],
]) {
  test(`the settings sheet leaves the active dashboard visible and interactive at ${width}px`, async (t) => {
    const page = await openDemo(t, { viewport: { height, width } });
    const panel = page.getByRole('complementary', { name: 'Настройки сетки' });
    assert.ok(await panel.isVisible());
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    for (const name of [
      'Каталог над доской',
      'Виртуализация',
      'Прокрутка в блоке',
    ]) {
      await panel.getByRole('checkbox', { name }).check();
    }
    await panel.getByRole('button', { name: 'Сгруппировать виджеты' }).click();
    await afterPaint(page);
    const card = page.locator('[data-board-card="revenue"]');
    const cardBox = await card.boundingBox();
    const panelBox = await panel.boundingBox();
    assert.ok(
      cardBox &&
        panelBox &&
        cardBox.y >= 0 &&
        cardBox.y + cardBox.height <= panelBox.y,
    );
    const edit = card.getByRole('button', { name: 'Настроить «Выручка»' });
    await checkDemoTarget(edit);
    await edit.click();
    await page.getByRole('dialog', { name: 'Настройки виджета' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.ok(await panel.isVisible());
    assert.ok(await panel.getByLabel('Виртуализация').isChecked());
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  });
}
