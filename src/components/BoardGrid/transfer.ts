import { defaultColumns } from './constant.js';
import {
  constrainPosition,
  constrainSize,
  growthDelta,
  limits,
  validConstraints,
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
import { fitProportionalCard } from './placement.js';
import {
  compactLayout,
  getCompactType,
  isWrapCompactor,
  overlaps,
  validPolicy,
} from './policy.js';
import type { GridCellSize, LayoutItem } from './types.js';

type Path = readonly string[];
type Parent<T extends object> = {
  cols: number;
  index: number;
  items: LayoutItem<T>[];
  parent?: Parent<T>;
  rows?: number;
};

export type TransferOptions = Omit<GridOptions, 'itemsPerRow'> & {
  /** Paths contain group IDs, starting at the root. An empty path means the board. */
  from?: Path;
  to?: Path;
  position?: { x: number; y: number };
  autoPlace?: boolean;
};

function validPosition(point: TransferOptions['position']) {
  return (
    !!point && Number.isSafeInteger(point.x) && Number.isSafeInteger(point.y)
  );
}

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
  let parent: Parent<T> | undefined;
  let { cols = defaultColumns, rows } = size;
  for (const id of path) {
    const index = items.findIndex((item) => item.i === id);
    const group = items[index];
    if (!group?.children) return;
    parent = { cols, index, items, parent, rows };
    items = group.children;
    cols = group.w;
    rows = group.h;
  }
  return { cols, items, parent, rows };
}

// Transfers and local moves use the same resize handles, steps and collision
// rules as a manual resize of the owning group.
function groupGrowth<T extends object>(
  parent: Parent<T>,
  target: LayoutItem<T>[],
  options: GridOptions,
) {
  const group = parent.items[parent.index];
  if (group.static || group.isResizable === false) return;
  const handle = group.resizeHandles
    ? group.resizeHandles.find((side) => side.includes('s'))
    : 's';
  if (!handle) return;
  const step = group.snapStep ?? options.snapStep;
  return {
    // Only transfers need a ceiling for fitting proportional cards. Avoid
    // calling application constraints while probing this upper bound.
    maxHeight() {
      const bottom =
        parent.rows ??
        (group.isBounded ? countRows(target) : Number.MAX_SAFE_INTEGER);
      const width = handle.includes('w')
        ? group.x + group.w
        : parent.cols - group.x;
      const bounds = limits(group, width, bottom - group.y);
      const maximum = constrainSize(
        group,
        parent.items,
        { h: bounds.maxH, w: group.w },
        bounds,
        {
          cellSize: options.cellSize,
          cols: parent.cols,
          skipConstraints: true,
          snapStep: step,
        },
        handle,
      );
      return maximum?.h ?? group.h;
    },
    // A neighbor can block the requested growth while leaving some rows
    // usable. Probe snapped resizes without running application callbacks.
    // A proportional group can also grow sideways into a different column.
    reachableHeight(limit: number) {
      const probe = {
        allowOverlap: options.allowOverlap,
        boundedRows: parent.rows ?? countRows(target),
        cellSize: options.cellSize,
        cols: parent.cols,
        preventCollision: options.preventCollision,
        rows: parent.rows,
        skipConstraints: true,
        snapStep: step,
      };
      let height = group.h;
      while (height < limit) {
        const end = height + Math.ceil((limit - height) / 2);
        const { items } = calculateLayout(
          parent.items,
          parent.index,
          0,
          growthDelta(end - group.h, step),
          probe,
          handle,
        );
        if (items[parent.index].h >= end) height = end;
        else limit = end - 1;
      }
      return height;
    },
    resize(end: number, children?: LayoutItem<T>[]) {
      // A move has already resolved sibling collisions. Give the resize
      // solver and any child compactor the proposed positions.
      const items = children ? [...parent.items] : parent.items;
      if (children) items[parent.index] = { ...group, children };
      const nestedMove = !!children && !!parent.parent;
      const { compactor } = options;
      const { items: resized } = calculateLayout(
        items,
        parent.index,
        0,
        growthDelta(end - group.h, step),
        {
          ...options,
          boundedRows: parent.rows ?? countRows(target),
          cols: parent.cols,
          // A nested move can overflow into another level. Compact the
          // resized group now, but defer its parent until its size is known.
          compactor:
            nestedMove && compactor
              ? (cards, size) =>
                  size.rows === undefined ? cards : compactor(cards, size)
              : compactor,
          // A resize constraint sees the containing grid before its turn
          // to grow, including any unused rows in that grid.
          constraintRows: parent.rows,
          deferChildPacking: !children,
          rows: nestedMove ? undefined : parent.rows,
        },
        handle,
      );
      const result = resized[parent.index];
      if (result.h < end) return;
      if (
        children &&
        result.children?.some(
          (child) => child.isBounded && child.y + child.h > group.h,
        )
      )
        return;
      return resized;
    },
  };
}

/** Grow from the moved card outwards. No ancestor changes until every
 * resize and any resulting displacement fits the enclosing board. */
export function growGroupForMove<T extends object>(
  root: LayoutItem<T>[],
  path: Path,
  children: LayoutItem<T>[],
  options: GridOptions,
): LayoutItem<T>[] | undefined {
  const grid = findGrid(root, path, options);
  if (!grid?.parent) return;
  let parent: Parent<T> | undefined = grid.parent;
  let depth = path.length;
  let next = children;
  while (parent) {
    const group = parent.items[parent.index];
    const end = countRows(next);
    if (end <= group.h) {
      const packed = options.compactor
        ? compactLayout(next, { ...options, cols: group.w, rows: group.h })
        : next;
      return packed ? replace(root, path.slice(0, depth), packed) : undefined;
    }
    const resized = groupGrowth(parent, root, options)?.resize(end, next);
    if (!resized) return;
    next = resized;
    parent = parent.parent;
    depth--;
  }
  return next;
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
  sourceOptions: GridOptions = options,
  external = false,
  positionForSize?: (item: LayoutItem<T>) => TransferOptions['position'],
  destinationCellSize: GridCellSize | undefined = options.cellSize,
) {
  const { from = [], to = [], position, autoPlace = false } = options;
  if (
    !validPolicy(options) ||
    !validPolicy(sourceOptions) ||
    !Array.isArray(from) ||
    !Array.isArray(to) ||
    typeof autoPlace !== 'boolean' ||
    (position !== undefined && !validPosition(position)) ||
    (source === target &&
      from.length === to.length &&
      from.every((part, i) => part === to[i]))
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
  const remaining = replace(source, from, packed);
  let root = source === target ? remaining : target;
  const grid = findGrid(root, to, options);
  if (!grid || grid.items.some((other) => other.i === id)) return;

  const { cols, parent, rows } = grid;
  const growth =
    autoPlace && parent ? groupGrowth(parent, target, options) : undefined;
  const destination = {
    ...options,
    cellSize: destinationCellSize,
    cols,
    itemsPerRow: undefined,
    rows,
  };
  const maxH = growth?.maxHeight() ?? rows ?? Number.MAX_SAFE_INTEGER;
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
  const attempt = (item: LayoutItem<T>) => {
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
    return { automatic: trial.automatic, end, placed };
  };
  try {
    let trial = attempt(input);
    if (!trial) return;
    let ceiling: number | undefined;
    while (rows !== undefined && trial.end > rows) {
      const resized = growth?.resize(trial.end);
      if (parent && resized) {
        const group = resized[parent.index];
        destination.cols = group.w;
        destination.rows = group.h;
        root = replace(root, to.slice(0, -1), resized);
        break;
      }
      if (
        !autoPlace ||
        !trial.automatic ||
        ceiling === rows ||
        card.aspectRatio === undefined ||
        card.isResizable === false
      )
        return;
      // Try the largest reachable height first. If application rules veto
      // that resize, only a fit inside the original group remains.
      const available =
        ceiling === undefined && growth
          ? growth.reachableHeight(Math.min(maxH, trial.end))
          : rows;
      ceiling = available < trial.end ? available : rows;
      const fitted = fitProportionalCard(
        card,
        input,
        grid.items,
        destination,
        ceiling,
      );
      if (!fitted) return;
      input = fitted;
      trial = attempt(input);
      if (!trial) return;
    }
    const { placed } = trial;
    // Snapping and the group's aspect ratio can change both axes. Check
    // the automatic slot only once, with the actual receiving dimensions.
    if (
      trial.automatic &&
      (destination.constrainPosition || input.constraints?.length)
    ) {
      const index = placed.length - 1;
      const point = constrainPosition(
        input,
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
