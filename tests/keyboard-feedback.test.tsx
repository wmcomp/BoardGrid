import { expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { BoardGrid } from '../src/components/BoardGrid';

const tile = { h: 1, i: 'a', x: 0, y: 0, w: 1 };

test('keyboard moves announce the item and one-based cell, blocked steps and cancellation', () => {
  render(
    <BoardGrid
      cols={2}
      layouts={[tile]}
      getItemLabel={() => 'Заказы'}
      onChange={rs.fn()}
    />,
  );
  const status = screen.getByRole('status');
  expect(status).toHaveAttribute('aria-live', 'polite');
  const button = screen.getByRole('button', { name: 'Переместить Заказы' });
  const key = (key: string) => fireEvent.keyDown(button, { key });
  key('Enter');
  expect(status).toHaveTextContent('Заказы, столбец 1, строка 1');
  key('ArrowRight');
  expect(status).toHaveTextContent('Заказы, столбец 2, строка 1');
  key('ArrowRight');
  expect(status).toHaveTextContent(
    'Без изменений. Заказы, столбец 2, строка 1',
  );
  const before = status.firstChild;
  key('ArrowRight');
  expect(status.firstChild).not.toBe(before);
  key('Escape');
  expect(status).toHaveTextContent('Отменено. Заказы, столбец 1, строка 1');
});

test('resize announces dimensions through confirmation, including in styleless mode', () => {
  render(<BoardGrid styleless layouts={[tile]} onChange={rs.fn()} />);
  const button = screen.getByRole('button', {
    name: 'Изменить размер a справа',
  });
  for (const key of ['Enter', 'ArrowRight', 'Enter'])
    fireEvent.keyDown(button, { key });
  expect(screen.getByRole('status')).toHaveTextContent(
    'Подтверждено. a, ширина 2, высота 1',
  );
});

test('nested groups inherit localized keyboard announcements', () => {
  render(
    <BoardGrid
      layouts={[{ i: 'g', w: 2, children: [tile] }]}
      onChange={rs.fn()}
      getKeyboardAnnouncement={({ path, item, cancelled }, phase) =>
        [path.join('/'), item.i, phase, cancelled ? 'cancelled' : item.x].join(
          ' ',
        )
      }
    />,
  );
  const button = screen.getByRole('button', { name: 'Переместить a' });
  for (const key of ['Enter', 'ArrowRight', 'ArrowRight'])
    fireEvent.keyDown(button, { key });
  expect(screen.getByText('g a unchanged 1')).toBeInTheDocument();
  fireEvent.keyDown(button, { key: 'Escape' });
  expect(screen.getByText('g a stop cancelled')).toBeInTheDocument();
});

test('a preview reuses unaffected widgets and resize buttons between steps', () => {
  const renderItem = rs.fn(({ i }: { i: string }) => <span>{i}</span>);
  const renderResizeHandle = rs.fn(() => null);
  render(
    <BoardGrid
      layouts={[tile, { ...tile, i: 'b', x: 5 }]}
      onChange={rs.fn()}
      renderItem={renderItem}
      renderResizeHandle={renderResizeHandle}
    />,
  );
  const button = screen.getByRole('button', { name: 'Переместить a' });
  fireEvent.keyDown(button, { key: 'Enter' });
  renderItem.mockClear();
  renderResizeHandle.mockClear();
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  expect(renderItem.mock.calls.map(([item]) => item.i)).toEqual(['a']);
  expect(renderResizeHandle).toHaveBeenCalledTimes(8);
});
