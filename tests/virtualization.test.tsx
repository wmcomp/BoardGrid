import { afterEach, expect, rs, test } from '@rstest/core';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { createPortal } from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { BoardCard, BoardGrid } from '../src/components/BoardGrid';

const cards = Array.from({ length: 100 }, (_, y) => ({
  h: 1,
  i: String(y),
  w: 1,
  x: 0,
  y,
}));

afterEach(() => {
  rs.restoreAllMocks();
});

test('server markup reserves the full height with a deterministic initial window', () => {
  const html = renderToStaticMarkup(
    <BoardGrid layouts={cards} rowHeight={64} virtualize />,
  );
  expect(html).toContain('--board-rows:100');
  expect(html.match(/data-board-card="\d+"/g)).toHaveLength(3);
  expect(html).toContain('data-board-card="0"');
  expect(html).toContain('data-board-card="2"');
});

test('overscan accepts zero and rejects invalid row counts', () => {
  for (const overscan of [-1, 0.5, Infinity, Number.NaN])
    expect(() =>
      renderToStaticMarkup(<BoardGrid virtualize={{ overscan }} />),
    ).toThrow(/overscan/i);
});

test('explicit BoardCard children follow the window without becoming standalone cards', () => {
  const offscreen = cards[80];
  const board = (virtualize: boolean) => (
    <BoardGrid layouts={cards} virtualize={virtualize}>
      <BoardCard layout={cards[0]}>First</BoardCard>
      <BoardCard layout={offscreen}>Later</BoardCard>
    </BoardGrid>
  );
  const { rerender } = render(board(true));
  expect(screen.getByText('First')).toBeInTheDocument();
  expect(screen.queryByText('Later')).toBeNull();
  rerender(board(false));
  expect(screen.getByText('Later')).toBeInTheDocument();
});

test('scrolling renders only entering items and retains keys, focus and visible widget state', () => {
  let top = 0;
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, top, 600, 5000),
  );
  const renderItem = rs.fn(({ i }: { i: string }) => <input aria-label={i} />);
  const { container } = render(
    <BoardGrid
      layouts={cards}
      renderItem={renderItem}
      rowHeight={50}
      virtualize={{ overscan: 0 }}
    />,
  );
  const visible = container.querySelectorAll('[data-board-card]').length;
  expect(visible).toBe(Math.ceil(window.innerHeight / 50));
  const input = screen.getByLabelText('1');
  fireEvent.change(input, { target: { value: 'draft' } });
  renderItem.mockClear();
  top = -50;
  fireEvent.scroll(window);
  expect(renderItem).toHaveBeenCalledTimes(1);
  expect(renderItem.mock.calls[0][0].i).toBe(String(visible));
  expect(screen.getByLabelText('1')).toBe(input);
  expect(input).toHaveValue('draft');
  expect(screen.queryByLabelText('0')).toBeNull();
  input.focus();
  top = -3500;
  fireEvent.scroll(window);
  expect(input).toHaveFocus();
  expect(screen.getByLabelText('70')).toBeInTheDocument();
  fireEvent.focusOut(input);
  expect(screen.queryByLabelText('1')).toBeNull();
});

test('enabling virtualization preserves the visible draft and focus before the first measurement', () => {
  let top = -3500;
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, top, 600, 5000),
  );
  const board = (virtualize: boolean) => (
    <BoardGrid
      layouts={cards}
      renderItem={({ i }) => <input aria-label={i} />}
      rowHeight={50}
      virtualize={virtualize}
    />
  );
  const { rerender } = render(board(false));
  for (const i of ['70', '40']) {
    const input = screen.getByLabelText(i);
    input.focus();
    fireEvent.change(input, { target: { value: 'draft' } });
    rerender(board(true));
    expect(screen.getByLabelText(i)).toBe(input);
    expect(input).toHaveValue('draft');
    expect(input).toHaveFocus();
    expect(screen.queryByLabelText('0')).toBeNull();
    rerender(board(false));
    top = -2000;
  }
});

function mockTabFrame(view: Window & typeof globalThis) {
  const rect = new DOMRect(0, 0, 400, 100);
  rs.spyOn(view.HTMLElement.prototype, 'getClientRects').mockReturnValue(
    Object.assign([rect], { item: () => rect }),
  );
  let nextFrame: FrameRequestCallback | undefined;
  rs.spyOn(view, 'requestAnimationFrame').mockImplementation((callback) => {
    nextFrame = callback;
    return 1;
  });
  rs.spyOn(view, 'cancelAnimationFrame').mockImplementation(() => {
    nextFrame = undefined;
  });
  // Each batch may exhaust the frame budget on a busy test runner.
  return () => {
    for (let i = 0; nextFrame && i < 10; i++) {
      const callback = nextFrame;
      nextFrame = undefined;
      act(() => callback(i * 16));
    }
    expect(nextFrame).toBeUndefined();
  };
}

test('Tab reveals a newly mounted input only if native focus left it offscreen', () => {
  const runFrames = mockTabFrame(window);
  render(
    <BoardGrid
      layouts={cards}
      renderItem={({ i }) => <input aria-label={i} />}
      virtualize={{ overscan: 0 }}
    />,
  );
  const first = screen.getByLabelText('0');
  first.focus();
  for (const state of ['offscreen', 'visible', 'redirected']) {
    expect(screen.queryByLabelText('1')).toBeNull();
    expect(fireEvent.keyDown(first, { key: 'Tab' })).toBe(true);
    const next = screen.getByLabelText('1');
    const scroll = rs.fn();
    next.scrollIntoView = scroll;
    rs.spyOn(next, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, state === 'visible' ? 10 : window.innerHeight, 120, 24),
    );
    // jsdom does not perform the browser's default Tab action.
    act(() => next.focus());
    if (state === 'redirected') act(() => first.focus());
    runFrames();
    expect(scroll).toHaveBeenCalledTimes(state === 'offscreen' ? 1 : 0);
    act(() => first.focus());
  }
});

test('a pending Tab search survives an equivalent parent render', () => {
  const runFrames = mockTabFrame(window);
  const board = () => (
    <>
      <button type="button">Before</button>
      <BoardGrid
        layouts={cards.slice(1, 26)}
        renderItem={({ i }) =>
          i === '25' ? <button type="button">Last</button> : null
        }
        virtualize={{ isItemFocusable: () => true, overscan: 0 }}
      />
    </>
  );
  const page = render(board());
  const before = screen.getByText('Before');
  before.focus();
  expect(fireEvent.keyDown(before, { key: 'Tab' })).toBe(false);
  expect(screen.queryByText('Last')).toBeNull();
  page.rerender(board());
  runFrames();
  expect(screen.getByText('Last')).toHaveFocus();
});

for (const backwards of [false, true]) {
  const direction = backwards ? 'Shift+Tab' : 'Tab';
  const event = { composed: true, key: 'Tab', shiftKey: backwards };
  test(`${direction} stays inside an open shadow tree before crossing a virtual grid`, () => {
    const runFrames = mockTabFrame(window);
    const renderItem = rs.fn(({ i }: { i: string }) =>
      i === '50' ? <button type="button">Target</button> : null,
    );
    const host = <div data-testid="host" />;
    render(
      <>
        {!backwards && host}
        <BoardGrid
          layouts={cards.slice(1)}
          renderItem={renderItem}
          virtualize={{ overscan: 0 }}
        />
        {backwards && host}
      </>,
    );
    const root = screen.getByTestId('host').attachShadow({ mode: 'open' });
    const first = document.createElement('button');
    const last = document.createElement('button');
    root.append(first, last);
    const [inner, edge] = backwards ? [last, first] : [first, last];
    inner.focus();
    expect(fireEvent.keyDown(inner, event)).toBe(true);
    expect(renderItem).not.toHaveBeenCalled();
    edge.focus();
    expect(fireEvent.keyDown(edge, event)).toBe(false);
    inner.focus();
    runFrames();
    expect(root.activeElement).toBe(inner);
    edge.focus();
    expect(fireEvent.keyDown(edge, event)).toBe(false);
    runFrames();
    expect(screen.getByText('Target')).toHaveFocus();
  });

  test(`${direction} rechecks the next control if a new layout replaces the pending rows`, () => {
    const runFrames = mockTabFrame(window);
    const board = (layouts: typeof cards) => (
      <>
        <button type="button">Before</button>
        <BoardGrid
          layouts={layouts}
          renderItem={({ i }) =>
            i === '50' || i === 'new' ? (
              <button type="button">{i}</button>
            ) : null
          }
          virtualize={{ overscan: 0 }}
        />
        <button type="button">After</button>
      </>
    );
    const page = render(board(cards.slice(1)));
    const origin = screen.getByText(backwards ? 'After' : 'Before');
    origin.focus();
    expect(fireEvent.keyDown(origin, event)).toBe(false);
    page.rerender(board([{ ...cards[0], i: 'new' }]));
    runFrames();
    expect(screen.getByText('new')).toHaveFocus();
  });
}

test('a portal uses the iframe for Tab, animation frames and focus retention', () => {
  const { container } = render(<iframe title="Board" />);
  const doc = container.querySelector('iframe')?.contentDocument;
  const view = doc?.defaultView;
  if (!doc || !view) throw new Error('Missing frame');
  const runFrames = mockTabFrame(view);
  let top = 0;
  rs.spyOn(
    view.HTMLElement.prototype,
    'getBoundingClientRect',
  ).mockImplementation(() => new DOMRect(0, top, 600, 2000));
  const page = render(
    createPortal(
      <>
        <button type="button">Before</button>
        <BoardGrid
          layouts={cards.slice(0, 40)}
          renderItem={({ i }) =>
            i === '39' ? <input aria-label="Late" /> : null
          }
          rowHeight={50}
          virtualize={{ overscan: 0 }}
        />
      </>,
      doc.body,
    ),
  );
  const before = doc.querySelector('button');
  if (!before) throw new Error('Missing button');
  before.focus();
  expect(fireEvent.keyDown(before, { key: 'Tab' })).toBe(false);
  runFrames();
  const late = doc.querySelector('input');
  expect(late).not.toBeNull();
  expect(doc.activeElement).toBe(late);
  top = -50;
  fireEvent.scroll(view);
  expect(doc.activeElement).toBe(late);
  page.unmount();
});

for (const initiallyEnabled of [true, false]) {
  test(`a nested touch drag stays mounted without focus when virtualization starts ${initiallyEnabled ? 'enabled' : 'disabled'}`, () => {
    let top = 0;
    rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        return new DOMRect(
          0,
          top,
          100,
          this.dataset.boardGrid === 'group' ? 100 : 5000,
        );
      },
    );
    const onChange = rs.fn();
    const layouts = [{ ...cards[0], children: [cards[0]], h: 2, i: 'group' }];
    const board = (virtualize: boolean) => (
      <BoardGrid
        cols={1}
        layouts={layouts}
        onChange={onChange}
        rowHeight={50}
        rows={100}
        virtualize={virtualize}
      />
    );
    const page = render(board(initiallyEnabled));
    const button = screen.getByRole('button', { name: 'Переместить 0' });
    button.setPointerCapture = rs.fn();
    const point = {
      button: 0,
      clientX: 10,
      clientY: 10,
      isPrimary: true,
      pointerId: 12,
      pointerType: 'touch',
    };
    fireEvent.pointerDown(button, point);
    fireEvent.gotPointerCapture(button, point);
    const moved = { ...point, clientY: 60 };
    fireEvent.pointerMove(button, moved);
    expect(button).not.toHaveFocus();
    top = -2000;
    page.rerender(board(true));
    fireEvent.scroll(window);
    expect(button).toBeInTheDocument();
    fireEvent.pointerUp(button, moved);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toMatchObject([
      { children: [{ i: '0', y: 1 }] },
    ]);
  });
}

test('removing a focused widget releases its offscreen card without a blur event', () => {
  let top = 0;
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, top, 600, 5000),
  );
  const board = (editable: boolean) => (
    <BoardGrid
      layouts={cards}
      renderItem={({ i }) => (editable ? <input aria-label={i} /> : i)}
      rowHeight={50}
      virtualize
    />
  );
  const page = render(board(true));
  screen.getByLabelText('1').focus();
  top = -3500;
  fireEvent.scroll(window);
  expect(screen.getByLabelText('1')).toHaveFocus();
  page.rerender(board(false));
  expect(document.body).toHaveFocus();
  expect(screen.queryByText('1')).toBeNull();
});

test('touch and mouse captures keep their own cards mounted until each release', async () => {
  let top = 0;
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, top, 600, 5000),
  );
  render(
    <BoardGrid
      layouts={cards}
      renderItem={({ i }) => <button type="button">{i}</button>}
      rowHeight={50}
      virtualize
    />,
  );
  const touch = { isPrimary: true, pointerId: 12, pointerType: 'touch' };
  const mouse = { isPrimary: true, pointerId: 1, pointerType: 'mouse' };
  const first = screen.getByText('0');
  const second = screen.getByText('1');
  fireEvent.gotPointerCapture(first, touch);
  fireEvent.gotPointerCapture(second, mouse);
  top = -3500;
  fireEvent.scroll(window);
  expect(first).toBeInTheDocument();
  expect(second).toBeInTheDocument();
  fireEvent.pointerUp(second, mouse);
  await waitFor(() => expect(second).not.toBeInTheDocument());
  expect(first).toBeInTheDocument();
  fireEvent.lostPointerCapture(first, touch);
  await waitFor(() => expect(first).not.toBeInTheDocument());
});

test('a mounted radio defers to the offscreen selection across multiple batches', () => {
  const runFrames = mockTabFrame(window);
  const renderItem = rs.fn(({ i }: { i: string }) => (
    <input
      aria-label={i}
      checked={i === '60'}
      name="choice"
      readOnly
      type="radio"
    />
  ));
  render(
    <>
      <button type="button">Before</button>
      <BoardGrid
        layouts={cards}
        renderItem={renderItem}
        virtualize={{ overscan: 0 }}
      />
      <button type="button">After</button>
    </>,
  );
  const before = screen.getByText('Before');
  before.focus();
  expect(screen.getByLabelText('0')).toBeInTheDocument();
  expect(fireEvent.keyDown(before, { key: 'Tab' })).toBe(false);
  expect(renderItem.mock.calls.length).toBeLessThanOrEqual(18);
  runFrames();
  const selected = screen.getByLabelText('60');
  expect(selected).toHaveFocus();
  expect(selected).toBeChecked();
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  expect(fireEvent.keyDown(selected, { key: 'Tab' })).toBe(false);
  runFrames();
  expect(screen.getByText('After')).toHaveFocus();
});

test('an open dialog bounds Tab probing when the modal selector is unsupported', () => {
  mockTabFrame(window);
  rs.spyOn(window.CSS, 'supports').mockReturnValue(false);
  const renderItem = rs.fn(() => <span>Text</span>);
  render(
    <>
      <dialog open>
        <button type="button">Last</button>
      </dialog>
      <BoardGrid
        layouts={cards.slice(1)}
        renderItem={renderItem}
        virtualize={{ overscan: 0 }}
      />
    </>,
  );
  const last = screen.getByText('Last');
  last.focus();
  expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(true);
  expect(renderItem).not.toHaveBeenCalled();
});
