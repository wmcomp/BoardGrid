import {
  createLayout,
  displacedByPriority,
  type GridBox,
  type LayoutInput,
} from '../../../components/BoardGrid';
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
function project(items: Card[], compact: boolean, previous?: Card[]): Card[] {
  const rootIds = new Set(items.map((item) => item.i));
  const old = new Map<string, { card: Card; parent?: Card }>();
  for (const card of previous ?? []) {
    old.set(card.i, { card });
    for (const child of card.children ?? [])
      old.set(child.i, { card: child, parent: card });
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
      { cols: width, rows: !previous ? item.compact?.h : undefined },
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
    const displaced = displacedByPriority([reserved, growing]);
    for (const { i, input, x, y } of growing) {
      if (displaced.has(i)) continue;
      input.x = x;
      input.y = y;
    }
  }
  return createLayout<Widget>(inputs, { cols });
}

export function compactLayout(items: Card[]): Card[] {
  return project(items, true);
}

/** Check a single transfer against the inactive layout without rebuilding the board. */
export function createDropCheck(items: Card[], compact: boolean) {
  if (!items.some((item) => item.static && item.children)) return () => true;
  const other = compact ? items : compactLayout(items);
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
      if (!group?.children || target.children.length <= group.children.length)
        continue;
      // transferItem appends the incoming widget. Its old parent has no
      // bearing on the new automatic position, only its dimensions matter.
      const incoming = widgets.get(
        target.children[target.children.length - 1].i,
      );
      if (!incoming) return false;
      const previous = [group, incoming];
      return project([target], !compact, previous) !== previous;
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

// Keep menu actions, pinning and history in sync with the visible positions.
export function collapseRows(items: Card[]): Card[] {
  return combine(
    createLayout<Widget>(items, { cols: desktopCols, verticalCompact: true }),
    createLayout<Widget>(compactLayout(items), {
      cols: compactCols,
      verticalCompact: true,
    }),
  );
}

export function saveCompact(items: Card[], compact: Card[]): Card[] {
  const desktop = project(compact, false, items);
  return desktop === items ? items : combine(desktop, compact);
}

export function saveDesktop(items: Card[], next: Card[]): Card[] {
  const previous = compactLayout(items);
  const compact = project(next, true, previous);
  return compact === previous ? items : combine(next, compact);
}
