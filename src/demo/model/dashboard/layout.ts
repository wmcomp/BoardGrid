import {
  createLayout,
  displacedByPriority,
  type GridBox,
  type LayoutInput,
} from '../../../components/BoardGrid';
import { defaultGrid, type GridSettings, gridPolicy } from '../grid';
import { widgetSize } from './cards';
import { compactCols, desktopCols, groupSize } from './constant';
import type { Card, Position, Widget } from './types';

type SizedCard = LayoutInput<Widget> & Pick<Position, 'h' | 'w'>;

export function position(
  { x, y, w, h }: Position,
  parent?: Position,
): Position {
  return { h, w, x: x + (parent?.x ?? 0), y: y + (parent?.y ?? 0) };
}

// Share membership across breakpoints while keeping each grid's own coordinates.
function project(
  items: Card[],
  compact: boolean,
  grid: GridSettings,
  previous?: Card[],
): Card[] {
  const policy = gridPolicy(grid);
  const rootIds = new Set(items.map((item) => item.i));
  const old = new Map<string, { card: Card; parent?: Card }>();
  for (const card of previous ?? []) {
    old.set(card.i, { card });
    for (const child of card.children ?? [])
      old.set(child.i, { card: child, parent: card });
  }
  if (policy.compactor && previous) {
    // Only transfers need to fit before committing. A widget either enters a
    // group or returns to the root while its old group stays on the board.
    const transfer = items.some((item) => {
      const before = old.get(item.i);
      if (before?.parent) return rootIds.has(before.parent.i);
      return (
        (item.children?.length ?? 0) > (before?.card.children?.length ?? 0)
      );
    });
    // Deletion and unpinning can change row breaks. Let applyPolicy grow
    // pinned groups as needed when packing both layouts.
    if (!transfer) policy.compactor = undefined;
  }

  function prior(item: Card, parent?: string): Partial<Position> {
    if (!previous) return item.payload?.compact ?? item.compact ?? {};
    const found = old.get(item.i);
    // Copies keep the original size but need a free position of their own.
    if (!found) {
      const size = compact && item.payload?.compact;
      return size ? { h: size.h, w: size.w } : {};
    }
    const { card } = found;
    if (found.parent?.i === parent) return position(card);
    // Ungrouping frees the entire parent rectangle on this screen too.
    if (parent === undefined && found.parent && !rootIds.has(found.parent.i))
      return position(card, found.parent);
    return { h: card.h, w: card.w };
  }

  function tile(item: Card, cols: number, parent?: string): SizedCard {
    if (!item.payload) throw new RangeError('Missing widget data');
    const defaults = widgetSize(item.payload.kind, compact);
    const { x, y, w = defaults.w, h = defaults.h } = prior(item, parent);
    return {
      ...item,
      h,
      minW: defaults.minW,
      w: previous ? Math.min(w, cols) : w,
      x,
      y,
    };
  }

  const cols = compact ? compactCols : desktopCols;
  const inputs: SizedCard[] = [];
  const growing: (GridBox & { input: SizedCard })[] = [];
  for (const item of items) {
    if (!item.children) {
      inputs.push(tile(item, cols));
      continue;
    }
    const {
      x,
      y,
      w = compact ? compactCols : groupSize.w,
      h = groupSize.h,
    } = prior(item);
    // A mobile transfer can introduce a wide chart into a narrow desktop group.
    const width = compact
      ? w
      : item.children.reduce(
          (size, child) =>
            Math.max(
              size,
              child.payload ? widgetSize(child.payload.kind).minW : 1,
            ),
          w,
        );
    const children = createLayout<Widget>(
      item.children.map((child) => tile(child, width, item.i)),
      // Honor an explicitly stored compact height on restore. Older boards
      // without compact geometry and live transfers may still need to grow.
      previous
        ? { ...policy, cols: width }
        : {
            allowOverlap: policy.allowOverlap,
            cols: width,
            rows: item.compact?.h,
          },
    );
    const height = children.reduce(
      (size, child) => Math.max(size, child.y + child.h),
      h,
    );
    const grew = width !== w || height !== h;
    // A transfer has to fit a pinned group at both breakpoints.
    if (previous && item.static && grew) return previous;
    const input = {
      ...item,
      children,
      h: height,
      minW: compact ? compactCols : groupSize.minW,
      w: width,
      x: grew ? undefined : x,
      y: grew ? undefined : y,
    };
    inputs.push(input);
    if (
      grew &&
      x !== undefined &&
      y !== undefined &&
      x + width <= cols &&
      Number.isSafeInteger(y + height)
    ) {
      growing.push({ h: height, i: item.i, input, w: width, x, y });
    }
  }

  // Reserve unchanged cards first, including those after the expanding group.
  // Only groups that no longer fit need automatic placement.
  if (growing.length) {
    const reserved = inputs.filter(
      (item): item is Card => item.x !== undefined && item.y !== undefined,
    );
    const displaced = policy.allowOverlap
      ? new Set<string>()
      : displacedByPriority([reserved, growing]);
    for (const { i, input, x, y } of growing) {
      if (displaced.has(i)) continue;
      input.x = x;
      input.y = y;
    }
  }
  return createLayout<Widget>(inputs, {
    allowOverlap: policy.allowOverlap,
    cols,
  });
}

export function compactLayout(items: Card[], grid = defaultGrid): Card[] {
  return project(items, true, grid);
}

/** Check a single transfer against the inactive layout without rebuilding the board. */
export function createDropCheck(
  items: Card[],
  compact: boolean,
  grid = defaultGrid,
) {
  if (!items.some((item) => item.static && item.children)) return () => true;
  const other = compact ? items : compactLayout(items, grid);
  const { compactor } = gridPolicy(grid);
  const pinned = new Map<string, Card>();
  const widgets = new Map<string, Card>();
  for (const item of other) {
    if (!item.children) widgets.set(item.i, item);
    else {
      if (item.static) pinned.set(item.i, item);
      for (const child of item.children) widgets.set(child.i, child);
    }
  }
  return (next: Card[]) => {
    for (const target of next) {
      if (!target.static || !target.children) continue;
      const group = pinned.get(target.i);
      if (!group?.children || target.children.length === group.children.length)
        continue;
      if (target.children.length < group.children.length) {
        // A pinned source must fit after rewrapping on the inactive screen too.
        if (compactor) {
          const ids = new Set(target.children.map((child) => child.i));
          const remaining = group.children.filter((child) => ids.has(child.i));
          const wrapped = compactor(remaining, {
            cols: group.w,
            rows: group.h,
          });
          if (wrapped.length !== remaining.length) return false;
        }
        continue;
      }
      // transferItem appends the incoming widget. Its old parent has no
      // bearing on the new automatic position, only its dimensions matter.
      const incoming = widgets.get(
        target.children[target.children.length - 1].i,
      );
      // A new catalog widget has no previous geometry. Project its default
      // size at the other breakpoint just as saveDesktop/saveCompact will.
      const previous = incoming ? [group, incoming] : [group];
      if (project([target], !compact, grid, previous) === previous)
        return false;
    }
    return true;
  };
}

// Both projections retain the input order. Store compact geometry next to each desktop card.
function combine(desktop: Card[], compact: Card[]): Card[] {
  return desktop.map((item, index) => {
    const small = compact[index];
    if (item.children && small.children) {
      return {
        ...item,
        children: combine(item.children, small.children),
        compact: position(small),
      };
    }
    return item.payload
      ? {
          ...item,
          payload: { ...item.payload, compact: position(small) },
        }
      : item;
  });
}

// Give pinned cards priority when leaving overlap mode or making room for
// taller groups. Keep the original order so combine can pair both layouts.
function separate(items: Card[]): LayoutInput<Widget>[] {
  const displaced = displacedByPriority([
    items.filter((item) => item.static),
    items.filter((item) => !item.static),
  ]);
  return items.map((item) =>
    displaced.has(item.i) ? { ...item, x: undefined, y: undefined } : item,
  );
}

// Menu actions, history and the grid must agree on both sets of coordinates.
export function applyPolicy(
  items: Card[],
  grid: GridSettings,
  previousGrid: GridSettings,
): Card[] {
  const policy = gridPolicy(grid);
  const unstack = previousGrid.collision === 'overlap';
  if (policy.allowOverlap || (!unstack && grid.packing === 'none'))
    return items;

  function pack(cards: Card[], cols: number) {
    if (!unstack && !policy.compactor)
      return createLayout<Widget>(cards, { ...policy, cols });

    // Separating stacked children and wrapping unequal heights can need
    // more rows. Size each group before the grid validates its children.
    const sized = cards.map((card) => {
      if (!card.children) return card;
      const children = createLayout<Widget>(
        unstack ? separate(card.children) : card.children,
        { ...policy, cols: card.w },
      );
      const h = children.reduce(
        (height, child) => Math.max(height, child.y + child.h),
        card.h,
      );
      return { ...card, children, h };
    });
    return createLayout<Widget>(separate(sized), { ...policy, cols });
  }
  return combine(
    pack(items, desktopCols),
    pack(compactLayout(items, previousGrid), compactCols),
  );
}

export function saveCompact(
  items: Card[],
  compact: Card[],
  grid = defaultGrid,
): Card[] {
  const desktop = project(compact, false, grid, items);
  return desktop === items ? items : combine(desktop, compact);
}

export function saveDesktop(
  items: Card[],
  next: Card[],
  grid = defaultGrid,
): Card[] {
  const previous = compactLayout(items, grid);
  const compact = project(next, true, grid, previous);
  return compact === previous ? items : combine(next, compact);
}
