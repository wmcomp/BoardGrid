import type { PointerEvent as ReactPointerEvent } from 'react';
import { autoScroll } from './autoScroll.js';
import { clickTolerance } from './constant.js';
import { beginGesture, type GestureState } from './gesture.js';
import { countRows, getCompactType } from './layout.js';
import { measures } from './measures.js';
import { dropGrid, hasReceiverBelow, prepareDrop } from './pointerDrop.js';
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
) {
  const { grid } = state;
  const { board, items, rows, path } = grid;
  const packing = getCompactType(board.options);
  const packedAxis = packing === 'horizontal' ? 'x' : 'y';
  const index = items.findIndex((card) => card.i === id);
  const item = items[index];
  if (
    !element ||
    !item ||
    state.active ||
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
  state.ignoreClick = true;
  let dragged = false;
  let destination: Element | undefined;
  // A fieldset can disable the button without re-rendering this surface,
  // and the pointer may remain still until the control is enabled again.
  const observer = new MutationObserver(() => {
    if (currentTarget.matches(':disabled')) cancel();
  });
  const {
    activate,
    cancel,
    confirm,
    listen,
    preview,
    project,
    signal,
    update,
  } = beginGesture(state, index, 'pointer', handle, () => {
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
  const initial = preview.current;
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
          !scroll.consumeGutter(
            (before.width - after.width) / board.transformScale,
          )
        ) {
          cancel();
          return;
        }
        cells = measures(element, {
          ...grid,
          items: display,
          rows: reservedRows,
        });
        if (!cells.unitX || !cells.unitY) {
          cancel();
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
      cancel();
      return;
    }
    if (
      !dragged &&
      Math.hypot(pointer.clientX - clientX, pointer.clientY - clientY) <=
        clickTolerance
    )
      return;
    activate();
    if (signal.aborted) return;
    dragged = true;
    const origin = element.getBoundingClientRect();
    // Only a grid without a fixed row count can grow with its preview.
    if (
      origin.width !== cells.rect.width ||
      (rows !== undefined && origin.height !== rect.height)
    ) {
      cancel();
      return;
    }
    const target = handle ? null : dropGrid(pointer, element, !!item.children);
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
    const transfer =
      destination && prepareDrop(state.grid, item, destination, pointer);
    destination?.setAttribute(
      'data-board-drop',
      transfer ? 'allowed' : 'blocked',
    );
    if (!changed) {
      // A receiver with narrower columns can cross a cell before the source.
      update(transfer);
      return;
    }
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
        const y = Math.round((pointer.clientY - origin.top) / cells.unitY);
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
        rows === undefined ? trackPreview(origin, display) : undefined,
      handle,
      id,
      items: display,
      minHeight: minHeight / board.transformScale,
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
    state.ignoreClick = dragged;
    const drop =
      destination && prepareDrop(state.grid, item, destination, pointer);
    if (destination && !drop) cancel();
    else confirm(drop);
  });
  const abort = (pointer: PointerEvent) => {
    if (pointer.pointerId === pointerId) cancel();
  };
  listen(window, 'pointercancel', abort);
  listen(window, 'lostpointercapture', abort);
}
