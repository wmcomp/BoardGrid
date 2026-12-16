import type { PropsWithChildren } from 'react';
import {
  createLayout,
  displacedByPriority,
  type GridCellSize,
  getCellSize,
  hasPixelRatio,
  type LayoutInput,
  type LayoutItem,
  ratioGeometry,
  ratioSize,
  wrapCompactor,
} from '../BoardGrid/index.js';
import { defaultBreakpoints, defaultCols, emptyLayout } from './constant.js';
import { searchPositions } from './repack.js';
import type { ResponsiveLayoutOptions, SpacingMap } from './types.js';

function isSpacingMap(
  value: ResponsiveLayoutOptions['gap'],
): value is SpacingMap {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveSpacing(
  value: ResponsiveLayoutOptions['gap'],
  breakpoint: string,
) {
  if (!isSpacingMap(value)) return value;
  return Object.prototype.propertyIsEnumerable.call(value, breakpoint)
    ? value[breakpoint]
    : undefined;
}

export function selectLayout<T extends object>({
  breakpoints = defaultBreakpoints,
  cols = defaultCols,
  layouts = {},
  initialWidth = defaultBreakpoints.lg,
  width = initialWidth,
  cellSize,
  collapsedGroupHeight,
  containerPadding,
  gap,
  rowHeight,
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
  const padding = resolveSpacing(containerPadding, breakpoint);
  const spacing = resolveSpacing(gap, breakpoint);
  const paddingX = typeof padding === 'number' ? padding : (padding?.[0] ?? 0);
  const grid = {
    cols: cols[breakpoint],
    containerPadding: padding,
    gap: spacing,
  };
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
      const measure =
        cellSize === undefined && width > 2 * paddingX && hasPixelRatio(source);
      return {
        ...grid,
        breakpoint,
        cellSize: measure
          ? getCellSize({ ...grid, collapsedGroupHeight, rowHeight, width })
          : cellSize,
        source,
        sourceCols: cols[name],
      };
    }
  }
  return {
    ...grid,
    breakpoint,
    cellSize,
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

function pinned<T extends object>(item: LayoutInput<T>) {
  return item.static || item.isDraggable === false;
}

function project<T extends object>(
  items: LayoutItem<T>[],
  from: number,
  cols: number,
  rows?: number,
  allowOverlap?: boolean,
  cellSize?: GridCellSize,
  inputs?: readonly LayoutInput<T>[],
  autoWrap = false,
): LayoutItem<T>[] {
  if (from === cols) return items;
  const scale = (x: number) => Math.round((x / from) * cols);
  const projected = items.map((item, index) => {
    const fixed = pinned(item);
    const left = fixed ? item.x : scale(item.x);
    const width =
      fixed || item.isResizable === false
        ? item.w
        : scale(item.x + item.w) - left;
    const minW = minimumWidth(item);
    const maxW = Math.min(cols, item.maxW ?? cols);
    const maxH =
      rows === undefined ? item.maxH : Math.min(item.maxH ?? rows, rows);
    if (minW > maxW) throw new RangeError(`No room for layout item: ${item.i}`);
    let w = Math.min(maxW, Math.max(minW, width));
    let h = item.h;
    const ratio = ratioGeometry(item.aspectRatio, cellSize);
    // Missing sides have no source geometry to scale. Derive them once,
    // in the active grid, even in a mix of automatic and positioned cards.
    const input = typeof item.aspectRatio === 'object' && inputs?.[index];
    if (ratio && input && input.w === undefined && input.h !== undefined) {
      w = Math.min(maxW, Math.max(minW, Math.round(ratio.widthFor(h))));
    } else if (ratio && input && input.h === undefined) {
      h = Math.min(
        maxH ?? Number.MAX_SAFE_INTEGER,
        Math.max(1, item.minH ?? 1, Math.round(ratio.heightFor(w))),
      );
    } else if (ratio && w !== item.w) {
      // Use the same rounded ratio limits as a horizontal resize. A height
      // limit can reduce the projected width before the group is reflowed.
      const size = ratioSize(
        { h, w },
        ratio,
        {
          maxH: maxH ?? Number.MAX_SAFE_INTEGER,
          maxW,
          minH: Math.max(1, item.minH ?? 1),
          minW,
        },
        true,
      );
      w = Math.min(maxW, Math.max(minW, size.w));
      if (w !== item.w) h = size.h;
    }
    const next = { ...item, h, w, x: Math.min(left, cols - w) };
    // A pixel ratio can shrink the height even when the width stayed
    // unchanged. Children still set the minimum height in that case.
    if (item.children) {
      next.children = project(
        item.children,
        item.w,
        w,
        maxH,
        allowOverlap,
        cellSize,
      );
      for (const child of next.children) {
        next.h = Math.max(next.h, child.y + child.h);
      }
    }
    // Ratios and stacked children can make a previously valid bottom row
    // overflow. Reserve the new rectangle after fitting it on both axes.
    if (rows !== undefined) {
      if (next.h > rows)
        throw new RangeError(`No room for layout item: ${item.i}`);
      next.y = Math.min(next.y, rows - next.h);
    }
    return next;
  });

  // Rounding edges or enforcing a minimum width can introduce collisions.
  // Reserve pinned cards first, then let createLayout fill remaining holes
  // without changing the original render order.
  if (allowOverlap)
    return createLayout(projected, { allowOverlap, cols, rows });
  // A pin whose original rectangle still fits takes precedence over a pin
  // moved or resized to fit the narrower grid and its reflowed children.
  const groups: LayoutItem<T>[][] = [[], [], []];
  for (const [index, item] of projected.entries()) {
    const original = items[index];
    const changed =
      item.x !== original.x ||
      item.y !== original.y ||
      item.w !== original.w ||
      item.h !== original.h;
    groups[pinned(item) ? Number(changed) : 2].push(item);
  }
  function fill(cards: LayoutItem<T>[], displaced: Set<string>) {
    const inputs = cards.map((item) =>
      displaced.has(item.i)
        ? { ...item, x: undefined, y: rows === undefined ? item.y : undefined }
        : item,
    );
    return createLayout(inputs, { cols, rows });
  }

  const displaced = displacedByPriority(groups);
  if (autoWrap) {
    // Project dimensions and pins, but do not turn first-fit coordinates
    // into authored positions. Wrapping must consume the original order.
    return createLayout(
      projected.map((item) =>
        pinned(item) && !displaced.has(item.i)
          ? item
          : { ...item, x: undefined, y: undefined },
      ),
      { cols, compactor: wrapCompactor, rows },
    );
  }
  if (groups[1].some((item) => displaced.has(item.i))) {
    // A clamped pin that hit another pin still takes precedence over every
    // movable card, including one that would otherwise keep its position.
    try {
      const pins = fill([...groups[0], ...groups[1]], displaced);
      const byId = new Map(pins.map((item) => [item.i, item]));
      return fill(
        projected.map((item) => byId.get(item.i) ?? item),
        displacedByPriority([pins, groups[2]]),
      );
    } catch (error) {
      if (rows === undefined || !(error instanceof RangeError)) throw error;
      // The first slot for a pin can split the only space for a wide card.
      // Retry with the original reservations before moving any more cards.
    }
  }
  try {
    return fill(projected, displaced);
  } catch (error) {
    if (rows === undefined || !(error instanceof RangeError)) throw error;
    // Reserving a middle row can leave two gaps too short for a tall card.
    // Retry in reading order, preserving unchanged pins whenever possible.
    const order = projected
      .map((_, index) => index)
      .sort(
        (a, b) =>
          Number(!!pinned(items[b])) - Number(!!pinned(items[a])) ||
          items[a].y - items[b].y ||
          items[a].x - items[b].x,
      );
    const free = new Set([...groups[1], ...groups[2]].map((item) => item.i));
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
      searchPositions(projected, tallFirst, free, cols, rows);
    const packed = repack();
    if (packed) return packed;
    if (groups[0].length) {
      for (const item of groups[0]) free.add(item.i);
      const unpinned = repack();
      if (unpinned) return unpinned;
    }
    throw error;
  }
}

export function materializeLayout<T extends object>(
  source: readonly LayoutInput<T>[],
  sourceCols: number,
  cols: number,
  itemsPerRow?: number,
  rows?: number,
  allowOverlap?: boolean,
  cellSize?: GridCellSize,
  wrap = false,
) {
  // An automatic row has no authored horizontal geometry to interpolate.
  // Reflow it in input order, even if the old row held many more cards.
  // Only a cell ratio implies a width in the source layout. A pixel-based
  // width depends on the active container and must not be scaled twice.
  const from = source.every(
    (item) =>
      item.x === undefined &&
      item.w === undefined &&
      !(item.h !== undefined && typeof item.aspectRatio === 'number') &&
      !item.children,
  )
    ? cols
    : sourceCols;
  const autoWrap =
    wrap &&
    source.every(
      (item) => pinned(item) || (item.x === undefined && item.y === undefined),
    );
  const items = createLayout(source, {
    allowOverlap,
    cellSize: from === cols ? cellSize : undefined,
    cols: from,
    compactor: autoWrap && from === cols ? wrapCompactor : undefined,
    itemsPerRow:
      itemsPerRow !== undefined && Number.isSafeInteger(itemsPerRow)
        ? Math.min(itemsPerRow, from)
        : itemsPerRow,
    // An intermediate row in the source grid may not exist after wrapping.
    rows: autoWrap && from !== cols ? undefined : rows,
  });
  return project(
    items,
    from,
    cols,
    rows,
    allowOverlap,
    cellSize,
    source,
    autoWrap,
  );
}

/** Resolve the active breakpoint and its geometry without a DOM container. */
export function createResponsiveLayout<T extends object = PropsWithChildren>(
  options: ResponsiveLayoutOptions<T>,
) {
  const { breakpoint, cols, source, sourceCols, cellSize } =
    selectLayout(options);
  const layout = materializeLayout(
    source,
    sourceCols,
    cols,
    options.itemsPerRow,
    options.rows,
    options.allowOverlap,
    cellSize,
  );
  return { breakpoint, cols, layout };
}
