import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import { storageKey } from './constant.ts';
import { afterPaint, checkDemoTarget, openDemo } from './fixtures.ts';

test('failed restore keeps the saved board until explicit replacement', async (t) => {
  const page = await openDemo(t);
  await page.getByLabel('Период').selectOption('90');
  const original = await page.evaluate((key) => {
    const board = JSON.parse(localStorage.getItem(key) ?? 'null');
    board.items[0].payload.kind = 'retired';
    const raw = JSON.stringify(board);
    localStorage.setItem(key, raw);
    return raw;
  }, storageKey);
  await page.reload();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Период').selectOption('7');
  const read = () =>
    page.evaluate((key) => localStorage.getItem(key), storageKey);
  assert.equal(await read(), original);
  await page.getByRole('button', { name: 'Сбросить данные' }).click();
  await page
    .getByRole('button', { name: 'Заменить текущим дашбордом' })
    .click();
  await page.getByRole('alert').waitFor({ state: 'hidden' });
  assert.equal(JSON.parse((await read()) ?? 'null').days, 7);
});

async function failNextSave(page: Page) {
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      Storage.prototype.setItem = write;
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
  });
}

test('back and forward keep a failed save available for explicit retry', async (t) => {
  const page = await openDemo(t);
  const period = page.getByLabel('Период');
  const preset = page.getByLabel('Пресет');
  const retry = page.getByRole('button', { name: 'Повторить сохранение' });
  const savedPeriod = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null').days,
      storageKey,
    );
  await period.selectOption('7');
  await failNextSave(page);
  await period.selectOption('90');
  await retry.waitFor();
  await preset.selectOption({ label: 'С группами' });
  await retry.waitFor({ state: 'hidden' });
  assert.equal(await period.inputValue(), '30');
  await page.goBack();
  await retry.waitFor();
  assert.equal(await period.inputValue(), '90');
  assert.equal(await savedPeriod(), 7);
  assert.ok(await page.getByRole('button', { name: 'Отменить' }).isDisabled());
  await page.goForward();
  await retry.waitFor({ state: 'hidden' });
  await preset.selectOption({ label: 'Стандартный' });
  await retry.click();
  await retry.waitFor({ state: 'hidden' });
  assert.equal(await savedPeriod(), 90);
  await page.reload();
  assert.equal(await period.inputValue(), '90');
  assert.equal(await retry.count(), 0);
});

test('a write failure is visible at compact widths and a retry persists the edit', async (t) => {
  const page = await openDemo(t);
  await failNextSave(page);
  await page.getByLabel('Период').selectOption('7');
  const warning = page.getByRole('alert');
  await warning.waitFor();
  assert.match(await warning.innerText(), /Не удалось сохранить/);
  await page.setViewportSize({ height: 800, width: 375 });
  assert.ok(await warning.isVisible());
  const retry = page.getByRole('button', { name: 'Повторить сохранение' });
  await failNextSave(page);
  await retry.press('Enter');
  assert.ok(
    await retry.evaluate((button) => button === document.activeElement),
  );
  await page.keyboard.press('Enter');
  await warning.waitFor({ state: 'hidden' });
  const mode = page.getByRole('button', { name: 'Просмотр' });
  assert.ok(await mode.evaluate((button) => button === document.activeElement));
  await checkDemoTarget(mode);
  await page.reload();
  assert.equal(await page.getByLabel('Период').inputValue(), '7');
});

for (const width of [375, 1200]) {
  test(`save failure and the new widget stay visible at ${width}px`, async (t) => {
    const page = await openDemo(t);
    await page.setViewportSize({ height: 670, width });
    await page.getByLabel('Период').selectOption('90');
    await failNextSave(page);
    await page.getByRole('button', { name: 'Добавить виджет' }).press('Enter');
    await page
      .getByRole('button', { exact: true, name: 'Заказы' })
      .press('Enter');
    const alert = page.getByRole('alert');
    await alert.waitFor();
    await afterPaint(page);
    const retry = page.getByRole('button', { name: 'Повторить сохранение' });
    await checkDemoTarget(alert);
    await checkDemoTarget(retry);
    const orders = page
      .getByRole('button', { name: 'Настроить «Заказы»' })
      .last();
    assert.ok(await orders.evaluate((el) => document.activeElement === el));
    await checkDemoTarget(orders);
    const savedCount = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? 'null').items.length,
        storageKey,
      );
    assert.equal(await savedCount(), 8);
    // A dialog may restore focus beneath the warning after the page scrolled.
    const first = page.getByRole('button', { name: 'Настроить «Выручка»' });
    await first.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await afterPaint(page);
    assert.ok(await first.evaluate((el) => document.activeElement === el));
    await checkDemoTarget(first);
    await retry.click();
    await alert.waitFor({ state: 'hidden' });
    assert.equal(await savedCount(), 9);
    await page.reload();
    await orders.waitFor();
    assert.equal(await page.locator('[data-board-card]').count(), 9);
  });
}
