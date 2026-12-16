import { expect, test } from '@rstest/core';
import {
  createLayout,
  fastHorizontalCompactor,
  fastVerticalCompactor,
  type LayoutItem,
  transferItem,
  updateLayout,
  wrapCompactor,
} from '../src/components/BoardGrid/core';
import { planTransfer } from '../src/components/BoardGrid/transfer';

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

test('boundary compression handles sparse coordinates, wide spans and many cards', () => {
  const cols = Number.MAX_SAFE_INTEGER;
  const count = 10000;
  const input = Array.from({ length: count }, (_, index) => ({
    h: 1,
    i: String(index),
    w: cols - 2 * index,
    x: index,
    y: cols - 2 * count + 2 * index,
  }));
  const packed = createLayout(input, { cols, compactType: 'vertical' });
  expect(
    packed.every((card, index) => card.y === index && card.x === index),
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
    horizontal.every((card, index) => card.x === index && card.y === index),
  ).toBe(true);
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
  const input = [
    { i: 'small' },
    { i: 'right', w: 2 },
    { i: 'full', w: 4 },
    { i: 'static', static: true, x: 1, y: 0 },
    { h: 1_000_000_000, i: 'pin', isDraggable: false, x: 0, y: 1 },
  ];
  const items = createLayout(input, { cols: 4, compactor: wrapCompactor });
  expect(items).toMatchObject([
    { i: 'small', x: 0, y: 0 },
    { i: 'right', x: 2, y: 0 },
    { i: 'full', x: 0, y: 1_000_000_001 },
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
