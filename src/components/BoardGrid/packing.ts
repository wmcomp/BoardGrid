import type { CompactType, GridBox, LayoutItem } from './types.js';

export function locked(item: GridBox) {
  return item.static || item.isDraggable === false;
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

/**
 * A null direction validates the original positions without moving cards.
 * Each card contributes two cross-axis boundaries, independent of grid area.
 * Sorting and range operations take O(n log n) time and O(n) storage.
 */
export function sweep<T extends object>(
  items: LayoutItem<T>[],
  direction: CompactType,
) {
  if (!items.length) return items;
  const horizontal = direction === 'horizontal';
  const axis = horizontal ? 'x' : 'y';
  const size = horizontal ? 'w' : 'h';
  const cross = horizontal ? 'y' : 'x';
  const breadth = horizontal ? 'h' : 'w';
  const boundaries = new Set<number>();
  const order = items.map((item, index) => {
    boundaries.add(item[cross]);
    boundaries.add(item[cross] + item[breadth]);
    return index;
  });
  order.sort((a, b) => items[a][axis] - items[b][axis]);
  const edges = edgeIndex(boundaries);
  const result = direction ? [...items] : items;
  for (const index of order) {
    const item = items[index];
    const start = edges.offsets.get(item[cross]);
    const end = edges.offsets.get(item[cross] + item[breadth]);
    if (start === undefined || end === undefined || end <= start) return null;
    const limit = edges.query(start, end);
    if (limit > item[axis]) return null;
    const position = direction && !locked(item) ? limit : item[axis];
    if (position !== item[axis]) result[index] = { ...item, [axis]: position };
    edges.add(start, end, position + item[size]);
  }
  return result;
}
