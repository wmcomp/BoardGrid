import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  openGroupedDemo,
  tabToButton,
} from './fixtures.ts';

test('old example URLs under the GitHub Pages project path open one saved dashboard', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/');
  const dashboard = page.url();
  const period = page.getByLabel('Период');
  assert.ok(await page.evaluate(() => document.styleSheets.length > 0));
  await period.selectOption('7');
  await page.waitForFunction(
    (key) => localStorage.getItem(key) !== null,
    storageKey,
  );
  for (const legacy of ['groups', 'features', 'virtual']) {
    await page.goto(`${dashboard}?example=${legacy}#summary`);
    assert.equal(await period.inputValue(), '7');
    assert.equal(await page.locator('[data-board-card]').count(), 8);
    assert.equal(await page.getByLabel('Пресет').count(), 0);
    assert.equal(await page.locator('[data-board-group]').count(), 0);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [
      storageKey,
    ]);
  }
});

for (const width of [1360, 375]) {
  test(`collapsing groups removes only fully vacated rows at ${width}px`, async (t) => {
    const page = await openGroupedDemo(t, {
      viewport: { height: 900, width },
    });
    const read = () =>
      page.evaluate((key) => localStorage.getItem(key), storageKey);
    const saved = await read();
    assert.ok(saved);
    const button = (name: string) => page.getByRole('button', { name });
    const stacked = width === 375;
    if (stacked) await button('Просмотр').click();
    const grid = page.locator('[data-board-grid=""]');
    const finance = page.locator('[data-board-group="finance"]');
    const recent = page.locator('[data-board-card="recent"]');
    const chart = page.locator('[data-board-card="dynamic"]');
    const height = () =>
      grid.evaluate((el) => el.getBoundingClientRect().height);
    const groupHeight = () =>
      finance.evaluate((el) => el.getBoundingClientRect().height);
    const top = () => recent.evaluate((el: HTMLElement) => el.offsetTop);
    await chart.waitFor();
    const initial = await top();
    const full = await height();
    const expanded = await groupHeight();
    const step = initial / (stacked ? 12 : 6);
    await button('Свернуть группу «Финансы»').click();
    const expand = button('Развернуть группу «Финансы»');
    assert.equal(await expand.getAttribute('aria-expanded'), 'false');
    assert.ok(await chart.isHidden());
    assert.equal(await groupHeight(), expanded - 5 * step);
    assert.equal(await top(), stacked ? 7 * step : initial);
    await button('Свернуть группу «Заказы и каналы»').press('Enter');
    const remaining = stacked ? 2 * step : step;
    assert.equal(await top(), remaining);
    assert.equal(await height(), full - initial + remaining);
    await expand.press('Space');
    assert.ok(await chart.isVisible());
    assert.equal(await groupHeight(), expanded);
    assert.equal(await top(), stacked ? 7 * step : initial);
    await button('Развернуть группу «Заказы и каналы»').click();
    assert.equal(await top(), initial);
    assert.equal(await height(), full);
    assert.equal(await read(), saved);
    if (!stacked) assert.ok(await button('Отменить').isDisabled());
  });
}

test('the auto-placement setting controls drops onto an occupied group', async (t) => {
  const page = await openGroupedDemo(t, {
    viewport: { height: 900, width: 1360 },
  });
  const target = page.locator('[data-board-grid="finance"]');
  const orders = page.getByRole('button', { name: 'Переместить «Заказы»' });
  const toggle = async () => {
    const panel = await openGridSettings(page);
    await panel.getByLabel('Авторазмещение при переносе').click();
    await closeGridSettings(page);
  };
  await toggle();
  await page.reload();
  await closeGridSettings(page);
  await orders.dragTo(target);
  assert.equal(await target.locator('[data-board-card="orders"]').count(), 0);
  await toggle();
  await orders.dragTo(target);
  await target.locator('[data-board-card="orders"]').waitFor();
});

test('a wide chart fits the same group from either layout with resize handles hidden', async (t) => {
  const page = await openDemo(t, { viewport: { height: 900, width: 1360 } });
  const button = (name: string) =>
    page.getByRole('button', { exact: true, name });
  await button('Создать группу').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Создать группу' })
    .click();
  const panel = await openGridSettings(page);
  await panel.getByLabel('Изменение размера').uncheck();
  await closeGridSettings(page);

  const chart = page.locator('[data-board-card="dynamic"]');
  const grouped = page.locator(
    '[data-board-group] [data-board-card="dynamic"]',
  );
  for (const width of [1360, 900]) {
    await page.setViewportSize({ height: 900, width });
    await afterPaint(page);
    assert.equal((await cardGeometry(chart))[2], width === 1360 ? 7 : 2);
    await button('Настроить «Динамика выручки»').click();
    await button('В группу «Группа 1»').click();
    await grouped.waitFor();
    await page.setViewportSize({ height: 900, width: 1360 });
    await afterPaint(page);
    assert.equal((await cardGeometry(grouped))[2], 6);
    assert.equal(await page.locator('[data-resize]').count(), 0);
    await button('Отменить').click();
    await grouped.waitFor({ state: 'detached' });
  }
});

for (const width of [375, 990, 1360]) {
  test(`settings start expanded without taking focus and reopen after collapse at ${width}px`, async (t) => {
    const page = await openDemo(t, { viewport: { height: 760, width } });
    const name = 'Настройки сетки';
    const toggle = page.getByRole('button', { exact: true, name });
    const panel = page.getByRole('complementary', { name });
    const checkInitial = async () => {
      await panel.waitFor();
      await afterPaint(page);
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.ok(
        await page.evaluate(() => document.activeElement === document.body),
      );
      await checkDemoTarget(
        panel.getByRole('button', { name: 'Свернуть настройки сетки' }),
      );
    };
    await checkInitial();
    await closeGridSettings(page);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(await toggle.evaluate((el) => el === document.activeElement));
    await toggle.press('Enter');
    await panel.waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await panel.evaluate((el) => el === document.activeElement));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    assert.ok(
      await toggle.evaluate((el) => el.getBoundingClientRect().bottom < 0),
    );
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    assert.ok(await toggle.evaluate((el) => el === document.activeElement));
    await checkDemoTarget(toggle);
    await page.reload();
    await checkInitial();
    assert.equal(await page.evaluate(() => localStorage.length), 0);
  });
}

test('Tab reveals the whole catalog button on narrow boards with settings open', async (t) => {
  const page = await openDemo(t, { viewport: { height: 680, width: 375 } });
  await page.getByRole('button', { exact: true, name: 'Каталог' }).click();
  const strip = page.locator('.catalog-items');
  const buttons = strip.getByRole('button');
  const count = await buttons.count();
  for (const width of [375, 1100]) {
    await page.setViewportSize({ height: 680, width });
    await afterPaint(page);
    await buttons.first().focus();
    for (let i = 1; i < count; i++) {
      await tabToButton(page);
      const button = buttons.nth(i);
      assert.ok(
        await button.evaluate((el) => {
          const strip = el.parentElement?.getBoundingClientRect();
          const { left, right } = el.getBoundingClientRect();
          return (
            document.activeElement === el &&
            strip &&
            left >= strip.left &&
            right <= strip.right
          );
        }),
      );
    }
  }
});

test('undo and redo keep keyboard focus visible as the navigation bar comes and goes', async (t) => {
  const page = await openDemo(t, { viewport: { height: 667, width: 375 } });
  await page.getByLabel('Фоновая сетка').check();
  await page.getByLabel('Виртуализация').check();
  await page.evaluate(() => window.scrollTo(0, 0));
  await afterPaint(page);
  const undo = page.getByRole('button', { exact: true, name: 'Отменить' });
  const redo = page.getByRole('button', { exact: true, name: 'Повторить' });
  for (const [button, next] of [
    [undo, undo],
    [undo, redo],
    [redo, redo],
    [redo, undo],
  ]) {
    await button.press('Enter');
    await afterPaint(page);
    assert.ok(await next.evaluate((el) => el === document.activeElement));
    await checkDemoTarget(next);
  }
});

test('settings reject small fractions even when the browser accepts the number step', async (t) => {
  const page = await openDemo(t);
  const panel = await openGridSettings(page);
  await panel.getByLabel('Виртуализация').check();
  const overscan = panel.getByLabel('Запас строк');
  await overscan.fill('0.00000001');
  assert.equal(await overscan.getAttribute('aria-invalid'), 'true');
  await overscan.blur();
  assert.equal(await overscan.inputValue(), '2');
  const groups = panel.getByLabel('Добавить групп');
  const size = panel.getByLabel('Виджетов в группе');
  const add = panel.getByRole('button', { name: 'Добавить группы' });
  await groups.fill('1.00000001');
  assert.ok(await add.isDisabled());
  await groups.fill('2');
  await size.fill('1.00000001');
  assert.ok(await add.isDisabled());
  await size.fill('1');
  assert.ok(await add.isEnabled());
  await page.getByRole('button', { name: 'Отменить' }).click();
  assert.ok(!(await panel.getByLabel('Виртуализация').isChecked()));
});

test('adding groups from a short settings panel returns focus to a visible field', async (t) => {
  const page = await openDemo(t, { viewport: { height: 375, width: 760 } });
  const panel = await openGridSettings(page);
  const groups = panel.getByLabel('Добавить групп');
  await groups.fill('1');
  await panel.getByLabel('Виджетов в группе').fill('1');
  await panel.getByRole('button', { name: 'Добавить группы' }).press('Enter');
  assert.equal(await groups.inputValue(), '0');
  assert.ok(await groups.evaluate((el) => el === document.activeElement));
  await checkDemoTarget(groups);
});

test('the settings panel stays open while the dashboard undoes each live change separately', async (t) => {
  const page = await openDemo(t, { viewport: { height: 900, width: 1360 } });
  const panel = await openGridSettings(page);
  const button = (name: string) =>
    page.getByRole('button', { exact: true, name });
  const transform = panel.getByLabel('Позиционирование через transform');
  const resize = panel.getByLabel('Изменение размера');
  const board = page.locator('[data-board-grid=""]');
  const handles = board.locator('[data-resize]');
  assert.equal(await page.getByRole('dialog').count(), 0);
  await transform.check();
  assert.equal(await board.getAttribute('data-board-position'), 'transform');
  await resize.uncheck();
  assert.equal(await handles.count(), 0);

  await button('Просмотр').click();
  assert.ok(await resize.isDisabled());
  const packing = panel.getByLabel('Уплотнение');
  const collision = panel.getByLabel('При столкновении');
  assert.ok(await packing.isDisabled());
  assert.ok(await collision.isDisabled());
  assert.ok(await transform.isEnabled());
  assert.ok(
    await panel
      .getByRole('button', { name: 'Сгруппировать виджеты' })
      .isDisabled(),
  );
  await button('Редактировать').click();
  assert.ok(await packing.isEnabled());
  assert.ok(await collision.isEnabled());
  await button('Отменить').click();
  assert.ok(await resize.isChecked());
  assert.equal(await handles.count(), 8);
  assert.ok(await transform.isChecked());
  await button('Отменить').click();
  assert.ok(!(await transform.isChecked()));
  assert.equal(await board.getAttribute('data-board-position'), null);
  assert.ok(await button('Отменить').isDisabled());
  await button('Повторить').click();
  assert.ok(await transform.isChecked());
  await button('Настройки сетки').click();
  await panel.waitFor({ state: 'hidden' });
  assert.equal(
    await button('Настройки сетки').getAttribute('aria-expanded'),
    'false',
  );
});

test('the header fits narrow screens and a keyboard reset returns to grid settings', async (t) => {
  const page = await openDemo(t);
  const settings = page.getByRole('button', {
    exact: true,
    name: 'Настройки сетки',
  });
  const panel = page.getByRole('complementary', { name: 'Настройки сетки' });
  for (const width of [1101, 761, 375, 320]) {
    await page.setViewportSize({ height: 660, width });
    await checkDemoTarget(page.getByRole('button', { name: 'Каталог' }));
    await checkDemoTarget(settings);
    await checkDemoTarget(page.getByRole('button', { name: 'Просмотр' }));
  }
  await page.getByLabel('Период').selectOption('7');
  const reset = panel.getByRole('button', { name: 'Сброс дашборда' });
  const dialog = page.getByRole('dialog', { name: 'Сбросить дашборд?' });
  await reset.press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(
    await reset.evaluate((button) => button === document.activeElement),
  );
  assert.equal(await page.getByLabel('Период').inputValue(), '7');
  await reset.press('Enter');
  await dialog
    .getByRole('button', { exact: true, name: 'Сбросить' })
    .press('Enter');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(
    await reset.evaluate((button) => button === document.activeElement),
  );
  assert.equal(await settings.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.getByLabel('Период').inputValue(), '30');
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  assert.equal(await settings.getAttribute('aria-expanded'), 'false');
  assert.ok(
    await settings.evaluate((button) => button === document.activeElement),
  );
  await page.reload();
  await settings.waitFor();
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
    null,
  );
});

test('keyboard changes the selected revenue date independently of mouse previews', async (t) => {
  const page = await openDemo(t);
  const plot = page.getByRole('slider', { name: 'Выручка по датам' });
  const tip = page.locator('.revenue-tip');
  await plot.press('Home');
  assert.equal(await plot.inputValue(), '0');
  const first = await plot.getAttribute('aria-valuetext');
  const initial = await tip.innerText();
  const box = await plot.boundingBox();
  assert.ok(box);
  await plot.hover({ position: { x: box.width * 0.75, y: box.height / 2 } });
  await afterPaint(page);
  assert.notEqual(await tip.innerText(), initial);
  assert.equal(await plot.inputValue(), '0');
  assert.equal(await plot.getAttribute('aria-valuetext'), first);
  await page.keyboard.press('ArrowRight');
  assert.equal(await plot.inputValue(), '1');
  const value = await tip.locator('strong').innerText();
  assert.ok((await plot.getAttribute('aria-valuetext'))?.includes(value));
});

test('touch keeps the selected revenue value visible until the next selection or blur', async (t) => {
  const page = await openDemo(t, {
    hasTouch: true,
    isMobile: true,
    viewport: { height: 660, width: 375 },
  });
  await closeGridSettings(page);
  const plot = page.getByRole('slider', { name: 'Выручка по датам' });
  const tip = page.locator('.revenue-tip');
  const box = await plot.boundingBox();
  assert.ok(box);
  const last = Number(await plot.inputValue());
  let previous = -1;
  for (const fraction of [0.15, 0.5, 0.75]) {
    await plot.tap({
      position: { x: box.width * fraction, y: box.height / 2 },
    });
    await afterPaint(page);
    const selected = Number(await plot.inputValue());
    assert.ok(selected > previous && selected < last);
    assert.ok(await tip.isVisible());
    const value = await tip.locator('strong').innerText();
    assert.ok((await plot.getAttribute('aria-valuetext'))?.includes(value));
    previous = selected;
  }
  await page.getByRole('heading', { name: 'Динамика выручки' }).tap();
  await tip.waitFor({ state: 'hidden' });
  assert.equal(Number(await plot.inputValue()), last);
});

test('metric changes include their direction in the accessibility tree', async (t) => {
  const page = await openDemo(t);
  assert.match(
    await page.locator('[data-kind="revenue"]').ariaSnapshot(),
    /Рост на.*12,4%/s,
  );
  assert.match(
    await page.locator('[data-kind="conversion"]').ariaSnapshot(),
    /Снижение на.*1,6%/s,
  );
});

for (const [trigger, action] of [
  ['Настроить «Заказы»', 'Дублировать'],
  ['Добавить виджет', 'Заказы'],
  ['Создать группу', 'Создать группу'],
]) {
  test(`${trigger} → ${action} focuses the new visible card and keeps Tab there`, async (t) => {
    const page = await openDemo(t);
    await page.setViewportSize({ height: 670, width: 375 });
    const ids = await page
      .locator('[data-board-card]')
      .evaluateAll((nodes) =>
        nodes.map((el) => el.getAttribute('data-board-card')),
      );
    await page
      .getByRole('button', { exact: true, name: trigger })
      .press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('button', { exact: true, name: action })
      .press('Enter');
    await dialog.waitFor({ state: 'detached' });
    await afterPaint(page);
    const current = () =>
      page.evaluate(() => {
        const button = document.activeElement;
        const rect = button?.getBoundingClientRect();
        return {
          id: button
            ?.closest('[data-board-card]')
            ?.getAttribute('data-board-card'),
          visible: !!rect && rect.top >= 0 && rect.bottom <= innerHeight,
        };
      });
    const focused = await current();
    assert.ok(focused.visible && focused.id && !ids.includes(focused.id));
    await tabToButton(page);
    assert.deepEqual(await current(), focused);
  });
}

test('closing settings restores keyboard focus to the widget trigger', async (t) => {
  const page = await openDemo(t);
  const trigger = page.getByRole('button', { name: 'Настроить «Заказы»' });
  for (const action of ['Escape', 'Закрыть', 'Закрепить']) {
    await trigger.press('Enter');
    await page.getByRole('dialog').waitFor();
    if (action === 'Escape') await page.keyboard.press(action);
    else
      await page
        .getByRole('button', { exact: true, name: action })
        .press('Enter');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.locator('[data-board-card="orders"] button:focus').waitFor();
    assert.ok(
      await trigger.evaluate((button) => button === document.activeElement),
    );
    await tabToButton(page);
    const next =
      action === 'Закрепить'
        ? page.getByRole('button', { name: 'Переместить «Средний чек»' })
        : page.locator('[data-board-card="orders"] > [data-resize="se"]');
    assert.ok(
      await next.evaluate((button) => button === document.activeElement),
    );
  }
});

test('pointer cancellation, keyboard move and undo preserve a pinned neighbor', async (t) => {
  const page = await openDemo(t);
  await closeGridSettings(page);
  const revenue = page.getByRole('button', { name: 'Переместить «Выручка»' });
  const undo = page.getByRole('button', { name: 'Отменить' });
  await revenue.hover();
  const box = await revenue.boundingBox();
  assert.ok(box);
  await page.mouse.down();
  await page.mouse.move(box.x, box.y + 95, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.ok(await undo.isDisabled());
  await revenue.press('Enter');
  await revenue.press('ArrowDown');
  await revenue.press('Enter');
  await undo.click();
  await page.getByRole('button', { name: 'Настроить «Заказы»' }).click();
  await page.getByRole('button', { name: 'Закрепить' }).click();
  const orders = page.locator('[data-board-card="orders"]');
  const original = await orders.boundingBox();
  await page.getByRole('button', { name: 'Настроить «Выручка»' }).click();
  await page.getByRole('button', { name: 'Удалить виджет' }).click();
  assert.deepEqual(await orders.boundingBox(), original);
  await page.reload();
  await closeGridSettings(page);
  assert.deepEqual(await orders.boundingBox(), original);
});

for (const action of ['Escape', 'Закрепить']) {
  test(`${action} reveals the focused opener after a width change`, async (t) => {
    const page = await openDemo(t);
    await closeGridSettings(page);
    await page.setViewportSize({ height: 840, width: 1300 });
    const opener = page.getByRole('button', {
      name: 'Настроить «Последние заказы»',
    });
    await opener.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.setViewportSize({ height: 670, width: 375 });
    await afterPaint(page);
    if (action === 'Escape') await page.keyboard.press(action);
    else await dialog.getByRole('button', { name: action }).press('Enter');
    await dialog.waitFor({ state: 'detached' });
    await afterPaint(page);
    assert.ok(await opener.evaluate((el) => document.activeElement === el));
    await checkDemoTarget(opener);
  });
}

test('auto-growing a group by pointer previews the whole board and commits one undo step', async (t) => {
  const page = await openGroupedDemo(t, {
    viewport: { height: 950, width: 1360 },
  });
  const card = (id: string) => page.locator(`[data-board-card="${id}"]`);
  const grid = page.locator('[data-board-grid="finance"]');
  const handle = card('dynamic').locator('[data-board-drag]');
  const check = async (delta: number) => {
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(card('finance')), [0, 0, 6, 6 + delta]);
    assert.deepEqual(await cardGeometry(card('dynamic')), [0, 2 + delta, 6, 4]);
    assert.equal((await cardGeometry(card('recent')))[1], 6 + delta);
    assert.deepEqual(await cardGeometry(card('channels')), [6, 0, 6, 6]);
  };
  await check(0);
  const step = await grid.evaluate(
    (el) =>
      (el.getBoundingClientRect().height +
        Number.parseFloat(getComputedStyle(el).rowGap)) /
      6,
  );
  await drag(page, handle, 0, step);
  await page.mouse.up();
  await check(0);
  const panel = await openGridSettings(page);
  await panel.getByLabel('Автоматически увеличивать высоту групп').check();
  await closeGridSettings(page);

  await drag(page, handle, 0, step, 5);
  await check(1);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await check(0);

  const box = await handle.boundingBox();
  assert.ok(box);
  await drag(page, handle, 0, step, 3);
  await check(1);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y + 2 * step, { steps: 4 });
  await check(2);
  await page.mouse.move(x, y, { steps: 4 });
  await check(0);
  await page.mouse.move(x, y + step, { steps: 4 });
  await check(1);
  await page.mouse.up();
  await check(1);
  await page.getByRole('button', { name: 'Отменить' }).click();
  await check(0);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await page.reload();
  await closeGridSettings(page);
  await check(1);
});

test('dashboard options persist and focus follows a new card outside the virtual window', async (t) => {
  const page = await openDemo(t, { viewport: { height: 725, width: 375 } });
  const panel = await openGridSettings(page);
  const collision = panel.getByRole('combobox', { name: 'При столкновении' });
  const virtual = panel.getByRole('checkbox', { name: 'Виртуализация' });
  assert.equal(await collision.inputValue(), 'push');
  assert.equal(await virtual.isChecked(), false);
  await collision.selectOption('prevent');
  await virtual.check();
  await page.locator('[data-virtual-board]').waitFor();
  await closeGridSettings(page);
  await page.reload();
  await openGridSettings(page);
  assert.ok(await virtual.isChecked());
  assert.equal(await collision.inputValue(), 'prevent');
  await closeGridSettings(page);
  assert.ok((await page.locator('[data-board-card]').count()) < 8);
  const revenue = page.locator('[data-board-card="revenue"]');
  await revenue.locator('[data-board-drag]').press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal((await cardGeometry(revenue))[0], 0);
  await page
    .getByRole('button', { name: 'Настроить «Динамика выручки»' })
    .click();
  await page.getByRole('button', { name: 'Дублировать' }).click();
  const copy = page.locator(
    '[data-card-action]:not([data-card-action="dynamic"]):focus',
  );
  await copy.waitFor();
  assert.equal(
    await copy.getAttribute('aria-label'),
    'Настроить «Динамика выручки»',
  );
  await checkDemoTarget(copy);
});
