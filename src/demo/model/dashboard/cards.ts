import type { LayoutInput } from '../../../components/BoardGrid';
import { catalog, compactCols, groupSize, widgetSizes } from './constant';
import type { Card, Kind, Widget } from './types';

/** Disambiguate matching labels using the positions in the visible layout. */
export function positionHints(items: Card[]) {
  function name(item: Card) {
    return (item.payload?.name ?? String(item.title))
      .trim()
      .replace(/\s+/g, ' ');
  }

  function slot(item: Card, label: string) {
    return `${item.x},${item.y}:${label}`;
  }

  const counts = new Map<string, number>();
  const stacks = new Map<string, Map<string, number>>();
  for (const item of items) {
    const label = name(item);
    counts.set(label, (counts.get(label) ?? 0) + 1);
    // Overlap mode can place same-named cards in exactly the same cell.
    const key = slot(item, label);
    const stack = stacks.get(key) ?? new Map<string, number>();
    stack.set(item.i, stack.size + 1);
    stacks.set(key, stack);
  }
  return (item: Card) => {
    const label = name(item);
    if ((counts.get(label) ?? 0) < 2) return '';
    const stack = stacks.get(slot(item, label));
    const suffix = stack && stack.size > 1 ? ` · №${stack.get(item.i)}` : '';
    return ` · столбец ${item.x + 1}, строка ${item.y + 1}${suffix}`;
  };
}

export function newId() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  );
}

export function widgetSize(kind: Kind, compact = false) {
  const wide = kind === 'dynamic' || kind === 'recent';
  const chart = wide || kind === 'sources' || kind === 'categories';
  const size = wide
    ? widgetSizes.wide
    : chart
      ? widgetSizes.chart
      : widgetSizes.metric;
  if (!compact) return size;
  const w = chart ? compactCols : 1;
  return { ...size, minW: w, w };
}

export function widget(
  kind: Kind,
  id: string,
  sample?: number,
): LayoutInput<Widget> {
  return {
    ...widgetSize(kind),
    i: id,
    payload: { kind, name: catalog[kind], sample },
    resizeHandles: ['se'],
  };
}

export function group(id: string, title: string): LayoutInput<Widget> {
  return {
    ...groupSize,
    children: [],
    i: id,
    resizeHandles: ['s', 'se'],
    title,
  };
}
