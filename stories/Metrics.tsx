import {
  BoardGrid,
  type BoardGridProps,
  createLayout,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Metrics({
  gap = 12,
  readOnly = false,
  rowHeight = 108,
}: Pick<BoardGridProps, 'gap' | 'readOnly' | 'rowHeight'>) {
  const [items, setItems] = useState(() =>
    createLayout<{ name: string; value: string; color: string }>(
      [
        {
          i: 'orders',
          payload: { color: '#e8eeff', name: 'Заказы', value: '1 482' },
        },
        {
          i: 'delivered',
          payload: { color: '#dcf7ee', name: 'Доставлено', value: '1 320' },
        },
        {
          i: 'shipping',
          payload: { color: '#fff1d9', name: 'В пути', value: '138' },
        },
        {
          i: 'returns',
          payload: { color: '#fce6ee', name: 'Возвраты', value: '24' },
        },
      ],
      { cols: 4, itemsPerRow: 2 },
    ),
  );

  return (
    <BoardGrid
      cols={4}
      gap={gap}
      getItemLabel={({ i, payload }) => payload?.name ?? i}
      layouts={items}
      onChange={setItems}
      readOnly={readOnly}
      renderItem={({ i, payload }) => (
        <article
          style={{
            background: payload?.color,
            borderRadius: 12,
            color: '#17233d',
            flex: 1,
            overflow: 'hidden',
            padding: 16,
          }}
        >
          {payload?.name ?? i}
          <strong style={{ display: 'block', fontSize: 28, marginTop: 8 }}>
            {payload?.value}
          </strong>
        </article>
      )}
      rowHeight={rowHeight}
    />
  );
}
