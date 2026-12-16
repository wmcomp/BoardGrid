import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Locator } from 'playwright-core';
import {
  afterPaint,
  cardGeometry,
  drag,
  fixture,
  openApp,
} from './fixtures.ts';

async function narrowReceiver(target: Locator) {
  await target.evaluate((grid) => {
    const container = grid.closest('section');
    if (container) container.style.width = '300px';
  });
  await target
    .page()
    .locator('[data-board-grid="target"][style*="--board-columns: 2"]')
    .waitFor();
  await afterPaint(target.page());
}

test('a receiving breakpoint change cancels the transfer before pointerup', async (t) => {
  const page = await openApp(t, fixture, '?case=responsive-transfer');
  const target = page.locator('[data-board-grid="target"]');
  const handle = page.getByRole('button', { name: 'Переместить a' });
  await drag(page, handle, 0, 126);
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
  await narrowReceiver(target);
  assert.equal(await target.getAttribute('data-board-drop'), null);
  await page.mouse.up();
  await afterPaint(page);
  const main = page.locator('main');
  assert.equal(await main.getAttribute('data-sent'), '0');
  assert.equal(await main.getAttribute('data-received'), '0');
  await drag(page, handle, 0, 126);
  await page.mouse.up();
  await target.locator('[data-board-card="a"]').waitFor();
  assert.equal(await main.getAttribute('data-sent'), '1');
  assert.equal(await main.getAttribute('data-received'), '1');
});

test('a cancelled drop from another window does not block the next external drag', async (t) => {
  const page = await openApp(t, fixture, '?case=responsive-transfer');
  const target = page.locator('[data-board-grid="target"]');
  const box = await target.boundingBox();
  assert.ok(box);
  // Chromium dispatches no dragstart or dragend in the receiving document.
  const session = await page.context().newCDPSession(page);
  const send = (type: 'dragEnter' | 'dragOver' | 'drop') =>
    session.send('Input.dispatchDragEvent', {
      data: {
        dragOperationsMask: 1,
        items: [{ data: 'external', mimeType: 'text/plain' }],
      },
      type,
      x: box.x + 60,
      y: box.y + 50,
    });
  const placeholder = target.locator('[data-board-placeholder]');
  await send('dragEnter');
  await send('dragOver');
  await placeholder.waitFor();
  await narrowReceiver(target);
  await send('dragOver');
  await send('drop');
  await afterPaint(page);
  assert.equal(await placeholder.count(), 0);
  assert.equal(await page.locator('main').getAttribute('data-received'), '0');
  await send('dragEnter');
  await send('dragOver');
  await placeholder.waitFor();
  await send('drop');
  await target.locator('[data-board-card="external"]').waitFor();
  assert.equal(await page.locator('main').getAttribute('data-received'), '1');
});

test('native catalog drop uses the preview cell and reads data on drop inside a scaled board', async (t) => {
  const page = await openApp(t, fixture, '?case=catalog');
  const grid = page.locator('[data-board-grid]');
  await page
    .getByRole('button', { name: 'Orders' })
    .dragTo(grid, { targetPosition: { x: 200, y: 120 } });
  await afterPaint(page);
  const tile = page.locator('[data-board-card="orders"]');
  assert.equal(await tile.count(), 1);
  assert.deepEqual(await cardGeometry(tile), [3, 2, 1, 1]);
  assert.equal(await page.locator('[data-board-placeholder]').count(), 0);
  assert.equal(await page.locator('main').getAttribute('data-received'), '1');
  // In the transformed grid the steps are 60px and 50px. Counting unscaled
  // gaps would leave this near-threshold motion in the original cell.
  await drag(page, page.getByRole('button', { name: 'Переместить a' }), 32, 26);
  await page.mouse.up();
  await afterPaint(page);
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="a"]')),
    [1, 1, 1, 1],
  );
});

test('cancelling a catalog touch clears the preview and lets the next touch drop', async (t) => {
  const page = await openApp(t, fixture, '?case=catalog', { hasTouch: true });
  const source = await page.locator('[data-catalog]').boundingBox();
  const board = await page.locator('[data-board-grid]').boundingBox();
  assert.ok(source && board);
  const session = await page.context().newCDPSession(page);
  const start = async () => {
    await session.send('Input.dispatchTouchEvent', {
      touchPoints: [{ x: source.x + 5, y: source.y + 5 }],
      type: 'touchStart',
    });
    await session.send('Input.dispatchTouchEvent', {
      touchPoints: [{ x: board.x + 140, y: board.y + 65 }],
      type: 'touchMove',
    });
    await page.locator('[data-board-placeholder]').waitFor();
  };
  await start();
  await session.send('Input.dispatchTouchEvent', {
    touchPoints: [],
    type: 'touchCancel',
  });
  await afterPaint(page);
  assert.equal(await page.locator('[data-board-placeholder]').count(), 0);
  assert.equal(await page.locator('[data-board-drop]').count(), 0);
  assert.equal(await page.locator('main').getAttribute('data-received'), '0');
  await start();
  await session.send('Input.dispatchTouchEvent', {
    touchPoints: [],
    type: 'touchEnd',
  });
  await afterPaint(page);
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="touch"]')),
    [2, 1, 1, 1],
  );
  assert.equal(await page.locator('[data-board-placeholder]').count(), 0);
  assert.equal(await page.locator('main').getAttribute('data-received'), '1');
});

for (const steps of [1, 20]) {
  test(`a stacked receiver stays under the pointer during a ${steps}-step drag`, async (t) => {
    const page = await openApp(t, fixture, '?case=stack');
    const target = page.locator('[data-board-grid="target"]');
    const before = await target.boundingBox();
    assert.ok(before);
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      0,
      126,
      steps,
    );
    await afterPaint(page);
    assert.deepEqual(await target.boundingBox(), before);
    assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await target.locator('[data-board-card="a"]').count(), 1);
    assert.equal(await page.locator('[data-board-card="a"]').count(), 1);
    assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
    assert.equal(await page.locator('main').getAttribute('data-received'), '1');
    assert.equal(await target.getAttribute('data-board-drop'), null);
  });
}

test('a blocked stacked receiver leaves both boards unchanged', async (t) => {
  const page = await openApp(t, fixture, '?case=stack&blocked');
  const target = page.locator('[data-board-grid="target"]');
  await drag(
    page,
    page.getByRole('button', { name: 'Переместить a' }),
    0,
    126,
    20,
  );
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'blocked');
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await page.locator('main').getAttribute('data-sent'), '0');
  assert.equal(await page.locator('main').getAttribute('data-received'), '0');
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="a"]')),
    [0, 0, 1, 1],
  );
  assert.equal(await target.getAttribute('data-board-drop'), null);
});

test('a stacked receiver accepts a drop after reversing past both boards', async (t) => {
  const page = await openApp(t, fixture, '?case=stack');
  await page.addStyleTag({
    content:
      'main{height:200px;overflow:auto}main::-webkit-scrollbar{width:17px}',
  });
  const source = page.locator('[data-board-grid="source"]');
  const target = page.locator('[data-board-grid="target"]');
  const before = await source.boundingBox();
  assert.ok(before);
  await drag(page, page.getByRole('button', { name: 'Переместить a' }), 0, 210);
  await afterPaint(page);
  const after = await source.boundingBox();
  assert.ok(after && after.width < before.width);
  await page.mouse.move(before.x + 70, before.y + 145);
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await target.locator('[data-board-card="a"]').count(), 1);
  assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
  assert.equal(await page.locator('main').getAttribute('data-received'), '1');
});

for (const steps of [1, 20]) {
  test(`a compacted group stays under the pointer on a ${steps}-step return`, async (t) => {
    const page = await openApp(t, fixture, '?case=compact-drop');
    const group = page.locator('[data-board-group="g"]');
    const target = group.locator('[data-board-grid="g"]');
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      200,
      32,
      16,
    );
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(group), [0, 0, 2, 1]);
    const box = await target.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, {
      steps,
    });
    await afterPaint(page);
    assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
    assert.deepEqual(await target.boundingBox(), box);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await target.locator('[data-board-card="a"]').count(), 1);
    assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
    assert.equal(await target.getAttribute('data-board-drop'), null);
  });
}

for (const allowed of [false, true]) {
  test(`scrolling an independent receiver updates the drop to ${allowed ? 'allowed' : 'blocked'}`, async (t) => {
    const page = await openApp(t, fixture, '?case=wheel-drop');
    const source = page.locator('main > section:first-child');
    const receiver = page.locator('main > section:last-child');
    const grid = receiver.locator('[data-board-grid]');
    const tile = '[data-board-card="a"]';
    if (allowed)
      await receiver.evaluate((port) => {
        port.scrollTop = 200;
      });
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      400,
      105,
    );
    await afterPaint(page);
    assert.equal(
      await grid.getAttribute('data-board-drop'),
      allowed ? 'blocked' : 'allowed',
    );
    await page.mouse.wheel(0, allowed ? -200 : 200);
    await page.waitForFunction(
      (y) =>
        document.querySelector('main > section:last-child')?.scrollTop === y,
      allowed ? 0 : 200,
    );
    await afterPaint(page);
    assert.equal(
      await grid.getAttribute('data-board-drop'),
      allowed ? 'allowed' : 'blocked',
    );
    await page.mouse.up();
    await afterPaint(page);
    const main = page.locator('main');
    assert.equal(await main.getAttribute('data-sent'), allowed ? '1' : '0');
    assert.equal(await main.getAttribute('data-received'), allowed ? '1' : '0');
    assert.equal(await source.locator(tile).count(), allowed ? 0 : 1);
    assert.equal(await receiver.locator(tile).count(), allowed ? 1 : 0);
    if (allowed)
      assert.deepEqual(
        await cardGeometry(receiver.locator(tile)),
        [0, 1, 1, 1],
      );
  });
}
