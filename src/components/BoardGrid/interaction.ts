import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Controls } from './context.js';
import { useExternalDrop } from './externalDrop.js';
import type { GestureState, KeyboardListener, Preview } from './gesture.js';
import { stepKeyboard, toggleKeyboard } from './keyboard.js';
import { startPointer } from './pointer.js';
import { surfaces } from './pointerDrop.js';
import { compatibleSurface, type Surface } from './surface.js';

export type { Board, Surface } from './surface.js';

export function useInteraction<T extends object>(
  grid: Surface<T>,
  customHandle?: boolean,
  onKeyboardEvent?: KeyboardListener<T>,
) {
  const ref = useRef<HTMLDivElement>(null);
  const placeholder = useExternalDrop(ref, grid, surfaces);
  const [preview, setPreview] = useState<Preview<T>>();
  const session = useRef<GestureState<T>>({
    grid,
    ignoreClick: false,
    onKeyboardEvent,
    setPreview,
  });

  // Pointer listeners outlive renders. Refresh both the source and the drop
  // registry before checking a pending preview against the latest policy.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const state = session.current;
    const previous = state.grid;
    state.grid = grid;
    state.onKeyboardEvent = onKeyboardEvent;
    surfaces.set(element, grid);
    if (
      state.active &&
      (!compatibleSurface(previous, grid) ||
        (previous.board.options !== grid.board.options &&
          !state.active.valid()))
    )
      state.active.cancel();
  }, [grid, onKeyboardEvent]);

  useLayoutEffect(() => {
    const element = ref.current;
    const state = session.current;
    return () => {
      if (element) surfaces.delete(element);
      state.active?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    preview?.afterLayout?.();
    // Follow the focused handle after each step and when Escape restores the card.
    const state = session.current;
    const button = state.focus;
    if (!button) return;
    if (!preview) state.focus = undefined;
    if (button === document.activeElement)
      button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [preview]);

  const handlers = useMemo<Pick<Controls, 'start' | 'step' | 'toggle'>>(
    () => ({
      start: (event, id, handle) =>
        startPointer(session.current, ref.current, event, id, handle),
      step: (event) => stepKeyboard(session.current, event),
      toggle: (event, id, handle) =>
        toggleKeyboard(session.current, event, id, handle),
    }),
    [],
  );
  const { id, mode, handle } = preview ?? {};
  const editable = !!grid.board.onChange;
  const { showResizeHandles } = grid.board;
  const controls = useMemo<Controls | null>(
    () =>
      editable
        ? {
            ...handlers,
            active: id !== undefined && mode ? { handle, id, mode } : undefined,
            customHandle,
            showResizeHandles,
          }
        : null,
    [editable, handlers, id, mode, handle, customHandle, showResizeHandles],
  );

  return {
    controls,
    display: preview?.items ?? grid.items,
    minHeight: grid.rows === undefined ? preview?.minHeight : undefined,
    placeholder,
    ref,
    reservedRows: preview?.reservedRows,
  };
}
