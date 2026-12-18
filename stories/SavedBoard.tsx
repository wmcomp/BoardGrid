import { BoardGrid, createLayout, type LayoutItem } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function SavedBoard() {
  const initial = [
    { h: 2, i: 'orders', w: 6 },
    { h: 2, i: 'returns', w: 6 },
  ];
  const [items, setItems] = useState(() => createLayout(initial));
  const [saved, save] =
    useState<Pick<LayoutItem, 'i' | 'x' | 'y' | 'w' | 'h'>[]>();
  const label = (i: string) => (i === 'orders' ? 'Заказы' : 'Возвраты');

  return (
    <>
      <BoardGrid
        gap={12}
        getItemLabel={({ i }) => label(i)}
        layouts={items}
        onChange={(next) => {
          setItems(next);
          save(next.map(({ i, x, y, w, h }) => ({ h, i, w, x, y })));
        }}
        renderItem={({ i }) => (
          <strong
            style={{
              background: i === 'orders' ? '#e8eeff' : '#fff1d9',
              borderRadius: 8,
              color: '#17233d',
              display: 'grid',
              flex: 1,
              overflow: 'hidden',
              placeItems: 'center',
            }}
          >
            {label(i)}
          </strong>
        )}
        rowHeight={72}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        <button onClick={() => setItems(createLayout(initial))} type="button">
          Сбросить доску
        </button>
        <button
          disabled={!saved}
          onClick={() => saved && setItems(createLayout(saved))}
          type="button"
        >
          Восстановить
        </button>
        <button disabled={!saved} onClick={() => save(undefined)} type="button">
          Удалить сохранение
        </button>
      </div>
      <pre style={{ overflow: 'auto' }}>
        {saved
          ? JSON.stringify(saved, null, 2)
          : 'Измените раскладку, чтобы сохранить её.'}
      </pre>
    </>
  );
}
