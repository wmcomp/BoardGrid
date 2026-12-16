import { compactorDirection, defaultColumns } from './constant.js';
import { locked, sweep } from './packing.js';
import type {
  CompactType,
  GridBox,
  GridCellSize,
  LayoutItem,
  PositionConstraint,
  SizeConstraint,
  SnapStep,
} from './types.js';

type GridSize = { cols: number; rows?: number };
type PackingGrid = GridSize & {
  /** All movable items were assigned their initial coordinates automatically. */
  autoOrder?: boolean;
};
export type Compactor = (
  items: readonly GridBox[],
  grid: PackingGrid,
) => readonly Pick<GridBox, 'i' | 'x' | 'y'>[];

function fastCompactor(direction: NonNullable<CompactType>): Compactor {
  const compact: Compactor = (items) => sweep(items, direction) ?? [];
  return Object.assign(compact, { [compactorDirection]: direction });
}

/** Close vertical gaps without crossing locked items or changing columns. */
export const fastVerticalCompactor = fastCompactor('vertical');

/** Close horizontal gaps without crossing locked items or changing rows. */
export const fastHorizontalCompactor = fastCompactor('horizontal');

export type LayoutPolicy = {
  /** Physical cell and gap dimensions for pixel aspect ratios. */
  cellSize?: GridCellSize;
  /** Legacy vertical packing. Explicit compactType takes precedence. */
  verticalCompact?: boolean;
  /** Pack up, left, or keep gaps (default). */
  compactType?: CompactType;
  /** Custom packing replaces both built-in directions. */
  compactor?: Compactor;
  /** Reject contact without swapping or displacing neighbors. */
  preventCollision?: boolean;
  /** Allow explicit overlaps, disabling collision resolution and packing. */
  allowOverlap?: boolean;
  dragAxis?: 'x' | 'y';
  snapStep?: SnapStep;
  /** Adjust a drag or drop target before collision resolution, or reject it. */
  constrainPosition?: PositionConstraint;
  /** Adjust the proposed size before collision resolution, or reject it. */
  constrainSize?: SizeConstraint;
};

export type GridOptions = LayoutPolicy & {
  cols?: number;
  itemsPerRow?: number;
  rows?: number;
};

function builtInDirection(compactor: Compactor) {
  return compactorDirection in compactor && compactor[compactorDirection];
}

export function isWrapCompactor({ allowOverlap, compactor }: LayoutPolicy) {
  return (
    !allowOverlap &&
    typeof compactor === 'function' &&
    builtInDirection(compactor) === 'wrap'
  );
}

export function getCompactType(options: LayoutPolicy): CompactType {
  if (options.allowOverlap) return null;
  if (options.compactor) {
    const direction = builtInDirection(options.compactor);
    return direction === 'vertical' || direction === 'horizontal'
      ? direction
      : null;
  }
  if (options.compactType !== undefined) return options.compactType;
  return options.verticalCompact ? 'vertical' : null;
}

function validStep(step: number) {
  return Number.isSafeInteger(step) && step > 0;
}

export function validMotion({
  dragAxis,
  snapStep,
}: Pick<LayoutPolicy, 'dragAxis' | 'snapStep'>) {
  if (dragAxis !== undefined && dragAxis !== 'x' && dragAxis !== 'y')
    return false;
  if (snapStep === undefined) return true;
  if (typeof snapStep === 'number') return validStep(snapStep);
  return (
    !!snapStep &&
    typeof snapStep === 'object' &&
    (snapStep.x !== undefined || snapStep.y !== undefined) &&
    (snapStep.x === undefined || validStep(snapStep.x)) &&
    (snapStep.y === undefined || validStep(snapStep.y))
  );
}

export function validPolicy(options: LayoutPolicy & Partial<GridSize>) {
  const {
    cellSize,
    compactType,
    compactor,
    constrainPosition,
    constrainSize,
    allowOverlap,
    preventCollision,
    verticalCompact,
  } = options;
  return (
    validMotion(options) &&
    (cellSize === undefined ||
      (!!cellSize &&
        Number.isFinite(cellSize.width) &&
        cellSize.width > 0 &&
        Number.isFinite(cellSize.height) &&
        cellSize.height > 0 &&
        [cellSize.gapX, cellSize.gapY].every(
          (gap) => gap === undefined || (Number.isFinite(gap) && gap >= 0),
        ))) &&
    (options.cols === undefined || validStep(options.cols)) &&
    (options.rows === undefined || validStep(options.rows)) &&
    (compactType == null ||
      compactType === 'vertical' ||
      compactType === 'horizontal') &&
    [allowOverlap, preventCollision, verticalCompact].every(
      (flag) => flag === undefined || typeof flag === 'boolean',
    ) &&
    [compactor, constrainPosition, constrainSize].every(
      (callback) => callback === undefined || typeof callback === 'function',
    )
  );
}

// Give extensions fresh scalar snapshots. They cannot modify the actual
// geometry, payloads or nested groups while planning a tentative change.
export function snapshot({
  i,
  x,
  y,
  w,
  h,
  static: fixed,
  isDraggable,
  isBounded,
}: GridBox): GridBox {
  return { h, i, isBounded, isDraggable, static: fixed, w, x, y };
}

type Box = Pick<GridBox, 'x' | 'y' | 'w' | 'h'>;

export function countRows(items: readonly Box[]) {
  return items.reduce((end, item) => Math.max(end, item.y + item.h), 1);
}

export function sharesColumns(a: Box, b: Box) {
  return a.x < b.x + b.w && b.x < a.x + a.w;
}

export function sharesRows(a: Box, b: Box) {
  return a.y < b.y + b.h && b.y < a.y + a.h;
}

export function overlaps(a: Box, b: Box) {
  return sharesColumns(a, b) && sharesRows(a, b);
}

function customPacking<T extends object>(
  items: LayoutItem<T>[],
  compactor: Compactor,
  grid: PackingGrid,
  boundedRows?: number,
) {
  const positions = compactor(items.map(snapshot), { ...grid });
  if (!Array.isArray(positions) || positions.length !== items.length)
    return null;
  const byId = new Map<string, Pick<GridBox, 'i' | 'x' | 'y'>>();
  for (const position of positions) {
    if (!position || byId.has(position.i)) return null;
    byId.set(position.i, position);
  }
  const bottom = boundedRows ?? grid.rows ?? countRows(items);
  const maxRows = grid.rows ?? Number.MAX_SAFE_INTEGER;
  const packed: LayoutItem<T>[] = [];
  for (const item of items) {
    const position = byId.get(item.i);
    if (!position) return null;
    const { x, y } = position;
    const changed = x !== item.x || y !== item.y;
    if (
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      x < 0 ||
      y < 0 ||
      x + item.w > grid.cols ||
      y + item.h > maxRows ||
      // A new catalog card may keep its initial slot in a grown group.
      // Existing bounded neighbors still use the previous height.
      (item.isBounded && y + item.h > Math.max(bottom, item.y + item.h)) ||
      (changed && locked(item))
    )
      return null;
    const next = changed ? { ...item, x, y } : item;
    packed.push(next);
  }
  return sweep(packed, null);
}

/** Stop at the nearest preceding edge in each covered row or column. */
export function compactLayout<T extends object>(
  items: LayoutItem<T>[],
  options: LayoutPolicy & Partial<GridSize>,
  boundedRows?: number,
  autoOrder = false,
) {
  if (options.allowOverlap) return items;
  // Our own sweep can reuse unchanged objects without copying snapshots
  // into a callback, matching IDs, then validating all rectangles again.
  const direction = getCompactType(options);
  if (direction) return sweep(items, direction);
  if (options.compactor) {
    return customPacking(
      items,
      options.compactor,
      {
        ...(autoOrder && { autoOrder }),
        cols: options.cols ?? defaultColumns,
        rows: options.rows,
      },
      boundedRows,
    );
  }
  return items;
}
