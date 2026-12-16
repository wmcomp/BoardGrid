import { locked, sweep } from './packing.js';
import { pushDown } from './placement.js';
import {
  compactLayout,
  countRows,
  type GridOptions,
  isWrapCompactor,
  overlaps,
} from './policy.js';
import type { LayoutItem } from './types.js';

export type CollisionOptions = GridOptions & {
  /** During a widget gesture, groups must remain available as drop targets. */
  keepGroupTargets?: boolean;
};

/** Insert in the row, moving the intervening cards towards the vacated slot. */
function reorderHorizontally<T extends object>(
  others: LayoutItem<T>[],
  source: LayoutItem<T>,
  target: LayoutItem<T>,
) {
  const right = target.x > source.x;
  const row = others.filter(
    (item) =>
      item.y === source.y &&
      item.x < Math.max(source.x, target.x) + source.w &&
      item.x + item.w > Math.min(source.x, target.x),
  );
  if (!row.length || row.some(locked)) return null;
  row.sort((a, b) => (right ? b.x - a.x : a.x - b.x));
  const end = row[0];
  const x = right
    ? Math.max(target.x, end.x + end.w - target.w)
    : Math.min(target.x, end.x);
  const moved = new Map([[source.i, { ...target, x }]]);
  let edge = right ? x : x + target.w;
  for (const item of row) {
    const nextX = right
      ? Math.min(item.x, edge - item.w)
      : Math.max(item.x, edge);
    if (nextX !== item.x) moved.set(item.i, { ...item, x: nextX });
    edge = right ? nextX : nextX + item.w;
  }
  return moved;
}

/** Reorder on contact, then follow the pointer past the crossed cards. */
function reorderVertically<T extends object>(
  others: LayoutItem<T>[],
  source: LayoutItem<T>,
  target: LayoutItem<T>,
  keepGroupTargets: boolean,
) {
  const down = target.y > source.y;
  const path = {
    h: source.h + Math.abs(target.y - source.y),
    w: source.w,
    x: source.x,
    y: Math.min(source.y, target.y),
  };
  const moved = new Map<string, LayoutItem<T>>();
  let y = target.y;
  for (const item of others) {
    if (!overlaps(path, item)) continue;
    if (locked(item) || (keepGroupTargets && item.children && !source.children))
      return null;
    const nextY = down ? item.y - source.h : item.y + source.h;
    moved.set(item.i, { ...item, y: nextY });
    y = down ? Math.max(y, nextY + item.h) : Math.min(y, item.y);
  }
  moved.set(source.i, { ...target, y });
  return moved;
}

function reorder<T extends object>(
  others: LayoutItem<T>[],
  source: LayoutItem<T>,
  target: LayoutItem<T>,
  keepGroupTargets: boolean,
) {
  const moved =
    source.y === target.y
      ? reorderHorizontally(others, source, target)
      : source.x === target.x
        ? reorderVertically(others, source, target, keepGroupTargets)
        : null;
  if (!moved) return null;
  // Different card sizes can cause collisions outside the drag path.
  const stationary = others.filter((item) => !moved.has(item.i));
  // Keep a short drag linear. For long paths, validate all positions in one sweep.
  const count = others.length + 1;
  if (stationary.length * moved.size > count * Math.log2(count)) {
    return sweep([...stationary, ...moved.values()], null) ? moved : null;
  }
  for (const item of moved.values()) {
    if (stationary.some((other) => overlaps(item, other))) return null;
  }
  return moved;
}

// A wide chart cannot move into one of two smaller cards' slots alone.
// Exchange the adjacent rows (or columns) together, within their original
// rectangle. This works even when the grid has no spare rows.
function exchange<T extends object>(
  others: LayoutItem<T>[],
  source: LayoutItem<T>,
  target: LayoutItem<T>,
  hits: LayoutItem<T>[],
  keepGroupTargets: boolean,
) {
  const neighbor = hits[0];
  if (!neighbor) return null;
  const protectedGroup = (item: LayoutItem<T>) =>
    keepGroupTargets && !source.children && item.children;
  if (source.x !== target.x && source.y !== target.y) {
    // A diagonal drop has no single axis along which to shift a row.
    if (
      protectedGroup(neighbor) ||
      neighbor.x !== target.x ||
      neighbor.y !== target.y ||
      neighbor.w !== source.w ||
      neighbor.h !== source.h
    )
      return null;
    return new Map([
      [source.i, target],
      [neighbor.i, { ...neighbor, x: source.x, y: source.y }],
    ]);
  }

  const horizontal = source.y === target.y;
  const axis = horizontal ? 'x' : 'y';
  const size = horizontal ? 'w' : 'h';
  const cross = horizontal ? 'y' : 'x';
  const breadth = horizontal ? 'h' : 'w';
  const sign = target[axis] > source[axis] ? 1 : -1;
  const adjacent =
    sign > 0 ? source[axis] + source[size] : source[axis] - neighbor[size];
  if (Math.abs(target[axis] - source[axis]) > neighbor[size]) return null;
  let start = source[cross];
  let end = start + source[breadth];
  for (const item of hits) {
    if (item[axis] !== adjacent || item[size] !== neighbor[size]) return null;
    start = Math.min(start, item[cross]);
    end = Math.max(end, item[cross] + item[breadth]);
  }
  const moved = new Map<string, LayoutItem<T>>();
  function shift(item: LayoutItem<T>, distance: number) {
    moved.set(item.i, { ...item, [axis]: item[axis] + distance });
  }
  shift(source, sign * neighbor[size]);
  const first = Math.min(source[axis], adjacent);
  const last = first + source[size] + neighbor[size];
  for (const item of others) {
    if (
      item[cross] >= end ||
      item[cross] + item[breadth] <= start ||
      item[axis] >= last ||
      item[axis] + item[size] <= first
    )
      continue;
    // Never split a card across the edges of the exchanged rectangle.
    if (
      locked(item) ||
      protectedGroup(item) ||
      item[cross] < start ||
      item[cross] + item[breadth] > end
    )
      return null;
    if (item[axis] === source[axis] && item[size] === source[size])
      shift(item, sign * neighbor[size]);
    else if (item[axis] === adjacent && item[size] === neighbor[size])
      shift(item, -sign * source[size]);
    else return null;
  }
  return moved;
}

/** A new card has no vacated slot. Its neighbors can only move down. */
export function insertExternal<T extends object>(
  items: LayoutItem<T>[],
  card: LayoutItem<T>,
  options: GridOptions,
) {
  const pending = [...items, card];
  const result = resolveCollisions(
    pending,
    card,
    card,
    countRows(items),
    options,
    'insert',
  );
  return result === pending ? null : result;
}

export function resolveCollisions<T extends object>(
  items: LayoutItem<T>[],
  source: LayoutItem<T>,
  target: LayoutItem<T>,
  bottom: number,
  options: CollisionOptions,
  action: 'drag' | 'resize' | 'insert',
) {
  const {
    rows,
    preventCollision,
    allowOverlap,
    keepGroupTargets = false,
  } = options;
  if (allowOverlap)
    return items.map((item) => (item === source ? target : item));
  const others = items.filter((item) => item !== source);
  const hits = others.filter((item) => overlaps(item, target));
  if ((hits.length && preventCollision) || hits.some(locked)) return items;
  // Keep the vertical swap when the pointer reaches free space past the last card.
  const shifted =
    !preventCollision &&
    action === 'drag' &&
    (hits.length || source.x === target.x)
      ? (reorder(others, source, target, keepGroupTargets) ??
        exchange(others, source, target, hits, keepGroupTargets))
      : null;
  // A vertical collision chain only determines the reading order for wrap.
  // Its temporary rows must not reject an edit that fits after wrapping.
  const wrap = isWrapCompactor(options);
  const maxRows =
    rows ??
    (source.isBounded && action !== 'insert'
      ? bottom
      : Number.MAX_SAFE_INTEGER);
  const moved =
    shifted ??
    (hits.length
      ? pushDown(
          others,
          target,
          wrap ? Number.MAX_SAFE_INTEGER : maxRows,
          wrap ? Number.MAX_SAFE_INTEGER : (rows ?? bottom),
        )
      : new Map([[source.i, target]]));
  if (!moved) return items;
  const next = items.map((item) => moved.get(item.i) ?? item);
  const packed = compactLayout(next, options, rows ?? bottom);
  if (!packed) return items;
  if (
    options.compactor &&
    rows === undefined &&
    (source.isBounded || wrap) &&
    packed.some(
      (item) =>
        (source.isBounded || item.isBounded) && item.y + item.h > bottom,
    )
  )
    return items;
  // A drag into empty space may settle back at its original position.
  if (
    action === 'drag' &&
    packed !== next &&
    packed.every((item, i) => item.x === items[i].x && item.y === items[i].y)
  )
    return items;
  return packed;
}
