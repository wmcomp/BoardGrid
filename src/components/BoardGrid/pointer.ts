import type { PointerEvent as ReactPointerEvent } from 'react';
import { autoScroll } from './autoScroll.js';
import { clickTolerance } from './constant.js';
import { projectRows } from './displayRows.js';
import { itemAt } from './events.js';
import { beginGesture, type GestureState } from './gesture.js';
import { countRows, getCompactType } from './layout.js';
import { measures } from './measures.js';
import { holdGutterWidth } from './observeWidth.js';
import {
  dropGrid,
  hasReceiverBelow,
  prepareDrop,
  watchReceiver,
} from './pointerDrop.js';
import { sameGeometry } from './surface.js';
import type { LayoutItem, ResizeHandle } from './types.js';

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

export function startPointer<T extends object>(
  state: GestureState<T>,
  element: HTMLDivElement | null,
  event: ReactPointerEvent,
  id: string,
  handle?: ResizeHandle,
  currentTarget: Element = event.currentTarget,
) {
  const { grid } = state;
  const { board, items, rows, path, projection } = grid;
  const packing = getCompactType(board.options);
  const packedAxis = packing === 'horizontal' ? 'x' : 'y';
  const index = items.findIndex((card) => card.i === id);
  const item = items[index];
  if (
    !element ||
    !item ||
    item.static ||
    (!handle && item.isDraggable === false) ||
    state.active ||
    event.button !== 0 ||
    event.isPrimary === false
  )
    return;
  const { pointerId, clientX, clientY } = event;
  const threshold = handle ? clickTolerance : board.dragThreshold;
  let cells = measures(element, grid);
  const { rect } = cells;
  if (!cells.unitX || !cells.unitY) return;
  const columnsMoved = cellOffset(clientX - rect.left, cells.unitX);
  const rowPosition = (y: number) =>
    projection && projection.span < 1
      ? projection.rowAt(y / cells.unitY) * cells.unitY
      : y;
  const rowsMoved = cellOffset(rowPosition(clientY - rect.top), cells.unitY);
  event.stopPropagation();
  // Capture a selector's stable container only once a drag starts. A short
  // click must still reach the original descendant, even on a whole card.
  const deferCapture =
    currentTarget !== event.currentTarget &&
    !currentTarget.hasAttribute('data-board-drag');
  if (!deferCapture) currentTarget.setPointerCapture?.(pointerId);
  // Pointer capture can generate a click even after a drag or cancellation.
  state.ignoreClick = true;
  let dragged = false;
  let destination: Element | undefined;
  let lastDrop:
    | {
        pointer: PointerEvent;
        transfer: ReturnType<typeof prepareDrop<T>>;
      }
    | undefined;
  let stopWatching: (() => void) | undefined;
  function leaveDestination() {
    lastDrop = undefined;
    stopWatching?.();
    destination?.removeAttribute('data-board-drop');
  }
  const {
    activate,
    cancel,
    confirm,
    listen,
    preview,
    project,
    signal,
    update,
    view,
  } = beginGesture(state, index, 'pointer', handle, currentTarget, () => {
    leaveDestination();
    element.removeAttribute('data-board-leaving');
    if (currentTarget.hasPointerCapture?.(pointerId))
      currentTarget.releasePointerCapture(pointerId);
  });
  if (deferCapture) {
    // Native image dragging or text selection can steal the pending gesture.
    const prevent = (event: Event) => {
      if (event.composedPath().includes(currentTarget)) event.preventDefault();
    };
    listen(view, 'dragstart', prevent, true);
    listen(view, 'selectstart', prevent, true);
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
  const initial = preview.current;
  let shiftX = 0;
  let shiftY = 0;
  const scroll = autoScroll(element, move, signal);

  // Reconcile the grid immediately after its own preview. A later resize
  // by the host must cancel the gesture even if a scrollbar also appeared.
  function trackPreview(before: DOMRect, display: LayoutItem<T>[]) {
    const start = scroll.layoutOrigin(before);
    const { grown } = preview.current;
    return () => {
      if (signal.aborted || !element) return;
      const after = element.getBoundingClientRect();
      if (rows !== undefined) {
        // The group just grew or returned to its original dimensions. Rebase
        // subsequent pointer deltas on the actual cell size after layout.
        const group =
          grown && itemAt(grown, path.slice(0, -1), path[path.length - 1]);
        cells = measures(element, {
          ...grid,
          cols: group?.w ?? grid.cols,
          rows: group?.h ?? rows,
        });
      } else if (after.width !== before.width) {
        const resizingPreview =
          reservedRows !== undefined ||
          minHeight > rect.height ||
          countRows(display) > countRows(items);
        if (
          !resizingPreview ||
          !scroll.consumeGutter(
            (before.width - after.width) / board.transformScale,
          )
        ) {
          cancel();
          return;
        }
        if (board.options.cellSize)
          holdGutterWidth(
            element,
            after.width / board.transformScale,
            board.padding[0],
            signal,
          );
        cells = measures(element, {
          ...grid,
          items: display,
          projection: projectRows(
            display,
            board.collapse?.groups(path),
            projection?.span,
          ),
          rows: reservedRows,
        });
      }
      if (!cells.unitX || !cells.unitY) {
        cancel();
        return;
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
    if (!currentTarget.isConnected || currentTarget.matches(':disabled')) {
      cancel();
      return;
    }
    if (
      !dragged &&
      Math.hypot(pointer.clientX - clientX, pointer.clientY - clientY) <=
        threshold
    )
      return;
    const startingMove = !dragged && !handle;
    if (startingMove && !releasing && deferCapture)
      currentTarget.setPointerCapture?.(pointerId);
    activate();
    if (signal.aborted) return;
    dragged = true;
    const origin = element.getBoundingClientRect();
    // Preview-induced size changes were already measured after layout.
    if (
      origin.width !== cells.rect.width ||
      (rows !== undefined && origin.height !== cells.rect.height)
    ) {
      cancel();
      return;
    }
    const target = handle ? null : dropGrid(pointer, element, !!item.children);
    const otherGrid = target && target !== element ? target : undefined;
    const changedGrid = otherGrid !== destination;
    if (changedGrid) {
      leaveDestination();
      destination = otherGrid;
      stopWatching =
        destination && watchReceiver(destination, board.transferGroup, cancel);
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
    const displayed = rowsMoved(
      rowPosition(pointer.clientY - origin.top + shiftY),
      cells.unitY,
    );
    const dy = projection?.layoutDelta(item, displayed, handle) ?? displayed;
    const changed = lastDx !== dx || lastDy !== dy || changedGrid;
    if (!changed && !destination) {
      // Show the same directions as keyboard mode as soon as the pointer
      // starts dragging, even before the first half-cell is crossed.
      if (startingMove)
        state.setPreview({ id, items, mode: 'pointer', reservedRows });
      return;
    }
    if (!handle && !item.children && path.length)
      element.setAttribute('data-board-leaving', '');
    const transfer =
      destination && prepareDrop(state.grid, item, destination, pointer);
    if (destination) lastDrop = { pointer, transfer };
    destination?.setAttribute(
      'data-board-drop',
      transfer ? 'allowed' : 'blocked',
    );
    if (!changed) {
      // A receiver with narrower columns can cross a cell before the source.
      update(transfer);
      return;
    }
    const wasGrown = !!preview.current.grown;
    if (!destination) {
      const previous = preview.current;
      const change = project(
        dx,
        dy,
        handle && previous !== initial ? previous : undefined,
      );
      const next = change.items;
      if (handle) {
        // Beyond a size limit, keep the first active frame and reserve
        // any new scroll space even if the cards have stopped changing.
        if (
          previous !== initial &&
          origin.height <= minHeight &&
          sameGeometry(previous.items, next)
        ) {
          // A new constraint may distinguish two offsets with the same size.
          preview.current = change;
          lastDx = dx;
          lastDy = dy;
          return;
        }
      } else if (packing && !item.children && previous.items !== items) {
        // Snapping can displace a packed group half a cell before the pointer
        // reaches it. Keep that preview until the pointer enters or moves away.
        const x = Math.round((pointer.clientX - origin.left) / cells.unitX);
        const row = Math.round(
          rowPosition(pointer.clientY - origin.top) / cells.unitY,
        );
        const y = projection?.layoutRow(row) ?? row;
        if (
          previous.items.some(
            (group, i) =>
              group.children &&
              group[packedAxis] < next[i][packedAxis] &&
              x >= group.x &&
              x <= group.x + group.w &&
              y >= group.y &&
              y <= group.y + group.h,
          )
        )
          return;
      }
      preview.current = change;
    } else if (!element.contains(destination)) {
      // Restoring a compacted child grid would change the target before
      // pointerup. Only reset the preview for an external destination.
      preview.current = initial;
    }
    lastDx = dx;
    lastDy = dy;
    // If the page shrinks, the browser can clamp scrollTop and the next
    // pointer event counts that shift as additional drag distance.
    minHeight = Math.max(minHeight, origin.height);
    update(transfer);
    if (signal.aborted) return;
    const display = preview.current.items;
    state.setPreview({
      afterLayout:
        rows === undefined || wasGrown || preview.current.grown
          ? trackPreview(origin, display)
          : undefined,
      handle,
      id,
      items: display,
      minHeight: minHeight / board.transformScale,
      mode: 'pointer',
      reservedRows,
    });
  }
  listen(
    view,
    'pointermove',
    (pointer) => {
      if (pointer.pointerId !== pointerId) return;
      move(pointer);
      if (dragged) scroll.update(pointer);
    },
    deferCapture,
  );
  function release(pointer: PointerEvent) {
    if (pointer.pointerId !== pointerId) return;
    move(pointer, true);
    if (signal.aborted) return;
    state.ignoreClick = dragged;
    if (!destination) return confirm();
    const drop = prepareDrop(state.grid, item, destination, pointer);
    if (!drop) return cancel();
    // Recheck both layouts at the previewed point. A stable constraint can
    // start returning another cell without causing a render or pointermove.
    if (
      lastDrop &&
      lastDrop.pointer.clientX === pointer.clientX &&
      lastDrop.pointer.clientY === pointer.clientY
    ) {
      const previous = lastDrop.transfer;
      if (
        !previous ||
        !sameGeometry(previous.layouts, drop.layouts) ||
        !sameGeometry(previous.remaining, drop.remaining)
      )
        return cancel();
    }
    confirm(drop);
  }
  function abort(pointer: PointerEvent) {
    if (pointer.pointerId !== pointerId) return;
    // Touch implicitly captured the original descendant on pointerdown.
    // Moving capture to the matching ancestor releases that first capture.
    if (
      deferCapture &&
      pointer.type === 'lostpointercapture' &&
      currentTarget.hasPointerCapture?.(pointerId)
    )
      return;
    // Chrome can report lost capture immediately before the matching mouse
    // release. Only pointerup may commit, and a missing release still cancels.
    if (
      pointer.type === 'lostpointercapture' &&
      pointer.pointerType === 'mouse' &&
      pointer.buttons === 0 &&
      pointer.button === 0
    ) {
      view.setTimeout(cancel, 0);
      return;
    }
    cancel();
  }
  // A widget may stop propagation before the release bubbles to the window.
  listen(view, 'pointerup', release, true);
  listen(view, 'pointercancel', abort, true);
  listen(view, 'lostpointercapture', abort, true);
}
