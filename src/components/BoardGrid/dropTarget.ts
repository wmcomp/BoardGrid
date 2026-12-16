import { dropPosition, measures, surfaceCellSize } from './measures.js';
import { compatibleSurface, type Surface } from './surface.js';
import { planTransfer } from './transfer.js';
import type { AspectRatio, LayoutItem } from './types.js';

// A target is only visible to another surface in the same tree or explicit transfer group.
const surfaces = new WeakMap<Element, unknown>();

export function getSurface<T extends object>(element: Element) {
  return surfaces.get(element) as Surface<T> | undefined;
}

export function removeSurface(element: Element) {
  surfaces.delete(element);
  cancelIncoming(element);
}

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
  const target = getSurface(element);
  if (!transferGroup || target?.board.transferGroup !== transferGroup) return;
  const listeners = incoming.get(element) ?? new Set<() => void>();
  incoming.set(element, listeners);
  listeners.add(cancel);
  return () => {
    listeners.delete(cancel);
    if (!listeners.size) incoming.delete(element);
  };
}

function cancelIncoming(element: Element) {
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
    const target = getSurface(candidate);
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

// Both catalog and pointer drops use the receiving grid's policy. Measure
// once per event, even if fitting the incoming card takes several attempts.
export function dropTarget<T extends object>(
  element: Element,
  grid: Surface<T>,
  point: { clientX: number; clientY: number },
  aspectRatio?: AspectRatio,
) {
  const { board, path } = grid;
  let cells: ReturnType<typeof measures> | undefined;
  const read = () => (cells ??= measures(element, grid));
  const cellSize =
    typeof aspectRatio === 'object'
      ? surfaceCellSize(element, grid, read())
      : undefined;

  function plan(item: LayoutItem<T>, from?: Surface<T>) {
    const transfer = planTransfer(
      from?.board.items ?? [item],
      board.items,
      item.i,
      {
        ...board.options,
        autoPlace: board.autoPlaceOnDrop,
        from: from?.path,
        to: path,
      },
      {
        destinationCellSize: cellSize,
        external: !from,
        positionForSize: (fitted) => dropPosition(read(), grid, point, fitted),
        sourceOptions: from?.board.options ?? board.options,
      },
    );
    if (transfer && board.canDrop?.(transfer.result) !== false) return transfer;
  }

  return { cellSize, plan };
}
