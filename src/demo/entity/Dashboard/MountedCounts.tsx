import { type RefObject, useEffect, useState } from 'react';
import css from './viewport.module.css';

export function MountedCounts({
  groupCount,
  viewport,
  widgetCount,
}: {
  groupCount: number;
  viewport: RefObject<HTMLElement | null>;
  widgetCount: number;
}) {
  const [counts, setCounts] = useState({ groups: 0, widgets: 0 });
  useEffect(() => {
    // The grid can disappear when the last card is deleted.
    const board = viewport.current;
    if (!board) return;
    const measure = () => {
      const groups = board.querySelectorAll('[data-board-group]').length;
      const widgets = board.querySelectorAll(
        '[data-board-card]:not([data-board-group])',
      ).length;
      setCounts((old) =>
        old.groups === groups && old.widgets === widgets
          ? old
          : { groups, widgets },
      );
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(board, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [viewport]);

  return (
    <div className={css.counts}>
      <span>В DOM</span>
      <span>
        Карточек <strong data-mounted-widgets="">{counts.widgets}</strong> из{' '}
        {widgetCount}
      </span>
      <span>
        Групп <strong data-mounted-groups="">{counts.groups}</strong> из{' '}
        {groupCount}
      </span>
    </div>
  );
}
