import { compactorDirection, defaultColumns } from './constant.js';
import {
  constrainSize,
  lastFit,
  limits,
  ratioGeometry,
} from './constraints.js';
import { locked, validBox } from './packing.js';
import { type Compactor, type GridOptions, overlaps } from './policy.js';
import type { LayoutInput, LayoutItem } from './types.js';

type Box = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>;
type Obstacle = Box & { i?: string };

/** Test a proposed rectangle, ignoring the previous position of the same ID. */
export function getCollisions<T extends Obstacle>(
  items: readonly T[],
  candidate: Obstacle,
): T[] {
  return items.filter(
    (item) =>
      (candidate.i === undefined || item.i !== candidate.i) &&
      overlaps(item, candidate),
  );
}

/** Search in reading order starting at y. Supplying x fixes the column. */
export function findFreePosition(
  items: readonly Obstacle[],
  { i, w, h, x, y = 0 }: Pick<Box, 'w' | 'h'> & Partial<Obstacle>,
  {
    cols = defaultColumns,
    rows = Number.MAX_SAFE_INTEGER,
  }: Pick<GridOptions, 'cols' | 'rows'> = {},
) {
  const start = { h, w, x: x ?? 0, y };
  if (
    !Number.isSafeInteger(cols) ||
    cols < 1 ||
    !Number.isSafeInteger(rows) ||
    rows < 1 ||
    !validBox(start) ||
    !items.every(validBox)
  )
    throw new RangeError('Invalid search dimensions or position');
  if (start.x + w > cols) return null;
  const placed = items.filter((item) => i === undefined || i !== item.i);
  const free = placeFirstFree(
    start,
    placed.sort(byBottom),
    rows,
    x ?? cols - w,
  );
  return free && { x: free.x, y: free.y };
}

function byBottom(a: Box, b: Box) {
  return a.y + a.h - (b.y + b.h);
}

// The first obstacle ending below y lies in [start, start + span].
// Retain half the span on either branch. Array lengths fit in 32 unsigned bits.
function firstBelow(placed: Box[], y: number) {
  let start = 0;
  for (let span = placed.length; span; span >>>= 1) {
    const half = span >>> 1;
    const item = placed[start + half];
    if (item.y + item.h <= y) start += span - half;
  }
  return start;
}

function reserve(placed: Box[], item: Box) {
  const last = placed[placed.length - 1];
  if (!last || last.y + last.h <= item.y + item.h) placed.push(item);
  else placed.splice(firstBelow(placed, item.y + item.h), 0, item);
}

// Jump to obstacle edges, using the list ordered by bottom edge.
function placeFirstFree<T extends Box>(
  item: T,
  placed: Box[],
  rows: number,
  lastX = item.x,
  previous?: Box,
) {
  // Previously rejected positions stay occupied. Resume after the last
  // matching card, but check the entire width again on the next row.
  let y = previous?.y ?? item.y;
  let startX = previous ? previous.x + previous.w : item.x;
  let rowStart = firstBelow(placed, y);
  for (let nextY: number; y + item.h <= rows; y = nextY) {
    nextY = previous ? previous.y + 1 : Infinity;
    previous = undefined;
    let columnStart = rowStart;
    for (let x = startX, nextX: number; x <= lastX; x = nextX) {
      const box = { h: item.h, w: item.w, x, y };
      // Only skip obstacles to the left until the next row starts.
      while (
        columnStart < placed.length &&
        placed[columnStart].x + placed[columnStart].w <= x
      )
        columnStart++;
      let index = columnStart;
      while (index < placed.length && !overlaps(box, placed[index])) index++;
      const hit = placed[index];
      nextX = hit ? hit.x + hit.w : x;
      if (nextX <= x)
        return x === item.x && y === item.y ? item : { ...item, x, y };
      nextY = Math.min(nextY, hit.y + hit.h);
    }
    startX = item.x;
    while (
      rowStart < placed.length &&
      placed[rowStart].y + placed[rowStart].h <= nextY
    )
      rowStart++;
  }
  return null;
}

const wrapRows: Compactor = (
  items,
  { cols, rows: limit = Infinity, autoOrder },
) => {
  // Keep the search bound finite even when the compactor is called directly.
  const rows = Math.min(limit, Number.MAX_SAFE_INTEGER);
  const pins = items.filter(locked).sort(byBottom);
  const order = items.map((_, i) => i).filter((i) => !locked(items[i]));
  if (!autoOrder) {
    order.sort((a, b) => items[a].y - items[b].y || items[a].x - items[b].x);
  }
  const result = [...items];
  let x = 0;
  let y = 0;
  let bottom = 0;
  for (const index of order) {
    const item = items[index];
    const lastX = cols - item.w;
    const sameRow =
      x > 0 && x <= lastX && y + item.h <= rows
        ? placeFirstFree({ ...item, x, y }, pins, y + item.h, lastX)
        : null;
    const free =
      sameRow ??
      placeFirstFree({ ...item, x: 0, y: bottom }, pins, rows, lastX);
    if (!free) return [];
    result[index] = free;
    x = free.x + free.w;
    y = free.y;
    bottom = Math.max(bottom, y + free.h);
  }
  return result;
};

/**
 * Flow in reading order. Once a row has started, a card can only join it
 * at the same top edge or start a new row below its tallest neighbor.
 */
export const wrapCompactor: Compactor = Object.assign(wrapRows, {
  [compactorDirection]: 'wrap',
});

// Shrinking the longer side of a proportional card never increases its
// rounded shorter side. Probe only built-in geometry, then let the application
// approve or adjust the selected size once, outside the binary search.
export function fitProportionalCard<T extends object>(
  card: LayoutItem<T>,
  proposed: LayoutItem<T>,
  items: LayoutItem<T>[],
  grid: GridOptions & { cols: number },
  rows: number,
) {
  const ratio = ratioGeometry(card.aspectRatio, grid.cellSize);
  if (!ratio) return;
  const byWidth = ratio.stepRatio >= 1;
  const bounds = limits(card, proposed.w, Math.min(proposed.h, rows));
  const min = byWidth ? bounds.minW : bounds.minH;
  const max = byWidth ? bounds.maxW : bounds.maxH;
  const obstacles = [...items].sort(byBottom);
  const request = (side: number) =>
    byWidth ? { h: card.h, w: side } : { h: side, w: card.w };
  const best = lastFit(min - 1, max, (side) => {
    const size = constrainSize(card, items, request(side), bounds, {
      cellSize: grid.cellSize,
      cols: grid.cols,
      skipConstraints: true,
    });
    if (!size) return false;
    return !!placeFirstFree(
      { ...card, ...size, x: 0, y: 0 },
      obstacles,
      rows,
      grid.cols - size.w,
    );
  });
  if (best < min) return;
  const size = constrainSize(card, items, request(best), bounds, grid);
  if (size) return { ...card, ...size };
}

export function fillGaps<T extends object>(
  layout: LayoutItem<T>[],
  items: readonly LayoutInput<T>[],
  placed: LayoutItem<T>[],
  cols: number,
  rows: number,
) {
  if (placed.length === layout.length) return;
  placed.sort(byBottom);
  // One cursor per distinct search, independent of the number of grid cells.
  const cursors = new Map<string, Box>();
  for (const [index, card] of layout.entries()) {
    const { x, y } = items[index];
    if (x != null && y != null) continue;
    const key = `${card.w},${card.h},${x},${card.y}`;
    const free = placeFirstFree(
      card,
      placed,
      rows,
      x ?? cols - card.w,
      cursors.get(key),
    );
    if (!free) throw new RangeError(`No room for layout item: ${card.i}`);
    reserve(placed, free);
    cursors.set(key, free);
    layout[index] = free;
  }
}

/** Resolve a cascade top to bottom. Only the target, locks and displaced
 * cards can obstruct later cards. An unchanged earlier card in the same
 * columns already ends above their original row. */
export function pushDown<T extends object>(
  others: LayoutItem<T>[],
  target: LayoutItem<T>,
  maxRows: number,
  boundedRows: number,
) {
  const moved = new Map([[target.i, target]]);
  const placed = [target, ...others.filter(locked)].sort(byBottom);
  const cursors = new Map<string, number>();
  const pending: Box[] = [];
  let row: number | undefined;
  let left = target.x;
  let right = target.x + target.w;
  let bottom = target.y + target.h;
  others.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const item of others) {
    if (item.y >= bottom) break;
    if (locked(item) || item.x >= right || item.x + item.w <= left) continue;
    // Cards starting in the same row have disjoint columns. Reserve their
    // new positions in a batch once the next original row is reached.
    if (item.y !== row) {
      for (const card of pending) reserve(placed, card);
      pending.length = 0;
      row = item.y;
    }
    // In a long chain of equal cards all positions before the previous
    // placement have already been ruled out, even across a fixed obstacle.
    const key = `${item.x},${item.w},${item.h}`;
    const start = cursors.get(key) ?? item.y;
    const free = placeFirstFree(
      start > item.y ? { ...item, y: start } : item,
      placed,
      item.isBounded ? boundedRows : maxRows,
    );
    if (!free) return null;
    if (free === item) continue;
    pending.push(free);
    moved.set(item.i, free);
    cursors.set(key, free.y + free.h);
    left = Math.min(left, free.x);
    right = Math.max(right, free.x + free.w);
    bottom = Math.max(bottom, free.y + free.h);
  }
  return moved;
}
