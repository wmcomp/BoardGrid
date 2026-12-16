import { type LayoutPolicy, snapshot, validMotion } from './policy.js';
import type {
  GridBox,
  LayoutInput,
  LayoutItem,
  ResizeHandle,
  SnapStep,
} from './types.js';

type Size = Pick<GridBox, 'w' | 'h'>;
type Position = Pick<GridBox, 'x' | 'y'>;
type Bounds = { minW: number; maxW: number; minH: number; maxH: number };
type Grid = LayoutPolicy & { cols: number; rows?: number };

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

export function validConstraints<T extends object>(item: LayoutInput<T>) {
  return (
    validMotion(item) &&
    (item.aspectRatio === undefined ||
      (Number.isFinite(item.aspectRatio) && item.aspectRatio > 0)) &&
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

function context(
  item: GridBox,
  items: readonly GridBox[],
  grid: Grid,
  handle?: ResizeHandle,
) {
  return {
    cols: grid.cols,
    handle,
    item: snapshot(item),
    items: items.map(snapshot),
    rows: grid.rows,
  };
}

export function constrainPosition<T extends object>(
  item: LayoutItem<T>,
  items: LayoutItem<T>[],
  requested: Position,
  options: Grid,
  mode: 'move' | 'drop' | 'auto' = 'move',
) {
  const drop = mode !== 'move';
  const axis = drop ? undefined : (item.dragAxis ?? options.dragAxis);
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
  const result = options.constrainPosition
    ? options.constrainPosition(position, context(item, items, options))
    : position;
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

// Several leading sizes may round to the same dependent side. Search
// toward the request from the inverse estimate to retain the last valid
// step. Testing the forward calculation also handles fractional ties.
function closestSide(
  requested: number,
  inverse: number,
  limit: number,
  derive: (side: number) => number,
) {
  let fit = Math.max(1, Math.round(inverse));
  if (!Number.isSafeInteger(fit) || !Number.isSafeInteger(requested))
    return fit;
  while (Math.abs(requested - fit) > 1) {
    const mid = fit + Math.trunc((requested - fit) / 2);
    if (Math.round(derive(mid)) === limit) fit = mid;
    else requested = mid;
  }
  return fit;
}

export function ratioSize(
  requested: Size,
  ratio: number,
  bounds: Bounds,
  widthDriven: boolean,
) {
  const { minW, minH, maxW, maxH } = bounds;
  let { w, h } = requested;
  if (widthDriven) {
    h = Math.max(1, Math.round(w / ratio));
    if (h < minH || h > maxH) {
      h = clamp(h, minH, maxH);
      w = closestSide(w, h * ratio, h, (side) => side / ratio);
    }
  } else {
    w = Math.max(1, Math.round(h * ratio));
    if (w < minW || w > maxW) {
      w = clamp(w, minW, maxW);
      h = closestSide(h, w / ratio, w, (side) => side * ratio);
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
  if (size.w === item.w && size.h === item.h) return null;
  const ratio = item.aspectRatio;
  if (ratio !== undefined) {
    const widthDriven =
      Math.abs(size.w - item.w) >= Math.abs(size.h - item.h) * ratio;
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
  const result = options.constrainSize
    ? options.constrainSize(size, context(item, items, options, handle))
    : size;
  if (
    !result ||
    !Number.isSafeInteger(result.w) ||
    !Number.isSafeInteger(result.h) ||
    result.w < minW ||
    result.w > maxW ||
    result.h < minH ||
    result.h > maxH ||
    (ratio !== undefined &&
      result.h !== Math.max(1, Math.round(result.w / ratio)) &&
      result.w !== Math.max(1, Math.round(result.h * ratio)))
  )
    return null;
  return { h: result.h, w: result.w };
}
