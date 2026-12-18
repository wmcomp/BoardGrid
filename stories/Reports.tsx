import { ResponsiveBoardGrid, type ResponsiveLayouts } from 'board-grid';
import 'board-grid/style.css';
import { useState } from 'react';

export function Reports({ readOnly = false }) {
  const [width, setWidth] = useState(720);
  const [layouts, setLayouts] = useState<ResponsiveLayouts>({
    narrow: [{ i: 'Выручка' }, { i: 'Расходы' }],
    wide: [
      { i: 'Выручка', w: 2 },
      { i: 'Расходы', w: 1 },
    ],
  });

  return (
    <>
      <label>
        Максимальная ширина — {width} px
        <input
          max={720}
          min={280}
          onChange={(event) => setWidth(event.target.valueAsNumber)}
          style={{ display: 'block', marginBlock: 16, width: '100%' }}
          type="range"
          value={width}
        />
      </label>
      <div style={{ maxWidth: width }}>
        <ResponsiveBoardGrid
          breakpoints={{ narrow: 0, wide: 480 }}
          cols={{ narrow: 1, wide: 3 }}
          gap={12}
          layouts={layouts}
          onChange={setLayouts}
          readOnly={readOnly}
          renderItem={({ i }) => (
            <strong
              style={{
                background: i === 'Выручка' ? '#dcf7ee' : '#fff1d9',
                borderRadius: 10,
                color: '#17233d',
                display: 'grid',
                flex: 1,
                placeItems: 'center',
              }}
            >
              {i}
            </strong>
          )}
          rowHeight={104}
        />
      </div>
    </>
  );
}
