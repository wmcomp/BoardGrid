import { BoardGrid, createLayout, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Finance() {
  const grid = useBoardGrid({
    autoGrowGroups: true,
    cols: 8,
    defaultLayouts: [
      {
        children: createLayout([{ h: 2, i: 'income', title: 'Доход', w: 3 }], {
          cols: 5,
          rows: 3,
        }),
        h: 3,
        i: 'finance',
        title: 'Финансы',
        w: 5,
      },
      { h: 2, i: 'tax', title: 'Налоги', w: 2 },
    ],
  });
  const atRoot = grid.layouts.some(({ i }) => i === 'tax');

  return (
    <>
      <button
        onClick={() =>
          grid.transfer(
            'tax',
            atRoot
              ? { autoPlace: true, to: ['finance'] }
              : { from: ['finance'] },
          )
        }
        style={{ marginBottom: 16 }}
        type="button"
      >
        {atRoot ? 'В группу «Финансы»' : 'Вернуть на доску'}
      </button>
      <BoardGrid
        {...grid.gridProps}
        autoPlaceOnDrop
        collapsibleGroups
        gap={12}
        getItemLabel={({ title }) => String(title)}
        positionStrategy={({ i, children }) =>
          children
            ? {}
            : {
                background: i === 'tax' ? '#fff1d9' : '#dcf7ee',
                borderRadius: 10,
                color: '#17233d',
              }
        }
        rowHeight={100}
      />
    </>
  );
}
