import { groupGridSelector } from './constant.js';
import { dropTarget, getSurface } from './dropTarget.js';
import type { Surface } from './surface.js';
import type { LayoutItem } from './types.js';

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
  const to = getSurface<T>(element);
  if (
    !to?.board.onChange ||
    (from.board !== to.board &&
      (!from.board.transferGroup ||
        from.board.transferGroup !== to.board.transferGroup))
  )
    return;
  const target = dropTarget(element, to, event, item.aspectRatio);
  const plan = target.plan(item, from);
  if (!plan) return;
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
