import type { LayoutInput } from '../../../components/BoardGrid';
import { catalog, compactCols, groupSize, widgetSizes } from './constant';
import type { Kind, Widget } from './types';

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

export function widget(kind: Kind, id: string): LayoutInput<Widget> {
  return {
    ...widgetSize(kind),
    i: id,
    payload: { kind, name: catalog[kind] },
    resizeHandles: ['se'],
  };
}

export function group(id: string, title: string): LayoutInput<Widget> {
  return {
    ...groupSize,
    children: [],
    i: id,
    resizeHandles: ['se'],
    title,
  };
}
