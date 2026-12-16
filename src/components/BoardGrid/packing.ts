import type { CompactType, GridBox } from './types.js';

export function locked(item: GridBox) {
  return item.static || item.isDraggable === false;
}

export function validBox({ x, y, w, h }: Pick<GridBox, 'x' | 'y' | 'w' | 'h'>) {
  return (
    x >= 0 &&
    y >= 0 &&
    w > 0 &&
    h > 0 &&
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    Number.isSafeInteger(w) &&
    Number.isSafeInteger(h) &&
    Number.isSafeInteger(x + w) &&
    Number.isSafeInteger(y + h)
  );
}

// Store maximum edges over half-open intervals between adjacent coordinates.
// A partial query sees updates covering the whole node plus matching children.
// A full query can use the cached maximum including all descendants.
export function edgeIndex(boundaries: Set<number>) {
  const offsets = new Map(
    [...boundaries].sort((a, b) => a - b).map((value, index) => [value, index]),
  );
  const spans = offsets.size - 1;
  const covered = new Float64Array(4 * spans);
  const highest = new Float64Array(4 * spans);

  function query(
    start: number,
    end: number,
    node = 1,
    from = 0,
    to = spans,
  ): number {
    if (start <= from && to <= end) return highest[node];
    const mid = Math.floor((from + to) / 2);
    return Math.max(
      covered[node],
      start < mid ? query(start, end, 2 * node, from, mid) : 0,
      mid < end ? query(start, end, 2 * node + 1, mid, to) : 0,
    );
  }

  function add(
    start: number,
    end: number,
    edge: number,
    node = 1,
    from = 0,
    to = spans,
  ) {
    highest[node] = Math.max(highest[node], edge);
    if (start <= from && to <= end) {
      covered[node] = Math.max(covered[node], edge);
      return;
    }
    const mid = Math.floor((from + to) / 2);
    if (start < mid) add(start, end, edge, 2 * node, from, mid);
    if (mid < end) add(start, end, edge, 2 * node + 1, mid, to);
  }

  return { add, offsets, query };
}

// Stable counting sort for dense coordinates. Sparse coordinates use the
// comparison sort so memory never grows with the area of the board.
function sweepOrder(
  items: readonly GridBox[],
  horizontal: boolean,
  maximum: number,
  budget: number,
) {
  const position = (item: GridBox) => (horizontal ? item.x : item.y);
  if (maximum > budget) {
    return items
      .map((_, i) => i)
      .sort((a, b) => position(items[a]) - position(items[b]));
  }
  const ends = new Uint32Array(maximum + 1);
  for (const item of items) ends[position(item)]++;
  for (let i = 1; i < ends.length; i++) ends[i] += ends[i - 1];
  const order = new Uint32Array(items.length);
  for (let i = items.length - 1; i >= 0; i--)
    order[--ends[position(items[i])]] = i;
  return order;
}

function sparseEdges(items: readonly GridBox[], horizontal: boolean) {
  const boundaries = new Set<number>();
  for (const item of items) {
    boundaries.add(horizontal ? item.y : item.x);
    boundaries.add(horizontal ? item.y + item.h : item.x + item.w);
  }
  return edgeIndex(boundaries);
}

function denseEdges(lanes: number) {
  const edges = new Float64Array(lanes);
  return {
    add(start: number, end: number, edge: number) {
      for (let i = start; i < end; i++) edges[i] = edge;
    },
    offsets: undefined,
    query(start: number, end: number) {
      let limit = 0;
      for (let i = start; i < end; i++) limit = Math.max(limit, edges[i]);
      return limit;
    },
  };
}

/**
 * Null validates the original positions without moving cards. A compact board
 * uses one edge per lane in O(n) time. For wide spans or sparse coordinates,
 * compressed intervals keep the worst case O(n log n) with O(n) storage.
 */
export function sweep<T extends GridBox>(
  items: T[],
  direction: null,
): T[] | null;
export function sweep<T extends GridBox>(
  items: readonly T[],
  direction: NonNullable<CompactType>,
): T[] | null;
export function sweep<T extends GridBox>(
  items: readonly T[],
  direction: CompactType,
) {
  if (!items.length) return items;
  const horizontal = direction === 'horizontal';
  let sorted = true;
  let maximum = 0;
  let lanes = 0;
  let work = 0;
  for (const item of items) {
    if (!validBox(item)) return null;
    const { x, y, w, h } = item;
    const position = horizontal ? x : y;
    if (position < maximum) sorted = false;
    maximum = Math.max(maximum, position);
    lanes = Math.max(lanes, horizontal ? y + h : x + w);
    work += horizontal ? h : w;
  }
  // Bound both the allocation and the total number of lane visits.
  const budget = Math.max(32, 8 * items.length);
  const order = sorted
    ? undefined
    : sweepOrder(items, horizontal, maximum, budget);
  const edges =
    lanes <= budget && work <= budget
      ? denseEdges(lanes)
      : sparseEdges(items, horizontal);
  const result = direction ? [...items] : undefined;
  for (let i = 0; i < items.length; i++) {
    const index = order?.[i] ?? i;
    const item = items[index];
    const first = horizontal ? item.y : item.x;
    const last = first + (horizontal ? item.h : item.w);
    const start = edges.offsets ? edges.offsets.get(first) : first;
    const end = edges.offsets ? edges.offsets.get(last) : last;
    if (start === undefined || end === undefined || end <= start) return null;
    const limit = edges.query(start, end);
    const original = horizontal ? item.x : item.y;
    if (limit > original) return null;
    const position = direction && !locked(item) ? limit : original;
    if (result && position !== original)
      result[index] = horizontal
        ? { ...item, x: position }
        : { ...item, y: position };
    edges.add(start, end, position + (horizontal ? item.w : item.h));
  }
  return result ?? items;
}
