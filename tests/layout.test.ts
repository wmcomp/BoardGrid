import { describe, expect, test } from '@rstest/core';
import {
  createLayout,
  type LayoutItem,
  type ResizeHandle,
  updateLayout,
} from '../src/components/BoardGrid';

function positions(items: LayoutItem[]) {
  return items.map(({ x, y, w, h }) => [x, y, w, h]);
}

describe('createLayout', () => {
  test('fits the requested item count per row even for uneven columns', () => {
    const items = ['a', 'b', 'c', 'd'].map((i) => ({ i }));
    expect(positions(createLayout(items, { cols: 5, itemsPerRow: 3 }))).toEqual(
      [
        [0, 0, 2, 1],
        [2, 0, 2, 1],
        [4, 0, 1, 1],
        [0, 1, 2, 1],
      ],
    );
    expect(items[0]).toEqual({ i: 'a' });
  });

  test('itemsPerRow uses input slots even for explicit widths and positions', () => {
    const afterFullRow = createLayout(
      [{ i: 'full', w: 5, x: 0, y: 0 }, { i: 'a' }, { i: 'b' }, { i: 'c' }],
      { cols: 5, itemsPerRow: 3 },
    );
    expect(positions(afterFullRow.slice(1))).toEqual([
      [0, 1, 2, 1],
      [2, 1, 1, 1],
      [3, 1, 2, 1],
    ]);
    const layout = createLayout(
      [
        { i: 'fixed', w: 1, x: 4, y: 0 },
        { i: 'second' },
        { i: 'third' },
        { i: 'wide', w: 3 },
        { i: 'fifth' },
        { i: 'sixth' },
      ],
      { cols: 5, itemsPerRow: 3, rows: 2 },
    );
    expect(positions(layout)).toEqual([
      [4, 0, 1, 1],
      [0, 0, 2, 1],
      [2, 0, 1, 1],
      [0, 1, 3, 1],
      [3, 1, 2, 1],
      [3, 0, 1, 1],
    ]);
  });

  test('rechecks earlier columns and keeps separate searches for partial positions and sizes', () => {
    const layout = createLayout(
      [
        { i: 'first' },
        { i: 'next row' },
        { i: 'lower', y: 4 },
        { i: 'left', x: 0 },
        { i: 'left again', x: 0 },
        { h: 2, i: 'tall' },
        { h: 5, i: 'right edge', x: 2, y: 0 },
        { i: 'top left', x: 0, y: 0 },
      ],
      { cols: 3, rows: 5 },
    );
    expect(positions(layout)).toEqual([
      [1, 0, 1, 1],
      [0, 1, 1, 1],
      [0, 4, 1, 1],
      [0, 2, 1, 1],
      [0, 3, 1, 1],
      [1, 1, 1, 2],
      [2, 0, 1, 5],
      [0, 0, 1, 1],
    ]);
  });

  test('skips large occupied spans without allocating a cell matrix', () => {
    const size = Number.MAX_SAFE_INTEGER;
    const layout = createLayout(
      [
        { h: size - 2, i: 'wall', w: size, x: 0, y: 0 },
        { i: 'first' },
        { i: 'second' },
        { i: 'right', x: size - 1 },
        { i: 'corner', x: size - 1 },
      ],
      { cols: size, rows: size },
    );
    expect(positions(layout.slice(1))).toEqual([
      [0, size - 2, 1, 1],
      [1, size - 2, 1, 1],
      [size - 1, size - 2, 1, 1],
      [size - 1, size - 1, 1, 1],
    ]);
  });

  test('places large batches of identical cards in row order', () => {
    const items = Array.from({ length: 2000 }, (_, index) => ({
      i: String(index),
    }));
    const layout = createLayout(items, { cols: 12 });
    expect(
      layout.every(
        ({ x, y }, index) => x === index % 12 && y === Math.floor(index / 12),
      ),
    ).toBe(true);
  });

  test('reserves explicit positions, fills holes and keeps payloads and order', () => {
    const payload = { data: [1, 2] };
    const result = createLayout(
      [
        { i: 'a', minW: 2, payload },
        { h: 2, i: 'b', x: 1, y: 0 },
        { i: 'c' },
        { i: 'd', x: 1 },
      ],
      { cols: 4 },
    );
    expect(result[0].payload).toBe(payload);
    expect(result.map(({ i, x, y }) => [i, x, y])).toEqual([
      ['a', 2, 0],
      ['b', 1, 0],
      ['c', 0, 0],
      ['d', 1, 2],
    ]);
  });

  test('packs independently across columns without passing fixed cards', () => {
    const input = [
      { i: 'wide', w: 2, x: 0, y: 9 },
      { i: 'static', static: true, x: 0, y: 2 },
      { i: 'right', x: 1, y: 4 },
      { i: 'locked', isDraggable: false, x: 1, y: 6 },
      { i: 'left', x: 0, y: 8 },
      { i: 'side', x: 2, y: 9 },
    ];
    const free = createLayout(input);
    expect(free.map(({ y }) => y)).toEqual([9, 2, 4, 6, 8, 9]);
    const packed = createLayout(free, { verticalCompact: true });
    expect(packed.map(({ y }) => y)).toEqual([7, 2, 0, 6, 3, 0]);
    expect(createLayout(packed, { verticalCompact: true })).toEqual(packed);
    expect(free[0].y).toBe(9);
  });

  test('rejects impossible grids and arrangements', () => {
    expect(() => createLayout([], { cols: 0 })).toThrow(RangeError);
    expect(() => createLayout([], { cols: 2, itemsPerRow: 3 })).toThrow(
      RangeError,
    );
    expect(() => createLayout([{ i: 'a' }, { i: 'a' }])).toThrow(/Duplicate/);
    expect(() => createLayout([{ i: 'a', w: 0 }])).toThrow(RangeError);
    expect(() => createLayout([{ i: 'a', y: -1 }])).toThrow(RangeError);
    expect(() => createLayout([{ i: 'a', maxW: 1, minW: 2 }])).toThrow(
      RangeError,
    );
    expect(() =>
      createLayout([
        { i: 'a', x: 0, y: 0 },
        { i: 'b', x: 0, y: 0 },
      ]),
    ).toThrow(/Overlapping/);
    expect(() =>
      createLayout([{ i: 'a' }, { i: 'b' }], { cols: 1, rows: 1 }),
    ).toThrow(/No room/);
  });

  test('rejects fractional child limits before clamping to the group size', () => {
    const child = { h: 1, i: 'child', w: 1, x: 0, y: 0 };
    for (const limit of [
      { maxW: 1.5 },
      { maxH: 1.5 },
      { minW: 0.5 },
      { minH: 0.5 },
    ]) {
      expect(() =>
        createLayout(
          [{ children: [{ ...child, ...limit }], h: 1, i: 'group', w: 1 }],
          { cols: 2, rows: 2 },
        ),
      ).toThrow(RangeError);
    }
  });
});

describe('updateLayout', () => {
  for (const fixed of [false, true]) {
    test(`exchanges a complete row with a wider card on a ${fixed ? 'fixed' : 'growing'} grid`, () => {
      const grid = { cols: 6, rows: fixed ? 6 : undefined };
      const items = createLayout(
        [
          { h: 2, i: 'a', w: 3, x: 0, y: 0 },
          { h: 2, i: 'b', w: 3, x: 3, y: 0 },
          { h: 4, i: 'chart', w: 6, x: 0, y: 2 },
        ],
        grid,
      );
      for (const id of ['a', 'b']) {
        const next = updateLayout(items, id, 0, 1, grid);
        expect(next.map(({ y }) => y)).toEqual([4, 4, 0]);
        expect(updateLayout(next, id, 0, -1, grid)).toEqual(items);
        expect(updateLayout(next, 'chart', 0, 1, grid)).toEqual(items);
        expect(updateLayout(items, id, 0, 4, grid)).toEqual(next);
      }
      expect(
        updateLayout(items, 'a', 0, 1, { ...grid, preventCollision: true }),
      ).toBe(items);
    });

    test(`exchanges a column with a taller card on a ${fixed ? 'fixed' : 'growing'} grid`, () => {
      const grid = { cols: 7, rows: fixed ? 4 : undefined };
      const items = createLayout(
        [
          { h: 2, i: 'a', w: 3, x: 0, y: 0 },
          { h: 2, i: 'b', w: 3, x: 0, y: 2 },
          { h: 4, i: 'chart', w: 4, x: 3, y: 0 },
        ],
        grid,
      );
      const moved = updateLayout(items, 'a', 1, 0, grid);
      expect(moved.map(({ x }) => x)).toEqual([4, 4, 0]);
      expect(updateLayout(items, 'b', 1, 0, grid)).toEqual(moved);
      expect(updateLayout(items, 'chart', -1, 0, grid)).toEqual(moved);
      expect(updateLayout(moved, 'b', -1, 0, grid)).toEqual(items);
      expect(updateLayout(moved, 'chart', 1, 0, grid)).toEqual(items);
    });

    test(`exchanges matching diagonal slots on a ${fixed ? 'fixed' : 'growing'} grid`, () => {
      const grid = { cols: 2, rows: fixed ? 2 : undefined };
      const items = createLayout(
        ['a', 'b', 'c', 'd'].map((i) => ({ i })),
        grid,
      );
      const next = updateLayout(items, 'a', 1, 1, grid);
      expect(next).toEqual([
        { ...items[0], x: 1, y: 1 },
        items[1],
        items[2],
        { ...items[3], x: 0, y: 0 },
      ]);
      expect(updateLayout(next, 'a', -1, -1, grid)).toEqual(items);
    });
  }

  test('keeps unrelated neighbors in place and skips blocked or misaligned rows', () => {
    const grid = { cols: 3, rows: 2 };
    const items = createLayout(
      [
        { i: 'a', x: 0, y: 0 },
        { i: 'b', x: 1, y: 0 },
        { i: 'chart', w: 2, x: 0, y: 1 },
        { h: 2, i: 'side', x: 2, y: 0 },
      ],
      grid,
    );
    const next = updateLayout(items, 'a', 0, 1, grid);
    expect(next.map(({ y }) => y)).toEqual([1, 1, 0, 0]);
    expect(next[3]).toBe(items[3]);
    for (const patch of [{ isDraggable: false }, { w: 2 }]) {
      const blocked = [items[0], { ...items[1], ...patch }, items[2]];
      expect(updateLayout(blocked, 'a', 0, 1, grid)).toBe(blocked);
    }
  });

  test('swaps a widget with a group on either axis with fixed or automatic height', () => {
    const cards = [{ i: 'a' }, { children: [], i: 'g' }];
    for (const fixed of [false, true]) {
      const column = { cols: 1, rows: fixed ? 2 : undefined };
      const row = { cols: 2, rows: fixed ? 1 : undefined };
      const stacked = createLayout(cards, column);
      const adjacent = createLayout(cards, row);
      expect(updateLayout(stacked, 'a', 0, 1, column)).toEqual([
        { ...stacked[0], y: 1 },
        { ...stacked[1], y: 0 },
      ]);
      expect(updateLayout(adjacent, 'a', 1, 0, row)).toEqual([
        { ...adjacent[0], x: 1 },
        { ...adjacent[1], x: 0 },
      ]);
    }
    const items = createLayout(cards, { cols: 1 });
    expect(updateLayout(items, 'a', 0, 2, { cols: 1 })).toEqual([
      { ...items[0], y: 2 },
      { ...items[1], y: 0 },
    ]);
  });

  test('moves in both directions within a row of unequal widths', () => {
    const items = createLayout([
      { i: 'a', w: 2 },
      { i: 'b' },
      { i: 'c', w: 3 },
    ]);
    const moved = updateLayout(items, 'a', 3, 0, { cols: 6, rows: 1 });
    expect(positions(moved)).toEqual([
      [4, 0, 2, 1],
      [0, 0, 1, 1],
      [1, 0, 3, 1],
    ]);
    expect(updateLayout(moved, 'a', -4, 0, { cols: 6, rows: 1 })).toEqual(
      items,
    );
    expect(items[0].x).toBe(0);
  });

  test('reorders a full column in both directions at the first overlap', () => {
    const grid = { cols: 1, rows: 6 };
    const items = createLayout(
      [{ h: 2, i: 'a' }, { i: 'b' }, { h: 3, i: 'c' }],
      grid,
    );
    const moved = updateLayout(items, 'a', 0, 2, grid);
    expect(positions(moved)).toEqual([
      [0, 4, 1, 2],
      [0, 0, 1, 1],
      [0, 1, 1, 3],
    ]);
    expect(updateLayout(moved, 'a', 0, -4, grid)).toEqual(items);
    expect(updateLayout(items, 'c', 0, -1, grid).map(({ y }) => y)).toEqual([
      0, 5, 2,
    ]);
  });

  test('allows extra space after crossing shorter cards unless verticalCompact is enabled', () => {
    const items = createLayout([
      { h: 4, i: 'a', w: 2, x: 0, y: 0 },
      { h: 2, i: 'b', x: 0, y: 4 },
      { h: 2, i: 'c', x: 1, y: 4 },
      { h: 6, i: 'side', x: 2, y: 0 },
    ]);
    const free = updateLayout(items, 'a', 0, 4);
    expect(free.map(({ y }) => y)).toEqual([4, 0, 0, 0]);
    const moved = updateLayout(items, 'a', 0, 4, { verticalCompact: true });
    expect(positions(moved)).toEqual([
      [0, 2, 2, 4],
      [0, 0, 1, 2],
      [1, 0, 1, 2],
      [2, 0, 1, 6],
    ]);
    expect(moved[3]).toBe(items[3]);
    expect(updateLayout(moved, 'a', 0, -1)).toEqual(items);
  });

  test('follows the requested row beyond a swap in both directions', () => {
    const items = createLayout(
      [
        { h: 4, i: 'a' },
        { h: 4, i: 'b' },
      ],
      { cols: 1 },
    );
    for (let dy = 1; dy <= 10; dy++) {
      const moved = updateLayout(items, 'a', 0, dy);
      expect(moved.map(({ y }) => y)).toEqual([Math.max(4, dy), 0]);
      expect(updateLayout(moved, 'a', 0, 1)[0].y).toBe(moved[0].y + 1);
    }
    const lower = items.map((item) => ({ ...item, y: item.y + 3 }));
    for (let dy = 1; dy <= 7; dy++) {
      const moved = updateLayout(lower, 'b', 0, -dy);
      expect(moved.map(({ y }) => y)).toEqual([7, Math.min(3, 7 - dy)]);
    }
  });

  test('retains the swap after the last overlap until leaving the column', () => {
    const items = createLayout([{ i: 'a' }, { i: 'b' }], { cols: 1 });
    const rows = (dx: number, dy: number) =>
      updateLayout(items, 'a', dx, dy).map(({ y }) => y);
    expect(rows(0, 1)).toEqual([1, 0]);
    expect(rows(0, 2)).toEqual([2, 0]);
    expect(rows(1, 2)).toEqual([2, 1]);
    expect(rows(0, 0)).toEqual([0, 1]);
    const lower = items.map((item) => ({ ...item, y: item.y + 1 }));
    expect(updateLayout(lower, 'b', 0, -2).map(({ y }) => y)).toEqual([2, 0]);
  });

  test('a fixed card in the path prevents retaining an earlier swap', () => {
    const grid = { cols: 1 };
    const items = createLayout(
      [{ i: 'a' }, { i: 'b' }, { i: 'fixed', static: true }],
      grid,
    );
    const move = (dy: number) => updateLayout(items, 'a', 0, dy, grid);
    expect(move(1).map(({ y }) => y)).toEqual([1, 0, 2]);
    expect(move(2)).toBe(items);
    expect(move(3).map(({ y }) => y)).toEqual([3, 1, 2]);
  });

  test('a bounded resize cannot extend the board through a displaced neighbor', () => {
    const items = createLayout([{ i: 'a', isBounded: true }, { i: 'b' }], {
      cols: 2,
    });
    expect(updateLayout(items, 'a', 1, 0, { cols: 2 }, 'e')).toBe(items);
    const next = updateLayout(items, 'a', 1, 0, { cols: 2, rows: 2 }, 'e');
    expect(next.map(({ y }) => y)).toEqual([0, 1]);
  });

  test('compacts after lateral moves, diagonal moves and resizes only on request', () => {
    const items = createLayout([
      { h: 2, i: 'a', x: 0, y: 0 },
      { i: 'b', x: 0, y: 2 },
    ]);
    const options = { verticalCompact: true };
    expect(updateLayout(items, 'b', 0, 2, options)).toBe(items);
    expect(updateLayout(items, 'b', 0, 2)[1].y).toBe(4);
    expect(updateLayout(items, 'a', 1, 0)[1]).toBe(items[1]);
    expect(updateLayout(items, 'a', 1, 0, options)[1].y).toBe(0);
    expect(updateLayout(items, 'a', 1, 3)[0]).toMatchObject({ x: 1, y: 3 });
    const diagonal = updateLayout(items, 'a', 1, 3, options);
    expect(positions(diagonal)).toEqual([
      [1, 0, 1, 2],
      [0, 0, 1, 1],
    ]);
    expect(updateLayout(items, 'a', 0, -1, {}, 's')[1].y).toBe(2);
    expect(updateLayout(items, 'a', 0, -1, options, 's')[1].y).toBe(1);
  });

  test('falls back to pushing down when a wider neighbor cannot move up', () => {
    const items = createLayout([
      { i: 'a', x: 0, y: 0 },
      { i: 'fixed', static: true, x: 1, y: 0 },
      { i: 'b', w: 2, x: 0, y: 1 },
    ]);
    const moved = updateLayout(items, 'a', 0, 1);
    expect(moved.map(({ y }) => y)).toEqual([1, 0, 2]);
    expect(moved[1]).toBe(items[1]);
    expect(updateLayout(items, 'a', 0, 1, { rows: 2 })).toBe(items);
  });

  test('pushes a chain below fixed obstacles, or cancels the whole change', () => {
    const items = createLayout(
      [{ i: 'a' }, { i: 'b' }, { i: 'c', static: true }, { i: 'd' }],
      { cols: 1 },
    );
    const grown = updateLayout(items, 'a', 0, 1, { cols: 1 }, 's');
    expect(grown.map(({ y }) => y)).toEqual([0, 3, 2, 4]);
    expect(grown[2]).toBe(items[2]);
    expect(updateLayout(items, 'a', 0, 1, { cols: 1, rows: 4 }, 's')).toBe(
      items,
    );
    expect(updateLayout(items, 'a', 0, 2, { cols: 1 })).toBe(items);
  });

  test('a cascade follows wider cards into neighboring columns without filling smaller gaps', () => {
    const items = createLayout([
      { i: 'a', x: 0, y: 0 },
      { i: 'wide', w: 2, x: 0, y: 1 },
      { i: 'gap', x: 1, y: 2 },
      { i: 'side', w: 2, x: 1, y: 4 },
      { i: 'lock', static: true, x: 2, y: 5 },
      { i: 'last', x: 2, y: 6 },
      { i: 'other', x: 3, y: 4 },
    ]);
    const next = updateLayout(items, 'a', 0, 3, {}, 's');
    expect(next.map(({ y }) => y)).toEqual([0, 4, 2, 6, 5, 7, 4]);
    for (const index of [2, 4, 6]) expect(next[index]).toBe(items[index]);
    expect(updateLayout(items, 'a', 0, 3, { rows: 7 }, 's')).toBe(items);
  });

  test('long cascades skip occupied runs and preserve a disjoint column', () => {
    const count = 8000;
    const items = createLayout(
      Array.from({ length: count }, (_, index) => ({ i: String(index) })),
      { cols: 2 },
    );
    const grown = updateLayout(items, '0', 0, count, { cols: 2 }, 's');
    expect(grown[0].h).toBe(count + 1);
    expect(
      grown
        .slice(1)
        .every((item, i) =>
          item.x ? item === items[i + 1] : item.y === items[i + 1].y + count,
        ),
    ).toBe(true);
    const moved = updateLayout(items, '0', 0, count / 2, { cols: 2 });
    expect(moved[0].y).toBe(count / 2);
    expect(moved[count - 2].y).toBe(count / 2 - 2);
    expect(moved[count - 1]).toBe(items[count - 1]);
  });

  test('respects locks and disabled handles, using the original array on no-op', () => {
    const items = createLayout([
      { i: 'fixed', static: true },
      { i: 'resize', isDraggable: false, resizeHandles: ['s'] },
      { i: 'move', isResizable: false },
    ]);
    expect(updateLayout(items, 'fixed', 0, 1)).toBe(items);
    expect(updateLayout(items, 'fixed', 0, 1, {}, 's')).toBe(items);
    expect(updateLayout(items, 'resize', 0, 1)).toBe(items);
    expect(updateLayout(items, 'resize', 1, 0, {}, 'e')).toBe(items);
    expect(updateLayout(items, 'resize', 0, 1, {}, 's')[1].h).toBe(2);
    expect(updateLayout(items, 'move', 0, 1, {}, 's')).toBe(items);
    expect(updateLayout(items, 'move', -1, 0)).toBe(items);
    expect(updateLayout(items, 'move', 0, 0)).toBe(items);
    expect(updateLayout(items, 'missing', 2, 2)).toBe(items);
  });

  test('grows vertically unless a row limit or item bound applies', () => {
    const items = createLayout([
      { i: 'a', w: 2 },
      { i: 'b', isBounded: true },
    ]);
    expect(updateLayout(items, 'a', 9, 8, { cols: 4 })[0]).toMatchObject({
      x: 2,
      y: 8,
    });
    expect(updateLayout(items, 'a', -2, 8, { rows: 5 })[0]).toMatchObject({
      x: 0,
      y: 4,
    });
    expect(updateLayout(items, 'b', 0, 8)).toBe(items);
    expect(updateLayout(items, 'b', 0, 8, {}, 's')).toBe(items);
  });

  const handles: [ResizeHandle, number[]][] = [
    ['n', [3, 1, 3, 5]],
    ['s', [3, 3, 3, 5]],
    ['e', [3, 3, 5, 3]],
    ['w', [1, 3, 5, 3]],
    ['ne', [3, 1, 5, 5]],
    ['nw', [1, 1, 5, 5]],
    ['se', [3, 3, 5, 5]],
    ['sw', [1, 3, 5, 5]],
  ];
  for (const [handle, expected] of handles) {
    test(`clamps ${handle} resize, keeping the opposite edge fixed`, () => {
      const items = createLayout([
        { h: 3, i: 'a', maxH: 5, maxW: 5, w: 3, x: 3, y: 3 },
      ]);
      const dx = handle.includes('w') ? -10 : 10;
      const dy = handle.includes('n') ? -10 : 10;
      expect(positions(updateLayout(items, 'a', dx, dy, {}, handle))).toEqual([
        expected,
      ]);
    });
  }

  test('limits growth to the grid, and shrinkage to children and minimum sizes', () => {
    const items = createLayout([
      {
        children: [{ h: 1, i: 'nested', w: 1, x: 2, y: 1 }],
        h: 5,
        i: 'group',
        minH: 3,
        w: 4,
        x: 1,
        y: 2,
      },
    ]);
    expect(positions(updateLayout(items, 'group', 9, 9, {}, 'nw'))).toEqual([
      [2, 4, 3, 3],
    ]);
    expect(
      positions(updateLayout(items, 'group', 9, 9, { cols: 7, rows: 8 }, 'se')),
    ).toEqual([[1, 2, 6, 6]]);
  });
});

test('validates IDs and overlap inside each group independently', () => {
  const child = { h: 1, i: 'card', w: 1, x: 0, y: 0 };
  const group = { children: [child], i: 'left' };
  expect(createLayout([group, { ...group, i: 'right' }])).toHaveLength(2);
  expect(() => createLayout([{ i: '' }])).toThrow(RangeError);
  expect(() => createLayout([{ ...group, children: [child, child] }])).toThrow(
    /Duplicate/,
  );
  expect(() =>
    createLayout([{ ...group, children: [child, { ...child, i: 'two' }] }]),
  ).toThrow(/Overlapping/);
});
