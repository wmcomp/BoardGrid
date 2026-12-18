import {
  BoardGrid,
  GridBackground,
  type ResponsiveLayouts,
  useResponsiveLayout,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function MeasuredBoard() {
  const [width, setWidth] = useState(100);
  const [layouts, setLayouts] = useState<ResponsiveLayouts>({
    lg: [{ h: 2, i: 'visits', title: 'Посещения', w: 6 }],
  });
  const active = useResponsiveLayout({
    gap: 8,
    layouts,
    onChange: setLayouts,
    rowHeight: 80,
  });

  return (
    <>
      <label>
        Ширина контейнера — {width} %
        <input
          max={100}
          min={35}
          onChange={(event) => setWidth(event.target.valueAsNumber)}
          style={{ display: 'block', marginBlock: 12, width: '100%' }}
          type="range"
          value={width}
        />
      </label>
      <output>
        {Math.round(active.width)} px · {active.breakpoint} · Колонок:{' '}
        {active.cols}
      </output>
      <section
        ref={active.containerRef}
        style={{ marginTop: 12, width: `${width}%` }}
      >
        <BoardGrid
          background={<GridBackground variant="cells" />}
          cellSize={active.cellSize}
          cols={active.cols}
          containerPadding={active.containerPadding}
          gap={active.gap}
          getItemLabel={({ title }) => String(title)}
          layoutKey={active.breakpoint}
          layouts={active.boardInput}
          onChange={active.onChange}
          positionStrategy={() => ({
            background: '#e8eeff',
            borderRadius: 10,
            color: '#17233d',
          })}
          rowHeight={80}
        />
      </section>
    </>
  );
}
