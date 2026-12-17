import { expect, test } from '@rstest/core';
import type { LayoutItem } from '../src/components/BoardGrid/core';
import {
  fillGaps,
  fitProportionalCard,
  pushDown,
} from '../src/components/BoardGrid/placement';
import { readCounter } from './performance/metrics';

function card(x: number, y: number, w = 1, h = 1) {
  return { h, i: `${x},${y}`, w, x, y };
}

test('fully positioned layouts skip the gap search without reading geometry', () => {
  const rows = readCounter();
  const items = [card(0, 1), card(0, 0)].map((item) => rows.track(item, 'y'));
  fillGaps(items, items, [...items], 1, 2);
  expect(rows.count()).toBe(0);
});

test('proportional fitting reads a linear number of columns in a reversed stack', () => {
  const count = 64;
  const columns = readCounter();
  const obstacles = Array.from({ length: count }, (_, y) =>
    columns.track(card(0, count - y - 1, 2), 'x'),
  );
  const square = { ...card(0, count + 1, 2, 2), aspectRatio: 1 };
  const fitted = fitProportionalCard(
    square,
    square,
    obstacles,
    { cols: 2 },
    count + 1,
  );
  // During a single search each full row can be discarded after crossing it.
  expect(columns.count()).toBeLessThanOrEqual(8 * count);
  expect(fitted).toMatchObject({ h: 1, w: 1 });
});

test('proportional fitting can use all 53 bits of a safe integer span', () => {
  const size = Number.MAX_SAFE_INTEGER;
  const square = { ...card(0, 0, size, size), aspectRatio: 1 };
  // Each bisection can inspect the edge of the wall, even when only the
  // last two columns of a nearly full-width card are blocked.
  const wall = readCounter(4 * 53).track(card(size - 2, 0, 2, size), 'x');
  const fitted = fitProportionalCard(
    square,
    square,
    [wall],
    { cols: size },
    size,
  );
  expect(fitted).toMatchObject({ h: size - 2, w: size - 2 });
});

test('a cascade skips adjacent columns and stops at the first unaffected row', () => {
  const heights = readCounter();
  const ids = readCounter();
  const target = { ...card(1, 1), i: 'target' };
  const others = [
    ids.track(card(1, 0), 'i'),
    heights.track(card(0, 1), 'h'),
    card(1, 1),
    heights.track(card(2, 1), 'h'),
    heights.track(card(1, 3), 'h'),
  ];
  const moved = pushDown(others, target, 4, 4);
  expect(heights.count()).toBe(0);
  // The card just above the target stays put and needs no map entry.
  expect(ids.count()).toBe(0);
  expect(moved?.size).toBe(2);
  expect(moved?.get('1,1')?.y).toBe(2);
});

test('equal cards resume below the previous displacement in a long column', () => {
  const count = 64;
  const heights = readCounter();
  const others = Array.from({ length: count }, (_, y) =>
    heights.track(card(0, y), 'h'),
  );
  const target = { ...card(0, 0), i: 'target' };
  const moved = pushDown(others, target, count + 1, count + 1);
  // After the first hit, a key lookup and a copy suffice for each card.
  expect(heights.count()).toBeLessThanOrEqual(3 * count);
  expect(moved?.size).toBe(count + 1);
  expect(moved?.get(`0,${count - 1}`)?.y).toBe(count);
});

test('disjoint cards on one row share the same obstacle list', () => {
  const width = 32;
  const outside = readCounter();
  const target = { ...card(0, 0, width), i: 'target' };
  const others = [
    ...Array.from({ length: width }, (_, x) => card(x, 0)),
    outside.track({ ...card(width, 0), static: true }, 'w'),
    { ...card(width, 2), static: true },
    outside.track({ ...card(width, 3), static: true }, 'h'),
  ];
  const moved = pushDown(others, target, 4, 4);
  // The side pin expires at the start of row 1. Only initial ordering needs
  // the height of the farthest pin until the entire row is processed.
  expect(outside.count()).toBeLessThanOrEqual(8);
  expect(moved?.size).toBe(width + 1);
});

test('reserving a row of increasing heights costs the same in either input order', () => {
  const width = 32;
  const row = Array.from({ length: width }, (_, x) => card(x, 0, 1, x + 1));
  function cost(items: LayoutItem[]) {
    const heights = readCounter();
    const target = heights.track({ ...card(0, 0, width), i: 'target' }, 'h');
    // Reaching the next row commits the preceding row to the obstacle list.
    const moved = pushDown(
      [...items, card(0, 1)],
      target,
      width + 2,
      width + 2,
    );
    expect(moved?.get('0,1')?.y).toBe(2);
    return heights.count();
  }
  expect(cost([...row].reverse())).toBe(cost(row));
});
