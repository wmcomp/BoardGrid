import { BoardGrid, type BoardGridProps, createLayout } from 'board-grid';
import 'board-grid/style.css';
import { useState } from 'react';

export function Metrics({
  gap = 12,
  readOnly = false,
  rowHeight = 108,
}: Pick<BoardGridProps, 'gap' | 'readOnly' | 'rowHeight'>) {
  const [items, setItems] = useState(() =>
    createLayout<{ value: string; color: string }>(
      [
        { i: 'Заказы', payload: { color: '#e8eeff', value: '1 482' } },
        { i: 'Доставлено', payload: { color: '#dcf7ee', value: '1 320' } },
        { i: 'В пути', payload: { color: '#fff1d9', value: '138' } },
        { i: 'Возвраты', payload: { color: '#fce6ee', value: '24' } },
      ],
      { cols: 4, itemsPerRow: 2 },
    ),
  );

  return (
    <BoardGrid
      cols={4}
      gap={gap}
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
          {i}
          <strong style={{ display: 'block', fontSize: 28, marginTop: 8 }}>
            {payload?.value}
          </strong>
        </article>
      )}
      rowHeight={rowHeight}
    />
  );
}
