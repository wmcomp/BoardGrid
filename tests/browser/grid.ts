import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type BoardGridProps,
  GridBackground,
  gridToPixels,
} from '@vauweb/board-grid';
import { createElement } from 'react';
import {
  afterPaint,
  cardGeometry,
  checkTargets,
  drag,
  fixture,
  openApp,
  openGrid,
} from './fixtures.ts';

test('core coordinates match square cells with reduced gaps inside padding', async (t) => {
  const metrics = {
    width: 360,
    cols: 12,
    gap: 32,
    containerPadding: [20, 13] as const,
  };
  const item = { i: 'chart', w: 4, h: 2, x: 7, y: 3 };
  const page = await openGrid(
    t,
    {
      background: createElement(GridBackground),
      cols: metrics.cols,
      containerPadding: metrics.containerPadding,
      gap: metrics.gap,
      layouts: [item],
    },
    metrics.width,
  );
  const box = await page.locator('[data-board-card]').boundingBox();
  const rect = gridToPixels(item, metrics);
  assert.ok(
    box &&
      Math.abs(box.x - rect.left) < 0.1 &&
      Math.abs(box.y - rect.top) < 0.1,
  );
  assert.ok(
    Math.abs(box.width - rect.width) < 0.1 &&
      Math.abs(box.height - rect.height) < 0.1,
  );
  const layer = page.locator('[data-board-background] span');
  assert.match(
    await layer.evaluate((el) => getComputedStyle(el).backgroundImage),
    /repeating-linear-gradient/,
  );
});

test('background follows shortened group rows without affecting following widgets', async (t) => {
  const page = await openGrid(t, {
    background: createElement(GridBackground, { variant: 'cells' }),
    collapsedGroups: ['g'],
    collapsedGroupHeight: 35,
    containerPadding: 10,
    gap: 15,
    layouts: [
      { i: 'g', h: 3, children: [], y: 0 },
      { i: 'widget', y: 3 },
    ],
    rowHeight: 85,
  });
  const layer = page.locator('[data-board-background] span');
  assert.equal((await layer.first().boundingBox())?.height, 35);
  assert.equal((await layer.last().boundingBox())?.y, 60);
  assert.equal(
    (await page.locator('[data-board-card="widget"]').boundingBox())?.y,
    60,
  );
  assert.match(
    await layer.first().evaluate((el) => getComputedStyle(el).maskImage),
    /repeating-linear-gradient/,
  );
});

for (const fixed of [false, true]) {
  test(`root gaps shrink and recover with ${fixed ? 'fixed' : 'square'} rows`, async (t) => {
    const page = await openApp(
      t,
      fixture,
      `?case=root-gap${fixed ? '&fixed' : ''}`,
    );
    const port = page.locator('main');
    const grid = page.locator('[data-board-grid]');
    const tile = page.locator('[data-board-card="a"]');
    const move = page.getByRole('button', { name: 'Переместить a' });
    const gap = () =>
      grid.evaluate((el) => Number.parseFloat(getComputedStyle(el).columnGap));
    const before = await tile.boundingBox();
    assert.ok(before && before.width > 0);
    assert.ok(Math.abs(before.height - (fixed ? 60 : before.width)) < 0.1);
    await checkTargets(page, 9);
    const used = await gap();
    assert.ok(used >= 0 && used < 32);
    await drag(
      page,
      move,
      3 * (before.width + used),
      0.6 * (before.height + used),
    );
    await page.mouse.up();
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [3, 1, 1, 1]);
    const after = await tile.boundingBox();
    assert.ok(
      after && Math.abs(after.y - before.y - before.height - used) < 0.1,
    );
    await port.evaluate((el) => {
      el.style.width = '800px';
    });
    assert.equal(await gap(), 32);
    const wide = await tile.boundingBox();
    assert.ok(wide && Math.abs(wide.width - (800 - 11 * 32) / 12) < 0.1);
    await port.evaluate((el) => {
      el.style.width = '320px';
    });
    assert.deepEqual(await tile.boundingBox(), after);
  });
}

test('nested gaps leave usable cells and pointer steps match their actual width', async (t) => {
  const page = await openApp(t, fixture, '?case=gap');
  const tile = page.locator('[data-board-card="a"]');
  const initial = await tile.boundingBox();
  assert.ok(initial && initial.width > 0 && initial.height > 0);
  await checkTargets(page, 18);
  const move = page.getByRole('button', { name: 'Переместить a' });
  // Cross half of the actual step, but not half of the original, unclamped step.
  await drag(page, move, 11, 0);
  await page.mouse.up();
  await page.locator('main[data-x="1"]').waitFor();
  const final = await tile.boundingBox();
  assert.ok(final && Math.abs(final.x - initial.x - initial.width) < 0.1);
});

test('gaps adapt independently at each level of a small nested group', async (t) => {
  const tile = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const inner = { ...tile, children: [tile], h: 2, i: 'inner', w: 2 };
  const page = await openGrid(
    t,
    { gap: 16, layouts: [{ ...inner, children: [inner], i: 'outer' }] },
    600,
  );
  const box = await page.locator('[data-board-card="a"]').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0);
  await checkTargets(page, 27);
  await page
    .getByRole('button', { name: 'Переместить a' })
    .click({ trial: true });
});

test('an external change to the height of a nested grid cancels its drag', async (t) => {
  const page = await openApp(t, fixture, '?case=header');
  const tile = page.locator('[data-board-card="a"]');
  const initial = await tile.boundingBox();
  await drag(page, page.getByRole('button', { name: 'Переместить a' }), 0, 6);
  await page.getByRole('button', { name: 'Shrink' }).dispatchEvent('click');
  await afterPaint(page);
  const changed = await tile.boundingBox();
  assert.ok(initial && changed && changed.height > initial.height);
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await page.locator('main').getAttribute('data-y'), '0');
  assert.deepEqual(await tile.boundingBox(), changed);
});

test('transform positioning keeps the same card edges and resize targets as absolute positioning', async (t) => {
  const options: BoardGridProps = {
    cols: 5,
    gap: [14, 22],
    layouts: [{ h: 2, i: 'tile', w: 2, x: 2, y: 1 }],
    rowHeight: 80,
    rows: 4,
  };
  const page = await openGrid(t, { ...options, positionStrategy: 'transform' });
  const box = await page.locator('[data-board-card]').boundingBox();
  assert.ok(box);
  const step = (900 + 14) / 5;
  assert.ok(
    Math.abs(box.x - 2 * step) < 0.1 &&
      Math.abs(box.width - (2 * step - 14)) < 0.1,
  );
  assert.equal(box.y, 102);
  assert.equal(box.height, 182);
  await checkTargets(page, 9);
});

for (const fixed of [false, true]) {
  test(`transform positions stay aligned at row 10000 with ${fixed ? 'fixed rows and fractional gaps' : 'square cells'}`, async (t) => {
    const y = 10000;
    const page = await openGrid(
      t,
      {
        cols: 6,
        gap: fixed ? [12, 27.7] : 0,
        layouts: [
          { h: 4, i: 'above', x: 1, y: y - 4 },
          { i: 'short', x: 1, y },
          { h: 4, i: 'tall', x: 2, y },
          {
            children: [{ h: 1, i: 'child', w: 1, x: 1, y }],
            h: y + 4,
            i: 'group',
            w: 3,
            x: 3,
            y: 0,
          },
        ],
        positionStrategy: 'transform',
        rowHeight: fixed ? 80.13 : undefined,
        rows: fixed ? y + 5 : undefined,
      },
      601,
    );
    const cards = page.locator('[data-board-card]');
    assert.equal(await cards.count(), 5);
    assert.ok(
      await cards.evaluateAll((nodes) =>
        nodes.every((node) => getComputedStyle(node).transform !== 'none'),
      ),
    );
    const edges = () =>
      cards.evaluateAll((nodes) =>
        nodes.flatMap((node) => {
          const { top, left, right, bottom } = node.getBoundingClientRect();
          return [top, left, right, bottom];
        }),
      );
    const transformed = await edges();
    await page.locator('[data-board-grid]').evaluateAll((nodes) => {
      for (const node of nodes) node.removeAttribute('data-board-position');
    });
    const absolute = await edges();
    // At a million CSS pixels, layout and transform can round to adjacent subpixels.
    for (const [i, value] of transformed.entries())
      assert.ok(
        Math.abs(value - absolute[i]) < 0.25,
        `${value} vs ${absolute[i]}`,
      );
  });
}

test('styleless keeps nested targets and both gap lengths without theme colors', async (t) => {
  const page = await openApp(t, fixture, '?case=styleless');
  const group = page.locator('[data-board-group="g"]');
  const tile = page.locator('[data-board-card="a"]');
  const move = tile.locator('[data-board-drag]');
  await group.waitFor();
  await checkTargets(page, 18);
  assert.deepEqual(
    await group.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.backgroundColor, style.boxShadow, style.borderRadius];
    }),
    ['rgba(0, 0, 0, 0)', 'none', '0px'],
  );
  assert.deepEqual(
    await group.locator('[data-board-title]').evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.paddingLeft, style.fontWeight];
    }),
    ['0px', '400'],
  );
  await move.press('Enter');
  assert.equal(await tile.getAttribute('data-board-active'), 'keyboard');
  assert.deepEqual(
    await move.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.color, style.backgroundColor, style.touchAction];
    }),
    ['rgb(35, 45, 55)', 'rgba(0, 0, 0, 0)', 'none'],
  );
  await move.press('Escape');
  const before = await tile.boundingBox();
  assert.ok(before);
  await drag(page, move, before.width + 10, before.height + 20, 4);
  await afterPaint(page);
  assert.equal(await tile.getAttribute('data-board-active'), 'pointer');
  assert.equal(await tile.evaluate((el) => getComputedStyle(el).opacity), '1');
  await page.mouse.up();
  await afterPaint(page);
  const after = await tile.boundingBox();
  assert.ok(after);
  assert.deepEqual(await cardGeometry(tile), [1, 1, 1, 1]);
  assert.equal(after.x - before.x - before.width, 10);
  assert.equal(after.y - before.y - before.height, 20);
});
