import { expect, test } from '@rstest/core';
import {
  createLayout,
  type LayoutItem,
  transferItem,
} from '../src/components/BoardGrid';

const metric: LayoutItem = { h: 2, i: 'orders', w: 3, x: 0, y: 0 };
const group: LayoutItem = {
  children: [metric],
  h: 2,
  i: 'left',
  w: 4,
  x: 0,
  y: 0,
};

test('can fit an incoming widget and expand a full group while pushing the next row', () => {
  const items = createLayout([
    { ...group, resizeHandles: ['se'] },
    { ...metric, i: 'other', w: 5, x: 4 },
    { ...metric, i: 'below', y: 2 },
  ]);
  const moved = transferItem(items, 'other', { autoPlace: true, to: ['left'] });
  expect(moved).toHaveLength(2);
  expect(moved[0]).toMatchObject({
    children: [metric, { h: 2, i: 'other', w: 4, x: 0, y: 2 }],
    h: 4,
  });
  expect(moved[1].y).toBe(4);
  expect(items[0].children).toHaveLength(1);
  expect(items[2].y).toBe(2);
  expect(
    transferItem(items, 'other', { autoPlace: true, rows: 4, to: ['left'] }),
  ).toBe(items);
  expect(transferItem(items, 'other', { to: ['left'] })).toBe(items);
});

test('a bounded group can use the row vacated by the incoming card', () => {
  const child = { h: 1, i: 'b', w: 1, x: 0, y: 0 };
  const cards = [{ children: [child], i: 'g', isBounded: true }, { i: 'a' }];
  const options = { autoPlace: true, cols: 1, to: ['g'] };
  const stacked = createLayout(cards, { cols: 1 });
  const moved = transferItem(stacked, 'a', options);
  expect(moved).toEqual([
    { ...stacked[0], children: [child, stacked[1]], h: 2 },
  ]);
  expect(transferItem(stacked, 'a', { ...options, rows: 2 })).toEqual(moved);

  const adjacent = createLayout(cards, { cols: 2 });
  expect(transferItem(adjacent, 'a', { ...options, cols: 2 })).toBe(adjacent);
});

test('growing a group rounds up to the first step that fits and respects limits', () => {
  const child = { h: 1, i: 'b', w: 1, x: 0, y: 0 };
  const owner = { children: [child], i: 'g' };
  const items = createLayout([owner, { i: 'a' }]);
  const options = { autoPlace: true, snapStep: 3, to: ['g'] };
  const moved = transferItem(items, 'a', options);
  expect(moved[0]).toMatchObject({ children: [child, { i: 'a', y: 1 }], h: 4 });
  expect(transferItem(items, 'a', { ...options, rows: 3 })).toBe(items);
  expect(
    transferItem(items, 'a', { ...options, constrainSize: () => null }),
  ).toBe(items);

  const taller = createLayout([
    { ...owner, snapStep: { y: 2 } },
    { h: 4, i: 'a' },
  ]);
  expect(transferItem(taller, 'a', options)[0].h).toBe(5);
  const limited = createLayout([{ ...owner, maxH: 3 }, { i: 'a' }]);
  expect(transferItem(limited, 'a', options)).toBe(limited);
});

test('a bounded neighbor can also move into the vacated row', () => {
  const items = createLayout(
    [
      { children: [{ h: 1, i: 'b', w: 1, x: 0, y: 0 }], i: 'g' },
      { i: 'below', isBounded: true },
      { i: 'a' },
    ],
    { cols: 1 },
  );
  const moved = transferItem(items, 'a', {
    autoPlace: true,
    cols: 1,
    to: ['g'],
    verticalCompact: true,
  });
  expect(moved).toMatchObject([
    { children: [{ i: 'b' }, { i: 'a' }], h: 2, i: 'g', y: 0 },
    { i: 'below', y: 2 },
  ]);
});

test('prevents cycles, unknown paths, duplicate IDs and forbidden moves', () => {
  const target = { ...group, i: 'right', x: 4 };
  const items = createLayout([group, target]);
  expect(transferItem(items, 'left', { autoPlace: true, to: ['left'] })).toBe(
    items,
  );
  expect(
    transferItem(items, 'orders', { from: ['left'], to: ['missing'] }),
  ).toBe(items);
  expect(
    transferItem(items, 'orders', {
      autoPlace: true,
      from: ['left'],
      to: ['right'],
    }),
  ).toBe(items);
  for (const flag of [
    { static: true },
    { isDraggable: false },
    { isBounded: true },
  ]) {
    const locked = [{ ...group, children: [{ ...metric, ...flag }] }];
    expect(transferItem(locked, 'orders', { from: ['left'] })).toBe(locked);
  }
  for (const limit of [{ isResizable: false }, { minW: 5 }]) {
    const fixed = [group, { ...metric, i: 'other', w: 5, x: 4, ...limit }];
    expect(
      transferItem(fixed, 'other', { autoPlace: true, to: ['left'] }),
    ).toBe(fixed);
  }
});

test('a transfer to an ancestor preserves the updated branch and other children', () => {
  const outer = { ...group, children: [group], h: 4, i: 'outer' };
  const items = [outer];
  const moved = transferItem(items, 'orders', {
    from: ['outer', 'left'],
    to: ['outer'],
  });
  expect(moved[0].children).toMatchObject([
    { children: [], i: 'left' },
    { i: 'orders', y: 2 },
  ]);
  expect(outer.children[0].children).toEqual([metric]);
});

test('only verticalCompact closes gaps in both groups after a transfer', () => {
  const below = { ...metric, i: 'below', y: 2 };
  const fixed = { h: 1, i: 'fixed', static: true, w: 1, x: 0, y: 1 };
  const side = { ...fixed, h: 4, i: 'side', x: 3, y: 0 };
  const items = createLayout([
    { ...group, children: [metric, below], h: 4 },
    { ...group, children: [fixed, side], h: 6, i: 'right', x: 4 },
  ]);
  const options = {
    from: ['left'],
    position: { x: 0, y: 4 },
    to: ['right'],
  };
  const free = transferItem(items, 'orders', options);
  expect(free[0].children).toEqual([below]);
  expect(free[1].children).toEqual([fixed, side, { ...metric, y: 4 }]);

  const packed = transferItem(items, 'orders', {
    ...options,
    verticalCompact: true,
  });
  expect(packed[0].children).toEqual([{ ...below, y: 0 }]);
  expect(packed[1].children).toEqual([fixed, side, { ...metric, y: 2 }]);
  expect(items[0].children).toEqual([metric, below]);
});
