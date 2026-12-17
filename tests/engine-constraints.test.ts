import { describe, expect, test } from '@rstest/core';
import {
  createLayout,
  type GridOptions,
  type PositionConstraint,
  type ResizeHandle,
  type SizeConstraint,
  transferItem,
  updateLayout,
} from '../src/components/BoardGrid/core';
import {
  calculateLayout,
  normalizeItem,
} from '../src/components/BoardGrid/layout';

describe('motion constraints', () => {
  test('snaps deltas from the starting cell in both directions and respects bounds', () => {
    const items = createLayout([{ i: 'a', x: 4, y: 5 }]);
    const options = { cols: 10, rows: 10, snapStep: { x: 3, y: 2 } };
    expect(updateLayout(items, 'a', 1, 0, options)).toBe(items);
    expect(updateLayout(items, 'a', 2, 1, options)[0]).toMatchObject({
      x: 7,
      y: 7,
    });
    expect(updateLayout(items, 'a', -2, -1, options)[0]).toMatchObject({
      x: 1,
      y: 3,
    });
    expect(updateLayout(items, 'a', 100, -100, options)[0]).toMatchObject({
      x: 7,
      y: 1,
    });
  });

  test('accumulates keyboard deltas even before reaching a step, including during resize', () => {
    const items = createLayout([{ i: 'a' }]);
    const grid = { snapStep: 3 };
    for (const handle of [undefined, 'e'] as const) {
      const first = calculateLayout(items, 0, 1, 0, grid, handle);
      expect(first.items).toBe(items);
      const second = calculateLayout(items, 0, first.dx + 1, 0, grid, handle);
      expect(second.items[0]).toMatchObject(handle ? { w: 4 } : { x: 3 });
      const back = calculateLayout(items, 0, second.dx - 1, 0, grid, handle);
      expect(back.items).toBe(items);
    }
  });

  test('item axis and step override the grid without restricting resize handles', () => {
    const grid = { dragAxis: 'y', snapStep: 2 } as const;
    const items = createLayout([
      { dragAxis: 'x', i: 'a', snapStep: { x: 3 } },
      { i: 'b', x: 6, y: 0 },
    ]);
    expect(updateLayout(items, 'a', 2, 4, grid)[0]).toMatchObject({
      x: 3,
      y: 0,
    });
    expect(updateLayout(items, 'b', 2, 3, grid)[1]).toMatchObject({
      x: 6,
      y: 4,
    });
    expect(updateLayout(items, 'a', 2, 1, grid, 'se')[0]).toMatchObject({
      h: 2,
      w: 4,
    });
    expect(updateLayout(items, 'a', 0, 2, grid)).toBe(items);
  });

  test('position callback sees scalar snapshots after snapping and cannot alter originals', () => {
    const items = createLayout([{ i: 'a', payload: { data: 1 }, x: 1, y: 1 }]);
    const constrainPosition: PositionConstraint = ({ x, y }, context) => {
      expect({ x, y }).toEqual({ x: 3, y: 3 });
      expect(context.item).toMatchObject({ i: 'a', x: 1, y: 1 });
      expect(context.cols).toBe(8);
      expect(context.rows).toBe(6);
      expect(context.item).not.toHaveProperty('payload');
      Object.assign(context.items[0], { x: 100 });
      return { x: 4, y };
    };
    const options = { cols: 8, constrainPosition, rows: 6, snapStep: 2 };
    expect(updateLayout(items, 'a', 1, 1, options)[0]).toMatchObject({
      x: 4,
      y: 3,
    });
    expect(items[0].x).toBe(1);
  });

  test('rejects null, fractional, out-of-bounds, axis-breaking and colliding positions', () => {
    const items = createLayout([{ dragAxis: 'x', i: 'a' }, { i: 'b' }]);
    for (const point of [
      null,
      { x: 1.5, y: 0 },
      { x: NaN, y: 0 },
      { x: 2, y: 1 },
      { x: 3, y: 0 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
    ]) {
      const options = {
        cols: 3,
        constrainPosition: () => point,
        preventCollision: true,
      };
      expect(updateLayout(items, 'a', 2, 0, options)).toBe(items);
    }
  });

  test('a vertical drag can reach the last row but its callback cannot change columns', () => {
    const items = createLayout([{ dragAxis: 'y', h: 2, i: 'a', x: 1, y: 1 }]);
    const move = (x: number, y: number) =>
      updateLayout(items, 'a', 0, 1, {
        cols: 2,
        constrainPosition: () => ({ x, y }),
        rows: 4,
      });
    expect(move(1, 2)[0]).toMatchObject({ x: 1, y: 2 });
    expect(move(0, 2)).toBe(items);
    for (const y of [-1, 0.5, 3]) expect(move(1, y)).toBe(items);
  });

  test('applies the size callback to snapped dimensions before anchoring west and north', () => {
    const items = createLayout([{ h: 2, i: 'a', w: 2, x: 4, y: 4 }]);
    const constrainSize: SizeConstraint = (size, { handle, item }) => {
      expect(size).toEqual({ h: 4, w: 4 });
      expect(handle).toBe('nw');
      expect(item.i).toBe('a');
      return { h: 3, w: 5 };
    };
    const next = updateLayout(
      items,
      'a',
      -1,
      -1,
      { constrainSize, snapStep: 2 },
      'nw',
    );
    expect(next[0]).toMatchObject({ h: 3, w: 5, x: 1, y: 3 });
    expect(items[0].x).toBe(4);
  });

  test('callback results cannot bypass children, min/max values, bounds or locks', () => {
    const items = createLayout([
      {
        children: [{ h: 1, i: 'child', w: 1, x: 1, y: 1 }],
        h: 2,
        i: 'g',
        maxH: 3,
        w: 2,
        x: 2,
        y: 1,
      },
    ]);
    for (const size of [
      null,
      { h: 2, w: 1 },
      { h: 1, w: 2 },
      { h: 4, w: 2 },
      { h: 2, w: 5 },
      { h: 2.5, w: 2 },
      { h: 2, w: 2.5 },
    ]) {
      expect(
        updateLayout(items, 'g', -1, 0, { constrainSize: () => size }, 'nw'),
      ).toBe(items);
    }
  });

  test('applies drop constraints on the receiving grid and rejects invalid transfers atomically', () => {
    const items = createLayout([
      { dragAxis: 'x', i: 'a', x: 1, y: 1 },
      { children: [], h: 4, i: 'g', w: 5 },
    ]);
    const options = {
      autoPlace: true,
      position: { x: 1, y: 1 },
      snapStep: 2,
      to: ['g'],
    };
    const moved = transferItem(items, 'a', {
      ...options,
      constrainPosition: ({ x, y }, context) => {
        expect(context).toMatchObject({ cols: 5, items: [], rows: 4 });
        expect({ x, y }).toEqual({ x: 2, y: 2 });
        return { x: x + 1, y };
      },
    });
    expect(moved[0].children?.[0]).toMatchObject({ x: 3, y: 2 });
    for (const result of [null, { x: 0.5, y: 0 }, { x: -1, y: 0 }]) {
      expect(
        transferItem(items, 'a', {
          ...options,
          constrainPosition: () => result,
        }),
      ).toBe(items);
    }
    expect(
      transferItem(items, 'a', { ...options, position: { x: 0.5, y: 0 } }),
    ).toBe(items);
    expect(
      transferItem(items, 'a', {
        position: { x: 5, y: 0 },
        snapStep: 1,
        to: ['g'],
      }),
    ).toBe(items);
    expect(
      transferItem(items, 'a', { constrainPosition: () => null, to: ['g'] }),
    ).toBe(items);
  });

  test('automatic placement keeps a free slot between snap points when applying rules', () => {
    const items = createLayout([
      { i: 'a', snapStep: 2 },
      { children: [{ h: 1, i: 'pin', w: 1, x: 0, y: 0 }], i: 'g', w: 3 },
    ]);
    const moved = transferItem(items, 'a', {
      constrainPosition: (point) => point,
      to: ['g'],
    });
    expect(moved[0].children?.[1]).toMatchObject({ x: 1, y: 0 });
  });

  test('rejects malformed policies and nested card constraints consistently', () => {
    const items = createLayout([{ i: 'a' }, { children: [], i: 'g' }]);
    for (const policy of [
      { cols: 2.5 },
      { rows: 2.5 },
      { compactType: 'diagonal' },
      { verticalCompact: 1 },
      { preventCollision: 1 },
      { allowOverlap: 'yes' },
      { compactor: 'custom' },
      { snapStep: null },
      { cellSize: null },
      { snapStep: 0 },
      { snapStep: { x: 1.5 } },
      { snapStep: {} },
      { snapStep: { y: Infinity } },
      { dragAxis: 'z' },
      { constrainPosition: false },
      { constrainSize: null },
    ] as unknown as GridOptions[]) {
      expect(() => createLayout(items, policy)).toThrow(RangeError);
      expect(updateLayout(items, 'a', 1, 0, policy)).toBe(items);
      expect(transferItem(items, 'a', { ...policy, to: ['g'] })).toBe(items);
    }
    for (const invalid of [
      { minH: 1.5 },
      { maxW: 1.5 },
      { snapStep: -1 },
      { snapStep: { x: 2, y: 0 } },
      { aspectRatio: 0 },
      { aspectRatio: NaN },
      { aspectRatio: Infinity },
    ]) {
      expect(() =>
        createLayout([{ children: [{ ...items[0], ...invalid }], i: 'g' }]),
      ).toThrow(RangeError);
      const malformed = [{ ...items[0], ...invalid }];
      expect(updateLayout(malformed, 'a', 1, 0, {})).toBe(malformed);
    }
  });
});

describe('aspectRatio in grid units', () => {
  test('fills missing sides, rounds fractional ratios and preserves explicit dimensions until resize', () => {
    const items = createLayout([
      { aspectRatio: 16 / 9, i: 'wide', w: 8 },
      { aspectRatio: 0.5, h: 4, i: 'tall' },
      { aspectRatio: 2, h: 3, i: 'explicit', w: 3 },
    ]);
    expect(items.map(({ w, h }) => [w, h])).toEqual([
      [8, 5],
      [2, 4],
      [3, 3],
    ]);
    expect(updateLayout(items, 'explicit', 1, 0, {}, 'e')[2]).toMatchObject({
      h: 2,
      w: 4,
    });
    expect(() =>
      createLayout([{ aspectRatio: 2, i: 'a', maxH: 2, w: 6 }]),
    ).toThrow(RangeError);
  });

  const handles: [ResizeHandle, number, number, number, number][] = [
    ['w', -2, 0, 1, 3],
    ['e', 2, 0, 3, 3],
    ['n', 0, -1, 3, 2],
    ['s', 0, 1, 3, 3],
    ['nw', -2, -1, 1, 2],
    ['ne', 2, -1, 3, 2],
    ['sw', -2, 1, 1, 3],
    ['se', 2, 1, 3, 3],
  ];
  for (const [handle, dx, dy, x, y] of handles) {
    test(`anchors the opposite edges for ${handle}`, () => {
      const items = createLayout([
        { aspectRatio: 2, h: 2, i: 'a', w: 4, x: 3, y: 3 },
      ]);
      const next = updateLayout(items, 'a', dx, dy, {}, handle);
      expect(next[0]).toMatchObject({ h: 3, w: 6, x, y });
    });
  }

  test('respects the dominant side and clamps growth to both axes', () => {
    const items = createLayout([
      { aspectRatio: 2, h: 2, i: 'a', maxH: 4, w: 4 },
    ]);
    expect(updateLayout(items, 'a', 1, 2, {}, 'se')[0]).toMatchObject({
      h: 4,
      w: 8,
    });
    // Equal proportional deltas in opposite directions use the horizontal edge.
    expect(updateLayout(items, 'a', 2, -1, {}, 'se')[0]).toMatchObject({
      h: 3,
      w: 6,
    });
    expect(updateLayout(items, 'a', 8, 0, {}, 'e')[0]).toMatchObject({
      h: 4,
      w: 8,
    });
    expect(updateLayout(items, 'a', 0, 5, { cols: 6 }, 's')[0]).toMatchObject({
      h: 3,
      w: 6,
    });
    expect(
      updateLayout(
        items,
        'a',
        2,
        0,
        { constrainSize: () => ({ h: 5, w: 6 }) },
        'e',
      ),
    ).toBe(items);
  });

  test('rounding back from a ratio limit never reverses the dragged edge', () => {
    const explicit = createLayout([
      { aspectRatio: 2, h: 2, i: 'a', maxH: 2, w: 6 },
    ]);
    expect(updateLayout(explicit, 'a', 1, 0, {}, 'e')).toBe(explicit);
    const wide = createLayout([{ aspectRatio: 16 / 9, i: 'a', maxH: 3, w: 6 }]);
    const narrow = createLayout([
      { aspectRatio: 16 / 9, i: 'a', minH: 2, w: 3 },
    ]);
    const tall = createLayout([
      { aspectRatio: 9 / 16, h: 6, i: 'a', maxW: 3, y: 1 },
    ]);
    const short = createLayout([
      { aspectRatio: 9 / 16, h: 3, i: 'a', minW: 2 },
    ]);
    expect(updateLayout(wide, 'a', 1, 0, {}, 'e')).toBe(wide);
    expect(updateLayout(narrow, 'a', 1, 0, {}, 'w')).toBe(narrow);
    expect(updateLayout(tall, 'a', 0, -1, {}, 'n')).toBe(tall);
    expect(updateLayout(short, 'a', 0, -1, {}, 's')).toBe(short);
    expect(updateLayout(wide, 'a', -1, 0, {}, 'e')[0]).toMatchObject({
      h: 3,
      w: 5,
    });
    expect(
      createLayout([{ aspectRatio: 0.25, i: 'a' }], { rows: 1 })[0],
    ).toMatchObject({ h: 1, w: 1 });
  });

  test('a resize stays at the last reachable integer when dragging beyond a ratio limit', () => {
    const growWidth = createLayout([
      { aspectRatio: 16 / 9, i: 'a', maxH: 3, w: 5 },
    ]);
    const shrinkWidth = createLayout([
      { aspectRatio: 16 / 9, i: 'a', minH: 2, w: 4 },
    ]);
    const growHeight = createLayout([
      { aspectRatio: 9 / 16, h: 5, i: 'a', maxW: 3 },
    ]);
    const shrinkHeight = createLayout([
      { aspectRatio: 9 / 16, h: 4, i: 'a', minW: 2 },
    ]);
    for (const delta of [1, 2, 3, 20]) {
      expect(updateLayout(growWidth, 'a', delta, 0, {}, 'e')[0]).toMatchObject({
        h: 3,
        w: 6,
      });
      expect(
        updateLayout(shrinkWidth, 'a', -delta, 0, {}, 'e')[0],
      ).toMatchObject({ h: 2, w: 3 });
      expect(updateLayout(growHeight, 'a', 0, delta, {}, 's')[0]).toMatchObject(
        { h: 6, w: 3 },
      );
      expect(
        updateLayout(shrinkHeight, 'a', 0, -delta, {}, 's')[0],
      ).toMatchObject({ h: 3, w: 2 });
    }
  });

  test('stays on the last reachable resize step at a limit on the dependent side', () => {
    const wide = createLayout([
      { aspectRatio: 2, i: 'wide', maxH: 3, snapStep: { x: 3 }, w: 2 },
    ]);
    expect(updateLayout(wide, 'wide', 6, 0, {}, 'e')[0]).toMatchObject({
      h: 3,
      w: 5,
    });
    const tall = createLayout([{ aspectRatio: 0.5, h: 8, i: 'tall', minW: 2 }]);
    expect(
      updateLayout(tall, 'tall', 0, 6, { snapStep: 3 }, 'n')[0],
    ).toMatchObject({ h: 5, w: 3, y: 3 });
  });

  test('rejects an inverse ratio calculation beyond safe integer precision', () => {
    const h = 2 ** 52;
    const items = createLayout([{ aspectRatio: 2, h, i: 'a', minH: h, w: 1 }]);
    const options = { cols: Number.MAX_SAFE_INTEGER };
    expect(updateLayout(items, 'a', 1, 0, options, 'e')).toBe(items);
  });

  test('keeps an exact ratio limit without rounding the dependent side a second time', () => {
    const items = createLayout([
      { aspectRatio: 0.5, h: 3, i: 'a', maxH: 4, minH: 3, snapStep: 1, w: 3 },
    ]);
    expect(updateLayout(items, 'a', -2, 0, {}, 'e')[0]).toMatchObject({
      h: 3,
      w: 2,
    });
  });

  test('rejects a resize before calling size rules when no full step fits the ratio', () => {
    const options: GridOptions = {
      constrainSize: () => {
        throw new Error('No valid step was reached');
      },
      snapStep: 2,
    };
    for (const [w, maxH, dx] of [
      [1, 2, 1],
      [4, 1, -3],
    ]) {
      const items = createLayout([{ aspectRatio: 1, h: 1, i: 'a', maxH, w }]);
      expect(updateLayout(items, 'a', dx, 0, options, 'e')).toBe(items);
    }
  });

  test('a proportional transfer uses the longer axis without exceeding the original height', () => {
    for (const [w, h] of [
      [3, 4],
      [4, 3],
    ]) {
      const pin = h === 4 ? { h: 1, w: 4 } : { h: 4, w: 1 };
      const items = createLayout([
        { aspectRatio: 0.5, h, i: 'a', w },
        {
          children: [{ ...pin, i: 'pin', x: 0, y: 0 }],
          h: 4,
          i: 'g',
          static: true,
          w: 4,
        },
      ]);
      const moved = transferItem(items, 'a', { autoPlace: true, to: ['g'] });
      expect(moved[0].children?.[1]).toMatchObject({ h: 3, w: 2 });
    }
  });

  test('rejects group growth when its ratio cannot fit the first vertical step', () => {
    const items = createLayout(
      [
        {
          aspectRatio: 2,
          children: [{ h: 1, i: 'child', w: 2, x: 0, y: 0 }],
          i: 'group',
          snapStep: { y: 2 },
          w: 2,
        },
        { i: 'incoming' },
      ],
      { cols: 4 },
    );
    const options = { autoPlace: true, to: ['group'] };
    expect(transferItem(items, 'incoming', { ...options, cols: 4 })).toBe(
      items,
    );
    expect(
      transferItem(items, 'incoming', { ...options, cols: 6 })[0],
    ).toMatchObject({ h: 3, w: 6 });
  });

  test('preserves ratio when narrowing a card for auto placement and honors rejection', () => {
    const items = createLayout([
      { aspectRatio: 2, h: 3, i: 'a', w: 6 },
      { children: [], h: 2, i: 'g', w: 4 },
    ]);
    const options = { autoPlace: true, to: ['g'] };
    const moved = transferItem(items, 'a', options);
    expect(moved[0].children?.[0]).toMatchObject({ h: 2, w: 4 });
    expect(
      transferItem(items, 'a', { ...options, constrainSize: () => null }),
    ).toBe(items);
  });
});

test('single-item normalization uses the requested uneven slot without applying position or compaction', () => {
  const options = { cols: 5, compactor: () => [], itemsPerRow: 3 };
  const input = { i: 'catalog', x: 100, y: 101 };
  expect(
    [0, 1, 2, 3].map((index) => normalizeItem(input, index, options).w),
  ).toEqual([2, 2, 1, 2]);
  expect(normalizeItem(input, 2, options)).toMatchObject({ x: 0, y: 0 });
  expect(normalizeItem({ ...input, aspectRatio: 2, w: 4 }, 2, options).h).toBe(
    2,
  );
  expect(() => normalizeItem({ ...input, w: 1.5 }, 2, options)).toThrow(
    RangeError,
  );
});
