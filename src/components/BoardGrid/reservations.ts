import {
  clamp,
  limits,
  type RatioGeometry,
  ratioGeometry,
  ratioSize,
} from './constraints.js';
import { edgeIndex, sweep } from './packing.js';
import type {
  GridBox,
  GridCellSize,
  LayoutInput,
  LayoutItem,
} from './types.js';

/** Check authored positions before filling gaps, fitting inferred spans if needed. */
export function validateReservations<T extends object>(
  inputs: readonly LayoutInput<T>[],
  layout: LayoutItem<T>[],
  placed: LayoutItem<T>[],
  cellSize?: GridCellSize,
) {
  if (
    placed.length > 1 &&
    !sweep(placed, null) &&
    !(cellSize && fitPixelSpans(inputs, layout, placed, cellSize))
  )
    throw new RangeError('Overlapping layout positions');
}

// Grow from the minimum rectangles toward the next occupied edge. Reversing
// the axis lets the same maximum-edge index find the nearest start ahead.
function expandSpans<T extends object>(
  placed: LayoutItem<T>[],
  desired: Map<LayoutItem<T>, number>,
  side: 'w' | 'h',
) {
  if (!desired.size) return;
  const axis = side === 'w' ? 'x' : 'y';
  const cross = side === 'w' ? 'y' : 'x';
  const span = side === 'w' ? 'h' : 'w';
  const boundaries = new Set<number>();
  let end = 0;
  for (const card of placed) {
    boundaries.add(card[cross]);
    boundaries.add(card[cross] + card[span]);
    end = Math.max(end, card[axis] + (desired.get(card) ?? card[side]));
  }
  const { offset, add, query } = edgeIndex(boundaries);
  const order = [...placed].sort((a, b) => b[axis] - a[axis]);
  for (const card of order) {
    const from = offset(card[cross]);
    const to = offset(card[cross] + card[span]);
    const edge = end - card[axis];
    const size = desired.get(card);
    if (size !== undefined) card[side] = Math.min(size, edge - query(from, to));
    add(from, to, edge);
  }
}

/** A new measurement may extend an inferred side into another authored card.
 * Only retry such collisions, keeping all coordinates and explicit sizes. */
export function fitPixelSpans<T extends object>(
  inputs: readonly LayoutInput<T>[],
  layout: LayoutItem<T>[],
  placed: LayoutItem<T>[],
  cellSize: GridCellSize,
) {
  const widths = new Map<LayoutItem<T>, number>();
  const heights = new Map<LayoutItem<T>, number>();
  for (const [index, input] of inputs.entries()) {
    if (
      typeof input.aspectRatio !== 'object' ||
      input.x == null ||
      input.y == null
    )
      continue;
    const card = layout[index];
    const { minW, minH } = limits(card, card.w, card.h);
    if (input.w === undefined && card.w > minW) {
      widths.set(card, card.w);
      card.w = minW;
    }
    if (input.h === undefined && card.h > minH) {
      heights.set(card, card.h);
      card.h = minH;
    }
  }
  if ((!widths.size && !heights.size) || !sweep(placed, null)) return false;
  expandSpans(placed, widths, 'w');
  expandSpans(placed, heights, 'h');
  // When neither side was supplied, use both available spans as limits.
  // A neighbor on the right can also reduce the required height, and vice versa.
  for (const [card, width] of widths) {
    const height = heights.get(card);
    if (height === undefined || (card.w === width && card.h === height))
      continue;
    // Only cards with a pixel ratio enter these maps, and cellSize is known.
    const ratio = ratioGeometry(card.aspectRatio, cellSize) as RatioGeometry;
    const bounds = limits(card, card.w, card.h);
    const size = ratioSize(card, ratio, bounds, true);
    card.w = clamp(size.w, bounds.minW, bounds.maxW);
    card.h = clamp(size.h, bounds.minH, bounds.maxH);
  }
  return true;
}

function occupancy(boundaries: Set<number>) {
  const { offset, add, query } = edgeIndex(boundaries);
  return {
    hits: (box: GridBox) => query(offset(box.x), offset(box.x + box.w)) > box.y,
    reserve: (box: GridBox) =>
      add(offset(box.x), offset(box.x + box.w), box.y + box.h),
  };
}

// For each priority, check higher-priority cards first, then sweep peers
// in reading order. Three priorities take O(n log n) time and O(n) space.
export function displacedByPriority(groups: readonly (readonly GridBox[])[]) {
  const displaced = new Set<string>();
  const reserved: GridBox[] = [];
  const boundaries = new Set<number>();
  for (const group of groups) {
    for (const item of group) {
      boundaries.add(item.x);
      boundaries.add(item.x + item.w);
    }
  }
  for (const group of groups) {
    if (!group.length) continue;
    if (reserved.length) {
      // A pin can start below the candidate's top. Include every pin
      // starting before the bottom and check how far down it reaches.
      const pins = occupancy(boundaries);
      reserved.sort((a, b) => a.y - b.y);
      const byBottom = [...group].sort((a, b) => a.y + a.h - (b.y + b.h));
      let cursor = 0;
      for (const item of byBottom) {
        while (cursor < reserved.length && reserved[cursor].y < item.y + item.h)
          pins.reserve(reserved[cursor++]);
        if (pins.hits(item)) displaced.add(item.i);
      }
    }

    const peers = occupancy(boundaries);
    const order = [...group].sort((a, b) => a.y - b.y || a.x - b.x);
    for (const item of order) {
      if (displaced.has(item.i)) continue;
      if (peers.hits(item)) displaced.add(item.i);
      else {
        peers.reserve(item);
        reserved.push(item);
      }
    }
  }
  return displaced;
}
