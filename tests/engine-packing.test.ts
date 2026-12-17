import { expect, test } from '@rstest/core';
import {
  type Compactor,
  createLayout,
  fastHorizontalCompactor,
  fastVerticalCompactor,
  type LayoutItem,
  transferItem,
  updateLayout,
  wrapCompactor,
} from '../src/components/BoardGrid/core';
import { displacedByPriority } from '../src/components/BoardGrid/reservations';
import { planTransfer } from '../src/components/BoardGrid/transfer';

test('custom packing gets automatic order only when every movable card is unpositioned', () => {
  const orders: boolean[] = [];
  const compactor: Compactor = (items, { autoOrder = false }) => {
    orders.push(autoOrder);
    return items;
  };
  const pin = { i: 'pin', static: true, x: 1, y: 0 };
  createLayout([pin, { i: 'card', x: 0, y: 0 }], { compactor });
  createLayout([pin, { i: 'card' }], { compactor });
  expect(orders).toEqual([false, true]);
});

// Intentionally direct pairwise reference for the interval-based engine.
function reference(items: LayoutItem[], horizontal: boolean) {
  const position = horizontal ? 'x' : 'y';
  const span = horizontal ? 'w' : 'h';
  const lane = horizontal ? 'y' : 'x';
  const width = horizontal ? 'h' : 'w';
  const placed = new Map<string, LayoutItem>();
  for (const item of [...items].sort((a, b) => a[position] - b[position])) {
    let edge = 0;
    for (const other of placed.values()) {
      if (
        item[lane] < other[lane] + other[width] &&
        other[lane] < item[lane] + item[width]
      )
        edge = Math.max(edge, other[position] + other[span]);
    }
    placed.set(
      item.i,
      item.static || item.isDraggable === false
        ? item
        : { ...item, [position]: edge },
    );
  }
  return items.map((item) => placed.get(item.i));
}

test('packing matches the pairwise reference for mixed spans, holes, locks and input orders', () => {
  let seed = 57;
  function random(limit: number) {
    seed = (seed * 16807) % 2147483647;
    return seed % limit;
  }
  for (let board = 0; board < 30; board++) {
    const cards: LayoutItem[] = [];
    for (let row = 0; row < 10; row++) {
      let x = random(5);
      for (let column = 0; column < 10; column++) {
        const w = random(12) + 1;
        cards.push({
          h: random(8) + 1,
          i: String(cards.length),
          isDraggable: random(10) !== 0,
          static: random(7) === 0,
          w,
          x,
          y: row * 11 + random(4),
        });
        x += w + random(4);
      }
    }
    for (let i = cards.length - 1; i > 0; i--) {
      const other = random(i + 1);
      [cards[i], cards[other]] = [cards[other], cards[i]];
    }
    for (const compactType of ['horizontal', 'vertical'] as const) {
      const compactor =
        compactType === 'horizontal'
          ? fastHorizontalCompactor
          : fastVerticalCompactor;
      const result = createLayout(cards, { cols: 160, compactType });
      expect(result).toEqual(reference(cards, compactType === 'horizontal'));
      expect(compactor(cards, { cols: 160 })).toEqual(result);
      expect(
        createLayout(cards, { cols: 160, compactor, compactType: null }),
      ).toEqual(result);
    }
  }
});

test('resizing an empty group keeps its child layout reference during compaction', () => {
  const items = createLayout([{ children: [], i: 'group', w: 1 }]);
  for (const compactor of [fastHorizontalCompactor, fastVerticalCompactor]) {
    const [group] = updateLayout(items, 'group', 1, 0, { compactor }, 'e');
    expect(group.w).toBe(2);
    expect(group.children).toBe(items[0].children);
  }
});

test('large dense boards compact in either direction while preserving render order', () => {
  const cards = Array.from({ length: 10000 }, (_, index) => ({
    h: 1,
    i: String(index),
    w: 2,
    x: (index % 10) * 3 + 1,
    y: Math.floor(index / 10) * 2 + 1,
  })).reverse();
  const columns = createLayout(cards, {
    cols: 30,
    compactor: fastHorizontalCompactor,
  });
  expect(
    columns.every(
      ({ i, x, y }, index) =>
        cards[index].i === i &&
        x === (Number(i) % 10) * 2 &&
        y === cards[index].y,
    ),
  ).toBe(true);
  const compact = createLayout(columns, {
    cols: 30,
    compactor: fastVerticalCompactor,
  });
  expect(
    compact.every(
      ({ i, x, y }, index) =>
        cards[index].i === i &&
        x === (Number(i) % 10) * 2 &&
        y === Math.floor(Number(i) / 10),
    ),
  ).toBe(true);
  expect(cards[0]).toMatchObject({ x: 28, y: 1999 });
});

test('boundary compression handles wide spans and out-of-order sparse coordinates', () => {
  const cols = Number.MAX_SAFE_INTEGER;
  const count = 10000;
  const input = Array.from({ length: count }, (_, index) => ({
    h: 1,
    i: String(index),
    w: cols - 2 * index,
    x: index,
    y: cols - 2 * count + 2 * index,
  })).reverse();
  const packed = createLayout(input, { cols, compactType: 'vertical' });
  expect(
    packed.every(({ x, y }, index) => y === count - index - 1 && x === y),
  ).toBe(true);
  const transposed = input.map(({ h, i, w, x, y }) => ({
    h: w,
    i,
    w: h,
    x: y,
    y: x,
  }));
  const horizontal = createLayout(transposed, {
    cols,
    compactType: 'horizontal',
  });
  expect(
    horizontal.every(({ x, y }, index) => x === count - index - 1 && x === y),
  ).toBe(true);
});

test('disjoint sparse columns pack independently until a card spans them all', () => {
  const cards = [
    { i: 'right', x: 200, y: 0, w: 100, h: 3 },
    { i: 'left', x: 0, y: 5, w: 75, h: 1 },
    { i: 'middle', x: 75, y: 8, w: 125, h: 2 },
    { i: 'wide', x: 0, y: 10, w: 300, h: 1 },
  ];
  const packed = fastVerticalCompactor(cards, { cols: 300 });
  expect(packed.map(({ y }) => y)).toEqual([0, 0, 0, 3]);
});

test('higher-priority pins displace cards crossing their edges but allow touching edges', () => {
  const lower = { h: 2, i: 'lower', w: 2, x: 0, y: 4 };
  const upper = { h: 1, i: 'upper', w: 1, x: 3, y: 1 };
  const cards = [
    { h: 5, i: 'tall', w: 2, x: 0, y: 0 },
    { h: 2, i: 'above', w: 1, x: 0, y: 2 },
    { h: 1, i: 'below', w: 2, x: 0, y: 6 },
    { h: 2, i: 'beside', w: 1, x: 2, y: 4 },
    { h: 1, i: 'wide', w: 2, x: 3, y: 1 },
  ];
  expect(displacedByPriority([[lower], [upper], cards])).toEqual(
    new Set(['tall', 'wide']),
  );
});

test('peers reserve space in reading order and displaced cards leave their cells free', () => {
  expect(displacedByPriority([[], [], []])).toEqual(new Set());
  const peers = [
    { h: 1, i: 'right', w: 3, x: 2, y: 1 },
    { h: 1, i: 'below', w: 2, x: 0, y: 2 },
    { h: 2, i: 'first', w: 2, x: 1, y: 1 },
    { h: 1, i: 'edge', w: 1, x: 3, y: 1 },
  ];
  const free = { h: 1, i: 'free', w: 1, x: 4, y: 1 };
  expect(displacedByPriority([[], peers, [free]])).toEqual(
    new Set(['right', 'below']),
  );
});

test('fitting measured cards preserves cell ratios and the sizes of cards awaiting placement', () => {
  const options = { cellSize: { height: 100, width: 100 }, cols: 10 };
  const aspectRatio = { pixels: 1 };
  const video = { aspectRatio, i: 'video', w: 3, x: 0, y: 0 };
  const pin = { i: 'pin', x: 0, y: 2 };
  const beside = { i: 'beside', x: 9, y: 1 };
  const cards = [
    video,
    pin,
    beside,
    { aspectRatio, i: 'column', w: 4, x: 4 },
    { aspectRatio, h: 3, i: 'row', y: 0 },
  ];
  expect(createLayout(cards, options)).toMatchObject([
    { ...video, h: 2 },
    pin,
    beside,
    { h: 4, w: 4, x: 4, y: 0 },
    { h: 3, w: 3, x: 1, y: 2 },
  ]);
  for (const fixed of [{ aspectRatio: 1 }, { h: 3 }, { minH: 3 }]) {
    expect(() => createLayout([{ ...video, ...fixed }, pin], options)).toThrow(
      RangeError,
    );
  }
});

test('a clipped automatic width determines the proportional height of a portrait card', () => {
  const [portrait] = createLayout(
    [
      { aspectRatio: { pixels: 0.25 }, i: 'portrait', x: 0, y: 0 },
      { h: 1, i: 'pin', w: 1, x: 3, y: 0 },
    ],
    { cellSize: { height: 100, width: 100 }, cols: 4, itemsPerRow: 1 },
  );
  expect(portrait).toMatchObject({ h: 12, w: 3 });
});

test('clipping a measured width leaves an unrelated height-limited portrait unchanged', () => {
  const cellSize = { height: 40, width: 40 };
  const portrait = { aspectRatio: { pixels: 0.25 }, i: 'portrait', x: 0, y: 0 };
  const video = { aspectRatio: { pixels: 1 }, h: 3, i: 'video', x: 3, y: 0 };
  const pin = { h: 1, i: 'pin', w: 1, x: 5, y: 0 };
  const grid = { cellSize, cols: 6, itemsPerRow: 2, rows: 9 };
  const [alone] = createLayout([portrait], grid);
  expect(alone).toMatchObject({ h: 9, w: 2 });
  const [clipped] = createLayout([video, pin], grid);
  expect(clipped).toEqual({ ...video, w: 2 });
  expect(createLayout([portrait, video, pin], grid)).toEqual([
    alone,
    clipped,
    pin,
  ]);
});

test('a portrait at minimum width can use all rows above its neighbor', () => {
  const [narrow] = createLayout(
    [
      { aspectRatio: { pixels: 1 / 6 }, i: 'portrait', x: 0, y: 0 },
      { h: 1, i: 'pin', w: 1, x: 0, y: 7 },
    ],
    { cellSize: { height: 40, width: 40 }, cols: 2, itemsPerRow: 1, rows: 8 },
  );
  expect(narrow).toMatchObject({ h: 7, w: 1 });
});

test('a wide measured card at minimum height keeps every free column up to the last pin', () => {
  const cols = Number.MAX_SAFE_INTEGER;
  const cellSize = { height: 23, width: 48 };
  const aspectRatio = { pixels: 3 };
  // At this scale converting the rounded height back to columns loses a cell.
  const minH = Math.round(
    (cols * cellSize.width) / aspectRatio.pixels / cellSize.height,
  );
  const [wide] = createLayout(
    [
      { aspectRatio, i: 'wide', minH, x: 0, y: 0 },
      { h: 1, i: 'pin', w: 1, x: cols - 1, y: 0 },
    ],
    { cellSize, cols, itemsPerRow: 1 },
  );
  expect(wide).toMatchObject({ h: minH, w: cols - 1 });
});

test('rejects intersecting explicit intervals before packing even when a gap could hide the conflict', () => {
  const input = [
    { h: 5, i: 'top', w: 10, x: 5, y: 10 },
    { h: 2, i: 'left', w: 5, x: 0, y: 12 },
    { h: 2, i: 'right', w: 4, x: 15, y: 12 },
    { h: 2, i: 'middle', w: 4, x: 8, y: 14 },
  ];
  for (const compactType of ['horizontal', 'vertical', null] as const) {
    expect(() => createLayout(input, { cols: 20, compactType })).toThrow(
      /Overlapping/,
    );
    expect(
      createLayout(input.slice(0, -1), { cols: 20, compactType }),
    ).toHaveLength(3);
  }
});

test('direct compactors return no positions for invalid or intersecting boxes', () => {
  const box = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  for (const compact of [fastHorizontalCompactor, fastVerticalCompactor]) {
    expect(compact([box, { ...box, i: 'b' }], { cols: 1 })).toEqual([]);
    expect(compact([{ ...box, x: -1 }], { cols: 1 })).toEqual([]);
  }
});

test('wrapping checks the height of every card joining a row', () => {
  const first = { h: 1, i: 'first', w: 1, x: 0, y: 0 };
  const tall = { ...first, h: 2, i: 'tall', x: 1 };
  const cards = [first, tall];
  expect(wrapCompactor(cards, { cols: 2, rows: 2 })).toEqual(cards);
  expect(wrapCompactor(cards, { cols: 2, rows: 1 })).toEqual([]);
});

test('fixed columns have independent searches even with blockers in reverse order', () => {
  const cards = createLayout([
    { i: 'a', x: 2 },
    { i: 'b', x: 1 },
    { i: 'c', x: 1 },
    { i: 'long', x: 1, y: 1, h: 3 },
    { i: 'short', x: 0, y: 0 },
  ]);
  expect(cards.map(({ y }) => y)).toEqual([0, 0, 4, 1, 0]);
});

test('wrap retains input order around pins when a small card could fill an earlier gap', () => {
  const cards = createLayout(
    [
      { i: 'first', w: 3 },
      { i: 'second', w: 4 },
      { i: 'third' },
      { i: 'tall', x: 0, y: 1, h: 3, static: true },
      { i: 'pin', x: 3, y: 0, static: true },
    ],
    { cols: 4, compactor: wrapCompactor },
  );
  expect(cards.map(({ y }) => y)).toEqual([0, 4, 5, 1, 0]);
  expect(wrapCompactor(cards, { cols: 4, rows: 5 })).toEqual([]);
});

test('wrap flows automatic widths in input order, advancing by the tallest item in each row', () => {
  const input = [
    { h: 2, i: 'first', w: 3 },
    { i: 'second', w: 2 },
    { h: 3, i: 'third' },
    { i: 'fourth', w: 2 },
  ];
  const options = { cols: 4, compactor: wrapCompactor };
  const items = createLayout(input, options);
  expect(items.map(({ x, y }) => [x, y])).toEqual([
    [0, 0],
    [0, 2],
    [2, 2],
    [0, 5],
  ]);
  expect(createLayout(items, options)).toEqual(items);
  expect(createLayout(input, { ...options, allowOverlap: true })).toEqual(
    createLayout(input, { cols: 4 }),
  );
  expect(() => createLayout(input, { ...options, rows: 5 })).toThrow(
    RangeError,
  );
});

test('wrap checks the row limit after flowing the cards, even when first fit needs an extra row', () => {
  const input = [
    { h: 2, i: 'a' },
    { i: 'b', w: 2 },
    { h: 2, i: 'c' },
    { h: 2, i: 'd', w: 2 },
  ];
  const options = { cols: 3, compactor: wrapCompactor };
  const wrapped = createLayout(input, { ...options, rows: 4 });
  expect(wrapped).toMatchObject([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 2 },
    { x: 1, y: 2 },
  ]);
  expect(wrapped).toEqual(createLayout(input, options));
  expect(() => createLayout(input, { ...options, rows: 3 })).toThrow(
    RangeError,
  );
  expect(() => createLayout(input, { cols: 3, rows: 4 })).toThrow(/No room/);
});

test('a bounded automatic card gets its initial slot on the wrapped row', () => {
  const input = [
    { h: 2, i: 'a' },
    { i: 'b', w: 2 },
    { i: 'c', isBounded: true },
  ];
  const options = { cols: 3, compactor: wrapCompactor };
  const items = createLayout(input, options);
  expect(items[2]).toMatchObject({ x: 0, y: 2 });
  expect(createLayout([items[0], ...input.slice(1)], options)).toEqual(items);
  expect(createLayout(input, { ...options, rows: 3 })).toEqual(items);
  expect(createLayout(items, options)).toEqual(items);
});

test('a resize may temporarily displace neighbors past the last row before wrapping', () => {
  const options = { cols: 3, compactor: wrapCompactor, rows: 2 };
  const items = createLayout(
    [{ i: 'a' }, { i: 'b' }, { i: 'c', isBounded: true, w: 2 }],
    options,
  );
  const resized = updateLayout(items, 'a', 1, 0, options, 'e');
  expect(resized).toMatchObject([
    { w: 2, x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
  ]);
  expect(
    updateLayout(items, 'a', 1, 0, { ...options, rows: undefined }, 'e'),
  ).toEqual(resized);
  expect(updateLayout(items, 'a', 1, 1, options, 'se')).toBe(items);
  expect(
    updateLayout(items, 'a', 1, 1, { ...options, rows: undefined }, 'se'),
  ).toBe(items);
  expect(
    updateLayout(items, 'a', 1, 0, { ...options, preventCollision: true }, 'e'),
  ).toBe(items);
});

test('a catalog insertion can wrap a displaced chain back into the available rows', () => {
  const options = { cols: 3, compactor: wrapCompactor, rows: 2 };
  const target = createLayout(
    [{ i: 'a' }, { i: 'b' }, { i: 'c', w: 2 }],
    options,
  );
  const source = createLayout([{ i: 'incoming', w: 2 }]);
  const plan = planTransfer(
    source,
    target,
    'incoming',
    {
      ...options,
      position: { x: 1, y: 0 },
    },
    { external: true },
  );
  expect(plan?.result).toMatchObject([
    { i: 'a', x: 0, y: 0 },
    { i: 'b', x: 0, y: 1 },
    { i: 'c', x: 1, y: 1 },
    { i: 'incoming', x: 1, y: 0 },
  ]);
});

test('wrap follows visual order after a drag and keeps the original array order and payload', () => {
  const payload = { children: 'widget' };
  const input = [
    { i: 'last', payload, x: 1, y: 3 },
    { i: 'first', x: 1, y: 0 },
    { i: 'middle', x: 0, y: 3 },
  ];
  const options = { cols: 2, compactor: wrapCompactor };
  const items = createLayout(input, options);
  expect(items).toMatchObject([
    { i: 'last', x: 0, y: 1 },
    { i: 'first', x: 0, y: 0 },
    { i: 'middle', x: 1, y: 0 },
  ]);
  const moved = updateLayout(items, 'first', 1, 0, options);
  expect(moved).toMatchObject([
    { i: 'last', x: 0, y: 1 },
    { i: 'first', x: 1, y: 0 },
    { i: 'middle', x: 0, y: 0 },
  ]);
  expect(moved[0].payload).toBe(payload);
  expect(createLayout(moved, options)).toEqual(moved);
  expect(createLayout(input, { ...options, allowOverlap: true })).toMatchObject(
    input,
  );
});

test('wrap skips locked rectangles without stepping through each occupied row', () => {
  // Leave exactly one safe row after the pin for the full-width card.
  const height = Number.MAX_SAFE_INTEGER - 2;
  const input = [
    { i: 'small' },
    { i: 'right', w: 2 },
    { i: 'full', w: 4 },
    { i: 'static', static: true, x: 1, y: 0 },
    { h: height, i: 'pin', isDraggable: false, x: 0, y: 1 },
  ];
  const items = createLayout(input, { cols: 4, compactor: wrapCompactor });
  expect(items).toMatchObject([
    { i: 'small', x: 0, y: 0 },
    { i: 'right', x: 2, y: 0 },
    { i: 'full', x: 0, y: height + 1 },
    input[3],
    input[4],
  ]);
});

test('wrap uses the local width on both sides of a transfer', () => {
  const options = { cols: 4, compactor: wrapCompactor };
  const children = createLayout([{ i: 'a' }, { i: 'b' }, { i: 'c', w: 2 }], {
    cols: 2,
  });
  const items = createLayout(
    [{ children, h: 2, i: 'group', w: 2 }, { i: 'sibling' }],
    options,
  );
  expect(items[0].children).toEqual(children);
  const moved = transferItem(items, 'b', { ...options, from: ['group'] });
  expect(moved).toMatchObject([
    {
      children: [
        { i: 'a', x: 0, y: 0 },
        { i: 'c', x: 0, y: 1 },
      ],
      i: 'group',
    },
    { i: 'sibling', x: 2, y: 0 },
    { i: 'b', x: 3, y: 0 },
  ]);
});

test('automatic transfer grows a group for a wrapped row even when first fit finds a hole', () => {
  const options = { cols: 6, compactor: wrapCompactor };
  const children = createLayout(
    [
      { h: 2, i: 'a' },
      { i: 'b', w: 2 },
    ],
    { cols: 3 },
  );
  const group = { children, h: 2, i: 'g', w: 3 };
  const items = createLayout([group, { i: 'c' }], options);
  const transfer = { ...options, autoPlace: true, to: ['g'] };
  const heights: (number | undefined)[] = [];
  const result = transferItem(items, 'c', {
    ...transfer,
    constrainPosition: (point, { rows }) => {
      heights.push(rows);
      return point;
    },
  });
  expect(heights).toEqual([3]);
  expect(result).toMatchObject([
    { children: [...children, { i: 'c', x: 0, y: 2 }], h: 3, i: 'g' },
  ]);
  expect(createLayout(result, options)).toEqual(result);
  expect(transferItem(items, 'c', { ...transfer, rows: 2 })).toBe(items);
  expect(items[0]).toMatchObject(group);
});

test('wrap vetoes a resize when the new row would overflow the grid or a bounded card', () => {
  for (const isBounded of [true, false]) {
    const options = { cols: 4, rows: isBounded ? undefined : 2 };
    const items = createLayout(
      [
        { i: 'left', w: 2 },
        { i: 'right', w: 2 },
        { i: 'below', isBounded },
      ],
      options,
    );
    // The resize itself fits. Only wrapping sends the bottom card past row two.
    expect(updateLayout(items, 'right', 0, 1, options, 's')[1].h).toBe(2);
    expect(
      updateLayout(
        items,
        'right',
        0,
        1,
        { ...options, compactor: wrapCompactor },
        's',
      ),
    ).toBe(items);
  }
});
