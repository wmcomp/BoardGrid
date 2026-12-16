import { useCallback, useLayoutEffect, useRef } from 'react';
import { getDisplayRow } from '../../../components/BoardGrid';
import { rowHeight } from './constant';
import { useDashboard } from './context';

type Position = number | 'end';

export function useVirtualScroll(showPanel: boolean, contained: boolean) {
  const { layouts, gap, collapsedGroups } = useDashboard();
  const previous = useRef({ gap, layouts });
  const viewport = useRef<HTMLElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const position = useRef<Position | null>(null);

  const scrollTo = useCallback(
    (target: Position) => {
      const board = viewport.current;
      if (!board) return;
      const offset = target === 'end' ? board.scrollHeight : target;
      if (contained) {
        board.scrollTop = offset;
        // The phone settings sheet reserves scroll padding on the page.
        board.scrollIntoView?.({ block: 'nearest' });
        return;
      }
      // The sticky toolbar may wrap or sit below a storage warning.
      const bar = toolbar.current;
      const inset = bar
        ? bar.offsetHeight + (Number.parseFloat(getComputedStyle(bar).top) || 0)
        : 0;
      const top = window.scrollY + board.getBoundingClientRect().top;
      const page = document.documentElement;
      const sheet = Number.parseFloat(
        getComputedStyle(page).scrollPaddingBottom,
      );
      // On a short screen the catalog alone can push row one below the fold.
      const roomForHeader = !sheet && top + rowHeight <= window.innerHeight;
      page.scrollTop = !offset && roomForHeader ? 0 : top - inset + offset;
    },
    [contained],
  );

  const resize = useCallback(() => {
    const board = viewport.current;
    const bar = toolbar.current;
    if (!board || !bar) return;
    board.style.setProperty('--toolbar-height', `${bar.offsetHeight}px`);
    if (contained) {
      const top = window.scrollY + board.getBoundingClientRect().top;
      board.style.setProperty('--viewport-top', `${top}px`);
    }
  }, [contained]);

  // Opening the catalog or switching to preview can move the toolbar
  // without resizing it. Measure after each dashboard update as well.
  useLayoutEffect(resize);

  // Switching between compact and desktop layouts changes group heights.
  // Follow the group at the top instead of reusing its old pixel offset.
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { gap, layouts };
    const offset = position.current;
    if (old.gap === gap || !offset || (!contained && !window.scrollY)) return;
    if (offset === 'end') return scrollTo(offset);
    const row = Math.round(offset / (rowHeight + old.gap));
    const anchor = old.layouts.find((item) => {
      if (!item.children || item.y + item.h <= row) return false;
      const start = getDisplayRow(old.layouts, collapsedGroups, item.y);
      const height = collapsedGroups.includes(item.i) ? 1 : item.h;
      return start <= row && row < start + height;
    });
    if (!anchor) return;
    const group = layouts.find((item) => item.i === anchor.i);
    if (group)
      scrollTo(
        getDisplayRow(layouts, collapsedGroups, group.y) * (rowHeight + gap),
      );
  }, [layouts, gap, collapsedGroups, contained, scrollTo]);

  useLayoutEffect(() => {
    const board = viewport.current;
    const bar = toolbar.current;
    if (!board) return;
    if (position.current !== null) {
      if (contained) document.documentElement.scrollTop = 0;
      scrollTo(position.current);
      position.current = null;
    }

    // The sidebar can enable block scrolling even without a navigation bar.
    // Track page scrolling before the old scroll range disappears.
    const scroller = contained ? board : document.documentElement;
    const source = contained ? board : window;
    const remember = () => {
      // At the very top, toggling navigation should keep the header in view.
      if (!contained && !scroller.scrollTop) {
        position.current = null;
        return;
      }
      const atEnd =
        scroller.scrollTop > 0 &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      position.current = atEnd
        ? 'end'
        : contained
          ? board.scrollTop
          : Math.max(
              0,
              (bar?.getBoundingClientRect().bottom ?? 0) -
                board.getBoundingClientRect().top,
            );
    };
    // A fresh mount at the top is not a request to scroll to the first row.
    if (scroller.scrollTop) remember();
    source.addEventListener('scroll', remember);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    if (showPanel && bar) observer?.observe(bar);
    return () => {
      source.removeEventListener('scroll', remember);
      observer?.disconnect();
      board.style.removeProperty('--viewport-top');
      board.style.removeProperty('--toolbar-height');
    };
  }, [contained, resize, scrollTo, showPanel]);

  return { scrollTo, toolbar, viewport };
}
