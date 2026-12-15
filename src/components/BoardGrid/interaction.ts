import { useLayoutEffect, useRef, useState } from 'react';
import { autoScroll } from './autoScroll.js';
import { arrows, clickTolerance } from './constant.js';
import type { Controls, Interaction } from './context.js';
import {
  calculateLayout,
  countRows,
  type LayoutChange,
  sharesColumns,
} from './layout.js';
import { planTransfer, replace } from './transfer.js';
import type { LayoutInput, LayoutItem, ResizeHandle } from './types.js';

export type Board<T extends object> = {
  autoPlaceOnDrop: boolean;
  canDrop?: (next: LayoutItem<T>[]) => boolean;
  cols: number;
  rows?: number;
  items: LayoutItem<T>[];
  layouts: readonly LayoutInput<T>[];
  onChange?: (items: LayoutItem<T>[]) => void;
  showResizeHandles: boolean;
  transferGroup?: string;
  verticalCompact: boolean;
};

export type Surface<T extends object> = {
  board: Board<T>;
  path: readonly string[];
  items: LayoutItem<T>[];
  cols: number;
  gap: number;
  rowHeight?: number;
  rows?: number;
};

// A target is only visible to another surface in the same tree or explicit transfer group.
const surfaces = new WeakMap<Element, unknown>();

// An expanding source would keep pushing a linked board down before the
// pointer can reach it. Check the initial flow once, not on every move.
function hasReceiverBelow(element: Element, rect: DOMRect, group: string) {
  const grids = element.ownerDocument.querySelectorAll('[data-board-grid]');
  return Array.from(grids).some((candidate) => {
    const target = surfaces.get(candidate) as Surface<object> | undefined;
    if (
      !target?.board.onChange ||
      target.path.length ||
      target.board.transferGroup !== group ||
      element.contains(candidate)
    )
      return false;
    const other = candidate.getBoundingClientRect();
    return other.height > 0 && other.width > 0 && other.top >= rect.bottom;
  });
}

// Compaction rebuilds child arrays. Compare references on the original input.
function sameInputs<T extends object>(
  a: readonly LayoutInput<T>[],
  b: readonly LayoutInput<T>[],
) {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    if (item === other) return true;
    const keys = Object.keys(item) as (keyof LayoutInput<T>)[];
    return (
      keys.length === Object.keys(other).length &&
      keys.every((key) => key in other && item[key] === other[key])
    );
  });
}

function sameGeometry<T extends object>(
  a: LayoutItem<T>[],
  b: LayoutItem<T>[],
) {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every(({ i, x, y, w, h }, index) => {
    const other = b[index];
    return (
      i === other.i &&
      x === other.x &&
      y === other.y &&
      w === other.w &&
      h === other.h
    );
  });
}

function measures<T extends object>(element: Element, grid: Surface<T>) {
  const rect = element.getBoundingClientRect();
  const rows = grid.rows ?? countRows(grid.items);
  // CSS may reduce the requested gap in narrow boards and nested groups.
  const usedGap = grid.gap
    ? Number.parseFloat(getComputedStyle(element).columnGap)
    : grid.gap;
  const gap = Number.isFinite(usedGap) ? usedGap : grid.gap;
  return {
    rect,
    unitX: (rect.width + gap) / grid.cols,
    unitY: (rect.height + gap) / rows,
  };
}

// Keep the previous pointer position at the same fractional cell when a
// scrollbar changes the step. Releasing without moving must keep the preview.
function cellOffset(start: number, step: number) {
  let previous = start;
  let offset = 0;
  return (position: number, nextStep: number) => {
    if (step !== nextStep) {
      // Keep exact half-cell crossings instead of rounding through pixels.
      offset += (previous - start) / step;
      start = previous;
      step = nextStep;
    }
    previous = position;
    return Math.round(offset + (position - start) / step);
  };
}

function dropGrid(
  pointer: PointerEvent,
  origin: Element,
  movingGroup: boolean,
) {
  const hit = document.elementFromPoint?.(pointer.clientX, pointer.clientY);
  const area = hit?.closest<HTMLElement>(
    '[data-board-grid], [data-board-group]',
  );
  if (!area) return;
  if (movingGroup) {
    // The children under a dragged group are not drop targets for that group.
    if (origin.contains(area)) return origin;
    return area.closest('[data-board-grid]');
  }
  if (area.hasAttribute('data-board-grid')) return area;
  // A group's header and padding also accept drops. Its own header lets a
  // child leave the group even if the parent is entirely occupied by groups.
  const inner = area.querySelector('[data-board-grid]');
  return inner === origin ? area.closest('[data-board-grid]') : inner;
}

function prepareDrop<T extends object>(
  from: Surface<T>,
  item: LayoutItem<T>,
  element: Element,
  event: PointerEvent,
) {
  const to = surfaces.get(element) as Surface<T> | undefined;
  if (
    !to?.board.onChange ||
    (from.board !== to.board &&
      (!from.board.transferGroup ||
        from.board.transferGroup !== to.board.transferGroup))
  )
    return;
  const { rect, unitX, unitY } = measures(element, to);
  if (!unitX || !unitY) return;
  const x = Math.max(
    0,
    Math.min(
      to.cols - item.w,
      Math.round((event.clientX - rect.left) / unitX - item.w / 2),
    ),
  );
  const y = Math.max(
    0,
    Math.min(
      (to.rows ?? Infinity) - item.h,
      Math.round((event.clientY - rect.top) / unitY - item.h / 2),
    ),
  );
  const plan = planTransfer(
    from.board.items,
    to.board.items,
    item.i,
    {
      autoPlace: to.board.autoPlaceOnDrop,
      cols: to.board.cols,
      from: from.path,
      position: { x, y },
      rows: to.board.rows,
      to: to.path,
      verticalCompact: to.board.verticalCompact,
    },
    from.board.verticalCompact,
  );
  if (!plan || to.board.canDrop?.(plan.result) === false) return;
  return () => {
    to.board.onChange?.(plan.result);
    if (from.board !== to.board) from.board.onChange?.(plan.remaining);
  };
}

export function useInteraction<T extends object>(
  grid: Surface<T>,
  customHandle?: boolean,
) {
  const { board, items, cols, rows, path } = grid;
  const layoutOptions = {
    cols,
    keepGroupTargets: true,
    rows,
    verticalCompact: board.verticalCompact,
  };
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(grid);
  const cancel = useRef<(() => void) | null>(null);
  const keyboardDrag = useRef<{
    button: HTMLButtonElement;
    index: number;
    dx: number;
    dy: number;
  } | null>(null);
  const ignoreClick = useRef(false);
  const [preview, setPreview] = useState<
    Interaction & {
      items: LayoutItem<T>[];
      minHeight?: number;
      reservedRows?: number;
      afterLayout?: () => void;
    }
  >();

  // Pointer listeners outlive renders. Keep callbacks and transfer targets current
  // while cancelling gestures whose original layout is no longer valid.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const previous = latest.current;
    latest.current = grid;
    surfaces.set(element, grid);
    if (
      cancel.current &&
      (!grid.board.onChange ||
        previous.board.verticalCompact !== grid.board.verticalCompact ||
        previous.board.cols !== grid.board.cols ||
        previous.board.rows !== grid.board.rows ||
        previous.board.showResizeHandles !== grid.board.showResizeHandles ||
        previous.board.transferGroup !== grid.board.transferGroup ||
        previous.cols !== grid.cols ||
        previous.rows !== grid.rows ||
        previous.rowHeight !== grid.rowHeight ||
        previous.gap !== grid.gap ||
        previous.path.length !== grid.path.length ||
        previous.path.some((part, index) => part !== grid.path[index]) ||
        !sameInputs(previous.board.layouts, grid.board.layouts) ||
        !sameGeometry(previous.board.items, grid.board.items) ||
        (grid.path.length > 0 && !sameGeometry(previous.items, grid.items)))
    )
      cancel.current();
  }, [grid]);

  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element) surfaces.delete(element);
      cancel.current?.();
    };
  }, []);

  useLayoutEffect(() => {
    preview?.afterLayout?.();
    // Follow the focused handle after each step and when Escape restores the card.
    const button = keyboardDrag.current?.button;
    if (!button) return;
    if (!preview) keyboardDrag.current = null;
    if (button === document.activeElement)
      button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [preview]);

  function commit(next: LayoutItem<T>[]) {
    const current = latest.current;
    if (!sameGeometry(next, current.items))
      current.board.onChange?.(
        replace(current.board.items, current.path, next),
      );
  }

  // Both inputs preview the entire offset against the original layout.
  function previewLayout(
    index: number,
    dx: number,
    dy: number,
    handle?: ResizeHandle,
    previousResize?: LayoutChange<T>,
  ) {
    const change = calculateLayout(
      items,
      index,
      dx,
      dy,
      layoutOptions,
      handle,
      previousResize,
    );
    const next = change.items;
    if (handle || next === items || items[index].children) return change;
    // Keep drop targets in place, but allow another column to compact.
    const keepGroups = next.some(
      (card, i) =>
        card.children &&
        card !== items[i] &&
        (card.x !== items[i].x || sharesColumns(card, next[index])),
    );
    return keepGroups ? { ...change, items } : change;
  }

  function begin(cleanup?: () => void) {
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
    const finish = () => {
      if (signal.aborted) return;
      controller.abort();
      cancel.current = null;
      setPreview(undefined);
      cleanup?.();
    };
    cancel.current = finish;
    listen(window, 'keydown', (key) => {
      if (!key.defaultPrevented && key.key === 'Escape') finish();
    });
    listen(window, 'blur', finish);
    return { finish, listen, signal };
  }

  const keyboard = preview?.mode === 'keyboard' ? preview : undefined;
  const toggle: Controls['toggle'] = (event, id, handle) => {
    const button = event.currentTarget;
    const afterDrag = event.detail > 0 && ignoreClick.current;
    ignoreClick.current = false;
    if (afterDrag) return;
    if (keyboard) {
      cancel.current?.();
      if (keyboard.id === id && keyboard.handle === handle) {
        commit(keyboard.items);
        return;
      }
    }
    const index = items.findIndex((card) => card.i === id);
    if (cancel.current || index < 0) return;
    button.focus({ preventScroll: true });
    keyboardDrag.current = { button, dx: 0, dy: 0, index };
    const { finish, listen } = begin();
    listen(button, 'blur', finish);
    setPreview({ handle, id, items, mode: 'keyboard' });
  };

  const step: Controls['step'] = (event) => {
    const delta = arrows[event.key];
    const drag = keyboardDrag.current;
    if (!delta || !drag || !keyboard) return;
    event.preventDefault();
    event.stopPropagation();
    // The requested cell can differ from the preview after a swap or a
    // blocked move. Keep counting cells, stopping only at the grid edges.
    const change = previewLayout(
      drag.index,
      drag.dx + delta[0],
      drag.dy + delta[1],
      keyboard.handle,
    );
    drag.dx = change.dx;
    drag.dy = change.dy;
    if (change.items !== keyboard.items)
      setPreview({ ...keyboard, items: change.items });
  };

  const start: Controls['start'] = (event, id, handle) => {
    const element = ref.current;
    const index = items.findIndex((card) => card.i === id);
    const item = items[index];
    if (
      !element ||
      !item ||
      cancel.current ||
      event.button !== 0 ||
      event.isPrimary === false
    )
      return;
    const { pointerId, clientX, clientY, currentTarget } = event;
    let cells = measures(element, grid);
    const { rect } = cells;
    if (!cells.unitX || !cells.unitY) return;
    const columnsMoved = cellOffset(clientX - rect.left, cells.unitX);
    const rowsMoved = cellOffset(clientY - rect.top, cells.unitY);
    event.stopPropagation();
    currentTarget.setPointerCapture?.(pointerId);
    // Pointer capture can generate a click even after a drag or cancellation.
    ignoreClick.current = true;
    let dragged = false;
    let destination: Element | undefined;
    // A fieldset can disable the button without re-rendering this surface,
    // and the pointer may remain still until the control is enabled again.
    const observer = new MutationObserver(() => {
      if (currentTarget.matches(':disabled')) finish();
    });
    const { finish, listen, signal } = begin(() => {
      observer.disconnect();
      destination?.removeAttribute('data-board-drop');
      element.removeAttribute('data-board-leaving');
      if (currentTarget.hasPointerCapture?.(pointerId))
        currentTarget.releasePointerCapture(pointerId);
    });
    for (
      let node: Element | null = currentTarget;
      node;
      node = node.parentElement?.closest('fieldset') ?? null
    ) {
      observer.observe(node, { attributeFilter: ['disabled'] });
    }
    // Absolutely positioned cards can preview additional rows without
    // changing the space the source occupies until the drag is committed.
    const reservedRows =
      !handle &&
      rows === undefined &&
      board.transferGroup &&
      hasReceiverBelow(element, rect, board.transferGroup)
        ? countRows(items)
        : undefined;
    let lastDx = 0;
    let lastDy = 0;
    let minHeight = rect.height;
    let previewItems = items;
    let resizePreview: LayoutChange<T> | undefined;
    let shiftX = 0;
    let shiftY = 0;
    const scroll = autoScroll(element, move, signal);

    // Reconcile the grid immediately after its own preview. A later resize
    // by the host must cancel the gesture even if a scrollbar also appeared.
    function trackPreview(before: DOMRect, display: LayoutItem<T>[]) {
      const start = scroll.layoutOrigin(before);
      return () => {
        if (signal.aborted || !element) return;
        const after = element.getBoundingClientRect();
        if (after.width !== before.width) {
          const resizingPreview =
            reservedRows !== undefined ||
            minHeight > rect.height ||
            countRows(display) > countRows(items);
          if (
            !resizingPreview ||
            !scroll.consumeGutter(before.width - after.width)
          ) {
            finish();
            return;
          }
          cells = measures(element, {
            ...grid,
            items: display,
            rows: reservedRows,
          });
          if (!cells.unitX || !cells.unitY) {
            finish();
            return;
          }
        }
        // A centered or RTL grid can shift on either axis when it grows.
        const end = scroll.layoutOrigin(after);
        shiftX += end.left - start.left;
        shiftY += end.top - start.top;
      };
    }

    function move(pointer: PointerEvent, releasing = false) {
      if (pointer.pointerId !== pointerId || !element || !item) return;
      // A synchronous pointerup can precede delivery of the mutation record.
      if (currentTarget.matches(':disabled')) {
        finish();
        return;
      }
      if (
        !dragged &&
        Math.hypot(pointer.clientX - clientX, pointer.clientY - clientY) <=
          clickTolerance
      )
        return;
      dragged = true;
      const origin = element.getBoundingClientRect();
      // Only a grid without a fixed row count can grow with its preview.
      if (
        origin.width !== cells.rect.width ||
        (rows !== undefined && origin.height !== rect.height)
      ) {
        finish();
        return;
      }
      const target = handle
        ? null
        : dropGrid(pointer, element, !!item.children);
      const otherGrid = target && target !== element ? target : undefined;
      const changedGrid = otherGrid !== destination;
      if (changedGrid) {
        destination?.removeAttribute('data-board-drop');
        destination = otherGrid;
      }
      // Resolve transfers on release, but keep the last visible layout when
      // the pointer leaves the board without entering another grid.
      if (
        releasing &&
        !handle &&
        (destination ||
          pointer.clientX < origin.left ||
          pointer.clientX > origin.right ||
          pointer.clientY < origin.top ||
          pointer.clientY > origin.bottom)
      )
        return;
      const dx = columnsMoved(
        pointer.clientX - origin.left + shiftX,
        cells.unitX,
      );
      const dy = rowsMoved(pointer.clientY - origin.top + shiftY, cells.unitY);
      const changed = lastDx !== dx || lastDy !== dy || changedGrid;
      if (!changed && !destination) return;
      if (!handle && !item.children && path.length)
        element.setAttribute('data-board-leaving', '');
      if (destination) {
        const valid = prepareDrop(latest.current, item, destination, pointer);
        destination.setAttribute(
          'data-board-drop',
          valid ? 'allowed' : 'blocked',
        );
      }
      if (!changed) return;
      if (!destination) {
        const change = previewLayout(index, dx, dy, handle, resizePreview);
        const next = change.items;
        if (handle) {
          const previous = resizePreview;
          resizePreview = change;
          // Beyond a size limit, keep the first active frame and reserve
          // any new scroll space even if the cards have stopped changing.
          if (
            previous &&
            origin.height <= minHeight &&
            sameGeometry(previewItems, next)
          ) {
            lastDx = dx;
            lastDy = dy;
            return;
          }
        } else if (
          board.verticalCompact &&
          !item.children &&
          previewItems !== items
        ) {
          // Snapping can displace a raised group half a cell before the pointer
          // reaches it. Keep that preview until the pointer enters or moves away.
          const x = Math.round((pointer.clientX - origin.left) / cells.unitX);
          const y = Math.round((pointer.clientY - origin.top) / cells.unitY);
          if (
            previewItems.some(
              (group, i) =>
                group.children &&
                group.y < next[i].y &&
                x >= group.x &&
                x <= group.x + group.w &&
                y >= group.y &&
                y <= group.y + group.h,
            )
          )
            return;
        }
        previewItems = next;
      } else if (!element.contains(destination)) {
        // Restoring a compacted child grid would change the target before
        // pointerup. Only reset the preview for an external destination.
        previewItems = items;
      }
      lastDx = dx;
      lastDy = dy;
      // If the page shrinks, the browser can clamp scrollTop and the next
      // pointer event counts that shift as additional drag distance.
      minHeight = Math.max(minHeight, origin.height);
      setPreview({
        afterLayout:
          rows === undefined ? trackPreview(origin, previewItems) : undefined,
        handle,
        id,
        items: previewItems,
        minHeight,
        mode: 'pointer',
        reservedRows,
      });
    }
    listen(window, 'pointermove', (pointer) => {
      if (pointer.pointerId !== pointerId) return;
      move(pointer);
      if (dragged) scroll.update(pointer);
    });
    listen(window, 'pointerup', (pointer) => {
      if (pointer.pointerId !== pointerId) return;
      move(pointer, true);
      if (signal.aborted) return;
      ignoreClick.current = dragged;
      const drop =
        destination && prepareDrop(latest.current, item, destination, pointer);
      finish();
      if (destination) {
        drop?.();
        return;
      }
      commit(previewItems);
    });
    const abort = (pointer: PointerEvent) => {
      if (pointer.pointerId === pointerId) finish();
    };
    listen(window, 'pointercancel', abort);
    listen(window, 'lostpointercapture', abort);
  };

  const controls = board.onChange
    ? {
        active: preview,
        customHandle,
        showResizeHandles: board.showResizeHandles,
        start,
        step,
        toggle,
      }
    : null;
  return {
    controls,
    display: preview?.items ?? items,
    minHeight: rows === undefined ? preview?.minHeight : undefined,
    ref,
    reservedRows: preview?.reservedRows,
  };
}
