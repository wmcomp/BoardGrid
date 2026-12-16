import {
  type MouseEvent,
  type PointerEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Controls } from './context.js';
import { dragTarget } from './dragTarget.js';
import { useExternalDrop } from './externalDrop.js';
import type { GestureState, KeyboardListener, Preview } from './gesture.js';
import { stepKeyboard, toggleKeyboard } from './keyboard.js';
import { startPointer } from './pointer.js';
import { cancelIncoming, surfaces, updateSurface } from './pointerDrop.js';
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
    // An expanded ancestor renders the projected size and children. The
    // active gesture must still compare and calculate from the original grid.
    const source =
      state.active && grid.board.growth && grid.path.length
        ? {
            ...grid,
            cols: previous.cols,
            items: previous.items,
            rows: previous.rows,
          }
        : grid;
    state.grid = source;
    state.onKeyboardEvent = onKeyboardEvent;
    updateSurface(element, previous, source);
    if (
      state.active &&
      (!compatibleSurface(previous, source) ||
        (previous.board.options !== grid.board.options &&
          !state.active.valid()))
    )
      state.active.cancel();
  }, [grid, onKeyboardEvent]);

  useLayoutEffect(() => {
    const element = ref.current;
    const state = session.current;
    return () => {
      if (element) {
        surfaces.delete(element);
        cancelIncoming(element);
      }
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
    if (button === button.ownerDocument.activeElement)
      button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [preview]);

  const editable = !!grid.board.onChange;
  const { dragCancel, dragHandle, showResizeHandles } = grid.board;
  const delegated = dragHandle !== undefined || dragCancel !== undefined;
  // A gesture changes the controls of just one card. Keep the handlers
  // shared by the other cards independent of the current preview.
  const controls = useMemo<Controls | null>(() => {
    if (!editable) return null;
    return {
      customHandle,
      showResizeHandles,
      start: (event, id, handle) => {
        // A blur could restore the layout and move a different button before click.
        if (session.current.keyboard) event.preventDefault();
        else if (handle || !delegated)
          startPointer(session.current, ref.current, event, id, handle);
      },
      step: (event) => stepKeyboard(session.current, event),
      toggle: (event, id, handle) =>
        toggleKeyboard(session.current, event, id, handle),
    };
  }, [customHandle, delegated, editable, showResizeHandles]);

  // Delegate once per grid, so selectors also work on dynamically added
  // widget content without walking every card or changing its markup.
  const dragEvents =
    editable && delegated
      ? {
          onClickCapture(event: MouseEvent) {
            if (event.detail > 0 && session.current.ignoreClick) {
              session.current.ignoreClick = false;
              event.preventDefault();
              event.stopPropagation();
            }
          },
          onPointerDown(event: PointerEvent) {
            if (event.defaultPrevented || session.current.active) return;
            const source = dragTarget(event, session.current.grid.board);
            if (source)
              startPointer(
                session.current,
                ref.current,
                event,
                source.id,
                undefined,
                source.target,
              );
          },
          onPointerDownCapture(event: PointerEvent) {
            if (event.isPrimary !== false) session.current.ignoreClick = false;
          },
        }
      : undefined;
  const { id, mode, handle } = preview ?? {};
  const activeControls = useMemo(
    () =>
      controls && id !== undefined && mode
        ? { ...controls, active: { handle, id, mode } }
        : null,
    [controls, handle, id, mode],
  );

  return {
    activeControls,
    controls,
    display:
      (!grid.path.length && grid.board.growth?.layouts) ||
      preview?.items ||
      grid.items,
    dragEvents,
    minHeight: grid.rows === undefined ? preview?.minHeight : undefined,
    placeholder,
    ref,
    reservedRows: preview?.reservedRows,
  };
}
