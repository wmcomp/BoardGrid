import { afterEach, expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import {
  BoardCard,
  BoardGrid,
  type BoardGridProps,
  type LayoutItem,
} from '../src/components/BoardGrid';

const payload = { value: () => '1 482 заказа' };
type Tile = LayoutItem<typeof payload>;
const card: Tile = {
  component: ({ value }) => <span>{value()}</span>,
  h: 1,
  i: 'orders',
  payload,
  w: 1,
  x: 4,
  y: 0,
};
const left: Tile = { children: [], h: 2, i: 'A', w: 2, x: 0, y: 0 };
const right: Tile = { ...left, children: [], i: 'B', x: 2 };

afterEach(() => {
  rs.restoreAllMocks();
});

function mountBoard(
  initial: Tile[],
  options: Pick<
    BoardGridProps<typeof payload>,
    | 'autoPlaceOnDrop'
    | 'canDrop'
    | 'constrainSize'
    | 'dropConfig'
    | 'renderGroupHeader'
    | 'showResizeHandles'
    | 'verticalCompact'
  > = {},
) {
  const onChange = rs.fn((next: Tile[]) => {
    rerender(board(next));
  });
  function board(items: Tile[]) {
    return (
      <BoardGrid
        {...options}
        cols={6}
        layouts={items}
        onChange={onChange}
        rows={3}
      />
    );
  }
  const { rerender } = render(board(initial));
  // Simulate 100px cells. Group coordinates must be relative to their own grid.
  function grid(id: string, x: number, y: number, w: number, h: number) {
    const element = document.querySelector<HTMLElement>(
      `[data-board-grid="${id}"]`,
    );
    if (!element) throw new Error(`Missing grid: ${id}`);
    rs.spyOn(element, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(x * 100, y * 100, w * 100, h * 100),
    );
    return element;
  }
  const root = grid('', 0, 0, 6, 3);
  const a = grid('A', 0, 0, 2, 2);
  const b = grid('B', 2, 0, 2, 2);
  return { a, b, onChange, root };
}

function drag(
  id: string,
  from: [number, number],
  to: [number, number],
  target: Element,
  cancel = false,
) {
  const handle = screen.getByRole('button', { name: `Переместить ${id}` });
  const point = ([clientX, clientY]: [number, number]) => ({
    button: 0,
    clientX,
    clientY,
    isPrimary: true,
    pointerId: 1,
  });
  const original = Object.getOwnPropertyDescriptor(
    document,
    'elementFromPoint',
  );
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => target,
  });
  try {
    fireEvent.pointerDown(handle, point(from));
    fireEvent.pointerMove(window, point(to));
    if (cancel) fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerUp(window, point(to));
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
}

test('a group moves as a single tile, retaining its child coordinates and contents', () => {
  const first = { ...left, children: [{ ...card, x: 1, y: 1 }] };
  const { onChange, root } = mountBoard([first, right]);
  drag('A', [180, 20], [580, 120], root);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith([{ ...first, x: 4, y: 1 }, right]);
  expect(screen.getByText(payload.value())).toBeInTheDocument();
});

test('dragging a group over a sibling grid reorders the parents without nesting', () => {
  const first = { ...left, children: [{ ...card, x: 0 }] };
  const { b, onChange } = mountBoard([first, right]);
  drag('A', [180, 20], [380, 50], b);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith([
    { ...first, x: 2 },
    { ...right, x: 0 },
  ]);
});

test('a controlled board moves a card from root to A, B and back with one change per drop', () => {
  const { a, b, onChange, root } = mountBoard([left, right, card]);
  function check(step: number, target: Element, expected: Tile[]) {
    expect(onChange).toHaveBeenCalledTimes(step);
    const [items] = onChange.mock.calls[step - 1];
    expect(items).toEqual(expected);
    const cards = items.flatMap((item) => item.children ?? [item]);
    expect(cards).toHaveLength(1);
    expect(cards[0].payload).toBe(payload);
    expect(cards[0].component).toBe(card.component);
    expect(screen.getByText(payload.value()).closest('[data-board-grid]')).toBe(
      target,
    );
  }

  drag('orders', [450, 50], [150, 150], a);
  check(1, a, [{ ...left, children: [{ ...card, x: 1, y: 1 }] }, right]);
  drag('orders', [150, 150], [250, 50], b);
  check(2, b, [left, { ...right, children: [{ ...card, x: 0, y: 0 }] }]);
  drag('orders', [250, 50], [550, 250], root);
  check(3, root, [left, right, { ...card, x: 5, y: 2 }]);
});

test('verticalCompact commits both packed groups in a single drop', () => {
  const below: Tile = { h: 1, i: 'below', w: 1, x: 0, y: 1 };
  const first = { ...left, children: [{ ...card, x: 0 }, below] };
  const { b, onChange } = mountBoard([first, right], { verticalCompact: true });
  drag('orders', [50, 50], [350, 150], b);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith([
    { ...left, children: [{ ...below, y: 0 }] },
    { ...right, children: [{ ...card, x: 1, y: 0 }] },
  ]);
  expect(screen.getByText(payload.value()).closest('[data-board-grid]')).toBe(
    b,
  );
});

test('hidden resize handles still allow a drop to narrow a widget and grow a full group', () => {
  const occupied: Tile = { h: 2, i: 'busy', w: 2, x: 0, y: 0 };
  const first = { ...left, children: [occupied] };
  const wide = { ...card, w: 3, x: 3, y: 2 };
  const { a, onChange, root } = mountBoard([first, right, wide], {
    autoPlaceOnDrop: true,
    showResizeHandles: false,
  });
  expect(root.querySelector('[data-resize]')).toBeNull();
  drag('orders', [350, 250], [150, 150], a);
  expect(onChange).toHaveBeenCalledWith([
    { ...first, children: [occupied, { ...wide, w: 2, x: 0 }], h: 3 },
    right,
  ]);
  expect(root.querySelector('[data-resize]')).toBeNull();
  expect(
    within(a).getByRole('button', { name: 'Переместить orders' }),
  ).toBeEnabled();
});

test('a group positions an automatically narrowed widget using its constrained size', () => {
  const wide = { ...card, h: 2, w: 3, x: 3, y: 1 };
  const { a, onChange } = mountBoard([left, { ...right, h: 1 }, wide], {
    autoPlaceOnDrop: true,
    constrainSize: () => ({ h: 1, w: 1 }),
  });
  drag('orders', [350, 150], [150, 150], a);
  expect(onChange.mock.calls[0][0][0].children).toEqual([
    { ...card, x: 1, y: 1 },
  ]);
});

test('hiding resize handles cancels a resize in a nested group', () => {
  const props = {
    layouts: [{ ...left, children: [{ ...card, x: 0 }] }],
    onChange: rs.fn(),
  };
  const { rerender } = render(<BoardGrid {...props} />);
  const resize = screen.getByRole('button', {
    name: 'Изменить размер orders справа',
  });
  const grid = resize.closest('[data-board-grid]');
  const frame = resize.closest('[data-board-card]');
  if (!grid || !frame) throw new Error('Missing nested card');
  rs.spyOn(grid, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 200, 200),
  );
  const point = {
    button: 0,
    clientX: 199,
    clientY: 50,
    isPrimary: true,
    pointerId: 1,
  };
  fireEvent.pointerDown(resize, { ...point, clientX: 99 });
  fireEvent.pointerMove(window, point);
  expect(frame).toHaveStyle({ '--board-card-width': '2' });
  rerender(<BoardGrid {...props} showResizeHandles={false} />);
  expect(frame).toHaveStyle({ '--board-card-width': '1' });
  fireEvent.pointerUp(window, point);
  expect(props.onChange).not.toHaveBeenCalled();
});

test('dragging to the padded edge of a group stays in the local grid', () => {
  const child = { ...card, x: 0 };
  const first = { ...left, children: [child] };
  const { a, onChange } = mountBoard([first, right], { autoPlaceOnDrop: true });
  const frame = a.closest('[data-board-group]');
  if (!frame) throw new Error('Missing group frame');
  drag('orders', [50, 50], [205, 50], frame);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith([
    { ...first, children: [{ ...child, x: 1 }] },
    right,
  ]);
  const corner = frame.querySelector(':scope > [data-resize="se"]');
  if (!corner) throw new Error('Missing group corner');
  drag('orders', [150, 50], [205, 205], corner);
  expect(onChange).toHaveBeenLastCalledWith([
    { ...first, children: [{ ...child, x: 1, y: 1 }] },
    right,
  ]);
});

test('dropping on a group header accepts a card and dropping on its own header returns it to the board', () => {
  const { onChange } = mountBoard(
    [{ ...left, title: 'Продажи' }, right, card],
    { autoPlaceOnDrop: true },
  );
  const header = screen.getByText('Продажи');
  drag('orders', [450, 50], [50, 10], header);
  expect(onChange).toHaveBeenLastCalledWith([
    { ...left, children: [{ ...card, x: 0 }], title: 'Продажи' },
    right,
  ]);
  drag('orders', [50, 50], [50, 10], header);
  expect(onChange).toHaveBeenCalledTimes(2);
  expect(onChange).toHaveBeenLastCalledWith([
    { ...left, title: 'Продажи' },
    right,
    card,
  ]);
});

test('a grid inside a group header does not intercept drops on the header itself', () => {
  const { onChange } = mountBoard([left, right, card], {
    dropConfig: { item: { i: 'external' } },
    renderGroupHeader: ({ i }) => (
      <header>
        {i}
        <BoardGrid group="preview" />
      </header>
    ),
  });
  const header = screen.getByText('A');
  drag('orders', [450, 50], [50, 10], header);
  expect(onChange).toHaveBeenCalledWith([
    { ...left, children: [{ ...card, x: 0 }] },
    right,
  ]);
  fireEvent(
    header,
    new MouseEvent('drop', { bubbles: true, clientX: 150, clientY: 10 }),
  );
  expect(onChange.mock.calls[1][0][0].children).toMatchObject([
    { i: 'orders', x: 0 },
    { i: 'external', x: 1 },
  ]);
});

test('Escape cancels a transfer out of a group even if the pointer is then released on the board', () => {
  const first = { ...left, children: [{ ...card, x: 0 }] };
  const { a, onChange, root } = mountBoard([first, right]);
  drag('orders', [50, 50], [450, 50], root, true);
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByText(payload.value()).closest('[data-board-grid]')).toBe(
    a,
  );
});

test('the receiving board may reject a valid placement before transferring the card', () => {
  const canDrop = rs.fn((next: Tile[]) => !next[0].children?.length);
  const { a, b, onChange } = mountBoard([left, right, card], { canDrop });
  drag('orders', [450, 50], [50, 50], a);
  expect(canDrop).toHaveBeenCalledWith([
    { ...left, children: [{ ...card, x: 0 }] },
    right,
  ]);
  expect(onChange).not.toHaveBeenCalled();
  expect(a.hasAttribute('data-board-drop')).toBe(false);
  drag('orders', [450, 50], [250, 50], b);
  expect(onChange).toHaveBeenCalledTimes(1);
});

test('explicit BoardCard content follows the controlled preview, cancellation and commit', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid cols={6} layouts={[card]} onChange={onChange}>
      <BoardCard data-testid="explicit" layout={card}>
        Заказы
      </BoardCard>
    </BoardGrid>,
  );
  const frame = screen.getByTestId('explicit');
  const handle = screen.getByRole('button', { name: 'Переместить orders' });
  const x = () => frame.style.getPropertyValue('--board-card-position-x');
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(x()).toBe('5');
  expect(frame).toHaveTextContent('Заказы');
  fireEvent.keyDown(handle, { key: 'Escape' });
  expect(x()).toBe('4');
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowLeft' });
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith([{ ...card, x: 3 }]);
});

test('explicit widgets without content use renderItem with the current preview', () => {
  const item: LayoutItem = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const renderItem = rs.fn((tile: LayoutItem) => (
    <strong>
      Metric {tile.i} at {tile.x}
    </strong>
  ));
  const onChange = rs.fn();
  render(
    <BoardGrid layouts={[item]} onChange={onChange} renderItem={renderItem}>
      <BoardCard layout={item} />
    </BoardGrid>,
  );
  expect(renderItem).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Metric a at 0')).toBeInTheDocument();
  const handle = screen.getByRole('button', { name: 'Переместить a' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(screen.getByText('Metric a at 1')).toBeInTheDocument();
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith([{ ...item, x: 1 }]);
});

test('false grid children restore automatic rendering and its controls', () => {
  const onChange = rs.fn();
  const { rerender } = render(
    <BoardGrid layouts={[card]} onChange={onChange}>
      <BoardCard layout={card}>Custom</BoardCard>
    </BoardGrid>,
  );
  expect(screen.getByText('Custom')).toBeInTheDocument();
  rerender(
    <BoardGrid layouts={[card]} onChange={onChange}>
      {false}
    </BoardGrid>,
  );
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  const handle = screen.getByRole('button', { name: 'Переместить orders' });
  for (const key of ['Enter', 'ArrowRight', 'Enter']) {
    fireEvent.keyDown(handle, { key });
  }
  expect(onChange).toHaveBeenCalledWith([{ ...card, x: card.x + 1 }]);
});

test('explicit card data supplies content without replacing the board geometry or saved data', () => {
  const item: LayoutItem = { h: 1, i: 'a', w: 1, x: 2, y: 0 };
  const layout = {
    ...item,
    payload: { children: 'Свой виджет' },
    static: true,
    title: 'Свой заголовок',
    x: 0,
  };
  const onChange = rs.fn();
  const { rerender } = render(
    <BoardGrid layouts={[item]} onChange={onChange}>
      <BoardCard data-testid="explicit" layout={layout} />
    </BoardGrid>,
  );
  const frame = screen.getByTestId('explicit');
  expect(frame).toHaveTextContent('Свой заголовок');
  expect(frame).toHaveTextContent('Свой виджет');
  const handle = screen.getByRole('button', { name: 'Переместить a' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(frame.style.getPropertyValue('--board-card-position-x')).toBe('3');
  expect(frame).toHaveTextContent('Свой виджет');
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith([{ ...item, x: 3 }]);

  rerender(
    <BoardGrid layouts={[item]} renderItem={() => undefined}>
      <BoardCard layout={{ ...card, i: item.i }} />
    </BoardGrid>,
  );
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  rerender(
    <BoardGrid layouts={[item]} renderItem={(current) => current.x}>
      <BoardCard layout={layout} />
    </BoardGrid>,
  );
  expect(screen.getByText('2')).toBeInTheDocument();
  expect(screen.queryByText('Свой виджет')).toBeNull();
});

test('a BoardCard returned as content never reapplies grid coordinates or repeats the title', () => {
  const item = { ...card, title: 'Заказы' };
  const renderItem = (tile: Tile) => (
    <BoardCard data-testid="inner" layout={tile} style={{ color: 'red' }} />
  );
  const props = { gap: 16, layouts: [item], renderItem };
  const { container, rerender } = render(<BoardGrid {...props} />);
  function checkContent() {
    const frames = container.querySelectorAll('[data-board-card="orders"]');
    expect(frames).toHaveLength(1);
    const inner = screen.getByTestId('inner');
    expect(inner.closest('[data-board-card]')).toBe(frames[0]);
    expect(inner.style.getPropertyValue('--board-card-position-x')).toBe('');
    expect(inner.style.color).toBe('red');
    expect(screen.getAllByText('Заказы')).toHaveLength(1);
    expect(inner).toHaveTextContent(payload.value());
  }
  checkContent();
  rerender(
    <BoardGrid {...props}>
      <BoardCard layout={item} />
    </BoardGrid>,
  );
  checkContent();
});

test('the explicit card owns the title throughout a renderItem preview', () => {
  const item = { ...card, title: <span>Заказы</span> };
  const onChange = rs.fn();
  const props = {
    layouts: [item],
    onChange,
    renderItem: (tile: Tile) => <BoardCard layout={tile} />,
  };
  function board(title: Tile['title']) {
    return (
      <BoardGrid {...props}>
        <BoardCard layout={{ ...item, title }} />
      </BoardGrid>
    );
  }
  const { rerender } = render(board(<span>Заказы</span>));
  expect(screen.getAllByText('Заказы')).toHaveLength(1);
  rerender(board('Мой отчёт'));
  const handle = screen.getByRole('button', { name: 'Переместить orders' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(screen.getByText('Мой отчёт')).toBeInTheDocument();
  expect(screen.queryByText('Заказы')).toBeNull();
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith([{ ...item, x: item.x + 1 }]);
  rerender(board(false));
  expect(screen.queryByText('Заказы')).toBeNull();
  expect(screen.queryByText('Мой отчёт')).toBeNull();
  rerender(board(0));
  expect(screen.getByText('0')).toBeInTheDocument();
  rerender(board(undefined));
  expect(screen.getAllByText('Заказы')).toHaveLength(1);
});

test('renderItem can supply a title when the outer card has none', () => {
  render(
    <BoardGrid
      layouts={[card]}
      renderItem={(item) => <BoardCard layout={{ ...item, title: 'Итог' }} />}
    />,
  );
  expect(screen.getByText('Итог')).toBeInTheDocument();
});

test('a local payload never leaks into a board component with different props', () => {
  const item = { h: 1, i: card.i, w: 1, x: 0, y: 0 };
  const { rerender } = render(
    <BoardGrid layouts={[card]}>
      <BoardCard layout={{ ...item, payload: { children: 'Локально' } }} />
    </BoardGrid>,
  );
  expect(screen.getByText('Локально')).toBeInTheDocument();
  rerender(
    <BoardGrid layouts={[card]}>
      <BoardCard layout={item} />
    </BoardGrid>,
  );
  expect(screen.getByText(payload.value())).toBeInTheDocument();
});

test('renderItem can return a BoardCard with the same id without re-entering the renderer', () => {
  let calls = 0;
  const renderItem = (item: Tile) => {
    // Stop a recursive renderer before it can exhaust the test process.
    if (++calls > 4) return null;
    return <BoardCard data-testid="returned" layout={item} />;
  };
  const props = { layouts: [card], onChange: rs.fn(), renderItem };
  const { rerender } = render(
    <BoardGrid {...props}>
      <BoardCard layout={card} />
    </BoardGrid>,
  );
  expect(calls).toBe(1);
  const returned = within(screen.getByTestId('returned'));
  expect(returned.getByText(payload.value())).toBeInTheDocument();
  expect(returned.queryByRole('button')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Переместить orders' }),
  ).toBeEnabled();
  rerender(
    <BoardGrid {...props} readOnly>
      <BoardCard layout={card} />
    </BoardGrid>,
  );
  expect(calls).toBe(2);
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
});

test('explicit children override renderItem, including intentionally empty content', () => {
  const renderItem = rs.fn(() => 'From renderItem');
  const { rerender } = render(
    <BoardGrid layouts={[card]} renderItem={renderItem}>
      <BoardCard layout={card}>Сводка</BoardCard>
    </BoardGrid>,
  );
  expect(screen.getByText('Сводка')).toBeInTheDocument();
  expect(screen.queryByText(payload.value())).toBeNull();
  rerender(
    <BoardGrid layouts={[card]} renderItem={renderItem}>
      <BoardCard layout={card}>{null}</BoardCard>
    </BoardGrid>,
  );
  expect(renderItem).not.toHaveBeenCalled();
  expect(screen.queryByText(payload.value())).toBeNull();
});

test('only undefined from renderItem falls back to the widget component or payload', () => {
  const { rerender } = render(
    <BoardGrid layouts={[card]} renderItem={() => undefined}>
      <BoardCard layout={card} />
    </BoardGrid>,
  );
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  const tile = {
    h: 1,
    i: 'a',
    payload: { children: 'From payload' },
    w: 1,
    x: 0,
    y: 0,
  };
  rerender(
    <BoardGrid layouts={[tile]} renderItem={() => undefined}>
      <BoardCard layout={tile} />
    </BoardGrid>,
  );
  expect(screen.getByText('From payload')).toBeInTheDocument();
  rerender(
    <BoardGrid layouts={[tile]} renderItem={() => null}>
      <BoardCard layout={tile} />
    </BoardGrid>,
  );
  expect(screen.queryByText('From payload')).toBeNull();
});

test('explicit and automatic groups delegate renderItem to their widgets', () => {
  const group = { ...left, children: [{ ...card, x: 0 }] };
  const nested = {
    layouts: [group],
    renderItem: rs.fn((item: Tile) => `Виджет ${item.i}`),
  };
  const { rerender } = render(
    <BoardGrid {...nested}>
      <BoardCard layout={group} />
    </BoardGrid>,
  );
  expect(nested.renderItem).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Виджет orders')).toBeInTheDocument();
  rerender(<BoardGrid {...nested} />);
  expect(nested.renderItem).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Виджет orders')).toBeInTheDocument();
});

test('a BoardCard inside widget content cannot register controls or edit its own grid', () => {
  const group = { ...left, children: [{ ...card, x: 0 }] };
  const onChangeLayout = rs.fn();
  const onChange = rs.fn();
  const content = (
    <BoardCard
      data-testid="content"
      layout={group}
      onChangeLayout={onChangeLayout}
    />
  );
  const props = { layouts: [card], onChange, renderItem: () => content };
  const { rerender } = render(<BoardGrid {...props} readOnly />);
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<BoardGrid {...props} />);
  expect(
    screen.getByRole('button', { name: 'Переместить orders' }),
  ).toBeEnabled();
  expect(
    within(screen.getByTestId('content')).queryByRole('button'),
  ).toBeNull();
  rerender(
    <BoardGrid layouts={[card]} onChange={onChange}>
      {content}
    </BoardGrid>,
  );
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(
    <BoardGrid layouts={[card, group]} onChange={onChange}>
      <BoardCard layout={card}>{content}</BoardCard>
    </BoardGrid>,
  );
  expect(
    within(screen.getByTestId('content')).queryByRole('button'),
  ).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
  expect(onChangeLayout).not.toHaveBeenCalled();

  rerender(content);
  const handle = screen.getByRole('button', { name: 'Переместить orders' });
  for (const key of ['Enter', 'ArrowRight', 'Enter']) {
    fireEvent.keyDown(handle, { key });
  }
  expect(onChangeLayout).toHaveBeenCalledWith({
    ...group,
    children: [{ ...card, x: 1 }],
  });
});

test('component and payload content cannot re-enter the explicit card renderer by id', () => {
  const nested = <BoardCard data-testid="nested" layout={card} />;
  let calls = 0;
  const component = () => (++calls > 4 ? null : nested);
  const item = { ...card, component };
  const { rerender } = render(
    <BoardGrid layouts={[item]} onChange={rs.fn()}>
      <BoardCard layout={item} />
    </BoardGrid>,
  );
  expect(calls).toBe(1);
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(within(screen.getByTestId('nested')).queryByRole('button')).toBeNull();

  calls = 0;
  const withPayload: LayoutItem = {
    h: 1,
    i: card.i,
    payload: { children: createElement(component) },
    w: 1,
    x: 0,
    y: 0,
  };
  rerender(
    <BoardGrid layouts={[withPayload]} onChange={rs.fn()}>
      <BoardCard layout={withPayload} />
    </BoardGrid>,
  );
  expect(calls).toBe(1);
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(within(screen.getByTestId('nested')).queryByRole('button')).toBeNull();
});

test('explicit groups inherit readOnly and commit nested edits through their owner', () => {
  const group = { ...left, children: [{ ...card, x: 0 }] };
  const onChange = rs.fn();
  const onChangeLayout = rs.fn();
  const content = <BoardCard layout={group} onChangeLayout={onChangeLayout} />;
  const { rerender } = render(
    <BoardGrid layouts={[group]} onChange={onChange} readOnly>
      {content}
    </BoardGrid>,
  );
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<BoardGrid readOnly>{content}</BoardGrid>);
  expect(screen.getByText(payload.value())).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<BoardGrid layouts={[group]}>{content}</BoardGrid>);
  expect(screen.queryByRole('button')).toBeNull();
  rerender(
    <BoardGrid layouts={[group]} onChange={onChange}>
      {content}
    </BoardGrid>,
  );
  const handle = screen.getByRole('button', { name: 'Переместить orders' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith([
    { ...group, children: [{ ...card, x: 1 }] },
  ]);
  expect(onChangeLayout).not.toHaveBeenCalled();
});
