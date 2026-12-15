import { locked, sweep } from './packing.js';
import { pushDown } from './placement.js';
import {
  compactLayout,
  countRows,
  type GridOptions,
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
      ? reorder(others, source, target, keepGroupTargets)
      : null;
  const maxRows =
    rows ??
    (source.isBounded && action !== 'insert'
      ? bottom
      : Number.MAX_SAFE_INTEGER);
  const moved =
    shifted ??
    (hits.length
      ? pushDown(others, target, maxRows, rows ?? bottom)
      : new Map([[source.i, target]]));
  if (!moved) return items;
  const next = items.map((item) => moved.get(item.i) ?? item);
  const packed = compactLayout(next, options, bottom);
  if (!packed) return items;
  if (
    options.compactor &&
    source.isBounded &&
    rows === undefined &&
    countRows(packed) > bottom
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
