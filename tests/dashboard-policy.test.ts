import { afterEach, expect, test } from '@rstest/core';
import { createLayout } from '../src/components/BoardGrid';
import {
  addWidget,
  applyPolicy,
  type Card,
  compactCols,
  compactLayout,
  createDropCheck,
  createGroup,
  desktopCols,
  editCard,
  example,
  group,
  readDashboard,
  sameDashboard,
  saveCompact,
  saveDesktop,
  storageKey,
  type Widget,
  widget,
  widgetDestinations,
  writeDashboard,
} from '../src/demo/model/dashboard';
import {
  defaultGrid,
  type GridSettings,
  gridPolicy,
} from '../src/demo/model/grid';

afterEach(() => localStorage.removeItem(storageKey));

function metric(i: string, column = 0, y = 0, h = 2): Card {
  return {
    ...widget('orders', i),
    h,
    payload: {
      compact: { h, w: 1, x: column, y },
      kind: 'orders',
      name: i,
    },
    w: 3,
    x: column * 3,
    y,
  };
}

function section(children: Card[]): Card {
  return {
    ...group('group', 'Группа'),
    children,
    compact: { h: 4, w: 2, x: 0, y: 0 },
    h: 4,
    w: 6,
    x: 0,
    y: 0,
  };
}

function checkLayouts(items: Card[], grid: GridSettings) {
  const desktop = createLayout<Widget>(items, {
    ...gridPolicy(grid),
    cols: desktopCols,
  });
  const small = compactLayout(items, grid);
  const compact = createLayout<Widget>(small, {
    ...gridPolicy(grid),
    cols: compactCols,
  });
  expect(desktop).toEqual(items);
  expect(compact).toEqual(small);
  const current = { ...example, grid, items };
  writeDashboard(current);
  const { dashboard, status } = readDashboard();
  expect(status).toBe('restored');
  expect(sameDashboard(current, dashboard)).toBe(true);
}

test('row wrapping grows a group around unequal heights on both layouts', () => {
  const grid: GridSettings = { ...defaultGrid, packing: 'wrap' };
  const original = [
    section([metric('tall', 0, 0, 4), metric('top', 1), metric('lower', 1, 2)]),
    { ...metric('pinned', 0, 4), static: true },
  ];
  const items = applyPolicy(original, grid, defaultGrid);
  for (const layout of [items, compactLayout(items, grid)]) {
    expect(layout[0].h).toBe(6);
    expect(layout[0].children?.[2].y).toBe(4);
    expect(layout[1]).toMatchObject({ static: true, x: 0, y: 4 });
  }
  expect(original[0].h).toBe(4);
  checkLayouts(items, grid);
});

for (const compact of [false, true]) {
  test(`unpinning a widget lets its pinned group rewrap on the ${compact ? 'desktop' : 'compact'} layout`, () => {
    const grid: GridSettings = { ...defaultGrid, packing: 'wrap' };
    // The pinned widget fits under the short card. Once unpinned, it must
    // start a new row below the tallest card on the other screen.
    const tall = { ...metric('a', 0, 0, compact ? 2 : 4), h: compact ? 4 : 2 };
    const source = {
      ...section([
        tall,
        metric('b', 1),
        { ...metric('c', 1, 2), static: true },
      ]),
      static: true,
    };
    const items = applyPolicy([source], grid, defaultGrid);
    const visible = compact ? compactLayout(items, grid) : items;
    const edited = editCard(visible, 'c', (card) => ({
      ...card,
      static: false,
    }));
    const save = compact ? saveCompact : saveDesktop;
    const next = applyPolicy(save(items, edited, grid), grid, grid);
    for (const small of [false, true]) {
      const [result] = small ? compactLayout(next, grid) : next;
      const height = compact === small ? 4 : 6;
      expect(result).toMatchObject({ h: height, static: true, x: 0, y: 0 });
      expect(result.children?.[2]).toMatchObject({
        i: 'c',
        static: false,
        y: height - 2,
      });
    }
    checkLayouts(next, grid);
  });

  test(`a pinned destination rejects a transfer that would rewrap past its ${compact ? 'desktop' : 'compact'} height`, () => {
    const grid: GridSettings = { ...defaultGrid, packing: 'wrap' };
    const tall = { ...metric('a', 0, 0, compact ? 2 : 4), h: compact ? 4 : 2 };
    const target = { ...section([tall, metric('b', 1)]), static: true };
    const items = applyPolicy([target, metric('c', 0, 4)], grid, defaultGrid);
    const visible = compact ? compactLayout(items, grid) : items;
    const canDrop = createDropCheck(items, compact, grid);
    const [move] = widgetDestinations(
      visible,
      visible[1],
      compact ? compactCols : desktopCols,
      canDrop,
      grid,
    );
    expect(move.next).not.toBe(visible);
    expect(canDrop(move.next)).toBe(false);
    expect(move.disabled).toBe(true);
    const save = compact ? saveCompact : saveDesktop;
    expect(save(items, move.next, grid)).toBe(items);
  });

  test(`a pinned source can lose a widget to deletion but rejects transfers that overflow the ${compact ? 'desktop' : 'compact'} layout`, () => {
    const grid: GridSettings = { ...defaultGrid, packing: 'wrap' };
    // The other layout fits two 2-row cards above two 4-row cards. Removing
    // the first puts a tall card on both rows and needs 8 rows instead of 6.
    const bottom = (id: string, column: number) => ({
      ...metric(id, column, 2, compact ? 2 : 4),
      h: compact ? 4 : 2,
    });
    const source = {
      ...section([metric('a'), metric('b', 1), bottom('c', 0), bottom('d', 1)]),
      compact: { h: compact ? 4 : 6, w: 2, x: 0, y: 0 },
      h: compact ? 6 : 4,
      static: true,
    };
    const items = applyPolicy([source], grid, defaultGrid);
    const visible = compact ? compactLayout(items, grid) : items;
    const children = visible[0].children;
    if (!children) throw new Error('Missing group');
    const canDrop = createDropCheck(items, compact, grid);
    const move = (index: number) =>
      widgetDestinations(
        visible,
        children[index],
        compact ? compactCols : desktopCols,
        canDrop,
        grid,
      )[0];
    const blocked = move(0);
    expect(blocked.next).not.toBe(visible);
    expect(canDrop(blocked.next)).toBe(false);
    expect(blocked.disabled).toBe(true);
    expect(move(3).disabled).toBe(false);
    const save = compact ? saveCompact : saveDesktop;
    expect(save(items, blocked.next, grid)).toBe(items);

    const removed = editCard(visible, 'a', () => null);
    const next = applyPolicy(save(items, removed, grid), grid, grid);
    const other = compact ? next : compactLayout(next, grid);
    expect(other[0]).toMatchObject({
      children: [{ i: 'b' }, { i: 'c' }, { i: 'd' }],
      h: 8,
      static: true,
      x: 0,
      y: 0,
    });
    checkLayouts(next, grid);
  });
}

test('leaving overlap separates groups, children and pinned cards before packing', () => {
  const overlap: GridSettings = {
    ...defaultGrid,
    collision: 'overlap',
    packing: 'wrap',
  };
  expect(gridPolicy(overlap)).toEqual({
    allowOverlap: true,
    compactor: undefined,
    compactType: null,
    preventCollision: false,
  });
  const stacked = [
    section([
      metric('a', 0, 0, 4),
      metric('b', 0, 0, 4),
      { ...metric('pinned', 0, 0, 4), static: true },
    ]),
    { ...metric('fixed'), static: true },
  ];
  checkLayouts(stacked, overlap);
  for (const packing of ['none', 'vertical', 'horizontal', 'wrap'] as const) {
    const grid: GridSettings = {
      ...defaultGrid,
      collision: 'prevent',
      packing,
    };
    const items = applyPolicy(stacked, grid, overlap);
    for (const layout of [items, compactLayout(items, grid)]) {
      expect(layout[0].h).toBeGreaterThanOrEqual(8);
      expect(layout[0].children?.[2]).toMatchObject({ x: 0, y: 0 });
      expect(layout[1]).toMatchObject({ x: 0, y: 0 });
    }
    checkLayouts(items, grid);
  }
  expect(stacked[0].h).toBe(4);
});

test('stacked cards survive adding, grouping, copying and a compact menu transfer', () => {
  const grid: GridSettings = { ...defaultGrid, collision: 'overlap' };
  const stacked = [metric('a'), metric('b'), metric('c')];
  const withWidget = addWidget(stacked, 'extra', 'orders', undefined, grid);
  const grouped = saveDesktop(
    withWidget,
    createGroup(withWidget, 'g', 'Группа', new Set(['c']), grid),
    grid,
  );
  const child = grouped.find((item) => item.i === 'g')?.children?.[0];
  expect(child?.i).toBe('c');
  const copied = addWidget(grouped, 'copy', 'orders', child, grid);
  const small = compactLayout(copied, grid);
  const canDrop = createDropCheck(copied, true, grid);
  const [destination] = widgetDestinations(
    small,
    small[0],
    compactCols,
    canDrop,
    grid,
  );
  expect(destination.disabled).toBe(false);
  const moved = saveCompact(copied, destination.next, grid);
  expect(
    moved.find((item) => item.i === 'g')?.children?.map((item) => item.i),
  ).toEqual(['c', 'copy', 'a']);
  checkLayouts(moved, grid);
});

test('sample numbers affect comparison and only positive integers are restored', () => {
  const item = metric('sample');
  const dashboard = {
    ...example,
    items: [
      {
        ...item,
        payload: { kind: 'orders' as const, name: 'sample', sample: 17 },
      },
    ],
  };
  writeDashboard(dashboard);
  const saved = readDashboard().dashboard;
  expect(saved.items[0].payload?.sample).toBe(17);
  expect(sameDashboard(saved, { ...dashboard, items: [item] })).toBe(false);
  for (const sample of [0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    const first = dashboard.items[0];
    writeDashboard({
      ...dashboard,
      items: [{ ...first, payload: { ...first.payload, sample } }],
    });
    expect(readDashboard().status).toBe('error');
  }
});
