import { useEffect, useRef } from 'react';
import { getDisplayRow } from '../../../components/BoardGrid';
import type { Card } from '../../model/dashboard';
import { rowHeight } from './constant';

export function inTabOrder(items: Card[], collapsedGroups: readonly string[]) {
  const collapsed = new Set(collapsedGroups);
  return items.flatMap((card) =>
    card.children && !collapsed.has(card.i) ? [card, ...card.children] : card,
  );
}

export function useCardFocus(
  layouts: Card[],
  collapsedGroups: readonly string[],
  gap: number,
  virtualize: boolean,
  editedId?: string,
) {
  const canvas = useRef<HTMLDivElement>(null);
  const scrollTarget = useRef<string | undefined>(undefined);
  const opener = useRef<{ id: string; index: number } | undefined>(undefined);

  useEffect(() => {
    if (editedId && virtualize) {
      // While the dialog is open the original widget can leave the window.
      opener.current = {
        id: editedId,
        index: inTabOrder(layouts, collapsedGroups).findIndex(
          (card) => card.i === editedId,
        ),
      };
      return;
    }
    let id = scrollTarget.current;
    scrollTarget.current = undefined;
    const previous = opener.current;
    opener.current = undefined;
    if (!id && previous) {
      const cards = inTabOrder(layouts, collapsedGroups);
      // Deletion and ungrouping keep the old Tab position in the full layout.
      id = cards.some((card) => card.i === previous.id)
        ? previous.id
        : cards[Math.min(previous.index, cards.length - 1)]?.i;
    }
    const root = canvas.current;
    if (!root || !id) return;

    const focus = () => {
      const actions =
        root.querySelectorAll<HTMLButtonElement>('[data-card-action]');
      const target = Array.from(actions).find(
        (button) => button.dataset.cardAction === id,
      );
      if (!target) return false;
      target
        .closest('[data-board-card]')
        ?.scrollIntoView?.({ block: 'nearest' });
      // The card can be taller than the viewport. Keep its controls in view.
      target.focus();
      return true;
    };
    if (focus() || !virtualize) return;

    // The board mounts an entire group once any of its rows is visible.
    const owner = layouts.find(
      (card) => card.i === id || card.children?.some((child) => child.i === id),
    );
    if (!owner) return;
    const active = document.activeElement;
    const observer = new MutationObserver(() => {
      if (document.activeElement !== active || focus()) observer.disconnect();
    });
    observer.observe(root, { childList: true, subtree: true });
    const row = getDisplayRow(layouts, collapsedGroups, owner.y);
    window.scrollBy({
      top: root.getBoundingClientRect().top + row * (rowHeight + gap) - gap,
    });
    return () => observer.disconnect();
  }, [collapsedGroups, editedId, gap, layouts, virtualize]);

  return { canvas, scrollTarget };
}
