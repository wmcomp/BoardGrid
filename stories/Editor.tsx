import { BoardGrid, GridBackground, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Editor() {
  const grid = useBoardGrid({
    cols: 6,
    defaultLayouts: [{ h: 2, i: 'sales', title: 'Продажи', w: 3 }],
  });
  const hasOrders = grid.layouts.some(({ i }) => i === 'orders');

  return (
    <>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}
      >
        <button onClick={() => grid.move('sales', 1, 0)} type="button">
          Продажи вправо
        </button>
        <button onClick={() => grid.resize('sales', 0, 1, 's')} type="button">
          Увеличить высоту
        </button>
        <button
          onClick={() =>
            grid.setLayouts(
              hasOrders
                ? grid.layouts.filter(({ i }) => i !== 'orders')
                : [...grid.layouts, { i: 'orders', title: 'Заказы', w: 2 }],
            )
          }
          type="button"
        >
          {hasOrders ? 'Удалить заказы' : 'Добавить заказы'}
        </button>
      </div>
      <BoardGrid
        {...grid.gridProps}
        background={<GridBackground variant="cells" />}
        gap={12}
        getItemLabel={({ title }) => String(title)}
        positionStrategy={({ i }) => ({
          background: i === 'sales' ? '#e8eeff' : '#dcf7ee',
          borderRadius: 10,
          color: '#17233d',
        })}
        renderItem={({ w, h }) => (
          <strong style={{ margin: 10 }}>
            {w} × {h}
          </strong>
        )}
        rowHeight={80}
      />
    </>
  );
}
