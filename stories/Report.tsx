import { BoardCard, BoardGrid, type LayoutItem } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Report() {
  const [title, setTitle] = useState('Мои заказы');
  const item: LayoutItem = {
    h: 1,
    i: 'orders',
    payload: { children: <strong style={{ fontSize: 28 }}>1 482</strong> },
    title: 'Заказы',
    w: 4,
    x: 0,
    y: 0,
  };

  return (
    <div style={{ maxWidth: 420 }}>
      <label>
        Заголовок карточки
        <input
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Заказы"
          style={{ display: 'block', marginBlock: 12 }}
          value={title}
        />
      </label>
      <BoardGrid
        cols={4}
        layouts={[item]}
        readOnly
        renderItem={(current) => <BoardCard layout={current} />}
        rowHeight={112}
      >
        <BoardCard
          layout={{ ...item, title: title || item.title }}
          style={{ background: '#e8eeff', borderRadius: 12, padding: 12 }}
        />
      </BoardGrid>
    </div>
  );
}
