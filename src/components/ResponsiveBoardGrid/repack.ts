import {
  createLayout,
  displacedByPriority,
  type LayoutInput,
  type LayoutItem,
  overlaps,
  wrapCompactor,
} from '../BoardGrid/index.js';
import { packingSearch } from './constant.js';

type GridSize = { cols: number; rows?: number };

export function pinned<T extends object>(item: LayoutInput<T>) {
  return item.static || item.isDraggable === false;
}

// On an open board, search from each displaced card's original row.
// A fixed board might only have space above that row.
function fill<T extends object>(
  cards: LayoutItem<T>[],
  displaced: Set<string>,
  grid: GridSize,
) {
  if (!displaced.size) return createLayout(cards, grid);
  const keepRow = grid.rows === undefined;
  const inputs = cards.map((item) =>
    displaced.has(item.i)
      ? { ...item, x: undefined, y: keepRow ? item.y : undefined }
      : item,
  );
  return createLayout(inputs, grid);
}

/** Reserve pins by priority while keeping cards in their original render order. */
export function placeProjected<T extends object>(
  source: LayoutItem<T>[],
  projected: LayoutItem<T>[],
  grid: GridSize,
  autoWrap: boolean,
) {
  const { cols, rows } = grid;
  const unchangedPins: LayoutItem<T>[] = [];
  const adjustedPins: LayoutItem<T>[] = [];
  const movable: LayoutItem<T>[] = [];
  for (const [index, item] of projected.entries()) {
    const original = source[index];
    if (!pinned(item)) movable.push(item);
    else if (
      item.x !== original.x ||
      item.y !== original.y ||
      item.w !== original.w ||
      item.h !== original.h
    )
      adjustedPins.push(item);
    else unchangedPins.push(item);
  }

  if (autoWrap) {
    // Only pins reserve coordinates. Wrapping consumes the original order.
    const displaced = displacedByPriority([unchangedPins, adjustedPins]);
    return createLayout(
      projected.map((item) =>
        pinned(item) && !displaced.has(item.i)
          ? item
          : { ...item, x: undefined, y: undefined },
      ),
      { ...grid, compactor: wrapCompactor },
    );
  }

  const displaced = displacedByPriority([unchangedPins, adjustedPins, movable]);
  if (adjustedPins.some((item) => displaced.has(item.i))) {
    // A clamped pin that hit another pin still takes precedence over every
    // movable card, including one that would otherwise keep its position.
    try {
      const pins = fill([...unchangedPins, ...adjustedPins], displaced, grid);
      const byId = new Map(pins.map((item) => [item.i, item]));
      return fill(
        projected.map((item) => byId.get(item.i) ?? item),
        displacedByPriority([pins, movable]),
        grid,
      );
    } catch (error) {
      if (rows === undefined || !(error instanceof RangeError)) throw error;
      // The first slot for a pin can split the only space for a wide card.
      // Retry with the original reservations before moving any more cards.
    }
  }
  try {
    return fill(projected, displaced, grid);
  } catch (error) {
    if (rows === undefined || !(error instanceof RangeError)) throw error;
    const free = new Set([...adjustedPins, ...movable].map((item) => item.i));
    const packed = repackFixed(source, projected, free, { cols, rows });
    if (packed) return packed;
    throw error;
  }
}

// Reserving a middle row can leave two gaps too short for a tall card.
// Retry in reading order, preserving unchanged pins whenever possible.
function repackFixed<T extends object>(
  source: LayoutItem<T>[],
  projected: LayoutItem<T>[],
  free: Set<string>,
  grid: Required<GridSize>,
) {
  const order = projected
    .map((_, index) => index)
    .sort(
      (a, b) =>
        Number(!!pinned(source[b])) - Number(!!pinned(source[a])) ||
        source[a].y - source[b].y ||
        source[a].x - source[b].x,
    );
  // Two short cards can fill the first row and leave no column for a
  // taller one. Try the tallest first before releasing unchanged pins.
  const tallFirst = [...order].sort(
    (a, b) =>
      projected[b].h - projected[a].h || projected[b].w - projected[a].w,
  );
  function retry(indices: number[]) {
    try {
      const packed = fill(
        indices.map((index) => projected[index]),
        free,
        grid,
      );
      const result = [...projected];
      for (const [i, index] of indices.entries()) result[index] = packed[i];
      return result;
    } catch (failure) {
      if (!(failure instanceof RangeError)) throw failure;
    }
  }
  const repack = () =>
    retry(order) ??
    retry(tallFirst) ??
    searchPositions(projected, tallFirst, free, grid);
  const packed = repack();
  if (packed || free.size === projected.length) return packed;
  for (const item of projected) free.add(item.i);
  return repack();
}

// A greedy pass cannot fit interlocking rectangles when an earlier card
// needs to leave a gap. Revisit those choices only on small, fixed boards.
function searchPositions<T extends object>(
  items: LayoutItem<T>[],
  order: number[],
  free: Set<string>,
  { cols, rows }: Required<GridSize>,
) {
  if (items.length > packingSearch.maxCards) return;
  if (items.reduce((area, item) => area + item.w * item.h, 0) > cols * rows)
    return;

  const placed = items.filter((item) => !free.has(item.i));
  const pending = order.filter((index) => free.has(items[index].i));
  const result = [...items];
  let attempts = 0;

  function place(depth: number): boolean {
    if (depth === pending.length) return true;
    const index = pending[depth];
    const card = { ...items[index] };
    for (card.y = 0; card.y <= rows - card.h; card.y++) {
      for (card.x = 0; card.x <= cols - card.w; card.x++) {
        if (++attempts > packingSearch.maxAttempts) return false;
        const hit = placed.find((other) => overlaps(card, other));
        if (hit) {
          // Every intervening position still intersects this obstacle.
          card.x = hit.x + hit.w - 1;
          continue;
        }
        result[index] = card;
        placed.push(card);
        if (place(depth + 1)) return true;
        placed.pop();
      }
    }
    return false;
  }

  return place(0) ? createLayout(result, { cols, rows }) : undefined;
}
