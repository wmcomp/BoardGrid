import { expect, rs, test } from '@rstest/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  BoardDragHandle,
  BoardGrid,
  type BoardGridProps,
} from '../src/components/BoardGrid';

const tile = { h: 1, i: 'a', w: 1, x: 0, y: 0 };

function start(input: 'keyboard' | 'pointer', resize: boolean) {
  const button = screen.getByRole('button', {
    name: resize ? 'Изменить размер a справа' : 'Переместить a',
  });
  const grid = button.closest('[data-board-grid]');
  if (!grid) throw new Error('Missing grid');
  grid.getBoundingClientRect = () => new DOMRect(0, 0, 400, 200);
  const point = {
    button: 0,
    clientX: 150,
    clientY: 50,
    isPrimary: true,
    pointerId: 1,
  };
  if (input === 'keyboard') {
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(button, { key: 'ArrowRight' });
    return () => fireEvent.keyDown(button, { key: 'Enter' });
  }
  fireEvent.pointerDown(button, { ...point, clientX: 50 });
  fireEvent.pointerMove(window, point);
  return () => fireEvent.pointerUp(window, point);
}

for (const input of ['keyboard', 'pointer'] as const) {
  test(`${input} cancels when a custom handle unmounts without a blur or pointer cancellation`, async () => {
    const onChange = rs.fn();
    const stop = rs.fn();
    const board = (visible: boolean) => (
      <BoardGrid
        cols={4}
        customHandle
        layouts={[tile]}
        onChange={onChange}
        onDragStop={stop}
        renderItem={() => visible && <BoardDragHandle />}
        rows={2}
      />
    );
    const { container, rerender } = render(board(true));
    const release = start(input, false);
    const card = container.querySelector('[data-board-card]');
    expect(card).toHaveStyle({ '--board-card-position-x': '1' });
    await act(async () => rerender(board(false)));
    expect(card).not.toHaveAttribute('data-board-active');
    expect(card).toHaveStyle({ '--board-card-position-x': '0' });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
    rerender(board(true));
    if (input === 'pointer') release();
    const handle = screen.getByRole('button', { name: 'Переместить a' });
    fireEvent.click(handle);
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(handle, { key: 'Escape' });
    expect(onChange).not.toHaveBeenCalled();
  });

  test(`${input} rechecks a stable callback on confirmation`, () => {
    const onChange = rs.fn();
    const stop = rs.fn();
    let allowed = true;
    render(
      <BoardGrid
        cols={4}
        constrainPosition={(point) => (allowed ? point : null)}
        layouts={[tile]}
        onChange={onChange}
        onDragStop={stop}
        rows={2}
      />,
    );
    const release = start(input, false);
    allowed = false;
    release();
    expect(onChange).not.toHaveBeenCalled();
    expect(stop.mock.calls[0][0]).toMatchObject({
      cancelled: true,
      item: tile,
    });
  });

  for (const resize of [false, true]) {
    test(`${input} ${resize ? 'resize' : 'drag'} cancels a pending edit rejected by a replacement constraint`, () => {
      const stop = rs.fn();
      const onChange = rs.fn();
      const props: BoardGridProps = {
        cols: 4,
        constrainPosition: (p) => p,
        constrainSize: (s) => s,
        layouts: [tile],
        onChange,
        onDragStop: stop,
        onResizeStop: stop,
        rows: 2,
      };
      const { rerender, container } = render(<BoardGrid {...props} />);
      const release = start(input, resize);
      const card = container.querySelector('[data-board-card]');
      const field = resize ? '--board-card-width' : '--board-card-position-x';
      expect(card).toHaveStyle({ [field]: resize ? '2' : '1' });
      const reject = resize
        ? { constrainSize: () => null }
        : { constrainPosition: () => null };
      rerender(<BoardGrid {...props} {...reject} />);
      expect(card).not.toHaveAttribute('data-board-active');
      expect(card).toHaveStyle({ [field]: resize ? '1' : '0' });
      expect(stop).toHaveBeenCalledTimes(1);
      expect(stop.mock.calls[0][0]).toMatchObject({
        cancelled: true,
        item: tile,
        mode: input,
      });
      if (input === 'pointer') release();
      expect(onChange).not.toHaveBeenCalled();
    });
  }

  test(`${input} preserves the requested offset across equivalent callbacks`, () => {
    const onChange = rs.fn();
    const props: BoardGridProps = {
      cols: 4,
      layouts: [tile],
      onChange,
      rows: 2,
    };
    // The original step requests x=1 but displays x=2. Replaying x=2 would
    // apply the custom constraint twice and incorrectly cancel the gesture.
    const grid = () => (
      <BoardGrid
        {...props}
        constrainPosition={({ x, y }) => ({ x: x + 1, y })}
      />
    );
    const { rerender } = render(grid());
    const release = start(input, false);
    rerender(grid());
    release();
    expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...tile, x: 2 }]);
  });
}

test('disabling the fieldset cancels the pending keyboard edit even without blur', async () => {
  const onChange = rs.fn();
  const stop = rs.fn();
  const { container } = render(
    <fieldset>
      <BoardGrid layouts={[tile]} onChange={onChange} onDragStop={stop} />
    </fieldset>,
  );
  const release = start('keyboard', false);
  const fieldset = container.querySelector('fieldset');
  if (!fieldset) throw new Error('Missing fieldset');
  await act(async () => {
    fieldset.disabled = true;
  });
  fieldset.disabled = false;
  expect(stop).toHaveBeenCalledTimes(1);
  expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
  release();
  expect(onChange).not.toHaveBeenCalled();
});

test('a skipped resize frame retains the latest requested offset for validation', () => {
  const onChange = rs.fn();
  const onResize = rs.fn();
  const stop = rs.fn();
  const props: BoardGridProps = {
    cols: 4,
    layouts: [tile],
    onChange,
    onResize,
    onResizeStop: stop,
    rows: 2,
  };
  const { rerender } = render(
    <BoardGrid {...props} constrainSize={({ h }) => ({ h, w: 2 })} />,
  );
  start('pointer', true);
  const point = { clientX: 250, clientY: 50, pointerId: 1 };
  fireEvent.pointerMove(window, point);
  expect(onResize).toHaveBeenCalledTimes(1);
  rerender(
    <BoardGrid
      {...props}
      constrainSize={(size) => (size.w > 2 ? null : size)}
    />,
  );
  fireEvent.pointerUp(window, point);
  expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
  expect(onChange).not.toHaveBeenCalled();
});

test('new packing inside a resized group cancels a stale preview even when the root box is unchanged', () => {
  const stop = rs.fn();
  const onChange = rs.fn();
  const props: BoardGridProps = {
    cols: 4,
    layouts: [{ ...tile, children: [{ ...tile, i: 'child' }] }],
    onChange,
    onResizeStop: stop,
    rows: 2,
  };
  const { rerender } = render(
    <BoardGrid {...props} compactor={(items) => items} />,
  );
  const release = start('pointer', true);
  rerender(
    <BoardGrid
      {...props}
      compactor={(items, { cols }) =>
        items.map((item) =>
          item.i === 'child' ? { ...item, x: cols - item.w } : item,
        )
      }
    />,
  );
  release();
  expect(stop).toHaveBeenCalledTimes(1);
  expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
  expect(onChange).not.toHaveBeenCalled();
});
