import { defaultColumns } from './constant.js';
import {
  constrainPosition,
  constrainSize,
  growthDelta,
  limits,
} from './constraints.js';
import {
  buildLayout,
  calculateLayout,
  countRows,
  createLayout,
  type GridOptions,
  insertExternal,
} from './layout.js';
import { locked } from './packing.js';
import {
  compactLayout,
  getCompactType,
  overlaps,
  validPolicy,
} from './policy.js';
import type { LayoutItem } from './types.js';

type Path = readonly string[];
export type TransferOptions = Omit<GridOptions, 'itemsPerRow'> & {
  /** Paths contain group IDs, starting at the root. An empty path means the board. */
  from?: Path;
  to?: Path;
  position?: { x: number; y: number };
  autoPlace?: boolean;
};

export function replace<T extends object>(
  items: LayoutItem<T>[],
  [id, ...rest]: Path,
  next: LayoutItem<T>[],
): LayoutItem<T>[] {
  if (id === undefined) return next;
  return items.map((item) =>
    item.i === id && item.children
      ? { ...item, children: replace(item.children, rest, next) }
      : item,
  );
}

function findGrid<T extends object>(
  root: LayoutItem<T>[],
  path: Path,
  size: GridOptions,
) {
  let items = root;
  let { cols = defaultColumns, rows } = size;
  for (const id of path) {
    const group = items.find((item) => item.i === id);
    if (!group?.children) return;
    items = group.children;
    cols = group.w;
    rows = group.h;
  }
  return { cols, items, rows };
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
      return insertExternal(items, incoming, { ...size, preventCollision });
    }
    if (
      !autoPlace ||
      allowOverlap ||
      !items.some((item) => overlaps(item, input))
    ) {
      return createLayout([...items, input], size);
    }
  }

  // An overflowing group can grow if its parent permits it.
  const search = { ...size, rows: autoPlace ? undefined : rows };
  const placed = createLayout(
    [...items, { ...card, x: undefined, y: undefined }],
    search,
  );
  if (!grid.constrainPosition) return placed;
  const free = placed[placed.length - 1];
  const point = constrainPosition(
    card,
    items,
    free,
    {
      ...grid,
      rows: rows === undefined ? undefined : Math.max(rows, free.y + free.h),
    },
    'auto',
  );
  if (!point) return;
  return createLayout([...items, { ...card, ...point }], search);
}

// Plan both sides before notifying either owner. Removing from a temporary tree
// first keeps the updated source branch when returning a child to an ancestor.
export function planTransfer<T extends object>(
  source: LayoutItem<T>[],
  target: LayoutItem<T>[],
  id: string,
  options: TransferOptions,
  sourceOptions: GridOptions = options,
  external = false,
) {
  const { from = [], to = [], position, autoPlace = false } = options;
  if (
    !validPolicy(options) ||
    !validPolicy(sourceOptions) ||
    !Array.isArray(from) ||
    !Array.isArray(to) ||
    typeof autoPlace !== 'boolean' ||
    (position !== undefined &&
      (!position ||
        !Number.isSafeInteger(position.x) ||
        !Number.isSafeInteger(position.y))) ||
    (source === target &&
      from.length === to.length &&
      from.every((part, i) => part === to[i]))
  )
    return;
  const origin = findGrid(source, from, sourceOptions);
  const card = origin?.items.find((item) => item.i === id);
  if (!origin || !card || (!external && (locked(card) || card.isBounded)))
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
  const remaining = replace(source, from, packed);
  let root = source === target ? remaining : target;
  const grid = findGrid(root, to, options);
  if (!grid || grid.items.some((other) => other.i === id)) return;

  const { cols, rows } = grid;
  const destination = { ...options, cols, itemsPerRow: undefined, rows };
  let input = card;
  if (card.w > cols) {
    if (!autoPlace || card.isResizable === false) return;
    const size = constrainSize(
      card,
      grid.items,
      { h: card.h, w: cols },
      limits(card, cols, Number.MAX_SAFE_INTEGER),
      destination,
    );
    if (!size) return;
    input = { ...card, ...size };
  }
  try {
    const trial = place(
      grid.items,
      input,
      destination,
      position,
      autoPlace,
      external,
    );
    if (!trial) return;
    // Built-in packing can avoid growing a group unnecessarily. Custom
    // packers receive the final grid dimensions after any necessary growth.
    const placed = compactLayout(trial, {
      compactType: getCompactType(options),
    });
    if (!placed) return;
    const end = countRows(placed);
    if (rows !== undefined && end > rows) {
      if (!autoPlace || !to.length) return;
      const parentPath = to.slice(0, -1);
      const parent = findGrid(root, parentPath, options);
      if (!parent) return;
      const groupId = to[to.length - 1];
      const index = parent.items.findIndex((item) => item.i === groupId);
      const owner = parent.items[index];
      if (!owner) return;
      const side =
        owner.resizeHandles?.find((side) => side.includes('s')) ?? 's';
      const { items: resized } = calculateLayout(
        parent.items,
        index,
        0,
        growthDelta(end - rows, owner.snapStep ?? options.snapStep),
        {
          ...options,
          boundedRows: parent.rows ?? countRows(target),
          cols: parent.cols,
          rows: parent.rows,
        },
        side,
      );
      const group = resized[index];
      if (group.h < end) return;
      destination.cols = group.w;
      destination.rows = group.h;
      root = replace(root, parentPath, resized);
    }
    const result = buildLayout(
      placed,
      destination,
      rows ?? countRows(grid.items),
    );
    return { remaining, result: replace(root, to, result) };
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
