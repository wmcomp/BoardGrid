import { groupGridSelector } from './constant.js';
import { dropPosition, surfaceCellSize } from './measures.js';
import { compatibleSurface, type Surface } from './surface.js';
import { planTransfer } from './transfer.js';
import type { LayoutItem } from './types.js';

// A target is only visible to another surface in the same tree or explicit transfer group.
export const surfaces = new WeakMap<Element, unknown>();

// The gesture belongs to the source, but a linked receiver can change its
// layout while the pointer is stationary. Subscribe only for the current hit.
const incoming = new WeakMap<Element, Set<() => void>>();

export function updateSurface<T extends object>(
  element: Element,
  previous: Surface<T>,
  next: Surface<T>,
) {
  surfaces.set(element, next);
  if (incoming.has(element) && !compatibleSurface(previous, next))
    cancelIncoming(element);
}

export function watchReceiver(
  element: Element,
  transferGroup: string | undefined,
  cancel: () => void,
) {
  const target = surfaces.get(element) as Surface<object> | undefined;
  if (!transferGroup || target?.board.transferGroup !== transferGroup) return;
  const listeners = incoming.get(element) ?? new Set<() => void>();
  incoming.set(element, listeners);
  listeners.add(cancel);
  return () => {
    listeners.delete(cancel);
    if (!listeners.size) incoming.delete(element);
  };
}

export function cancelIncoming(element: Element) {
  for (const cancel of incoming.get(element) ?? []) cancel();
}

// An expanding source would keep pushing a linked board down before the
// pointer can reach it. Check the initial flow once, not on every move.
export function hasReceiverBelow(
  element: Element,
  rect: DOMRect,
  group: string,
) {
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

export function dropGrid(
  pointer: PointerEvent,
  origin: Element,
  movingGroup: boolean,
) {
  const hit = origin.ownerDocument.elementFromPoint?.(
    pointer.clientX,
    pointer.clientY,
  );
  const area = hit?.closest<HTMLElement>(
    '[data-board-grid], [data-board-group]',
  );
  if (!area || !hit) return;
  // The frame and resize handles belong to the edge of the current grid.
  // Crossing its padding must not turn a local reorder into a transfer.
  if (
    area.hasAttribute('data-board-group') &&
    origin.closest('[data-board-group]') === area &&
    (hit === area ||
      hit.closest('[data-resize]') ||
      origin.parentElement?.contains(hit))
  )
    return origin;
  if (movingGroup) {
    // The children under a dragged group are not drop targets for that group.
    if (origin.contains(area)) return origin;
    return area.closest('[data-board-grid]');
  }
  if (area.hasAttribute('data-board-grid')) return area;
  // An incoming card can use the full group. The source group's header
  // lets a child return to a parent occupied entirely by groups.
  const inner = area.querySelector(groupGridSelector);
  return inner === origin ? area.closest('[data-board-grid]') : inner;
}

export function prepareDrop<T extends object>(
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
  const plan = planTransfer(
    from.board.items,
    to.board.items,
    item.i,
    {
      autoPlace: to.board.autoPlaceOnDrop,
      ...to.board.options,
      from: from.path,
      to: to.path,
    },
    from.board.options,
    false,
    (fitted) => dropPosition(element, to, event, fitted),
    typeof item.aspectRatio === 'object'
      ? surfaceCellSize(element, to)
      : undefined,
  );
  if (!plan || to.board.canDrop?.(plan.result) === false) return;
  return {
    commit() {
      to.board.onChange?.(plan.result);
      if (from.board !== to.board) from.board.onChange?.(plan.remaining);
    },
    destinationPath: to.path,
    layouts: plan.result,
    remaining: plan.remaining,
  };
}
