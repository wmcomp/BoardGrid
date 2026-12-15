import { expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
} from '../src/components/BoardGrid';

const item = { h: 1, i: 'leaf', title: 'Отчёт', w: 1, x: 0, y: 0 };
const group = { children: [item], h: 2, i: 'group', w: 2, x: 0, y: 0 };

test('styleless groups retain their geometry, labels and keyboard controls', () => {
  const onChange = rs.fn();
  const { container } = render(
    <BoardGrid
      cols={4}
      gap={[8, 16]}
      layouts={[group]}
      onChange={onChange}
      styleless
    />,
  );
  const grids = container.querySelectorAll('[data-board-grid]');
  expect(grids).toHaveLength(2);
  for (const grid of grids) {
    expect(grid).toHaveAttribute('data-board-styleless');
    expect(grid).toHaveStyle({
      '--board-gap': '8px',
      '--board-row-gap': '16px',
    });
  }
  expect(screen.getByText('Отчёт')).toHaveAttribute('data-board-title');
  const handle = screen.getByRole('button', {
    name: 'Изменить размер leaf справа',
  });
  const frame = handle.closest('[data-board-card]');
  expect(frame).toHaveAttribute('data-board-styleless');
  expect(handle).toHaveAttribute('data-resize', 'e');
  expect(handle).toHaveAttribute('data-board-styleless');
  expect(handle).not.toHaveAttribute('data-board-drag');
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(handle).toHaveAttribute('aria-pressed', 'true');
  expect(frame).toHaveAttribute('data-board-active', 'keyboard');
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(frame).toHaveStyle({ '--board-card-width': '2' });
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(frame).not.toHaveAttribute('data-board-active');
  expect(onChange).toHaveBeenCalledWith([
    { ...group, children: [{ ...item, w: 2 }] },
  ]);
});

test('a card can override its board theme for its entire group', () => {
  const { container, rerender } = render(
    <BoardGrid layouts={[group]} readOnly styleless>
      <BoardCard layout={group} styleless={false} />
    </BoardGrid>,
  );
  const root = container.querySelector('[data-board-grid=""]');
  const parent = container.querySelector('[data-board-group]');
  const child = container.querySelector('[data-board-card="leaf"]');
  expect(root).toHaveAttribute('data-board-styleless');
  expect(parent).not.toHaveAttribute('data-board-styleless');
  expect(child).not.toHaveAttribute('data-board-styleless');
  rerender(
    <BoardGrid layouts={[group]} readOnly>
      <BoardCard layout={group} styleless />
    </BoardGrid>,
  );
  expect(root).not.toHaveAttribute('data-board-styleless');
  expect(parent).toHaveAttribute('data-board-styleless');
  expect(child).toHaveAttribute('data-board-styleless');
  expect(container.querySelector('[styleless]')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

test('widget content inherits styleless while an independent nested board starts fresh', () => {
  const { container } = render(
    <BoardGrid
      layouts={[item]}
      renderItem={(layout) => (
        <BoardCard className="widget" layout={layout}>
          <BoardGrid group="other" layouts={[group]} />
        </BoardCard>
      )}
      styleless
    />,
  );
  expect(container.querySelector('.widget')).toHaveAttribute(
    'data-board-styleless',
  );
  const nested = container.querySelector('[data-board-grid="other"]');
  expect(nested).not.toHaveAttribute('data-board-styleless');
  expect(nested?.querySelector('[data-board-styleless]')).toBeNull();
});

test('a standalone styleless BoardCard passes the mode to its editable grid', () => {
  const onChangeLayout = rs.fn();
  render(
    <BoardCard layout={group} onChangeLayout={onChangeLayout} styleless />,
  );
  const handle = screen.getByRole('button', { name: 'Переместить leaf' });
  expect(handle).toHaveAttribute('data-board-drag');
  expect(handle).toHaveAttribute('data-board-styleless');
  expect(handle.closest('[data-board-group]')).toHaveAttribute(
    'data-board-styleless',
  );
  fireEvent.keyDown(handle, { key: ' ' });
  fireEvent.keyDown(handle, { key: 'ArrowDown' });
  fireEvent.keyDown(handle, { key: ' ' });
  expect(onChangeLayout).toHaveBeenCalledWith({
    ...group,
    children: [{ ...item, y: 1 }],
  });
});

test('standalone gridOptions apply to child positions and preserve verticalCompact', () => {
  const layout = { ...group, children: [{ ...item, x: 1, y: 1 }] };
  const { container, rerender } = render(
    <BoardCard
      gridOptions={{ compactType: 'horizontal' }}
      layout={layout}
      verticalCompact
    />,
  );
  const child = container.querySelector('[data-board-card="leaf"]');
  expect(child).toHaveStyle({
    '--board-card-position-x': '0',
    '--board-card-position-y': '1',
  });
  rerender(
    <BoardCard
      gridOptions={{ preventCollision: true }}
      layout={layout}
      verticalCompact
    />,
  );
  expect(child).toHaveStyle({
    '--board-card-position-x': '1',
    '--board-card-position-y': '0',
  });
});

test('custom styleless handles preserve user props and use separate pointer steps', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid
      cols={2}
      customHandle
      gap={[10, 50]}
      layouts={[item]}
      onChange={onChange}
      renderItem={() => (
        <BoardDragHandle className="move">Сдвинуть</BoardDragHandle>
      )}
      rows={2}
      styleless
    />,
  );
  const handle = screen.getByRole('button', { name: 'Переместить leaf' });
  expect(handle).toHaveAttribute('data-board-drag');
  expect(handle).toHaveAttribute('data-board-styleless');
  expect(handle).toHaveClass('move');
  expect(handle).toHaveTextContent('Сдвинуть');
  const grid = handle.closest('[data-board-grid]');
  if (!grid) throw new Error('Missing grid');
  // The 190px square board has a 100px column step and a 120px row step.
  grid.getBoundingClientRect = () => new DOMRect(0, 0, 190, 190);
  const frame = handle.closest('[data-board-card]');
  const point = { button: 0, isPrimary: true, pointerId: 1 };
  fireEvent.pointerDown(handle, { ...point, clientX: 20, clientY: 20 });
  fireEvent.pointerMove(window, { ...point, clientX: 75, clientY: 75 });
  expect(frame).toHaveAttribute('data-board-active', 'pointer');
  expect(frame).toHaveStyle({
    '--board-card-position-x': '1',
    '--board-card-position-y': '0',
  });
  fireEvent.pointerUp(window, { ...point, clientX: 75, clientY: 75 });
  expect(onChange).toHaveBeenCalledWith([{ ...item, x: 1 }]);
});
