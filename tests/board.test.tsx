import { afterEach, describe, expect, rs, test } from '@rstest/core';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
  type LayoutItem,
} from '../src/components/BoardGrid';

afterEach(() => {
  rs.restoreAllMocks();
});

const card = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
const point = (clientX: number, clientY = 50, pointerId = 1) => ({
  button: 0,
  clientX,
  clientY,
  isPrimary: true,
  pointerId,
});

function dragHandle(id = 'a') {
  return screen.getByRole('button', { name: `Переместить ${id}` });
}

function resizeHandle(id = 'a', direction = 'снизу справа') {
  return screen.getByRole('button', {
    name: `Изменить размер ${id} ${direction}`,
  });
}

function clickAt(handle: HTMLElement, x: number, y = 50) {
  fireEvent.pointerDown(handle, point(x, y));
  fireEvent.pointerUp(handle, point(x, y));
  fireEvent.click(handle, { ...point(x, y), detail: 1 });
}

function pressKeys(handle: HTMLElement, ...keys: string[]) {
  for (const key of keys) fireEvent.keyDown(handle, { key });
}

function cardY(id: string) {
  return document
    .querySelector<HTMLElement>(`[data-board-card="${id}"]`)
    ?.style.getPropertyValue('--board-card-position-y');
}

// jsdom has PointerEvent but no layout or hit testing.
function measure(group = '', width = 400, height = 200, left = 0) {
  const element = document.querySelector<HTMLElement>(
    `[data-board-grid="${group}"]`,
  );
  if (!element) throw new Error(`Grid not found: ${group}`);
  rs.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(left, 0, width, height),
  );
  return element;
}

// A 490px scrollport at the end of a grid with 90px rows and a 10px gap.
function measureScrolledGrid() {
  const grid = measure();
  const rows = () => Number(grid.style.getPropertyValue('--board-rows'));
  const reserved = () =>
    Number.parseFloat(grid.parentElement?.style.minHeight ?? '') || 0;
  let scrollTop = rows() * 100 - 500;
  rs.mocked(grid.getBoundingClientRect).mockImplementation(() => {
    const height = rows() * 100 - 10;
    // The browser clamps scrollTop if the page becomes shorter.
    scrollTop = Math.min(scrollTop, Math.max(height, reserved()) - 490);
    return new DOMRect(0, -scrollTop, 90, height);
  });
  return {
    reserved,
    rows,
    scrollBy: (dy: number) => {
      scrollTop += dy;
    },
  };
}

function growingGrid(fraction = 1, leftAfterGrowth = 0, cols = 4) {
  const onChange = rs.fn();
  render(<BoardGrid cols={cols} layouts={[card]} onChange={onChange} />);
  const grid = measure();
  const port = grid.parentElement;
  if (!port) throw new Error('Missing scrollport');
  port.style.overflow = 'auto';
  const rows = () => Number(grid.style.getPropertyValue('--board-rows'));
  const width = () => port.clientWidth * fraction;
  const height = () => (rows() * width()) / cols;
  const full = cols * 100;
  Object.defineProperties(port, {
    clientHeight: { value: 160 },
    clientWidth: { get: () => (rows() > 1 ? full - 17 : full) },
    offsetWidth: { value: full },
    scrollHeight: { get: () => Math.max(160, height()) },
  });
  rs.mocked(grid.getBoundingClientRect).mockImplementation(
    () =>
      new DOMRect(
        rows() > 1 ? leftAfterGrowth : 0,
        -port.scrollTop,
        width(),
        height(),
      ),
  );
  return { grid, onChange, port };
}

function dropOn(target: Element, x: number, y: number) {
  const original = Object.getOwnPropertyDescriptor(
    document,
    'elementFromPoint',
  );
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => target,
  });
  try {
    fireEvent.pointerUp(window, point(x, y));
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
}

function beginDrag() {
  const onChange = rs.fn();
  render(<BoardGrid cols={4} layouts={[card]} onChange={onChange} rows={2} />);
  measure();
  const handle = dragHandle();
  const element = handle.closest<HTMLElement>('[data-board-card]');
  const x = () => element?.style.getPropertyValue('--board-card-position-x');
  fireEvent.pointerDown(handle, point(50));
  fireEvent.pointerMove(window, point(150));
  expect(x()).toBe('1');
  expect(onChange).not.toHaveBeenCalled();
  return { handle, onChange, x };
}

function ignoreListenerSignal() {
  const add = window.addEventListener.bind(window);
  rs.spyOn(window, 'addEventListener').mockImplementation(
    (type, listener, options) => {
      add(
        type,
        listener,
        typeof options === 'object'
          ? { ...options, signal: undefined }
          : options,
      );
    },
  );
}

describe('pointer interaction', () => {
  test('removes cancelled listeners before pointer reuse without native signal support', () => {
    ignoreListenerSignal();
    const { handle, onChange } = beginDrag();
    pressKeys(handle, 'Escape');
    fireEvent.pointerUp(window, point(150));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(handle, point(50));
    fireEvent.pointerUp(window, point(250));
    fireEvent.pointerUp(window, point(350));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 2 }]);
  });

  test('starts edge scrolling only after intentional pointer movement', () => {
    const onChange = rs.fn();
    render(<BoardGrid cols={4} layouts={[card]} onChange={onChange} />);
    const grid = measure();
    const port = grid.parentElement;
    if (!port) throw new Error('Missing grid wrapper');
    port.style.overflowY = 'auto';
    Object.defineProperties(port, {
      clientHeight: { value: 200 },
      scrollHeight: { value: 400 },
    });
    rs.spyOn(port, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 200),
    );
    rs.mocked(grid.getBoundingClientRect).mockImplementation(
      () => new DOMRect(0, 180 - port.scrollTop, 400, 100),
    );
    let frame: FrameRequestCallback | undefined;
    rs.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frame = callback;
      return 1;
    });
    const handle = dragHandle();
    fireEvent.pointerDown(handle, point(50, 196));
    for (const x of [50, 51, 55]) fireEvent.pointerMove(window, point(x, 196));
    expect(frame).toBeUndefined();
    fireEvent.pointerUp(window, point(51, 196));
    fireEvent.click(handle, { detail: 1 });
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(handle, 'Escape');

    fireEvent.pointerDown(handle, point(50, 196));
    fireEvent.pointerMove(window, point(56, 196));
    act(() => {
      for (let i = 0; i < 6; i++) frame?.(0);
    });
    expect(port.scrollTop).toBeGreaterThan(50);
    expect(cardY('a')).toBe('1');
    fireEvent.pointerUp(window, point(56, 196));
    expect(onChange).toHaveBeenCalledWith([{ ...card, y: 1 }]);
  });

  test('continues dragging after a new callback and cancels on new data', () => {
    const first = rs.fn();
    const current = rs.fn();
    const layouts = [card];
    const { rerender } = render(
      <BoardGrid cols={4} layouts={layouts} onChange={first} />,
    );
    measure('', 400, 100);
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(150));
    rerender(<BoardGrid cols={4} layouts={layouts} onChange={current} />);
    fireEvent.pointerUp(window, point(250));
    expect(first).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledWith([{ ...card, x: 2 }]);

    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(150));
    rerender(
      <BoardGrid cols={4} layouts={[{ ...card, y: 2 }]} onChange={current} />,
    );
    expect(cardY('a')).toBe('2');
    fireEvent.pointerUp(window, point(250));
    expect(current).toHaveBeenCalledTimes(1);
  });

  test('keeps equivalent inputs and never commits stale payloads', () => {
    const onChange = rs.fn();
    const payload = { children: 'Current' };
    const board = (data = payload) => (
      <BoardGrid layouts={[{ ...card, payload: data }]} onChange={onChange} />
    );
    const { rerender } = render(board());
    const handle = dragHandle();
    pressKeys(handle, 'Enter');
    rerender(board());
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    pressKeys(handle, 'Enter');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(handle, 'Enter', 'ArrowDown');
    rerender(board());
    expect(cardY('a')).toBe('1');
    rerender(board({ children: 'Updated' }));
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(cardY('a')).toBe('0');
    expect(screen.getByText('Updated')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  test('cancels a pointer gesture when row height changes', () => {
    const props = { layouts: [card], onChange: rs.fn() };
    const { rerender } = render(<BoardGrid {...props} rowHeight={100} />);
    measure('', 400, 100);
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(50, 150));
    expect(cardY('a')).toBe('1');
    rerender(<BoardGrid {...props} rowHeight={200} />);
    expect(cardY('a')).toBe('0');
    fireEvent.pointerUp(window, point(50, 150));
    expect(props.onChange).not.toHaveBeenCalled();
  });

  for (const event of ['pointermove', 'pointerup']) {
    test(`cancels on ${event} if the container width changed without a render`, () => {
      const { handle, onChange, x } = beginDrag();
      const grid = handle.closest<HTMLElement>('[data-board-grid]');
      if (!grid) throw new Error('Missing grid');
      rs.mocked(grid.getBoundingClientRect).mockReturnValue(
        new DOMRect(0, 0, 1000, 200),
      );
      if (event === 'pointermove') {
        fireEvent.pointerMove(window, point(151));
        expect(x()).toBe('0');
      }
      fireEvent.pointerUp(window, point(151));
      expect(x()).toBe('0');
      expect(onChange).not.toHaveBeenCalled();
    });
  }

  for (const resize of [false, true]) {
    const action = resize ? 'resize' : 'move';
    const start = () => (resize ? resizeHandle('a', 'снизу') : dragHandle());
    const result = (dy: number) =>
      resize ? { ...card, h: 1 + dy } : { ...card, y: dy };

    test(`keeps the visible ${action} on release after a scrollbar appears`, () => {
      const { grid, onChange } = growingGrid();
      fireEvent.pointerDown(start(), point(50, 20));
      // 148px is below the second step at 100px, but above it at 95.75px.
      fireEvent.pointerMove(window, point(50, 168));
      expect(grid.getBoundingClientRect().width).toBe(383);
      expect(grid.style.getPropertyValue('--board-rows')).toBe('2');
      fireEvent.pointerUp(window, point(50, 168));
      expect(onChange).toHaveBeenCalledWith([result(1)]);
    });

    test(`continues a ${action} at the new step after a scrollbar appears`, () => {
      const { grid, onChange } = growingGrid();
      fireEvent.pointerDown(start(), point(50, 20));
      fireEvent.pointerMove(window, point(50, 85));
      expect(grid.style.getPropertyValue('--board-rows')).toBe('2');
      fireEvent.pointerMove(window, point(50, 167));
      expect(grid.style.getPropertyValue('--board-rows')).toBe('3');
      fireEvent.pointerUp(window, point(50, 167));
      expect(onChange).toHaveBeenCalledWith([result(2)]);
    });

    test(`previews a ${action} during manual scrolling without a pointermove`, () => {
      const onChange = rs.fn();
      render(
        <BoardGrid cols={4} layouts={[card]} onChange={onChange} rows={8} />,
      );
      const grid = measure();
      const port = grid.parentElement;
      if (!port) throw new Error('Missing scrollport');
      rs.mocked(grid.getBoundingClientRect).mockImplementation(
        () => new DOMRect(0, -port.scrollTop, 800, 800),
      );
      const handle = start();
      const frame = handle.closest<HTMLElement>('[data-board-card]');
      const value = () =>
        frame?.style.getPropertyValue(
          resize ? '--board-card-height' : '--board-card-position-y',
        );
      fireEvent.pointerDown(handle, point(50));
      fireEvent.pointerMove(window, point(50, 150));
      expect(value()).toBe(resize ? '2' : '1');
      port.scrollTop = 200;
      fireEvent.scroll(port);
      expect(value()).toBe(resize ? '4' : '3');
      expect(onChange).not.toHaveBeenCalled();
      fireEvent.pointerUp(window, point(50, 150));
      expect(onChange).toHaveBeenCalledWith([result(3)]);
    });
  }

  test('a scrollbar does not mask an external resize during preview growth', () => {
    const { grid, onChange } = growingGrid();
    fireEvent.pointerDown(dragHandle(), point(50, 20));
    fireEvent.pointerMove(window, point(50, 85));
    expect(cardY('a')).toBe('1');
    rs.mocked(grid.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 0, 300, 150),
    );
    fireEvent.pointerUp(window, point(50, 85));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('ignores a left scrollbar shift but keeps later pointer and scroll movement', () => {
    const { port, onChange } = growingGrid(1, 17);
    const handle = dragHandle();
    const frame = handle.closest<HTMLElement>('[data-board-card]');
    const x = () => frame?.style.getPropertyValue('--board-card-position-x');
    fireEvent.pointerDown(handle, point(50, 20));
    fireEvent.pointerMove(window, point(105, 85));
    expect(x()).toBe('1');
    port.scrollTop = 30;
    fireEvent.scroll(port);
    expect(x()).toBe('1');
    fireEvent.pointerMove(window, point(205, 145));
    expect(x()).toBe('2');
    expect(cardY('a')).toBe('2');
    fireEvent.pointerUp(window, point(205, 145));
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 2, y: 2 }]);
  });

  test('preserves an exact half-cell crossing when the new step is fractional', () => {
    const { onChange } = growingGrid(1, 0, 3);
    const handle = dragHandle();
    const frame = handle.closest<HTMLElement>('[data-board-card]');
    fireEvent.pointerDown(handle, point(70, 20));
    fireEvent.pointerMove(window, point(120, 85));
    expect(frame?.style.getPropertyValue('--board-card-position-x')).toBe('1');
    fireEvent.pointerUp(window, point(120, 85));
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 1, y: 1 }]);
  });

  test('vertical centering during growth does not add a row on release', () => {
    const onChange = rs.fn();
    render(<BoardGrid cols={4} layouts={[card]} onChange={onChange} />);
    const grid = measure();
    rs.mocked(grid.getBoundingClientRect).mockImplementation(() => {
      const height = Number(grid.style.getPropertyValue('--board-rows')) * 100;
      return new DOMRect(0, (400 - height) / 2, 400, height);
    });
    fireEvent.pointerDown(dragHandle(), point(50, 170));
    fireEvent.pointerMove(window, point(50, 270));
    expect(cardY('a')).toBe('1');
    fireEvent.pointerUp(window, point(50, 270));
    expect(onChange).toHaveBeenCalledWith([{ ...card, y: 1 }]);
  });

  test('a percentage-width grid can shrink with its scrollbar only once', () => {
    const { grid, onChange } = growingGrid(0.9);
    fireEvent.pointerDown(dragHandle(), point(50, 20));
    fireEvent.pointerMove(window, point(50, 85));
    fireEvent.pointerMove(window, point(50, 86));
    expect(cardY('a')).toBe('1');
    const { width, height } = grid.getBoundingClientRect();
    expect(width).toBeCloseTo(344.7);
    rs.mocked(grid.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 0, width - 1, height),
    );
    fireEvent.pointerUp(window, point(50, 86));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('previews and commits a vertical swap without adding rows', () => {
    const onChange = rs.fn();
    const below = { ...card, h: 2, i: 'b', y: 1 };
    render(<BoardGrid cols={1} layouts={[card, below]} onChange={onChange} />);
    const grid = measure('', 100, 300);
    const handle = dragHandle();
    fireEvent.pointerDown(handle, point(50));
    fireEvent.pointerMove(window, point(50, 150));
    expect(grid.style.getPropertyValue('--board-rows')).toBe('3');
    expect(cardY('a')).toBe('2');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, point(50, 150));
    expect(onChange).toHaveBeenCalledWith([
      { ...card, y: 2 },
      { ...below, y: 0 },
    ]);
  });

  test('continues below a swap and reverses direction within the same drag', () => {
    const onChange = rs.fn();
    const top = { ...card, h: 4 };
    const below = { ...top, i: 'b', y: 4 };
    render(
      <BoardGrid
        cols={1}
        gap={10}
        layouts={[top, below]}
        onChange={onChange}
      />,
    );
    const grid = measure('', 90, 790);
    fireEvent.pointerDown(dragHandle(), point(45, 20));
    for (const y of [1, 4, 5, 7, 5, 0, 6]) {
      fireEvent.pointerMove(window, point(45, 20 + y * 100));
      expect(cardY('a')).toBe(String(y ? Math.max(4, y) : 0));
      expect(cardY('b')).toBe(y ? '0' : '4');
      expect(grid.style.getPropertyValue('--board-rows')).toBe(
        String(Math.max(8, y + 4)),
      );
    }
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, point(45, 620));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([
      { ...top, y: 6 },
      { ...below, y: 0 },
    ]);
  });

  test('moves the bottom card past the original board edge on the first drag', () => {
    const onChange = rs.fn();
    const bottom = { ...card, i: 'b', y: 1 };
    render(<BoardGrid cols={1} layouts={[card, bottom]} onChange={onChange} />);
    const grid = measure('', 100, 200);
    fireEvent.pointerDown(dragHandle('b'), point(50, 150));
    fireEvent.pointerMove(window, point(50, 250));
    expect(cardY('b')).toBe('2');
    expect(grid.style.getPropertyValue('--board-rows')).toBe('3');
    fireEvent.pointerUp(window, point(50, 250));
    expect(onChange).toHaveBeenCalledWith([card, { ...bottom, y: 2 }]);
  });

  test('keeps the row under the pointer when dragging up at the bottom of a scrolled page', () => {
    const top = { ...card, h: 4 };
    const bottom = { ...top, i: 'b', y: 6 };
    const onChange = rs.fn();
    const { rerender } = render(
      <BoardGrid
        cols={1}
        gap={10}
        layouts={[top, bottom]}
        onChange={onChange}
      />,
    );
    const { rows, reserved } = measureScrolledGrid();
    fireEvent.pointerDown(dragHandle('b'), point(45, 130));
    fireEvent.pointerMove(window, point(45, 65));
    expect(cardY('b')).toBe('5');
    fireEvent.pointerMove(window, point(45, 55));
    fireEvent.pointerUp(window, point(45, 55));
    const result = [top, { ...bottom, y: 5 }];
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(result);
    expect(reserved()).toBe(0);
    rerender(
      <BoardGrid cols={1} gap={10} layouts={result} onChange={onChange} />,
    );
    expect(rows()).toBe(9);
    fireEvent.pointerDown(dragHandle('b'), point(45, 130));
    fireEvent.pointerMove(window, point(45, 55));
    fireEvent.pointerUp(window, point(45, 55));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith([top, { ...bottom, y: 4 }]);
  });

  test('tracks real scrolling into a growing preview without jumping on reversal', () => {
    const bottom = { ...card, h: 4, y: 6 };
    const onChange = rs.fn();
    render(
      <BoardGrid cols={1} gap={10} layouts={[bottom]} onChange={onChange} />,
    );
    const { rows, reserved, scrollBy } = measureScrolledGrid();
    fireEvent.pointerDown(dragHandle(), point(45, 130));
    fireEvent.pointerMove(window, point(45, 330));
    expect(rows()).toBe(12);
    scrollBy(200);
    fireEvent.pointerMove(window, point(45, 130));
    expect(cardY('a')).toBe('8');
    fireEvent.pointerMove(window, point(45, 55));
    expect(cardY('a')).toBe('7');
    fireEvent.pointerUp(window, point(45, 55));
    expect(onChange).toHaveBeenCalledWith([{ ...bottom, y: 7 }]);
    expect(reserved()).toBe(0);
  });

  test('previews only the active pointer and commits the final coordinates once', () => {
    const { handle, onChange, x } = beginDrag();
    fireEvent.pointerMove(window, point(350, 50, 2));
    fireEvent.pointerUp(window, point(350, 50, 2));
    fireEvent.pointerCancel(handle, point(350, 50, 2));
    expect(x()).toBe('1');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, point(250, 150));
    fireEvent.pointerUp(window, point(350, 150));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 2, y: 1 }]);
    expect(x()).toBe('0'); // Controlled grid, the parent still supplies the initial layout.
  });

  test('ignores the click generated after a pointer drag', () => {
    const { handle, onChange } = beginDrag();
    fireEvent.pointerUp(window, point(150));
    fireEvent.click(handle, { ...point(150), detail: 1 });
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).toHaveBeenCalledTimes(1);

    pressKeys(handle, 'Enter', 'ArrowDown');
    fireEvent.click(handle, { ...point(50, 150), detail: 1 });
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).toHaveBeenLastCalledWith([{ ...card, y: 1 }]);
  });

  test('does not toggle when a short drag ends before reaching the next cell', () => {
    const onChange = rs.fn();
    render(
      <BoardGrid cols={4} layouts={[card]} onChange={onChange} rows={2} />,
    );
    measure();
    const handle = dragHandle();
    fireEvent.pointerDown(handle, point(50));
    const idle = handle.innerHTML;
    fireEvent.pointerMove(window, point(55));
    expect(handle.innerHTML).toBe(idle);
    fireEvent.pointerMove(window, point(80));
    const moving = handle.innerHTML;
    expect(moving).not.toBe(idle);
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.pointerUp(window, point(80));
    fireEvent.click(handle, { ...point(80), detail: 1 });
    expect(handle.innerHTML).toBe(idle);
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    pressKeys(handle, 'Enter');
    expect(handle.innerHTML).toBe(moving);
    pressKeys(handle, 'Escape');
    expect(handle.innerHTML).toBe(idle);
    expect(onChange).not.toHaveBeenCalled();
  });

  for (const [edge, release] of [
    ['left', point(-10)],
    ['right', point(450)],
    ['top', point(350, -10)],
    ['bottom', point(350, 250)],
  ] as const) {
    test(`keeps the last preview when released beyond the ${edge} edge`, () => {
      const { onChange } = beginDrag();
      fireEvent.pointerUp(window, release);
      fireEvent.pointerUp(window, point(250));
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith([{ ...card, x: 1 }]);
    });
  }

  test('commits the clamped preview even when the pointer stays outside', () => {
    const { onChange, x } = beginDrag();
    fireEvent.pointerMove(window, point(480, 280));
    expect(x()).toBe('3');
    expect(cardY('a')).toBe('1');
    fireEvent.pointerUp(window, point(480, 280));
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 3, y: 1 }]);
  });

  test('does not invent a move when the pointer ends outside without a preview', () => {
    const onChange = rs.fn();
    render(
      <BoardGrid cols={4} layouts={[card]} onChange={onChange} rows={2} />,
    );
    measure();
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerUp(window, point(450));
    expect(onChange).not.toHaveBeenCalled();
  });

  const cancellations: Record<string, (handle: HTMLElement) => void> = {
    blur: () => fireEvent.blur(window),
    Escape: () => fireEvent.keyDown(window, { key: 'Escape' }),
    lostpointercapture: (handle) =>
      fireEvent.lostPointerCapture(handle, point(150)),
    pointercancel: (handle) => fireEvent.pointerCancel(handle, point(150)),
  };
  for (const [reason, cancel] of Object.entries(cancellations)) {
    test(`discards preview and stops tracking after ${reason}`, () => {
      const { handle, onChange, x } = beginDrag();
      cancel(handle);
      fireEvent.pointerMove(window, point(250));
      fireEvent.pointerUp(window, point(250));
      expect(x()).toBe('0');
      expect(onChange).not.toHaveBeenCalled();
    });
  }

  test('a lost mouse capture without a matching release cancels the preview', async () => {
    const { handle, onChange, x } = beginDrag();
    fireEvent.lostPointerCapture(handle, {
      ...point(150),
      buttons: 0,
      pointerType: 'mouse',
    });
    await waitFor(() => expect(x()).toBe('0'));
    fireEvent.pointerUp(window, point(150));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('shows the first resize preview even when the card starts at maxW', () => {
    const onChange = rs.fn();
    const renderItem = rs.fn(() => null);
    render(
      <BoardGrid
        cols={4}
        layouts={[{ ...card, maxW: 1 }]}
        onChange={onChange}
        renderItem={renderItem}
      />,
    );
    const grid = measure('', 400, 100);
    const handle = resizeHandle('a', 'справа');
    fireEvent.pointerDown(handle, point(99));
    fireEvent.pointerMove(window, point(199));
    expect(grid.parentElement?.style.minHeight).toBe('100px');
    renderItem.mockClear();
    fireEvent.pointerMove(window, point(299));
    expect(renderItem).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, point(299));
    expect(grid.parentElement?.style.minHeight).toBe('');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('skips identical resize previews at maxW and follows the pointer back', () => {
    const onChange = rs.fn();
    const renderItem = rs.fn(() => null);
    const item = { ...card, maxW: 3 };
    render(
      <BoardGrid
        cols={6}
        layouts={[item]}
        onChange={onChange}
        renderItem={renderItem}
        rows={2}
      />,
    );
    measure('', 600);
    const handle = resizeHandle('a', 'справа');
    const style = handle.closest<HTMLElement>('[data-board-card]')?.style;
    fireEvent.pointerDown(handle, point(99));
    fireEvent.pointerMove(window, point(299));
    expect(style?.getPropertyValue('--board-card-width')).toBe('3');
    renderItem.mockClear();
    for (const x of [399, 499, 599]) fireEvent.pointerMove(window, point(x));
    expect(renderItem).not.toHaveBeenCalled();
    fireEvent.pointerMove(window, point(199));
    expect(style?.getPropertyValue('--board-card-width')).toBe('2');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, point(199));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...item, w: 2 }]);
  });

  test('a corner at maxW still updates displaced cards when height changes', () => {
    const onChange = rs.fn();
    const item = { ...card, maxH: 3, maxW: 2 };
    const neighbor = { ...card, i: 'b', x: 1 };
    render(
      <BoardGrid
        cols={5}
        layouts={[item, neighbor]}
        onChange={onChange}
        rows={4}
      />,
    );
    measure('', 500, 400);
    fireEvent.pointerDown(resizeHandle(), point(99, 99));
    fireEvent.pointerMove(window, point(199, 99));
    expect(cardY('b')).toBe('1');
    fireEvent.pointerMove(window, point(399, 299));
    expect(cardY('b')).toBe('3');
    fireEvent.pointerMove(window, point(499, 399));
    expect(cardY('b')).toBe('3');
    fireEvent.pointerUp(window, point(599, 199));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([
      { ...item, h: 2, w: 2 },
      { ...neighbor, y: 2 },
    ]);
  });

  test('reserves scroll space at maxH and releases it on cancellation', () => {
    const onChange = rs.fn();
    const renderItem = rs.fn(() => null);
    render(
      <BoardGrid
        cols={4}
        layouts={[{ ...card, maxH: 2 }]}
        onChange={onChange}
        renderItem={renderItem}
      />,
    );
    const grid = measure('', 400, 100);
    const handle = resizeHandle('a', 'снизу');
    fireEvent.pointerDown(handle, point(50, 99));
    fireEvent.pointerMove(window, point(50, 199));
    expect(grid.style.getPropertyValue('--board-rows')).toBe('2');
    rs.mocked(grid.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 0, 400, 200),
    );
    fireEvent.pointerMove(window, point(50, 299));
    expect(grid.parentElement?.style.minHeight).toBe('200px');
    renderItem.mockClear();
    fireEvent.pointerMove(window, point(50, 399));
    expect(renderItem).not.toHaveBeenCalled();
    fireEvent.pointerCancel(handle, point(50, 399));
    expect(grid.parentElement?.style.minHeight).toBe('');
    expect(grid.style.getPropertyValue('--board-rows')).toBe('1');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('resizes beyond the grid with a gap and grows an unbounded board', () => {
    const onChange = rs.fn();
    render(
      <BoardGrid cols={4} gap={10} layouts={[card]} onChange={onChange} />,
    );
    const grid = measure('', 390, 90);
    const handle = resizeHandle();
    fireEvent.pointerDown(handle, point(85, 85));
    fireEvent.pointerMove(window, point(600, 325));
    expect(grid.style.getPropertyValue('--board-rows')).toBe('3');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, point(600, 325));
    fireEvent.click(handle, { ...point(600, 325), detail: 1 });
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...card, h: 3, w: 4 }]);
  });
});

describe('keyboard resizing', () => {
  test('previews both dimensions and commits once on a second click', () => {
    const onChange = rs.fn();
    render(
      <BoardGrid cols={3} layouts={[card]} onChange={onChange} rows={3} />,
    );
    measure('', 300, 300);
    const handle = resizeHandle();
    const style = handle.closest<HTMLElement>('[data-board-card]')?.style;
    pressKeys(handle, 'ArrowRight');
    expect(style?.getPropertyValue('--board-card-width')).toBe('1');
    clickAt(handle, 90, 90);
    expect(screen.getByRole('button', { pressed: true })).toBe(handle);
    expect(handle.querySelector('svg')).not.toBeNull();
    pressKeys(handle, 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown');
    expect(style?.getPropertyValue('--board-card-width')).toBe('3');
    expect(style?.getPropertyValue('--board-card-height')).toBe('3');
    pressKeys(handle, 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp');
    expect(onChange).not.toHaveBeenCalled();
    clickAt(handle, 190, 190);
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...card, h: 2, w: 2 }]);
  });

  test('restores displaced cards without rerendering unrelated widgets', () => {
    const onChange = rs.fn();
    const below = { ...card, i: 'b', y: 1 };
    const widget = rs.fn(() => <span>Выручка</span>);
    const side = { ...card, component: widget, i: 'c', x: 1 };
    render(<BoardGrid layouts={[card, below, side]} onChange={onChange} />);
    expect(widget).toHaveBeenCalledTimes(1);
    const handle = resizeHandle('a', 'снизу');
    pressKeys(handle, ' ', 'ArrowDown', 'ArrowDown');
    expect(cardY('b')).toBe('3');
    pressKeys(handle, 'ArrowUp');
    expect(cardY('b')).toBe('2');
    pressKeys(handle, 'Escape');
    expect(cardY('b')).toBe('1');
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).not.toHaveBeenCalled();
    expect(widget).toHaveBeenCalledTimes(1);
  });

  test('keeps the preview until a click switches to a displaced card', () => {
    const onChange = rs.fn();
    const below = { ...card, i: 'b', y: 1 };
    render(<BoardGrid layouts={[card, below]} onChange={onChange} />);
    const resize = resizeHandle('a', 'снизу');
    const move = dragHandle('b');
    pressKeys(resize, 'Enter', 'ArrowDown');
    // Cancel pointerdown so blur cannot move the target before the click.
    expect(fireEvent.pointerDown(move, point(50, 250))).toBe(false);
    expect(resize).toHaveFocus();
    expect(cardY('b')).toBe('2');
    fireEvent.pointerUp(window, point(50, 250));
    fireEvent.click(move, { detail: 1 });
    expect(screen.getByRole('button', { pressed: true })).toBe(move);
    expect(move).toHaveFocus();
    expect(cardY('b')).toBe('1');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(move, 'ArrowRight', 'Enter');
    expect(onChange).toHaveBeenCalledWith([card, { ...below, x: 1 }]);
  });

  test('switches between resizing and moving without committing the previous preview', () => {
    const onChange = rs.fn();
    render(<BoardGrid layouts={[card]} onChange={onChange} />);
    const resize = resizeHandle();
    const move = dragHandle();
    pressKeys(resize, 'Enter', 'ArrowRight');
    clickAt(move, 150);
    expect(screen.getByRole('button', { pressed: true })).toBe(move);
    pressKeys(move, 'ArrowDown');
    expect(cardY('a')).toBe('1');
    clickAt(resize, 90, 190);
    expect(screen.getByRole('button', { pressed: true })).toBe(resize);
    expect(cardY('a')).toBe('0');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(resize, 'ArrowDown', 'Enter');
    expect(onChange).toHaveBeenCalledWith([{ ...card, h: 2 }]);
  });

  test('reverses at the top and left edges with the opposite corner fixed', () => {
    const onChange = rs.fn();
    const start = { ...card, x: 2, y: 2 };
    render(<BoardGrid layouts={[start]} onChange={onChange} />);
    const handle = resizeHandle('a', 'сверху слева');
    pressKeys(handle, 'Enter', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp');
    expect(cardY('a')).toBe('0');
    pressKeys(handle, 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(handle, 'Enter');
    expect(onChange).toHaveBeenCalledWith([
      { ...card, h: 2, w: 2, x: 1, y: 1 },
    ]);
  });
});

describe('keyboard moves', () => {
  test('previews steps only while pressed and commits them together on Enter', () => {
    const onChange = rs.fn();
    render(<BoardGrid layouts={[card]} onChange={onChange} />);
    const handle = dragHandle();
    handle.focus();
    const grip = handle.innerHTML;
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    pressKeys(handle, 'ArrowDown');
    expect(cardY('a')).toBe('0');
    pressKeys(handle, 'Enter');
    fireEvent.keyDown(handle, { key: 'Enter', repeat: true });
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    expect(handle.innerHTML).not.toBe(grip);
    pressKeys(handle, 'ArrowDown', 'ArrowDown');
    expect(cardY('a')).toBe('2');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(handle, 'Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...card, y: 2 }]);
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(handle.innerHTML).toBe(grip);
    expect(handle).toHaveFocus();
  });

  test('restores both cards on Escape after a swap started with Space', () => {
    const onChange = rs.fn();
    const below = { ...card, i: 'b', y: 1 };
    render(<BoardGrid layouts={[card, below]} onChange={onChange} />);
    const handle = dragHandle();
    pressKeys(handle, ' ', 'ArrowDown');
    expect(cardY('a')).toBe('1');
    expect(cardY('b')).toBe('0');
    pressKeys(handle, 'Escape');
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(cardY('a')).toBe('0');
    expect(cardY('b')).toBe('1');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('discards the preview if focus leaves the handle', () => {
    const onChange = rs.fn();
    render(<BoardGrid layouts={[card]} onChange={onChange} />);
    const handle = dragHandle();
    fireEvent.click(handle);
    expect(handle).toHaveFocus();
    pressKeys(handle, 'ArrowDown');
    expect(cardY('a')).toBe('1');
    fireEvent.blur(handle);
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(cardY('a')).toBe('0');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('starts and confirms a keyboard move by clicking the same button', () => {
    const onChange = rs.fn();
    render(
      <BoardGrid cols={4} layouts={[card]} onChange={onChange} rows={2} />,
    );
    measure();
    const handle = dragHandle();
    clickAt(handle, 50);
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    pressKeys(handle, 'ArrowRight');
    expect(onChange).not.toHaveBeenCalled();
    clickAt(handle, 150);
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 1 }]);
  });

  test('does not emit a change after returning to the original position', () => {
    const onChange = rs.fn();
    const below = { ...card, i: 'b', y: 1 };
    render(
      <BoardGrid layouts={[card, below]} onChange={onChange} verticalCompact />,
    );
    const handle = dragHandle();
    pressKeys(handle, 'Enter', 'ArrowRight');
    expect(cardY('b')).toBe('0');
    pressKeys(handle, 'ArrowLeft');
    expect(cardY('b')).toBe('1');
    pressKeys(handle, 'Enter');
    expect(handle).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('stops at the original board edge even after a swap with a taller card', () => {
    const onChange = rs.fn();
    const bounded = { ...card, isBounded: true };
    const below = { ...card, h: 2, i: 'b', y: 1 };
    render(
      <BoardGrid cols={2} layouts={[bounded, below]} onChange={onChange} />,
    );
    const handle = dragHandle();
    pressKeys(handle, 'Enter', 'ArrowDown');
    expect(cardY('a')).toBe('2');
    expect(cardY('b')).toBe('0');
    pressKeys(handle, 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowRight');
    expect(cardY('a')).toBe('1');
    expect(cardY('b')).toBe('1');
    pressKeys(handle, 'Enter');
    expect(onChange).toHaveBeenCalledWith([{ ...bounded, x: 1, y: 1 }, below]);
  });
});

for (const input of ['pointer', 'keyboard']) {
  function beginMove(layouts: LayoutItem[]) {
    const onChange = rs.fn();
    render(
      <BoardGrid cols={2} layouts={layouts} onChange={onChange} rows={3} />,
    );
    measure('', 200, 300);
    const handle = dragHandle();
    let pointer = point(50);
    if (input === 'keyboard') pressKeys(handle, 'Enter');
    else fireEvent.pointerDown(handle, pointer);

    function move(key: string, x: number, y: number) {
      pointer = point(50 + x * 100, 50 + y * 100);
      if (input === 'keyboard') pressKeys(handle, key);
      else fireEvent.pointerMove(window, pointer);
    }

    function finish() {
      expect(onChange).not.toHaveBeenCalled();
      if (input === 'keyboard') pressKeys(handle, 'Enter');
      else fireEvent.pointerUp(window, pointer);
      expect(onChange).toHaveBeenCalledTimes(1);
      return onChange.mock.calls[0][0];
    }

    const rows = () => layouts.map(({ i }) => Number(cardY(i)));
    return { finish, move, rows };
  }

  test(`${input} restores displaced cards when leaving their column`, () => {
    const b = { ...card, i: 'b', y: 1 };
    const c = { ...card, i: 'c', y: 2 };
    const { finish, move, rows } = beginMove([card, b, c]);
    move('ArrowDown', 0, 1);
    expect(rows()).toEqual([1, 0, 2]);
    move('ArrowDown', 0, 2);
    expect(rows()).toEqual([2, 0, 1]);
    move('ArrowRight', 1, 2);
    expect(rows()).toEqual([2, 1, 2]);
    move('ArrowLeft', 0, 2);
    expect(rows()).toEqual([2, 0, 1]);
    move('ArrowUp', 0, 1);
    expect(rows()).toEqual([1, 0, 2]);
    move('ArrowRight', 1, 1);
    expect(rows()).toEqual([1, 1, 2]);
    expect(finish()).toEqual([{ ...card, x: 1, y: 1 }, b, c]);
  });

  test(`${input} keeps a group in place when moving past it`, () => {
    const group = { ...card, children: [], i: 'group', y: 1 };
    const { finish, move, rows } = beginMove([card, group]);
    move('ArrowDown', 0, 1);
    expect(rows()).toEqual([0, 1]);
    move('ArrowDown', 0, 2);
    expect(rows()).toEqual([2, 1]);
    expect(finish()).toEqual([{ ...card, y: 2 }, group]);
  });

  test(`${input} follows the requested cell when turning after a swap`, () => {
    const below = { ...card, h: 2, i: 'b', y: 1 };
    const { finish, move, rows } = beginMove([card, below]);
    move('ArrowDown', 0, 1);
    expect(rows()).toEqual([2, 0]);
    move('ArrowRight', 1, 1);
    expect(rows()).toEqual([1, 1]);
    expect(finish()).toEqual([{ ...card, x: 1, y: 1 }, below]);
  });
}

describe('card controls', () => {
  test('updates custom clicks and accessible labels on existing handles', () => {
    const previous = rs.fn();
    const current = rs.fn();
    const props = { layouts: [card], onChange: rs.fn() };
    const board = (label: string, onClick: () => void) => (
      <BoardGrid
        {...props}
        customHandle
        getItemLabel={() => label}
        renderItem={() => <BoardDragHandle onClick={onClick} />}
      />
    );
    const { rerender } = render(board('Заказы', previous));
    const move = dragHandle('Заказы');
    const resize = resizeHandle('Заказы');
    rerender(board('Заказы', current));
    fireEvent.click(move);
    expect(previous).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledTimes(1);
    rerender(board('Продажи', current));
    expect(move).toHaveFocus();
    expect(move).toHaveAccessibleName('Переместить Продажи');
    expect(resize).toHaveAccessibleName('Изменить размер Продажи снизу справа');
    pressKeys(move, 'Escape');
  });

  test('labels nested controls by name while keeping IDs for edits', () => {
    const onChange = rs.fn();
    const child = { ...card, title: 'Заказы' };
    const group = { children: [child], i: 'g', title: 'Продажи', w: 2 };
    render(
      <BoardGrid
        customHandle
        getItemLabel={({ title }) => String(title ?? ' ')}
        layouts={[group, { i: 'b' }]}
        onChange={onChange}
        renderItem={({ i }) =>
          i === 'b' ? (
            <BoardDragHandle aria-label="Своя подпись" />
          ) : (
            <BoardDragHandle />
          )
        }
      />,
    );
    expect(dragHandle('Продажи')).toBeInTheDocument();
    expect(resizeHandle('Продажи')).toBeInTheDocument();
    expect(resizeHandle('Заказы')).toBeInTheDocument();
    expect(resizeHandle('b')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Своя подпись' }),
    ).toBeInTheDocument();
    pressKeys(dragHandle('Заказы'), 'Enter', 'ArrowRight', 'Enter');
    expect(onChange.mock.calls[0][0][0]).toMatchObject({
      children: [{ i: 'a', x: 1 }],
      i: 'g',
    });
  });

  test('lets custom handles intercept keys and pointer starts', () => {
    const onChange = rs.fn();
    const onKey = rs.fn();
    const onPointer = rs.fn();
    render(
      <BoardGrid
        cols={4}
        customHandle
        layouts={[card]}
        onChange={onChange}
        renderItem={() => (
          <BoardDragHandle
            onKeyDown={(event) => {
              onKey(event.key);
              if (event.key === 'ArrowDown') event.preventDefault();
            }}
            onPointerDown={(event) => {
              onPointer(event.pointerId);
              if (event.shiftKey) event.preventDefault();
            }}
          />
        )}
      />,
    );
    measure('', 400, 100);
    const handle = dragHandle();
    fireEvent.pointerDown(handle, { ...point(50), shiftKey: true });
    fireEvent.pointerUp(window, point(150));
    expect(onPointer).toHaveBeenCalledWith(1);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(handle, point(50));
    fireEvent.pointerUp(window, point(150));
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 1 }]);
    pressKeys(
      handle,
      'Enter',
      'ArrowDown',
      'ArrowRight',
      'ArrowRight',
      'Enter',
    );
    expect(onKey).toHaveBeenCalledWith('ArrowDown');
    expect(onChange).toHaveBeenLastCalledWith([{ ...card, x: 2 }]);
  });

  test('toggles verticalCompact without emitting changes on render or an unchanged drop', () => {
    const onChange = rs.fn();
    const below = { ...card, i: 'b', y: 3 };
    const props = { cols: 1, gap: 10, layouts: [card, below], onChange };
    const { rerender } = render(<BoardGrid {...props} />);
    expect(cardY('b')).toBe('3');
    rerender(<BoardGrid {...props} verticalCompact />);
    expect(cardY('b')).toBe('1');
    const grid = measure('', 90, 190);
    expect(grid.style.getPropertyValue('--board-gap')).toBe('10px');
    fireEvent.pointerDown(dragHandle('b'), point(45, 130));
    fireEvent.pointerMove(window, point(45, 230));
    expect(cardY('b')).toBe('1');
    fireEvent.pointerUp(window, point(45, 230));
    pressKeys(dragHandle('b'), 'Enter', 'ArrowDown', 'Enter');
    rerender(<BoardGrid {...props} layouts={[below]} verticalCompact />);
    expect(cardY('b')).toBe('0');
    rerender(<BoardGrid {...props} verticalCompact={false} />);
    expect(cardY('b')).toBe('3');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(dragHandle('b'), 'Enter', 'ArrowDown', 'Enter');
    expect(onChange).toHaveBeenCalledWith([card, { ...below, y: 4 }]);
  });

  test('uses a custom keyboard handle without serializing a component or its payload', () => {
    const payload = { format: () => 'Выручка' };
    const component = ({ format }: typeof payload) => (
      <BoardDragHandle>{format()}</BoardDragHandle>
    );
    const onChange = rs.fn<(items: LayoutItem<typeof payload>[]) => void>();
    render(
      <BoardGrid
        customHandle
        layouts={[{ ...card, component, payload }]}
        onChange={onChange}
      />,
    );
    const handle = dragHandle();
    expect(handle.textContent).toBe('Выручка');
    pressKeys(handle, 'Enter', 'ArrowLeft', 'ArrowRight', 'Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    const [moved] = onChange.mock.calls[0][0];
    expect(moved.x).toBe(1);
    expect(moved.payload).toBe(payload);
    expect(moved.component).toBe(component);
  });

  test('honors static, per-card controls, readOnly and a missing onChange', () => {
    const layouts: LayoutItem[] = [
      { ...card, static: true },
      { ...card, i: 'b', isDraggable: false, resizeHandles: ['e'], x: 1 },
      { ...card, i: 'c', isResizable: false, x: 3 },
    ];
    const onChange = rs.fn();
    const { rerender } = render(
      <BoardGrid layouts={layouts} onChange={onChange} />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(2);
    dragHandle('c');
    pressKeys(resizeHandle('b', 'справа'), 'Enter', 'ArrowRight', 'Enter');
    expect(onChange).toHaveBeenCalledWith([
      layouts[0],
      { ...layouts[1], w: 2 },
      layouts[2],
    ]);
    rerender(<BoardGrid layouts={layouts} onChange={onChange} readOnly />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<BoardGrid layouts={layouts} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('groups and transfers', () => {
  const left = {
    children: [card],
    h: 2,
    i: 'left',
    title: 'Продажи',
    w: 2,
    x: 0,
    y: 0,
  };
  const right = { ...left, children: [], i: 'right', x: 2 };

  for (const event of ['pointermove', 'pointerup']) {
    test(`cancels on ${event} when a header changes the child grid height`, () => {
      const onChange = rs.fn();
      render(<BoardGrid cols={4} layouts={[left]} onChange={onChange} />);
      const grid = measure('left', 364, 182);
      fireEvent.pointerDown(dragHandle(), point(50, 20));
      fireEvent.pointerMove(window, point(50, 80));
      expect(cardY('a')).toBe('1');
      rs.mocked(grid.getBoundingClientRect).mockReturnValue(
        new DOMRect(0, -50, 364, 232),
      );
      if (event === 'pointermove') {
        fireEvent.pointerMove(window, point(51, 80));
        expect(cardY('a')).toBe('0');
      }
      fireEvent.pointerUp(window, point(51, 80));
      expect(cardY('a')).toBe('0');
      expect(onChange).not.toHaveBeenCalled();
    });
  }

  test('preserves keyboard preview inside a group across parent renders', () => {
    const props = { layouts: [left], onChange: rs.fn() };
    const { rerender } = render(<BoardGrid {...props} />);
    const handle = dragHandle();
    pressKeys(handle, 'Enter', 'ArrowDown');
    rerender(<BoardGrid {...props} />);
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    expect(cardY('a')).toBe('1');
    pressKeys(handle, 'Enter');
    expect(props.onChange).toHaveBeenCalledWith([
      { ...left, children: [{ ...card, y: 1 }] },
    ]);
  });

  for (const verticalCompact of [false, true]) {
    for (const nested of [false, true]) {
      test(`cancels a ${nested ? 'nested' : 'root'} drag when board columns change with verticalCompact=${verticalCompact}`, () => {
        const props = {
          layouts: nested ? [left] : [card],
          onChange: rs.fn(),
          verticalCompact,
        };
        const { rerender } = render(<BoardGrid {...props} cols={4} />);
        const root = measure('', 800);
        const grid = nested ? measure('left', 364) : root;
        const handle = dragHandle();
        const frame = handle.closest<HTMLElement>('[data-board-card]');
        const x = () =>
          frame?.style.getPropertyValue('--board-card-position-x');

        fireEvent.pointerDown(handle, point(50));
        fireEvent.pointerMove(window, point(170));
        expect(x()).toBe('1');

        // The group still has two columns, but the board doubled their pixel width.
        if (nested) {
          rs.mocked(grid.getBoundingClientRect).mockReturnValue(
            new DOMRect(0, 0, 764, 200),
          );
        }
        rerender(<BoardGrid {...props} cols={2} />);
        expect(x()).toBe('0');
        fireEvent.pointerMove(window, point(171));
        fireEvent.pointerUp(window, point(171));
        expect(props.onChange).not.toHaveBeenCalled();

        fireEvent.pointerDown(handle, point(50));
        fireEvent.pointerMove(window, point(170));
        expect(x()).toBe('0');
        fireEvent.pointerUp(window, point(320));
        expect(props.onChange).toHaveBeenCalledTimes(1);
      });
    }

    test(`cancels keyboard edits two groups deep when board rows change with verticalCompact=${verticalCompact}`, () => {
      const props = {
        layouts: [{ ...left, children: [left], i: 'outer' }],
        onChange: rs.fn(),
        verticalCompact,
      };
      const { rerender } = render(<BoardGrid {...props} rows={4} />);
      const handle = dragHandle();
      pressKeys(handle, 'Enter', 'ArrowRight');
      expect(handle).toHaveAttribute('aria-pressed', 'true');
      rerender(<BoardGrid {...props} rows={2} />);
      expect(handle).toHaveAttribute('aria-pressed', 'false');
      expect(props.onChange).not.toHaveBeenCalled();
    });

    for (const input of ['keyboard', 'pointer']) {
      test(`preserves nested ${input} moves with fresh layouts and verticalCompact=${verticalCompact}`, () => {
        const first = rs.fn();
        const current = rs.fn();
        const { rerender } = render(
          <BoardGrid
            layouts={[left]}
            onChange={first}
            verticalCompact={verticalCompact}
          />,
        );
        const handle = dragHandle();
        const element = handle.closest<HTMLElement>('[data-board-card]');
        const x = () =>
          element?.style.getPropertyValue('--board-card-position-x');
        measure('left', 200);
        if (input === 'keyboard') pressKeys(handle, 'Enter', 'ArrowRight');
        else {
          fireEvent.pointerDown(handle, point(50));
          fireEvent.pointerMove(window, point(150));
        }
        expect(x()).toBe('1');
        rerender(
          <BoardGrid
            layouts={[left]}
            onChange={current}
            verticalCompact={verticalCompact}
          />,
        );
        expect(x()).toBe('1');
        if (input === 'keyboard') {
          expect(handle).toHaveAttribute('aria-pressed', 'true');
          pressKeys(handle, 'Enter');
        } else fireEvent.pointerUp(window, point(150));
        expect(first).not.toHaveBeenCalled();
        expect(current).toHaveBeenCalledTimes(1);
        expect(current).toHaveBeenCalledWith([
          { ...left, children: [{ ...card, x: 1 }] },
        ]);
      });
    }
  }

  test('compaction ignores regenerated geometry but respects a new child array', () => {
    const onChange = rs.fn();
    const group = { ...left, children: [{ ...card, y: 1 }] };
    const board = (item = group) => (
      <BoardGrid layouts={[item]} onChange={onChange} verticalCompact />
    );
    const { rerender } = render(board());
    const handle = dragHandle('left');
    pressKeys(handle, 'Enter');
    rerender(board());
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    pressKeys(handle, 'Enter');
    expect(onChange).not.toHaveBeenCalled();

    const child = dragHandle();
    pressKeys(child, 'Enter', 'ArrowRight');
    rerender(board({ ...group, children: [...group.children] }));
    expect(child).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('cancels a drag when new coordinates compact to the same position', () => {
    const onChange = rs.fn();
    const board = (y: number) => (
      <BoardGrid
        layouts={[{ ...left, y }]}
        onChange={onChange}
        verticalCompact
      />
    );
    const { rerender } = render(board(0));
    measure('left', 200);
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(150));
    rerender(board(1));
    expect(cardY('left')).toBe('0');
    fireEvent.pointerUp(window, point(150));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('transfers within the same board after a new callback', () => {
    const layouts = [left, right];
    const first = rs.fn();
    const current = rs.fn();
    const { rerender } = render(
      <BoardGrid layouts={layouts} onChange={first} />,
    );
    measure('left', 200);
    const target = measure('right', 200, 200, 200);
    fireEvent.pointerDown(dragHandle(), point(50));
    rerender(<BoardGrid layouts={layouts} onChange={current} />);
    dropOn(target, 250, 50);
    expect(first).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledTimes(1);
    expect(current).toHaveBeenCalledWith([
      { ...left, children: [] },
      { ...right, children: [card] },
    ]);
  });

  test('previews a group filling the column a card just left', () => {
    const onChange = rs.fn();
    const group = { ...left, children: [] };
    render(
      <BoardGrid
        cols={4}
        layouts={[card, { ...group, y: 1 }]}
        onChange={onChange}
        verticalCompact
      />,
    );
    measure('', 400, 300);
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(250));
    expect(cardY('left')).toBe('0');
    fireEvent.pointerUp(window, point(250));
    expect(onChange).toHaveBeenCalledWith([{ ...card, x: 2 }, group]);
  });

  test('applies verticalCompact to initial positions and edits inside a group', () => {
    const onChange = rs.fn();
    const group = { ...left, children: [{ ...card, y: 1 }] };
    render(<BoardGrid layouts={[group]} onChange={onChange} verticalCompact />);
    expect(cardY('a')).toBe('0');
    pressKeys(dragHandle(), 'Enter', 'ArrowDown', 'Enter');
    expect(cardY('a')).toBe('0');
    expect(onChange).not.toHaveBeenCalled();
    pressKeys(dragHandle(), 'Enter', 'ArrowRight', 'Enter');
    expect(onChange).toHaveBeenCalledWith([
      { ...left, children: [{ ...card, x: 1 }] },
    ]);
  });

  for (const compact of ['source', 'target']) {
    test(`compacts only the ${compact} board when transferring a card`, () => {
      const source = rs.fn();
      const target = rs.fn();
      const below = { ...card, i: 'b', y: 1 };
      const props = { cols: 1, rows: 2, transferGroup: 'shared' };
      render(
        <>
          <BoardGrid
            {...props}
            group="from"
            layouts={[card, below]}
            onChange={source}
            verticalCompact={compact === 'source'}
          />
          <BoardGrid
            {...props}
            group="to"
            onChange={target}
            verticalCompact={compact === 'target'}
          />
        </>,
      );
      measure('from', 100);
      const destination = measure('to', 100, 200, 200);
      fireEvent.pointerDown(dragHandle(), point(50));
      dropOn(destination, 250, 150);
      expect(source).toHaveBeenCalledWith([
        compact === 'source' ? { ...below, y: 0 } : below,
      ]);
      expect(target).toHaveBeenCalledWith([
        compact === 'target' ? card : { ...card, y: 1 },
      ]);
    });
  }

  test('edits a nested grid in a standalone BoardCard and respects explicit children', () => {
    const onChangeLayout = rs.fn();
    const { rerender } = render(
      <BoardCard layout={left} onChangeLayout={onChangeLayout} />,
    );
    pressKeys(dragHandle(), 'Enter', 'ArrowRight', 'Enter');
    expect(onChangeLayout).toHaveBeenCalledWith({
      ...left,
      children: [{ ...card, x: 1 }],
    });
    rerender(
      <BoardCard
        layout={{ ...left, children: [{ ...card, y: 1 }] }}
        onChangeLayout={onChangeLayout}
        verticalCompact
      />,
    );
    expect(cardY('a')).toBe('0');
    rerender(<BoardCard layout={left}>Своя разметка</BoardCard>);
    expect(screen.getByText('Своя разметка')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('edits just the child in a titled group', () => {
    const onChange = rs.fn();
    render(<BoardGrid layouts={[left]} onChange={onChange} />);
    expect(screen.getByText('Продажи')).toBeInTheDocument();
    pressKeys(dragHandle(), 'Enter', 'ArrowDown', 'Enter');
    expect(onChange).toHaveBeenCalledWith([
      { ...left, children: [{ ...card, y: 1 }] },
    ]);
    expect(card.y).toBe(0);
  });

  test('moves a child between sibling groups in a single change', () => {
    const onChange = rs.fn();
    render(<BoardGrid layouts={[left, right]} onChange={onChange} />);
    measure('left', 200);
    const destination = measure('right', 200, 200, 200);
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(350, 150));
    dropOn(destination, 350, 150);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([
      { ...left, children: [] },
      { ...right, children: [{ ...card, x: 1, y: 1 }] },
    ]);
  });

  test('keeps the visible group in place when a hidden rearrangement would move it', () => {
    const onChange = rs.fn();
    const group = { ...right, children: [] };
    render(
      <BoardGrid
        cols={4}
        layouts={[card, group]}
        onChange={onChange}
        rows={2}
      />,
    );
    measure();
    fireEvent.pointerDown(dragHandle(), point(50));
    fireEvent.pointerMove(window, point(450));
    expect(
      dragHandle()
        .closest<HTMLElement>('[data-board-card]')
        ?.style.getPropertyValue('--board-card-position-x'),
    ).toBe('0');
    fireEvent.pointerUp(window, point(450));
    expect(onChange).not.toHaveBeenCalled();
  });

  for (const transferGroup of [undefined, 'shared']) {
    test(
      transferGroup
        ? 'transfers between explicitly linked boards'
        : 'isolates independent boards by default',
      () => {
        const source = rs.fn();
        const target = rs.fn();
        render(
          <>
            <BoardGrid
              cols={2}
              group="from"
              layouts={[card]}
              onChange={source}
              rows={2}
              transferGroup={transferGroup}
            />
            <BoardGrid
              cols={2}
              group="to"
              onChange={target}
              rows={2}
              transferGroup={transferGroup}
            />
          </>,
        );
        measure('from', 200);
        const destination = measure('to', 200, 200, 300);
        fireEvent.pointerDown(dragHandle(), point(50));
        fireEvent.pointerMove(window, point(150));
        dropOn(destination, 450, 50);
        if (transferGroup) {
          expect(source).toHaveBeenCalledWith([]);
          expect(target).toHaveBeenCalledWith([{ ...card, x: 1 }]);
        } else {
          expect(source).not.toHaveBeenCalled();
          expect(target).not.toHaveBeenCalled();
        }
      },
    );
  }
});

test('keeps the original card when the destination is occupied or has a duplicate ID', () => {
  const onChange = rs.fn();
  render(
    <BoardGrid
      cols={6}
      layouts={[
        { children: [card], h: 2, i: 'origin', w: 2 },
        { children: [{ ...card, i: 'other' }], h: 2, i: 'occupied', w: 2 },
        { children: [card], h: 2, i: 'duplicate', w: 2 },
      ]}
      onChange={onChange}
    />,
  );
  const origin = measure('origin', 200);
  const occupied = measure('occupied', 200, 200, 200);
  const duplicate = measure('duplicate', 200, 200, 400);
  const handle = origin.querySelector('button');
  if (!handle) throw new Error('No drag handle in origin');
  fireEvent.pointerDown(handle, point(50));
  dropOn(occupied, 250, 50);
  fireEvent.pointerDown(handle, point(50));
  dropOn(duplicate, 550, 50);
  expect(onChange).not.toHaveBeenCalled();
  expect(handle).toBeInTheDocument();
});

test('ignores a late pointerup after the board unmounts', () => {
  ignoreListenerSignal();
  const onChange = rs.fn();
  const { unmount } = render(
    <BoardGrid cols={4} layouts={[card]} onChange={onChange} rows={2} />,
  );
  measure();
  fireEvent.pointerDown(dragHandle(), point(50));
  fireEvent.pointerMove(window, point(150));
  unmount();
  fireEvent.pointerUp(window, point(250));
  expect(onChange).not.toHaveBeenCalled();
});
