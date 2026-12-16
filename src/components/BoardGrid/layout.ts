import type { PropsWithChildren } from 'react';
import { type CollisionOptions, resolveCollisions } from './collisions.js';
import { defaultColumns, directions } from './constant.js';
import {
  clamp,
  constrainPosition,
  constrainSize,
  limits,
  ratioSize,
  validConstraints,
} from './constraints.js';
import { sweep } from './packing.js';
import { fillGaps } from './placement.js';
import {
  compactLayout,
  countRows,
  type GridOptions,
  getCompactType,
  validPolicy,
} from './policy.js';
import type { LayoutInput, LayoutItem, ResizeHandle } from './types.js';

export { insertExternal } from './collisions.js';
export {
  type Compactor,
  type ConstraintContext,
  countRows,
  type GridOptions,
  getCompactType,
  type LayoutPolicy,
  type PositionConstraint,
  type SizeConstraint,
  sharesColumns,
  sharesRows,
} from './policy.js';
export type { CompactType, GridBox, SnapStep } from './types.js';

type CalculationOptions = CollisionOptions & {
  /** Height of the grid before a transfer temporarily removed its source. */
  boundedRows?: number;
  /** A transfer packs the destination only after placing the incoming card. */
  deferChildPacking?: boolean;
};

export type LayoutChange<T extends object> = {
  dx: number;
  dy: number;
  items: LayoutItem<T>[];
};

/** Resolve one slot's size before choosing a position or packing the grid. */
export function normalizeItem<T extends object>(
  item: LayoutInput<T>,
  index: number,
  {
    cols,
    itemsPerRow = cols,
    rows = Number.MAX_SAFE_INTEGER,
  }: GridOptions & { cols: number },
): LayoutItem<T> {
  if (typeof item.i !== 'string' || !item.i.length)
    throw new RangeError('Missing layout id');
  if (!validConstraints(item))
    throw new RangeError(`Invalid layout limits: ${item.i}`);
  const bounds = limits(item, cols, rows);
  const { minW, minH, maxW, maxH } = bounds;
  const slotWidth =
    Math.floor(cols / itemsPerRow) +
    Number(index % itemsPerRow < cols % itemsPerRow);
  const { aspectRatio } = item;
  let { w = clamp(slotWidth, minW, maxW), h = minH } = item;
  if (aspectRatio !== undefined) {
    if (item.w === undefined && item.h === undefined) {
      ({ w, h } = ratioSize({ h, w }, aspectRatio, bounds, true));
    } else if (item.w === undefined) {
      w = Math.max(1, Math.round(h * aspectRatio));
    } else if (item.h === undefined) {
      h = Math.max(1, Math.round(w / aspectRatio));
    }
  }
  if (
    ![w, h, minW, minH, maxW, maxH].every(Number.isSafeInteger) ||
    w < minW ||
    w > maxW ||
    h < minH ||
    h > maxH
  ) {
    throw new RangeError(`Invalid layout dimensions or position: ${item.i}`);
  }
  return { ...item, h, w, x: 0, y: 0 };
}

/** Reserve explicit positions first, then fill holes in input order. */
export function createLayout<T extends object = PropsWithChildren>(
  items: readonly LayoutInput<T>[],
  options: GridOptions = {},
): LayoutItem<T>[] {
  return buildLayout(items, options);
}

/** A transfer retains the receiving grid's original height for bounded cards. */
export function buildLayout<T extends object>(
  items: readonly LayoutInput<T>[],
  options: GridOptions,
  boundedRows?: number,
): LayoutItem<T>[] {
  const {
    cols = defaultColumns,
    itemsPerRow = cols,
    rows = Number.MAX_SAFE_INTEGER,
    ...policy
  } = options;
  if (!validPolicy(policy)) throw new RangeError('Invalid layout policy');
  if (
    ![cols, rows, itemsPerRow].every((n) => Number.isSafeInteger(n) && n > 0) ||
    itemsPerRow > cols
  ) {
    throw new RangeError('Invalid grid dimensions or itemsPerRow');
  }
  const dimensions = { cols, itemsPerRow, rows };
  const ids = new Set<string>();
  const placed: LayoutItem<T>[] = [];
  const layout = items.map((item, index) => {
    if (ids.has(item.i)) throw new RangeError(`Duplicate layout id: ${item.i}`);
    ids.add(item.i);
    const card = normalizeItem(item, index, dimensions);
    const { w, h } = card;
    const { x = 0, y = 0 } = item;
    if (
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      x < 0 ||
      y < 0 ||
      x + w > cols ||
      y + h > rows
    )
      throw new RangeError(`Invalid layout dimensions or position: ${item.i}`);
    card.x = x;
    card.y = y;
    if (item.children) {
      const children = createLayout(item.children, {
        cols: w,
        rows: h,
        ...policy,
      });
      if (getCompactType(policy) || (policy.compactor && !policy.allowOverlap))
        card.children = children;
    }
    if (item.x != null && item.y != null) placed.push(card);
    return card;
  });
  if (!policy.allowOverlap && placed.length > 1 && !sweep(placed, null))
    throw new RangeError('Overlapping layout positions');
  fillGaps(layout, items, placed, cols, rows);
  const packed = compactLayout(layout, options, boundedRows);
  if (!packed) throw new RangeError('Invalid compactor result');
  return packed;
}

/** Deltas are in grid cells, measured from the start of the interaction. */
export function updateLayout<T extends object>(
  items: LayoutItem<T>[],
  id: string,
  dx: number,
  dy: number,
  options: GridOptions = {},
  handle?: ResizeHandle,
): LayoutItem<T>[] {
  const index = items.findIndex((item) => item.i === id);
  return calculateLayout(items, index, dx, dy, options, handle).items;
}

/** Keep the clamped target offset separate from the position after collisions. */
export function calculateLayout<T extends object>(
  items: LayoutItem<T>[],
  index: number,
  dx: number,
  dy: number,
  options: CalculationOptions,
  handle?: ResizeHandle,
  previousResize?: LayoutChange<T>,
): LayoutChange<T> {
  const { cols = defaultColumns, rows } = options;
  const source = items[index];
  const unchanged = { dx: 0, dy: 0, items };
  if (
    !source ||
    source.static ||
    !validPolicy(options) ||
    !validConstraints(source) ||
    cols < source.x + source.w ||
    (rows !== undefined && rows < source.y + source.h) ||
    (handle !== undefined && !directions.includes(handle)) ||
    !Number.isSafeInteger(dx) ||
    !Number.isSafeInteger(dy)
  )
    return unchanged;
  const bottom = options.boundedRows ?? countRows(items);
  const height = rows ?? (source.isBounded ? bottom : Number.MAX_SAFE_INTEGER);
  const grid = {
    ...options,
    cols,
    rows: rows ?? (source.isBounded ? bottom : undefined),
  };
  let { x, y, w, h } = source;
  // Preserve clamped raw deltas for keyboard input. Several single-cell
  // presses may add up to one step or cross a rejected position.
  const change = { dx: 0, dy: 0, items };
  if (!handle) {
    if (source.isDraggable === false) return unchanged;
    x = clamp(x + dx, 0, cols - w);
    y = clamp(y + dy, 0, height - h);
    if (x === source.x && y === source.y) return unchanged;
    change.dx = x - source.x;
    change.dy = y - source.y;
    const position = constrainPosition(source, items, { x, y }, grid);
    if (!position) return change;
    ({ x, y } = position);
  } else {
    if (
      source.isResizable === false ||
      (source.resizeHandles && !source.resizeHandles.includes(handle))
    )
      return unchanged;
    const west = handle.includes('w');
    const north = handle.includes('n');
    const bounds = limits(
      source,
      west ? x + w : cols - x,
      north ? y + h : height - y,
    );
    const { minW, minH, maxW, maxH } = bounds;
    if (west || handle.includes('e'))
      w = clamp(w + (west ? -dx : dx), minW, maxW);
    if (north || handle.includes('s'))
      h = clamp(h + (north ? -dy : dy), minH, maxH);
    if (w === source.w && h === source.h) return unchanged;
    change.dx = west ? source.w - w : w - source.w;
    change.dy = north ? source.h - h : h - source.h;
    // Reaching the same limit again cannot change the collision chain.
    if (previousResize?.dx === change.dx && previousResize.dy === change.dy)
      return previousResize;
    const size = constrainSize(source, items, { h, w }, bounds, grid, handle);
    if (!size) return change;
    ({ w, h } = size);
    if (west) x = source.x + source.w - w;
    if (north) y = source.y + source.h - h;
  }
  if (x === source.x && y === source.y && w === source.w && h === source.h)
    return change;
  const target = { ...source, h, w, x, y };
  if (
    handle &&
    source.children &&
    options.compactor &&
    !options.allowOverlap &&
    !options.deferChildPacking
  ) {
    const children = compactLayout(source.children, {
      ...options,
      cols: w,
      rows: h,
    });
    if (!children) return change;
    target.children = children;
  }
  change.items = resolveCollisions(
    items,
    source,
    target,
    bottom,
    options,
    handle ? 'resize' : 'drag',
  );
  return change;
}
