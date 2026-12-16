import { defaultColumns } from './constant.js';
import type { GridBox, GridCellSize } from './types.js';

export type GridSpacing = number | readonly [number, number];

/** Geometry of a root grid in unscaled CSS pixels, including both paddings. */
export type GridMetrics = {
  width: number;
  cols?: number;
  rowHeight?: number;
  /** Set for boards with shortened group headers and independent row gaps. */
  collapsedGroupHeight?: number;
  gap?: GridSpacing;
  containerPadding?: GridSpacing;
};

type Point = Pick<GridBox, 'x' | 'y'>;
type Box = Pick<GridBox, 'x' | 'y' | 'w' | 'h'>;
type PixelPoint = { left: number; top: number };
type PixelBox = PixelPoint & { width: number; height: number };

export function spacing(value: GridSpacing = 0): readonly [number, number] {
  const pair = typeof value === 'number' ? ([value, value] as const) : value;
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !Number.isFinite(pair[0]) ||
    pair[0] < 0 ||
    !Number.isFinite(pair[1]) ||
    pair[1] < 0
  )
    throw new RangeError('Invalid grid gap or containerPadding');
  return pair;
}

function metrics({
  width,
  cols = defaultColumns,
  containerPadding,
  gap,
  rowHeight,
  collapsedGroupHeight,
}: GridMetrics) {
  const [left, top] = spacing(containerPadding);
  const [x, y] = spacing(gap);
  const inner = width - 2 * left;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(inner) ||
    inner <= 0 ||
    !Number.isSafeInteger(cols) ||
    cols <= 0 ||
    [rowHeight, collapsedGroupHeight].some(
      (height) =>
        height !== undefined && (!Number.isFinite(height) || height <= 0),
    )
  )
    throw new RangeError('Invalid grid dimensions');

  // Match .boardGrid and .uniformGaps, including their narrow-width limit.
  const gapX = Math.max(0, Math.min(x, inner / cols - 12));
  const shortHeaders =
    rowHeight && collapsedGroupHeight && collapsedGroupHeight < rowHeight;
  const gapY = x === y && !shortHeaders ? gapX : y;
  const stepX = (inner + gapX) / cols;
  const cell = {
    gapX,
    gapY,
    height: rowHeight ?? stepX - gapX,
    width: stepX - gapX,
  };
  return { cell, left, top, stepX, stepY: cell.height + gapY };
}

/** Actual cell dimensions and gaps, suitable for pixel-based aspect ratios. */
export function getCellSize(options: GridMetrics): Required<GridCellSize> {
  return metrics(options).cell;
}

export function gridToPixels(item: Box, options: GridMetrics): PixelBox;
export function gridToPixels(item: Point, options: GridMetrics): PixelPoint;
export function gridToPixels(item: Point | Box, options: GridMetrics) {
  const { left, top, stepX, stepY, cell } = metrics(options);
  const origin = { left: left + item.x * stepX, top: top + item.y * stepY };
  return 'w' in item && 'h' in item
    ? {
        ...origin,
        width: item.w * stepX - cell.gapX,
        height: item.h * stepY - cell.gapY,
      }
    : origin;
}

/** Round to the nearest cell origin and span, without clamping to the board. */
export function pixelsToGrid(rect: PixelBox, options: GridMetrics): Box;
export function pixelsToGrid(rect: PixelPoint, options: GridMetrics): Point;
export function pixelsToGrid(
  rect: PixelPoint | PixelBox,
  options: GridMetrics,
) {
  const { left, top, stepX, stepY, cell } = metrics(options);
  const origin = {
    x: Math.round((rect.left - left) / stepX),
    y: Math.round((rect.top - top) / stepY),
  };
  return 'width' in rect && 'height' in rect
    ? {
        ...origin,
        w: Math.max(1, Math.round((rect.width + cell.gapX) / stepX)),
        h: Math.max(1, Math.round((rect.height + cell.gapY) / stepY)),
      }
    : origin;
}
