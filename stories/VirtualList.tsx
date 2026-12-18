import { BoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useMemo } from 'react';

export function VirtualList({ overscan = 2 }) {
  const orders = useMemo(
    () => Array.from({ length: 1000 }, (_, n) => ({ i: `Заказ № ${n + 1}` })),
    [],
  );

  return (
    <section
      aria-label="Заказы"
      style={{ height: 280, overflow: 'auto' }}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Для прокрутки с клавиатуры.
      tabIndex={0}
    >
      <BoardGrid
        cols={2}
        gap={8}
        layouts={orders}
        renderItem={({ i }) => (
          <div
            style={{
              background: '#f0f4fb',
              borderRadius: 8,
              color: '#17233d',
              flex: 1,
              padding: 16,
            }}
          >
            {i}
          </div>
        )}
        rowHeight={56}
        virtualize={{ isItemFocusable: () => false, overscan }}
      />
    </section>
  );
}
