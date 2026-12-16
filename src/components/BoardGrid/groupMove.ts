import { itemAt } from './events.js';
import {
  calculateLayout,
  countRows,
  getCompactType,
  type LayoutChange,
} from './layout.js';
import { isWrapCompactor } from './policy.js';
import { type Surface, sameGeometry } from './surface.js';
import { growGroupForMove } from './transfer.js';
import type { LayoutItem, ResizeHandle } from './types.js';

export type ProjectedChange<T extends object> = LayoutChange<T> & {
  grown?: LayoutItem<T>[];
};

// First keep all ordinary swaps inside the original rectangle. Only try
// extra rows for an overflowing target or a blocked displacement chain.
export function tryGroupGrowth<T extends object>(
  { board, items, cols, rows, path, cellSize }: Surface<T>,
  index: number,
  dx: number,
  dy: number,
  local: LayoutChange<T>,
  handle?: ResizeHandle,
): ProjectedChange<T> {
  const card = items[index];
  if (
    rows === undefined ||
    card.isBounded ||
    (local.items !== items && card.y + dy + card.h <= rows)
  )
    return local;

  const options = {
    ...board.options,
    cellSize: cellSize ?? board.options.cellSize,
    cols,
    keepGroupTargets: true,
  };
  const trial = calculateLayout(
    items,
    index,
    dx,
    dy,
    {
      ...options,
      boundedRows: rows,
      // Call application hooks with the final group dimensions.
      compactor: isWrapCompactor(options) ? options.compactor : undefined,
      compactType: getCompactType(options),
      rows: undefined,
      skipConstraints: true,
    },
    handle,
  );
  if (trial.items === items || countRows(trial.items) <= rows) {
    // Accumulate keyboard presses past the edge until snapping actually
    // requests a new row. A rejected growth still uses the local limit.
    const step = card.snapStep ?? options.snapStep;
    const spacing = typeof step === 'number' ? step : step?.y;
    if (
      spacing &&
      trial.dy > local.dy &&
      Math.round(trial.dy / spacing) * spacing <= local.dy
    )
      return { ...local, dy: trial.dy };
    return local;
  }
  // A constraint can change the required height or the collision chain.
  // Replan once with the corrected children. A rule that keeps changing
  // with the group size cannot yield a stable preview.
  let children = trial.items;
  for (let pass = 0; pass < 2; pass++) {
    const grown = growGroupForMove(board.items, path, children, board.options);
    if (!grown) return local;
    const group = itemAt(grown, path.slice(0, -1), path[path.length - 1]);
    if (!group?.children) return local;
    if (
      (handle ? options.constrainSize : options.constrainPosition) ||
      card.constraints?.length ||
      options.compactor
    ) {
      const checked = calculateLayout(
        items,
        index,
        dx,
        dy,
        {
          ...options,
          cols: group.w,
          rows: group.h,
        },
        handle,
      );
      // A veto or packing back into the original rows needs no expansion.
      if (countRows(checked.items) <= rows) return local;
      if (!sameGeometry(checked.items, group.children)) {
        children = checked.items;
        continue;
      }
    }
    return { ...trial, grown, items: group.children };
  }
  return local;
}
