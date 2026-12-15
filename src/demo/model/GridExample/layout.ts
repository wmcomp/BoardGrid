import {
  createLayout,
  type DropContext,
  type LayoutInput,
  type LayoutItem,
} from '../../../components/BoardGrid';
import type { ResponsiveLayouts } from '../../../components/ResponsiveBoardGrid';
import { catalog, columns, initialMetrics, metrics } from './constant';

export type Metric = { kind: keyof typeof metrics };
export type Variant = keyof typeof columns;
export type Collision = 'push' | 'prevent' | 'overlap';

function metric(
  kind: Metric['kind'],
  i: string,
  cols: number,
): LayoutInput<Metric> {
  return {
    h: 2,
    i,
    minH: 2,
    payload: { kind },
    resizeHandles: ['se'],
    w: cols === columns.desktop ? 2 : 1,
  };
}

export function initialLayouts(): ResponsiveLayouts<Metric> {
  function cards(variant: Variant) {
    return initialMetrics.map((kind, index) => ({
      ...metric(kind, kind, columns[variant]),
      x:
        variant === 'desktop'
          ? (index % 2) * 3 + Math.floor(index / 2)
          : index % 2,
      y: Math.floor(index / 2) * 3,
    }));
  }
  return { desktop: cards('desktop'), mobile: cards('mobile') };
}

export function catalogItem(kind: Metric['kind'], count: number, cols: number) {
  return metric(kind, `extra-${count + 1}`, cols);
}

export function catalogType(kind: Metric['kind']) {
  return `application/x-board-grid-${kind}`;
}

export function droppedKind({ dataTransfer, source }: DropContext) {
  return catalog.find(
    (kind) =>
      source?.getAttribute('data-example-catalog') === kind ||
      dataTransfer?.types.includes(catalogType(kind)),
  );
}

export function label(item: LayoutItem<Metric>) {
  return item.payload ? metrics[item.payload.kind].name : item.i;
}

// An overlap is valid in only one mode. When leaving it, keep the first
// card at each occupied position and automatically place the others.
export function separate(
  layouts: ResponsiveLayouts<Metric>,
): ResponsiveLayouts<Metric> {
  function resolve(variant: Variant) {
    const cols = columns[variant];
    const items = createLayout(layouts[variant] ?? [], {
      allowOverlap: true,
      cols,
    });
    const placed: LayoutItem<Metric>[] = [];
    const inputs = items.map((item) => {
      const occupied = placed.some(
        (other) =>
          item.x < other.x + other.w &&
          other.x < item.x + item.w &&
          item.y < other.y + other.h &&
          other.y < item.y + item.h,
      );
      if (occupied) return { ...item, x: undefined };
      placed.push(item);
      return item;
    });
    return createLayout(inputs, { cols });
  }
  return { desktop: resolve('desktop'), mobile: resolve('mobile') };
}
