import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { groupGridSelector } from './constant.js';
import { type DropContext, itemAt } from './events.js';
import type { Surface } from './interaction.js';
import { normalizeItem } from './layout.js';
import { dropPosition, surfaceCellSize } from './measures.js';
import { planTransfer } from './transfer.js';
import type { LayoutItem } from './types.js';

type Placeholder<T extends object> = {
  element: Element;
  item: LayoutItem<T>;
};

function planDrop<T extends object>(
  element: Element,
  grid: Surface<T>,
  point: { clientX: number; clientY: number },
  event: DragEvent | TouchEvent,
  source?: Element,
) {
  const { board, path, cols, rows } = grid;
  const config = board.dropConfig;
  if (!board.onChange || !config || config.enabled === false) return;
  const context: DropContext = {
    cols,
    dataTransfer: 'dataTransfer' in event ? event.dataTransfer : null,
    event,
    path,
    rows,
    source,
  };
  const size = config.onDragOver?.(context);
  if (size === false) return;
  const input =
    typeof config.item === 'function' ? config.item(context) : config.item;
  if (!input) return;
  // Catalog data is untrusted geometry. Do not import coordinates or parse
  // DataTransfer contents implicitly. Only the caller can supply the model.
  const h = size?.h ?? input.h;
  const w = size?.w ?? input.w;
  const cellSize =
    typeof input.aspectRatio === 'object'
      ? surfaceCellSize(element, grid)
      : undefined;
  // Only automatic slot widths depend on the destination. A supplied or
  // ratio-derived width is fitted by planTransfer under the drop policy.
  const intrinsicWidth =
    w !== undefined || (h !== undefined && input.aspectRatio !== undefined);
  let card: LayoutItem<T>;
  try {
    card = normalizeItem<T>(
      { ...input, h, w, x: undefined, y: undefined },
      grid.items.length,
      {
        cellSize,
        cols: intrinsicWidth ? Number.MAX_SAFE_INTEGER : cols,
        itemsPerRow: path.length ? undefined : board.options.itemsPerRow,
      },
    );
  } catch (error) {
    if (error instanceof RangeError) return;
    throw error;
  }
  const plan = planTransfer(
    [card],
    board.items,
    card.i,
    {
      ...board.options,
      autoPlace: board.autoPlaceOnDrop,
      to: path,
    },
    board.options,
    true,
    (fitted) => dropPosition(element, grid, point, fitted),
    cellSize,
  );
  if (!plan || board.canDrop?.(plan.result) === false) return;
  const item = itemAt(plan.result, path, card.i);
  if (!item) return;
  return { ...context, item, layouts: plan.result };
}

/** A single listener set per opted-in root also handles its nested groups. */
export function useExternalDrop<T extends object>(
  ref: RefObject<HTMLDivElement | null>,
  grid: Surface<T>,
  surfaces: WeakMap<Element, unknown>,
) {
  const { board, path } = grid;
  const enabled =
    !path.length &&
    !!board.onChange &&
    !!board.dropConfig &&
    board.dropConfig.enabled !== false;
  const selector = board.dropConfig?.touchSource;
  const layoutKey = board.layoutKey;
  const [preview, setPreview] = useState<Placeholder<T>>();
  // Native dragover continues firing after a breakpoint change, including
  // one last time on release. Remember cancellation across listener changes.
  const native = useRef<{ local: boolean; cancelled: boolean } | null>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || (!enabled && !native.current)) return;
    const doc = root.ownerDocument;
    const view = doc.defaultView ?? window;
    let target: Element | undefined;
    let contact: { id: number; source: Element } | undefined;
    function clear() {
      if (!target) return;
      target.removeAttribute('data-board-drop');
      target = undefined;
      setPreview(undefined);
    }
    function cancel() {
      contact = undefined;
      clear();
    }
    function startDrag() {
      native.current = { cancelled: false, local: true };
      cancel();
    }
    function endDrag() {
      native.current = null;
      cancel();
      if (!enabled) stopWatchingEnd();
    }
    function leaveDocument(event: DragEvent) {
      // For a drag from another window we never receive dragend. A rejected
      // drop also skips drop, leaving only dragleave with no next target.
      if (native.current && !native.current.local && !event.relatedTarget)
        endDrag();
    }
    function receive(
      event: DragEvent | TouchEvent,
      hit: EventTarget | null,
      point: { clientX: number; clientY: number },
      commit: boolean,
    ) {
      const area =
        hit instanceof view.Element
          ? hit.closest('[data-board-grid], [data-board-group]')
          : null;
      const element = area?.hasAttribute('data-board-group')
        ? area.querySelector(groupGridSelector)
        : area;
      if (target !== element) clear();
      if (!root || !element || !root.contains(element)) return;
      const to = surfaces.get(element) as Surface<T> | undefined;
      const origin = surfaces.get(root) as Surface<T> | undefined;
      if (!to || to.board !== origin?.board || to.board.layoutKey !== layoutKey)
        return;
      const result = planDrop(element, to, point, event, contact?.source);
      if (event.cancelable) event.preventDefault();
      if (commit) {
        clear();
        if (result) {
          to.board.onDrop?.(result);
          to.board.onChange?.(result.layouts);
        }
        return;
      }
      target = element;
      target.setAttribute('data-board-drop', result ? 'allowed' : 'blocked');
      if ('dataTransfer' in event && event.dataTransfer)
        event.dataTransfer.dropEffect = result ? 'copy' : 'none';
      setPreview(
        result
          ? {
              element,
              item: to.projection?.position(result.item) ?? result.item,
            }
          : undefined,
      );
    }
    function drag(event: DragEvent) {
      if (event.defaultPrevented) return clear();
      if (native.current?.cancelled) {
        if (event.cancelable) event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
        return;
      }
      // Drags from another window have no dragstart in this document.
      native.current ??= { cancelled: false, local: false };
      receive(event, event.target, event, event.type === 'drop');
    }
    function leave(event: DragEvent) {
      if (
        !(event.relatedTarget instanceof view.Node) ||
        !target?.contains(event.relatedTarget)
      )
        clear();
    }
    function touchStart(event: TouchEvent) {
      if (
        !selector ||
        event.touches.length !== 1 ||
        !(event.target instanceof view.Element)
      ) {
        cancel();
        return;
      }
      const source = event.target.closest(selector);
      if (source && !root?.contains(source))
        contact = { id: event.touches[0].identifier, source };
    }
    function touch(event: TouchEvent) {
      if (!contact) return;
      const { id } = contact;
      const point = Array.from(event.changedTouches).find(
        (p) => p.identifier === id,
      );
      if (!point) return;
      const end = event.type === 'touchend';
      receive(
        event,
        doc.elementFromPoint(point.clientX, point.clientY),
        point,
        end,
      );
      if (end) cancel();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (native.current) native.current.cancelled = true;
      cancel();
    }
    // A cancelled drag can end while the board is read-only. Observe that
    // end so the next drag from another window starts with a clean slate.
    function stopWatchingEnd() {
      doc.removeEventListener('dragend', endDrag, true);
      doc.removeEventListener('dragleave', leaveDocument, true);
      doc.removeEventListener('drop', endDrag);
      view.removeEventListener('blur', endDrag);
    }
    doc.addEventListener('dragend', endDrag, true);
    doc.addEventListener('dragleave', leaveDocument, true);
    doc.addEventListener('drop', endDrag);
    view.addEventListener('blur', endDrag);
    if (!enabled) return stopWatchingEnd;
    root.addEventListener('dragover', drag);
    root.addEventListener('drop', drag);
    root.addEventListener('dragleave', leave);
    doc.addEventListener('dragstart', startDrag, true);
    doc.addEventListener('keydown', onKeyDown);
    if (selector) {
      doc.addEventListener('touchstart', touchStart);
      doc.addEventListener('touchmove', touch, { passive: false });
      doc.addEventListener('touchend', touch, { passive: false });
      doc.addEventListener('touchcancel', cancel);
    }
    return () => {
      if (native.current) native.current.cancelled = true;
      cancel();
      root.removeEventListener('dragover', drag);
      root.removeEventListener('drop', drag);
      root.removeEventListener('dragleave', leave);
      doc.removeEventListener('dragstart', startDrag, true);
      stopWatchingEnd();
      doc.removeEventListener('keydown', onKeyDown);
      doc.removeEventListener('touchstart', touchStart);
      doc.removeEventListener('touchmove', touch);
      doc.removeEventListener('touchend', touch);
      doc.removeEventListener('touchcancel', cancel);
    };
  }, [enabled, ref, selector, surfaces, layoutKey]);
  return enabled ? preview : undefined;
}
