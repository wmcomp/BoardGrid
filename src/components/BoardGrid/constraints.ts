import { type LayoutPolicy, snapshot, validMotion } from './policy.js';
import type {
  AspectRatio,
  ConstraintContext,
  GridBox,
  GridCellSize,
  LayoutInput,
  LayoutItem,
  ResizeHandle,
  SnapStep,
} from './types.js';

type Size = Pick<GridBox, 'w' | 'h'>;
type Position = Pick<GridBox, 'x' | 'y'>;
type Bounds = { minW: number; maxW: number; minH: number; maxH: number };
export type ConstraintOptions = {
  /** A nested resize can grow past the current height of its parent. */
  constraintRows?: number;
  /** Probe the geometry before applying callbacks to the final dimensions. */
  skipConstraints?: boolean;
};
type Grid = LayoutPolicy & ConstraintOptions & { cols: number; rows?: number };
type Rule<Value> = (value: Value, context: ConstraintContext) => Value | null;
export type RatioGeometry = {
  heightFor: (w: number) => number;
  widthFor: (h: number) => number;
  stepRatio: number;
};

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

export function validConstraints<T extends object>(item: LayoutInput<T>) {
  const { aspectRatio, constraints } = item;
  if (aspectRatio !== undefined) {
    const ratio =
      typeof aspectRatio === 'number' ? aspectRatio : aspectRatio?.pixels;
    if (!Number.isFinite(ratio) || ratio <= 0) return false;
  }
  if (constraints !== undefined) {
    if (!Array.isArray(constraints)) return false;
    for (const rule of constraints) {
      if (!rule || typeof rule !== 'object') return false;
      const { constrainPosition, constrainSize } = rule;
      if (
        (constrainPosition === undefined && constrainSize === undefined) ||
        (constrainPosition !== undefined &&
          typeof constrainPosition !== 'function') ||
        (constrainSize !== undefined && typeof constrainSize !== 'function')
      )
        return false;
    }
  }
  return (
    validMotion(item) &&
    [item.minW, item.minH, item.maxW, item.maxH].every(
      (value) => value === undefined || Number.isSafeInteger(value),
    )
  );
}

export function limits<T extends object>(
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

// Round ties away from the origin so west/north match east/south.
function snap(
  value: number,
  start: number,
  step: number | undefined,
  min: number,
  max: number,
) {
  if (!step || step === 1) return value;
  const delta = value - start;
  const units = Math.sign(delta) * Math.round(Math.abs(delta) / step);
  return (
    start +
    step *
      clamp(
        units,
        Math.ceil((min - start) / step),
        Math.floor((max - start) / step),
      )
  );
}

function steps(step?: SnapStep) {
  return typeof step === 'number' ? { x: step, y: step } : (step ?? {});
}

/** An automatic resize needs at least this many rows, even between snap points. */
export function growthDelta(required: number, snapStep?: SnapStep) {
  const step = steps(snapStep).y ?? 1;
  return Math.ceil(required / step) * step;
}

// The grid runs first. Give each rule a fresh snapshot so a mutation in one
// rule cannot affect the context seen by subsequent rules.
function applyRules<T extends object, Value>(
  value: Value,
  select: (rule: LayoutPolicy) => Rule<Value> | undefined,
  item: LayoutItem<T>,
  items: LayoutItem<T>[],
  grid: Grid,
  handle?: ResizeHandle,
) {
  if (grid.skipConstraints || (!item.constraints?.length && !select(grid)))
    return value;
  const rules = item.constraints;
  for (const entry of rules ? [grid, ...rules] : [grid]) {
    const rule = select(entry);
    if (!rule) continue;
    const next = rule(value, {
      cols: grid.cols,
      handle,
      item: snapshot(item),
      items: items.map(snapshot),
      rows: grid.constraintRows ?? grid.rows,
    });
    if (!next) return null;
    value = next;
  }
  return value;
}

export function constrainPosition<T extends object>(
  item: LayoutItem<T>,
  items: LayoutItem<T>[],
  requested: Position,
  options: Grid,
  mode: 'move' | 'drop' | 'auto' = 'move',
) {
  // A move snaps from the card's starting cell. A drop snaps from the
  // receiving grid's origin. Automatic placement already chose a free cell.
  const axis =
    mode === 'move' ? (item.dragAxis ?? options.dragAxis) : undefined;
  const drop = mode === 'drop';
  const step = steps(
    mode === 'auto' ? undefined : (item.snapStep ?? options.snapStep),
  );
  const maxX = options.cols - item.w;
  const maxY = (options.rows ?? Number.MAX_SAFE_INTEGER) - item.h;
  const position = {
    x:
      axis === 'y'
        ? item.x
        : snap(requested.x, drop ? 0 : item.x, step.x, 0, maxX),
    y:
      axis === 'x'
        ? item.y
        : snap(requested.y, drop ? 0 : item.y, step.y, 0, maxY),
  };
  const result = applyRules<T, Position>(
    position,
    (rule) => rule.constrainPosition,
    item,
    items,
    options,
  );
  if (
    !result ||
    !Number.isSafeInteger(result.x) ||
    !Number.isSafeInteger(result.y) ||
    result.x < 0 ||
    result.y < 0 ||
    result.x > maxX ||
    result.y > maxY ||
    (axis === 'y' && result.x !== item.x) ||
    (axis === 'x' && result.y !== item.y)
  )
    return null;
  return { x: result.x, y: result.y };
}

// Count the fallback and all remaining candidates. There is another probe
// if any bit above the lowest is set, including bits beyond the 32-bit shift.
export function lastFit(
  low: number,
  high: number,
  fits: (value: number) => boolean,
): number {
  for (
    let count = Math.max(1, high - low + 1);
    count >>> 1 || (count / 2 ** 32) >>> 0;
    count = Math.trunc(count / 2)
  ) {
    const mid = low + Math.trunc(count / 2);
    if (fits(mid)) {
      low = mid;
      // The upper half keeps the midpoint, so round its size up.
      count++;
    }
  }
  return low;
}

// Several leading sizes may round to the same dependent side. Search
// toward the request from the inverse estimate to retain the last valid
// step. Testing the forward calculation also handles fractional ties.
function closestSide(
  requested: number,
  inverse: number,
  limit: number,
  derive: (side: number) => number,
) {
  const fit = Math.max(1, Math.round(inverse));
  if (!Number.isSafeInteger(fit) || !Number.isSafeInteger(requested))
    return fit;
  const delta = requested - fit;
  const side = (offset: number) => fit + Math.sign(delta) * offset;
  const offset = lastFit(
    0,
    Math.abs(delta) - 1,
    (step) => Math.round(derive(side(step))) === limit,
  );
  return side(offset);
}

// A span of N cells contains N - 1 gaps. The step ratio compares changes
// in the two sides, where each extra cell adds exactly one gap.
export function ratioGeometry(
  aspectRatio?: AspectRatio,
  cellSize?: GridCellSize,
): RatioGeometry | undefined {
  if (aspectRatio === undefined) return;
  if (typeof aspectRatio === 'number') {
    return {
      heightFor: (w: number) => w / aspectRatio,
      stepRatio: aspectRatio,
      widthFor: (h: number) => h * aspectRatio,
    };
  }
  if (!cellSize) return;
  const { pixels } = aspectRatio;
  const { width, height, gapX = 0, gapY = 0 } = cellSize;
  const stepX = width + gapX;
  const stepY = height + gapY;
  return {
    heightFor: (w: number) => ((w * stepX - gapX) / pixels + gapY) / stepY,
    stepRatio: (pixels * stepY) / stepX,
    widthFor: (h: number) => ((h * stepY - gapY) * pixels + gapX) / stepX,
  };
}

export function ratioSize(
  requested: Size,
  ratio: RatioGeometry,
  bounds: Bounds,
  widthDriven: boolean,
) {
  const { minW, minH, maxW, maxH } = bounds;
  const { heightFor, widthFor } = ratio;
  let { w, h } = requested;
  if (widthDriven) {
    h = Math.max(1, Math.round(heightFor(w)));
    if (h < minH || h > maxH) {
      h = clamp(h, minH, maxH);
      w = closestSide(w, widthFor(h), h, heightFor);
    }
  } else {
    w = Math.max(1, Math.round(widthFor(h)));
    if (w < minW || w > maxW) {
      w = clamp(w, minW, maxW);
      h = closestSide(h, heightFor(w), w, widthFor);
    }
  }
  return { h, w };
}

export function constrainSize<T extends object>(
  item: LayoutItem<T>,
  items: LayoutItem<T>[],
  requested: Size,
  bounds: Bounds,
  options: Grid,
  handle?: ResizeHandle,
) {
  const { minW, maxW, minH, maxH } = bounds;
  const step = steps(item.snapStep ?? options.snapStep);
  let size = handle
    ? {
        h: snap(requested.h, item.h, step.y, minH, maxH),
        w: snap(requested.w, item.w, step.x, minW, maxW),
      }
    : requested;
  const unchanged = size.w === item.w && size.h === item.h;
  if (unchanged && handle) return null;
  const ratio = ratioGeometry(item.aspectRatio, options.cellSize);
  if (ratio !== undefined) {
    // An automatic transfer can keep the longer side while the other side
    // shrinks in the destination cells. Use the same axis as the fit search.
    const widthDriven = unchanged
      ? ratio.stepRatio >= 1
      : Math.abs(size.w - item.w) >=
        Math.abs(size.h - item.h) * ratio.stepRatio;
    const axis = widthDriven ? 'w' : 'h';
    const delta = size[axis] - item[axis];
    size = ratioSize(size, ratio, bounds, widthDriven);
    // Several widths can round to the same height (and vice versa).
    // Solving back from a limit must never reverse the dragged edge.
    const fitted = size[axis] - item[axis];
    if (fitted * delta < 0) return null;
    // When the dependent side hits a limit between steps, return to the
    // last complete step and derive the dependent side from that point.
    const spacing = widthDriven ? step.x : step.y;
    if (handle && spacing && fitted % spacing !== 0) {
      const side = size[axis] - (fitted % spacing);
      if (side === item[axis]) return null;
      size = ratioSize({ ...size, [axis]: side }, ratio, bounds, widthDriven);
      if (size[axis] !== side) return null;
    }
  }
  if (unchanged && size.w === item.w && size.h === item.h) return null;
  const result = applyRules<T, Size>(
    size,
    (rule) => rule.constrainSize,
    item,
    items,
    options,
    handle,
  );
  if (
    !result ||
    !Number.isSafeInteger(result.w) ||
    !Number.isSafeInteger(result.h) ||
    result.w < minW ||
    result.w > maxW ||
    result.h < minH ||
    result.h > maxH ||
    (ratio !== undefined &&
      result.h !== Math.max(1, Math.round(ratio.heightFor(result.w))) &&
      result.w !== Math.max(1, Math.round(ratio.widthFor(result.h))))
  )
    return null;
  return { h: result.h, w: result.w };
}
