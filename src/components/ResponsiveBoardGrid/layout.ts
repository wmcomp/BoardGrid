import type { PropsWithChildren } from 'react';
import {
  createLayout,
  type GridOptions,
  getCellSize,
  hasPixelRatio,
  type LayoutInput,
  type LayoutItem,
  ratioGeometry,
  ratioSize,
  wrapCompactor,
} from '../BoardGrid/index.js';
import { defaultBreakpoints, defaultCols, emptyLayout } from './constant.js';
import { pinned, placeProjected } from './repack.js';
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

type Projection = Pick<GridOptions, 'allowOverlap' | 'cellSize' | 'rows'> & {
  sourceCols: number;
  cols: number;
};

function project<T extends object>(
  items: LayoutItem<T>[],
  {
    sourceCols,
    cols,
    rows,
    allowOverlap,
    cellSize,
    inputs,
    autoWrap = false,
  }: Projection & { inputs?: readonly LayoutInput<T>[]; autoWrap?: boolean },
): LayoutItem<T>[] {
  if (sourceCols === cols) return items;
  const scale = (x: number) => Math.round((x / sourceCols) * cols);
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
      next.children = project(item.children, {
        allowOverlap,
        cellSize,
        cols: w,
        rows: maxH,
        sourceCols: item.w,
      });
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
  return allowOverlap
    ? createLayout(projected, { allowOverlap, cols, rows })
    : placeProjected(items, projected, { cols, rows }, autoWrap);
}

export function materializeLayout<T extends object>(
  source: readonly LayoutInput<T>[],
  {
    sourceCols,
    cols,
    itemsPerRow,
    rows,
    allowOverlap,
    cellSize,
    wrap = false,
  }: Projection & { itemsPerRow?: number; wrap?: boolean },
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
  return project(items, {
    allowOverlap,
    autoWrap,
    cellSize,
    cols,
    inputs: source,
    rows,
    sourceCols: from,
  });
}

/** Resolve the active breakpoint and its geometry without a DOM container. */
export function createResponsiveLayout<T extends object = PropsWithChildren>(
  options: ResponsiveLayoutOptions<T>,
) {
  const { breakpoint, cols, source, sourceCols, cellSize } =
    selectLayout(options);
  const layout = materializeLayout(source, {
    allowOverlap: options.allowOverlap,
    cellSize,
    cols,
    itemsPerRow: options.itemsPerRow,
    rows: options.rows,
    sourceCols,
  });
  return { breakpoint, cols, layout };
}
