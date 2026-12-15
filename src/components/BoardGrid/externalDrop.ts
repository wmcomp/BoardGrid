import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { type DropContext, itemAt } from './events.js';
import type { Surface } from './interaction.js';
import { normalizeItem } from './layout.js';
import { dropPosition } from './measures.js';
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
  let card: LayoutItem<T>;
  try {
    card = normalizeItem<T>(
      { ...input, h: size?.h ?? input.h, w: size?.w ?? input.w },
      grid.items.length,
      {
        cols: Math.max(cols, size?.w ?? input.w ?? 1),
        itemsPerRow: path.length ? undefined : board.options.itemsPerRow,
      },
    );
  } catch (error) {
    if (error instanceof RangeError) return;
    throw error;
  }
  const position = dropPosition(element, grid, point, card);
  if (!position) return;
  const plan = planTransfer(
    [card],
    board.items,
    card.i,
    {
      ...board.options,
      autoPlace: board.autoPlaceOnDrop,
      position,
      to: path,
    },
    board.options,
    true,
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
  const native = useRef<'idle' | 'dragging' | 'cancelled'>('idle');

  useLayoutEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return;
    const doc = root.ownerDocument;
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
      native.current = 'dragging';
      cancel();
    }
    function endDrag() {
      native.current = 'idle';
      cancel();
    }
    function receive(
      event: DragEvent | TouchEvent,
      hit: EventTarget | null,
      point: { clientX: number; clientY: number },
      commit: boolean,
    ) {
      const area =
        hit instanceof Element
          ? hit.closest('[data-board-grid], [data-board-group]')
          : null;
      const element = area?.hasAttribute('data-board-group')
        ? area.querySelector('[data-board-grid]')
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
      setPreview(result ? { element, item: result.item } : undefined);
    }
    function drag(event: DragEvent) {
      if (event.defaultPrevented) return clear();
      if (native.current === 'cancelled') {
        if (event.cancelable) event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
        return;
      }
      // Drags from another window have no dragstart in this document.
      native.current = 'dragging';
      receive(event, event.target, event, event.type === 'drop');
    }
    function leave(event: DragEvent) {
      if (
        !(event.relatedTarget instanceof Node) ||
        !target?.contains(event.relatedTarget)
      )
        clear();
    }
    function touchStart(event: TouchEvent) {
      if (
        !selector ||
        event.touches.length !== 1 ||
        !(event.target instanceof Element)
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
      if (event.key === 'Escape') cancel();
    }
    root.addEventListener('dragover', drag);
    root.addEventListener('drop', drag);
    root.addEventListener('dragleave', leave);
    doc.addEventListener('dragstart', startDrag, true);
    doc.addEventListener('dragend', endDrag, true);
    doc.addEventListener('drop', endDrag);
    doc.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', endDrag);
    if (selector) {
      doc.addEventListener('touchstart', touchStart);
      doc.addEventListener('touchmove', touch, { passive: false });
      doc.addEventListener('touchend', touch, { passive: false });
      doc.addEventListener('touchcancel', cancel);
    }
    return () => {
      if (native.current === 'dragging') native.current = 'cancelled';
      cancel();
      root.removeEventListener('dragover', drag);
      root.removeEventListener('drop', drag);
      root.removeEventListener('dragleave', leave);
      doc.removeEventListener('dragstart', startDrag, true);
      doc.removeEventListener('dragend', endDrag, true);
      doc.removeEventListener('drop', endDrag);
      doc.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', endDrag);
      doc.removeEventListener('touchstart', touchStart);
      doc.removeEventListener('touchmove', touch);
      doc.removeEventListener('touchend', touch);
      doc.removeEventListener('touchcancel', cancel);
    };
  }, [enabled, ref, selector, surfaces, layoutKey]);
  return enabled ? preview : undefined;
}
