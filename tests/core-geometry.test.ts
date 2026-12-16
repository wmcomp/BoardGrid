import { expect, test } from '@rstest/core';
import {
  createLayout,
  findFreePosition,
  getCellSize,
  getCollisions,
  gridToPixels,
  overlaps,
  pixelsToGrid,
  transferItem,
  updateLayout,
} from '../src/components/BoardGrid/core';

test('collision queries distinguish a shared edge from an overlapping area', () => {
  const cards = createLayout([{ i: 'a', w: 2 }, { i: 'b' }, { i: 'c' }]);
  expect(overlaps(cards[0], cards[1])).toBe(false);
  expect(overlaps(cards[0], { ...cards[0], y: 1 })).toBe(false);
  expect(overlaps(cards[0], cards[0])).toBe(true);
  expect(getCollisions(cards, cards[0])).toEqual([]);
  const hits = getCollisions(cards, { ...cards[0], x: 1, w: 3 });
  expect(hits).toEqual(cards.slice(1));
  expect(hits[0]).toBe(cards[1]);
  expect(getCollisions(cards, { x: 0, y: 0, w: 1, h: 1 })).toEqual([cards[0]]);
});

test('first-free search is nonmutating, skips tall obstacles and honours bounds', () => {
  const wall = { h: 1_000_000_000, i: 'wall', w: 2, x: 1, y: 0 };
  const pin = { h: 1, i: 'pin', w: 1, x: 0, y: 0 };
  const items = Object.freeze([Object.freeze(wall), Object.freeze(pin)]);
  const options = { cols: 4, rows: 10 };
  expect(findFreePosition(items, { w: 1, h: 4 }, options)).toEqual({
    x: 3,
    y: 0,
  });
  expect(findFreePosition(items, { w: 1, h: 4, x: 0 }, options)).toEqual({
    x: 0,
    y: 1,
  });
  expect(findFreePosition(items, { ...pin, y: 2 }, options)).toEqual({
    x: 0,
    y: 2,
  });
  expect(findFreePosition(items, pin, options)).toEqual({ x: 0, y: 0 });
  expect(findFreePosition(items, { w: 2, h: 1 }, options)).toBeNull();
  expect(findFreePosition(items, { w: 3, h: 1, x: 2 }, options)).toBeNull();
  expect(findFreePosition(items, { w: 4, h: 1 }, { cols: 4 })).toEqual({
    x: 0,
    y: wall.h,
  });
  expect(() => findFreePosition([], { w: 0, h: 1 })).toThrow(RangeError);
  expect(() => findFreePosition([{ ...pin, x: -1 }], pin)).toThrow(RangeError);
});

test('grid points and rectangles round-trip with independent horizontal and vertical spacing', () => {
  const grid = {
    width: 480,
    cols: 4,
    rowHeight: 50,
    gap: [10, 5],
    containerPadding: [25, 15],
  } as const;
  expect(getCellSize(grid)).toEqual({
    width: 100,
    height: 50,
    gapX: 10,
    gapY: 5,
  });
  expect(gridToPixels({ x: 1, y: 2 }, grid)).toEqual({ left: 135, top: 125 });
  expect(pixelsToGrid({ left: 189, top: 153 }, grid)).toEqual({ x: 1, y: 3 });
  const box = { x: 2, y: 1, w: 2, h: 3 };
  expect(gridToPixels(box, grid)).toEqual({
    left: 245,
    top: 70,
    width: 210,
    height: 160,
  });
  for (const metrics of [
    grid,
    { width: 117, gap: 20 },
    { width: 334.5, containerPadding: 7, gap: 14 },
  ]) {
    expect(pixelsToGrid(gridToPixels(box, metrics), metrics)).toEqual(box);
  }
});

test('square cells share reduced gaps while separate row gaps remain independent', () => {
  const grid = { width: 112, cols: 4, containerPadding: 16 };
  expect(getCellSize({ ...grid, gap: 12 })).toEqual({
    width: 14,
    height: 14,
    gapX: 8,
    gapY: 8,
  });
  expect(getCellSize({ ...grid, gap: [12, 11] }).gapY).toBe(11);
  expect(
    getCellSize({ ...grid, gap: 12, rowHeight: 60, collapsedGroupHeight: 30 })
      .gapY,
  ).toBe(12);
  for (const bad of [
    { width: 32 },
    { cols: 2.5 },
    { gap: -1 },
    { rowHeight: NaN },
    { containerPadding: Infinity },
  ])
    expect(() => getCellSize({ ...grid, ...bad })).toThrow(RangeError);
});

test('a square can keep its width and shrink from two rows to the one available in the new grid', () => {
  const items = createLayout(
    [
      { i: 'a', w: 1, aspectRatio: { pixels: 1 } },
      {
        i: 'g',
        w: 1,
        h: 2,
        static: true,
        children: [{ i: 'pin', w: 1, h: 1, x: 0, y: 0 }],
      },
    ],
    { cellSize: { width: 200, height: 100 } },
  );
  const options = {
    autoPlace: true,
    cellSize: { width: 100, height: 100 },
    to: ['g'],
  };
  expect(transferItem(items, 'a', options)[0].children?.[1]).toMatchObject({
    i: 'a',
    w: 1,
    h: 1,
    x: 0,
    y: 1,
  });
  expect(items[0]).toMatchObject({ w: 1, h: 2 });
  const limited = [{ ...items[0], minH: 2 }, items[1]];
  expect(transferItem(limited, 'a', options)).toBe(limited);
  expect(
    transferItem(items, 'a', { ...options, constrainSize: () => null }),
  ).toBe(items);
});

for (const wide of [true, false]) {
  test(`a pixel transfer retains the full ${wide ? 'width' : 'height'} at a rounding tie`, () => {
    const seen: { w: number; h: number }[] = [];
    const original = wide ? { w: 5, h: 4 } : { w: 4, h: 5 };
    const target = wide ? { w: 5, h: 3 } : { w: 3, h: 5 };
    const items = createLayout(
      [
        {
          i: 'a',
          ...(wide ? { w: 5 } : { h: 5 }),
          aspectRatio: { pixels: 1 },
          snapStep: 3,
          constraints: [
            {
              constrainSize: (size, { item }) => {
                expect(item).toMatchObject(original);
                seen.push(size);
                return size;
              },
            },
          ],
        },
        {
          i: 'g',
          ...original,
          static: true,
          children: [
            { i: 'pin', x: 0, y: 0, w: wide ? 5 : 1, h: wide ? 1 : 5 },
          ],
        },
      ],
      {
        cellSize: wide
          ? { width: 80, height: 100 }
          : { width: 100, height: 80 },
      },
    );
    const cellSize = wide
      ? { width: 50, height: 100 }
      : { width: 100, height: 50 };
    // A handle that has not crossed its snap step must remain a no-op.
    expect(updateLayout(items, 'a', -1, -1, { cellSize }, 'se')).toBe(items);
    const moved = transferItem(items, 'a', {
      autoPlace: true,
      cellSize,
      to: ['g'],
    });
    expect(moved[0].children?.[1]).toMatchObject({ ...target, i: 'a' });
    expect(seen).toEqual([target]);
  });
}
