import { expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BoardGrid, GridBackground, type GridSpacing } from '../src/components';

test('unmeasured automatic pixel cards use their minimum footprint during SSR', () => {
  const layouts = ['a', 'b'].map((i) => ({ i, aspectRatio: { pixels: 1 } }));
  const board = (
    <BoardGrid
      cols={4}
      itemsPerRow={1}
      layouts={layouts}
      rowHeight={100}
      rows={1}
    />
  );
  const html = renderToStaticMarkup(board);
  expect(html).toContain('data-board-card="b"');
  const { container } = render(board);
  expect(container.querySelector('[data-board-card="b"]')).toHaveStyle({
    '--board-card-width': '1',
    '--board-card-position-x': '1',
  });
});

test('one decorative layer is enough for a large virtual board, including SSR', () => {
  const board = (
    <BoardGrid
      background={
        <GridBackground
          className="guides"
          color="red"
          size={3}
          variant="dots"
        />
      }
      containerPadding={[16, 9]}
      layouts={[
        { i: 'first', title: 'Visible' },
        { i: 'last', y: 9999 },
      ]}
      rowHeight={64}
      styleless
      virtualize
    />
  );
  const html = renderToStaticMarkup(board);
  expect(html).toContain('data-board-background="dots"');
  const { container } = render(board);
  const layer = container.querySelector('.guides');
  expect(layer).toHaveAttribute('aria-hidden', 'true');
  expect(layer).toHaveStyle({
    pointerEvents: 'none',
    '--background-size': '3px',
  });
  expect(layer?.childElementCount).toBe(1);
  expect(layer?.parentElement?.parentElement).toHaveStyle({
    padding: '9px 16px',
  });
  expect(screen.getByText('Visible')).toBeInTheDocument();
});

test('validates insets and guide sizes before rendering', () => {
  for (const padding of [-1, NaN, [2], [1, Infinity], [0, 0, 0]]) {
    expect(() =>
      renderToStaticMarkup(
        <BoardGrid containerPadding={padding as GridSpacing} />,
      ),
    ).toThrow(RangeError);
  }
  expect(() => renderToStaticMarkup(<GridBackground size={0} />)).toThrow(
    RangeError,
  );
});

test('adjacent short headers use one background pattern even on a long board', () => {
  const groups = Array.from({ length: 100 }, (_, index) => ({
    i: String(index),
    y: index * 2,
    h: 2,
    children: [],
  }));
  const { container } = render(
    <BoardGrid
      background={<GridBackground />}
      collapsedGroupHeight={24}
      collapsedGroups={groups.map(({ i }) => i)}
      layouts={[...groups, { i: 'last', y: 200 }]}
      rowHeight={80}
      virtualize
    />,
  );
  expect(
    container.querySelectorAll('[data-board-background] span'),
  ).toHaveLength(2);
});

test('equivalent pixel ratios keep the preview and a changed item rule can still veto confirmation', () => {
  let allowed = true;
  const constraints = [
    {
      constrainSize: (size: { w: number; h: number }) =>
        allowed ? size : null,
    },
  ];
  const stop = rs.fn();
  const change = rs.fn();
  const board = () => (
    <BoardGrid
      cellSize={{ width: 100, height: 50 }}
      layouts={[{ aspectRatio: { pixels: 1 }, constraints, i: 'clip', w: 1 }]}
      onChange={change}
      onResizeStop={stop}
    />
  );
  const { rerender } = render(board());
  const button = screen.getByRole('button', {
    name: 'Изменить размер clip справа',
  });
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  rerender(board());
  expect(button).toHaveAttribute('aria-pressed', 'true');
  allowed = false;
  fireEvent.click(button);
  expect(change).not.toHaveBeenCalled();
  expect(stop.mock.calls[0][0].cancelled).toBe(true);
});

test('a padding change invalidates the active interaction, equal insets do not', () => {
  const stop = rs.fn();
  const board = (padding: GridSpacing) => (
    <BoardGrid
      cols={4}
      containerPadding={padding}
      layouts={[{ i: 'item' }]}
      onChange={() => {}}
      onDragStop={stop}
    />
  );
  const { rerender } = render(board(16));
  const button = screen.getByRole('button', { name: 'Переместить item' });
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  rerender(board([16, 16]));
  expect(stop).not.toHaveBeenCalled();
  rerender(board([16, 8]));
  expect(stop.mock.calls[0][0].cancelled).toBe(true);
});

test('pixel resize uses the child grid dimensions and actual transform scale', () => {
  const change = rs.fn();
  const child = {
    aspectRatio: { pixels: 1 },
    i: 'clip',
    x: 0,
    y: 0,
    w: 1,
    h: 2,
  };
  const { container } = render(
    <BoardGrid
      cols={4}
      gap={[10, 5]}
      layouts={[{ children: [child], i: 'group', w: 4, h: 8 }]}
      onChange={change}
      transformScale={2}
    />,
  );
  const grid = container.querySelector('[data-board-grid="group"]');
  if (!grid) throw new Error('Missing nested grid');
  grid.getBoundingClientRect = () => new DOMRect(0, 0, 860, 870);
  const button = screen.getByRole('button', {
    name: 'Изменить размер clip справа',
  });
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  fireEvent.click(button);
  expect(change.mock.calls[0][0][0].children[0]).toMatchObject({ w: 2, h: 4 });
});
