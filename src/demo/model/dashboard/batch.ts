import { createLayout, type LayoutInput } from '../../../components/BoardGrid';
import type { GridSettings } from '../grid';
import { group, newId, widget, widgetSize } from './cards';
import {
  desktopCols,
  groupSize,
  groupTopics,
  metricKinds,
  widgetSizes,
} from './constant';
import { saveDesktop } from './layout';
import type { Card, Widget } from './types';

export function canGroupWidgets(items: Card[]) {
  return items.some(
    ({ payload, static: pinned }) =>
      !pinned &&
      payload &&
      groupTopics.some((topic) =>
        topic.kinds.some((kind) => kind === payload.kind),
      ),
  );
}

// Move existing widgets without changing their identity, names or the other groups.
export function groupWidgets(items: Card[], grid: GridSettings): Card[] {
  const ids = new Set(
    items.flatMap((card) => [
      card.i,
      ...(card.children ?? []).map((child) => child.i),
    ]),
  );
  const moved = new Set<Card>();
  const groups: LayoutInput<Widget>[] = [];
  for (const topic of groupTopics) {
    const members = topic.kinds.flatMap((kind) =>
      items.filter((card) => !card.static && card.payload?.kind === kind),
    );
    if (!members.length) continue;
    const children = createLayout<Widget>(
      members.map((card) => {
        moved.add(card);
        const size = card.payload && widgetSize(card.payload.kind);
        const fillRow =
          size && size.minW > widgetSizes.metric.minW && card.w === size.w;
        return {
          ...card,
          w: fillRow ? groupSize.w : Math.min(card.w, groupSize.w),
          x: undefined,
          y: undefined,
        };
      }),
      { cols: groupSize.w },
    );
    groups.push({
      ...group(ids.has(topic.id) ? newId() : topic.id, topic.title),
      children,
      h: children.reduce(
        (height, child) => Math.max(height, child.y + child.h),
        groupSize.h,
      ),
    });
  }
  const next = createLayout<Widget>(
    [...groups, ...items.filter((card) => !moved.has(card))],
    {
      allowOverlap: grid.collision === 'overlap',
      cols: desktopCols,
    },
  );
  // Moving into a group changes local coordinates, but the compact layout
  // keeps the user's widget sizes just as it does for manual grouping.
  return saveDesktop(items, next, grid);
}

// A batch adds normal editable groups below the current board. Both widths
// place the new cards separately, leaving the saved geometry of existing cards intact.
export function appendGroups(
  items: Card[],
  count: number,
  size: number,
): Card[] {
  if (!count) return items;
  const names = new Set(items.map((item) => item.title));
  let number = 0;
  let y = items.reduce((height, card) => Math.max(height, card.y + card.h), 0);
  const extra = Array.from({ length: count }, () => {
    do {
      number++;
    } while (names.has(`Группа ${number}`));
    const children = createLayout<Widget>(
      metricKinds.slice(0, size).map((kind) => widget(kind, newId(), number)),
      { cols: desktopCols },
    );
    const h = children.reduce(
      (height, child) => Math.max(height, child.y + child.h),
      groupSize.minH,
    );
    const card = {
      ...group(newId(), `Группа ${number}`),
      children,
      h,
      w: desktopCols,
      x: 0,
      y,
    };
    y += h;
    return card;
  });
  return [...items, ...extra];
}
