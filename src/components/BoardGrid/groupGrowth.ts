import { constrainSize, growthDelta, limits } from './constraints.js';
import { calculateLayout, countRows, type GridOptions } from './layout.js';
import {
  findGrid,
  type GridParent,
  type Path,
  rebuildLayout,
} from './layoutTree.js';
import { compactLayout } from './policy.js';
import type { LayoutItem } from './types.js';

// Transfers and local moves use the same resize handles, steps and collision
// rules as a manual resize of the owning group.
export function groupGrowth<T extends object>(
  parent: GridParent<T>,
  target: LayoutItem<T>[],
  options: GridOptions,
) {
  const group = parent.items[parent.index];
  if (group.static || group.isResizable === false) return;
  const handle = group.resizeHandles
    ? group.resizeHandles.find((side) => side.includes('s'))
    : 's';
  if (!handle) return;
  const step = group.snapStep ?? options.snapStep;
  return {
    // Only transfers need a ceiling for fitting proportional cards. Avoid
    // calling application constraints while probing this upper bound.
    maxHeight() {
      const bottom =
        parent.rows ??
        (group.isBounded ? countRows(target) : Number.MAX_SAFE_INTEGER);
      const width = handle.includes('w')
        ? group.x + group.w
        : parent.cols - group.x;
      const bounds = limits(group, width, bottom - group.y);
      const maximum = constrainSize(
        group,
        parent.items,
        { h: bounds.maxH, w: group.w },
        bounds,
        {
          cellSize: options.cellSize,
          cols: parent.cols,
          skipConstraints: true,
          snapStep: step,
        },
        handle,
      );
      return maximum?.h ?? group.h;
    },
    // A neighbor can block the requested growth while leaving some rows
    // usable. Probe snapped resizes without running application callbacks.
    // A proportional group can also grow sideways into a different column.
    reachableHeight(limit: number) {
      const probe = {
        allowOverlap: options.allowOverlap,
        boundedRows: parent.rows ?? countRows(target),
        cellSize: options.cellSize,
        cols: parent.cols,
        preventCollision: options.preventCollision,
        rows: parent.rows,
        skipConstraints: true,
        snapStep: step,
      };
      let height = group.h;
      while (height < limit) {
        const end = height + Math.ceil((limit - height) / 2);
        const { items } = calculateLayout(
          parent.items,
          parent.index,
          0,
          growthDelta(end - group.h, step),
          probe,
          handle,
        );
        if (items[parent.index].h >= end) height = end;
        else limit = end - 1;
      }
      return height;
    },
    resize(end: number, children?: LayoutItem<T>[]) {
      // A move has already resolved sibling collisions. Give the resize
      // solver and any child compactor the proposed positions.
      const items = children ? [...parent.items] : parent.items;
      if (children) items[parent.index] = { ...group, children };
      const nestedMove = !!children && !!parent.parent;
      const { compactor } = options;
      const { items: resized } = calculateLayout(
        items,
        parent.index,
        0,
        growthDelta(end - group.h, step),
        {
          ...options,
          boundedRows: parent.rows ?? countRows(target),
          cols: parent.cols,
          // A nested move can overflow into another level. Compact the
          // resized group now, but defer its parent until its size is known.
          compactor:
            nestedMove && compactor
              ? (cards, size) =>
                  size.rows === undefined ? cards : compactor(cards, size)
              : compactor,
          // A resize constraint sees the containing grid before its turn
          // to grow, including any unused rows in that grid.
          constraintRows: parent.rows,
          deferChildPacking: !children,
          rows: nestedMove ? undefined : parent.rows,
        },
        handle,
      );
      const result = resized[parent.index];
      if (result.h < end) return;
      if (
        children &&
        result.children?.some(
          (child) => child.isBounded && child.y + child.h > group.h,
        )
      )
        return;
      return resized;
    },
  };
}

/** Grow from the moved card outwards. No ancestor changes until every
 * resize and any resulting displacement fits the enclosing board. */
export function growGroupForMove<T extends object>(
  root: LayoutItem<T>[],
  path: Path,
  children: LayoutItem<T>[],
  options: GridOptions,
): LayoutItem<T>[] | undefined {
  let parent = findGrid(root, path, options)?.parent;
  if (!parent) return;
  let next = children;
  while (parent) {
    const group = parent.items[parent.index];
    const end = countRows(next);
    if (end <= group.h) {
      const packed = options.compactor
        ? compactLayout(next, { ...options, cols: group.w, rows: group.h })
        : next;
      return packed ? rebuildLayout(parent, packed) : undefined;
    }
    const resized = groupGrowth(parent, root, options)?.resize(end, next);
    if (!resized) return;
    next = resized;
    parent = parent.parent;
  }
  return next;
}
