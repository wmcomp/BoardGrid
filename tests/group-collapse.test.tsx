import { afterEach, expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  BoardCard,
  BoardGrid,
  getDisplayRow,
  type LayoutItem,
} from '../src/components/BoardGrid';

const child: LayoutItem = { h: 1, i: 'child', w: 1, x: 0, y: 2 };
const group: LayoutItem = {
  children: [child],
  h: 4,
  i: 'a',
  minH: 3,
  title: 'Продажи',
  w: 1,
  x: 0,
  y: 0,
};
const below = { h: 1, i: 'below', w: 1, x: 1, y: 4 };

afterEach(() => {
  rs.restoreAllMocks();
});

function card(id: string) {
  const element = document.querySelector<HTMLElement>(
    `[data-board-card="${id}"]`,
  );
  if (!element) throw new Error(`Missing card: ${id}`);
  return element;
}

test('collapse is opt-in, works on pinned groups and keeps layout callbacks in original coordinates', () => {
  const items = [{ ...group, static: true }, below];
  const onChange = rs.fn();
  const onCollapsedGroupsChange = rs.fn();
  const board = (enabled: boolean) => (
    <BoardGrid
      collapsibleGroups={enabled}
      cols={2}
      layouts={items}
      onChange={onChange}
      onCollapsedGroupsChange={onCollapsedGroupsChange}
      positionStrategy={({ y }) => ({ top: y * 100 })}
      renderItem={({ i, y }) => `${i} (${y})`}
    />
  );
  const { rerender } = render(board(false));
  expect(screen.queryByRole('button', { name: /Свернуть/ })).toBeNull();
  rerender(board(true));
  const toggle = screen.getByRole('button', {
    name: 'Свернуть группу «Продажи»',
  });
  expect(screen.getByText('child (2)')).toBeInTheDocument();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(card('a')).toHaveAttribute('data-board-collapsed');
  expect(card('a')).toHaveStyle({ '--board-card-height': '1' });
  expect(screen.queryByText('child (2)')).toBeNull();
  expect(card('below')).toHaveStyle({
    '--board-card-position-y': '1',
    top: '100px',
  });
  expect(screen.getByText('below (4)')).toBeInTheDocument();
  expect(onCollapsedGroupsChange).toHaveBeenCalledWith(['a']);
  fireEvent.click(toggle);
  expect(card('a')).toHaveStyle({ '--board-card-height': '4' });
  expect(card('child')).toHaveStyle({ '--board-card-position-y': '2' });
  expect(card('below')).toHaveStyle({
    '--board-card-position-y': '4',
    top: '400px',
  });
  expect(onCollapsedGroupsChange).toHaveBeenLastCalledWith([]);
  expect(onChange).not.toHaveBeenCalled();
});

test('a sparse layout preserves empty gaps, ordinary cards and every group header', () => {
  const end = 1_000_000_000;
  const items = [
    { ...group, i: 'b', x: 1, y: 3 },
    { ...below, h: 2, y: 1 },
    { ...group, h: end },
    { ...below, i: 'last', y: end + 2 },
  ];
  const row = (ids: string[], y: number) => getDisplayRow(items, ids, y);
  expect(row(['b'], end)).toBe(end);
  expect(row(['a'], end)).toBe(7);
  expect(row(['a', 'b'], 3)).toBe(3);
  expect(row(['a', 'b'], end + 2)).toBe(6);
  expect(row(['below'], end)).toBe(end);
});

test('a shorter header saves space only once across a shared row', () => {
  const other = { ...group, i: 'b', x: 1 };
  const items = [group, other, below];
  const sizing = {
    collapsedGroupHeight: 67,
    gap: [8, 12] as const,
    rowHeight: 144,
  };
  const top = (ids: string[]) =>
    getDisplayRow(items, ids, below.y, sizing) *
    (sizing.rowHeight + sizing.gap[1]);
  expect(top(['a'])).toBe(4 * 156);
  expect(top(['a', 'b'])).toBeCloseTo(79);
});

test('controlled explicit cards hide their contents and resize handles only after the prop changes', () => {
  const onCollapsedGroupsChange = rs.fn();
  const board = (ids: string[]) => (
    <BoardGrid
      collapsedGroups={ids}
      cols={2}
      layouts={[group, below]}
      onChange={rs.fn()}
      onCollapsedGroupsChange={onCollapsedGroupsChange}
      rows={8}
    >
      <BoardCard layout={group}>Custom content</BoardCard>
      <BoardCard layout={below} />
    </BoardGrid>
  );
  const { rerender } = render(board([]));
  const toggle = screen.getByRole('button', { name: /Свернуть/ });
  fireEvent.click(toggle);
  expect(onCollapsedGroupsChange).toHaveBeenCalledWith(['a']);
  expect(screen.getByText('Custom content')).toBeInTheDocument();
  expect(card('a').querySelector('[data-resize]')).toBeInTheDocument();
  rerender(board(['a']));
  expect(screen.queryByText('Custom content')).toBeNull();
  expect(card('a').querySelector('[data-resize]')).toBeNull();
  expect(card('a').parentElement).toHaveStyle({ '--board-rows': '5' });
  expect(card('below')).toHaveStyle({ '--board-card-position-y': '1' });
});

test('identical nested group IDs retain independent state across parent collapse', () => {
  const parent = {
    ...group,
    children: [group],
    i: 'parent',
    title: 'Родитель',
  };
  render(
    <BoardGrid
      collapsibleGroups
      layouts={[parent, { ...parent, i: 'other', x: 1 }]}
    />,
  );
  const toggle = () =>
    within(card('parent')).getByRole('button', { name: /Продажи/ });
  fireEvent.click(toggle());
  const outer = within(card('parent')).getByRole('button', {
    name: /Родитель/,
  });
  fireEvent.click(outer);
  fireEvent.click(outer);
  expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  expect(
    within(card('other')).getByRole('button', { name: /Продажи/ }),
  ).toHaveAttribute('aria-expanded', 'true');
});

test('movement and catalog drops below a collapsed group use layout coordinates', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid
      collapsedGroups={['a']}
      cols={2}
      dropConfig={{ item: { i: 'new' } }}
      layouts={[group, below]}
      onChange={onChange}
      rows={6}
    />,
  );
  const grid = card('a').parentElement;
  if (!grid) throw new Error('Missing grid');
  rs.spyOn(grid, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 200, 300),
  );
  const handle = screen.getByRole('button', { name: 'Переместить below' });
  const point = {
    button: 0,
    clientX: 150,
    clientY: 150,
    isPrimary: true,
    pointerId: 1,
  };
  fireEvent.pointerDown(handle, point);
  fireEvent.pointerMove(window, { ...point, clientY: 210 });
  fireEvent.pointerUp(window, { ...point, clientY: 210 });
  expect(onChange).toHaveBeenCalledWith([group, { ...below, y: 5 }]);
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowUp' });
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).toHaveBeenLastCalledWith([group, { ...below, y: 0 }]);

  const drop = (type: string) =>
    fireEvent(
      grid,
      new MouseEvent(type, {
        bubbles: true,
        clientX: 50,
        clientY: 150,
      }),
    );
  drop('dragover');
  expect(grid.querySelector('[data-board-placeholder]')).toHaveStyle({
    '--board-card-position-y': '1',
  });
  drop('drop');
  expect(onChange).toHaveBeenLastCalledWith([
    group,
    below,
    { ...below, i: 'new', x: 0 },
  ]);
});
