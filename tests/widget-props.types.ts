import type { BoardGridProps, LayoutInput } from '@vauweb/board-grid';
import { createLayout, type LayoutItem } from '@vauweb/board-grid/core';

type Metric = { name: string };
const component = ({ name }: Metric) => name.toUpperCase();
const payload = { name: 'Orders' };
const box = { h: 1, i: 'metric', w: 1, x: 0, y: 0 };
declare const maybePayload: Metric | undefined;

// Both public shapes must reject missing props, including nested cards.
// @ts-expect-error The component needs a name.
({ component, i: 'metric' }) satisfies LayoutInput<Metric>;
// @ts-expect-error Full geometry does not supply the required props.
({ ...box, component }) satisfies LayoutItem<Metric>;
// @ts-expect-error BoardGrid requires the same props without createLayout.
({ layouts: [{ component, i: 'metric' }] }) satisfies BoardGridProps<Metric>;
// @ts-expect-error The same rule applies inside a group.
createLayout<Metric>([{ children: [{ ...box, component }], i: 'group' }]);
// @ts-expect-error The inferred component props also require a payload.
createLayout([{ component, i: 'metric' }]);
// @ts-expect-error The component cannot always be rendered.
createLayout<Metric>([{ component, i: 'metric', payload: maybePayload }]);
createLayout<Metric>([
  // @ts-expect-error The unsafe callback would receive an undefined name.
  { component: ({ name }) => name.toUpperCase(), i: 'metric' },
]);

const layouts = createLayout<Metric>([
  { i: 'empty' },
  { component: () => 'No data', i: 'empty-widget' },
  { component: ({ name }: Partial<Metric>) => name ?? 'Empty', i: 'note' },
  { children: [], i: 'group' },
  { i: 'data', payload },
  { component: () => 'Empty', i: 'maybe', payload: maybePayload },
  { component: ({ name }) => name.toUpperCase(), i: 'metric', payload },
]);
({ layouts }) satisfies BoardGridProps<Metric>;
createLayout([
  { component, i: 'metric', payload },
]) satisfies LayoutItem<Metric>[];
createLayout([
  { component: ({ name }) => name.toUpperCase(), i: 'metric', payload },
]) satisfies LayoutItem<Metric>[];
createLayout([{ component: () => 'Empty', i: 'empty' }]);
createLayout<{ name?: string }>([
  { component: ({ name }) => name ?? 'Empty', i: 'optional' },
]);

export function createCards<T extends object>(payload: T): LayoutInput<T>[] {
  return [
    { children: [], i: 'group' },
    { i: 'data', payload },
  ];
}
