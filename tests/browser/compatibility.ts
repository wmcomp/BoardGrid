import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import {
  afterPaint,
  cardGeometry,
  closeGridSettings,
  drag,
  fixture,
  openApp,
  openGroupedDemo,
} from './fixtures.ts';

test('selector drag keeps controls clickable and matches the padded grid and pixel ratio', async (t) => {
  const page = await openApp(t, fixture, '?case=editor&transform');
  const tile = page.locator('[data-board-card="clip"]');
  const title = page.getByText('Title', { exact: true });
  const container = page.locator('main');
  const grid = page.locator('[data-board-grid]');
  const background = page.locator('[data-board-background="dots"]');
  await title.waitFor();
  await afterPaint(page);
  const box = await container.boundingBox();
  assert.ok(box);
  assert.deepEqual(await grid.boundingBox(), {
    height: 435,
    width: 430,
    x: box.x + 25,
    y: box.y + 15,
  });
  assert.deepEqual(await background.boundingBox(), await grid.boundingBox());
  assert.equal(
    await background.evaluate((el) => getComputedStyle(el).pointerEvents),
    'none',
  );
  assert.equal(
    await background
      .locator('span')
      .evaluate((el) => getComputedStyle(el).backgroundSize),
    '110px 55px',
  );
  assert.equal(box.height, 465);
  assert.deepEqual(await cardGeometry(tile), [0, 0, 2, 4]);
  await container.evaluate((el) => {
    el.style.width = '700px';
  });
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [0, 0, 2, 6]);
  await container.evaluate((el) => {
    el.style.width = '480px';
  });
  await afterPaint(page);
  await page.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'clicked' }).waitFor();
  await drag(page, page.getByText('Actions'), 110, 0);
  await page.mouse.up();
  assert.deepEqual(await cardGeometry(tile), [0, 0, 2, 4]);
  await drag(page, title, 18, 0);
  await afterPaint(page);
  assert.equal(await tile.getAttribute('data-board-active'), null);
  await page.mouse.up();
  await drag(page, title, 110, 55);
  await page.mouse.up();
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [1, 1, 2, 4]);
  assert.deepEqual(await tile.boundingBox(), {
    height: 215,
    width: 210,
    x: box.x + 135,
    y: box.y + 70,
  });
  const resize = tile.locator('[data-resize="e"]');
  await resize.press('Enter');
  await resize.press('ArrowRight');
  await resize.press('Enter');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [1, 1, 3, 6]);
});

async function waitForColumns(page: Page, columns: number) {
  await afterPaint(page);
  await page.waitForFunction(
    (expected) =>
      document
        .querySelector<HTMLElement>('[data-board-grid]')
        ?.style.getPropertyValue('--board-columns') === expected,
    String(columns),
  );
}

test('a responsive grid keeps edits when only its container changes width', async (t) => {
  const page = await openApp(t, fixture, '?case=adaptive');
  const tile = page.locator('[data-board-card="a"]');
  const parent = page.locator('main');
  const edit = async () => {
    const button = page.getByRole('button', { name: 'Переместить a' });
    await button.press('Enter');
    await button.press('ArrowRight');
    await button.press('Enter');
    await afterPaint(page);
  };
  const resize = async (width: number) => {
    await parent.evaluate((element, w) => {
      element.style.width = `${w}px`;
    }, width);
    await waitForColumns(page, width < 600 ? 2 : 4);
  };
  await tile.waitFor();
  await resize(360);
  await edit();
  assert.deepEqual(await cardGeometry(tile), [1, 0, 1, 1]);
  await resize(640);
  assert.deepEqual(await cardGeometry(tile), [0, 0, 1, 1]);
  await edit();
  await edit();
  await resize(360);
  assert.deepEqual(await cardGeometry(tile), [1, 0, 1, 1]);
  await resize(640);
  assert.deepEqual(await cardGeometry(tile), [2, 0, 1, 1]);
});

for (const mode of ['pointer', 'keyboard']) {
  test(`${mode} swaps both finance metrics with the wide chart in a full group`, async (t) => {
    const page = await openGroupedDemo(t, {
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
    await page.getByRole('button', { name: 'Повторить' }).click();
    await checkLayout(true);
    await page.reload();
    await closeGridSettings(page);
    await checkLayout(true);
  });
}

test('resizing a child by pointer survives a cancelled keyboard resize', async (t) => {
  const page = await openApp(t, fixture, '?case=nested');
  const child = page.locator('[data-board-grid="g"] [data-board-card="a"]');
  const corner = child.locator('[data-resize="se"]');
  const before = await child.boundingBox();
  assert.ok(before && before.width > 0 && before.height > 0);
  await drag(page, corner, before.width, before.height, 4);
  await page.mouse.up();
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(child), [0, 0, 2, 2]);
  const after = await child.boundingBox();
  assert.ok(
    after && after.width > before.width && after.height > before.height,
  );

  await corner.press('Enter');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(child), [0, 0, 1, 1]);
  await page.keyboard.press('Escape');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(child), [0, 0, 2, 2]);
  assert.equal(await corner.getAttribute('aria-pressed'), 'false');
});

test('a touch tap activates a move handle and Escape restores the card', async (t) => {
  const page = await openApp(t, fixture, '?case=adaptive', { hasTouch: true });
  const tile = page.locator('[data-board-card="a"]');
  const handle = tile.locator('[data-board-drag]');
  await handle.tap();
  await tile.locator('[data-board-drag][aria-pressed="true"]').waitFor();
  await page.keyboard.press('ArrowRight');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [1, 0, 1, 1]);
  await page.keyboard.press('Escape');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [0, 0, 1, 1]);
  assert.equal(await handle.getAttribute('aria-pressed'), 'false');
});

test('Escape cancels a keyboard edit before closing the surrounding dialog', async (t) => {
  const page = await openApp(t, fixture, '?case=adaptive&dialog');
  const dialog = page.locator('dialog');
  await dialog.evaluate((element: HTMLDialogElement) => element.showModal());
  // Opening the dialog changes the grid's breakpoint. A change during an
  // edit would cancel it before the first Escape key reaches the grid.
  await waitForColumns(page, 4);
  const tile = page.locator('[data-board-card="a"]');
  const handle = tile.locator('[data-board-drag]');
  await handle.press('Enter');
  await page.keyboard.press('ArrowRight');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [1, 0, 1, 1]);
  await page.keyboard.press('Escape');
  await afterPaint(page);
  assert.deepEqual(await cardGeometry(tile), [0, 0, 1, 1]);
  assert.ok(await dialog.isVisible());
  assert.equal(await handle.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
});

test('Tab and Shift+Tab mount offscreen inputs in a virtual grid', async (t) => {
  // Native Tab can skip buttons in WebKit. Text inputs participate in
  // sequential focus navigation regardless of the system keyboard settings.
  const page = await openApp(t, fixture, '?case=virtual&inputs', {
    viewport: { height: 380, width: 800 },
  });
  const inputs = page.locator('input');
  const previous = page.locator('input[aria-label="3"]');
  const next = page.locator('input[aria-label="4"]');
  await previous.focus();
  await afterPaint(page);
  assert.equal(await next.count(), 0);
  await page.keyboard.press('Tab');
  await page.locator('input[aria-label="4"]:focus').waitFor();
  // Firefox can scroll to the new focus after dispatching the focus event.
  // Let that scroll finish before moving the viewport away from the input.
  await page.waitForFunction(() => {
    const box = document.activeElement?.getBoundingClientRect();
    return box && box.top >= 0 && box.bottom <= window.innerHeight;
  });
  await afterPaint(page);
  assert.ok((await inputs.count()) < 10);

  await page.evaluate(() => window.scrollTo(0, 5000));
  await page.locator('input[aria-label="50"]').waitFor();
  await previous.waitFor({ state: 'detached' });
  assert.ok(await next.evaluate((input) => input === document.activeElement));
  await page.keyboard.press('Shift+Tab');
  await page.locator('input[aria-label="3"]:focus').waitFor();
  assert.ok((await inputs.count()) < 10);
});
