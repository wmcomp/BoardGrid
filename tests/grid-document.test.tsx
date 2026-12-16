import { expect, onTestFinished, rs, test } from '@rstest/core';
import { fireEvent, render } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { BoardGrid } from '../src/components/BoardGrid';

function setup() {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const doc = frame.contentDocument;
  const view = doc?.defaultView;
  if (!doc || !view) throw new Error('Missing frame');
  const change = rs.fn();
  const stop = rs.fn();
  const { unmount } = render(
    createPortal(
      <BoardGrid
        cols={4}
        dropConfig={{ item: { i: 'external' } }}
        layouts={[
          { i: 'card' },
          { children: [], i: 'group', w: 2, x: 2, y: 0 },
        ]}
        onChange={change}
        onDragStop={stop}
        rows={2}
      />,
      doc.body,
    ),
  );
  onTestFinished(() => {
    unmount();
    frame.remove();
  });
  const handle = doc.querySelector<HTMLButtonElement>(
    '[data-board-card="card"] [data-board-drag]',
  );
  const grid = doc.querySelector('[data-board-grid]');
  const group = doc.querySelector('[data-board-grid="group"]');
  if (!handle || !grid || !group) throw new Error('Missing grid controls');
  grid.getBoundingClientRect = () => new DOMRect(0, 0, 400, 200);
  group.getBoundingClientRect = () => new DOMRect(200, 0, 200, 100);
  doc.elementFromPoint = (x) => (x >= 200 ? group : grid);
  return { change, group, handle, stop, view };
}

test('a portaled grid listens for pointer movement and hit-tests inside its frame', () => {
  const { change, group, handle, view } = setup();
  const point = {
    button: 0,
    clientX: 350,
    clientY: 50,
    isPrimary: true,
    pointerId: 1,
  };
  fireEvent.pointerDown(handle, { ...point, clientX: 50 });
  fireEvent.pointerMove(view, point);
  expect(group).toHaveAttribute('data-board-drop', 'allowed');
  fireEvent.pointerUp(view, point);
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0][0]).toMatchObject([
    { children: [{ i: 'card', x: 1 }], i: 'group' },
  ]);
});

test('Escape in a portaled grid cancels only its own document’s gesture', () => {
  const { change, handle, stop } = setup();
  fireEvent.keyDown(handle, { key: 'Enter' });
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(handle).toHaveAttribute('aria-pressed', 'true');
  fireEvent.keyDown(handle, { key: 'Escape' });
  expect(handle).toHaveAttribute('aria-pressed', 'false');
  expect(stop.mock.calls[0][0]).toMatchObject({ cancelled: true });
  expect(change).not.toHaveBeenCalled();
});

test('a portaled grid recognizes catalog targets from its own document', () => {
  const { change, group, view } = setup();
  for (const type of ['dragover', 'drop'])
    fireEvent(
      group,
      new view.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 50,
      }),
    );
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0][0][1]).toMatchObject({
    children: [{ i: 'external', x: 0 }],
    i: 'group',
  });
});
