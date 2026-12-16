import {
  type PropsWithChildren,
  useInsertionEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { emptyLayouts } from './constant.js';
import type { BoardInteractionEvent } from './events.js';
import { createLayout, type GridOptions, updateLayout } from './layout.js';
import type { BoardGridProps } from './props.js';
import { type TransferOptions, transferItem } from './transfer.js';
import type { LayoutInput, LayoutItem, ResizeHandle } from './types.js';
import { useGridOptions } from './useGridOptions.js';

export type UseBoardGridOptions<T extends object = PropsWithChildren> =
  GridOptions & {
    autoGrowGroups?: boolean;
    autoGrowGroupsOnResize?: boolean;
    /** Provide layouts to control edits externally, or defaultLayouts for local edits. */
    layouts?: readonly LayoutInput<T>[];
    defaultLayouts?: readonly LayoutInput<T>[];
    onChange?: (next: LayoutItem<T>[]) => void;
  };

/** Reuse the same operations for custom toolbars and the built-in controls. */
export function useBoardGrid<T extends object = PropsWithChildren>(
  props: UseBoardGridOptions<T> = {},
) {
  const options = useGridOptions(props);
  const [local, setLocal] = useState<readonly LayoutInput<T>[]>(
    props.defaultLayouts ?? emptyLayouts,
  );
  const [interaction, setInteraction] = useState<BoardInteractionEvent<T>>();
  const input = props.layouts ?? local;
  const layouts = useMemo(() => createLayout(input, options), [input, options]);
  const controlled = props.layouts !== undefined;

  // Commands in a batch share a draft. Publish the committed layout before
  // child refs and layout effects can issue commands, never during render.
  const current = useRef(layouts);
  const [, reconcile] = useReducer((revision: number) => revision + 1, 0);
  useInsertionEffect(() => {
    current.current = layouts;
  });

  function change(next: LayoutItem<T>[]) {
    if (next === current.current || (controlled && !props.onChange))
      return next;
    current.current = next;
    if (controlled) reconcile();
    else setLocal(next);
    props.onChange?.(next);
    return next;
  }

  const stop = () => setInteraction(undefined);
  const gridProps: BoardGridProps<T> = {
    ...options,
    autoGrowGroups: props.autoGrowGroups,
    autoGrowGroupsOnResize: props.autoGrowGroupsOnResize,
    layouts: input,
    onChange: controlled && !props.onChange ? undefined : change,
    onDrag: setInteraction,
    onDragStart: setInteraction,
    onDragStop: stop,
    onResize: setInteraction,
    onResizeStart: setInteraction,
    onResizeStop: stop,
  };
  return {
    gridProps,
    interaction,
    layouts,
    move: (id: string, dx: number, dy: number) =>
      change(updateLayout(current.current, id, dx, dy, options)),
    resize: (id: string, dx: number, dy: number, handle: ResizeHandle = 'se') =>
      change(updateLayout(current.current, id, dx, dy, options, handle)),
    setLayouts: (next: readonly LayoutInput<T>[]) =>
      change(createLayout(next, options)),
    transfer: (
      id: string,
      target: Pick<TransferOptions, 'from' | 'to' | 'position' | 'autoPlace'>,
    ) => change(transferItem(current.current, id, { ...options, ...target })),
  };
}
