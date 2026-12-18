import { BoardGrid, type LayoutInput } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function LongBoard() {
  const [layouts, setLayouts] = useState<LayoutInput[]>(() =>
    Array.from({ length: 1000 }, (_, i) => ({
      i: String(i),
      resizeHandles: ['se'],
      title: `Отчёт ${i + 1}`,
    })),
  );

  return (
    <section aria-label="Отчёты" style={{ height: 500, overflowY: 'auto' }}>
      <BoardGrid
        cols={4}
        gap={8}
        getItemLabel={({ title }) => String(title)}
        layouts={layouts}
        onChange={setLayouts}
        positionStrategy={() => ({
          background: '#e8eeff',
          borderRadius: 10,
          color: '#17233d',
        })}
        rowHeight={96}
        virtualize
      />
    </section>
  );
}
