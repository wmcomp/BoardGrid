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

// Consecutive endpoints delimit one interval regardless of its physical width.
export function compressEdges(boundaries: Set<number>) {
  const offsets = new Map(
    [...boundaries].sort((a, b) => a - b).map((value, index) => [value, index]),
  );
  // Callers collect both endpoints of every interval before indexing them.
  const offset = (boundary: number) => offsets.get(boundary) as number;
  return { offset, spans: offsets.size - 1 };
}

// DataView checks both reads and writes against the backing buffer.
function edgeOffset(index: number) {
  return index * Float64Array.BYTES_PER_ELEMENT;
}

function edgeBuffer(length: number) {
  return new DataView(new ArrayBuffer(edgeOffset(length)));
}

// Store maximum edges over half-open intervals between adjacent coordinates.
// A partial query sees updates covering the whole node plus matching children.
// A full query can use the cached maximum including all descendants.
export function edgeIndex(boundaries: Set<number>) {
  const { offset, spans } = compressEdges(boundaries);
  const covered = edgeBuffer(4 * spans);
  const highest = edgeBuffer(4 * spans);

  function query(
    start: number,
    end: number,
    node = 1,
    from = 0,
    to = spans,
  ): number {
    const at = edgeOffset(node);
    if (start <= from && to <= end) return highest.getFloat64(at, true);
    const mid = Math.floor((from + to) / 2);
    return Math.max(
      covered.getFloat64(at, true),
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
    const at = edgeOffset(node);
    highest.setFloat64(at, Math.max(highest.getFloat64(at, true), edge), true);
    if (start <= from && to <= end) {
      covered.setFloat64(
        at,
        Math.max(covered.getFloat64(at, true), edge),
        true,
      );
      return;
    }
    const mid = Math.floor((from + to) / 2);
    if (start < mid) add(start, end, edge, 2 * node, from, mid);
    if (mid < end) add(start, end, edge, 2 * node + 1, mid, to);
  }

  return { add, offset, query };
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
  const starts = new Uint32Array(maximum + 1);
  for (const item of items) starts[position(item)]++;
  // Each bucket starts after the items counted so far. Fill it in input
  // order so ties stay stable.
  const order = new Uint32Array(items.length);
  let total = 0;
  for (let i = 0; total < order.length; i++)
    [starts[i], total] = [total, total + starts[i]];
  for (let i = 0; i < total; i++) order[starts[position(items[i])]++] = i;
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
  const edges = edgeBuffer(lanes);
  return {
    add(start: number, end: number, edge: number) {
      for (let i = start; i < end; i += Float64Array.BYTES_PER_ELEMENT)
        edges.setFloat64(i, edge, true);
    },
    offset: edgeOffset,
    query(start: number, end: number) {
      const stride = Float64Array.BYTES_PER_ELEMENT;
      let limit = edges.getFloat64(start, true);
      for (let i = start + stride; i < end; i += stride)
        limit = Math.max(limit, edges.getFloat64(i, true));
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
  const { add, offset, query } =
    lanes <= budget && work <= budget
      ? denseEdges(lanes)
      : sparseEdges(items, horizontal);
  const result = direction ? [...items] : undefined;
  for (let i = 0; i < items.length; i++) {
    const index = order?.[i] ?? i;
    const item = items[index];
    const first = horizontal ? item.y : item.x;
    const last = first + (horizontal ? item.h : item.w);
    const start = offset(first);
    const end = offset(last);
    const limit = query(start, end);
    const original = horizontal ? item.x : item.y;
    if (limit > original) return null;
    const position = direction && !locked(item) ? limit : original;
    if (result && position !== original)
      result[index] = horizontal
        ? { ...item, x: position }
        : { ...item, y: position };
    add(start, end, position + (horizontal ? item.w : item.h));
  }
  return result ?? items;
}
