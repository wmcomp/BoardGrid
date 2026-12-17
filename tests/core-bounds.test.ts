import { expect, test } from '@rstest/core';
import {
  lastFit,
  limits,
  ratioSize,
} from '../src/components/BoardGrid/constraints';
import {
  fastVerticalCompactor,
  findFreePosition,
} from '../src/components/BoardGrid/core';
import { readCounter } from './performance/metrics';

test('the board bounds a size search even without item maxima', () => {
  const card = { i: 'card' };
  expect(limits(card, 7, 5)).toEqual({ maxH: 5, maxW: 7, minH: 1, minW: 1 });
  expect(limits({ ...card, maxH: 3, maxW: 9 }, 7, 5)).toMatchObject({
    maxH: 3,
    maxW: 7,
  });
});

test('binary search probes only undecided values and finds every boundary', () => {
  // The lower endpoint is already accepted. Each answer settles one side
  // of the remaining interval, even if no further value fits.
  const low = 7;
  for (const high of [low - 1, low, low + 1, low + 10, low + 11]) {
    for (let end = low; end <= Math.max(low, high); end++) {
      let accepted = low;
      let rejected = high + 1;
      const result = lastFit(low, high, (value) => {
        expect(Number.isSafeInteger(value)).toBe(true);
        expect(value).toBeGreaterThan(accepted);
        expect(value).toBeLessThan(rejected);
        if (value <= end) accepted = value;
        else rejected = value;
        return value <= end;
      });
      expect(result).toBe(end);
    }
  }
});

test('a rejected width next to the inverse estimate needs no second probe', () => {
  const widths: number[] = [];
  const ratio = {
    heightFor(w: number) {
      widths.push(w);
      return w / 2;
    },
    stepRatio: 2,
    widthFor: (h: number) => h * 2,
  };
  const bounds = limits({ i: 'card' }, 7, 3);
  expect(ratioSize({ h: 1, w: 7 }, ratio, bounds, true)).toEqual({
    h: 3,
    w: 6,
  });
  expect(widths).toEqual([7]);
});

test('an obstacle ending on the search row is discarded exactly once', () => {
  const wall = readCounter(2).track({ h: 1, w: 1, x: 0, y: 0 }, 'h');
  // One read for validation and one to discard the obstacle. No further
  // intersection checks are needed when the candidate touches its bottom.
  expect(findFreePosition([wall], { h: 1, w: 1, y: 1 })).toEqual({
    x: 0,
    y: 1,
  });
});

test('dense packing stays within the row counts and column edges', () => {
  // Unsorted rows exercise counting sort. The wide card uses both outer
  // columns, including the last slot in the edge buffer.
  const cards = [
    { h: 1, i: 'wide', w: 2, x: 0, y: 2 },
    { h: 1, i: 'right', w: 1, x: 1, y: 0 },
  ];
  const packed = fastVerticalCompactor(cards, { cols: 2 });
  expect(packed.map(({ y }) => y)).toEqual([1, 0]);
});

test('sparse packing stays within both interval trees at either edge', () => {
  const cols = 10_000;
  const cards = [
    { h: 1, i: 'left', w: 1, x: 0, y: 1 },
    { h: 2, i: 'right', w: 1, x: cols - 1, y: 2 },
    { h: 1, i: 'inside', w: cols - 2, x: 1, y: 3 },
    { h: 1, i: 'wide', w: cols, x: 0, y: 5 },
  ];
  const packed = fastVerticalCompactor(cards, { cols });
  expect(packed.map(({ y }) => y)).toEqual([0, 0, 0, 2]);
});

test('size search retains the last two candidates at the safe integer limit', () => {
  const high = Number.MAX_SAFE_INTEGER;
  const probes: number[] = [];
  const result = lastFit(high - 2, high, (value) => {
    probes.push(value);
    return true;
  });
  expect(probes).toEqual([high - 1, high]);
  expect(result).toBe(high);
});

test('size search keeps the upper bits when the low word is zero or one', () => {
  // Including the fallback at zero gives 2^32 or 2^32 + 1 candidates.
  const boundary = 2 ** 32;
  for (const high of [boundary - 1, boundary]) {
    const probes: number[] = [];
    const result = lastFit(0, high, (value) => {
      probes.push(value);
      return value <= boundary - 1;
    });
    expect(probes[0]).toBe(boundary / 2);
    expect(result).toBe(boundary - 1);
  }
});
