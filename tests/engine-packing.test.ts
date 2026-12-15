import { expect, test } from '@rstest/core';
import { createLayout, type LayoutItem } from '../src/components/BoardGrid';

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
      const result = createLayout(cards, { cols: 160, compactType });
      expect(result).toEqual(reference(cards, compactType === 'horizontal'));
    }
  }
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
