import { BoardGrid, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function PlainBoard() {
  const [transform, setTransform] = useState(false);
  const grid = useBoardGrid({
    cols: 6,
    defaultLayouts: [
      { h: 2, i: 'chart', resizeHandles: ['se'], title: 'Продажи', w: 3 },
    ],
  });

  return (
    <>
      <style>{`
        .reports [data-board-card] { background: #183456; color: white; border-radius: 10px; }
        .reports [data-board-title] { padding: 8px 44px 8px 12px; }
        .reports [data-board-drag], .reports [data-resize] { color: inherit; }
        .reports [data-board-active], .reports button:focus-visible {
          outline: 2px solid #089571;
          outline-offset: 2px;
        }
        .reports [data-board-drop="blocked"] { outline: 2px dashed #b42736; }
        .reports [data-board-placeholder] { background: #08957133; }
      `}</style>
      <label style={{ display: 'block', marginBottom: 16 }}>
        <input
          checked={transform}
          onChange={(event) => setTransform(event.target.checked)}
          type="checkbox"
        />{' '}
        Позиционирование через transform
      </label>
      <BoardGrid
        {...grid.gridProps}
        className="reports"
        positionStrategy={transform ? 'transform' : 'absolute'}
        renderItem={({ w, h }) => (
          <strong style={{ paddingLeft: 12 }}>
            {w} × {h}
          </strong>
        )}
        renderResizeHandle={() => <span aria-hidden="true">↘</span>}
        rowHeight={88}
        styleless
      />
    </>
  );
}
