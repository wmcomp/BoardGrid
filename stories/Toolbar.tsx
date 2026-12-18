import {
  BoardCard,
  BoardGrid,
  GridBackground,
  useBoardGrid,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Toolbar({ showResizeHandles = true }) {
  const initial = [{ i: 'Отчёт', w: 2 }];
  const grid = useBoardGrid({ cols: 4, defaultLayouts: initial, rows: 2 });
  const [report] = grid.layouts;

  return (
    <>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}
      >
        <button
          disabled={report.x === 0}
          onClick={() => grid.move(report.i, -1, 0)}
          type="button"
        >
          Влево
        </button>
        <button
          disabled={report.x + report.w === 4}
          onClick={() => grid.move(report.i, 1, 0)}
          type="button"
        >
          Вправо
        </button>
        <button
          disabled={report.x + report.w === 4}
          onClick={() => grid.resize(report.i, 1, 0)}
          type="button"
        >
          Расширить
        </button>
        <button onClick={() => grid.setLayouts(initial)} type="button">
          Сбросить
        </button>
      </div>
      <BoardGrid
        {...grid.gridProps}
        background={<GridBackground variant="cells" />}
        gap={10}
        rowHeight={96}
        showResizeHandles={showResizeHandles}
      >
        <BoardCard
          layout={report}
          style={{
            background: '#dcf7ee',
            borderRadius: 10,
            color: '#135c4c',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <strong>{report.i}</strong>
          {report.w} × {report.h}
        </BoardCard>
      </BoardGrid>
    </>
  );
}
