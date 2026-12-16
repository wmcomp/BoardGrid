import { expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  BoardGrid,
  type LayoutItem,
  wrapCompactor,
} from '../src/components/BoardGrid';

const card = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
const pin = { ...card, i: 'pin', static: true, x: 1 };
const bar = { ...card, i: 'bar', w: 2, y: 1 };
const group = { ...card, children: [card, pin, bar], h: 2, i: 'group', w: 2 };
const below = { ...card, i: 'below', w: 2, y: 2 };
const side = { ...card, i: 'side', x: 2, y: 2 };
const layouts = [group, below, side];
const grown = [
  { ...group, children: [{ ...card, y: 1 }, pin, { ...bar, y: 2 }], h: 3 },
  { ...below, y: 3 },
  side,
];

function frame(i: string) {
  const node = document.querySelector<HTMLElement>(`[data-board-card="${i}"]`);
  if (!node) throw new Error(i);
  return node;
}

function handle(i = 'a') {
  return screen.getByRole('button', { name: `Переместить ${i}` });
}

function press(button: HTMLElement, ...keys: string[]) {
  for (const key of keys) fireEvent.keyDown(button, { key });
}

function check(expanded: boolean) {
  const height = expanded ? 3 : 2;
  expect(frame('group')).toHaveStyle({ '--board-card-height': String(height) });
  expect(frame('below')).toHaveStyle({
    '--board-card-position-y': String(height),
  });
  expect(frame('side')).toHaveStyle({ '--board-card-position-y': '2' });
  expect(frame('bar')).toHaveStyle({
    '--board-card-position-y': String(height - 1),
  });
  expect(frame('a')).toHaveStyle({
    '--board-card-position-y': String(height - 2),
  });
}

test('moving a child grows its parent and displaces neighbors in one optional keyboard edit', () => {
  const onChange = rs.fn();
  const onDrag = rs.fn();
  const onDragStop = rs.fn();
  const props = { cols: 3, layouts, onChange, onDrag, onDragStop };
  const { rerender } = render(<BoardGrid {...props} />);
  const button = handle();
  press(button, 'Enter', 'ArrowDown', 'Enter');
  check(false);
  expect(onChange).not.toHaveBeenCalled();

  rerender(<BoardGrid {...props} autoGrowGroups />);
  press(button, 'Enter', 'ArrowDown');
  check(true);
  expect(onChange).not.toHaveBeenCalled();
  expect(onDrag).toHaveBeenLastCalledWith(
    expect.objectContaining({ layouts: grown, path: ['group'] }),
  );
  press(button, 'ArrowUp');
  check(false);
  press(button, 'ArrowDown', 'Escape');
  check(false);
  expect(onDragStop).toHaveBeenLastCalledWith(
    expect.objectContaining({ cancelled: true, layouts }),
  );
  expect(onChange).not.toHaveBeenCalled();
  press(button, 'Enter', 'ArrowDown', 'Enter');
  expect(onDragStop).toHaveBeenLastCalledWith(
    expect.objectContaining({ cancelled: false, layouts: grown }),
  );
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith(grown);
  check(false);
  rerender(<BoardGrid {...props} autoGrowGroups layouts={grown} />);
  check(true);
});

test('the pointer remeasures a grown group and restores its original size on reversal', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid autoGrowGroups cols={3} layouts={layouts} onChange={onChange} />,
  );
  const button = handle();
  const grid = button.closest<HTMLElement>('[data-board-grid]');
  if (!grid) throw new Error('Missing group');
  grid.getBoundingClientRect = () =>
    new DOMRect(
      0,
      0,
      200,
      grid.style.getPropertyValue('--board-rows') === '3' ? 312 : 200,
    );
  const point = (clientY: number) => ({
    button: 0,
    clientX: 20,
    clientY,
    isPrimary: true,
    pointerId: 1,
  });
  fireEvent.pointerDown(button, point(25));
  fireEvent.pointerMove(window, point(125));
  check(true);
  fireEvent.pointerMove(window, point(25));
  check(false);
  fireEvent.pointerMove(window, point(125));
  check(true);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.pointerUp(window, point(125));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith(grown);
});

test('removing permission or changing parent constraints cancels the whole preview', () => {
  const onChange = rs.fn();
  let allowed = true;
  const props = {
    cols: 3,
    constrainSize: (size: { w: number; h: number }) => (allowed ? size : null),
    layouts,
    onChange,
  };
  const { rerender } = render(<BoardGrid {...props} autoGrowGroups />);
  const button = handle();
  press(button, 'Enter', 'ArrowDown');
  check(true);
  allowed = false;
  press(button, 'Enter');
  check(false);
  allowed = true;
  press(button, 'Enter', 'ArrowDown');
  check(true);
  rerender(<BoardGrid {...props} />);
  check(false);
  expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(onChange).not.toHaveBeenCalled();
});

test('nested moves grow each enclosing grid but keep the original bounds for blocked moves', () => {
  const onChange = rs.fn();
  const outer = { ...group, children: [group], i: 'outer' };
  const props = {
    autoGrowGroups: true,
    cols: 3,
    layouts: [outer, below, side],
    onChange,
  };
  const { rerender } = render(<BoardGrid {...props} rows={3} />);
  const button = handle();
  press(button, 'Enter', 'ArrowDown', 'Enter');
  check(false);
  expect(onChange).not.toHaveBeenCalled();
  rerender(<BoardGrid {...props} rows={4} />);
  press(button, 'Enter', 'ArrowDown');
  check(true);
  expect(frame('outer')).toHaveStyle({ '--board-card-height': '3' });
  press(button, 'Enter');
  expect(onChange).toHaveBeenCalledWith([
    { ...outer, children: [grown[0]], h: 3 },
    grown[1],
    side,
  ]);
});

test('growth on move leaves bounded children, resize gestures and successful swaps alone', () => {
  const onChange = rs.fn();
  const board = (children: LayoutItem[]) => (
    <BoardGrid
      autoGrowGroups
      cols={3}
      layouts={[{ ...group, children }, below]}
      onChange={onChange}
    />
  );
  const { rerender } = render(board([{ ...bar, isBounded: true }]));
  press(handle('bar'), 'Enter', 'ArrowDown', 'Enter');
  rerender(board([bar]));
  press(
    screen.getByRole('button', { name: 'Изменить размер bar снизу' }),
    'Enter',
    'ArrowDown',
    'Enter',
  );
  expect(onChange).not.toHaveBeenCalled();
  rerender(board([card, bar]));
  press(handle(), 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).toHaveBeenCalledWith([
    {
      ...group,
      children: [
        { ...card, y: 1 },
        { ...bar, y: 0 },
      ],
    },
    below,
  ]);
});

test('a child resize can grow a full group and commit the displacement as one edit', () => {
  const onChange = rs.fn();
  const onResizeStop = rs.fn();
  render(
    <BoardGrid
      autoGrowGroupsOnResize
      cols={3}
      layouts={layouts}
      onChange={onChange}
      onResizeStop={onResizeStop}
    />,
  );
  const button = screen.getByRole('button', {
    name: 'Изменить размер a снизу',
  });
  press(button, 'Enter', 'ArrowDown');
  expect(frame('a')).toHaveStyle({ '--board-card-height': '2' });
  expect(frame('group')).toHaveStyle({ '--board-card-height': '3' });
  expect(frame('below')).toHaveStyle({ '--board-card-position-y': '3' });
  expect(onChange).not.toHaveBeenCalled();
  press(button, 'ArrowUp');
  check(false);
  press(button, 'ArrowDown', 'Escape');
  check(false);
  expect(onChange).not.toHaveBeenCalled();
  press(button, 'Enter', 'ArrowDown', 'Enter');
  const result = [
    { ...group, children: [{ ...card, h: 2 }, pin, { ...bar, y: 2 }], h: 3 },
    { ...below, y: 3 },
    side,
  ];
  expect(onChange).toHaveBeenCalledExactlyOnceWith(result);
  expect(onResizeStop).toHaveBeenLastCalledWith(
    expect.objectContaining({
      cancelled: false,
      layouts: result,
      path: ['group'],
    }),
  );
});

test('resizing past the bottom respects child constraints and the board height', () => {
  const onChange = rs.fn();
  const props = { autoGrowGroupsOnResize: true, cols: 3, layouts, onChange };
  const { rerender } = render(<BoardGrid {...props} rows={3} />);
  const button = screen.getByRole('button', {
    name: 'Изменить размер bar снизу',
  });
  press(button, 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).not.toHaveBeenCalled();
  rerender(
    <BoardGrid
      {...props}
      constrainSize={(size, { item }) => (item.i === 'bar' ? null : size)}
    />,
  );
  press(button, 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).not.toHaveBeenCalled();
  rerender(<BoardGrid {...props} rows={4} />);
  press(button, 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).toHaveBeenCalledExactlyOnceWith([
    { ...group, children: [card, pin, { ...bar, h: 2 }], h: 3 },
    { ...below, y: 3 },
    side,
  ]);
});

test('a child resize grows the group when only wrapping needs another row', () => {
  const onChange = rs.fn();
  const children = [
    { ...card, w: 2 },
    { ...card, i: 'right', w: 2, x: 2 },
    { ...card, i: 'next', y: 1 },
  ];
  render(
    <BoardGrid
      autoGrowGroupsOnResize
      cols={4}
      compactor={wrapCompactor}
      layouts={[{ ...group, children, w: 4 }]}
      onChange={onChange}
    />,
  );
  press(
    screen.getByRole('button', { name: 'Изменить размер right снизу' }),
    'Enter',
    'ArrowDown',
    'Enter',
  );
  expect(onChange).toHaveBeenCalledExactlyOnceWith([
    {
      ...group,
      children: [
        children[0],
        { ...children[1], h: 2 },
        { ...children[2], y: 2 },
      ],
      h: 3,
      w: 4,
    },
  ]);
});

test('keyboard movement accumulates a child snap step beyond the group edge', () => {
  const onChange = rs.fn();
  const child = { ...card, snapStep: { y: 3 } };
  const owner = { ...group, children: [child], h: 1 };
  render(<BoardGrid autoGrowGroups layouts={[owner]} onChange={onChange} />);
  const button = handle();
  press(button, 'Enter', 'ArrowDown');
  expect(frame('group')).toHaveStyle({ '--board-card-height': '1' });
  press(button, 'ArrowDown');
  expect(frame('group')).toHaveStyle({ '--board-card-height': '4' });
  press(button, 'ArrowUp');
  expect(frame('group')).toHaveStyle({ '--board-card-height': '1' });
  press(button, 'ArrowDown', 'Enter');
  expect(onChange).toHaveBeenCalledWith([
    { ...owner, children: [{ ...child, y: 3 }], h: 4 },
  ]);
});

test('a custom packer replaces vertical compaction during the growth probe', () => {
  const onChange = rs.fn();
  const owner = { ...group, children: [card], h: 1 };
  render(
    <BoardGrid
      autoGrowGroups
      compactor={(boxes) => boxes}
      layouts={[owner]}
      onChange={onChange}
      verticalCompact
    />,
  );
  press(handle(), 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).toHaveBeenCalledWith([
    { ...owner, children: [{ ...card, y: 1 }], h: 2 },
  ]);
});

test('child constraints see the grown rows and a group rule can still veto confirmation', () => {
  const onChange = rs.fn();
  let allowed = true;
  render(
    <BoardGrid
      autoGrowGroups
      layouts={[
        {
          ...group,
          children: [
            {
              ...card,
              constraints: [
                {
                  constrainPosition: ({ y }, { rows }) => {
                    expect(rows).toBe(2);
                    return { x: 1, y };
                  },
                },
              ],
            },
          ],
          constraints: [{ constrainSize: (size) => (allowed ? size : null) }],
          h: 1,
        },
      ]}
      onChange={onChange}
    />,
  );
  const button = handle();
  press(button, 'Enter', 'ArrowDown');
  expect(frame('a')).toHaveStyle({ '--board-card-position-x': '1' });
  expect(frame('group')).toHaveStyle({ '--board-card-height': '2' });
  allowed = false;
  press(button, 'Enter');
  expect(onChange).not.toHaveBeenCalled();
  expect(frame('group')).toHaveStyle({ '--board-card-height': '1' });
});

test('growth uses the corrected position and replans the height of every ancestor', () => {
  const onChange = rs.fn();
  const owner = { ...group, children: [card], h: 1 };
  const outer = { ...owner, children: [owner], i: 'outer' };
  render(
    <BoardGrid
      autoGrowGroups
      constrainPosition={({ y }) => (y > 0 ? { x: 1, y: 1 } : null)}
      layouts={[outer, { ...below, y: 1 }]}
      onChange={onChange}
    />,
  );
  const button = handle();
  press(button, 'Enter', 'ArrowDown');
  expect(frame('a')).toHaveStyle({ '--board-card-position-x': '1' });
  press(button, 'ArrowDown', 'Enter');
  const next = { ...group, children: [{ ...card, x: 1, y: 1 }] };
  expect(onChange).toHaveBeenCalledWith([
    { ...outer, children: [next], h: 2 },
    below,
  ]);
});

test('a corrected position cannot push a bounded neighbor into a new row', () => {
  const onChange = rs.fn();
  const bounded = { ...card, i: 'bounded', isBounded: true, x: 1 };
  render(
    <BoardGrid
      autoGrowGroups
      constrainPosition={() => ({ x: 1, y: 0 })}
      layouts={[{ ...group, children: [card, bounded], h: 1 }]}
      onChange={onChange}
    />,
  );
  press(handle(), 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).not.toHaveBeenCalled();
});

test('a veto or compaction back into the group cancels growth before preview', () => {
  const onChange = rs.fn();
  const onDragStop = rs.fn();
  const layouts = [
    { ...group, children: [card], h: 1 },
    { ...below, y: 1 },
  ];
  const props = { autoGrowGroups: true, layouts, onChange, onDragStop };
  const { rerender } = render(
    <BoardGrid {...props} constrainPosition={() => null} />,
  );
  press(handle(), 'Enter', 'ArrowDown', 'Enter');
  expect(onChange).not.toHaveBeenCalled();
  rerender(
    <BoardGrid
      {...props}
      compactor={(boxes) =>
        boxes.map((box) => (box.i === card.i ? { ...box, y: 0 } : box))
      }
    />,
  );
  const button = handle();
  press(button, 'Enter', 'ArrowDown');
  expect(frame('group')).toHaveStyle({ '--board-card-height': '1' });
  expect(frame('below')).toHaveStyle({ '--board-card-position-y': '1' });
  press(button, 'Enter');
  expect(onDragStop).toHaveBeenLastCalledWith(
    expect.objectContaining({ layouts }),
  );
  expect(onChange).not.toHaveBeenCalled();
});
