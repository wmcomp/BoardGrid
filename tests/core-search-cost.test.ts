import { expect, test } from '@rstest/core';
import {
  fastVerticalCompactor,
  findFreePosition,
  type LayoutItem,
  updateLayout,
  wrapCompactor,
} from '../src/components/BoardGrid/core';
import { fillGaps } from '../src/components/BoardGrid/placement';
import { readCounter } from './performance/metrics';

function cell(x: number, y: number) {
  return { h: 1, i: `${x},${y}`, w: 1, x, y };
}

test('first-free search visits each obstacle a bounded number of times along either axis', () => {
  const count = 64;
  for (const horizontal of [true, false]) {
    const columns = readCounter();
    const line = Array.from({ length: count }, (_, i) =>
      columns.track(horizontal ? cell(i, 0) : cell(0, i), 'x'),
    );
    const free = findFreePosition(
      line,
      { h: 1, w: 1 },
      {
        cols: horizontal ? count + 1 : 1,
      },
    );
    // Validation, cursor checks, intersection and the jump to the next edge.
    // Revisiting obstacles that end at the current edge breaks this budget.
    expect(columns.count()).toBeLessThanOrEqual(6 * count);
    expect(free).toEqual(horizontal ? { x: count, y: 0 } : { x: 0, y: count });
  }
});

test('a search starting below a full row reads its columns only for validation', () => {
  const columns = readCounter();
  const row = Array.from({ length: 32 }, (_, x) =>
    columns.track(cell(x, 0), 'x'),
  );
  const free = findFreePosition(
    row,
    { h: 1, w: 1, y: 1 },
    { cols: row.length },
  );
  expect(columns.count()).toBeLessThanOrEqual(row.length);
  expect(free).toEqual({ x: 0, y: 1 });
});

test('a resize cascade crosses a tall pin once for the entire column', () => {
  const count = 64;
  const column = Array.from({ length: count }, (_, y) => cell(0, y));
  // Only the initial collision check and the first displacement need the
  // pin's column. Its height must not change how often we read it.
  const pin = readCounter(16).track(
    { ...cell(0, count), h: 4096, static: true },
    'x',
  );
  const moved = updateLayout(
    [...column, pin],
    column[0].i,
    0,
    count - 1,
    { cols: 1 },
    's',
  );
  expect(moved[count]).toBe(pin);
  expect(moved[1].y).toBe(pin.y + pin.h);
  expect(moved[count - 1].y).toBe(pin.y + pin.h + count - 2);
});

test('a row with a shared bottom edge needs only one binary search per card', () => {
  const count = 128;
  const rows = readCounter();
  const layout = Array.from({ length: count }, (_, x) =>
    rows.track(cell(x, 0), 'y'),
  );
  const inputs = layout.map(({ i, x }) => ({ i, x }));
  const placed: LayoutItem[] = [];
  fillGaps(layout, inputs, placed, count, 1);
  // Allow six direct reads and a lookup of the first possible obstacle.
  // The new bottom is already last, so inserting it needs no second lookup.
  expect(rows.count()).toBeLessThanOrEqual(
    count * (6 + Math.ceil(Math.log2(count))),
  );
  expect(placed).toEqual(layout);
});

test('wrapping skips retries on the first row and after a row runs out of columns', () => {
  const rows = readCounter();
  const pin = rows.track({ ...cell(1, 0), static: true }, 'y');
  const wrapped = wrapCompactor([pin, cell(0, 0), { ...cell(0, 1), w: 2 }], {
    autoOrder: true,
    cols: 2,
  });
  // Each new row needs one lower-bound lookup in the single pinned column.
  expect(rows.count()).toBeLessThanOrEqual(2);
  expect(wrapped[2]).toMatchObject({ x: 0, y: 1 });

  const blocked = readCounter();
  const top = blocked.track({ ...cell(0, 0), static: true }, 'y');
  const result = wrapCompactor([top, cell(0, 1)], { autoOrder: true, cols: 1 });
  // No space on row zero. Inspect the pin once, then jump below it.
  expect(blocked.count()).toBeLessThanOrEqual(5);
  expect(result[1].y).toBe(1);
});

test('a short drag skips the full sweep, a long drag avoids a pairwise scan', () => {
  // At eight cards per column, 8 × 8 equals 16 × log2(16).
  for (const height of [8, 64]) {
    const reads = readCounter();
    const cards = Array.from({ length: height }, (_, y) => [
      cell(0, y),
      reads.track(cell(1, y), height === 8 ? 'y' : 'x'),
    ]).flat();
    const moved = updateLayout(cards, '0,0', 0, height - 1);
    // In a short drag the other column only contributes to the board height.
    // For a long drag the sweep handles the stationary column in linear passes.
    expect(reads.count()).toBeLessThanOrEqual((height === 8 ? 1 : 8) * height);
    expect(moved[0].y).toBe(height - 1);
  }
});

test('a horizontal drag into a gap skips reordering and comparing unchanged positions', () => {
  const rows = readCounter();
  const neighbors = Array.from({ length: 32 }, (_, y) =>
    rows.track(cell(2, y), 'y'),
  );
  const moved = updateLayout([...neighbors, cell(0, 0)], '0,0', 1, 0);
  // Only measuring the board height needs the rows in the other column.
  expect(rows.count()).toBeLessThanOrEqual(neighbors.length);
  expect(moved[neighbors.length].x).toBe(1);
});

test('unbounded vertical packing skips a second check of neighbor bounds', () => {
  const bounds = readCounter();
  const neighbor = bounds.track(
    { ...cell(2, 0), isBounded: false },
    'isBounded',
  );
  const moved = updateLayout([neighbor, cell(0, 0)], '0,0', 1, 0, {
    compactor: fastVerticalCompactor,
  });
  expect(bounds.count()).toBe(0);
  expect(moved[1].x).toBe(1);
});

test('identical cards reuse the last free slot across a column', () => {
  const count = 64;
  // Once the cursor has crossed the pin, later cards start below it.
  const rows = readCounter(16);
  const pin = rows.track({ ...cell(0, 0), h: 100 }, 'y');
  const cards = Array.from({ length: count }, (_, i) => ({
    ...cell(0, 0),
    i: String(i),
  }));
  const items = [pin, ...cards];
  fillGaps(
    items,
    [pin, ...cards.map(({ i }) => ({ i }))],
    [pin],
    1,
    100 + count,
  );
  expect(items.at(-1)?.y).toBe(100 + count - 1);
});
