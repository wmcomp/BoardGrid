import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { sameInputs } from './surface.js';
import type { LayoutItem } from './types.js';
import { tabBatches } from './virtualTab.js';
import { registerTabGrid } from './virtualTabNavigation.js';

// A group is one virtual item, even when a nested card holds focus or capture.
function rootCard(grid: HTMLElement, target: EventTarget | null) {
  const view = grid.ownerDocument.defaultView;
  if (!view || !(target instanceof view.Element) || !grid.contains(target))
    return;
  let id: string | undefined;
  for (
    let node: Element | null = target;
    node && node !== grid;
    node = node.parentElement
  )
    id = node.getAttribute('data-board-card') ?? id;
  return id === undefined ? undefined : { id, target };
}

export function useVirtualFocus<T extends object>(
  ref: RefObject<HTMLDivElement | null> | null,
  enabled: boolean,
  items: readonly LayoutItem<T>[],
  canTab: (item: LayoutItem<T>) => boolean,
) {
  const [focused, setFocused] = useState<ReturnType<typeof rootCard>>();
  const [captured, setCaptured] = useState<Set<string>>();
  const [extra, setExtra] = useState<Set<string>>();
  const tabSource = useRef({ canTab, items });
  const held = useRef<Map<number, string>>(undefined);

  // Re-registering cancels an in-flight Tab in this document. Parent renders
  // can supply new arrays and callbacks while the search spans several frames.
  useLayoutEffect(() => {
    tabSource.current = { canTab, items };
  }, [canTab, items]);

  useLayoutEffect(() => {
    // Removing a control need not dispatch focusout. Check the actual target
    // since activeElement can be body between focusout and focusin.
    if (focused && !ref?.current?.contains(focused.target))
      setFocused(undefined);
  });

  useLayoutEffect(() => {
    const grid = ref?.current;
    if (!enabled || !grid) return;
    return registerTabGrid({
      batches: (runs, backwards) => {
        const { items, canTab } = tabSource.current;
        return tabBatches(items, canTab, runs, backwards);
      },
      element: grid,
      setExtra,
      trackLayout: () => {
        const { items } = tabSource.current;
        return () => sameInputs(items, tabSource.current.items);
      },
    });
  }, [enabled, ref]);

  useLayoutEffect(() => {
    const grid = ref?.current;
    if (!enabled || !grid) return;
    const doc = grid.ownerDocument;
    const focus = (event: FocusEvent) => {
      setFocused(rootCard(grid, event.target));
      setExtra(undefined);
    };
    const blur = (event: FocusEvent) => {
      setFocused(rootCard(grid, event.relatedTarget));
      setExtra(undefined);
    };
    setExtra(undefined);
    setFocused(rootCard(grid, doc.activeElement));
    grid.addEventListener('focusin', focus);
    grid.addEventListener('focusout', blur);
    return () => {
      grid.removeEventListener('focusin', focus);
      grid.removeEventListener('focusout', blur);
    };
  }, [enabled, ref]);

  useLayoutEffect(() => {
    const grid = ref?.current;
    if (!grid) return;
    const doc = grid.ownerDocument;
    const view = doc.defaultView ?? window;
    // A nested touch drag can already hold capture when virtualization
    // switches on. Track real captures even while the full board is mounted.
    held.current ??= new Map<number, string>();
    const captures = held.current;
    const pointers = new Map(captures);
    const timers = new Map<number, number>();
    const publish = () =>
      setCaptured(pointers.size ? new Set(pointers.values()) : undefined);
    const clearTimers = () => {
      for (const timer of timers.values()) view.clearTimeout(timer);
      timers.clear();
    };
    const reset = () => {
      clearTimers();
      captures.clear();
      pointers.clear();
      publish();
    };
    // An ancestor's keyboard preview can revert on blur before the browser
    // delivers gotpointercapture to a nested button. Keep it through click.
    const capture = (event: PointerEvent) => {
      const { pointerId } = event;
      if (event.type === 'pointerdown' && event.isPrimary === false) return;
      const id = rootCard(grid, event.target)?.id;
      if (id === undefined) return;
      if (event.type === 'gotpointercapture') captures.set(pointerId, id);
      if (!enabled) return;
      view.clearTimeout(timers.get(pointerId));
      timers.delete(pointerId);
      if (pointers.get(pointerId) === id) return;
      pointers.set(pointerId, id);
      publish();
    };
    const release = ({ pointerId }: PointerEvent) => {
      captures.delete(pointerId);
      if (!enabled || !pointers.has(pointerId) || timers.has(pointerId)) return;
      timers.set(
        pointerId,
        view.setTimeout(() => {
          timers.delete(pointerId);
          pointers.delete(pointerId);
          publish();
        }, 0),
      );
    };
    grid.addEventListener('gotpointercapture', capture);
    grid.addEventListener('lostpointercapture', release);
    if (enabled) {
      publish();
      grid.addEventListener('pointerdown', capture, true);
      doc.addEventListener('pointerup', release, true);
      doc.addEventListener('pointercancel', release, true);
      view.addEventListener('blur', reset);
    }
    return () => {
      clearTimers();
      grid.removeEventListener('pointerdown', capture, true);
      grid.removeEventListener('gotpointercapture', capture);
      grid.removeEventListener('lostpointercapture', release);
      doc.removeEventListener('pointerup', release, true);
      doc.removeEventListener('pointercancel', release, true);
      view.removeEventListener('blur', reset);
    };
  }, [enabled, ref]);

  return (id: string) =>
    id === focused?.id || captured?.has(id) || extra?.has(id);
}
