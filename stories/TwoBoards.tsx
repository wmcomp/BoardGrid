import { BoardGrid, createLayout, GridBackground } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function TwoBoards({ linked = true }) {
  const [boards, setBoards] = useState(() => ({
    inbox: createLayout([{ i: 'Заказы', w: 2 }], { cols: 4 }),
    reports: createLayout([], { cols: 4 }),
  }));

  return (
    <>
      <button
        disabled={!linked}
        onClick={() =>
          setBoards(({ inbox, reports }) => ({
            inbox: reports,
            reports: inbox,
          }))
        }
        type="button"
      >
        {boards.inbox.length ? 'Перенести в отчёты' : 'Вернуть во входящие'}
      </button>
      {(['inbox', 'reports'] as const).map((group) => (
        <section key={group}>
          <h3>{group === 'inbox' ? 'Входящие' : 'Отчёты'}</h3>
          <BoardGrid
            background={<GridBackground variant="cells" />}
            cols={4}
            gap={8}
            group={group}
            layouts={boards[group]}
            onChange={(items) =>
              setBoards((prev) => ({ ...prev, [group]: items }))
            }
            renderItem={({ i }) => (
              <strong
                style={{
                  background: '#dcf7ee',
                  borderRadius: 8,
                  color: '#135c4c',
                  display: 'grid',
                  flex: 1,
                  overflow: 'hidden',
                  placeItems: 'center',
                }}
              >
                {i}
              </strong>
            )}
            rowHeight={84}
            rows={2}
            transferGroup={linked ? 'shop' : undefined}
          />
        </section>
      ))}
    </>
  );
}
