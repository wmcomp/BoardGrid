import type { Interaction } from './context.js';
import { type BoardInteractionEvent, itemAt } from './events.js';
import {
  calculateLayout,
  getCompactType,
  type LayoutChange,
  sharesColumns,
  sharesRows,
} from './layout.js';
import type { prepareDrop } from './pointerDrop.js';
import { type Surface, sameGeometry } from './surface.js';
import { replace } from './transfer.js';
import type { LayoutItem, ResizeHandle } from './types.js';

type Phase = 'start' | 'update' | 'stop';
type Transfer<T extends object> = ReturnType<typeof prepareDrop<T>>;

export type KeyboardListener<T extends object> = (
  event: BoardInteractionEvent<T>,
  phase: Phase,
) => void;
export type Preview<T extends object> = Interaction & {
  items: LayoutItem<T>[];
  minHeight?: number;
  reservedRows?: number;
  afterLayout?: () => void;
};

// Each surface owns a single session. Controls keep stable identities and read
// current props here, while calculations always start from the original layout.
export type GestureState<T extends object> = {
  grid: Surface<T>;
  onKeyboardEvent?: KeyboardListener<T>;
  setPreview: (preview?: Preview<T>) => void;
  ignoreClick: boolean;
  active?: { cancel: () => void; valid: () => boolean };
  keyboard?: {
    id: string;
    handle?: ResizeHandle;
    step: (dx: number, dy: number) => void;
    confirm: () => void;
  };
  focus?: HTMLButtonElement;
};

export function beginGesture<T extends object>(
  state: GestureState<T>,
  index: number,
  mode: Interaction['mode'],
  handle: ResizeHandle | undefined,
  cleanup: () => void,
) {
  const { board, items, cols, rows, path } = state.grid;
  const initialItem = items[index];
  const packing = getCompactType(board.options);
  let started = false;
  const preview = { current: { dx: 0, dy: 0, items } };

  function project(dx: number, dy: number, previousResize?: LayoutChange<T>) {
    const options = state.grid.board.options;
    const change = calculateLayout(
      items,
      index,
      dx,
      dy,
      { ...options, cols, keepGroupTargets: true, rows },
      handle,
      options === board.options ? previousResize : undefined,
    );
    const next = change.items;
    if (
      handle ||
      next === items ||
      items[index].children ||
      board.options.allowOverlap
    )
      return change;
    // Groups can close a gap in another row or column, but should not
    // slide away from a card moving over them.
    const keepGroups = next.some(
      (card, i) =>
        card.children &&
        card !== items[i] &&
        (packing === 'horizontal'
          ? card.y !== items[i].y || sharesRows(card, next[index])
          : card.x !== items[i].x || sharesColumns(card, next[index])),
    );
    return keepGroups ? { ...change, items } : change;
  }

  // An inline constraint may be equivalent to its predecessor. Replaying the
  // requested offset (not the final cell after packing) detects a real change.
  function valid() {
    const { dx, dy, items } = preview.current;
    return (!dx && !dy) || sameGeometry(project(dx, dy).items, items);
  }

  function notify(
    phase: Phase,
    next?: LayoutItem<T>[],
    transfer?: Transfer<T>,
  ) {
    const { events } = state.grid.board;
    const callback = handle
      ? phase === 'start'
        ? events.onResizeStart
        : phase === 'update'
          ? events.onResize
          : events.onResizeStop
      : phase === 'start'
        ? events.onDragStart
        : phase === 'update'
          ? events.onDrag
          : events.onDragStop;
    const keyboard = mode === 'keyboard' ? state.onKeyboardEvent : undefined;
    if (!callback && !keyboard) return;
    const event: BoardInteractionEvent<T> = {
      cancelled: phase === 'stop' && !next,
      destinationPath: transfer?.destinationPath,
      handle,
      id: initialItem.i,
      initialItem,
      item: transfer
        ? (itemAt(transfer.layouts, transfer.destinationPath, initialItem.i) ??
          initialItem)
        : (next?.[index] ?? initialItem),
      layouts:
        transfer?.layouts ??
        (next && next !== items
          ? replace(board.items, path, next)
          : board.items),
      mode,
      path,
    };
    callback?.(event);
    keyboard?.(event, phase);
  }

  const activate = () => {
    if (started) return;
    started = true;
    notify('start', items);
  };
  function update(transfer?: Transfer<T>) {
    notify('update', preview.current.items, transfer);
  }

  const controller = new AbortController();
  const { signal } = controller;
  // Some browsers silently ignore the signal option on addEventListener.
  function listen<K extends keyof GlobalEventHandlersEventMap>(
    target: GlobalEventHandlers,
    type: K,
    listener: (event: GlobalEventHandlersEventMap[K]) => void,
  ) {
    target.addEventListener(type, listener);
    signal.addEventListener(
      'abort',
      () => target.removeEventListener(type, listener),
      { once: true },
    );
  }
  function finish(next?: LayoutItem<T>[], transfer?: Transfer<T>) {
    if (signal.aborted) return;
    controller.abort();
    state.active = undefined;
    state.setPreview();
    cleanup();
    if (started) notify('stop', next, transfer);
  }

  function confirm(transfer?: Transfer<T>) {
    if (signal.aborted) return;
    // A stable callback may read changing permissions. Transfers already
    // validate the destination on release, local edits need a final check.
    const { compactor, constrainPosition, constrainSize } =
      state.grid.board.options;
    if (
      !transfer &&
      (compactor || constrainPosition || constrainSize) &&
      !valid()
    ) {
      finish();
      return;
    }
    const next = preview.current.items;
    finish(next, transfer);
    if (transfer) {
      transfer.commit();
      return;
    }
    const current = state.grid;
    if (!sameGeometry(next, current.items))
      current.board.onChange?.(
        replace(current.board.items, current.path, next),
      );
  }
  const cancel = () => finish();
  state.active = { cancel, valid };
  listen(window, 'keydown', (key) => {
    if (!key.defaultPrevented && key.key === 'Escape') cancel();
  });
  listen(window, 'blur', cancel);
  return {
    activate,
    cancel,
    confirm,
    listen,
    preview,
    project,
    signal,
    update,
  };
}
