import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoardCard, BoardGrid } from '@vauweb/board-grid';
import { createElement } from 'react';
import { checkTargets, fixture, openApp, openGrid } from './fixtures.ts';

test('a returned BoardCard fills the widget without applying its layout twice', async (t) => {
  const item = {
    h: 1,
    i: 'a',
    payload: {
      children: createElement(
        'article',
        { style: { height: '100%', overflow: 'hidden', width: '100%' } },
        'Metric',
      ),
    },
    w: 1,
    x: 4,
    y: 0,
  };
  for (const explicit of [true, false]) {
    for (const gap of [16, 0]) {
      const page = await openGrid(t, {
        children: explicit
          ? createElement(BoardCard, { layout: item })
          : undefined,
        gap,
        layouts: [item],
        renderItem: (current) => createElement(BoardCard, { layout: current }),
      });
      const frame = page.locator('[data-board-card="a"]');
      const content = page.getByRole('article');
      assert.ok(await content.isVisible());
      assert.equal(await frame.count(), 1);
      assert.deepEqual(await content.boundingBox(), await frame.boundingBox());
      await checkTargets(page, 9);
    }
  }
});

test('local titles leave space for a BoardCard returned by renderItem', async (t) => {
  const item = {
    h: 1,
    i: 'a',
    payload: {
      children: createElement(
        'article',
        { style: { height: '100%', overflow: 'hidden', width: '100%' } },
        'Продажи',
      ),
    },
    title: createElement('span', null, 'Отчёт'),
    w: 12,
    x: 0,
    y: 0,
  };
  for (const [title, width] of [
    ['Свой', 900],
    [createElement('span', null, 'Отчёт'), 900],
    ['Свой', 375],
  ] as const) {
    const page = await openGrid(
      t,
      {
        children: createElement(BoardCard, { layout: { ...item, title } }),
        gap: 16,
        layouts: [item],
        renderItem: (current) => createElement(BoardCard, { layout: current }),
      },
      width,
    );
    const box = await page.getByRole('article').boundingBox();
    assert.ok(
      box && box.height > (width === 900 ? 28 : 6) && box.width === width,
    );
    assert.equal(
      await page.getByText('Отчёт').count(),
      title === 'Свой' ? 0 : 1,
    );
  }
});

test('a false local title never reserves space, including with renderItem', async (t) => {
  const item = {
    h: 1,
    i: 'a',
    payload: {
      children: createElement('article', {
        style: { height: '100%', overflow: 'hidden', width: '100%' },
      }),
    },
    w: 6,
    x: 0,
    y: 0,
  };
  for (const returned of [false, true]) {
    const page = await openGrid(
      t,
      {
        children: createElement(BoardCard, {
          layout: { ...item, title: false },
        }),
        layouts: [item],
        renderItem: returned
          ? (current) => createElement(BoardCard, { layout: current })
          : undefined,
      },
      375,
    );
    const frame = await page.locator('[data-board-card="a"]').boundingBox();
    assert.ok(frame && frame.height > 31);
    assert.deepEqual(await page.getByRole('article').boundingBox(), frame);
  }
});

test('a returned group fits the widget and leaves the next row clickable', async (t) => {
  const a = { h: 1, i: 'a', w: 2, x: 0, y: 0 };
  const c = { ...a, i: 'c', y: 1 };
  const style = { height: '100%', width: '100%' };
  const child = {
    ...a,
    i: 'b',
    payload: { children: createElement('article', { style }, 'Данные') },
    w: 1,
  };
  const group = { ...a, children: [child], i: 'inner', w: 1 };
  // Paint the upper widget last so any overflow can intercept the click.
  for (const [explicit, width] of [
    [true, 900],
    [false, 900],
    [true, 375],
  ] as const) {
    const layouts = [c, a];
    const page = await openGrid(
      t,
      {
        children: explicit
          ? layouts.map((layout) =>
              createElement(BoardCard, { key: layout.i, layout }),
            )
          : undefined,
        layouts,
        readOnly: true,
        renderItem: (current) =>
          current.i === 'a'
            ? createElement(BoardCard, { layout: group })
            : createElement('button', { style, type: 'button' }, 'Открыть'),
      },
      width,
    );
    const frame = await page.locator('[data-board-card="a"]').boundingBox();
    const inner = await page.getByRole('article').boundingBox();
    assert.ok(
      frame && inner && inner.height > 0 && inner.width === frame.width,
    );
    assert.ok(
      inner.y > frame.y && inner.y + inner.height <= frame.y + frame.height,
    );
    const button = page.getByRole('button', { name: 'Открыть' });
    await button.evaluate((el) =>
      el.addEventListener('click', () => el.setAttribute('data-hit', 'yes')),
    );
    const target = await button.boundingBox();
    assert.ok(target);
    await page.mouse.click(
      target.x + target.width / 2,
      target.y + target.height / 2,
    );
    assert.equal(await button.getAttribute('data-hit'), 'yes');
  }
});

test('independent boards inside widgets have their own row height', async (t) => {
  for (const rowHeight of [undefined, 40]) {
    const page = await openGrid(t, {
      layouts: [{ h: 1, i: 'a', w: 2 }],
      renderItem: () =>
        createElement(BoardGrid, {
          cols: 2,
          layouts: [{ i: 'b' }],
          rowHeight,
        }),
      rowHeight: 120,
    });
    const cell = await page.locator('[data-board-card="b"]').boundingBox();
    assert.ok(cell && cell.width > 74);
    assert.ok(Math.abs(cell.height - (rowHeight ?? cell.width)) < 0.1);
  }
});

test('the package renders explicit widgets through renderItem during SSR', async (t) => {
  const item = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const page = await openGrid(t, {
    children: createElement(BoardCard, { layout: item }),
    layouts: [item],
    renderItem: (current) =>
      createElement('strong', null, `Metric ${current.i}`),
  });
  assert.equal(
    await page.locator('[data-board-card="a"]').textContent(),
    'Metric a',
  );
});

test('a standalone group sizes itself from its content with or without a width', async (t) => {
  const page = await openApp(t, fixture, '?case=single');
  // Keep the whole square grid and its title in view for elementFromPoint.
  await page.setViewportSize({ height: 840, width: 600 });
  const group = page.locator('[data-board-group]');
  const child = page.locator('[data-board-card="a"]');
  for (const width of ['', '200px']) {
    await group.evaluate((element, value) => {
      element.style.width = value;
    }, width);
    const outer = await group.boundingBox();
    const inner = await child.boundingBox();
    assert.ok(outer && inner && inner.width > 0 && inner.height > 0);
    if (width) assert.equal(outer.width, 200);
    assert.ok(inner.x + inner.width <= outer.x + outer.width);
    assert.ok(inner.y + inner.height <= outer.y + outer.height);
    await checkTargets(page, 9);
  }
});

test('a headerless standalone group uses the available width', async (t) => {
  const page = await openApp(t, fixture, '?case=headerless');
  const parent = await page.locator('main').boundingBox();
  const group = await page.locator('[data-board-group]').boundingBox();
  const child = await page.locator('[data-board-card="a"]').boundingBox();
  assert.ok(parent && group && child);
  assert.equal(group.width, parent.width);
  assert.equal(group.height, parent.height);
  assert.ok(child.width > 0 && child.height > 0);
  await checkTargets(page, 9);
});

test('a standalone group commits a child move through onChangeLayout', async (t) => {
  const page = await openApp(t, fixture, '?case=standalone');
  const child = page.locator('[data-board-card="a"]');
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.hover();
  const button = await move.boundingBox();
  const box = await child.boundingBox();
  assert.ok(button && box);
  await page.mouse.down();
  await page.mouse.move(
    button.x + button.width / 2 + box.width,
    button.y + button.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  await page.locator('[data-board-group][data-child-x="1"]').waitFor();
  assert.equal((await child.boundingBox())?.x, box.x + box.width);
});

test('a nested drag stops when the parent changes its column count', async (t) => {
  const page = await openApp(t, fixture, '?case=nested');
  const child = page.locator('[data-board-card="a"]');
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.hover();
  const button = await move.boundingBox();
  const initial = await child.boundingBox();
  assert.ok(button && initial);
  await page.mouse.down();
  const x = button.x + button.width / 2;
  const y = button.y + button.height / 2;
  await page.mouse.move(x + 120, y, { steps: 4 });
  assert.equal((await child.boundingBox())?.x, initial.x + initial.width);
  await page.getByRole('button', { name: '4' }).dispatchEvent('click');
  await page.getByRole('button', { name: '2' }).waitFor();
  await page.mouse.move(x + 121, y);
  await page.mouse.up();
  const final = await child.boundingBox();
  assert.ok(final && final.width > initial.width);
  assert.equal(final.x, initial.x);
});

test('removing the group title keeps all nested pointer targets distinct', async (t) => {
  const child = { h: 2, i: 'child', w: 2, x: 0, y: 0 };
  const page = await openGrid(t, {
    cols: 4,
    layouts: [{ children: [child], h: 2, i: 'group', w: 2 }],
    renderGroupHeader: () => false,
  });
  await checkTargets(page, 18);
});

test('the default group toggle stays reachable beside move and resize handles', async (t) => {
  const page = await openGrid(
    t,
    {
      collapsedGroups: ['closed'],
      cols: 2,
      gap: 12,
      layouts: [
        { children: [], h: 3, i: 'open', title: 'A' },
        { children: [], h: 3, i: 'closed', title: 'B' },
        { i: 'next', static: true, x: 0, y: 3 },
      ],
      onCollapsedGroupsChange() {},
      positionStrategy: 'transform',
      rowHeight: 50,
      rows: 4,
    },
    300,
  );
  await checkTargets(page, 12);
  const group = page.locator('[data-board-group="closed"]');
  assert.equal((await group.boundingBox())?.height, 50);
  assert.equal(
    (await page.locator('[data-board-card="next"]').boundingBox())?.y,
    186,
  );
});

for (const [mode, buttons] of [
  ['editable', 18],
  ['static', 9],
  ['readOnly', 0],
] as const) {
  test(`a 50px ${mode} group leaves room for its child`, async (t) => {
    const child = { h: 1, i: 'child', w: 1, x: 0, y: 0 };
    const page = await openGrid(
      t,
      {
        layouts: [{ children: [child], i: 'group', static: mode === 'static' }],
        readOnly: mode === 'readOnly',
      },
      600,
    );
    const box = await page.locator('[data-board-card="child"]').boundingBox();
    assert.ok(box && box.height > 0 && box.width > 0);
    await checkTargets(page, buttons);
  });
}

test('the packaged stylesheet gives nested resize buttons distinct pointer targets', async (t) => {
  const tile = { h: 2, resizeHandles: ['se' as const], w: 2, x: 0, y: 0 };
  const child = { ...tile, i: 'child' };
  const group = { ...tile, children: [child], i: 'group' };
  const page = await openGrid(t, { cols: 4, layouts: [group] });
  for (const id of ['child', 'group']) {
    const button = page.locator(
      `[data-board-card="${id}"] > [data-resize="se"]`,
    );
    // Playwright checks that a click reaches this button, including hit testing.
    await button.click({ trial: true });
  }
});
