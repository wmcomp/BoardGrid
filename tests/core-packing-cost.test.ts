import { expect, test } from '@rstest/core';
import {
  fastVerticalCompactor,
  type LayoutItem,
} from '../src/components/BoardGrid/core';
import { compressEdges } from '../src/components/BoardGrid/packing';
import {
  displacedByPriority,
  fitPixelSpans,
} from '../src/components/BoardGrid/reservations';
import { readCounter } from './performance/metrics';

function trackCoordinates(items: LayoutItem[]) {
  const x = readCounter();
  const y = readCounter();
  const cards = items.map((item) => x.track(y.track(item, 'y'), 'x'));
  return { cards, x, y };
}

test('one dense row needs no sorting or extra pass to collect interval edges', () => {
  const count = 128;
  // Eight columns per card puts both the row width and total work at the
  // inclusive dense-grid limit. All positions are already final.
  const width = 8;
  const { cards, x, y } = trackCoordinates(
    Array.from({ length: count }, (_, i) => ({
      h: 1,
      i: String(i),
      w: width,
      x: i * width,
      y: 0,
    })),
  );
  const packed = fastVerticalCompactor(cards, { cols: count * width });
  // Validation, bounds and placement each need one pass. Allow one extra.
  expect(x.count()).toBeLessThanOrEqual(4 * count);
  expect(y.count()).toBeLessThanOrEqual(4 * count);
  expect(packed).toEqual(cards);
});

test('ordering shuffled rows at the dense limit uses a linear number of reads', () => {
  const count = 128;
  // An odd stride permutes every row exactly once. The last occupied row is
  // eight times the card count and is still eligible for counting sort.
  const rows = Array.from({ length: count }, (_, i) => (i * 53) % count);
  const { cards, y } = trackCoordinates(
    rows.map((row, i) => ({
      h: 1,
      i: String(i),
      w: 1,
      x: 0,
      y: (row + 1) * 8,
    })),
  );
  const packed = fastVerticalCompactor(cards, { cols: 1 });
  // Allow two passes for ordering and one to copy each moved card.
  expect(y.count()).toBeLessThanOrEqual(7 * count);
  expect(packed.map(({ y }) => y)).toEqual(rows);
});

test('repeated full-width cards share a single compressed interval', () => {
  const count = 256;
  const cols = count * 8;
  const { cards, x } = trackCoordinates(
    Array.from({ length: count }, (_, y) => ({
      h: 1,
      i: String(y),
      w: cols,
      x: 0,
      y,
    })),
  );
  const packed = fastVerticalCompactor(cards, { cols });
  // The dense buffer would fit, but scanning its entire width per card
  // would be quadratic. Compression collects each card's two endpoints.
  expect(x.count()).toBe(5 * count);
  expect(packed).toEqual(cards);
});

test('coordinate compression assigns one interval per consecutive pair of edges', () => {
  const far = Number.MAX_SAFE_INTEGER;
  for (const points of [
    [far, 0],
    [far, 10, 7, 0],
  ]) {
    const { offset, spans } = compressEdges(new Set(points));
    expect(spans).toBe(points.length - 1);
    expect(points.reverse().map(offset)).toEqual(points.map((_, i) => i));
  }
});

test('fixed dimensions reject an overlap without rechecking all positions', () => {
  const first = { h: 1, i: 'first', w: 2, x: 0, y: 0 };
  const inputs = [first, { ...first, i: 'second', x: 1 }];
  const { cards, x, y } = trackCoordinates(inputs);
  const fit = fitPixelSpans(inputs, cards, cards, { height: 40, width: 40 });
  expect(x.count() + y.count()).toBe(0);
  expect(fit).toBe(false);
});

test('fitting heights alone skips the horizontal expansion pass', () => {
  const video = { aspectRatio: { pixels: 1 }, i: 'video', w: 3, x: 0, y: 0 };
  const pin = { h: 1, i: 'pin', w: 3, x: 0, y: 2 };
  const { cards, x } = trackCoordinates([{ ...video, h: 3 }, pin]);
  const fit = fitPixelSpans([video, pin], cards, cards, {
    height: 40,
    width: 40,
  });
  // Three reads for the collision sweep, two pairs of edges for expansion.
  expect(x.count()).toBeLessThanOrEqual(8 * cards.length);
  expect(fit).toBe(true);
  expect(cards[0].h).toBe(2);
});

test('the highest priority group skips the lookup against earlier groups', () => {
  const { cards, x } = trackCoordinates(
    Array.from({ length: 64 }, (_, y) => ({
      h: 1,
      i: String(y),
      w: 2,
      x: 0,
      y,
    })),
  );
  const displaced = displacedByPriority([cards]);
  // One pair of edges each for boundary collection, lookup and reservation.
  expect(x.count()).toBeLessThanOrEqual(7 * cards.length);
  expect(displaced.size).toBe(0);
});
