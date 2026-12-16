import assert from 'node:assert/strict';
import { test } from 'node:test';
import { storageKey } from './constant.ts';
import {
  afterPaint,
  cardGeometry,
  checkDemoTarget,
  drag,
  openApp,
  openDemo,
} from './fixtures.ts';

test('the demo loads and switches examples under the GitHub Pages project path', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/');
  const dashboard = page.url();
  const preset = page.getByRole('banner').getByLabel('Пресет');
  const finance = page.getByRole('heading', { name: 'Финансы' });
  assert.ok(await page.evaluate(() => document.styleSheets.length > 0));
  await preset.selectOption({ label: 'С группами' });
  await page.waitForURL(`${dashboard}?example=groups`);
  await page.reload();
  await finance.waitFor();
  await preset.selectOption({ label: 'Стандартный' });
  await page.waitForURL(dashboard);
  await finance.waitFor({ state: 'detached' });
  await page.goBack();
  await finance.waitFor();
  await page.goForward();
  await finance.waitFor({ state: 'detached' });
  assert.equal(await preset.inputValue(), storageKey);
});

for (const mode of ['pointer', 'keyboard']) {
  test(`${mode} swaps both finance metrics with the wide chart in a full group`, async (t) => {
    const page = await openApp(t, 'dist', '/?example=groups', {
      viewport: { height: 900, width: 1360 },
    });
    const group = page.locator('[data-board-group="finance"]');
    const grid = group.locator('[data-board-grid="finance"]');
    const revenue = grid.locator('[data-board-card="revenue"]');
    const average = grid.locator('[data-board-card="average"]');
    const chart = grid.locator('[data-board-card="dynamic"]');
    const handle = revenue.getByRole('button', {
      name: 'Переместить «Выручка»',
    });
    const undo = page.getByRole('button', { name: 'Отменить' });

    async function checkLayout(swapped: boolean) {
      await afterPaint(page);
      const row = swapped ? 4 : 0;
      assert.deepEqual(await cardGeometry(group), [0, 0, 6, 6]);
      assert.deepEqual(await cardGeometry(revenue), [0, row, 3, 2]);
      assert.deepEqual(await cardGeometry(average), [3, row, 3, 2]);
      assert.deepEqual(await cardGeometry(chart), [0, swapped ? 0 : 2, 6, 4]);
    }

    await checkLayout(false);
    const step = await grid.evaluate((element) => {
      const gap = Number.parseFloat(getComputedStyle(element).rowGap);
      return (element.getBoundingClientRect().height + gap) / 6;
    });
    for (const cancel of [true, false]) {
      if (mode === 'pointer') await drag(page, handle, 0, step, 5);
      else {
        await handle.press('Enter');
        await page.keyboard.press('ArrowDown');
      }
      await checkLayout(true);
      assert.equal(await revenue.getAttribute('data-board-active'), mode);
      assert.ok(await undo.isDisabled());

      if (cancel) await page.keyboard.press('Escape');
      if (mode === 'pointer') await page.mouse.up();
      else if (!cancel) await page.keyboard.press('Enter');
      await checkLayout(!cancel);
      assert.equal(await revenue.getAttribute('data-board-active'), null);
      assert.equal(await undo.isDisabled(), cancel);
    }

    await undo.click();
    await checkLayout(false);
    assert.ok(await undo.isDisabled());
  });
}

test('the auto-placement setting controls drops onto an occupied group', async (t) => {
  const page = await openApp(t, 'dist', '/?example=groups', {
    viewport: { height: 900, width: 1360 },
  });
  const target = page.locator('[data-board-grid="finance"]');
  const orders = page.getByRole('button', { name: 'Переместить «Заказы»' });
  const toggle = async () => {
    await page.getByRole('button', { name: 'Настройки сетки' }).click();
    await page.getByLabel('Авторазмещение при переносе').click();
    await page.getByRole('button', { name: 'Применить' }).click();
  };
  await toggle();
  await page.reload();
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
  await button('Настройки сетки').click();
  await page.getByLabel('Изменение размера').uncheck();
  await button('Применить').click();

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

test('the header fits narrow screens and keyboard deletion returns to grid settings', async (t) => {
  const page = await openDemo(t);
  const settings = page.getByRole('button', { name: 'Настройки сетки' });
  for (const width of [1101, 761, 375, 320]) {
    await page.setViewportSize({ height: 660, width });
    await checkDemoTarget(page.getByLabel('Пресет'));
    await checkDemoTarget(settings);
    await checkDemoTarget(page.getByRole('button', { name: 'Просмотр' }));
  }
  await page.getByLabel('Период').selectOption('7');
  await settings.press('Enter');
  const clear = page.getByRole('button', { name: 'Удалить сохранения' });
  await clear.press('Enter');
  await page.keyboard.press('Escape');
  assert.ok(
    await clear.evaluate((button) => button === document.activeElement),
  );
  await clear.press('Enter');
  await page
    .getByRole('button', { exact: true, name: 'Удалить' })
    .press('Enter');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.ok(
    await settings.evaluate((button) => button === document.activeElement),
  );
  assert.equal(await page.getByLabel('Период').inputValue(), '30');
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
    await page.keyboard.press('Tab');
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
    await page.keyboard.press('Tab');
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
  assert.deepEqual(await orders.boundingBox(), original);
});

for (const action of ['Escape', 'Закрепить']) {
  test(`${action} reveals the focused opener after a width change`, async (t) => {
    const page = await openDemo(t);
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
  const page = await openApp(t, 'dist', '/?example=groups', {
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
  await page.getByRole('button', { name: 'Настройки сетки' }).click();
  await page.getByLabel('Автоматически увеличивать высоту групп').check();
  await page.getByRole('button', { name: 'Применить' }).click();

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
  await check(1);
});

test('dashboard options persist and focus follows a new card outside the virtual window', async (t) => {
  const page = await openDemo(t, { viewport: { height: 725, width: 375 } });
  const settings = page.getByRole('button', { name: 'Настройки сетки' });
  const prevent = page.getByRole('checkbox', { name: 'Запретить пересечения' });
  const virtual = page.getByRole('checkbox', { name: 'Виртуализация' });
  await settings.click();
  assert.equal(await prevent.isChecked(), false);
  assert.equal(await virtual.isChecked(), false);
  await prevent.check();
  await virtual.check();
  await page.getByRole('button', { name: 'Применить' }).click();
  await page.reload();
  await settings.click();
  assert.ok(await virtual.isChecked());
  assert.ok(await prevent.isChecked());
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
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
