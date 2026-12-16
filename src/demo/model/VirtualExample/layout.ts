import { createLayout, type LayoutItem } from '../../../components/BoardGrid';
import {
  columns,
  type defaultSettings,
  groupCount,
  kinds,
  metrics,
} from './constant';

export type Settings = typeof defaultSettings;
export type Variant = keyof typeof columns;
type Layouts = Record<Variant, LayoutItem<Metric>[]>;

export type Metric = {
  kind: keyof typeof metrics;
  number: number;
  value: number;
};

// Keep the same sample values and IDs across layouts, remounts and resets.
function groupMetrics(index: number): Metric[] {
  const orders = 640 + ((index * 137) % 1800);
  const average = 2150 + ((index * 53) % 1200);
  const visits = orders * (19 + (index % 17)) + 317;
  const pending = Math.round(orders * 0.16);
  const returns = Math.round(orders * 0.03);
  const values = {
    average,
    conversion: (orders / visits) * 100,
    customers: Math.round(orders * 0.78),
    delivered: orders - pending - returns,
    orders,
    pending,
    products: Math.round(orders * 2.4),
    returns,
    revenue: orders * average,
    visits,
  };
  return kinds.map((kind, offset) => ({
    kind,
    number: index * kinds.length + offset + 1,
    value: values[kind],
  }));
}

export function initialLayouts(): Layouts {
  const groups = Array.from({ length: groupCount }, (_, i) => groupMetrics(i));
  function layout(cols: number): LayoutItem<Metric>[] {
    const rows = Math.ceil(kinds.length / cols);
    return groups.map((cards, index) => ({
      children: cards.map((payload, offset) => ({
        h: 1,
        i: `widget-${payload.number}`,
        payload,
        resizeHandles: ['se'],
        w: 1,
        x: offset % cols,
        y: Math.floor(offset / cols),
      })),
      h: rows,
      i: `group-${index + 1}`,
      resizeHandles: ['se'],
      title: `Группа ${index + 1}`,
      w: cols,
      x: 0,
      y: index * rows,
    }));
  }
  return { desktop: layout(columns.desktop), mobile: layout(columns.mobile) };
}

// Apply the edit policy to both existing variants. Toggling an option
// must never rebuild the metric data or reset an edited position.
export function configuredLayouts(
  layouts: Layouts,
  settings: Settings,
): Layouts {
  const { autoGrowGroups, autoPlaceOnDrop, resizable } = settings;
  const bounded = !autoGrowGroups && !autoPlaceOnDrop;
  const configure = (items: LayoutItem<Metric>[]) =>
    items.map((group) => ({
      ...group,
      children: group.children?.map((card) => ({
        ...card,
        isBounded: bounded,
      })),
      // The full column of groups needs room for a displacement chain.
      isBounded: bounded && !resizable,
    }));
  return {
    desktop: configure(layouts.desktop),
    mobile: configure(layouts.mobile),
  };
}

export function groupRow(
  layouts: Layouts,
  variant: Variant,
  number: number,
  verticalCompact: boolean,
) {
  const items = layouts[variant];
  const visible = verticalCompact
    ? createLayout(items, { cols: columns[variant], verticalCompact })
    : items;
  return visible.find((item) => item.i === `group-${number}`)?.y;
}

export function label({ payload, title }: LayoutItem<Metric>) {
  return payload
    ? `карточку ${payload.number} «${metrics[payload.kind].name}»`
    : String(title);
}
