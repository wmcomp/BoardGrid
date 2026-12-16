import { createLayout, transferItem } from '../../../components/BoardGrid';
import { group, widget } from './cards';
import { compactCols, desktopCols, groupSize } from './constant';
import { compactLayout, position, saveCompact, saveDesktop } from './layout';
import type { Card, Kind, Widget } from './types';

export function addWidget(
  items: Card[],
  id: string,
  kind: Kind,
  original?: Card,
  preventCollision = false,
  compact = false,
): Card[] {
  const input = widget(kind, id);
  if (original) {
    input.w = original.w;
    input.h = original.h;
    if (original.payload) input.payload = { ...original.payload, kind };
  }
  const next = createLayout<Widget>([...items, input], { cols: desktopCols });
  const dashboard = saveDesktop(items, next);
  const owner =
    original && items.find((item) => item.children?.includes(original));
  if (!owner) return dashboard;

  // Resolve collisions on the visible grid. The root copy also retains both
  // sizes if the visible grid or a pinned group on the other grid rejects it.
  const visible = compact ? compactLayout(dashboard) : dashboard;
  const grouped = transferItem(visible, id, {
    autoPlace: true,
    cols: compact ? compactCols : desktopCols,
    preventCollision,
    to: [owner.i],
  });
  if (grouped === visible) return dashboard;
  return compact
    ? saveCompact(dashboard, grouped)
    : saveDesktop(dashboard, grouped);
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
  verticalCompact: boolean,
  preventCollision = false,
) {
  if (!canMoveWidget(card)) return [];
  const groups = items.filter((item) => item.children);
  const current = groups.find((item) =>
    item.children?.some((child) => child.i === card.i),
  );
  const targets: (Card | null)[] = groups.filter((item) => item !== current);
  if (current) targets.unshift(null);
  return targets.map((target) => {
    const next = transferItem(items, card.i, {
      autoPlace: true,
      cols,
      from: current ? [current.i] : [],
      preventCollision,
      to: target ? [target.i] : [],
      verticalCompact,
    });
    // Only the receiving group can grow on the other screen.
    const disabled = next === items || (!!target?.static && !canDrop(next));
    return { disabled, next, target };
  });
}

export function createGroup(
  items: Card[],
  id: string,
  title: string,
  selected: ReadonlySet<string>,
): Card[] {
  const members = availableForGroup(items).filter((item) =>
    selected.has(item.i),
  );
  const moved = new Set(members);
  const cols = groupSize.w;
  const children = createLayout<Widget>(
    members.map((item) => ({
      ...item,
      w: Math.min(cols, item.w),
      x: undefined,
      y: undefined,
    })),
    { cols },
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
    { cols: desktopCols },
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
