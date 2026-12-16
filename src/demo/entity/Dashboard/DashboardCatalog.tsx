import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { catalog, catalogType, kinds } from '../../model/dashboard';
import { useDashboard } from './context';
import type { CatalogFeedback } from './useDashboardState';

export function DashboardCatalog() {
  const {
    add,
    cols,
    current: { items },
    feedback,
    width,
  } = useDashboard();
  const [status, setStatus] = useState<CatalogFeedback>();
  // Live gesture feedback should not cause the full board to render on every step.
  useImperativeHandle(feedback, () => setStatus, []);
  const previous = useRef({ cols, items, status });
  useLayoutEffect(() => {
    // A drop or a keyboard edit reports its result with the new layout.
    // Undo, deletion and regrouping change the layout without a fresh report.
    const last = previous.current;
    previous.current = { cols, items, status };
    if (
      status &&
      (cols !== last.cols || (items !== last.items && status === last.status))
    )
      setStatus(undefined);
  }, [cols, items, status]);
  return (
    <section aria-label="Каталог виджетов" className="catalog-strip">
      <div className="catalog-caption">
        <strong>
          {cols === 2 ? '2 колонки' : '12 колонок'} · {Math.round(width)} px
        </strong>
        <output aria-live={status?.keyboard ? 'off' : 'polite'}>
          <span>{status?.text ?? 'Нажмите на виджет или перетащите его.'}</span>
          {status?.detail && ` · ${status.detail}`}
        </output>
      </div>
      <div className="catalog-items">
        {kinds.map((kind) => (
          <button
            aria-label={`Добавить «${catalog[kind]}»`}
            className="btn"
            data-card-action={
              !items.length && kind === kinds[0] ? '' : undefined
            }
            data-catalog-kind={kind}
            data-kind={kind}
            draggable
            key={kind}
            onClick={() => {
              add(kind);
              setStatus({
                keyboard: false,
                text: `Добавлен виджет «${catalog[kind]}»`,
              });
            }}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setData(catalogType(kind), kind);
            }}
            onFocus={(event) => {
              const button = event.currentTarget;
              if (button.matches(':focus-visible'))
                button.scrollIntoView?.({
                  block: 'nearest',
                  inline: 'nearest',
                });
            }}
            type="button"
          >
            <Icon name={kind} size={16} />
            {catalog[kind]}
          </button>
        ))}
      </div>
    </section>
  );
}
