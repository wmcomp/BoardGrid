import type { PropsWithChildren } from 'react';
import {
  createLayout,
  displacedByPriority,
  type LayoutInput,
  type LayoutItem,
} from '../BoardGrid/index.js';
import { defaultBreakpoints, defaultCols, emptyLayout } from './constant.js';
import type {
  GapMap,
  ResponsiveBoardGridProps,
  ResponsiveLayoutOptions,
} from './types.js';

export function isGapMap(gap: ResponsiveBoardGridProps['gap']): gap is GapMap {
  return typeof gap === 'object' && gap !== null && !Array.isArray(gap);
}

export function selectLayout<T extends object>({
  breakpoints = defaultBreakpoints,
  cols = defaultCols,
  layouts = {},
  initialWidth = defaultBreakpoints.lg,
  width = initialWidth,
}: ResponsiveLayoutOptions<T>) {
  if (!Number.isFinite(width) || width < 0)
    throw new RangeError('Invalid container width');
  const entries = Object.entries(breakpoints).sort((a, b) => a[1] - b[1]);
  if (!entries.length) throw new RangeError('Missing breakpoints');
  let active = 0;
  for (const [index, [name, threshold]] of entries.entries()) {
    if (
      !name ||
      !Number.isFinite(threshold) ||
      threshold < 0 ||
      entries[index - 1]?.[1] === threshold ||
      !Number.isSafeInteger(cols[name]) ||
      cols[name] < 1
    ) {
      throw new RangeError(`Invalid breakpoint or columns: ${name}`);
    }
    if (threshold <= width) active = index;
  }

  const breakpoint = entries[active][0];
  // Prefer the closest wider variant, then try narrower ones. An explicit
  // empty array is an independent, intentionally empty board.
  const candidates = [
    ...entries.slice(active),
    ...entries.slice(0, active).reverse(),
  ];
  for (const [name] of candidates) {
    if (!Object.prototype.propertyIsEnumerable.call(layouts, name)) continue;
    const source = layouts[name];
    if (source) {
      return {
        breakpoint,
        cols: cols[breakpoint],
        source,
        sourceCols: cols[name],
      };
    }
  }
  return {
    breakpoint,
    cols: cols[breakpoint],
    source: emptyLayout,
    sourceCols: cols[breakpoint],
  };
}

function minimumWidth<T extends object>(item: LayoutItem<T>): number {
  let width = Math.max(1, item.minW ?? 1);
  for (const child of item.children ?? []) {
    width = Math.max(width, minimumWidth(child));
  }
  return width;
}

function pinned<T extends object>(item: LayoutItem<T>) {
  return item.static || item.isDraggable === false;
}

function project<T extends object>(
  items: LayoutItem<T>[],
  from: number,
  cols: number,
  rows?: number,
  allowOverlap?: boolean,
): LayoutItem<T>[] {
  if (from === cols) return items;
  const scale = (x: number) => Math.round((x / from) * cols);
  const projected = items.map((item) => {
    const fixed = pinned(item);
    const left = fixed ? item.x : scale(item.x);
    const width =
      fixed || item.isResizable === false
        ? item.w
        : scale(item.x + item.w) - left;
    const min = minimumWidth(item);
    const w = Math.min(cols, item.maxW ?? cols, Math.max(min, width));
    if (min > w) throw new RangeError(`No room for layout item: ${item.i}`);
    const next = { ...item, w, x: Math.min(left, cols - w) };
    if (item.aspectRatio !== undefined && w !== item.w) {
      next.h = Math.max(
        1,
        item.minH ?? 1,
        Math.min(item.maxH ?? Infinity, Math.round(w / item.aspectRatio)),
      );
    }
    if (item.children && w !== item.w) {
      next.children = project(
        item.children,
        item.w,
        w,
        item.maxH,
        allowOverlap,
      );
      for (const child of next.children) {
        next.h = Math.max(next.h, child.y + child.h);
      }
    }
    return next;
  });

  // Rounding edges or enforcing a minimum width can introduce collisions.
  // Reserve pinned cards first, then let createLayout fill remaining holes
  // without changing the original render order.
  if (allowOverlap)
    return createLayout(projected, { allowOverlap, cols, rows });
  // Pins already inside the new grid have priority over clamped pins.
  const groups: LayoutItem<T>[][] = [[], [], []];
  for (const [index, item] of projected.entries()) {
    const rank = pinned(item) ? Number(item.x !== items[index].x) : 2;
    groups[rank].push(item);
  }
  const displaced = displacedByPriority(groups);
  const inputs = projected.map((item) =>
    displaced.has(item.i)
      ? { ...item, x: undefined, y: rows === undefined ? item.y : undefined }
      : item,
  );
  return createLayout(inputs, { allowOverlap, cols, rows });
}

export function materializeLayout<T extends object>(
  source: readonly LayoutInput<T>[],
  sourceCols: number,
  cols: number,
  itemsPerRow?: number,
  rows?: number,
  allowOverlap?: boolean,
) {
  // An automatic row has no authored horizontal geometry to interpolate.
  // Reflow it in input order, even if the old row held many more cards.
  const from = source.every(
    (item) =>
      item.x === undefined &&
      item.w === undefined &&
      !(item.h !== undefined && item.aspectRatio !== undefined) &&
      !item.children,
  )
    ? cols
    : sourceCols;
  const items = createLayout(source, {
    allowOverlap,
    cols: from,
    itemsPerRow:
      itemsPerRow !== undefined && Number.isSafeInteger(itemsPerRow)
        ? Math.min(itemsPerRow, from)
        : itemsPerRow,
    rows,
  });
  return project(items, from, cols, rows, allowOverlap);
}

/** Resolve the active breakpoint and its geometry without a DOM container. */
export function createResponsiveLayout<T extends object = PropsWithChildren>(
  options: ResponsiveLayoutOptions<T>,
) {
  const { breakpoint, cols, source, sourceCols } = selectLayout(options);
  const layout = materializeLayout(
    source,
    sourceCols,
    cols,
    options.itemsPerRow,
    options.rows,
    options.allowOverlap,
  );
  return { breakpoint, cols, layout };
}
