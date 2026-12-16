import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  afterPaint,
  cardGeometry,
  checkTargets,
  drag,
  fixture,
  openApp,
  openGrid,
} from './fixtures.ts';

test('a touch drag starting on a nested title transfers capture to the selected header', async (t) => {
  const page = await openApp(t, fixture, '?case=editor', { hasTouch: true });
  const tile = page.locator('[data-board-card="clip"]');
  const title = page.getByText('Title', { exact: true });
  await title.waitFor();
  await afterPaint(page);
  const box = await title.boundingBox();
  assert.ok(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y }],
  });
  for (const dx of [30, 60, 110]) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + dx, y: y + dx / 2 }],
    });
    await afterPaint(page);
  }
  assert.equal(await tile.getAttribute('data-board-active'), 'pointer');
  assert.deepEqual(await cardGeometry(tile), [1, 1, 2, 4]);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await afterPaint(page);
  assert.equal(await tile.getAttribute('data-board-active'), null);
  assert.deepEqual(await cardGeometry(tile), [1, 1, 2, 4]);
});

for (const scenario of ['adaptive', 'nested']) {
  test(`pointer and keyboard moves share the active icon on the ${scenario} grid`, async (t) => {
    const page = await openApp(t, fixture, `?case=${scenario}`);
    const card = page.locator('[data-board-card="a"]');
    const move = card.getByRole('button', { name: 'Переместить a' });
    const icon = () => move.locator('svg').evaluate((node) => node.outerHTML);
    const idle = await icon();

    await move.press('Enter');
    await move.press('ArrowRight');
    assert.equal(await card.getAttribute('data-board-active'), 'keyboard');
    const active = await icon();
    assert.notEqual(active, idle);
    await move.press('Escape');
    assert.equal(await icon(), idle);
    assert.deepEqual(await cardGeometry(card), [0, 0, 1, 1]);

    await drag(page, move, 120, 0);
    await afterPaint(page);
    assert.equal(await card.getAttribute('data-board-active'), 'pointer');
    assert.equal(await icon(), active);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await icon(), idle);
    assert.deepEqual(await cardGeometry(card), [1, 0, 1, 1]);
  });
}

for (const release of ['up', 'move']) {
  test(`mouse capture lost just before pointer${release} ${release === 'up' ? 'commits' : 'cancels'} the drag`, async (t) => {
    const page = await openApp(t, fixture, '?case=adaptive');
    const card = page.locator('[data-board-card="a"]');
    const handle = card.getByRole('button', { name: 'Переместить a' });
    await handle.evaluate((button) => {
      document.addEventListener(
        'gotpointercapture',
        ({ pointerId }) => {
          button.dataset.pointerId = String(pointerId);
        },
        { once: true },
      );
    });
    await drag(page, handle, 120, 0);
    await afterPaint(page);
    assert.equal(await card.getAttribute('data-board-active'), 'pointer');
    assert.deepEqual(await cardGeometry(card), [1, 0, 1, 1]);
    // Chrome reports the loss on the next pointer event.
    await handle.evaluate((button) =>
      button.releasePointerCapture(Number(button.dataset.pointerId)),
    );
    if (release === 'move') await page.mouse.move(220, 40);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await card.getAttribute('data-board-active'), null);
    assert.deepEqual(await cardGeometry(card), [
      release === 'up' ? 1 : 0,
      0,
      1,
      1,
    ]);
  });
}

test('keyboard feedback reaches the accessibility tree for blocked and successful steps', async (t) => {
  const page = await openApp(t, fixture, '?case=adaptive');
  const handle = page.getByRole('button', { name: 'Переместить a' });
  const status = page.getByRole('status');
  await handle.press('Enter');
  await handle.press('ArrowLeft');
  await afterPaint(page);
  assert.match(
    await status.ariaSnapshot(),
    /Без изменений\. a, столбец 1, строка 1/,
  );
  await handle.press('ArrowRight');
  await afterPaint(page);
  assert.match(await status.ariaSnapshot(), /a, столбец 2, строка 1/);
  await handle.press('Escape');
  await afterPaint(page);
  assert.match(
    await status.ariaSnapshot(),
    /Отменено\. a, столбец 1, строка 1/,
  );
});

for (const [indent, step] of [
  [24, 60],
  [40, 75],
]) {
  test(`a ${indent}px header inset keeps move, north and north-west usable`, async (t) => {
    const page = await openApp(t, fixture, `?case=custom&indent=${indent}`);
    await page.locator('main').waitFor();
    await checkTargets(page, 9);
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      step,
      0,
    );
    await page.mouse.up();
    await page.locator('main[data-x="2"]').waitFor();
    assert.equal(await page.locator('main').getAttribute('data-w'), '2');
    await checkTargets(page, 9);
  });
}

for (const width of [375, 600]) {
  test(`the inner south-west corner keeps its own click at ${width}px`, async (t) => {
    const page = await openApp(t, fixture, `?case=edge&width=${width}&side=2`);
    const sw = page.locator('[data-board-card="a"] > [data-resize="sw"]');
    await sw.waitFor();
    await checkTargets(page, 27);
    await drag(page, sw, 0, 0);
    await page.mouse.up();
    assert.equal(await sw.getAttribute('aria-pressed'), 'true');
    await checkTargets(page, 27);
  });
}

for (const [width, side] of [
  [375, 2],
  [320, 1],
]) {
  test(`Tab, Enter and Escape select each handle in a nested ${side}×${side} group`, async (t) => {
    const page = await openApp(
      t,
      fixture,
      `?case=edge&width=${width}&side=${side}`,
    );
    const tile = page.locator('[data-board-card="a"]');
    await tile.waitFor();
    const bounds = await tile.boundingBox();
    assert.ok(bounds && bounds.width > 0 && bounds.height > 0);
    if (side === 1) assert.ok(bounds.width < 8 && bounds.height < 8);
    const handles = await tile.locator(':scope > button').all();
    assert.equal(handles.length, 9);
    // The two group move buttons precede the child's controls in tab order.
    await page
      .getByRole('button', { exact: true, name: 'Переместить inner' })
      .focus();
    for (const handle of handles) {
      await page.keyboard.press('Tab');
      const focus = await handle.evaluate((button) => {
        const style = getComputedStyle(button);
        return (
          button === document.activeElement &&
          button.matches(':focus-visible') &&
          style.outlineStyle === 'solid' &&
          Number.parseFloat(style.outlineWidth) >= 2
        );
      });
      assert.ok(focus, (await handle.getAttribute('aria-label')) ?? '');
      await page.keyboard.press('Enter');
      assert.equal(await handle.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[aria-pressed="true"]').count(), 1);
      await page.keyboard.press('Escape');
      assert.equal(await handle.getAttribute('aria-pressed'), 'false');
      assert.deepEqual(await tile.boundingBox(), bounds);
      if (side === 2) await checkTargets(page, 27);
    }
  });
}

test('a small nested east handle cannot resize vertically', async (t) => {
  const page = await openApp(t, fixture, '?case=edge&width=375&side=3');
  const tile = page.locator('[data-board-card="a"]');
  const east = tile.locator('[data-resize="e"]');
  await east.waitFor();
  await checkTargets(page, 27);
  await drag(page, east, 0, 6);
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await page.locator('main').getAttribute('data-h'), '1');
  await drag(page, tile.locator('[data-resize="se"]'), 0, 6);
  await page.mouse.up();
  await page.locator('main[data-h="2"]').waitFor();
});

test('a custom header leaves both move and corner controls usable', async (t) => {
  for (const suffix of ['', '&padding', '&narrow']) {
    const page = await openApp(t, fixture, `?case=custom${suffix}`);
    await page.locator('main').waitFor();
    await checkTargets(page, 9);
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      suffix === '&narrow' ? 32 : 75,
      0,
    );
    await page.mouse.up();
    await page.locator('main[data-x="2"][data-w="2"]').waitFor();
  }
});

for (const disabled of ['button', 'fieldset']) {
  test(`disabling the ${disabled} during a drag cancels it before release`, async (t) => {
    const page = await openApp(t, fixture, `?case=custom&${disabled}`);
    const handle = page.getByRole('button', { name: 'Переместить a' });
    const tile = page.locator('[data-board-card="a"]');
    await drag(page, handle, 75, 0);
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [2, 1, 2, 2]);
    const control = disabled === 'fieldset' ? page.locator('fieldset') : handle;
    await control.evaluate((node) => node.setAttribute('disabled', ''));
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [1, 1, 2, 2]);
    // Re-enabling the control before pointerup must not resume the old drag.
    await control.evaluate((node) => node.removeAttribute('disabled'));
    await page.mouse.move(420, 120);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await page.locator('main').getAttribute('data-x'), '1');
    assert.equal(await handle.getAttribute('aria-pressed'), 'false');
    await drag(page, handle, 75, 0);
    await page.mouse.up();
    await page.locator('main[data-x="2"]').waitFor();
  });

  test(`disabling a custom handle via ${disabled} blocks pointer gestures`, async (t) => {
    const page = await openApp(t, fixture, `?case=custom&disabled=${disabled}`);
    const handle = page.getByRole('button', { name: 'Переместить a' });
    const tile = page.locator('[data-board-card="a"]');
    assert.ok(await handle.isDisabled());
    const initial = await tile.boundingBox();
    await drag(page, handle, 75, 0);
    await afterPaint(page);
    assert.deepEqual(await tile.boundingBox(), initial);
    await page.mouse.up();
    assert.equal(await page.locator('main').getAttribute('data-x'), '1');
    await page.getByRole('button', { name: 'Enable' }).click();
    await drag(page, handle, 75, 0);
    await page.mouse.up();
    await page.locator('main[data-x="2"]').waitFor();
  });
}

test('disabling a handle clears a pending transfer and its highlight', async (t) => {
  const page = await openApp(t, fixture, '?case=stack');
  const handle = page.getByRole('button', { name: 'Переместить a' });
  const target = page.locator('[data-board-grid="target"]');
  await drag(page, handle, 0, 126);
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
  await handle.evaluate((node) => node.setAttribute('disabled', ''));
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), null);
  await page.mouse.up();
  assert.equal(await page.locator('main').getAttribute('data-sent'), '0');
  assert.equal(await page.locator('main').getAttribute('data-received'), '0');
});

test('an active corner cannot intercept switching from resize to move', async (t) => {
  const page = await openApp(t, fixture, '?case=corner');
  const corner = page.locator('[data-resize="ne"]');
  await corner.press('Enter');
  await checkTargets(page, 2);
  await corner.press('ArrowUp');
  assert.equal(await corner.getAttribute('aria-pressed'), 'true');
  await checkTargets(page, 2);
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.click();
  assert.equal(await corner.getAttribute('aria-pressed'), 'false');
  assert.equal(await move.getAttribute('aria-pressed'), 'true');
});

test('the default move handle stays reachable in a single narrow column', async (t) => {
  const page = await openGrid(t, { layouts: [{ i: 'a' }] });
  await checkTargets(page, 9);
});

test('card geometry applies to the frame without cascading to its handle', async (t) => {
  const page = await openGrid(t, {
    cols: 6,
    layouts: [{ h: 2, i: 'a', w: 2, x: 1, y: 1 }],
    rowHeight: 60,
  });
  const tile = page.locator('[data-board-card="a"]');
  assert.deepEqual(await tile.boundingBox(), {
    height: 120,
    width: 300,
    x: 150,
    y: 60,
  });
  const geometry = await tile.locator('[data-board-drag]').evaluate((node) => {
    const style = getComputedStyle(node);
    return ['position-x', 'position-y', 'width', 'height'].map((key) =>
      style.getPropertyValue(`--board-card-${key}`),
    );
  });
  assert.deepEqual(geometry, ['0', '0', '1', '1']);
});

test('small resize indicators paint visible pixels inside their buttons', async (t) => {
  const child = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const group = { children: [child], i: 'group' };
  for (const [card, width] of [
    [child, 375],
    [group, 600],
  ] as const) {
    const page = await openGrid(t, { layouts: [card] }, width);
    await checkTargets(page, card === child ? 9 : 18);
    const buttons = page.locator('[data-board-card="a"] > [data-resize]');
    assert.equal(await buttons.count(), 8);
    // Compare the same small region with and without each indicator. A
    // transparent button can receive a click even if its icon is clipped.
    const capture = () =>
      page.screenshot({ clip: { height: 60, width: 60, x: 0, y: 0 } });
    const visible = await capture();
    for (const button of await buttons.all()) {
      await button.evaluate((el) => {
        el.style.visibility = 'hidden';
      });
      const hidden = await capture();
      await button.evaluate((el) => el.style.removeProperty('visibility'));
      assert.ok(
        !visible.equals(hidden),
        `Invisible ${await button.getAttribute('data-resize')} at ${width}px`,
      );
    }
  }
});
