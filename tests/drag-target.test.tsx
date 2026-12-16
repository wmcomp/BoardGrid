import { expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
  type BoardGridProps,
} from '../src/components/BoardGrid';

const card = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
const point = (clientX: number, clientY = 50) => ({
  button: 0,
  clientX,
  clientY,
  isPrimary: true,
  pointerId: 1,
});

function board(props: BoardGridProps) {
  const onChange = rs.fn();
  const onDragStart = rs.fn();
  const onDragStop = rs.fn();
  const view = (next: BoardGridProps) => (
    <BoardGrid
      cols={4}
      layouts={[card]}
      onChange={onChange}
      onDragStart={onDragStart}
      onDragStop={onDragStop}
      rows={2}
      {...props}
      {...next}
    />
  );
  const { container, rerender } = render(view({}));
  for (const grid of Array.from(
    container.querySelectorAll('[data-board-grid]'),
  ))
    grid.getBoundingClientRect = () => new DOMRect(0, 0, 400, 200);
  return {
    onChange,
    onDragStart,
    onDragStop,
    update: (next: BoardGridProps) => rerender(view(next)),
  };
}

function drag(target: Element, distance = 100) {
  fireEvent.pointerDown(target, point(50));
  fireEvent.pointerMove(window, point(50 + distance));
  fireEvent.pointerUp(window, point(50 + distance));
}

test('selectors match descendants within one card and give cancellation priority', () => {
  const click = rs.fn();
  const { onChange, onDragStart } = board({
    dragCancel: '.tools, .blocked',
    dragHandle: '.grip, [data-move]',
    renderItem: () => (
      <>
        <header data-move="">
          <span>Drag here</span>
          <div className="tools">
            <span className="grip">Tools</span>
          </div>
          <input aria-label="Search" />
          <button onClick={click} type="button">
            <span>Open</span>
          </button>
        </header>
        <span>Outside</span>
      </>
    ),
  });
  for (const text of ['Tools', 'Open', 'Outside']) drag(screen.getByText(text));
  drag(screen.getByRole('textbox'));
  drag(screen.getByRole('button', { name: 'Переместить a' }));
  expect(onDragStart).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Open'), { detail: 1 });
  expect(click).toHaveBeenCalledTimes(1);
  drag(screen.getByText('Drag here'));
  expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...card, x: 1 }]);
});

test('labels and ARIA controls inside handles stay interactive unless selected explicitly', () => {
  const { onDragStart, update } = board({
    dragHandle: 'header',
    renderItem: () => (
      <header>
        <label htmlFor="search">
          <span>Search</span>
        </label>
        <input id="search" />
        {(['button', 'link'] as const).map((role) => (
          <span key={role} role={role} tabIndex={0}>
            <span>{role}</span>
          </span>
        ))}
      </header>
    ),
  });
  const controls = ['Search', 'button', 'link'].map((text) =>
    screen.getByText(text),
  );
  for (const control of controls) drag(control);
  expect(onDragStart).not.toHaveBeenCalled();
  const selector = 'label, [role="button"], [role="link"]';
  update({ dragHandle: selector, dragCancel: selector });
  for (const control of controls) drag(control);
  expect(onDragStart).not.toHaveBeenCalled();
  update({ dragHandle: selector });
  for (const control of controls) drag(control);
  expect(onDragStart).toHaveBeenCalledTimes(3);
});

test('dragCancel alone enables the remaining card and respects widget vetoes', () => {
  const { onChange, onDragStart } = board({
    children: (
      <BoardCard
        layout={card}
        onPointerDown={(event) => {
          if (event.shiftKey) event.preventDefault();
        }}
      >
        <span>Content</span>
        <div className="tools">
          <span>Disabled</span>
        </div>
      </BoardCard>
    ),
    dragCancel: '.tools',
  });
  const content = screen.getByText('Content');
  drag(screen.getByText('Disabled'));
  fireEvent.pointerDown(content, { ...point(50), shiftKey: true });
  fireEvent.pointerUp(window, point(150));
  expect(onDragStart).not.toHaveBeenCalled();
  drag(content);
  expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...card, x: 1 }]);
});

test('gesture eligibility changes cancel the pending move and invalid selectors fail closed', () => {
  const { onChange, onDragStop, update } = board({
    dragHandle: 'header',
    renderItem: () => <header>Grip</header>,
  });
  const grip = screen.getByText('Grip');
  fireEvent.pointerDown(grip, point(50));
  fireEvent.pointerMove(window, point(150));
  update({ dragCancel: 'header' });
  fireEvent.pointerUp(window, point(150));
  expect(onDragStop.mock.calls[0][0]).toMatchObject({ cancelled: true });
  for (const next of [
    { dragCancel: '[' },
    { dragHandle: '[' },
    { layouts: [{ ...card, static: true }] },
    { layouts: [{ ...card, isDraggable: false }] },
    { readOnly: true },
  ]) {
    update(next);
    drag(grip);
  }
  expect(onDragStop).toHaveBeenCalledTimes(1);
  expect(onChange).not.toHaveBeenCalled();
});

test('a nested grid owns its card events, even when the child cannot move', () => {
  const child = { ...card, i: 'child' };
  const group = { ...card, children: [child], w: 2 };
  const { onChange, onDragStart, update } = board({
    dragHandle: '[data-board-card]',
    layouts: [{ ...group, children: [{ ...child, static: true }] }],
    renderItem: () => <span>Inside</span>,
  });
  drag(screen.getByText('Inside'));
  expect(onDragStart).not.toHaveBeenCalled();
  update({ layouts: [group] });
  drag(screen.getByText('Inside'), 200);
  expect(onChange).toHaveBeenCalledExactlyOnceWith([
    { ...group, children: [{ ...child, x: 1 }] },
  ]);
});

test('a selector button keeps taps below the threshold and ignores the click after dragging', () => {
  const click = rs.fn();
  const { onChange, onDragStart } = board({
    dragHandle: '.grip',
    dragThreshold: 100,
    renderItem: () => (
      <button className="grip" onClick={click} type="button">
        Move
      </button>
    ),
  });
  const target = screen.getByRole('button', { name: 'Move' });
  fireEvent.pointerDown(target, point(50));
  fireEvent.pointerMove(window, point(130, 110));
  fireEvent.pointerUp(target, point(130, 110));
  fireEvent.click(target, { detail: 1 });
  expect(click).toHaveBeenCalledTimes(1);
  expect(onDragStart).not.toHaveBeenCalled();
  drag(target, 101);
  fireEvent.click(target, { detail: 1 });
  expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...card, x: 1 }]);
  expect(click).toHaveBeenCalledTimes(1);
  fireEvent.click(target, { detail: 0 });
  expect(click).toHaveBeenCalledTimes(2);
});

test('a selected area takes over touch capture and owns the drag across replaced descendants', () => {
  const { onChange } = board({
    dragHandle: 'header',
    renderItem: (item) => (
      <header>{item.x ? <strong>Moving</strong> : <span>Grip</span>}</header>
    ),
  });
  const header = screen.getByRole('banner');
  const target = screen.getByText('Grip');
  const touch = (x: number) => ({ ...point(x), pointerType: 'touch' });
  header.setPointerCapture = rs.fn();
  header.hasPointerCapture = () => true;
  header.releasePointerCapture = rs.fn();
  fireEvent.pointerDown(target, touch(50));
  expect(fireEvent.dragStart(target)).toBe(false);
  expect(header.setPointerCapture).not.toHaveBeenCalled();
  fireEvent.pointerMove(window, touch(75));
  expect(header.setPointerCapture).toHaveBeenCalledWith(1);
  fireEvent.lostPointerCapture(target, touch(75));
  fireEvent.pointerMove(window, touch(150));
  expect(screen.getByText('Moving')).toBeInTheDocument();
  fireEvent.pointerUp(window, touch(150));
  expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...card, x: 1 }]);
  expect(header.releasePointerCapture).toHaveBeenCalledWith(1);
  expect(fireEvent.dragStart(screen.getByText('Grip'))).toBe(true);
});

test('an open shadow root exposes the original target and a portal cannot drag its React parent', () => {
  const { onChange, onDragStart } = board({
    dragCancel: '.tools',
    dragHandle: '.grip',
    renderItem: () => (
      <div className="grip">
        <div data-testid="host" />
        {createPortal(<div className="grip">Portal</div>, document.body)}
      </div>
    ),
  });
  const root = screen.getByTestId('host').attachShadow({ mode: 'open' });
  const tools = document.createElement('span');
  tools.className = 'tools';
  const label = document.createElement('span');
  root.append(tools, label);
  drag(screen.getByText('Portal'));
  drag(tools);
  expect(onDragStart).not.toHaveBeenCalled();
  drag(label);
  expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...card, x: 1 }]);
});

test('pointer selectors apply to BoardDragHandle while its click and keyboard controls remain available', () => {
  const { onChange, onDragStart, update } = board({
    customHandle: true,
    dragHandle: 'header',
    renderItem: () => (
      <header>
        <BoardDragHandle>
          <span>Grip</span>
        </BoardDragHandle>
      </header>
    ),
  });
  drag(screen.getByText('Grip'));
  expect(onChange).toHaveBeenCalledExactlyOnceWith([{ ...card, x: 1 }]);
  update({ dragCancel: 'button' });
  drag(screen.getByText('Grip'));
  update({ dragHandle: '.other' });
  drag(screen.getByText('Grip'));
  expect(onDragStart).toHaveBeenCalledTimes(1);
  const button = screen.getByRole('button', { name: 'Переместить a' });
  drag(button, 0);
  fireEvent.click(button, { detail: 1 });
  expect(button).toHaveAttribute('aria-pressed', 'true');
  for (const key of ['ArrowDown', 'Enter']) fireEvent.keyDown(button, { key });
  expect(onChange).toHaveBeenLastCalledWith([{ ...card, y: 1 }]);
});

test('dragThreshold also applies to custom handles, leaving keyboard and resize independent', () => {
  const { onChange, onDragStart, update } = board({
    customHandle: true,
    dragThreshold: 0,
    renderItem: () => <BoardDragHandle />,
  });
  const button = screen.getByRole('button', { name: 'Переместить a' });
  drag(button, 0);
  expect(onDragStart).not.toHaveBeenCalled();
  drag(button, 1);
  expect(onDragStart).toHaveBeenCalledTimes(1);
  update({ dragThreshold: 200 });
  drag(button);
  expect(onDragStart).toHaveBeenCalledTimes(1);
  update({ dragCancel: 'button', dragThreshold: 200 });
  drag(screen.getByRole('button', { name: 'Изменить размер a справа' }));
  expect(onChange).toHaveBeenLastCalledWith([{ ...card, w: 2 }]);
  for (const key of ['Enter', 'ArrowRight', 'Enter'])
    fireEvent.keyDown(button, { key });
  expect(onChange).toHaveBeenLastCalledWith([{ ...card, x: 1 }]);
});

test('rejects invalid drag thresholds', () => {
  for (const dragThreshold of [-1, Infinity, NaN])
    expect(() => render(<BoardGrid dragThreshold={dragThreshold} />)).toThrow(
      /dragThreshold/,
    );
});
