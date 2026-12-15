import { useMemo } from 'react';
import { defaultColumns } from './constant.js';
import type { GridOptions } from './layout.js';
import { validMotion } from './policy.js';

/** Keep equivalent options stable across parent renders and pointer updates. */
export function useGridOptions({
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
  return useMemo(
    () => ({
      allowOverlap,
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
