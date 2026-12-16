import type { BoardGridProps } from './props.js';
import type { LayoutItem, ResizeHandle } from './types.js';

type HiddenRows = {
  start: number;
  end: number;
  display: number;
};

type RowSizing = Pick<
  BoardGridProps,
  'collapsedGroupHeight' | 'rowHeight' | 'gap'
>;

export function collapsedSpan({
  collapsedGroupHeight,
  rowHeight,
  gap = 0,
}: RowSizing) {
  if (!rowHeight || !collapsedGroupHeight || collapsedGroupHeight >= rowHeight)
    return 1;
  const spacing = typeof gap === 'number' ? gap : gap[1];
  return (collapsedGroupHeight + spacing) / (rowHeight + spacing);
}

function preceding<K extends string, R extends Record<K, number>>(
  ranges: readonly R[],
  row: number,
  key: K,
): R | undefined {
  let low = 0;
  let high = ranges.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (ranges[mid][key] <= row) low = mid + 1;
    else high = mid;
  }
  return ranges[low - 1];
}

/** Remove only rows formerly covered by a group, preserving intentional gaps.
 * The two running ends describe the union of all spans up to the next start.
 * Work depends on item count even if a group spans millions of rows. */
export function projectRows<T extends object>(
  items: readonly LayoutItem<T>[],
  collapsed?: ReadonlySet<string>,
  span = 1,
) {
  if (!collapsed?.size) return;
  const hidden: HiddenRows[] = [];
  const short: { row: number; offset: number }[] = [];
  let bottom = 0;
  let visible = 0;
  let removed = 0;
  function record(next: number) {
    const end = Math.min(next, bottom);
    if (end <= visible) return;
    // Only the last visible row can be shorter than one step. A widget
    // alongside a collapsed header still reserves the entire row.
    const start = Math.ceil(visible);
    const display = start - removed;
    if (visible < start) {
      const row = display - 1;
      short.push({ offset: row - short.length * (1 - span), row });
    }
    if (start < end) hidden.push({ display, end, start });
    removed += end - start;
  }
  const height = (item: LayoutItem<T>) =>
    item.children && collapsed.has(item.i) ? span : item.h;
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    record(item.y);
    bottom = Math.max(bottom, item.y + item.h);
    visible = Math.max(visible, item.y + height(item));
  }
  record(bottom);

  function displayRow(row: number) {
    const gap = preceding(hidden, row, 'start');
    return gap ? gap.display + Math.max(0, row - gap.end) : row;
  }

  function layoutRow(row: number) {
    const gap = preceding(hidden, row, 'display');
    return gap ? gap.end + (row - gap.display) : row;
  }

  // Keep keyboard steps and overscan in whole visible rows. Only screen
  // coordinates use a fractional row step for the shorter headers.
  function offset(row: number) {
    const header = preceding(short, row, 'row');
    if (!header) return row;
    const delta = row - header.row;
    return header.offset + (delta < 1 ? delta * span : delta - 1 + span);
  }

  function rowAt(value: number) {
    const header = preceding(short, value, 'offset');
    if (!header) return value;
    const delta = value - header.offset;
    return header.row + (delta < span ? delta / span : delta - span + 1);
  }

  function position(item: LayoutItem<T>) {
    const y = offset(displayRow(item.y));
    const h = height(item);
    return y === item.y && h === item.h ? item : { ...item, h, y };
  }

  // Move the leading edge by visible steps. A collapsed group still carries
  // its full logical height through collision resolution.
  function layoutDelta(item: LayoutItem<T>, dy: number, handle?: ResizeHandle) {
    if (!dy) return 0;
    if (handle ? handle.includes('s') : dy > 0) {
      const bottom = item.y + item.h;
      return layoutRow(displayRow(bottom) - 1 + dy) - (bottom - 1);
    }
    return layoutRow(displayRow(item.y) + dy) - item.y;
  }

  return {
    displayRow,
    height,
    layoutDelta,
    layoutRow,
    offset,
    position,
    rowAt,
    short,
    span,
  };
}

export type RowProjection<T extends object> = ReturnType<typeof projectRows<T>>;

/** Convert a layout row to the visible grid row, e.g. for scroll-to-item. */
export function getDisplayRow<T extends object>(
  items: readonly LayoutItem<T>[],
  collapsedGroups: readonly string[],
  row: number,
  sizing: RowSizing = {},
) {
  const projection = projectRows(
    items,
    new Set(collapsedGroups),
    collapsedSpan(sizing),
  );
  return projection ? projection.offset(projection.displayRow(row)) : row;
}
