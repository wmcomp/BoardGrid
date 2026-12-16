import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useVirtualScroll() {
  const viewport = useRef<HTMLElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const [pageScroll, setPageScroll] = useState(false);
  const pending = useRef<number | null>(null);

  // Tab and keyboard moves must also clear the sticky controls.
  useLayoutEffect(() => {
    const board = viewport.current;
    const bar = toolbar.current;
    if (!pageScroll || !board || !bar || typeof ResizeObserver === 'undefined')
      return;
    const resize = () => {
      board.style.setProperty('--toolbar-height', `${bar.offsetHeight}px`);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      board.style.removeProperty('--toolbar-height');
    };
  }, [pageScroll]);

  // The sticky toolbar can wrap. Align the requested row just below it.
  const scrollTo = useCallback(
    (offset: number) => {
      const board = viewport.current;
      const bar = toolbar.current;
      if (!board || !bar) return;
      if (!pageScroll) {
        board.scrollTop = offset;
        return;
      }
      const start =
        window.scrollY + board.getBoundingClientRect().top - bar.offsetHeight;
      document.documentElement.scrollTop = offset ? start + offset : 0;
    },
    [pageScroll],
  );

  function switchScroll(onPage: boolean) {
    const board = viewport.current;
    const bar = toolbar.current;
    if (!board || !bar || onPage === pageScroll) return;
    // Read the current position before the old scroll range disappears.
    const scroller = pageScroll ? document.documentElement : board;
    const atEnd =
      scroller.scrollTop > 0 &&
      scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    pending.current = atEnd
      ? board.scrollHeight
      : pageScroll
        ? Math.max(0, bar.offsetHeight - board.getBoundingClientRect().top)
        : board.scrollTop;
    setPageScroll(onPage);
  }

  function resetScroll() {
    // Clear the old scrollport now and the restored block after the mode change.
    scrollTo(0);
    pending.current = pageScroll ? 0 : null;
    setPageScroll(false);
  }

  useLayoutEffect(() => {
    if (pending.current === null) return;
    scrollTo(pending.current);
    pending.current = null;
  }, [scrollTo]);

  return { pageScroll, resetScroll, scrollTo, switchScroll, toolbar, viewport };
}
