import { describe, expect, test } from '@rstest/core';
import {
  createLayout,
  type GridCellSize,
  type ItemConstraint,
  type LayoutInput,
  transferItem,
  updateLayout,
  wrapCompactor,
} from '../src/components/BoardGrid/core';

describe('item constraints', () => {
  test('passes the snapped grid result through the matching rules with fresh snapshots', () => {
    const constraints: readonly ItemConstraint[] = [
      {
        constrainPosition: ({ x, y }, { items }) => {
          expect(x).toBe(3);
          Object.assign(items[0], { x: 91 });
          return { x: x * 2, y };
        },
      },
      {
        constrainSize: ({ w, h }, { handle }) => {
          expect(handle).toBe('se');
          expect(w).toBe(4);
          return { h, w: w + 2 };
        },
      },
      {
        constrainPosition: ({ x, y }, { items }) => {
          expect(items[0].x).toBe(0);
          return { x: x + 1, y };
        },
        constrainSize: ({ w, h }) => ({ h: h + 1, w }),
      },
    ];
    const items = createLayout([
      { constraints, i: 'a' },
      { i: 'b', x: 10, y: 0 },
    ]);
    const moved = updateLayout(items, 'a', 1, 0, {
      constrainPosition: ({ x, y }) => ({ x: x + 1, y }),
      snapStep: 2,
    });
    expect(moved[0]).toMatchObject({ x: 7, y: 0 });
    expect(moved[0].constraints).toBe(constraints);
    expect(updateLayout(items, 'b', 1, 0)[1].x).toBe(11);
    const resized = updateLayout(
      items,
      'a',
      1,
      1,
      {
        constrainSize: ({ w, h }) => ({ h, w: w + 1 }),
        snapStep: 2,
      },
      'se',
    );
    expect(resized[0]).toMatchObject({ h: 4, w: 6 });
    expect(items[0]).toMatchObject({ h: 1, w: 1, x: 0, y: 0 });
  });

  test('vetoes short-circuit the chain and final results cannot bypass built-in bounds', () => {
    const skipped = () => {
      throw new Error('A veto must stop the constraint chain');
    };
    const items = createLayout([
      {
        constraints: [
          { constrainPosition: () => null, constrainSize: () => null },
          { constrainPosition: skipped, constrainSize: skipped },
        ],
        i: 'a',
      },
    ]);
    expect(updateLayout(items, 'a', 1, 0)).toBe(items);
    expect(updateLayout(items, 'a', 1, 0, {}, 'e')).toBe(items);
    const invalid = createLayout([
      {
        constraints: [
          {
            constrainPosition: () => ({ x: -1, y: 0 }),
            constrainSize: () => ({ h: 9, w: 2 }),
          },
        ],
        i: 'b',
        maxH: 2,
      },
    ]);
    expect(updateLayout(invalid, 'b', 1, 0)).toBe(invalid);
    expect(updateLayout(invalid, 'b', 1, 0, {}, 'e')).toBe(invalid);
  });

  test('automatic transfers apply item rules to the grown group once and roll back a veto', () => {
    const seen: (number | undefined)[] = [];
    const items = createLayout([
      {
        children: [{ h: 1, i: 'pin', w: 2, x: 0, y: 0 }],
        constraints: [
          {
            constrainSize: (size) => {
              seen.push(size.h);
              return size;
            },
          },
        ],
        i: 'group',
        w: 2,
      },
      {
        constraints: [
          {
            constrainPosition: (_, { rows }) => {
              seen.push(rows);
              return null;
            },
          },
        ],
        i: 'a',
      },
    ]);
    const options = { autoPlace: true, to: ['group'] };
    expect(transferItem(items, 'a', options)).toBe(items);
    expect(seen).toEqual([2, 2]);
    expect(items[0].h).toBe(1);
  });

  test('a gap lost to row wrapping does not trigger a resize rule for an unchanged card', () => {
    const items = createLayout([
      { aspectRatio: 1, i: 'a' },
      {
        children: [
          { h: 1, i: 'short', w: 1, x: 0, y: 0 },
          { h: 2, i: 'tall', w: 1, x: 1, y: 0 },
        ],
        h: 2,
        i: 'g',
        static: true,
        w: 2,
      },
    ]);
    const moved = transferItem(items, 'a', {
      autoPlace: true,
      compactor: wrapCompactor,
      constrainSize: () => {
        throw new Error('A single cell cannot shrink any further');
      },
      to: ['g'],
    });
    expect(moved).toBe(items);
  });

  test('a veto of the fitted card stops the transfer before trying a smaller slot', () => {
    const items = createLayout([
      { aspectRatio: 1, h: 6, i: 'a', w: 2 },
      {
        children: [{ h: 3, i: 'pin', w: 2, x: 0, y: 1 }],
        h: 4,
        i: 'g',
        w: 2,
      },
    ]);
    const attempts: number[] = [];
    const moved = transferItem(items, 'a', {
      autoPlace: true,
      constrainSize: (size, { item }) => {
        if (item.i === 'g') return size;
        attempts.push(size.h);
        return null;
      },
      rows: 6,
      to: ['g'],
    });
    expect(moved).toBe(items);
    expect(attempts).toEqual([2]);
  });

  test('rejects malformed rules and pixel ratios before editing', () => {
    for (const input of [
      { constraints: null },
      { constraints: {} },
      { constraints: [{}] },
      { constraints: [null] },
      {
        constraints: [Object.assign(() => null, { constrainSize: () => null })],
      },
      { constraints: [{ constrainPosition: true }] },
      { constraints: [{ constrainSize: 'resize' }] },
      { aspectRatio: null },
      { aspectRatio: {} },
      { aspectRatio: { pixels: -1 } },
      { aspectRatio: { pixels: Infinity } },
    ] as unknown as LayoutInput[]) {
      const item = { ...input, h: 1, i: 'a', w: 1, x: 0, y: 0 };
      const layout = [item];
      expect(() => createLayout(layout)).toThrow(RangeError);
      expect(updateLayout(layout, 'a', 1, 0)).toBe(layout);
    }
  });
});

describe('pixel aspect ratio', () => {
  const cellSize: GridCellSize = { gapX: 20, gapY: 10, height: 40, width: 100 };
  const aspectRatio = { pixels: 16 / 9 };

  test('clips only derived pixel sides at the nearest occupied edge in either direction', () => {
    const options = { cols: 8, cellSize: { width: 100, height: 100 } };
    const ratio = { pixels: 1 };
    const video = { i: 'video', x: 1, y: 0, h: 4, aspectRatio: ratio };
    const chart = { i: 'chart', x: 4, y: 1, w: 3, aspectRatio: ratio };
    const footer = { i: 'footer', x: 5, y: 3, w: 1, h: 1, static: true };
    const items = [footer, chart, video];
    expect(createLayout(items, options)).toMatchObject([
      footer,
      { ...chart, h: 2 },
      { ...video, w: 3 },
    ]);
    expect(createLayout([video, chart, footer], options)).toMatchObject([
      { ...video, w: 3 },
      { ...chart, h: 2 },
      footer,
    ]);
    expect(
      createLayout(items, { ...options, allowOverlap: true }),
    ).toMatchObject([footer, { ...chart, h: 3 }, { ...video, w: 4 }]);
    for (const invalid of [{ w: 4 }, { minW: 4 }]) {
      expect(() =>
        createLayout([{ ...video, ...invalid }, chart], options),
      ).toThrow(/Overlapping/);
    }
    expect(video).not.toHaveProperty('w');
    expect(chart).not.toHaveProperty('h');
  });

  test('an automatically sized pixel card keeps both sides proportional when a neighbor limits either side', () => {
    const options = {
      cols: 4,
      itemsPerRow: 1,
      cellSize: { width: 100, height: 100 },
    };
    const square = { i: 'square', x: 0, y: 0, aspectRatio: { pixels: 1 } };
    for (const [x, y] of [
      [1, 0],
      [0, 1],
    ]) {
      const neighbor = { i: 'other', x, y, w: 1, h: 1 };
      expect(createLayout([square, neighbor], options)).toMatchObject([
        { ...square, w: 1, h: 1 },
        neighbor,
      ]);
    }
  });

  test('counts internal gaps only and preserves explicitly supplied sizes', () => {
    const layout = createLayout(
      [
        { aspectRatio, i: 'wide', w: 4 },
        { aspectRatio, h: 4, i: 'tall' },
        { aspectRatio, i: 'two-cols', w: 2 },
        { aspectRatio, h: 2, i: 'two-rows' },
        { aspectRatio, h: 1, i: 'fixed', w: 4 },
        { aspectRatio: 16 / 9, i: 'cells', w: 4 },
      ],
      { cellSize },
    );
    // 460 px / (16:9) rounds to five 40 px rows with 10 px gaps.
    expect(layout.map(({ w, h }) => [w, h])).toEqual([
      [4, 5],
      [3, 4],
      [2, 3],
      [2, 2],
      [4, 1],
      [4, 2],
    ]);
    expect(
      createLayout([{ aspectRatio, i: 'auto' }], {
        cellSize,
        cols: 8,
        itemsPerRow: 2,
      })[0],
    ).toMatchObject({ h: 5, w: 4 });
    expect(
      createLayout([{ aspectRatio, i: 'wide', w: 4 }], {
        cellSize: { ...cellSize, gapX: 0, gapY: 0 },
      })[0],
    ).toMatchObject({ h: 6, w: 4 });
  });

  test('uses provisional dimensions before measurement and rejects invalid measurements', () => {
    const layout = createLayout(
      [
        { aspectRatio, i: 'a', minH: 2, w: 4 },
        { aspectRatio, h: 3, i: 'b' },
      ],
      { cols: 8, itemsPerRow: 2 },
    );
    expect(layout.map(({ w, h }) => [w, h])).toEqual([
      [4, 2],
      [1, 3],
    ]);
    for (const invalid of [
      { width: 0 },
      { width: Infinity },
      { height: 0 },
      { height: NaN },
      { gapX: -1 },
      { gapY: Infinity },
    ]) {
      const options = { cellSize: { ...cellSize, ...invalid } };
      expect(() => createLayout(layout, options)).toThrow(RangeError);
      expect(updateLayout(layout, 'a', 1, 0, options, 'e')).toBe(layout);
    }
  });

  test('compares physical deltas, anchors opposite edges and respects limits and snap steps', () => {
    const items = createLayout([{ aspectRatio, i: 'a', w: 4, x: 3, y: 4 }], {
      cellSize,
    });
    expect(
      updateLayout(items, 'a', -2, -2, { cellSize }, 'nw')[0],
    ).toMatchObject({
      h: 8,
      w: 6,
      x: 1,
      y: 1,
    });
    expect(updateLayout(items, 'a', 0, -2, { cellSize }, 'n')[0]).toMatchObject(
      {
        h: 7,
        w: 5,
        x: 3,
        y: 2,
      },
    );
    expect(
      updateLayout(items, 'a', -1, 2, { cellSize }, 'se')[0],
    ).toMatchObject({ h: 7, w: 5 });
    const limited = createLayout(
      [{ aspectRatio, i: 'a', maxH: 7, snapStep: 2, w: 2 }],
      { cellSize },
    );
    expect(
      updateLayout(limited, 'a', 8, 0, { cellSize }, 'e')[0],
    ).toMatchObject({
      h: 5,
      w: 4,
    });
    const vetoed = createLayout(
      [
        {
          aspectRatio,
          constraints: [{ constrainSize: () => ({ h: 1, w: 6 }) }],
          i: 'a',
          w: 2,
        },
      ],
      { cellSize },
    );
    expect(updateLayout(vetoed, 'a', 2, 0, { cellSize }, 'e')).toBe(vetoed);
  });

  test('fits a transfer to the largest free proportional slot without probing application rules', () => {
    const seen: number[] = [];
    const items = createLayout(
      [
        {
          aspectRatio,
          constraints: [
            {
              constrainSize: (size) => {
                seen.push(size.h);
                return size;
              },
            },
          ],
          i: 'video',
          w: 4,
        },
        {
          children: [{ h: 1, i: 'pin', w: 4, x: 0, y: 0 }],
          h: 5,
          i: 'group',
          static: true,
          w: 4,
        },
      ],
      { cellSize },
    );
    const moved = transferItem(items, 'video', {
      autoPlace: true,
      cellSize,
      to: ['group'],
    });
    expect(moved[0].children?.[1]).toMatchObject({ h: 4, w: 3, x: 0, y: 1 });
    expect(seen).toEqual([4]);
  });
});
