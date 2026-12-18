import { BoardGrid, GridBackground, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Catalog({ autoPlaceOnDrop = false }) {
  const grid = useBoardGrid({ cols: 6 });
  const [message, setMessage] = useState('');
  const type = 'application/x-report';
  const item = { i: `Продажи № ${grid.layouts.length + 1}`, w: 2 };

  return (
    <>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}
      >
        <button
          data-sales=""
          draggable
          onClick={() => {
            grid.setLayouts([...grid.layouts, item]);
            setMessage(`Кнопка добавила карточку «${item.i}».`);
          }}
          onDragStart={(event) => event.dataTransfer.setData(type, 'sales')}
          style={{ touchAction: 'none' }}
          type="button"
        >
          Добавить продажи
        </button>
        <button
          disabled={!grid.layouts.length}
          onClick={() => {
            grid.setLayouts([]);
            setMessage('');
          }}
          type="button"
        >
          Очистить
        </button>
      </div>
      <BoardGrid
        {...grid.gridProps}
        autoPlaceOnDrop={autoPlaceOnDrop}
        background={<GridBackground variant="cells" />}
        dropConfig={{
          item: ({ dataTransfer, source }) =>
            source || dataTransfer?.types.includes(type) ? item : false,
          touchSource: '[data-sales]',
        }}
        gap={8}
        onDrop={({ item }) =>
          setMessage(
            `«${item.i}» — колонка ${item.x + 1}, строка ${item.y + 1}`,
          )
        }
        renderItem={({ i }) => (
          <strong
            style={{
              background: '#e8eeff',
              borderRadius: 8,
              color: '#2544ac',
              display: 'grid',
              flex: 1,
              overflow: 'hidden',
              placeItems: 'center',
            }}
          >
            {i}
          </strong>
        )}
        rowHeight={96}
      />
      <output>{message || 'Перетащите кнопку на сетку или нажмите её.'}</output>
    </>
  );
}
