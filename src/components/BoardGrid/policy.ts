import { defaultColumns } from './constant.js';
import { locked, sweep } from './packing.js';
import type {
  CompactType,
  GridBox,
  LayoutItem,
  ResizeHandle,
  SnapStep,
} from './types.js';

type GridSize = { cols: number; rows?: number };
type Position = Pick<GridBox, 'x' | 'y'>;
type Size = Pick<GridBox, 'w' | 'h'>;
export type ConstraintContext = GridSize & {
  item: GridBox;
  items: readonly GridBox[];
  handle?: ResizeHandle;
};
export type PositionConstraint = (
  position: Position,
  context: ConstraintContext,
) => Position | null;
export type SizeConstraint = (
  size: Size,
  context: ConstraintContext,
) => Size | null;
export type Compactor = (
  items: readonly GridBox[],
  grid: GridSize,
) => readonly Pick<GridBox, 'i' | 'x' | 'y'>[];

export type LayoutPolicy = {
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

export function getCompactType(options: LayoutPolicy): CompactType {
  if (options.allowOverlap || options.compactor) return null;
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
  grid: GridSize,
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
  const bottom = grid.rows ?? boundedRows ?? countRows(items);
  const packed: LayoutItem<T>[] = [];
  for (const item of items) {
    const position = byId.get(item.i);
    if (!position) return null;
    const { x, y } = position;
    const changed = x !== item.x || y !== item.y;
    // A new catalog card may have just been placed below the previous
    // boundary. Keep that first slot, without extending any neighbor's limit.
    const maxRows =
      grid.rows ??
      (item.isBounded
        ? Math.max(bottom, item.y + item.h)
        : Number.MAX_SAFE_INTEGER);
    if (
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      x < 0 ||
      y < 0 ||
      x + item.w > grid.cols ||
      y + item.h > maxRows ||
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
) {
  if (options.allowOverlap) return items;
  if (options.compactor) {
    return customPacking(
      items,
      options.compactor,
      {
        cols: options.cols ?? defaultColumns,
        rows: options.rows,
      },
      boundedRows,
    );
  }
  const direction = getCompactType(options);
  if (!direction) return items;
  return sweep(items, direction);
}
