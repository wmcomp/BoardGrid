import { dropPosition } from './measures.js';
import type { Surface } from './surface.js';
import { planTransfer } from './transfer.js';
import type { LayoutItem } from './types.js';

// A target is only visible to another surface in the same tree or explicit transfer group.
export const surfaces = new WeakMap<Element, unknown>();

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
  const position = dropPosition(element, to, event, item);
  if (!position) return;
  const plan = planTransfer(
    from.board.items,
    to.board.items,
    item.i,
    {
      autoPlace: to.board.autoPlaceOnDrop,
      ...to.board.options,
      from: from.path,
      position,
      to: to.path,
    },
    from.board.options,
  );
  if (!plan || to.board.canDrop?.(plan.result) === false) return;
  return {
    commit() {
      to.board.onChange?.(plan.result);
      if (from.board !== to.board) from.board.onChange?.(plan.remaining);
    },
    destinationPath: to.path,
    layouts: plan.result,
  };
}
