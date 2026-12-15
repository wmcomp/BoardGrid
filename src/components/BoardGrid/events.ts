import type { PropsWithChildren } from 'react';
import type { Interaction } from './context.js';
import type { LayoutInput, LayoutItem } from './types.js';

export type BoardInteractionEvent<T extends object = PropsWithChildren> =
  Interaction & {
    /** Location before the gesture. Coordinates are local to each path. */
    path: readonly string[];
    initialItem: LayoutItem<T>;
    /** Current preview, or the restored item on cancellation. */
    item: LayoutItem<T>;
    /** Root of the board containing item. */
    layouts: LayoutItem<T>[];
    destinationPath?: readonly string[];
    cancelled: boolean;
  };

type Listener<T extends object> = (event: BoardInteractionEvent<T>) => void;

export type BoardEvents<T extends object = PropsWithChildren> = {
  onDragStart?: Listener<T>;
  onDrag?: Listener<T>;
  onDragStop?: Listener<T>;
  onResizeStart?: Listener<T>;
  onResize?: Listener<T>;
  onResizeStop?: Listener<T>;
};

export type DropContext = {
  event: DragEvent | TouchEvent;
  path: readonly string[];
  cols: number;
  rows?: number;
  /** Matched catalog element for touch, native DataTransfer for HTML drag. */
  source?: Element;
  dataTransfer: DataTransfer | null;
};

export type DropConfig<T extends object = PropsWithChildren> = {
  enabled?: boolean;
  /** Provide a preview during dragover. Read protected data on drop only. */
  item: LayoutInput<T> | ((context: DropContext) => LayoutInput<T> | false);
  /** May veto the drop or change its size. Rechecked at commit. */
  onDragOver?: (
    context: DropContext,
  ) => { w?: number; h?: number } | false | undefined;
  /** Opt in to dragging touch items by matching an external catalog selector. */
  touchSource?: string;
};

export type BoardDropEvent<T extends object = PropsWithChildren> =
  DropContext & {
    item: LayoutItem<T>;
    layouts: LayoutItem<T>[];
  };

export function itemAt<T extends object>(
  root: LayoutItem<T>[],
  path: readonly string[],
  id: string,
) {
  let items = root;
  for (const part of path) {
    const group = items.find((item) => item.i === part);
    if (!group?.children) return;
    items = group.children;
  }
  return items.find((item) => item.i === id);
}
