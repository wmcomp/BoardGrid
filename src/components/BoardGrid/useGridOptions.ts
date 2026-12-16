import { useMemo } from 'react';
import { defaultColumns } from './constant.js';
import type { GridOptions } from './layout.js';
import { validMotion } from './policy.js';
import type { GridCellSize } from './types.js';

export function useCellSize(cellSize?: GridCellSize) {
  const { width, height, gapX, gapY } = cellSize ?? {};
  if (cellSize !== undefined && (width === undefined || height === undefined))
    throw new RangeError('Invalid grid cell size');
  return useMemo<GridCellSize | undefined>(
    () =>
      width === undefined || height === undefined
        ? undefined
        : { gapX, gapY, height, width },
    [width, height, gapX, gapY],
  );
}

/** Keep equivalent options stable across parent renders and pointer updates. */
export function useGridOptions({
  cellSize,
  cols = defaultColumns,
  rows,
  itemsPerRow,
  verticalCompact = false,
  compactType,
  compactor,
  preventCollision,
  allowOverlap,
  dragAxis,
  snapStep,
  constrainPosition,
  constrainSize,
}: GridOptions) {
  if (!validMotion({ dragAxis, snapStep }))
    throw new RangeError('Invalid movement options');
  const x = typeof snapStep === 'number' ? snapStep : snapStep?.x;
  const y = typeof snapStep === 'number' ? snapStep : snapStep?.y;
  const cell = useCellSize(cellSize);
  return useMemo(
    () => ({
      allowOverlap,
      cellSize: cell,
      cols,
      compactor,
      compactType,
      constrainPosition,
      constrainSize,
      dragAxis,
      itemsPerRow,
      preventCollision,
      rows,
      snapStep: x === undefined && y === undefined ? undefined : { x, y },
      verticalCompact,
    }),
    [
      cell,
      cols,
      rows,
      itemsPerRow,
      verticalCompact,
      compactType,
      compactor,
      preventCollision,
      allowOverlap,
      dragAxis,
      x,
      y,
      constrainPosition,
      constrainSize,
    ],
  );
}

// Inline callbacks may be recreated when a gesture event updates parent state.
// Recheck the actual geometry separately, and use the newest constraints.
export function sameGridOptions(
  a: ReturnType<typeof useGridOptions>,
  b: ReturnType<typeof useGridOptions>,
) {
  return (
    a === b ||
    (a.cols === b.cols &&
      a.cellSize?.width === b.cellSize?.width &&
      a.cellSize?.height === b.cellSize?.height &&
      a.cellSize?.gapX === b.cellSize?.gapX &&
      a.cellSize?.gapY === b.cellSize?.gapY &&
      a.rows === b.rows &&
      a.itemsPerRow === b.itemsPerRow &&
      a.verticalCompact === b.verticalCompact &&
      a.compactType === b.compactType &&
      a.preventCollision === b.preventCollision &&
      a.allowOverlap === b.allowOverlap &&
      a.dragAxis === b.dragAxis &&
      a.snapStep?.x === b.snapStep?.x &&
      a.snapStep?.y === b.snapStep?.y &&
      !!a.compactor === !!b.compactor &&
      !!a.constrainPosition === !!b.constrainPosition &&
      !!a.constrainSize === !!b.constrainSize)
  );
}
