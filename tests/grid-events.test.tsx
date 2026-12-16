import { afterEach, expect, rs, test } from '@rstest/core';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import {
  BoardGrid,
  type BoardInteractionEvent,
  type LayoutItem,
  useBoardGrid,
} from '../src/components/BoardGrid';

afterEach(() => {
  rs.restoreAllMocks();
});

const tile = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
const pointer = (clientX: number, clientY = 40) => ({
  button: 0,
  clientX,
  clientY,
  isPrimary: true,
  pointerId: 1,
});

function measure(name = '') {
  const grid = document.querySelector<HTMLElement>(
    `[data-board-grid="${name}"]`,
  );
  if (!grid) throw new Error('Missing grid');
  rs.spyOn(grid, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 400, 200),
  );
  return grid;
}

test('a pointer lifecycle ignores clicks, uses current callbacks and reports stop before committing', () => {
  const events: string[] = [];
  const start = rs.fn((e: BoardInteractionEvent) =>
    events.push(`start ${e.item.x}`),
  );
  const step = rs.fn((e: BoardInteractionEvent) =>
    events.push(`step ${e.item.x}`),
  );
  const stop = rs.fn((e: BoardInteractionEvent) =>
    events.push(`stop ${e.item.x}`),
  );
  const change = rs.fn(() => events.push('change'));
  const props = {
    cols: 4,
    layouts: [tile],
    onChange: change,
    onDrag: step,
    onDragStart: start,
    rows: 2,
  };
  const { rerender } = render(<BoardGrid {...props} />);
  measure();
  const button = screen.getByRole('button', { name: 'Переместить a' });
  fireEvent.pointerDown(button, pointer(50));
  fireEvent.pointerUp(button, pointer(52));
  expect(events).toEqual([]);
  fireEvent.pointerDown(button, pointer(50));
  fireEvent.pointerMove(window, pointer(150));
  rerender(<BoardGrid {...props} onDragStop={stop} />);
  fireEvent.pointerUp(window, pointer(250));
  expect(events).toEqual(['start 0', 'step 1', 'step 2', 'stop 2', 'change']);
  expect(stop.mock.calls[0][0]).toMatchObject({
    cancelled: false,
    id: 'a',
    initialItem: tile,
    layouts: [{ ...tile, x: 2 }],
    mode: 'pointer',
    path: [],
  });
});

test('keyboard resize in a group reports the path and root preview then restores on Escape', () => {
  const initial = [{ ...tile, children: [tile], h: 2, i: 'group', w: 4 }];
  const start = rs.fn();
  const step = rs.fn();
  const stop = rs.fn();
  const change = rs.fn();
  render(
    <BoardGrid
      layouts={initial}
      onChange={change}
      onResize={step}
      onResizeStart={start}
      onResizeStop={stop}
    />,
  );
  const handle = screen.getByRole('button', {
    name: 'Изменить размер a справа',
  });
  for (const key of ['Enter', 'ArrowRight', 'Escape'])
    fireEvent.keyDown(handle, { key });
  expect(start.mock.calls[0][0]).toMatchObject({
    handle: 'e',
    id: 'a',
    mode: 'keyboard',
    path: ['group'],
  });
  expect(step.mock.calls[0][0]).toMatchObject({
    cancelled: false,
    layouts: [{ children: [{ w: 2 }] }],
  });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(stop.mock.calls[0][0]).toMatchObject({
    cancelled: true,
    item: tile,
    layouts: initial,
  });
  expect(change).not.toHaveBeenCalled();
});

test('a policy change invalidates the gesture but a fresh equivalent gap or step does not', () => {
  const stop = rs.fn();
  const props = { layouts: [tile], onChange: rs.fn(), onDragStop: stop };
  const grid = (block: boolean) => (
    <BoardGrid
      {...props}
      gap={[10, 20]}
      preventCollision={block}
      snapStep={{ x: 3 }}
    />
  );
  const { rerender } = render(grid(false));
  const handle = screen.getByRole('button', { name: 'Переместить a' });
  for (const key of ['Enter', 'ArrowRight', 'ArrowRight'])
    fireEvent.keyDown(handle, { key });
  rerender(grid(false));
  expect(handle).toHaveAttribute('aria-pressed', 'true');
  expect(stop).not.toHaveBeenCalled();
  rerender(grid(true));
  expect(handle).toHaveAttribute('aria-pressed', 'false');
  expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
  expect(props.onChange).not.toHaveBeenCalled();
});

test('transfer stop uses the new local coordinates and names the receiving group', () => {
  const onDragStop = rs.fn();
  const onChange = rs.fn();
  render(
    <BoardGrid
      cols={4}
      layouts={[tile, { ...tile, children: [], i: 'g', w: 3, x: 1 }]}
      onChange={onChange}
      onDragStop={onDragStop}
      rows={2}
    />,
  );
  measure();
  const group = measure('g');
  const hit = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => group,
  });
  try {
    const button = screen.getByRole('button', { name: 'Переместить a' });
    fireEvent.pointerDown(button, pointer(50));
    fireEvent.pointerMove(window, pointer(200));
    fireEvent.pointerUp(window, pointer(200));
  } finally {
    if (hit) Object.defineProperty(document, 'elementFromPoint', hit);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
  expect(onDragStop.mock.calls[0][0]).toMatchObject({
    cancelled: false,
    destinationPath: ['g'],
    item: { i: 'a', x: 1 },
    path: [],
  });
  expect(onDragStop.mock.calls[0][0].layouts).toEqual(
    onChange.mock.calls[0][0],
  );
});

function external(target: Element, type: string, x = 150, y = 50) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
  fireEvent(target, event);
  return event;
}

test('catalog previews do not edit data, and drop inside a group changes its root only once', () => {
  const onDrop = rs.fn();
  const onChange = rs.fn();
  const items = [{ children: [tile], h: 2, i: 'group', w: 4 }];
  render(
    <BoardGrid
      dropConfig={{ item: { i: 'new' }, onDragOver: () => ({ w: 2 }) }}
      layouts={items}
      onChange={onChange}
      onDrop={onDrop}
    />,
  );
  const group = measure('group');
  const over = external(group, 'dragover', 100);
  expect(over.defaultPrevented).toBe(true);
  expect(group).toHaveAttribute('data-board-drop', 'allowed');
  expect(group.querySelector('[data-board-placeholder]')).toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
  external(group, 'drop', 100);
  expect(group.querySelector('[data-board-placeholder]')).toBeNull();
  expect(group).not.toHaveAttribute('data-board-drop');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onDrop).toHaveBeenCalledTimes(1);
  expect(onDrop.mock.calls[0][0]).toMatchObject({
    item: { i: 'new', w: 2, x: 0, y: 0 },
    path: ['group'],
  });
  expect(onChange.mock.calls[0][0]).toEqual(onDrop.mock.calls[0][0].layouts);
  expect(onChange.mock.calls[0][0][0].children).toMatchObject([
    { i: 'a', y: 1 },
    { i: 'new', y: 0 },
  ]);
  expect(items[0].children).toEqual([tile]);
});

test('pixel-ratio drops share one group measurement per event and remeasure on release', () => {
  const onDrop = rs.fn();
  render(
    <BoardGrid
      dropConfig={{ item: { aspectRatio: { pixels: 2 }, h: 1, i: 'chart' } }}
      layouts={[{ children: [], h: 2, i: 'group', w: 4 }]}
      onChange={rs.fn()}
      onDrop={onDrop}
    />,
  );
  const group = measure('group');
  const bounds = rs.mocked(group.getBoundingClientRect);
  external(group, 'dragover', 300);
  expect(bounds).toHaveBeenCalledTimes(1);
  expect(group.querySelector('[data-board-placeholder]')).toHaveStyle({
    '--board-card-position-x': '2',
    '--board-card-width': '2',
  });

  bounds.mockReturnValue(new DOMRect(0, 0, 800, 200));
  external(group, 'drop', 300);
  expect(bounds).toHaveBeenCalledTimes(2);
  expect(onDrop.mock.calls[0][0]).toMatchObject({
    item: { h: 1, i: 'chart', w: 1, x: 1, y: 0 },
    path: ['group'],
  });
});

test('catalog auto-placement fits widths implied by the final height and aspect ratio', () => {
  const onChange = rs.fn();
  const chart = { aspectRatio: 2, h: 2, i: 'chart' };
  const board = (autoPlaceOnDrop: boolean, override = false) => (
    <BoardGrid
      autoPlaceOnDrop={autoPlaceOnDrop}
      cols={2}
      dropConfig={{
        item: override ? { ...chart, h: 1 } : chart,
        onDragOver: override ? () => ({ h: 2 }) : undefined,
      }}
      onChange={onChange}
    />
  );
  const { rerender } = render(board(false));
  const target = measure();
  external(target, 'dragover');
  expect(target).toHaveAttribute('data-board-drop', 'blocked');
  external(target, 'drop');
  expect(onChange).not.toHaveBeenCalled();
  for (const override of [false, true]) {
    rerender(board(true, override));
    external(target, 'dragover');
    expect(target).toHaveAttribute('data-board-drop', 'allowed');
    expect(target.querySelector('[data-board-placeholder]')).toHaveStyle({
      '--board-card-height': '1',
      '--board-card-width': '2',
    });
    external(target, 'drop');
    expect(onChange).toHaveBeenLastCalledWith([
      { ...chart, h: 1, w: 2, x: 0, y: 0 },
    ]);
  }
  expect(onChange).toHaveBeenCalledTimes(2);
});

test('catalog auto-placement centers the fitted height under the pointer', () => {
  const onChange = rs.fn();
  const item = { aspectRatio: 2, h: 4, i: 'chart' };
  render(
    <BoardGrid
      autoPlaceOnDrop
      cols={2}
      dropConfig={{ item }}
      onChange={onChange}
      rows={4}
    />,
  );
  const target = measure();
  external(target, 'dragover', 200, 175);
  expect(target.querySelector('[data-board-placeholder]')).toHaveStyle({
    '--board-card-height': '1',
    '--board-card-position-y': '3',
  });
  external(target, 'drop', 200, 175);
  expect(onChange).toHaveBeenCalledExactlyOnceWith([
    { ...item, h: 1, w: 2, x: 0, y: 3 },
  ]);
});

test('external drops recheck permissions, clear previews and ignore disabled, invalid and duplicate cards', () => {
  const onChange = rs.fn();
  const onDrop = rs.fn();
  let allowed = true;
  const grid = (id: string, readOnly = false) => (
    <BoardGrid
      canDrop={() => allowed}
      cols={4}
      dropConfig={{ item: { i: id } }}
      layouts={[tile]}
      onChange={onChange}
      onDrop={onDrop}
      readOnly={readOnly}
      rows={2}
    />
  );
  const { rerender } = render(grid('b'));
  const target = measure();
  external(target, 'dragover');
  expect(target).toHaveAttribute('data-board-drop', 'allowed');
  external(target, 'dragleave');
  expect(target).not.toHaveAttribute('data-board-drop');
  external(target, 'dragover');
  allowed = false;
  external(target, 'drop');
  expect(target).not.toHaveAttribute('data-board-drop');
  allowed = true;
  for (const id of ['a', '']) {
    rerender(grid(id));
    external(target, 'dragover');
    expect(target).toHaveAttribute('data-board-drop', 'blocked');
    external(target, 'drop');
  }
  rerender(grid('new', true));
  expect(external(target, 'dragover').defaultPrevented).toBe(false);
  external(target, 'drop');
  expect(onChange).not.toHaveBeenCalled();
  expect(onDrop).not.toHaveBeenCalled();
});

test('switching layout keys invalidates native dragover and drop through the end of the gesture', () => {
  const onChange = rs.fn();
  const onDrop = rs.fn();
  const grid = (key: string) => (
    <BoardGrid
      cols={4}
      dropConfig={{ item: { i: 'new' } }}
      layoutKey={key}
      layouts={[{ i: key }]}
      onChange={onChange}
      onDrop={onDrop}
    />
  );
  const { rerender } = render(grid('wide'));
  const target = measure();
  external(target, 'dragover');
  expect(target).toHaveAttribute('data-board-drop', 'allowed');
  rerender(grid('small'));
  external(target, 'dragover');
  expect(target).not.toHaveAttribute('data-board-drop');
  expect(target.querySelector('[data-board-placeholder]')).toBeNull();
  external(target, 'drop');
  expect(onChange).not.toHaveBeenCalled();
  expect(onDrop).not.toHaveBeenCalled();

  external(target, 'dragover');
  rerender(grid('wide'));
  rerender(grid('small'));
  external(target, 'drop');
  expect(onChange).not.toHaveBeenCalled();
  external(document.body, 'dragstart');
  external(target, 'dragover');
  external(target, 'drop');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0][0]).toMatchObject([
    { i: 'small' },
    { i: 'new' },
  ]);
});

test('a cancelled local catalog drag stays cancelled when leaving and re-entering the document', () => {
  const onChange = rs.fn();
  const board = (key: string) => (
    <BoardGrid
      dropConfig={{ item: { i: 'new' } }}
      layoutKey={key}
      onChange={onChange}
    />
  );
  const { rerender } = render(board('wide'));
  const target = measure();
  external(document.body, 'dragstart');
  external(target, 'dragover');
  rerender(board('small'));
  external(target, 'dragleave');
  external(target, 'dragenter');
  external(target, 'dragover');
  expect(target).not.toHaveAttribute('data-board-drop');
  external(target, 'drop');
  expect(onChange).not.toHaveBeenCalled();
});

test('Escape cancels the entire catalog gesture, including a late dragover and drop', () => {
  const onChange = rs.fn();
  const onDrop = rs.fn();
  render(
    <BoardGrid
      dropConfig={{ item: { i: 'new' } }}
      onChange={onChange}
      onDrop={onDrop}
    />,
  );
  const target = measure();
  external(document.body, 'dragstart');
  external(target, 'dragover');
  expect(target).toHaveAttribute('data-board-drop', 'allowed');
  fireEvent.keyDown(document, { key: 'Escape' });
  external(target, 'dragover');
  expect(target).not.toHaveAttribute('data-board-drop');
  expect(target.querySelector('[data-board-placeholder]')).toBeNull();
  external(target, 'drop');
  expect(onDrop).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
  external(document.body, 'dragstart');
  external(target, 'drop');
  expect(onChange).toHaveBeenCalledTimes(1);
});

test('dragend while read-only allows the next drag from another window', () => {
  const onChange = rs.fn();
  const board = (readOnly: boolean) => (
    <BoardGrid
      dropConfig={{ item: { i: 'new' } }}
      onChange={onChange}
      readOnly={readOnly}
    />
  );
  const { rerender } = render(board(false));
  const target = measure();
  external(document.body, 'dragstart');
  external(target, 'dragover');
  rerender(board(true));
  expect(target).not.toHaveAttribute('data-board-drop');
  external(document.body, 'dragend');
  rerender(board(false));
  external(target, 'dragover');
  expect(target).toHaveAttribute('data-board-drop', 'allowed');
  external(target, 'drop');
  expect(onChange).toHaveBeenCalledTimes(1);
});

test('a new drag from another window is accepted after a cancelled drag ends outside the grid', () => {
  const onChange = rs.fn();
  const board = (key: string) => (
    <BoardGrid
      dropConfig={{ item: { i: 'new' } }}
      layoutKey={key}
      onChange={onChange}
    />
  );
  const { rerender } = render(board('wide'));
  const target = measure();
  external(target, 'dragover');
  rerender(board('small'));
  fireEvent(
    target,
    new MouseEvent('dragleave', {
      bubbles: true,
      relatedTarget: document.body,
    }),
  );
  external(target, 'dragover');
  expect(target).not.toHaveAttribute('data-board-drop');
  // Only the source window gets dragend. When the destination rejects a
  // drag, the last event in this document can be a leave outside the grid.
  external(document.body, 'dragleave');
  external(target, 'dragenter');
  external(target, 'dragover');
  expect(target).toHaveAttribute('data-board-drop', 'allowed');
  external(target, 'drop');
  expect(onChange).toHaveBeenCalledTimes(1);
});

for (const nested of [false, true]) {
  for (const [reason, overrides] of [
    ['changing the layout', { layoutKey: 'narrow' }],
    ['changing the column count', { cols: 6 }],
    ['locking the receiver', { readOnly: true }],
    ['unlinking the receiver', { transferGroup: 'other' }],
  ] as const) {
    test(`${reason} cancels a pending transfer to a ${nested ? 'group' : 'board'}`, () => {
      const send = rs.fn();
      const receive = rs.fn();
      const stop = rs.fn();
      const props = { cols: 4, rows: 2, transferGroup: 'pair' };
      const layouts = nested ? [{ children: [], i: 'group', w: 4 }] : [];
      const boards = (changed = false) => (
        <>
          <BoardGrid
            {...props}
            group="source"
            layouts={[tile]}
            onChange={send}
            onDragStop={stop}
          />
          <BoardGrid
            {...props}
            group="receiver"
            layoutKey="wide"
            layouts={layouts}
            onChange={receive}
            {...(changed && overrides)}
          />
        </>
      );
      const { rerender } = render(boards());
      const source = measure('source');
      const target = measure(nested ? 'group' : 'receiver');
      const button = screen.getByRole('button', { name: 'Переместить a' });
      let hit = target;
      const original = Object.getOwnPropertyDescriptor(
        document,
        'elementFromPoint',
      );
      Object.defineProperty(document, 'elementFromPoint', {
        configurable: true,
        value: () => hit,
      });
      try {
        fireEvent.pointerDown(button, pointer(50));
        fireEvent.pointerMove(window, pointer(150));
        rerender(boards());
        expect(target).toHaveAttribute('data-board-drop', 'allowed');
        rerender(boards(true));
        expect(target).not.toHaveAttribute('data-board-drop');
        expect(stop).toHaveBeenCalledTimes(1);
        expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
        rerender(boards());
        fireEvent.pointerUp(window, pointer(150));
        expect(send).not.toHaveBeenCalled();
        expect(receive).not.toHaveBeenCalled();

        // Changing an old destination must not affect a gesture that left it.
        fireEvent.pointerDown(button, pointer(50));
        fireEvent.pointerMove(window, pointer(150));
        hit = source;
        fireEvent.pointerMove(window, pointer(250));
        rerender(boards(true));
        fireEvent.pointerUp(window, pointer(250));
        expect(send).toHaveBeenCalledExactlyOnceWith([{ ...tile, x: 2 }]);
        expect(receive).not.toHaveBeenCalled();
      } finally {
        if (original)
          Object.defineProperty(document, 'elementFromPoint', original);
        else Reflect.deleteProperty(document, 'elementFromPoint');
      }
    });
  }
}

test('useBoardGrid applies toolbar actions and exposes live keyboard state', () => {
  const initial: LayoutItem[] = [
    tile,
    { ...tile, children: [], h: 2, i: 'group', w: 2, x: 3 },
  ];
  const { result } = renderHook(() =>
    useBoardGrid({ cols: 5, defaultLayouts: initial }),
  );
  act(() => {
    result.current.move('a', 1, 0);
  });
  act(() => {
    result.current.resize('a', 1, 0);
  });
  expect(result.current.layouts[0]).toMatchObject({ w: 2, x: 1 });
  act(() => {
    result.current.transfer('a', { to: ['group'] });
  });
  expect(result.current.layouts[0].children?.[0]).toMatchObject({
    i: 'a',
    w: 2,
    x: 0,
  });
  act(() => {
    result.current.setLayouts([tile]);
  });
  render(<BoardGrid {...result.current.gridProps} />);
  const handle = screen.getByRole('button', { name: 'Переместить a' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(result.current.interaction?.item.x).toBe(1);
  expect(result.current.layouts[0].x).toBe(0);
  fireEvent.click(handle);
  expect(result.current.interaction).toBeUndefined();
  expect(result.current.layouts[0].x).toBe(1);
});

test('controlled useBoardGrid defers to its owner and ignores denied operations', () => {
  const onChange = rs.fn();
  const { result } = renderHook(() =>
    useBoardGrid({ layouts: [tile], onChange }),
  );
  act(() => {
    result.current.move('a', -1, 0);
  });
  expect(onChange).not.toHaveBeenCalled();
  act(() => {
    result.current.move('a', 1, 0);
  });
  expect(result.current.layouts[0].x).toBe(0);
  expect(onChange.mock.calls[0][0][0].x).toBe(1);
});

function MoveOnMount({
  move,
  vertical,
}: {
  move: ReturnType<typeof useBoardGrid>['move'];
  vertical?: boolean;
}) {
  useLayoutEffect(() => {
    if (vertical) move('a', 0, 2);
    else move('a', 1, 0);
  }, [move, vertical]);
  return null;
}

function LayoutEffectGrid() {
  const [layouts, onChange] = useState<LayoutItem[]>([tile]);
  const grid = useBoardGrid({ layouts, onChange });
  return (
    <>
      <button
        onClick={() => onChange([tile, { ...tile, i: 'b', x: 2 }])}
        type="button"
      >
        Add card
      </button>
      {grid.layouts.length === 2 && grid.layouts[0].x === 0 && (
        <MoveOnMount move={grid.move} />
      )}
      <output>{grid.layouts.map(({ i, x }) => `${i}=${x}`).join(',')}</output>
    </>
  );
}

test('a child layout effect edits the latest controlled layout', () => {
  render(<LayoutEffectGrid />);
  fireEvent.click(screen.getByRole('button', { name: 'Add card' }));
  expect(screen.getByRole('status')).toHaveTextContent('a=1,b=2');
});

function LocalEffectGrid({ cols }: { cols: number }) {
  const grid = useBoardGrid({ cols, defaultLayouts: [{ i: 'a' }, { i: 'b' }] });
  return (
    <>
      {cols === 1 && grid.layouts[0].y === 0 && (
        <MoveOnMount move={grid.move} vertical />
      )}
      <output>{grid.layouts.map(({ x, y }) => `${x}/${y}`).join(',')}</output>
    </>
  );
}

test('a child layout effect uses the reflowed local grid after a column change', () => {
  const { rerender } = render(<LocalEffectGrid cols={2} />);
  expect(screen.getByRole('status')).toHaveTextContent('0/0,1/0');
  rerender(<LocalEffectGrid cols={1} />);
  expect(screen.getByRole('status')).toHaveTextContent('0/2,0/0');
});

test('batched toolbar commands build on the previous edit', () => {
  const { result } = renderHook(() => useBoardGrid({ defaultLayouts: [tile] }));
  act(() => {
    result.current.move('a', 2, 0);
    result.current.resize('a', 1, 1);
  });
  expect(result.current.layouts[0]).toMatchObject({ h: 2, w: 2, x: 2 });
});

test('a controlled owner receives cumulative commands from one toolbar event', () => {
  const { result } = renderHook(() => {
    const [layouts, onChange] = useState<LayoutItem[]>([tile]);
    return useBoardGrid({ layouts, onChange });
  });
  act(() => {
    result.current.move('a', 2, 0);
    result.current.resize('a', 1, 1);
  });
  expect(result.current.layouts[0]).toMatchObject({ h: 2, w: 2, x: 2 });
  act(() => {
    result.current.setLayouts([tile, { children: [], i: 'group', x: 4 }]);
    result.current.transfer('a', { to: ['group'] });
  });
  expect(result.current.layouts).toMatchObject([
    { children: [tile], i: 'group' },
  ]);
});

test('a rejected controlled batch is discarded before the next event', () => {
  const layouts = [tile];
  const onChange = rs.fn();
  const { result } = renderHook(() => useBoardGrid({ layouts, onChange }));
  act(() => {
    result.current.move('a', 2, 0);
  });
  act(() => {
    result.current.resize('a', 1, 1);
  });
  expect(onChange).toHaveBeenLastCalledWith([{ ...tile, h: 2, w: 2 }]);
  expect(result.current.layouts).toEqual(layouts);
});

test('a controlled hook without a writer cannot send or receive transfers', () => {
  const { result } = renderHook(() => useBoardGrid({ layouts: [tile] }));
  const onChange = rs.fn();
  render(
    <>
      <BoardGrid
        {...result.current.gridProps}
        group="locked"
        transferGroup="pair"
      />
      <BoardGrid
        cols={4}
        group="editable"
        layouts={[{ i: 'b' }]}
        onChange={onChange}
        transferGroup="pair"
      />
    </>,
  );
  const locked = measure('locked');
  measure('editable');
  expect(locked.querySelector('button')).toBeNull();
  const hit = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => locked,
  });
  try {
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Переместить b' }),
      pointer(50),
    );
    fireEvent.pointerMove(window, pointer(180));
    expect(locked).toHaveAttribute('data-board-drop', 'blocked');
    fireEvent.pointerUp(window, pointer(180));
    expect(onChange).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-board-card]')).toHaveLength(2);
  } finally {
    if (hit) Object.defineProperty(document, 'elementFromPoint', hit);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});

function InlineGrid() {
  const { gridProps, interaction, layouts } = useBoardGrid({
    compactor: (items) => items,
    constrainPosition: (position) => position,
    defaultLayouts: [tile],
  });
  return (
    <section data-preview={interaction?.item.x} data-x={layouts[0].x}>
      <BoardGrid {...gridProps} />
    </section>
  );
}

test('live hook state does not cancel its own gesture with inline constraints', () => {
  const { container } = render(<InlineGrid />);
  const button = screen.getByRole('button', { name: 'Переместить a' });
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  expect(container.firstElementChild).toHaveAttribute('data-preview', '1');
  fireEvent.click(button);
  expect(container.firstElementChild).toHaveAttribute('data-x', '1');
  expect(container.firstElementChild).not.toHaveAttribute('data-preview');
});

test('catalog items share the root slot cycle and group headers route to the child grid', () => {
  const onDrop = rs.fn();
  render(
    <BoardGrid
      cols={5}
      dropConfig={{ item: { i: 'incoming' } }}
      itemsPerRow={2}
      layouts={[{ children: [], h: 2, i: 'group', w: 3 }]}
      onChange={rs.fn()}
      onDrop={onDrop}
      rows={3}
    />,
  );
  const root = measure();
  measure('group');
  external(root, 'drop', 320);
  expect(onDrop.mock.calls[0][0]).toMatchObject({
    item: { w: 2, x: 3 },
    path: [],
  });
  external(screen.getByText('Группа'), 'drop', 50);
  expect(onDrop.mock.calls[1][0]).toMatchObject({
    item: { w: 1, x: 0 },
    path: ['group'],
  });
});

test('a separate nested catalog drops independently and clears the outer preview', () => {
  const innerChange = rs.fn();
  const outerChange = rs.fn();
  const dropConfig = { item: { i: 'new' } };
  render(
    <BoardGrid
      dropConfig={dropConfig}
      layouts={[tile]}
      onChange={outerChange}
      renderItem={() => (
        <BoardGrid
          dropConfig={dropConfig}
          group="separate"
          onChange={innerChange}
        />
      )}
    />,
  );
  const outer = measure();
  const inner = measure('separate');
  external(outer, 'dragover');
  expect(outer).toHaveAttribute('data-board-drop', 'allowed');
  external(inner, 'dragover');
  expect(outer).not.toHaveAttribute('data-board-drop');
  external(inner, 'drop');
  expect(outerChange).not.toHaveBeenCalled();
  expect(innerChange).toHaveBeenCalledTimes(1);
  expect(outer.querySelector('[data-board-placeholder]')).toBeNull();
});

test('custom positioning and resize glyphs leave the accessible button in control', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid
      layouts={[tile]}
      onChange={onChange}
      positionStrategy={(item) => ({ zIndex: item.w })}
      renderResizeHandle={(side, item) => (
        <span>
          {item.i}-{side}
        </span>
      )}
      styleless
    />,
  );
  const button = screen.getByRole('button', {
    name: 'Изменить размер a справа',
  });
  expect(button).toHaveTextContent('a-e');
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  expect(button.parentElement?.style.zIndex).toBe('2');
  fireEvent.keyDown(button, { key: 'Enter' });
  expect(onChange.mock.calls[0][0][0].w).toBe(2);
});

test('a horizontal group can compact into a row the dragged card has left', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid
      cols={4}
      compactType="horizontal"
      layouts={[tile, { ...tile, children: [], i: 'g', w: 2, x: 1 }]}
      onChange={onChange}
      rows={2}
    />,
  );
  const handle = screen.getByRole('button', { name: 'Переместить a' });
  for (const key of ['Enter', 'ArrowDown', 'Enter'])
    fireEvent.keyDown(handle, { key });
  expect(onChange.mock.calls[0][0]).toMatchObject([
    { x: 0, y: 1 },
    { x: 0, y: 0 },
  ]);
});

for (const [name, release, expected] of [
  ['drag events use the receiving cell within a single source step', 480, 1],
  ['a new release point selects the final receiving cell', 530, 2],
  [
    'a changed constraint cannot silently redirect the preview on release',
    480,
    null,
  ],
] as const) {
  test(name, () => {
    const onDrag = rs.fn();
    const onChange = rs.fn();
    const send = rs.fn();
    const stop = rs.fn();
    let redirect = false;
    render(
      <>
        <BoardGrid
          cols={2}
          group="from"
          layouts={[tile]}
          onChange={send}
          onDrag={onDrag}
          onDragStop={stop}
          transferGroup="pair"
        />
        <BoardGrid
          cols={8}
          constrainPosition={(p) => (redirect ? { ...p, x: 0 } : p)}
          group="to"
          onChange={onChange}
          transferGroup="pair"
        />
      </>,
    );
    measure('from');
    const to = measure('to');
    rs.mocked(to.getBoundingClientRect).mockReturnValue(
      new DOMRect(400, 0, 400, 200),
    );
    const hit = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => to,
    });
    try {
      fireEvent.pointerDown(
        screen.getByRole('button', { name: 'Переместить a' }),
        pointer(20),
      );
      fireEvent.pointerMove(window, pointer(430));
      fireEvent.pointerMove(window, pointer(480));
      redirect = expected === null;
      fireEvent.pointerUp(window, pointer(release));
    } finally {
      if (hit) Object.defineProperty(document, 'elementFromPoint', hit);
      else Reflect.deleteProperty(document, 'elementFromPoint');
    }
    expect(onDrag.mock.calls.map(([event]) => event.item.x)).toEqual([0, 1]);
    if (expected === null) {
      expect(send).not.toHaveBeenCalled();
      expect(onChange).not.toHaveBeenCalled();
      expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
      return;
    }
    expect(onChange.mock.calls[0][0][0].x).toBe(expected);
    expect(send).toHaveBeenCalledExactlyOnceWith([]);
  });
}
