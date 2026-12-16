import type { KeyboardEvent, MouseEvent } from 'react';
import { arrows } from './constant.js';
import { beginGesture, type GestureState } from './gesture.js';
import type { ResizeHandle } from './types.js';

export function toggleKeyboard<T extends object>(
  state: GestureState<T>,
  event: MouseEvent<HTMLButtonElement>,
  id: string,
  handle?: ResizeHandle,
) {
  const afterDrag = event.detail > 0 && state.ignoreClick;
  state.ignoreClick = false;
  if (afterDrag) return;
  const { keyboard } = state;
  if (keyboard) {
    if (keyboard.id === id && keyboard.handle === handle) {
      keyboard.confirm();
      return;
    }
    state.active?.cancel();
  }
  const { items } = state.grid;
  const index = items.findIndex((card) => card.i === id);
  if (state.active || index < 0) return;
  const button = event.currentTarget;
  button.focus({ preventScroll: true });
  const {
    activate,
    cancel,
    confirm,
    listen,
    preview,
    project,
    signal,
    update,
  } = beginGesture(state, index, 'keyboard', handle, button, () => {
    state.keyboard = undefined;
  });
  state.focus = button;
  const { projection } = state.grid;
  let displayDy = 0;
  state.keyboard = {
    confirm,
    handle,
    id,
    step(dx, dy) {
      // Count requested cells even after a swap or a blocked move.
      const { current } = preview;
      const requested =
        projection?.layoutDelta(items[index], displayDy + dy, handle) ??
        current.dy + dy;
      const next = project(current.dx + dx, requested);
      if (next.dy === requested) displayDy += dy;
      preview.current = next;
      update();
      if (!signal.aborted && next.items !== current.items)
        state.setPreview({ handle, id, items: next.items, mode: 'keyboard' });
    },
  };
  listen(button, 'blur', cancel);
  activate();
  if (!signal.aborted)
    state.setPreview({ handle, id, items, mode: 'keyboard' });
}

export function stepKeyboard<T extends object>(
  state: GestureState<T>,
  event: KeyboardEvent,
) {
  if (!state.keyboard) return;
  // A surrounding editor may stop keydown before it reaches the window.
  // Consume only the Escape that cancels the active edit.
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    state.active?.cancel();
    return;
  }
  const delta = arrows[event.key];
  if (!delta) return;
  event.preventDefault();
  event.stopPropagation();
  state.keyboard.step(...delta);
}
