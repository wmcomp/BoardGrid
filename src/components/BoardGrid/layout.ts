import type { PropsWithChildren } from 'react';
import { defaultColumns } from './constant.js';
import type { LayoutInput, LayoutItem, ResizeHandle } from './types.js';

export type GridOptions = {
  cols?: number;
  itemsPerRow?: number;
  rows?: number;
  /** Close empty rows above movable cards without changing their columns. */
  verticalCompact?: boolean;
};

type CalculationOptions = GridOptions & {
  /** Height of the grid before a transfer temporarily removed its source. */
  boundedRows?: number;
  /** During a widget gesture, groups must remain available as drop targets. */
  keepGroupTargets?: boolean;
};

export type LayoutChange<T extends object> = {
  dx: number;
  dy: number;
  items: LayoutItem<T>[];
};

type Box = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>;

export function countRows(items: readonly Box[]) {
  return items.reduce((end, item) => Math.max(end, item.y + item.h), 1);
}

export function sharesColumns(a: Box, b: Box) {
  return a.x < b.x + b.w && b.x < a.x + a.w;
}

function overlaps(a: Box, b: Box) {
  return sharesColumns(a, b) && a.y < b.y + b.h && b.y < a.y + a.h;
}

function limits<T extends object>(
  item: LayoutInput<T>,
  cols: number,
  rows: number,
) {
  let minW = Math.max(1, item.minW ?? 1);
  let minH = Math.max(1, item.minH ?? 1);
  for (const child of item.children ?? []) {
    minW = Math.max(minW, child.x + child.w);
    minH = Math.max(minH, child.y + child.h);
  }
  return {
    maxH: Math.min(rows, item.maxH ?? Infinity),
    maxW: Math.min(cols, item.maxW ?? Infinity),
    minH,
    minW,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

function byBottom(a: Box, b: Box) {
  return a.y + a.h - (b.y + b.h);
}

// Obstacles ending at or above the search row can never block this card.
function firstBelow(placed: Box[], y: number) {
  let low = 0;
  let high = placed.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (placed[mid].y + placed[mid].h <= y) low = mid + 1;
    else high = mid;
  }
  return low;
}

// Jump to obstacle edges, keeping the list ordered by bottom edge on insertion.
function placeFirstFree<T extends object>(
  item: LayoutItem<T>,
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
  while (y + item.h <= rows) {
    let nextY = startX === item.x ? Infinity : y + 1;
    let columnStart = rowStart;
    for (let x = startX; x <= lastX; ) {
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
      if (!hit) {
        const free = x === item.x && y === item.y ? item : { ...item, x, y };
        placed.splice(firstBelow(placed, y + item.h), 0, free);
        return free;
      }
      x = hit.x + hit.w;
      nextY = Math.min(nextY, hit.y + hit.h);
    }
    if (!Number.isFinite(nextY)) break;
    y = nextY;
    startX = item.x;
    while (
      rowStart < placed.length &&
      placed[rowStart].y + placed[rowStart].h <= y
    )
      rowStart++;
  }
  return null;
}

/** Reserve explicit positions first, then fill holes in input order. */
export function createLayout<T extends object = PropsWithChildren>(
  items: readonly LayoutInput<T>[],
  {
    cols = defaultColumns,
    itemsPerRow = cols,
    rows = Number.MAX_SAFE_INTEGER,
    verticalCompact = false,
  }: GridOptions = {},
): LayoutItem<T>[] {
  if (
    ![cols, rows, itemsPerRow].every((n) => Number.isSafeInteger(n) && n > 0) ||
    itemsPerRow > cols
  ) {
    throw new RangeError('Invalid grid dimensions or itemsPerRow');
  }
  const ids = new Set<string>();
  const placed: Box[] = [];
  const layout = items.map((item, index) => {
    if (typeof item.i !== 'string' || !item.i.length)
      throw new RangeError('Missing layout id');
    if (ids.has(item.i)) throw new RangeError(`Duplicate layout id: ${item.i}`);
    ids.add(item.i);
    if (
      [item.minW, item.minH, item.maxW, item.maxH].some(
        (value) => value !== undefined && !Number.isSafeInteger(value),
      )
    )
      throw new RangeError(`Invalid layout limits: ${item.i}`);
    const { minW, minH, maxW, maxH } = limits(item, cols, rows);
    const slotWidth =
      Math.floor(cols / itemsPerRow) +
      Number(index % itemsPerRow < cols % itemsPerRow);
    const { x = 0, y = 0, w = clamp(slotWidth, minW, maxW), h = minH } = item;
    if (
      ![x, y, w, h, minW, minH, maxW, maxH].every(Number.isSafeInteger) ||
      x < 0 ||
      y < 0 ||
      w < minW ||
      w > maxW ||
      h < minH ||
      h > maxH ||
      x + w > cols ||
      y + h > rows
    ) {
      throw new RangeError(`Invalid layout dimensions or position: ${item.i}`);
    }
    const card = { ...item, h, w, x, y };
    if (item.children) {
      const children = createLayout(item.children, {
        cols: w,
        rows: h,
        verticalCompact,
      });
      if (verticalCompact) card.children = children;
    }
    if (item.x != null && item.y != null) {
      if (placed.some((other) => overlaps(card, other))) {
        throw new RangeError(`Overlapping layout position: ${item.i}`);
      }
      placed.push(card);
    }
    return card;
  });
  if (placed.length !== layout.length) {
    placed.sort(byBottom);
    // One cursor per distinct search, independent of the number of grid cells.
    const cursors = new Map<string, Box>();
    for (const [index, card] of layout.entries()) {
      const { x, y } = items[index];
      if (x != null && y != null) continue;
      const key = `${card.w},${card.h},${x ?? '*'},${card.y}`;
      const free = placeFirstFree(
        card,
        placed,
        rows,
        x ?? cols - card.w,
        cursors.get(key),
      );
      if (!free) throw new RangeError(`No room for layout item: ${card.i}`);
      cursors.set(key, free);
      layout[index] = free;
    }
  }
  return verticalCompact ? compactVertically(layout) : layout;
}

function locked(item: { static?: boolean; isDraggable?: boolean }) {
  return item.static || item.isDraggable === false;
}

/** Stop at the bottom edge of the lowest card above any covered column. */
export function compactVertically<T extends object>(items: LayoutItem<T>[]) {
  const placed = new Map<string, LayoutItem<T>>();
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    let y = item.y;
    if (!locked(item)) {
      y = 0;
      for (const above of placed.values()) {
        if (sharesColumns(item, above)) y = Math.max(y, above.y + above.h);
      }
    }
    placed.set(item.i, y === item.y ? item : { ...item, y });
  }
  return items.map((item) => placed.get(item.i) ?? item);
}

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
  for (const item of moved.values()) {
    if (stationary.some((other) => overlaps(item, other))) return null;
  }
  return moved;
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
    !Number.isSafeInteger(cols) ||
    cols < source.x + source.w ||
    (rows !== undefined &&
      (!Number.isSafeInteger(rows) || rows < source.y + source.h)) ||
    !Number.isSafeInteger(dx) ||
    !Number.isSafeInteger(dy)
  )
    return unchanged;
  const bottom = options.boundedRows ?? countRows(items);
  const height = rows ?? (source.isBounded ? bottom : Number.MAX_SAFE_INTEGER);
  let { x, y, w, h } = source;
  if (!handle) {
    if (source.isDraggable === false) return unchanged;
    x = clamp(x + dx, 0, cols - w);
    y = clamp(y + dy, 0, height - h);
  } else {
    if (
      source.isResizable === false ||
      (source.resizeHandles && !source.resizeHandles.includes(handle))
    )
      return unchanged;
    const { minW, minH, maxW, maxH } = limits(source, cols, height);
    if (handle.includes('w')) {
      const right = x + w;
      w = clamp(w - dx, minW, Math.min(maxW, right));
      x = right - w;
    } else if (handle.includes('e')) {
      w = clamp(w + dx, minW, Math.min(maxW, cols - x));
    }
    if (handle.includes('n')) {
      const bottom = y + h;
      h = clamp(h - dy, minH, Math.min(maxH, bottom));
      y = bottom - h;
    } else if (handle.includes('s')) {
      h = clamp(h + dy, minH, Math.min(maxH, height - y));
    }
  }
  if (x === source.x && y === source.y && w === source.w && h === source.h)
    return unchanged;
  // Track the moving edge. The east and south edges leave x and y unchanged.
  const offsetX = handle?.includes('e') ? w - source.w : x - source.x;
  const offsetY = handle?.includes('s') ? h - source.h : y - source.y;
  // Within one resize gesture the original layout and handle are fixed.
  // Reaching the same limit again cannot change the collision chain.
  if (handle && previousResize?.dx === offsetX && previousResize.dy === offsetY)
    return previousResize;
  const target = { ...source, h, w, x, y };
  return {
    dx: offsetX,
    dy: offsetY,
    items: resolveCollisions(items, source, target, bottom, options, handle),
  };
}

function resolveCollisions<T extends object>(
  items: LayoutItem<T>[],
  source: LayoutItem<T>,
  target: LayoutItem<T>,
  bottom: number,
  { rows, verticalCompact, keepGroupTargets = false }: CalculationOptions,
  handle?: ResizeHandle,
) {
  const others = items.filter((item) => item !== source);
  const hits = others.filter((item) => overlaps(item, target));
  if (hits.some(locked)) return items;
  // Keep the vertical swap when the pointer reaches free space past the last card.
  const shifted =
    !handle && (hits.length || source.x === target.x)
      ? reorder(others, source, target, keepGroupTargets)
      : null;
  const moved = shifted ?? new Map([[source.i, target]]);
  if (hits.length && !shifted) {
    // Resolve chains from top to bottom. Any failure cancels the entire edit.
    const placed = [target, ...others.filter(locked)].sort(byBottom);
    others.sort((a, b) => a.y - b.y || a.x - b.x);
    for (const item of others) {
      if (locked(item)) continue;
      const free = placeFirstFree(
        item,
        placed,
        rows ??
          (source.isBounded || item.isBounded
            ? bottom
            : Number.MAX_SAFE_INTEGER),
      );
      if (!free) return items;
      if (free !== item) moved.set(item.i, free);
    }
  }
  const next = items.map((item) => moved.get(item.i) ?? item);
  if (!verticalCompact) return next;
  const packed = compactVertically(next);
  // A vertical drag into empty space can settle back at its starting position.
  if (
    !handle &&
    target.x === source.x &&
    packed.every((item, i) => item.y === items[i].y)
  )
    return items;
  return packed;
}
