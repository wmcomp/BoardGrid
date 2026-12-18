import {
  BoardGrid,
  GridBackground,
  type LayoutInput,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function DragArea() {
  const [items, setItems] = useState<LayoutInput[]>([
    { h: 2, i: 'chart', w: 3 },
  ]);

  return (
    <BoardGrid
      background={<GridBackground color="#829aca66" size={1} variant="lines" />}
      cols={6}
      containerPadding={[20, 16]}
      dragCancel="button:not([data-board-drag]), input, .tools"
      dragHandle=".title, [data-board-drag]"
      dragThreshold={8}
      gap={[12, 8]}
      getItemLabel={() => 'График'}
      layouts={items}
      onChange={setItems}
      renderItem={() => (
        <header
          className="title"
          style={{
            background: '#e8eeff',
            borderRadius: 10,
            cursor: 'grab',
            flex: 1,
            padding: 20,
            touchAction: 'none',
          }}
        >
          <strong>График</strong>
          <input
            aria-label="Период"
            defaultValue="Декабрь"
            style={{ boxSizing: 'border-box', marginTop: 12, width: '100%' }}
          />
        </header>
      )}
      rowHeight={64}
      rows={3}
    />
  );
}
