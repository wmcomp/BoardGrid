import {
  ResponsiveBoardGrid,
  type ResponsiveLayouts,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Reports({ readOnly = false }) {
  const [width, setWidth] = useState(720);
  const [layouts, setLayouts] = useState<ResponsiveLayouts>({
    wide: [
      { h: 1, i: 'Выручка', w: 8, x: 0, y: 0 },
      { h: 1, i: 'Расходы', w: 4, x: 8, y: 0 },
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
          cols={{ narrow: 1, wide: 12 }}
          containerPadding={{ narrow: 8, wide: [24, 16] }}
          gap={{ narrow: 8, wide: [16, 12] }}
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
