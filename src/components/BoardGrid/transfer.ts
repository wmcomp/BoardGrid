import {
  constrainPosition,
  constrainSize,
  limits,
  validConstraints,
} from './constraints.js';
import { groupGrowth } from './groupGrowth.js';
import {
  buildLayout,
  countRows,
  createLayout,
  type GridOptions,
  insertExternal,
} from './layout.js';
import { findGrid, type Path, rebuildLayout, samePath } from './layoutTree.js';
import { locked } from './packing.js';
import { fitProportionalCard } from './placement.js';
import {
  compactLayout,
  getCompactType,
  isWrapCompactor,
  overlaps,
  validPolicy,
} from './policy.js';
import type { GridCellSize, LayoutItem } from './types.js';

export type TransferOptions = Omit<GridOptions, 'itemsPerRow'> & {
  /** Paths contain group IDs, starting at the root. An empty path means the board. */
  from?: Path;
  to?: Path;
  position?: { x: number; y: number };
  autoPlace?: boolean;
};

type TransferContext<T extends object> = {
  sourceOptions?: GridOptions;
  external?: boolean;
  positionForSize?: (item: LayoutItem<T>) => TransferOptions['position'];
  destinationCellSize?: GridCellSize;
};

type Placement<T extends object> = {
  automatic: boolean;
  item: LayoutItem<T>;
  placed: LayoutItem<T>[];
};

function validPosition(point: TransferOptions['position']) {
  return (
    !!point && Number.isSafeInteger(point.x) && Number.isSafeInteger(point.y)
  );
}

// Reserve the requested slot before trying automatic placement. Only direct
// catalog drops may displace neighbors. Auto placement searches for a gap.
function place<T extends object>(
  items: LayoutItem<T>[],
  card: LayoutItem<T>,
  grid: GridOptions & { cols: number },
  position: TransferOptions['position'],
  autoPlace: boolean,
  external: boolean,
) {
  const { cols, rows, allowOverlap, preventCollision } = grid;
  const size = { allowOverlap, cols, rows };
  if (
    position &&
    (!autoPlace ||
      (position.x >= 0 &&
        position.y >= 0 &&
        position.x + card.w <= cols &&
        position.y + card.h <= (rows ?? Number.MAX_SAFE_INTEGER)))
  ) {
    const point = constrainPosition(card, items, position, grid, 'drop');
    if (!point) return;
    const input = { ...card, ...point };
    if (external && !autoPlace) {
      const [incoming] = createLayout([input], size);
      return {
        automatic: false,
        items: insertExternal(items, incoming, {
          ...size,
          compactor: isWrapCompactor(grid) ? grid.compactor : undefined,
          preventCollision,
        }),
      };
    }
    if (
      !autoPlace ||
      allowOverlap ||
      !items.some((item) => overlaps(item, input))
    ) {
      return { automatic: false, items: createLayout([...items, input], size) };
    }
  }

  // An overflowing group can grow if its parent permits it.
  const search = {
    ...size,
    rows: autoPlace || isWrapCompactor(grid) ? undefined : rows,
  };
  const placed = createLayout(
    [...items, { ...card, x: undefined, y: undefined }],
    search,
  );
  return { automatic: true, items: placed };
}

// Plan both sides before notifying either owner. Removing from a temporary tree
// first keeps the updated source branch when returning a child to an ancestor.
export function planTransfer<T extends object>(
  source: LayoutItem<T>[],
  target: LayoutItem<T>[],
  id: string,
  options: TransferOptions,
  {
    sourceOptions = options,
    external = false,
    positionForSize,
    destinationCellSize = options.cellSize,
  }: TransferContext<T> = {},
) {
  const { from = [], to = [], position, autoPlace = false } = options;
  if (
    !validPolicy(options) ||
    !validPolicy(sourceOptions) ||
    !Array.isArray(from) ||
    !Array.isArray(to) ||
    typeof autoPlace !== 'boolean' ||
    (position !== undefined && !validPosition(position)) ||
    (source === target && samePath(from, to))
  )
    return;
  const origin = findGrid(source, from, sourceOptions);
  const card = origin?.items.find((item) => item.i === id);
  if (
    !origin ||
    !card ||
    !validConstraints(card) ||
    (!external && (locked(card) || card.isBounded))
  )
    return;
  const siblings = origin.items.filter((item) => item !== card);
  const packed = external
    ? siblings
    : compactLayout(
        siblings,
        { ...sourceOptions, cols: origin.cols, rows: origin.rows },
        origin.rows ?? countRows(origin.items),
      );
  if (!packed) return;
  const remaining = rebuildLayout(origin.parent, packed);
  const root = source === target ? remaining : target;
  const grid = findGrid(root, to, options);
  if (!grid || grid.items.some((other) => other.i === id)) return;

  const { cols, rows } = grid;
  let parent = grid.parent;
  const growth =
    autoPlace && parent ? groupGrowth(parent, target, options) : undefined;
  const destination = {
    ...options,
    cellSize: destinationCellSize,
    cols,
    itemsPerRow: undefined,
    rows,
  };
  const rowLimit = rows ?? Number.MAX_SAFE_INTEGER;
  const maxH = growth?.maxHeight() ?? rowLimit;
  let input = card;
  if (card.w > cols || (card.aspectRatio !== undefined && card.h > maxH)) {
    if (!autoPlace || card.isResizable === false) return;
    const size = constrainSize(
      card,
      grid.items,
      card.w > cols ? { h: card.h, w: cols } : { h: maxH, w: card.w },
      limits(card, Math.min(card.w, cols), maxH),
      destination,
    );
    if (!size) return;
    input = { ...card, ...size };
  }
  const attempt = (
    item: LayoutItem<T>,
    ceiling?: number,
  ): Placement<T> | undefined => {
    // Recenter a pointer drop after every adjustment to the incoming size.
    const point = positionForSize ? positionForSize(item) : position;
    if (positionForSize && !validPosition(point)) return;
    const trial = place(
      grid.items,
      item,
      destination,
      point,
      autoPlace,
      external,
    );
    if (!trial?.items) return;
    let placed = trial.items;
    let end = countRows(placed);
    // A gap under a short card can disappear when the whole row wraps.
    // Measure built-in packing at the receiving width before growing, and
    // keep custom callbacks for the final dimensions only.
    if (
      rows !== undefined &&
      (isWrapCompactor(options) || (end > rows && getCompactType(options)))
    ) {
      const packed = compactLayout(
        placed,
        { ...destination, rows: undefined },
        rows,
      );
      if (!packed) return;
      placed = packed;
      end = countRows(placed);
    }
    const candidate = { automatic: trial.automatic, item, placed };
    if (end <= rowLimit) return candidate;

    const resized = growth?.resize(end);
    if (parent && resized) {
      const group = resized[parent.index];
      destination.cols = group.w;
      destination.rows = group.h;
      parent = { ...parent, items: resized };
      return candidate;
    }
    if (
      !autoPlace ||
      !trial.automatic ||
      ceiling === rowLimit ||
      card.aspectRatio === undefined ||
      card.isResizable === false
    )
      return;

    // Retry at most twice. First fit to the height the group can reach.
    // If growth is vetoed, only a fit inside the original group remains.
    const available =
      ceiling === undefined && growth
        ? growth.reachableHeight(Math.min(maxH, end))
        : rowLimit;
    const limit = available < end ? available : rowLimit;
    const fitted = fitProportionalCard(
      card,
      item,
      grid.items,
      destination,
      limit,
    );
    return fitted && attempt(fitted, limit);
  };
  try {
    const trial = attempt(input);
    if (!trial) return;
    const { item, placed } = trial;
    // Snapping and the group's aspect ratio can change both axes. Check
    // the automatic slot only once, with the actual receiving dimensions.
    if (
      trial.automatic &&
      (destination.constrainPosition || item.constraints?.length)
    ) {
      const index = placed.length - 1;
      const point = constrainPosition(
        item,
        placed.slice(0, index),
        placed[index],
        destination,
        'auto',
      );
      if (!point) return;
      placed[index] = { ...placed[index], ...point };
    }
    const result = buildLayout(
      placed,
      destination,
      rows ?? countRows(grid.items),
    );
    return { remaining, result: rebuildLayout(parent, result) };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
}

/** Move an item between groups atomically. Returns the input on a rejected move. */
export function transferItem<T extends object>(
  items: LayoutItem<T>[],
  id: string,
  options: TransferOptions,
): LayoutItem<T>[] {
  return planTransfer(items, items, id, options)?.result ?? items;
}
