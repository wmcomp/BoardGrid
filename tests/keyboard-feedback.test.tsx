import { expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  BoardGrid,
  type BoardGridProps,
  useBoardGrid,
} from '../src/components/BoardGrid';

const tile = { h: 1, i: 'a', w: 1, x: 0, y: 0 };

for (const name of ['Переместить a', 'Изменить размер a справа']) {
  test(`Escape cancels ${name} before reaching the surrounding editor`, () => {
    const onChange = rs.fn();
    const stop = rs.fn();
    const parent = rs.fn();
    render(
      <dialog
        onKeyDown={(event) => {
          event.stopPropagation();
          parent(event.key);
        }}
        open
      >
        <BoardGrid
          layouts={[tile]}
          onChange={onChange}
          onDragStop={stop}
          onResizeStop={stop}
        />
      </dialog>,
    );
    const button = screen.getByRole('button', { name });
    for (const key of ['Enter', 'ArrowRight', 'Escape'])
      expect(fireEvent.keyDown(button, { key })).toBe(false);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(stop.mock.calls[0][0].cancelled).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(parent).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(button, { key: 'Escape' })).toBe(true);
    expect(parent).toHaveBeenCalledWith('Escape');
  });
}

test('keyboard moves announce the item and one-based cell, blocked steps and cancellation', () => {
  render(
    <BoardGrid
      cols={2}
      getItemLabel={() => 'Заказы'}
      layouts={[tile]}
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
  render(<BoardGrid layouts={[tile]} onChange={rs.fn()} styleless />);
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
      getKeyboardAnnouncement={({ path, item, cancelled }, phase) =>
        [path.join('/'), item.i, phase, cancelled ? 'cancelled' : item.x].join(
          ' ',
        )
      }
      layouts={[{ children: [tile], i: 'g', w: 2 }]}
      onChange={rs.fn()}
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

function HookGrid({ layouts, onChange, renderItem }: BoardGridProps) {
  const grid = useBoardGrid(
    onChange ? { layouts, onChange } : { defaultLayouts: layouts },
  );
  return <BoardGrid {...grid.gridProps} renderItem={renderItem} />;
}

for (const controlled of [false, true]) {
  test(`useBoardGrid only renders the moved widget during a preview (controlled: ${controlled})`, () => {
    const renderItem = rs.fn(({ i }: { i: string }) => i);
    const layouts = Array.from({ length: 50 }, (_, y) => ({
      i: String(y),
      y,
    }));
    render(
      <HookGrid
        layouts={layouts}
        onChange={controlled ? rs.fn() : undefined}
        renderItem={renderItem}
      />,
    );
    const handle = screen.getByRole('button', { name: 'Переместить 0' });
    fireEvent.keyDown(handle, { key: 'Enter' });
    renderItem.mockClear();
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(renderItem.mock.calls.map(([item]) => item.i)).toEqual(['0']);
    fireEvent.keyDown(handle, { key: 'Escape' });
  });
}
