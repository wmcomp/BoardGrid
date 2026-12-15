import { useLayoutEffect, useRef } from 'react';

export function useStorageNotice() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const notice = ref.current;
    if (!notice) return;
    const root = document.documentElement;

    const revealFocus = () => {
      const active = document.activeElement;
      if (
        !(active instanceof HTMLElement) ||
        active === document.body ||
        active.closest('dialog') ||
        notice.contains(active)
      )
        return;
      const { top, bottom } = active.getBoundingClientRect();
      if (top < notice.offsetHeight || bottom > window.innerHeight)
        active.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    };

    // Keep both the header and focused controls clear of a wrapping message.
    const resize = () => {
      root.style.setProperty(
        '--storage-notice-height',
        `${notice.offsetHeight}px`,
      );
      revealFocus();
    };
    resize();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(notice);
    document.addEventListener('focusin', revealFocus);
    return () => {
      observer?.disconnect();
      document.removeEventListener('focusin', revealFocus);
      root.style.removeProperty('--storage-notice-height');
    };
  }, []);
  return ref;
}
