import { createLayout, transferItem } from '../../../components/BoardGrid';
import { defaultGrid, gridPolicy } from '../grid';
import { group, widget } from './cards';
import { compactCols, desktopCols, groupSize } from './constant';
import { compactLayout, position, saveCompact, saveDesktop } from './layout';
import type { Card, Kind, Widget } from './types';

export function addWidget(
  items: Card[],
  id: string,
  kind: Kind,
  original?: Card,
  grid = defaultGrid,
  compact = false,
): Card[] {
  const input = widget(kind, id);
  if (original) {
    input.w = original.w;
    input.h = original.h;
    if (original.payload) input.payload = { ...original.payload, kind };
  }
  const policy = gridPolicy(grid);
  const next = createLayout<Widget>([...items, input], {
    ...policy,
    cols: desktopCols,
  });
  const dashboard = saveDesktop(items, next, grid);
  const owner =
    original && items.find((item) => item.children?.includes(original));
  if (!owner) return dashboard;

  // Resolve collisions on the visible grid. The root copy also retains both
  // sizes if the visible grid or a pinned group on the other grid rejects it.
  const visible = compact ? compactLayout(dashboard, grid) : dashboard;
  const grouped = transferItem(visible, id, {
    ...policy,
    autoPlace: true,
    cols: compact ? compactCols : desktopCols,
    to: [owner.i],
  });
  if (grouped === visible) return dashboard;
  return compact
    ? saveCompact(dashboard, grouped, grid)
    : saveDesktop(dashboard, grouped, grid);
}

function canMoveWidget(item: Card) {
  return (
    !item.children &&
    !item.static &&
    item.isDraggable !== false &&
    !item.isBounded
  );
}

export function availableForGroup(items: Card[]): Card[] {
  return items.filter(canMoveWidget);
}

export function widgetDestinations(
  items: Card[],
  card: Card,
  cols: number,
  canDrop: (next: Card[]) => boolean,
  grid = defaultGrid,
) {
  if (!canMoveWidget(card)) return [];
  const groups = items.filter((item) => item.children);
  const current = groups.find((item) =>
    item.children?.some((child) => child.i === card.i),
  );
  const targets: (Card | null)[] = groups.filter((item) => item !== current);
  if (current) targets.unshift(null);
  const policy = gridPolicy(grid);
  // Removing a card can make two short rows wrap into two taller ones.
  const checkSource = !!current?.static && !!policy.compactor;
  return targets.map((target) => {
    const next = transferItem(items, card.i, {
      ...policy,
      autoPlace: true,
      cols,
      from: current ? [current.i] : [],
      to: target ? [target.i] : [],
    });
    const disabled =
      next === items || ((checkSource || !!target?.static) && !canDrop(next));
    return { disabled, next, target };
  });
}

export function createGroup(
  items: Card[],
  id: string,
  title: string,
  selected: ReadonlySet<string>,
  grid = defaultGrid,
): Card[] {
  const members = availableForGroup(items).filter((item) =>
    selected.has(item.i),
  );
  const moved = new Set(members);
  const cols = groupSize.w;
  const policy = gridPolicy(grid);
  const children = createLayout<Widget>(
    members.map((item) => ({
      ...item,
      w: Math.min(cols, item.w),
      x: undefined,
      y: undefined,
    })),
    { ...policy, cols },
  );
  const h = children.reduce(
    (height, child) => Math.max(height, child.y + child.h),
    groupSize.h,
  );
  return createLayout<Widget>(
    [
      ...items.filter((item) => !moved.has(item)),
      { ...group(id, title), children, h },
    ],
    { ...policy, cols: desktopCols },
  );
}

export function editCard(
  items: Card[],
  id: string,
  edit: (item: Card) => Card | null,
): Card[] {
  return items.flatMap((item) => {
    if (item.i === id) return edit(item) ?? [];
    if (!item.children) return item;
    return { ...item, children: editCard(item.children, id, edit) };
  });
}

export function ungroup(items: Card[], id: string): Card[] {
  return items.flatMap((item) =>
    item.i === id && item.children
      ? item.children.map((child) => ({ ...child, ...position(child, item) }))
      : item,
  );
}
