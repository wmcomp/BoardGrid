import { type RefObject, useEffect, useState } from 'react';
import { groupCount, widgetCount } from '../../model/VirtualExample';
import css from './style.module.css';

export function MountedCounts({
  viewport,
}: {
  viewport: RefObject<HTMLElement | null>;
}) {
  const [counts, setCounts] = useState({ groups: 0, widgets: 0 });
  useEffect(() => {
    const grid = viewport.current?.querySelector('[data-board-grid]');
    if (!grid) return;
    // A transfer can change how many cards belong to mounted groups
    // without adding or removing a group at the root.
    const measure = () => {
      const groups = grid.querySelectorAll('[data-board-group]').length;
      const widgets = grid.querySelectorAll('[data-virtual-widget]').length;
      setCounts((old) =>
        old.groups === groups && old.widgets === widgets
          ? old
          : { groups, widgets },
      );
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(grid, { childList: true, subtree: true });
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
