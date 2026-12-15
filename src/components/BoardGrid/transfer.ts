import { defaultColumns } from './constant.js';
import {
  calculateLayout,
  compactVertically,
  countRows,
  createLayout,
  type GridOptions,
} from './layout.js';
import type { LayoutItem } from './types.js';

type Path = readonly string[];
export type TransferOptions = Pick<
  GridOptions,
  'cols' | 'rows' | 'verticalCompact'
> & {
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

// Plan both sides before notifying either owner. Removing from a temporary tree
// first keeps the updated source branch when returning a child to an ancestor.
export function planTransfer<T extends object>(
  source: LayoutItem<T>[],
  target: LayoutItem<T>[],
  id: string,
  options: TransferOptions,
  compactSource = options.verticalCompact,
) {
  const { from = [], to = [], position, autoPlace, verticalCompact } = options;
  if (
    source === target &&
    from.length === to.length &&
    from.every((part, i) => part === to[i])
  )
    return;
  const origin = findGrid(source, from, options);
  const card = origin?.items.find((item) => item.i === id);
  if (
    !origin ||
    !card ||
    card.static ||
    card.isDraggable === false ||
    card.isBounded
  )
    return;
  const siblings = origin.items.filter((item) => item !== card);
  const remaining = replace(
    source,
    from,
    compactSource ? compactVertically(siblings) : siblings,
  );
  let root = source === target ? remaining : target;
  const grid = findGrid(root, to, options);
  if (!grid || grid.items.some((other) => other.i === id)) return;

  const { cols, rows } = grid;
  const w = autoPlace ? Math.min(card.w, cols) : card.w;
  if (w < (card.minW ?? 1) || (w !== card.w && card.isResizable === false))
    return;
  const input = { ...card, w, x: position?.x, y: position?.y };
  let placed: LayoutItem<T>[];
  try {
    placed = createLayout([...grid.items, input], {
      cols,
      rows,
      verticalCompact,
    });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    if (!autoPlace) return;
    try {
      // Fill holes first. An overflowing group may grow if its parent permits it.
      placed = createLayout(
        [...grid.items, { ...input, x: undefined, y: undefined }],
        { cols, verticalCompact },
      );
    } catch (fallbackError) {
      if (fallbackError instanceof RangeError) return;
      throw fallbackError;
    }
    const last = placed[placed.length - 1];
    const end = last.y + last.h;
    if (rows !== undefined && end > rows) {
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
        end - rows,
        {
          boundedRows: parent.rows ?? countRows(target),
          cols: parent.cols,
          rows: parent.rows,
          verticalCompact,
        },
        side,
      );
      if (!resized.some((item) => item.i === groupId && item.h >= end)) return;
      root = replace(root, parentPath, resized);
    }
  }
  return { remaining, result: replace(root, to, placed) };
}

/** Move an item between groups atomically. Returns the input on a rejected move. */
export function transferItem<T extends object>(
  items: LayoutItem<T>[],
  id: string,
  options: TransferOptions,
): LayoutItem<T>[] {
  return planTransfer(items, items, id, options)?.result ?? items;
}
