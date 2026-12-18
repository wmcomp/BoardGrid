import { BoardGrid, createLayout, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Groups({ collapsibleGroups = true }) {
  const grid = useBoardGrid({
    cols: 6,
    defaultLayouts: [
      {
        children: createLayout([{ i: 'Покупки', w: 2 }], { cols: 4, rows: 2 }),
        h: 2,
        i: 'Продажи',
        title: 'Продажи',
        w: 4,
      },
      { i: 'Возвраты', w: 2 },
    ],
  });

  return (
    <BoardGrid
      {...grid.gridProps}
      autoPlaceOnDrop
      collapsibleGroups={collapsibleGroups}
      gap={12}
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
      rowHeight={112}
    />
  );
}
