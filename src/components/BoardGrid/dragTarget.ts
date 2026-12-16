import type { PointerEvent } from 'react';
import { interactiveSelector } from './constant.js';
import type { Board } from './surface.js';

/** Walk only the originating card, including events from an open shadow root. */
export function dragTarget<T extends object>(
  event: PointerEvent,
  { dragHandle, dragCancel }: Board<T>,
) {
  const grid = event.currentTarget;
  const view = grid.ownerDocument.defaultView ?? window;
  let moveButton: Element | undefined;
  let matched: Element | undefined;
  for (const node of event.nativeEvent.composedPath()) {
    if (!(node instanceof view.Element)) continue;
    if (node.matches('[data-board-grid], button[data-resize], :disabled'))
      return;
    if (node.hasAttribute('data-board-drag')) moveButton = node;
    try {
      if (dragCancel !== undefined && node.matches(dragCancel)) return;
      if (dragHandle !== undefined && node.matches(dragHandle))
        matched ??= node;
      else if (node.matches(interactiveSelector)) return;
    } catch {
      // Invalid selectors must never turn into a whole-card drag.
      return;
    }
    const id = node.getAttribute('data-board-card');
    if (id !== null) {
      const target = dragHandle === undefined ? node : matched;
      // A portal's React parent may be in a different grid.
      if (target && node.closest('[data-board-grid]') === grid)
        return { id, target: moveButton ?? target };
      return;
    }
  }
}
