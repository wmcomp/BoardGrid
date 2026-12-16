import type { Interaction } from './context.js';
import type { BoardInteractionEvent } from './events.js';
import { type ProjectedChange, tryGroupGrowth } from './groupMove.js';
import {
  calculateLayout,
  getCompactType,
  sharesColumns,
  sharesRows,
} from './layout.js';
import { findGrid, itemAt, rebuildLayout, sameGeometry } from './layoutTree.js';
import { surfaceCellSize } from './measures.js';
import type { prepareDrop } from './pointerDrop.js';
import type { Surface } from './surface.js';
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
  button: Element,
  cleanup: () => void,
) {
  const grid = state.grid;
  const { board, items, cols, rows, path } = grid;
  const initialItem = items[index];
  const cellSize =
    handle && typeof initialItem.aspectRatio === 'object'
      ? surfaceCellSize(button.closest('[data-board-grid]'), grid)
      : board.options.cellSize;
  const packing = getCompactType(board.options);
  let started = false;
  const preview: { current: ProjectedChange<T> } = {
    current: { dx: 0, dy: 0, items },
  };
  let showingGrowth = false;

  function project(
    dx: number,
    dy: number,
    previousResize?: ProjectedChange<T>,
  ): ProjectedChange<T> {
    const options = state.grid.board.options;
    const local = calculateLayout(
      items,
      index,
      dx,
      dy,
      { ...options, cellSize, cols, keepGroupTargets: true, rows },
      handle,
      options === board.options && !previousResize?.grown
        ? previousResize
        : undefined,
    );
    const canGrow = handle
      ? board.autoGrowGroupsOnResize
      : board.autoGrowGroups;
    const change =
      canGrow && path.length
        ? tryGroupGrowth(
            { ...grid, board: state.grid.board, cellSize },
            index,
            dx,
            dy,
            local,
            handle,
          )
        : local;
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
    return keepGroups ? { dx: change.dx, dy: change.dy, items } : change;
  }

  // An inline constraint may be equivalent to its predecessor. Replaying the
  // requested offset (not the final cell after packing) detects a real change.
  function valid() {
    const { dx, dy, items, grown } = preview.current;
    if (!dx && !dy) return true;
    const next = project(dx, dy);
    return (
      sameGeometry(next.grown ?? board.items, grown ?? board.items) &&
      sameGeometry(next.items, items)
    );
  }

  function editedLayout(surface: Surface<T>, next: LayoutItem<T>[]) {
    if (preview.current.grown) return preview.current.grown;
    if (!surface.path.length) return next;
    const root = surface.board.items;
    const nested = findGrid(root, surface.path);
    return nested ? rebuildLayout(nested.parent, next) : root;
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
        (next && next !== items ? editedLayout(grid, next) : board.items),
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
    const { grown } = preview.current;
    if (grown || showingGrowth) {
      board.setGrowth(grown ? { layouts: grown, path } : undefined);
      showingGrowth = !!grown;
    }
    notify('update', preview.current.items, transfer);
  }

  const controller = new AbortController();
  const { signal } = controller;
  // Some browsers silently ignore the signal option on addEventListener.
  function listen<K extends keyof GlobalEventHandlersEventMap>(
    target: GlobalEventHandlers,
    type: K,
    listener: (event: GlobalEventHandlersEventMap[K]) => void,
    capture = false,
  ) {
    target.addEventListener(type, listener, capture);
    signal.addEventListener(
      'abort',
      () => target.removeEventListener(type, listener, capture),
      { once: true },
    );
  }
  function finish(next?: LayoutItem<T>[], transfer?: Transfer<T>) {
    if (signal.aborted) return;
    controller.abort();
    observer.disconnect();
    state.active = undefined;
    if (showingGrowth) board.setGrowth();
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
      (compactor ||
        constrainPosition ||
        constrainSize ||
        initialItem.constraints?.length ||
        preview.current.grown) &&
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
      current.board.onChange?.(editedLayout(current, next));
  }
  const cancel = () => finish();
  // Removing a focused custom handle need not fire blur or lostpointercapture.
  // Watch only its ancestor chain, not every mutation inside the widgets.
  const view = button.ownerDocument.defaultView ?? window;
  const observer = new view.MutationObserver(() => {
    if (!button.isConnected || button.matches(':disabled')) cancel();
  });
  observer.observe(button, { attributeFilter: ['disabled'] });
  for (let node = button.parentElement; node; node = node.parentElement) {
    observer.observe(node, {
      attributeFilter: node.localName === 'fieldset' ? ['disabled'] : undefined,
      childList: true,
    });
  }
  state.active = { cancel, valid };
  listen(view, 'keydown', (key) => {
    if (!key.defaultPrevented && key.key === 'Escape') cancel();
  });
  listen(view, 'blur', cancel);
  return {
    activate,
    cancel,
    confirm,
    listen,
    preview,
    project,
    signal,
    update,
    view,
  };
}
