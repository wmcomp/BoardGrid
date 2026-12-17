import { expect, test } from '@rstest/core';
import {
  createLayout,
  fastVerticalCompactor,
  type LayoutItem,
  type TransferOptions,
  transferItem,
  updateLayout,
  wrapCompactor,
} from '../src/components/BoardGrid/core';
import { growGroupForMove } from '../src/components/BoardGrid/groupGrowth';
import {
  groupAt,
  itemAt,
  sameGeometry,
} from '../src/components/BoardGrid/layoutTree';
import { planTransfer } from '../src/components/BoardGrid/transfer';

const metric: LayoutItem = { h: 2, i: 'orders', w: 3, x: 0, y: 0 };
const group: LayoutItem = {
  children: [metric],
  h: 2,
  i: 'left',
  w: 4,
  x: 0,
  y: 0,
};

test('nested lookups follow the whole path and geometry ignores presentation changes', () => {
  const root = [{ ...group, children: [group], i: 'outer' }];
  const path = ['outer', 'left'];
  expect(groupAt(root, path)).toBe(group);
  expect(itemAt(root, path, metric.i)).toBe(metric);
  expect(itemAt(root, path, 'missing')).toBeUndefined();
  expect(itemAt(root, ['left'], metric.i)).toBeUndefined();
  expect(groupAt(root, [])).toBeUndefined();
  expect(groupAt(root, [...path, metric.i])).toBeUndefined();

  const compare = (children: LayoutItem[]) =>
    sameGeometry([group], [{ ...group, children }]);
  expect(sameGeometry(root, root)).toBe(true);
  expect(compare([metric])).toBe(true);
  expect(compare([{ ...metric, title: 'Renamed' }])).toBe(true);
  const peer = { ...metric, i: 'peer', y: 2 };
  expect(sameGeometry([metric, peer], [metric, { ...peer, y: 3 }])).toBe(false);
  expect(sameGeometry([group], [{ ...group, children: undefined }])).toBe(
    false,
  );
  expect(compare([])).toBe(false);
  expect(compare([metric, { ...metric, i: 'added' }])).toBe(false);
  for (const change of [
    { i: 'other' },
    { x: 1 },
    { y: 1 },
    { w: 2 },
    { h: 1 },
    { children: [] },
  ])
    expect(compare([{ ...metric, ...change }])).toBe(false);
});

test('growing after a local move shifts an entire chain without changing the input', () => {
  const cards = createLayout([
    { ...group, resizeHandles: ['n', 'se'], snapStep: { y: 2 } },
    { i: 'below', x: 0, y: 2 },
    { i: 'last', x: 0, y: 3 },
    { i: 'side', x: 4, y: 2 },
  ]);
  const children = updateLayout([metric], metric.i, 0, 1, { cols: group.w });
  const next = growGroupForMove(cards, ['left'], children, { snapStep: 3 });
  expect(next).toMatchObject([
    { children, h: 4 },
    { i: 'below', y: 4 },
    { i: 'last', y: 5 },
    { i: 'side', y: 2 },
  ]);
  expect(next?.[3]).toBe(cards[3]);
  expect(cards[0]).toMatchObject({ children: [metric], h: 2 });
  expect(cards[1].y).toBe(2);
});

test('group growth obeys resize restrictions, locks, collisions and the board height', () => {
  const children = [{ ...metric, y: 1 }];
  const cards = createLayout([group, { i: 'below', x: 0, y: 2 }]);
  for (const restriction of [
    { static: true },
    { isBounded: true },
    { isResizable: false },
    { maxH: 2 },
    { resizeHandles: [] },
    { resizeHandles: ['n' as const] },
  ]) {
    const items = [{ ...cards[0], ...restriction }, cards[1]];
    expect(growGroupForMove(items, ['left'], children, {})).toBeUndefined();
  }
  for (const restriction of [
    { static: true },
    { isBounded: true },
    { isDraggable: false },
  ]) {
    const items = [cards[0], { ...cards[1], ...restriction }];
    expect(growGroupForMove(items, ['left'], children, {})).toBeUndefined();
  }
  for (const options of [
    { constrainSize: () => null },
    { preventCollision: true },
    { rows: 3 },
  ]) {
    expect(
      growGroupForMove(cards, ['left'], children, options),
    ).toBeUndefined();
  }
  expect(
    growGroupForMove(cards, ['left'], children, { allowOverlap: true }),
  ).toMatchObject([{ h: 3 }, { y: 2 }]);
  expect(growGroupForMove(cards, ['missing'], children, {})).toBeUndefined();
});

test('group growth preserves the anchored side and compacts the actual moved children', () => {
  const cards = createLayout([
    { ...group, aspectRatio: 2, resizeHandles: ['sw'], x: 2 },
  ]);
  const children = [{ ...metric, y: 1 }];
  const next = growGroupForMove(cards, ['left'], children, {
    cols: 6,
    compactor: (boxes, { cols, rows }) => {
      if (boxes[0].i !== metric.i) return boxes;
      expect({ cols, rows }).toEqual({ cols: 6, rows: 3 });
      expect(boxes[0].y).toBe(1);
      return boxes.map((box) => ({ ...box, x: cols - box.w }));
    },
  });
  expect(next).toMatchObject([
    { children: [{ x: 3, y: 1 }], h: 3, w: 6, x: 0 },
  ]);
  expect(
    growGroupForMove(cards, ['left'], children, { compactor: () => [] }),
  ).toBeUndefined();
  expect(children[0].x).toBe(0);
});

test('growth can propagate through several groups or stop at a fixed ancestor with spare space', () => {
  const path = ['outer', 'left'];
  const children = [{ ...metric, y: 1 }];
  const outer = {
    children: [group, { h: 1, i: 'inner neighbor', w: 1, x: 0, y: 2 }],
    h: 3,
    i: 'outer',
    w: 4,
  };
  const cards = createLayout([outer, { i: 'below', x: 0, y: 3 }]);
  const next = growGroupForMove(cards, path, children, { rows: 5 });
  expect(next).toMatchObject([
    { children: [{ children, h: 3 }, { y: 3 }], h: 4 },
    { y: 4 },
  ]);
  expect(growGroupForMove(cards, path, children, { rows: 4 })).toBeUndefined();
  for (const limit of [{ static: true }, { isBounded: true }, { maxH: 3 }]) {
    const limited = [{ ...cards[0], ...limit }, cards[1]];
    expect(growGroupForMove(limited, path, children, {})).toBeUndefined();
  }
  const fixed = createLayout([{ ...outer, h: 4, static: true }]);
  expect(growGroupForMove(fixed, path, children, {})).toMatchObject([
    { children: [{ children, h: 3 }, { y: 3 }], h: 4, static: true },
  ]);
  const locked = createLayout([
    { ...outer, children: [{ ...group, static: true }] },
  ]);
  expect(growGroupForMove(locked, path, children, {})).toBeUndefined();
});

test('a nested compactor receives the final parent height exactly once with and without growth', () => {
  const path = ['outer', 'left'];
  const children = [{ ...metric, y: 1 }];
  for (const h of [2, 4]) {
    const cards = createLayout([
      { children: [group], h, i: 'outer', snapStep: 2, w: 4 },
    ]);
    const heights: (number | undefined)[] = [];
    const innerHeights: (number | undefined)[] = [];
    const before: (number | undefined)[] = [];
    const next = growGroupForMove(cards, path, children, {
      compactor: (boxes, { rows }) => {
        if (boxes[0].i === metric.i) innerHeights.push(rows);
        if (boxes[0].i !== group.i) return boxes;
        heights.push(rows);
        return rows ? boxes.map((box) => ({ ...box, y: rows - box.h })) : [];
      },
      constrainSize: (size, { item, rows }) => {
        if (item.i === group.i) before.push(rows);
        return size;
      },
    });
    expect(before).toEqual([h]);
    expect(innerHeights).toEqual([3]);
    expect(heights).toEqual([4]);
    expect(next).toMatchObject([
      { children: [{ children, h: 3, y: 1 }], h: 4 },
    ]);
  }
});

test('child compaction during growth can reach but not cross the old boundary for a bounded sibling', () => {
  const bounded = { h: 1, i: 'fixed', isBounded: true, w: 1, x: 3, y: 0 };
  const cards = createLayout([{ ...group, children: [metric, bounded] }]);
  const children = [{ ...metric, y: 1 }, bounded];
  const compact = (y: number) =>
    growGroupForMove(cards, ['left'], children, {
      compactor: (boxes) =>
        boxes.map((item) => (item.i === bounded.i ? { ...item, y } : item)),
    });
  expect(compact(1)?.[0].children?.[1]).toEqual({ ...bounded, y: 1 });
  expect(compact(2)).toBeUndefined();
});

test('a transfer compacts the grown group once with the incoming card in place', () => {
  const items = createLayout([group, { ...metric, i: 'incoming', x: 4 }]);
  const calls: string[][] = [];
  const moved = transferItem(items, 'incoming', {
    autoPlace: true,
    compactor: (boxes, { rows }) => {
      if (rows === 4) calls.push(boxes.map((item) => item.i));
      return boxes;
    },
    to: ['left'],
  });
  expect(calls).toEqual([['orders', 'incoming']]);
  expect(moved[0]).toMatchObject({
    children: [metric, { i: 'incoming', y: 2 }],
    h: 4,
  });
});

test('a transfer cannot compact a bounded sibling into newly added rows', () => {
  const bounded = { ...metric, isBounded: true };
  const items = createLayout([
    { ...group, children: [bounded], snapStep: 4 },
    { ...metric, i: 'incoming', x: 4 },
  ]);
  const moved = transferItem(items, 'incoming', {
    autoPlace: true,
    compactor: (boxes, { rows }) =>
      boxes.map((item) =>
        item.isBounded && rows === 6 ? { ...item, y: 4 } : item,
      ),
    to: ['left'],
  });
  expect(moved).toBe(items);
});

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

test('a drop snaps from the receiving origin independently of the source axis and position', () => {
  const items = createLayout([
    { ...group, children: [], h: 4 },
    { dragAxis: 'x', i: 'new', snapStep: 2, x: 5, y: 3 },
  ]);
  const moved = transferItem(items, 'new', {
    position: { x: 1, y: 1 },
    to: ['left'],
  });
  expect(moved[0].children).toMatchObject([{ i: 'new', x: 2, y: 2 }]);
});

test('automatic transfer keeps edge-aligned positions and relocates out-of-bounds drops', () => {
  const items = createLayout([
    { ...group, children: [] },
    { i: 'new', w: 2 },
  ]);
  const options = { autoPlace: true, to: ['left'] };
  for (const position of [
    { x: 0, y: 1 },
    { x: 2, y: 0 },
    { x: 2, y: 1 },
  ]) {
    const moved = transferItem(items, 'new', { ...options, position });
    expect(moved[0].children).toMatchObject([{ i: 'new', ...position }]);
  }
  for (const position of [
    { x: -1, y: 1 },
    { x: 3, y: 1 },
    { x: 2, y: -1 },
    { x: 2, y: 2 },
  ]) {
    const moved = transferItem(items, 'new', { ...options, position });
    expect(moved[0].children).toMatchObject([{ i: 'new', x: 0, y: 0 }]);
    expect(transferItem(items, 'new', { position, to: ['left'] })).toBe(items);
  }
});

test('vertical packing and wrapping can clear a row for a transfer into a fixed group', () => {
  const children = [
    { ...metric, h: 1, w: 1 },
    { ...metric, h: 1, i: 'second', w: 1, x: 1, y: 1 },
  ];
  const items = createLayout([
    { ...group, children, static: true, w: 2 },
    { i: 'new', w: 2 },
  ]);
  const to = ['left'];
  expect(transferItem(items, 'new', { autoPlace: true, to })).toBe(items);
  expect(transferItem(items, 'new', { compactType: 'vertical', to })).toBe(
    items,
  );
  for (const options of [
    { autoPlace: true, compactType: 'vertical' as const },
    { autoPlace: true, compactor: fastVerticalCompactor },
    { compactor: wrapCompactor },
  ]) {
    expect(
      transferItem(items, 'new', { ...options, to })[0].children,
    ).toMatchObject([
      children[0],
      { i: 'second', y: 0 },
      { i: 'new', x: 0, y: 1 },
    ]);
  }
});

test('automatic placement reports the original neighbors before packing a board that already fits', () => {
  const items = createLayout([
    { ...group, children: [{ ...metric, h: 1, y: 1 }] },
    { h: 2, i: 'new' },
  ]);
  const moved = transferItem(items, 'new', {
    compactType: 'vertical',
    constrainPosition: (point, { items }) => (items[0].y === 1 ? point : null),
    to: ['left'],
  });
  expect(moved[0].children).toMatchObject([{ y: 0 }, { i: 'new', x: 3, y: 0 }]);
  const root = [{ ...group, y: 1 }];
  expect(
    transferItem(root, metric.i, {
      compactor: wrapCompactor,
      constrainPosition: (point, { items }) =>
        items[0].y === 1 ? point : null,
      from: ['left'],
    }),
  ).toHaveLength(2);
});

test('an explicit catalog position is adjusted only once', () => {
  const source = createLayout([{ i: 'new' }]);
  const plan = planTransfer(
    source,
    [],
    'new',
    {
      constrainPosition: ({ x, y }) => ({ x: x + 1, y }),
      position: { x: 0, y: 0 },
    },
    { external: true },
  );
  expect(plan?.result[0].x).toBe(1);
});

test('a wrapped transfer cannot push a bounded child past the original bottom', () => {
  const children = createLayout([
    { h: 2, i: 'tall', x: 1, y: 0 },
    { i: 'bounded', isBounded: true, x: 0, y: 1 },
  ]);
  const items = createLayout([{ ...group, children, w: 2 }, { i: 'new' }]);
  expect(
    transferItem(items, 'new', {
      autoPlace: true,
      compactor: wrapCompactor,
      to: ['left'],
    }),
  ).toBe(items);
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

test('automatic placement checks the position once against the final group dimensions', () => {
  const child = { h: 1, i: 'b', w: 1, x: 0, y: 0 };
  const items = createLayout([
    { children: [child], i: 'g', snapStep: 3 },
    { i: 'a' },
  ]);
  const options = { autoPlace: true, to: ['g'] };
  const heights: (number | undefined)[] = [];
  const blocked = transferItem(items, 'a', {
    ...options,
    constrainPosition: (point, { items, rows }) => {
      expect(items).toMatchObject([child]);
      heights.push(rows);
      return rows && rows <= 2 ? point : null;
    },
  });
  expect(heights).toEqual([4]);
  expect(blocked).toBe(items);

  const square = [{ ...items[0], aspectRatio: 1 }, items[1]];
  const moved = transferItem(square, 'a', {
    ...options,
    constrainPosition: (_, { cols, rows }) =>
      rows === 4 ? { x: cols - 1, y: rows - 1 } : null,
  });
  expect(moved[0]).toMatchObject({
    children: [child, { i: 'a', x: 3, y: 3 }],
    h: 4,
    w: 4,
  });
});

test('fits proportional cards to the height a receiving group can actually reach', () => {
  const incoming = { aspectRatio: 1, i: 'a', w: 6 };
  const receiver = { children: [], h: 2, i: 'g', w: 4 };
  const options = { autoPlace: true, to: ['g'] };
  for (const limit of [
    { maxH: 2 },
    { static: true },
    { isResizable: false },
    { resizeHandles: [] },
    { maxH: 3, snapStep: 2 },
    { aspectRatio: 2, maxW: 4 },
  ]) {
    const items = createLayout([{ ...receiver, ...limit }, incoming]);
    const moved = transferItem(items, 'a', options);
    expect(moved[0]).toMatchObject({
      children: [{ h: 2, i: 'a', w: 2 }],
      h: 2,
      w: 4,
    });
    expect(transferItem(items, 'a', { ...options, autoPlace: false })).toBe(
      items,
    );
    const tooWide = [items[0], { ...items[1], minW: 3 }];
    expect(transferItem(tooWide, 'a', options)).toBe(tooWide);
  }

  for (const maxH of [3, 5]) {
    const items = createLayout([{ ...receiver, maxH }, incoming]);
    const side = Math.min(maxH, receiver.w);
    expect(transferItem(items, 'a', options)[0]).toMatchObject({
      children: [{ h: side, w: side }],
      h: side,
    });
  }
});

test('a square receiver against the right edge can expand to the west for a tall card', () => {
  const receiver = { ...group, aspectRatio: 1, children: [], w: 2, x: 2 };
  const incoming = { aspectRatio: 0.5, h: 4, i: 'tall' };
  const options = { autoPlace: true, cols: 4, to: ['left'] };
  const move = (handle: 'sw' | 'se') => {
    const items = createLayout(
      [{ ...receiver, resizeHandles: [handle] }, incoming],
      options,
    );
    return transferItem(items, 'tall', options)[0];
  };
  expect(move('sw')).toMatchObject({
    children: [{ h: 4, w: 2 }],
    h: 4,
    w: 4,
    x: 0,
  });
  expect(move('se')).toMatchObject({
    children: [{ h: 2, w: 1 }],
    h: 2,
    w: 2,
    x: 2,
  });
});

test('a fixed parent limits proportional fitting even when only the height would overflow', () => {
  const incoming = { aspectRatio: 1, i: 'a', w: 4 };
  const group = { children: [], h: 2, i: 'g', w: 4, x: 0, y: 2 };
  const items = createLayout([
    { children: [group], h: 4, i: 'outer', w: 4 },
    incoming,
  ]);
  const options = { autoPlace: true, to: ['outer', 'g'] };
  const plain = [items[0], { ...items[1], aspectRatio: undefined }];
  expect(transferItem(plain, 'a', options)).toBe(plain);
  const moved = transferItem(items, 'a', options);
  expect(moved[0].children?.[0]).toMatchObject({
    children: [{ h: 2, i: 'a', w: 2 }],
    h: 2,
  });
});

test('automatic fitting uses the largest proportional card that fits beside existing children', () => {
  const receiver = {
    children: [{ ...metric, h: 1, w: 4 }],
    h: 3,
    i: 'g',
    maxH: 3,
    w: 4,
  };
  const incoming = { aspectRatio: 1, i: 'square', w: 4 };
  const items = createLayout([receiver, incoming]);
  const options = { autoPlace: true, to: ['g'] };
  const moved = transferItem(items, 'square', options);
  expect(moved).toHaveLength(1);
  expect(moved[0]).toMatchObject({
    children: [receiver.children[0], { h: 2, i: 'square', w: 2, x: 0, y: 1 }],
    h: 3,
  });
  for (const limit of [{ minW: 3 }, { minH: 3 }, { isResizable: false }]) {
    const fixed = createLayout([receiver, { ...incoming, ...limit }]);
    expect(transferItem(fixed, 'square', options)).toBe(fixed);
  }
  expect(transferItem(items, 'square', { to: ['g'] })).toBe(items);
  expect(items[0].children).toEqual(receiver.children);
  expect(items[1]).toMatchObject({ h: 4, w: 4 });
});

test('a pointer drop recomputes its position after fitting around occupied rows', () => {
  const source = createLayout([{ aspectRatio: 1, i: 'square', w: 4 }]);
  const row = { ...metric, h: 1, w: 4 };
  const target = createLayout([
    { ...group, children: [row], h: 3, static: true },
  ]);
  const options = { autoPlace: true, to: ['left'] };
  const widths: number[] = [];
  const plan = planTransfer(source, target, 'square', options, {
    positionForSize: ({ w, h }) => {
      widths.push(w);
      return { x: 4 - w, y: 3 - h };
    },
  });
  expect(widths).toEqual([3, 2]);
  expect(plan?.result[0].children).toMatchObject([
    row,
    { h: 2, i: 'square', w: 2, x: 2, y: 1 },
  ]);
  expect(
    planTransfer(source, target, 'square', options, {
      positionForSize: ({ w }) => (w === 2 ? undefined : { x: 0, y: 0 }),
    }),
  ).toBeUndefined();
  expect(
    planTransfer(source, target, 'square', options, {
      sourceOptions: { cols: 0 },
    }),
  ).toBeUndefined();
});

test('the pointer sees only sizes that fit the receiving group and the parent edges', () => {
  const source = createLayout([{ aspectRatio: 1, i: 'square', w: 2 }]);
  for (const limit of [
    { isResizable: false },
    { aspectRatio: 2, x: 2 },
    { y: 1 },
  ]) {
    const target = createLayout([{ children: [], i: 'g', w: 2, ...limit }]);
    const plan = planTransfer(
      source,
      target,
      'square',
      {
        autoPlace: true,
        cols: 4,
        rows: 2,
        to: ['g'],
      },
      {
        positionForSize: ({ w, h }) => {
          expect([w, h]).toEqual([1, 1]);
          return { x: 1, y: 0 };
        },
      },
    );
    expect(plan?.result[0].children).toMatchObject([{ x: 1, y: 0 }]);
  }
  const narrow = createLayout([{ children: [], h: 2, i: 'g' }]);
  expect(
    planTransfer(
      source,
      narrow,
      'square',
      {
        autoPlace: true,
        constrainSize: () => ({ h: 2, w: 2 }),
        to: ['g'],
      },
      {
        positionForSize: () => {
          throw new Error('Rejected sizes have no drop position');
        },
      },
    ),
  ).toBeUndefined();
});

test('wrapping alone cannot shrink a square to use a spare column', () => {
  const receiver = {
    ...group,
    children: [{ ...metric, w: 1 }],
    static: true,
    w: 2,
  };
  const incoming = { aspectRatio: 1, i: 'square', isResizable: true, w: 2 };
  const items = createLayout([receiver, incoming]);
  const options = { compactor: wrapCompactor, to: ['left'] };
  expect(transferItem(items, 'square', options)).toBe(items);
  expect(
    transferItem(items, 'square', { ...options, autoPlace: true })[0].children,
  ).toMatchObject([receiver.children[0], { h: 1, w: 1, x: 1, y: 0 }]);
  const fixed = createLayout([receiver, { ...incoming, minW: 2 }]);
  expect(
    transferItem(fixed, 'square', {
      ...options,
      autoPlace: true,
      position: { x: 0, y: 0 },
    }),
  ).toBe(fixed);
});

test('a vetoed group resize retries only smaller squares and stops when wrapping still overflows', () => {
  const children = createLayout([
    { h: 2, i: 'tall' },
    { i: 'wide', w: 3 },
  ]);
  for (const maxH of [4, 6]) {
    const items = createLayout([
      { children, h: 3, i: 'g', maxH, w: 4 },
      { aspectRatio: 1, i: 'square', w: 4 },
    ]);
    const widths: number[] = [];
    const moved = transferItem(items, 'square', {
      autoPlace: true,
      compactor: wrapCompactor,
      constrainSize: (size, { item }) => {
        if (item.i === 'g') return null;
        expect(widths).not.toContain(size.w);
        widths.push(size.w);
        return size;
      },
      to: ['g'],
    });
    expect(moved).toBe(items);
    expect(widths).toEqual(maxH === 4 ? [3, 2] : [2]);
  }
});

test('a snapped resize cannot probe past maxH when only a one-cell fit is allowed', () => {
  const row = { ...metric, h: 1, w: 7 };
  const items = createLayout([
    { ...group, aspectRatio: 1, children: [row], maxH: 8, snapStep: 3, w: 8 },
    { aspectRatio: 1, i: 'square', w: 8 },
  ]);
  const moved = transferItem(items, 'square', {
    autoPlace: true,
    constrainSize: (size) => (size.w === 1 ? size : null),
    to: ['left'],
  });
  expect(moved[0].children).toMatchObject([
    row,
    { h: 1, i: 'square', w: 1, x: 7, y: 0 },
  ]);
});

test('a growing group can push a wide neighbor past a blocked row', () => {
  const grid = { cols: 3, rows: 7 };
  const items = createLayout(
    [
      { children: [], h: 1, i: 'g', w: 1, x: 1, y: 0 },
      { h: 1, i: 'wide', w: 2, x: 0, y: 1 },
      { h: 2, i: 'left', w: 1, x: 0, y: 4 },
      { aspectRatio: 1 / 7, h: 7, i: 'tall', w: 1, x: 2, y: 0 },
    ],
    grid,
  );
  // At height five the wide card would push the left card off the board.
  // At height six it clears the left card and fits in the last row.
  const moved = transferItem(items, 'tall', {
    ...grid,
    autoPlace: true,
    to: ['g'],
  });
  expect(moved).toMatchObject([
    { children: [{ h: 6, i: 'tall' }], h: 6, i: 'g' },
    { i: 'wide', y: 6 },
    { i: 'left', y: 4 },
  ]);
});

test('probes use the vacated rows for bounded neighbors without running group rules', () => {
  const heights: number[] = [];
  const items = createLayout([
    {
      children: [{ ...metric, h: 1 }],
      constraints: [
        {
          constrainSize: (size) => {
            heights.push(size.h);
            return size;
          },
        },
      ],
      i: 'g',
      w: 3,
      x: 0,
      y: 0,
    },
    { i: 'below', isBounded: true, x: 0, y: 1 },
    { aspectRatio: 1, i: 'square', w: 3, x: 3, y: 0 },
  ]);
  const moved = transferItem(items, 'square', { autoPlace: true, to: ['g'] });
  expect(moved).toMatchObject([
    { children: [{ i: metric.i }, { i: 'square', w: 1, y: 1 }], h: 2 },
    { y: 2 },
  ]);
  expect(heights).toEqual([4, 2]);
});

test('a smaller proportional fit can still use available growth and obey size constraints', () => {
  const receiver = {
    children: [{ ...metric, h: 1, w: 6 }],
    h: 1,
    i: 'g',
    maxH: 3,
    w: 6,
  };
  const items = createLayout([receiver, { aspectRatio: 2, i: 'wide', w: 6 }]);
  const options = { autoPlace: true, to: ['g'] };
  const widths: number[] = [];
  const moved = transferItem(items, 'wide', {
    ...options,
    constrainSize: (size, { item }) => {
      if (item.i === 'wide') widths.push(size.w);
      return size;
    },
  });
  expect(widths).toEqual([4]);
  expect(moved[0]).toMatchObject({
    children: [receiver.children[0], { h: 2, w: 4, x: 0, y: 1 }],
    h: 3,
  });
  expect(
    transferItem(items, 'wide', {
      ...options,
      constrainSize: (size, { item }) => (item.i === 'wide' ? null : size),
    }),
  ).toBe(items);
  expect(
    transferItem(items, 'wide', { ...options, constrainPosition: () => null }),
  ).toBe(items);
});

test('fits a square into the rows a group can gain before a locked neighbor', () => {
  const child = { ...metric, h: 1, w: 4 };
  const receiver = { ...group, children: [child], h: 1 };
  const pin = { h: 1, i: 'pin', static: true, w: 4, x: 0, y: 3 };
  const square = { aspectRatio: 1, i: 'square', w: 4, x: 4, y: 0 };
  const options = { autoPlace: true, cols: 8, to: ['left'] };
  for (const maxH of [undefined, 3, 4]) {
    const items = createLayout([{ ...receiver, maxH }, pin, square], options);
    const moved = transferItem(items, 'square', options);
    expect(moved).toMatchObject([
      { children: [child, { h: 2, i: 'square', w: 2, x: 0, y: 1 }], h: 3 },
      pin,
    ]);
    expect(items[0]).toMatchObject(receiver);
    expect(items[2]).toMatchObject({ ...square, h: 4 });
  }

  const items = createLayout([receiver, pin, square], options);
  for (const restriction of [
    { snapStep: { y: 3 } },
    { constrainSize: () => null },
    { constrainPosition: () => null },
  ]) {
    expect(transferItem(items, 'square', { ...options, ...restriction })).toBe(
      items,
    );
  }
  const limited = createLayout(
    [receiver, pin, { ...square, minW: 3 }],
    options,
  );
  expect(transferItem(limited, 'square', options)).toBe(limited);
  const overlap = transferItem(items, 'square', {
    ...options,
    allowOverlap: true,
  });
  expect(overlap[0]).toMatchObject({ children: [child, { h: 4, w: 4 }], h: 5 });
});

test('partial growth accounts for snapping and the widening group rectangle', () => {
  const child = { ...metric, h: 1, w: 2 };
  const receiver = {
    aspectRatio: 2,
    children: [child],
    i: 'g',
    snapStep: { y: 2 },
    w: 2,
    x: 0,
    y: 0,
  };
  const neighbor = { i: 'neighbor', x: 8, y: 1 };
  const tall = { aspectRatio: 0.5, h: 4, i: 'tall', x: 2, y: 0 };
  const items = createLayout([receiver, neighbor, tall]);
  const moved = transferItem(items, 'tall', {
    autoPlace: true,
    preventCollision: true,
    to: ['g'],
  });
  expect(moved).toMatchObject([
    { children: [child, { h: 2, w: 1, x: 0, y: 1 }], h: 3, w: 6 },
    neighbor,
  ]);
});

test('a blocked expansion can fit a tall card into a narrow gap without moving neighbors', () => {
  const receiver = {
    children: [{ ...metric, h: 6, w: 1 }],
    h: 6,
    i: 'g',
    w: 3,
    x: 0,
    y: 0,
  };
  const pin = { i: 'pin', static: true, x: 0, y: 6 };
  const items = createLayout([
    receiver,
    pin,
    { aspectRatio: 0.5, h: 6, i: 'tall' },
  ]);
  const moved = transferItem(items, 'tall', { autoPlace: true, to: ['g'] });
  expect(moved).toMatchObject([
    {
      children: [receiver.children[0], { h: 4, w: 2, x: 1, y: 0 }],
      h: 6,
    },
    pin,
  ]);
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
  expect(transferItem(items, 'missing', { from: ['left'] })).toBe(items);
  expect(transferItem(items, 'orders', { from: ['missing'] })).toBe(items);
  expect(transferItem(items, 'left', { autoPlace: true, to: ['left'] })).toBe(
    items,
  );
  expect(
    transferItem(items, 'orders', { from: ['left'], to: ['missing'] }),
  ).toBe(items);
  expect(
    transferItem(items, 'orders', {
      autoPlace: true,
      constrainPosition: () => {
        throw new Error('A duplicate must be rejected before placement');
      },
      from: ['left'],
      position: { x: 0, y: 0 },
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

test('same paths and malformed transfers leave both grids untouched', () => {
  const items = [group];
  for (const options of [
    { to: ['left'] },
    { to: null },
    { from: null },
    { autoPlace: 1 },
    { position: null },
    { position: { x: 0, y: -0.5 } },
    { position: { x: -0.5, y: 0 } },
  ] as unknown as TransferOptions[]) {
    expect(
      transferItem(items, metric.i, {
        autoPlace: true,
        from: ['left'],
        ...options,
      }),
    ).toBe(items);
  }
});

test('transfer propagates errors from application rules', () => {
  const error = new Error('Position rule failed');
  expect(() =>
    transferItem([group], metric.i, {
      constrainPosition: () => {
        throw error;
      },
      from: ['left'],
    }),
  ).toThrow(error);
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

test('a nested transfer grows only the destination branch with the matching group ID', () => {
  const receiver = { ...group, children: [{ ...metric, i: 'existing' }] };
  const neighbor = { h: 1, i: 'below', w: 1, x: 0, y: 2 };
  const items = createLayout([
    { children: [group], h: 2, i: 'source', w: 4 },
    { children: [receiver, neighbor], h: 5, i: 'target', w: 4 },
    { children: [group], h: 2, i: 'other', w: 4 },
  ]);
  const moved = transferItem(items, metric.i, {
    autoPlace: true,
    from: ['source', group.i],
    to: ['target', group.i],
  });
  expect(moved[0].children).toMatchObject([{ children: [] }]);
  expect(moved[1].children).toMatchObject([
    { children: [{ i: 'existing' }, { i: metric.i, y: 2 }], h: 4 },
    { i: 'below', y: 4 },
  ]);
  expect(moved[2]).toBe(items[2]);
  expect(items[0].children?.[0].children).toEqual([metric]);
  expect(items[1].children).toEqual([receiver, neighbor]);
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
