import { describe, expect, test } from '@rstest/core';
import {
  type Compactor,
  createLayout,
  fastHorizontalCompactor,
  type GridOptions,
  type LayoutItem,
  transferItem,
  updateLayout,
} from '../src/components/BoardGrid/core';
import { planTransfer } from '../src/components/BoardGrid/transfer';

function positions<T extends object>(items: LayoutItem<T>[]) {
  return items.map(({ x, y }) => [x, y]);
}

describe('packing', () => {
  test('a snap step must be data even if a callback carries axis defaults', () => {
    const snapStep = Object.assign(() => 2, { x: 2 });
    const items = createLayout([{ i: 'a' }]);
    expect(() => createLayout(items, { snapStep })).toThrow(RangeError);
    expect(updateLayout(items, 'a', 2, 0, { snapStep })).toBe(items);
  });

  test('a custom compactor receives first-fit positions for automatic cards', () => {
    const cards = [{ h: 2, i: 'a' }, { i: 'b' }, { i: 'c' }];
    const keep: Compactor = (items) => items;
    expect(createLayout(cards, { cols: 2, compactor: keep })).toEqual(
      createLayout(cards, { cols: 2 }),
    );
  });

  test('automatic transfer constraints see the horizontally packed children after growth', () => {
    const children = createLayout([{ i: 'child', x: 2, y: 0 }]);
    const items = createLayout([
      { children, i: 'group', w: 3 },
      { i: 'new', w: 3 },
    ]);
    const moved = transferItem(items, 'new', {
      autoPlace: true,
      compactor: fastHorizontalCompactor,
      constrainPosition: (point, context) =>
        context.items[0].x === 0 ? point : null,
      to: ['group'],
    });
    expect(moved).toMatchObject([
      {
        children: [
          { i: 'child', x: 0 },
          { i: 'new', y: 1 },
        ],
        h: 2,
      },
    ]);
  });

  test('horizontal packing closes every row up to a locked edge and preserves order', () => {
    const input = [
      { h: 2, i: 'wide', w: 2, x: 9, y: 1 },
      { i: 'lock', static: true, x: 2, y: 1 },
      { i: 'first', w: 2, x: 3, y: 2 },
      { i: 'fixed', isDraggable: false, x: 6, y: 2 },
      { i: 'last', x: 8, y: 1 },
      { i: 'separate', x: 9, y: 3 },
    ];
    const options = {
      compactType: 'horizontal',
      verticalCompact: true,
    } as const;
    const packed = createLayout(input, options);
    expect(positions(packed)).toEqual([
      [7, 1],
      [2, 1],
      [0, 2],
      [6, 2],
      [3, 1],
      [0, 3],
    ]);
    expect(createLayout(packed, options)).toEqual(packed);
    expect(packed.map((item) => item.i)).toEqual(input.map((item) => item.i));
    expect(input[0].x).toBe(9);
  });

  test('explicit null disables legacy packing and vertical matches it', () => {
    const cards = [{ i: 'a', x: 3, y: 2 }];
    const legacy = { verticalCompact: true };
    expect(createLayout(cards, { compactType: 'vertical' })).toEqual(
      createLayout(cards, legacy),
    );
    const options = { ...legacy, compactType: null };
    const free = createLayout(cards, options);
    expect(free[0].y).toBe(2);
    expect(updateLayout(free, 'a', 1, 2, options)[0].y).toBe(4);
  });

  test('repacks after moving or resizing and returns the input for a settled no-op', () => {
    const options = { compactType: 'horizontal' } as const;
    const items = createLayout([{ i: 'a', w: 2 }, { i: 'b' }], options);
    expect(updateLayout(items, 'b', 3, 0, options)).toBe(items);
    expect(positions(updateLayout(items, 'a', 1, 1, options))).toEqual([
      [0, 1],
      [0, 0],
    ]);
    expect(updateLayout(items, 'a', -1, 0, options, 'e')[1].x).toBe(1);
  });

  test('propagates into nested grids and packs both sides of a transfer', () => {
    const options = { compactType: 'horizontal' } as const;
    const child = { h: 1, i: 'child', w: 1, x: 1, y: 0 };
    const items = createLayout(
      [
        { children: [child, { ...child, i: 'next', x: 3 }], i: 'left', w: 4 },
        { children: [], i: 'right', w: 4 },
      ],
      options,
    );
    expect(items[0].children?.map(({ x }) => x)).toEqual([0, 1]);
    const moved = transferItem(items, 'child', {
      ...options,
      from: ['left'],
      position: { x: 3, y: 0 },
      to: ['right'],
    });
    expect(moved[0].children).toMatchObject([{ i: 'next', x: 0 }]);
    expect(moved[1].children).toMatchObject([{ i: 'child', x: 0 }]);
    expect(items[0].children?.length).toBe(2);
  });

  test('custom packing receives local dimensions and may return positions in another order', () => {
    const calls: number[][] = [];
    const compactor: Compactor = (cards, { cols, rows }) => {
      calls.push([cols, rows ?? -1]);
      return cards.map(({ i, w, y }) => ({ i, x: cols - w, y })).reverse();
    };
    const payload = { children: 'kept' };
    const options = { cols: 8, compactor, compactType: 'vertical' } as const;
    const items = createLayout(
      [
        {
          children: [{ h: 1, i: 'nested', w: 1, x: 0, y: 2 }],
          h: 3,
          i: 'g',
          w: 4,
          x: 0,
          y: 2,
        },
        { i: 'a', payload, x: 1, y: 0 },
      ],
      options,
    );
    expect(positions(items)).toEqual([
      [4, 2],
      [7, 0],
    ]);
    expect(items[0].children?.[0].x).toBe(3);
    expect(items[1].payload).toBe(payload);
    expect(calls).toEqual([
      [4, 3],
      [8, -1],
    ]);
    expect(updateLayout(items, 'a', -1, 0, options)).toBe(items);
    expect(updateLayout(items, 'a', 0, 1, options)[1].y).toBe(1);
  });

  test('invalid custom packing is rejected without partially modifying input', () => {
    const items = createLayout([{ i: 'a' }, { i: 'b', static: true }]);
    const bad: Compactor[] = [
      () => [],
      (cards) => new Array(cards.length),
      ([a]) => [a, a],
      ([a, b]) => [a, b, { ...b, i: 'extra' }],
      ([a, b]) => [a, { ...b, i: 'unknown' }],
      ([a, b]) => [{ ...a, x: 0.5 }, b],
      ([a, b]) => [{ ...a, y: 0.5 }, b],
      // A non-number from a JS callback must be rejected before arithmetic.
      ([a, b]) => [{ ...a, x: 0n as unknown as number }, b],
      ([a, b]) => [{ ...a, x: -1 }, b],
      ([a, b]) => [{ ...a, y: -1 }, b],
      ([a, b]) => [{ ...a, y: 2 }, b],
      ([a, b]) => [{ ...a, x: 3 }, b],
      ([a, b]) => [a, { ...b, x: 2 }],
      ([a, b]) => [a, { ...b, y: 1 }],
      ([a, b]) => [{ ...a, x: b.x, y: b.y }, b],
    ];
    for (const compactor of bad) {
      const options = { cols: 3, compactor, rows: 2 };
      expect(() => createLayout(items, options)).toThrow(RangeError);
      expect(updateLayout(items, 'a', 0, 1, options)).toBe(items);
    }
    expect(positions(items)).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  test('each board uses its own packer on transfer and either can reject', () => {
    const left = createLayout([{ i: 'a' }, { i: 'b' }]);
    const right = createLayout([{ i: 'c', x: 1, y: 2 }]);
    const options = {
      cols: 2,
      compactType: 'vertical',
      position: { x: 0, y: 3 },
    } as const;
    const sourceOptions = { cols: 3, compactType: 'horizontal' } as const;
    const moved = planTransfer(left, right, 'a', options, { sourceOptions });
    expect(moved?.remaining).toMatchObject([{ i: 'b', x: 0 }]);
    expect(moved?.result).toMatchObject([
      { i: 'c', y: 0 },
      { i: 'a', y: 0 },
    ]);
    expect(
      planTransfer(left, right, 'a', options, {
        sourceOptions: { ...sourceOptions, compactor: () => [] },
      }),
    ).toBeUndefined();
    expect(
      planTransfer(
        left,
        right,
        'a',
        { ...options, compactor: () => [] },
        { sourceOptions },
      ),
    ).toBeUndefined();
  });

  test('bounded cards use the original source and destination heights throughout a transfer', () => {
    const child = { h: 1, i: 'child', w: 1, x: 0, y: 0 };
    const group = { children: [child], i: 'g' };
    const bounded = { i: 'b', isBounded: true };
    const items = createLayout([group, bounded], { cols: 2 });
    const alignBottom: Compactor = (cards) => {
      const y = cards.reduce((max, item) => Math.max(max, item.y), 0);
      return cards.map((card) => (card.i === 'b' ? { ...card, y } : card));
    };
    const out = {
      cols: 2,
      compactor: alignBottom,
      from: ['g'],
      position: { x: 0, y: 2 },
    };
    expect(transferItem(items, 'child', out)).toBe(items);
    expect(transferItem(items, 'child', { ...out, rows: 3 })[1].y).toBe(2);

    const full = createLayout([group, bounded, { i: 'incoming' }], { cols: 2 });
    const intoVacancy: Compactor = (cards) =>
      cards.map((card) =>
        card.i === 'b' && cards.length === 2 ? { ...card, y: 1 } : card,
      );
    const moved = transferItem(full, 'incoming', {
      autoPlace: true,
      cols: 2,
      compactor: intoVacancy,
      to: ['g'],
    });
    expect(moved).toMatchObject([
      { h: 2, i: 'g' },
      { i: 'b', y: 1 },
    ]);
    expect(full[1].y).toBe(0);
  });
});

describe('collisions', () => {
  test('allowOverlap disables packing without replacing unchanged child layouts', () => {
    const children = createLayout([{ i: 'child', x: 1, y: 0 }]);
    const [group] = createLayout([{ children, i: 'group', w: 2 }], {
      allowOverlap: true,
      compactType: 'horizontal',
    });
    expect(group.children).toBe(children);
  });

  test('a resize can push both branches of a row down to the last available cell', () => {
    const items = createLayout([
      { i: 'corner', isBounded: true, x: 0, y: 3 },
      { h: 2, i: 'right', w: 2, x: 4, y: 2 },
      { i: 'left', w: 2, x: 0, y: 2 },
      { i: 'center', w: 2, x: 2, y: 3 },
      { i: 'a', w: 2, x: 1, y: 1 },
      { i: 'b', w: 2, x: 3, y: 1 },
      { i: 'head', w: 2, x: 2, y: 0 },
    ]);
    // Without a fixed fifth row the bounded corner vetoes the entire cascade.
    expect(updateLayout(items, 'head', 0, 1, {}, 's')).toBe(items);
    const next = updateLayout(items, 'head', 0, 1, { rows: 5 }, 's');
    expect(next.map(({ y }) => y)).toEqual([4, 3, 3, 3, 2, 2, 0]);
    expect(next[3]).toBe(items[3]);
    expect(next[6].h).toBe(2);
  });

  test('preventCollision vetoes swaps and resizes and leaves crossed neighbors alone', () => {
    const items = createLayout([{ i: 'a' }, { i: 'b' }, { i: 'c' }], {
      cols: 2,
    });
    const options = { cols: 2, preventCollision: true };
    expect(updateLayout(items, 'a', 1, 0, options)).toBe(items);
    expect(updateLayout(items, 'a', 0, 1, options)).toBe(items);
    expect(updateLayout(items, 'a', 1, 0, options, 'e')).toBe(items);
    expect(positions(updateLayout(items, 'a', 0, 2, options))).toEqual([
      [0, 2],
      [1, 0],
      [0, 1],
    ]);
  });

  test('allowOverlap wins over packing, locks of neighbors, and preventCollision', () => {
    const input = [
      { i: 'a', x: 0, y: 2 },
      { i: 'b', static: true, x: 0, y: 2 },
      { i: 'c', x: 1, y: 2 },
      { i: 'auto' },
    ];
    const options = {
      allowOverlap: true,
      compactor: () => [],
      preventCollision: true,
      verticalCompact: true,
    };
    const items = createLayout(input, options);
    expect(positions(items)).toEqual([
      [0, 2],
      [0, 2],
      [1, 2],
      [0, 0],
    ]);
    const moved = updateLayout(items, 'c', -1, 0, options);
    expect(moved[2].x).toBe(0);
    expect(moved[1]).toBe(items[1]);
    expect(updateLayout(items, 'b', 1, 0, options)).toBe(items);
    expect(updateLayout(items, 'c', -1, 0, options, 'w')[2].w).toBe(2);
  });

  test('overlap applies to groups and incoming items while invalid coordinates still fail', () => {
    const child = { h: 1, i: 'child', w: 1, x: 0, y: 0 };
    const items = createLayout(
      [{ children: [child, { ...child, i: 'second' }], i: 'g' }, { i: 'a' }],
      { allowOverlap: true },
    );
    const options = { allowOverlap: true, position: { x: 0, y: 0 }, to: ['g'] };
    expect(transferItem(items, 'a', options)[0].children?.length).toBe(3);
    expect(
      transferItem(items, 'a', { ...options, position: { x: 1, y: 0 } }),
    ).toBe(items);
    expect(transferItem(items, 'a', { ...options, allowOverlap: false })).toBe(
      items,
    );
    expect(() => createLayout(items)).toThrow(/Overlapping/);
  });

  test('external insertion can push a chain but respects locks, limits, auto placement and overlap', () => {
    const source = createLayout([
      { i: 'new', isBounded: true, isDraggable: false, static: true },
    ]);
    const target = createLayout([{ i: 'first' }, { i: 'second' }], { cols: 1 });
    const insert = (
      policy: GridOptions & { autoPlace?: boolean },
      items = target,
    ) =>
      planTransfer(
        source,
        items,
        'new',
        { cols: 1, position: { x: 0, y: 0 }, ...policy },
        { external: true },
      )?.result;
    expect(insert({ rows: 3 })?.map(({ y }) => y)).toEqual([1, 2, 0]);
    expect(insert({ rows: 2 })).toBeUndefined();
    expect(insert({ preventCollision: true })).toBeUndefined();
    expect(
      insert({ rows: 3 }, [{ ...target[0], static: true }]),
    ).toBeUndefined();
    expect(insert({ allowOverlap: true })?.map(({ y }) => y)).toEqual([
      0, 1, 0,
    ]);
    expect(insert({ autoPlace: true })?.map(({ y }) => y)).toEqual([0, 1, 2]);
    expect(
      insert({ autoPlace: true, compactor: (cards) => cards })?.map(
        ({ y }) => y,
      ),
    ).toEqual([0, 1, 2]);
    const group = createLayout([{ children: target, h: 2, i: 'g' }]);
    const intoGroup = planTransfer(
      source,
      group,
      'new',
      { autoPlace: true, compactor: (cards) => cards, to: ['g'] },
      { external: true },
    );
    expect(intoGroup?.result[0].children?.[2]).toMatchObject({
      i: 'new',
      isBounded: true,
      y: 2,
    });
    expect(
      insert({ autoPlace: true, cols: 2 })?.map(({ x, y }) => [x, y]),
    ).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ]);
    expect(
      insert({ allowOverlap: true, autoPlace: true })?.map(({ y }) => y),
    ).toEqual([0, 1, 0]);
    expect(
      insert({ autoPlace: true, preventCollision: true })?.map(({ y }) => y),
    ).toEqual([0, 1, 2]);
    expect(target.map(({ y }) => y)).toEqual([0, 1]);
  });
});

test('custom packing of a resized group sees the new child bounds and cannot extend a bounded drag', () => {
  const items = createLayout([
    {
      children: [{ h: 1, i: 'child', w: 1, x: 1, y: 0 }],
      i: 'g',
      isBounded: true,
      w: 2,
    },
  ]);
  const compactor: Compactor = (cards, { cols }) =>
    cards.map((card) =>
      card.i === 'child' ? { ...card, x: cols - card.w } : card,
    );
  const result = updateLayout(items, 'g', 2, 0, { compactor }, 'e');
  expect(result[0].w).toBe(4);
  expect(result[0].children?.[0].x).toBe(3);
  expect(items[0].children?.[0].x).toBe(1);
  const tooLow: Compactor = (cards) => cards.map((card) => ({ ...card, y: 2 }));
  expect(updateLayout(items, 'g', 1, 0, { compactor: tooLow })).toBe(items);
  expect(
    updateLayout(items, 'g', 1, 0, { compactor: tooLow, rows: 3 })[0].y,
  ).toBe(2);
});

test('receiving groups honor ratio and collision prevention during automatic growth', () => {
  const items = createLayout([
    {
      aspectRatio: 2,
      children: [{ h: 1, i: 'child', w: 2, x: 0, y: 0 }],
      i: 'g',
      w: 2,
    },
    { i: 'incoming', x: 4, y: 0 },
    { i: 'below', x: 0, y: 1 },
  ]);
  const options = { autoPlace: true, to: ['g'] };
  expect(
    transferItem(items, 'incoming', { ...options, preventCollision: true }),
  ).toBe(items);
  const grown = transferItem(items, 'incoming', options);
  expect(grown[0]).toMatchObject({ h: 2, w: 4 });
  expect(grown[1].y).toBe(2);
  expect(grown[0].children?.[1].y).toBe(1);
});
