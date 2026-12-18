import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
  createLayout,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Sales() {
  const [items, setItems] = useState(() =>
    createLayout([{ i: 'sales', payload: { children: 'Продажи' }, w: 3 }], {
      cols: 6,
    }),
  );

  return (
    <BoardGrid
      cols={6}
      customHandle
      layouts={items}
      onChange={setItems}
      renderItem={(item) => (
        <header
          style={{ alignItems: 'center', display: 'flex', gap: 8, padding: 18 }}
        >
          <BoardDragHandle aria-label="Переместить продажи" />
          <strong>{item.payload?.children}</strong>
        </header>
      )}
      rowHeight={100}
    >
      <BoardCard
        layout={items[0]}
        style={{ background: '#dcf7ee', borderRadius: 12 }}
      />
    </BoardGrid>
  );
}
