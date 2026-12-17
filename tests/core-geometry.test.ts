import { expect, test } from '@rstest/core';
import {
  createLayout,
  findFreePosition,
  type GridMetrics,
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
  for (const neighbor of [cards[1], { ...cards[0], y: 1 }]) {
    expect(overlaps(cards[0], neighbor)).toBe(false);
    expect(overlaps(neighbor, cards[0])).toBe(false);
  }
  expect(overlaps(cards[0], cards[0])).toBe(true);
  expect(getCollisions(cards, cards[0])).toEqual([]);
  const hits = getCollisions(cards, { ...cards[0], w: 3, x: 1 });
  expect(hits).toEqual(cards.slice(1));
  expect(hits[0]).toBe(cards[1]);
  expect(getCollisions(cards, { h: 1, w: 1, x: 0, y: 0 })).toEqual([cards[0]]);
});

test('a rectangle without an id still blocks an anonymous candidate', () => {
  const cell = { h: 1, w: 1, x: 0, y: 0 };
  const grid = { cols: 1, rows: 1 };
  expect(getCollisions([cell], { ...cell })).toEqual([cell]);
  expect(findFreePosition([], cell, grid)).toEqual({ x: 0, y: 0 });
  expect(findFreePosition([cell], { ...cell }, grid)).toBeNull();
});

test('automatic placement can fill a gap above the last card fixed to column zero', () => {
  const items = createLayout(
    [{ i: 'first', x: 0 }, { i: 'second', x: 0 }, { i: 'free' }],
    { cols: 2 },
  );
  expect(items[2]).toMatchObject({ x: 1, y: 0 });
});

test('first-free search is nonmutating, skips tall obstacles and honours bounds', () => {
  const wall = { h: 1_000_000_000, i: 'wall', w: 2, x: 1, y: 0 };
  const pin = { h: 1, i: 'pin', w: 1, x: 0, y: 0 };
  const items = Object.freeze([Object.freeze(wall), Object.freeze(pin)]);
  const options = { cols: 4, rows: 10 };
  expect(findFreePosition(items, { h: 4, w: 1 }, options)).toEqual({
    x: 3,
    y: 0,
  });
  expect(findFreePosition(items, { h: 4, w: 1, x: 0 }, options)).toEqual({
    x: 0,
    y: 1,
  });
  expect(findFreePosition(items, { ...pin, y: 2 }, options)).toEqual({
    x: 0,
    y: 2,
  });
  expect(findFreePosition(items, pin, options)).toEqual({ x: 0, y: 0 });
  // The shorter obstacle ends at the search row, but the wall still blocks it.
  expect(
    findFreePosition(items, { ...pin, i: 'new', x: 1, y: 1 }, options),
  ).toBeNull();
  expect(findFreePosition(items, { h: 1, w: 2 }, options)).toBeNull();
  expect(findFreePosition([], { h: 1, w: 3, x: 2 }, options)).toBeNull();
  expect(findFreePosition(items, { h: 1, w: 4 }, { cols: 4 })).toEqual({
    x: 0,
    y: wall.h,
  });
});

test('first-free search validates grid dimensions and both edges of each rectangle', () => {
  const box = { h: 1, w: 1, x: 0, y: 0 };
  for (const grid of [{ cols: 0 }, { rows: 0 }, { cols: 1.5 }, { rows: 1.5 }])
    expect(() => findFreePosition([], box, grid)).toThrow(RangeError);
  for (const invalid of [
    { x: -1 },
    { y: -1 },
    { w: 0 },
    { h: 0 },
    { x: 0.5 },
    { y: 0.5 },
    { w: 1.5 },
    { h: 1.5 },
    { x: Number.MAX_SAFE_INTEGER },
    { y: Number.MAX_SAFE_INTEGER },
  ]) {
    const bad = { ...box, ...invalid };
    expect(() => findFreePosition([], bad)).toThrow(RangeError);
    expect(() => findFreePosition([box, bad], box)).toThrow(RangeError);
  }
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
  // A single dimension does not turn a point into a rectangle.
  const point = { w: 2, x: 1, y: 2 };
  const offset = { height: 50, left: 189, top: 153 };
  expect(gridToPixels(point, grid)).toEqual({ left: 135, top: 125 });
  expect(pixelsToGrid(offset, grid)).toEqual({ x: 1, y: 3 });
  // Half-cell spans round up, and only sizes have a lower bound.
  const rect = { height: 77.5, left: -85, top: 235, width: 155 };
  expect(pixelsToGrid(rect, grid)).toEqual({ h: 2, w: 2, x: -1, y: 4 });
  expect(pixelsToGrid({ ...rect, height: 1, width: 1 }, grid)).toEqual({
    h: 1,
    w: 1,
    x: -1,
    y: 4,
  });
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
  expect(getCellSize({ ...grid, gap: 12, rowHeight: 60 }).gapY).toBe(8);
  expect(getCellSize({ ...grid, collapsedGroupHeight: 30, gap: 12 }).gapY).toBe(
    8,
  );
  expect(
    getCellSize({ ...grid, gap: 12, rowHeight: 60, collapsedGroupHeight: 30 })
      .gapY,
  ).toBe(12);
  expect(
    getCellSize({ ...grid, collapsedGroupHeight: 60, gap: 12, rowHeight: 60 })
      .gapY,
  ).toBe(8);
  expect(getCellSize({ cols: 4, gap: 12, width: 32 })).toEqual({
    gapX: 0,
    gapY: 0,
    height: 8,
    width: 8,
  });
});

test('grid metrics reject invalid dimensions and malformed spacing on either axis', () => {
  const grid = { cols: 4, containerPadding: 16, width: 112 };
  expect(() => getCellSize({ ...grid, width: 32 })).toThrow(/dimension/i);
  expect(() => getCellSize({ ...grid, gap: -1 })).toThrow(/gap/i);
  for (const bad of [
    { width: 32 },
    { width: '112' },
    { width: NaN },
    { cols: 0 },
    { cols: 2.5 },
    { gap: null },
    { gap: -1 },
    { gap: [-1, 0] },
    { gap: [0, -1] },
    { gap: [0, Infinity] },
    { gap: [0, 1, 2] },
    { rowHeight: 0 },
    { rowHeight: NaN },
    { collapsedGroupHeight: 0 },
    { containerPadding: Infinity },
  ] as unknown as Partial<GridMetrics>[])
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

test('pixel transfers wait for measurements and use width to break equal step ties', () => {
  const items = createLayout([
    { aspectRatio: { pixels: 1 }, h: 2, i: 'a', w: 2 },
    {
      children: [{ h: 1, i: 'pin', w: 2, x: 0, y: 0 }],
      h: 2,
      i: 'g',
      static: true,
      w: 2,
    },
  ]);
  const options = { autoPlace: true, to: ['g'] };
  expect(transferItem(items, 'a', options)).toBe(items);
  const moved = transferItem(items, 'a', {
    ...options,
    cellSize: { gapX: 10, height: 20, width: 10 },
  });
  expect(moved[0].children?.[1]).toMatchObject({ h: 1, w: 1, x: 0, y: 1 });
});

test('a fractional gap preserves the largest fit when both pixel steps are equal', () => {
  // The column step is 19.2 px, exactly the row step scaled by the ratio.
  const cellSize = { gapX: 9.6, height: 32, width: 9.6 };
  for (const w of [3, 4]) {
    const pin = { h: 1, i: 'pin', w: 1, x: w - 1, y: 0 };
    const items = createLayout([
      { aspectRatio: { pixels: 0.6 }, h: 3, i: 'photo', w },
      { children: [pin], h: 3, i: 'group', static: true, w },
    ]);
    const moved = transferItem(items, 'photo', {
      autoPlace: true,
      cellSize,
      to: ['group'],
    });
    // The photo fits below the pin in three columns, beside it in four.
    expect(moved[0].children).toMatchObject([
      pin,
      { h: w === 3 ? 2 : 3, i: 'photo', w: 3, x: 0, y: w === 3 ? 1 : 0 },
    ]);
  }
});

for (const wide of [true, false]) {
  test(`a square fills three free ${wide ? 'columns' : 'rows'} at a rounding boundary`, () => {
    const size = wide ? { h: 1, w: 4 } : { h: 4, w: 1 };
    const items = createLayout([
      { ...size, aspectRatio: { pixels: 1 }, i: 'a', isResizable: true },
      {
        ...size,
        children: [{ h: 1, i: 'pin', w: 1, x: 0, y: 0 }],
        i: 'g',
        static: true,
      },
    ]);
    const moved = transferItem(items, 'a', {
      autoPlace: true,
      cellSize: wide
        ? { gapY: 20, height: 20, width: 10 }
        : { gapX: 20, height: 10, width: 20 },
      to: ['g'],
    });
    expect(moved[0].children?.[1]).toMatchObject(
      wide ? { h: 1, w: 3 } : { h: 3, w: 1 },
    );
  });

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
